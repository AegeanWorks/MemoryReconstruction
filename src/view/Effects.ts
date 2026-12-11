/**
 * Transient visual effects driven by sim events: particles, slash arcs,
 * shockwave rings, damage numbers and camera shake. Everything is pooled or
 * short-lived, and nothing here feeds back into the simulation.
 */
import { weaponDef } from '../sim/weapons';
import { Container, Graphics, Sprite, Text } from 'pixi.js';
import type { HazardKind } from '../sim/entities';
import type { SimEvent } from '../sim/events';
import { equipmentDef, equipmentExists } from '../sim/equipment';
import { flowMilestone } from '../sim/feats';
import {
  atmosphereFor,
  prefersReducedMotion,
  type AtmosphereLayer,
  type AtmosphereProfile,
} from './atmosphere';
import { fxTextures } from './fxArt';

interface Particle {
  sprite: Sprite;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  drag: number;
  grow: number;
  /** Downward acceleration in px/s², used by solid debris. */
  gravity: number;
}

interface Slash {
  x: number;
  y: number;
  angle: number;
  combo: number;
  weapon: 'sword' | 'spear' | 'greatsword';
  /** A hostile swing, drawn in a spectral rose instead of the player's cyan. */
  hostile?: boolean;
  life: number;
  age: number;
}

interface Ring {
  sprite: Sprite;
  age: number;
  life: number;
  radius: number;
}

interface StarBurst {
  sprite: Sprite;
  age: number;
  life: number;
  targetScale: number;
  rotSpeed: number;
}

interface FloatingText {
  text: Text;
  vy: number;
  age: number;
  life: number;
}

/** One of the slow biome motes; separate from short-lived combat sparks. */
interface AmbientMote {
  sprite: Sprite;
  layer: AtmosphereLayer;
  vx: number;
  vy: number;
  age: number;
  maxLife: number;
  phase: number;
  swayRate: number;
  spin: number;
  baseAlpha: number;
}

interface ViewRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const MAX_PARTICLES = 500;
const SLASH_LIFE = 0.16;

const EXPLOSION = 0xffa040;

/** Burst tint per hazard, shared by the ring, the sparks and the label. */
const HAZARD_BURST: Record<
  HazardKind,
  { color: number; sparks: number; debris: number; label?: string }
> = {
  spike: { color: 0xe0e0ff, sparks: 14, debris: 0 },
  flame: { color: 0xff8a5a, sparks: 14, debris: 0 },
  poison: { color: 0x9ef06a, sparks: 6, debris: 0 },
  rockfall: { color: 0xff8a5a, sparks: 14, debris: 6 },
  barrel: { color: EXPLOSION, sparks: 14, debris: 14, label: 'BOOM' },
  trap: { color: 0xff8a5a, sparks: 14, debris: 0 },
  crate: { color: 0xd8a05a, sparks: 10, debris: 16 },
  crystal: { color: 0xb89cff, sparks: 20, debris: 18, label: 'SHATTER' },
  urn: { color: 0xd88a6a, sparks: 8, debris: 14 },
  mud: { color: 0x8a6a44, sparks: 4, debris: 0 },
  ice: { color: 0xbfe8ff, sparks: 8, debris: 3 },
};
/** Distance outside the view where a mote is recycled to the far edge. */
const MOTE_MARGIN = 48;

function between(range: readonly [number, number], t: number): number {
  return range[0] + (range[1] - range[0]) * t;
}

export class Effects {
  /** World-space layer above actors. */
  readonly layer = new Container();
  private readonly slashGfx = new Graphics();
  private readonly particles: Particle[] = [];
  private readonly free: Sprite[] = [];
  private readonly slashes: Slash[] = [];
  private readonly rings: Ring[] = [];
  private readonly texts: FloatingText[] = [];
  private readonly stars: StarBurst[] = [];
  private readonly motes: AmbientMote[] = [];
  private readonly motePool: AtmosphereLayer[] = [];
  private shake = 0;
  /** Toggled from settings: every camera kick funnels through addShake. */
  shakeEnabled = true;
  /** 0..1 strength of the red screen flash after taking damage. */
  hurtFlash = 0;
  /** Toggled from settings: hide floating hit amounts, keep loot text. */
  showDamageNumbers = true;
  private stepDistance = 0;
  private lastPX = 0;
  private lastPY = 0;
  private lastMoving = false;

  constructor(
    private readonly accent: number,
    atmosphere: AtmosphereProfile = atmosphereFor('ruins'),
    private readonly random: () => number = Math.random
  ) {
    this.layer.addChild(this.slashGfx);
    for (const layer of atmosphere.layers)
      for (let i = 0; i < layer.count; i++) this.motePool.push(layer);
  }

  /** Toggled from settings. Turning it off also cancels any kick already in flight. */
  setShakeEnabled(enabled: boolean): void {
    this.shakeEnabled = enabled;
    if (!enabled) this.shake = 0;
  }

  /** The one path any shake source takes, so the setting vetoes all of them. */
  private addShake(strength: number): void {
    if (!this.shakeEnabled) return;
    this.shake = Math.min(18, Math.max(this.shake, strength));
  }

  handle(events: readonly SimEvent[], playerX: number, playerY: number): void {
    for (const e of events) {
      switch (e.type) {
        case 'swing': {
          this.slashes.push({
            x: e.x,
            y: e.y,
            angle: e.angle,
            combo: e.combo,
            weapon: e.weapon,
            life: weaponDef(e.weapon).steps[e.combo].duration * 0.38 + 0.06,
            age: 0,
          });
          const isFinisher =
            e.combo === (e.weapon === 'greatsword' || e.weapon === 'spear' ? 1 : 2);
          if (isFinisher) {
            const color =
              e.weapon === 'spear' ? 0xa8f6ff : e.weapon === 'greatsword' ? 0xffb04a : 0x6fe7ff;
            this.star(e.x + Math.cos(e.angle) * 16, e.y + Math.sin(e.angle) * 16, color, 24, 0.2);
          }
          break;
        }
        case 'weaponSwitch': {
          const color =
            e.weapon === 'spear' ? 0xa8f6ff : e.weapon === 'greatsword' ? 0xffb04a : 0x6fe7ff;
          this.ring(playerX, playerY, 52, color, 0.35);
          this.star(playerX, playerY, color, 40, 0.3);
          this.burst(playerX, playerY, color, 8, 80, 0.28, 4);
          break;
        }
        case 'dash': {
          const color =
            e.weapon === 'spear' ? 0xa8f6ff : e.weapon === 'greatsword' ? 0xffb04a : 0x6fe7ff;
          this.burst(e.x, e.y, color, 10, 60, 0.35, 5);
          this.star(e.x, e.y, color, 28, 0.22);
          break;
        }
        case 'bolt':
          this.burst(
            e.x + Math.cos(e.angle) * 16,
            e.y + Math.sin(e.angle) * 16,
            0x6fe7ff,
            5,
            90,
            0.2,
            3
          );
          break;
        case 'hit':
          if (e.dot) {
            if (e.target === 'enemy') {
              this.burst(e.x, e.y, 0xff8a5a, 4, 70, 0.22, 2);
              if (this.showDamageNumbers) this.number(e.x, e.y, `${e.amount}`, 0xff8a5a, 12);
            } else {
              this.burst(e.x, e.y, 0xff5a5a, 4, 70, 0.2, 2);
              if (this.showDamageNumbers) this.number(e.x, e.y, `-${e.amount}`, 0xff5a5a, 12);
            }
            break;
          }
          if (e.target === 'enemy') {
            this.directionalSparks(
              e.x,
              e.y,
              Math.atan2(e.y - playerY, e.x - playerX),
              e.crit ? 18 : 8
            );
            this.star(
              e.x,
              e.y,
              e.crit ? 0xfff3a0 : 0xd0f4ff,
              e.crit ? 54 : 20,
              e.crit ? 0.35 : 0.16
            );
            if (e.crit) {
              this.ring(e.x, e.y, 44, 0xffd98a, 0.32);
              this.burst(e.x, e.y, 0xffe070, 12, 140, 0.3, 4);
              // Crits land with weight: a short hit-stop shake sells the impact.
              this.addShake(4);
            }
            if (this.showDamageNumbers)
              this.number(e.x, e.y, `${e.amount}`, e.crit ? 0xffd34a : 0xffffff, e.crit ? 22 : 16);
          } else {
            this.burst(e.x, e.y, 0xff3b3b, 12, 140, 0.4, 4);
            this.ring(e.x, e.y, 34, 0xff3b3b, 0.28);
            if (this.showDamageNumbers) this.number(e.x, e.y, `-${e.amount}`, 0xff5a5a, 18);
          }
          break;
        case 'shockwave':
          this.ring(e.x, e.y, e.radius, e.alert ? 0xff5a3a : 0x6fe7ff, 0.3);
          break;
        case 'enemySlash':
          this.slashes.push({
            x: e.x,
            y: e.y,
            angle: e.angle,
            combo: e.combo,
            weapon: e.weapon,
            hostile: true,
            life: SLASH_LIFE,
            age: 0,
          });
          break;
        case 'enemyAttack':
          if (e.attack === 'slam') this.ring(e.x, e.y, e.radius ?? 120, 0xff6a3a, 0.35);
          else if (e.attack === 'dashStrike') this.burst(e.x, e.y, 0xff8aa8, 8, 120, 0.22, 3);
          else if (e.attack === 'combo') this.burst(e.x, e.y, 0xffb0c8, 5, 80, 0.18, 2);
          break;
        case 'enemyDied':
          this.burst(
            e.x,
            e.y - 16,
            this.accent,
            e.boss ? 80 : 18,
            e.boss ? 260 : 150,
            e.boss ? 1.2 : 0.6,
            e.boss ? 8 : 5
          );
          this.star(
            e.x,
            e.y - 16,
            e.boss ? 0xffd98a : 0xffffff,
            e.boss ? 64 : 32,
            e.boss ? 0.6 : 0.35
          );
          this.ring(e.x, e.y - 12, e.boss ? 90 : 36, this.accent, 0.45);
          if (e.boss) {
            this.ring(e.x, e.y, 160, this.accent, 0.45);
            this.ring(e.x, e.y, 280, 0xffffff, 0.6);
          }
          break;
        case 'enemySpawned':
          this.burst(e.x, e.y, this.accent, 8, 50, 0.5, 4);
          break;
        case 'pickup': {
          const rarity = e.defId && equipmentExists(e.defId) ? equipmentDef(e.defId).rarity : null;
          const rarityColor =
            rarity === 'epic' ? 0xd86cff : rarity === 'rare' ? 0x45caff : 0xffd060;
          const color =
            e.kind === 'shard'
              ? 0xb89cff
              : e.kind === 'fragment'
                ? 0xffd98a
                : e.kind === 'mana'
                  ? 0x4fb8ff
                  : e.kind === 'bomb'
                    ? 0xffa040
                    : e.kind === 'trap'
                      ? 0xffe08a
                      : e.kind === 'health' || e.kind === 'potion'
                        ? 0xff5a6a
                        : rarityColor;
          this.burst(e.x, e.y, color, 5, 60, 0.3, 3);
          break;
        }
        case 'fragmentFound':
          this.ring(playerX, playerY, 140, 0xffd98a, 0.7);
          this.star(playerX, playerY, 0xffd98a, 56, 0.5);
          break;
        case 'potion':
          this.burst(playerX, playerY, 0x7dff9a, 16, 80, 0.6, 4);
          this.number(playerX, playerY - 30, `+${e.healed}`, 0x7dff9a, 18);
          break;
        case 'manaPotion':
          this.burst(playerX, playerY, 0x4fb8ff, 16, 80, 0.6, 4);
          this.number(playerX, playerY - 30, `+${e.restored}`, 0x4fb8ff, 18);
          break;
        case 'levelUp':
          this.ring(playerX, playerY, 120, 0xffd98a, 0.6);
          this.star(playerX, playerY, 0xffd98a, 64, 0.6);
          this.number(playerX, playerY - 40, 'LEVEL UP', 0xffd98a, 20);
          break;
        case 'graze':
          this.ring(e.x, e.y, 26, 0x6fe7ff, 0.22);
          this.burst(e.x, e.y, 0x9df3ff, 6, 80, 0.22, 3);
          this.number(e.x, e.y - 8, 'GRAZE', 0x9df3ff, 12);
          break;
        case 'clutchGraze':
          this.ring(e.x, e.y, 44, 0x6fe7ff, 0.45);
          this.star(e.x, e.y, 0xffd98a, 48, 0.4);
          this.burst(e.x, e.y, 0xffe680, 14, 110, 0.4, 4);
          this.number(e.x, e.y - 18, 'CLUTCH GRAZE!', 0xffd98a, 16);
          break;
        case 'resonance':
          if (flowMilestone(e.count)) this.ring(playerX, playerY, 60 + e.count * 4, 0x6fe7ff, 0.45);
          break;
        case 'resonanceBreak':
          this.ring(playerX, playerY, 70, 0xff5a5a, 0.4);
          break;
        case 'rage': {
          if (e.mode === 'none') break;
          const color = e.mode === 'frenzy' ? 0xff5a4a : 0xffd06a;
          this.ring(e.x, e.y, e.mode === 'frenzy' ? 64 : 78, color, 0.45);
          this.burst(e.x, e.y, color, e.mode === 'frenzy' ? 14 : 18, 140, 0.5, 4);
          break;
        }
        case 'roomLocked': {
          this.ring(e.x, e.y, 150, 0xff5a3a, 0.6);
          this.ring(e.x, e.y, 78, 0xffc84a, 0.4);
          this.burst(e.x, e.y, 0xff6a4a, 18, 160, 0.5, 4);
          this.addShake(3);
          break;
        }
        case 'bossIntro': {
          if (!prefersReducedMotion()) {
            this.ring(e.x, e.y, 190, 0xffd98a, 0.9);
            this.ring(e.x, e.y, 360, 0xff6a3a, 0.65);
            this.star(e.x, e.y, 0xffd98a, 84, 0.8);
            this.burst(e.x, e.y, 0xffd98a, 30, 220, 0.7, 6);
            this.addShake(6);
          }
          break;
        }
        case 'bossPhase': {
          if (!prefersReducedMotion()) {
            const color = e.phase >= 3 ? 0xff1830 : e.phase >= 2 ? 0xff3b3b : 0xff7a3a;
            this.ring(e.x, e.y, e.phase >= 3 ? 140 : e.phase >= 2 ? 112 : 84, color, 0.55);
            this.ring(e.x, e.y, 36, 0xffffff, 0.3);
            this.star(e.x, e.y, color, 64, 0.45);
            this.burst(e.x, e.y, color, 22, 180, 0.5, 5);
          }
          break;
        }
        case 'lootSurge':
          this.ring(e.x, e.y, e.kind === 'jackpot' ? 100 : 70, 0xffd98a, 0.5);
          this.star(e.x, e.y, 0xffd98a, e.kind === 'jackpot' ? 56 : 42, 0.4);
          this.number(
            e.x,
            e.y - 24,
            e.kind === 'jackpot' ? `JACKPOT +${e.amount}` : `RICH +${e.amount}`,
            0xffd98a,
            e.kind === 'jackpot' ? 20 : 15
          );
          break;
        case 'flawlessRoom':
          this.star(playerX, playerY, 0x6fe7ff, 50, 0.45);
          this.number(playerX, playerY - 30, `FLAWLESS +${e.shards}`, 0x9df3ff, 15);
          break;
        case 'objectiveComplete':
          this.ring(playerX, playerY, 200, 0xffd98a, 0.8);
          this.number(playerX, playerY - 46, `FLOOR RESTORED +${e.shards}`, 0xffd98a, 18);
          break;
        case 'equipment': {
          const rarityColor =
            e.rarity === 'epic' ? 0xd86cff : e.rarity === 'rare' ? 0x45caff : 0xffd060;
          this.ring(playerX, playerY, 90, rarityColor, 0.5);
          this.number(
            playerX,
            playerY - 40,
            `${e.rarity.toUpperCase()} ${e.slot}`,
            rarityColor,
            e.rarity === 'epic' ? 18 : 14
          );
          break;
        }
        case 'hazardBurst': {
          const burst = HAZARD_BURST[e.kind];
          this.ring(e.x, e.y, e.radius, burst.color, 0.35);
          this.burst(e.x, e.y, burst.color, burst.sparks, 140, 0.35, 4);
          if (burst.debris > 0) this.debris(e.x, e.y, burst.color, burst.debris);
          if (burst.label) this.number(e.x, e.y - 18, burst.label, burst.color, 16);
          break;
        }
        case 'hazardHit':
          this.burst(e.x, e.y, HAZARD_BURST[e.kind].color, 4, 70, 0.2, 2);
          break;
        case 'blast':
          this.ring(e.x, e.y, e.radius, EXPLOSION, 0.4);
          this.burst(e.x, e.y, EXPLOSION, 12, 160, 0.32, 4);
          break;
        case 'bombExploded':
          this.ring(e.x, e.y, e.radius, EXPLOSION, 0.55);
          this.ring(e.x, e.y, e.radius * 0.6, 0xfff0c0, 0.35);
          this.burst(e.x, e.y, EXPLOSION, 24, 220, 0.45, 5);
          this.number(e.x, e.y - 26, 'BOOM', EXPLOSION, 18);
          break;
        case 'bombThrown':
          this.burst(e.x, e.y, e.owner === 'player' ? 0x9df3ff : 0xff8a6a, 4, 50, 0.2, 3);
          break;
        case 'weaponArt': {
          const color =
            e.weapon === 'greatsword' ? 0xffd98a : e.weapon === 'spear' ? 0x9df3ff : 0xd8f6ff;
          if (e.weapon === 'spear' && e.angle !== undefined) {
            const length = e.length ?? 150;
            const ex = e.x + Math.cos(e.angle) * length;
            const ey = e.y + Math.sin(e.angle) * length;
            this.ring(ex, ey, 34, color, 0.45);
          }
          // The art uses the stance's own slash shape plus an impact ring.
          this.slashes.push({
            x: e.x,
            y: e.y,
            angle: e.angle ?? 0,
            combo: e.weapon === 'greatsword' || e.weapon === 'spear' ? 1 : 2,
            weapon: e.weapon,
            life: SLASH_LIFE,
            age: 0,
          });
          this.ring(e.x, e.y, e.radius, color, 0.6);
          this.ring(e.x, e.y, e.radius * 0.72, 0xffffff, 0.4);
          this.ring(e.x, e.y, e.radius * 0.42, color, 0.5);
          for (let i = 0; i < 10; i++) {
            const a = (i / 10) * Math.PI * 2;
            this.burst(
              e.x + Math.cos(a) * e.radius * 0.35,
              e.y + Math.sin(a) * e.radius * 0.35,
              color,
              3,
              160,
              0.35,
              4
            );
          }
          this.burst(e.x, e.y, color, 26, 260, 0.55, 6);
          break;
        }
        case 'beam':
          this.ring(e.x, e.y, 26, 0xffd0d0, 0.25);
          this.ring(
            e.x + Math.cos(e.angle) * e.length * 0.5,
            e.y + Math.sin(e.angle) * e.length * 0.5,
            40,
            0xff6a6a,
            0.3
          );
          break;
        case 'blink':
          // Departure: void implosion & collapsing sparks
          this.ring(e.x, e.y, 48, 0xbfa0ff, 0.35);
          this.star(e.x, e.y, 0x8a5aff, 32, 0.25);
          this.burst(e.x, e.y, 0xb89cff, 8, 70, 0.28, 3);
          // Arrival: dimensional shockwave & outward rift burst
          this.ring(e.toX, e.toY, 68, 0xbfa0ff, 0.38);
          this.ring(e.toX, e.toY, 34, 0x9df3ff, 0.25);
          this.star(e.toX, e.toY, 0xffffff, 44, 0.3);
          this.burst(e.toX, e.toY, 0x9df3ff, 14, 110, 0.32, 4);
          this.addShake(3.5);
          break;
        case 'hook':
          this.ring(e.toX, e.toY, 46, 0x9df3ff, 0.35);
          this.burst(e.toX, e.toY, 0x9df3ff, 8, 90, 0.3, 3);
          break;
        case 'interact':
          this.burst(
            e.x,
            e.y,
            e.kind === 'fountain' || e.kind === 'waystone' ? 0x6fe7ff : 0xffd98a,
            24,
            120,
            0.8,
            5
          );
          break;
        case 'soulAnchor':
          this.ring(e.x, e.y, 70, 0xfff3c4, 0.55);
          this.star(e.x, e.y, 0xffd98a, 64, 0.6);
          this.burst(e.x, e.y, 0xfff3c4, 18, 140, 0.5, 4);
          this.number(e.x, e.y - 30, 'SOUL ANCHOR', 0xffd98a, 16);
          break;
        case 'playerHurt':
          this.hurtFlash = 1;
          break;
        case 'shake':
          this.addShake(e.strength);
          break;
        default:
          break;
      }
    }
  }

  /** Camera offset for this frame's shake. */
  shakeOffset(): { x: number; y: number } {
    if (!this.shakeEnabled || this.shake < 0.2) return { x: 0, y: 0 };
    return { x: (this.random() * 2 - 1) * this.shake, y: (this.random() * 2 - 1) * this.shake };
  }

  update(dt: number, view: ViewRect, player?: { x: number; y: number; moving: boolean }): void {
    this.shake *= Math.exp(-14 * dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 3);
    if (player) this.updateFootsteps(dt, player);
    this.updateParticles(dt);
    this.updateSlashes(dt);
    this.updateRings(dt);
    this.updateStars(dt);
    this.updateTexts(dt);
    this.updateMotes(dt, view);
  }

  /** Soft dust puffs while the walker runs; still air while idle. */
  private updateFootsteps(dt: number, player: { x: number; y: number; moving: boolean }): void {
    const moved = Math.hypot(player.x - this.lastPX, player.y - this.lastPY);
    const wasMoving = this.lastMoving;
    this.lastPX = player.x;
    this.lastPY = player.y;
    this.lastMoving = player.moving;
    if (!player.moving) {
      // A single landing poof when motion stops after a run, not every frame.
      if (wasMoving) this.dust(player.x, player.y + 10, 3);
      return;
    }
    this.stepDistance += moved;
    if (this.stepDistance >= 42) {
      this.stepDistance = this.stepDistance % 42;
      this.dust(player.x + (this.random() - 0.5) * 10, player.y + 12, 1);
    }
  }

  private dust(x: number, y: number, count: number): void {
    const textures = fxTextures();
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) return;
      const sprite = this.free.pop() ?? new Sprite(textures.spark);
      sprite.texture = textures.dust;
      sprite.anchor.set(0.5);
      sprite.blendMode = 'normal';
      sprite.tint = 0xcfc4b8;
      sprite.position.set(x + (this.random() - 0.5) * 8, y + (this.random() - 0.5) * 4);
      const size = 8 + this.random() * 8;
      sprite.width = sprite.height = size;
      sprite.alpha = 0.35;
      sprite.visible = true;
      if (!sprite.parent) this.layer.addChild(sprite);
      this.particles.push({
        sprite,
        vx: (this.random() - 0.5) * 24,
        vy: -12 - this.random() * 18,
        life: 0.45 + this.random() * 0.2,
        maxLife: 0.6,
        drag: 3,
        grow: 14,
        gravity: -20,
      });
    }
  }

  private spawn(
    x: number,
    y: number,
    color: number,
    size: number,
    vx: number,
    vy: number,
    life: number,
    drag = 4,
    gravity = 0,
    blend: 'add' | 'normal' = 'add'
  ): void {
    if (this.particles.length >= MAX_PARTICLES) return;
    const sprite = this.free.pop() ?? new Sprite(fxTextures().spark);
    sprite.texture = fxTextures().spark;
    sprite.anchor.set(0.5);
    sprite.blendMode = blend;
    sprite.tint = color;
    sprite.position.set(x, y);
    sprite.width = sprite.height = size;
    sprite.alpha = 1;
    sprite.visible = true;
    if (!sprite.parent) this.layer.addChild(sprite);
    this.particles.push({ sprite, vx, vy, life, maxLife: life, drag, grow: 0, gravity });
  }

  private burst(
    x: number,
    y: number,
    color: number,
    count: number,
    speed: number,
    life: number,
    size: number
  ): void {
    for (let i = 0; i < count; i++) {
      const a = this.random() * Math.PI * 2;
      const s = speed * (0.3 + this.random() * 0.7);
      this.spawn(
        x,
        y,
        color,
        size * (0.6 + this.random() * 0.8),
        Math.cos(a) * s,
        Math.sin(a) * s,
        life * (0.6 + this.random() * 0.6)
      );
    }
  }

  /** Solid chips that arc and fall, so a broken prop leaves matter, not light. */
  private debris(x: number, y: number, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = this.random() * Math.PI * 2;
      const s = 60 + this.random() * 170;
      this.spawn(
        x,
        y,
        i % 3 === 0 ? 0x2a2018 : color,
        2 + this.random() * 4,
        Math.cos(a) * s,
        Math.sin(a) * s - 90,
        0.45 + this.random() * 0.5,
        1.4,
        720,
        'normal'
      );
    }
  }

  private directionalSparks(x: number, y: number, angle: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = angle + (this.random() - 0.5) * 1.4;
      const s = 120 + this.random() * 220;
      this.spawn(
        x,
        y,
        i % 3 === 0 ? 0xffffff : 0xffc46a,
        3 + this.random() * 3,
        Math.cos(a) * s,
        Math.sin(a) * s,
        0.25 + this.random() * 0.2,
        7
      );
    }
  }

  private ring(x: number, y: number, radius: number, color: number, life: number): void {
    const sprite = new Sprite(fxTextures().ring);
    sprite.anchor.set(0.5);
    sprite.position.set(x, y);
    sprite.tint = color;
    sprite.blendMode = 'add';
    this.layer.addChild(sprite);
    this.rings.push({ sprite, age: 0, life, radius });
  }

  private star(x: number, y: number, color = 0xffe978, size = 32, life = 0.35): void {
    const sprite = new Sprite(fxTextures().star);
    sprite.anchor.set(0.5);
    sprite.position.set(x, y);
    sprite.tint = color;
    sprite.blendMode = 'add';
    sprite.scale.set(0.2);
    this.layer.addChild(sprite);
    this.stars.push({
      sprite,
      age: 0,
      life,
      targetScale: size / 48,
      rotSpeed: (this.random() - 0.5) * 8,
    });
  }

  private updateStars(dt: number): void {
    for (let i = this.stars.length - 1; i >= 0; i--) {
      const s = this.stars[i];
      s.age += dt;
      const t = s.age / s.life;
      if (t >= 1) {
        s.sprite.destroy();
        this.stars.splice(i, 1);
        continue;
      }
      s.sprite.rotation += s.rotSpeed * dt;
      const scale = s.targetScale * (t < 0.2 ? t / 0.2 : 1 - (t - 0.2) * 0.4);
      s.sprite.scale.set(scale);
      s.sprite.alpha = 1 - t;
    }
  }

  private number(x: number, y: number, label: string, color: number, size: number): void {
    const text = new Text({
      text: label,
      style: {
        fontFamily: 'Cinzel, Georgia, serif',
        fontSize: size,
        fontWeight: '700',
        fill: color,
        stroke: { color: 0x000000, width: 4 },
      },
    });
    text.anchor.set(0.5);
    // Stack labels that land together instead of drawing them on top of each other.
    let lift = 0;
    for (const other of this.texts)
      if (other.age < 0.4 && Math.abs(other.text.x - x) < 90 && Math.abs(other.text.y - y) < 34)
        lift += 17;
    const lane = Math.min(6, Math.round(lift / 17));
    text.position.set(x + (this.random() - 0.5) * 14 + (lane % 2) * 30, y - lane * 17);
    text.resolution = 2;
    this.layer.addChild(text);
    this.texts.push({ text, vy: -70, age: 0, life: 0.8 });
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.sprite.visible = false;
        this.free.push(p.sprite);
        this.particles.splice(i, 1);
        continue;
      }
      const decay = Math.exp(-p.drag * dt);
      p.vx *= decay;
      p.vy *= decay;
      p.vy += p.gravity * dt;
      p.sprite.x += p.vx * dt;
      p.sprite.y += p.vy * dt;
      if (p.grow !== 0) {
        const s = Math.max(1, p.sprite.width + p.grow * dt);
        p.sprite.width = p.sprite.height = s;
      }
      p.sprite.alpha = Math.min(1, (p.life / p.maxLife) * 1.2);
    }
  }

  private updateSlashes(dt: number): void {
    const g = this.slashGfx;
    g.clear();
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.age += dt;
      if (s.age >= s.life) {
        this.slashes.splice(i, 1);
        continue;
      }
      const t = s.age / s.life;
      const alpha = 1 - t;
      // One finisher rule for every stance: the two-step stances finish on combo 1.
      const finisher = s.combo === (s.weapon === 'greatsword' || s.weapon === 'spear' ? 1 : 2);
      // Spear: a fast forward thrust line with diamond tip and vortex pressure waves.
      if (s.weapon === 'spear') {
        // A hostile thrust reads in the same rose family as its sword arcs.
        const lance = s.hostile ? 0xffc0dc : finisher ? 0xfff3b0 : 0xd8f6ff;
        const wave = s.hostile ? 0xff9ecf : finisher ? 0xffe6a0 : 0x9df3ff;
        const tip = (30 + 78 * Math.min(1, t * 2.6)) * (finisher ? 1.25 : 1);
        const ex = s.x + Math.cos(s.angle) * tip;
        const ey = s.y + Math.sin(s.angle) * tip;
        // Central piercing lance
        g.moveTo(s.x + Math.cos(s.angle) * 10, s.y + Math.sin(s.angle) * 10)
          .lineTo(ex, ey)
          .stroke({ width: (finisher ? 11 : 7) * alpha + 1, color: lance, alpha });
        g.moveTo(s.x + Math.cos(s.angle) * 12, s.y + Math.sin(s.angle) * 12)
          .lineTo(ex, ey)
          .stroke({ width: 2 * alpha + 1, color: 0xffffff, alpha });
        // Piercing diamond arrowhead at the tip
        const d = (5 + 4 * alpha) * (finisher ? 1.4 : 1);
        g.poly([
          ex + Math.cos(s.angle) * d * 1.6,
          ey + Math.sin(s.angle) * d * 1.6,
          ex + Math.cos(s.angle + Math.PI / 2) * d,
          ey + Math.sin(s.angle + Math.PI / 2) * d,
          ex - Math.cos(s.angle) * d * 0.8,
          ey - Math.sin(s.angle) * d * 0.8,
          ex - Math.cos(s.angle + Math.PI / 2) * d,
          ey - Math.sin(s.angle + Math.PI / 2) * d,
        ]).fill({ color: 0xffffff, alpha: alpha * 0.95 });
        // Flanking pressure shockwaves
        g.moveTo(ex - Math.cos(s.angle + 1.35) * 16, ey - Math.sin(s.angle + 1.35) * 16)
          .lineTo(ex, ey)
          .lineTo(ex - Math.cos(s.angle - 1.35) * 16, ey - Math.sin(s.angle - 1.35) * 16)
          .stroke({ width: (finisher ? 4 : 2.5) * alpha, color: wave, alpha: alpha * 0.8 });
        // Piercing star glint at the spear thrust tip
        const starR = (5 + 5 * (1 - t)) * alpha * (finisher ? 1.6 : 1);
        g.moveTo(ex - starR, ey)
          .lineTo(ex + starR, ey)
          .stroke({ width: 1.5 * alpha, color: 0xffffff, alpha });
        g.moveTo(ex, ey - starR)
          .lineTo(ex, ey + starR)
          .stroke({ width: 1.5 * alpha, color: 0xffffff, alpha });
        continue;
      }
      const reach = s.weapon === 'greatsword' ? (finisher ? 84 : 70) : finisher ? 70 : 58;
      const half = s.weapon === 'greatsword' ? (finisher ? 1.75 : 1.4) : finisher ? 1.45 : 1.0;
      // Keep the crescent centred on the aim and expand it outward.
      const spread = Math.min(1, t * 2.6);
      const from = s.angle - half * spread;
      const to = s.angle + half * spread;
      const steps = 12;
      const outer: number[] = [];
      const inner: number[] = [];
      const mid: number[] = [];
      for (let k = 0; k <= steps; k++) {
        const a = from + ((to - from) * k) / steps;
        const thickBase = s.weapon === 'greatsword' ? 18 : 7;
        const thickness = thickBase + (finisher ? 16 : 12) * Math.sin((k / steps) * Math.PI);
        outer.push(s.x + Math.cos(a) * reach, s.y + Math.sin(a) * reach);
        inner.push(
          s.x + Math.cos(a) * (reach - thickness),
          s.y + Math.sin(a) * (reach - thickness)
        );
        mid.push(
          s.x + Math.cos(a) * (reach - thickness * 0.45),
          s.y + Math.sin(a) * (reach - thickness * 0.45)
        );
      }
      const points = [...outer];
      for (let k = inner.length - 2; k >= 0; k -= 2) points.push(inner[k], inner[k + 1]);
      const color = s.hostile
        ? s.weapon === 'greatsword'
          ? 0xffb0d0
          : finisher
            ? 0xff9ec8
            : 0xd8b0ff
        : s.weapon === 'greatsword'
          ? 0xffe9a8
          : finisher
            ? 0xfff3c4
            : 0xc8f7ff;
      g.poly(points).fill({ color, alpha: 0.88 * alpha });
      // Inner hot-core radiant blade spine
      g.poly(mid, false).stroke({ width: 2.5 * alpha, color: 0xffffff, alpha: alpha * 0.9 });
      // Outer razor contour
      g.poly(outer, false).stroke({
        width: s.weapon === 'greatsword' ? 2.5 : 1.8,
        color: 0xffffff,
        alpha,
      });

      // Greatsword finisher earthquake shockwave
      if (s.weapon === 'greatsword' && finisher) {
        const shockOuter: number[] = [];
        for (let k = 0; k <= steps; k++) {
          const a = from + ((to - from) * k) / steps;
          shockOuter.push(
            s.x + Math.cos(a) * (reach + 18 * t),
            s.y + Math.sin(a) * (reach + 18 * t)
          );
        }
        g.poly(shockOuter, false).stroke({
          width: 3 * alpha,
          color: s.hostile ? 0xff8ab8 : 0xffa040,
          alpha: alpha * 0.65,
        });
      }

      // Sword finisher lunar crescent glint at swing apex
      if (s.weapon === 'sword' && finisher) {
        const apexX = s.x + Math.cos(s.angle) * (reach + 2);
        const apexY = s.y + Math.sin(s.angle) * (reach + 2);
        g.circle(apexX, apexY, 3.5 * alpha).fill({ color: 0xffffff, alpha: alpha * 0.85 });
        g.circle(apexX, apexY, 7 * alpha).fill({
          color: s.hostile ? 0xffc0dc : 0x6fe7ff,
          alpha: alpha * 0.35,
        });
      }
    }
  }

  private updateRings(dt: number): void {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      const t = r.age / r.life;
      if (t >= 1) {
        r.sprite.destroy();
        this.rings.splice(i, 1);
        continue;
      }
      const size = r.radius * 2 * (0.3 + 0.7 * Math.sqrt(t));
      r.sprite.width = r.sprite.height = size;
      r.sprite.alpha = 1 - t;
    }
  }

  private updateTexts(dt: number): void {
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const f = this.texts[i];
      f.age += dt;
      if (f.age >= f.life) {
        f.text.destroy();
        this.texts.splice(i, 1);
        continue;
      }
      f.vy *= Math.exp(-3 * dt);
      f.text.y += f.vy * dt;
      const t = f.age / f.life;
      f.text.alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      f.text.scale.set(t < 0.12 ? 0.65 + 3.8 * t : Math.max(1, 1.1 - (t - 0.12) * 0.5));
    }
  }

  /** Drives the biome's slow particle field around the camera. */
  private updateMotes(dt: number, view: ViewRect): void {
    while (this.motes.length < this.motePool.length) {
      const sprite = new Sprite();
      sprite.anchor.set(0.5);
      this.layer.addChildAt(sprite, 0);
      const mote: AmbientMote = {
        sprite,
        layer: this.motePool[0],
        vx: 0,
        vy: 0,
        age: 0,
        maxLife: 1,
        phase: 0,
        swayRate: 1,
        spin: 0,
        baseAlpha: 0,
      };
      this.resetMote(mote, view, true);
      // Start mid-life so the field is already populated on the first frame.
      mote.age = this.random() * mote.maxLife;
      this.motes.push(mote);
    }
    const still = prefersReducedMotion();
    for (const m of this.motes) {
      if (still) {
        // Reduced motion: motes hold still at a static alpha instead of
        // drifting, spinning and pulsing. Recycling below still applies.
        const outsideStill =
          m.sprite.x < view.x - MOTE_MARGIN ||
          m.sprite.x > view.x + view.w + MOTE_MARGIN ||
          m.sprite.y < view.y - MOTE_MARGIN ||
          m.sprite.y > view.y + view.h + MOTE_MARGIN;
        if (outsideStill) this.resetMote(m, view, false);
        else m.sprite.alpha = m.baseAlpha * 0.7;
        continue;
      }
      m.age += dt;
      const swayX = Math.cos(m.age * m.swayRate + m.phase) * m.layer.sway;
      const swayY =
        m.layer.motion === 'wander'
          ? Math.sin(m.age * m.swayRate * 0.7 + m.phase) * m.layer.sway * 0.5
          : 0;
      m.sprite.x += (m.vx + swayX) * dt;
      m.sprite.y += (m.vy + swayY) * dt;
      if (m.spin !== 0) m.sprite.rotation += m.spin * dt;
      const outside =
        m.sprite.x < view.x - MOTE_MARGIN ||
        m.sprite.x > view.x + view.w + MOTE_MARGIN ||
        m.sprite.y < view.y - MOTE_MARGIN ||
        m.sprite.y > view.y + view.h + MOTE_MARGIN;
      if (m.age >= m.maxLife || outside) {
        this.resetMote(m, view, false);
        continue;
      }
      const t = Math.min(1, m.age / m.maxLife);
      let alpha = m.baseAlpha * Math.sin(Math.PI * t);
      if (m.layer.pulse) alpha *= 0.55 + 0.45 * Math.sin(m.age * 7 + m.phase);
      m.sprite.alpha = Math.max(0, alpha);
    }
  }

  private resetMote(mote: AmbientMote, view: ViewRect, initial: boolean): void {
    const layer = this.motePool[Math.floor(this.random() * this.motePool.length)];
    const textures = fxTextures();
    mote.layer = layer;
    mote.sprite.texture = textures[layer.texture];
    mote.sprite.blendMode = layer.blend;
    mote.sprite.tint = layer.colors[Math.floor(this.random() * layer.colors.length)];
    mote.sprite.width = mote.sprite.height = between(layer.size, this.random());
    mote.sprite.rotation = this.random() * Math.PI * 2;
    const x = view.x + this.random() * view.w;
    let y = view.y + this.random() * view.h;
    if (!initial && layer.motion === 'fall') y = view.y - MOTE_MARGIN;
    else if (!initial && layer.motion === 'rise') y = view.y + view.h + MOTE_MARGIN;
    mote.sprite.position.set(x, y);
    mote.vx = between(layer.drift, this.random());
    mote.vy = between(layer.speed, this.random());
    mote.maxLife = between(layer.life, this.random());
    mote.age = 0;
    mote.phase = this.random() * Math.PI * 2;
    mote.swayRate = between(layer.swayRate, this.random());
    mote.spin = between(layer.spin, this.random()) * (this.random() < 0.5 ? -1 : 1);
    mote.baseAlpha = between(layer.alpha, this.random());
    mote.sprite.alpha = 0;
    mote.sprite.visible = true;
  }

  destroy(): void {
    this.layer.destroy({ children: true });
  }
}
