/**
 * Draws everything that moves: player, enemies (with attack telegraphs),
 * projectiles, pickups and interactables. Sprites are keyed by sim entity id
 * and created or destroyed as entities come and go.
 *
 * Positions are interpolated between the last two sim steps so motion stays
 * smooth on displays faster than the 60 Hz simulation.
 */
import { AnimatedSprite, Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import { moveAndCollide } from '../sim/physics';
import { NO_STATUS } from '../sim/status';
import type {
  Enemy,
  Hazard,
  Interactable,
  Pickup,
  Player,
  Projectile,
  StationId,
} from '../sim/entities';
import { SANCTUARY_BUILDINGS } from '../sim/sanctuary';
import {
  dashStrikeThreatRange,
  lungeThreatRange,
  BEAM_LENGTH,
  MINE_DISTANCE,
  MINE_RADIUS,
  chargeRange,
  mineOffsets,
  mortarRadius,
  PILLARS_RADIUS,
  QUAKE_RADIUS,
  slamRadius,
  spiralAngles,
  SWEEP_SPAN,
  sweepBeamAngle,
  wallGapIndex,
  WALL_BOLT_OFFSETS,
  sweepBeamWidth,
  sweepLaneLength,
  windupDuration,
  HOOK_TOLERANCE,
  zoneThreatRadius,
  ENEMY_PROJECTILE_LIFE,
  phaseTuning,
  ACTIVE,
  travelScaleOver,
  moveScaleAfter,
} from '../sim/enemies';
import { equipmentDef } from '../sim/equipment';
import type { WeaponId } from '../sim/weapons';
import { TILE_SIZE } from '../sim/tiles';
import { CHILL_PERIOD, CHILL_RADIUS, SLOW_AURA_RADIUS } from '../sim/world';
import type { World } from '../sim/world';
import { bossAuraTier } from './bossAura';
import { prefersReducedMotion } from './atmosphere';
import { hasWaterEffect } from './propFx';
import { recolorFrames } from './armorTextures';
import { fxTextures } from './fxArt';
import { gearLooks, weaponGlowLine, type HeadLook, type WeaponLook } from './gearLook';
import { BIOME_ART, hex } from './palette';
import {
  clipLaneToRoom,
  mortarRingPoints,
  quakeRingPoints,
  ringTelegraphRadius,
  wallGapGuideSegment,
} from './telegraph';
import {
  mirrorSheet,
  walkRateFor,
  type ActorSheet,
  type Animation,
  type SpriteLibrary,
} from './sheets';

interface ActorSprite {
  root: Container;
  body: AnimatedSprite;
  /** Add-blended copy of the body for hit flashes. */
  flash: AnimatedSprite;
  shadow: Graphics;
  current: Animation | undefined;
  /** Last playback rate, so speed-scaled loops don't restart every frame. */
  rate: number;
  baseScale: number;
}

interface Tracked {
  root: Container;
  seen: boolean;
}

const PLAYER_COLOR = 0x6fe7ff;
const ENEMY_SHOT_COLOR = 0xff5a7a;
const TELEGRAPH_COLOR = 0xff3b3b;

function makeShadow(width: number): Graphics {
  return new Graphics().ellipse(0, 0, width, width * 0.38).fill({ color: 0x000000, alpha: 0.38 });
}

function makeActor(sheet: ActorSheet, displayHeight: number): ActorSprite {
  const root = new Container();
  const shadow = makeShadow(displayHeight * 0.28);
  const body = new AnimatedSprite(sheet.idle.frames);
  body.anchor.set(sheet.originX, sheet.originY);
  const flash = new AnimatedSprite(sheet.idle.frames);
  flash.anchor.set(sheet.originX, sheet.originY);
  flash.blendMode = 'add';
  flash.alpha = 0;
  root.addChild(shadow, body, flash);
  const baseScale = displayHeight / sheet.frameHeight;
  return { root, body, flash, shadow, current: undefined, rate: 1, baseScale };
}

function play(actor: ActorSprite, anim: Animation, rate = 1): void {
  // A rate change is a speed change, not a new animation: restarting here made
  // a windup (rate 0.8) finish on the strike pose and snap back to frame 0 at
  // the hit, so the authored lunge frames were almost never seen.
  const changed = actor.current !== anim;
  if (!changed && Math.abs(actor.rate - rate) < 0.01) return;
  if (changed) {
    actor.current = anim;
    for (const s of [actor.body, actor.flash]) {
      s.textures = anim.frames;
      s.loop = anim.loop;
      s.gotoAndPlay(0);
    }
  }
  actor.rate = rate;
  for (const s of [actor.body, actor.flash]) s.animationSpeed = (anim.fps / 60) * rate;
}

/**
 * A resident's body language: a stepping bob and sway while walking, a slow working dip at a
 * station, an upright stillness while attending the walker, all facing the way the sim says.
 * Wayfarers and ferrymen have no pose and keep the gentle breathing bob.
 */
function residentMotion(sprite: Sprite, it: Interactable, time: number): void {
  const facing = it.facing ?? 1;
  sprite.scale.x = Math.abs(sprite.scale.x) * facing;
  if (prefersReducedMotion()) {
    sprite.y = 0;
    sprite.rotation = 0;
    return;
  }
  const phase = time + it.id;
  if (it.pose === 'walk') {
    sprite.y = -Math.abs(Math.sin(phase * 9)) * 2.5;
    sprite.rotation = Math.sin(phase * 9) * 0.05;
  } else if (it.pose === 'work') {
    sprite.y = Math.max(0, Math.sin(phase * 3.2)) * 2;
    sprite.rotation = Math.max(0, Math.sin(phase * 3.2)) * 0.06 * facing;
  } else if (it.pose === 'attend') {
    sprite.y = -1 + Math.sin(phase * 2) * 0.5;
    sprite.rotation = 0;
  } else {
    sprite.y = Math.sin(phase * 2.2) * 1.5;
    sprite.rotation = 0;
  }
}

/** Which prop sheet (and glow) an interactable uses. */
export function interactableLook(it: Interactable): { prop: string; size: number; glow: number } {
  if (it.kind === 'chest') return { prop: 'memory_chest', size: 64, glow: 0xffd98a };
  // A sealed cache: same chest, blood-red glow, because breaking it is a choice.
  if (it.kind === 'cache')
    return { prop: 'memory_chest', size: 64, glow: it.armed ? 0xff3b3b : 0xff8a5a };
  if (it.kind === 'lever') return { prop: 'lever', size: 48, glow: 0x9fd8ff };
  if (it.kind === 'shrine') return { prop: 'shrine', size: 76, glow: 0xffd98a };
  if (it.kind === 'archive') return { prop: 'furn_shelf', size: 70, glow: 0xb8a4ff };
  if (it.kind === 'merchant') return { prop: 'npc_smith', size: 58, glow: 0xffb060 };
  if (it.kind === 'wayfarer') return { prop: 'npc_archivist', size: 58, glow: 0xffd98a };
  if (it.kind === 'waystone') return { prop: 'station_wellspring', size: 70, glow: 0x6fe7ff };
  if (it.kind === 'ferryman') return { prop: 'npc_lamplighter', size: 58, glow: 0x9df3ff };
  if (it.kind === 'gate') return { prop: 'ruins_door', size: 168, glow: 0xffd98a };
  // The doorway back out to the Sanctuary hub.
  if (it.kind === 'door') return { prop: 'ruins_door', size: 84, glow: 0xffd98a };
  if (it.kind === 'npc') {
    // Each building names its resident's sprite; the old hand-kept map had no Hearthkeeper entry
    // and drew the Smith in the Hearth.
    const building = SANCTUARY_BUILDINGS.find((b) => b.id === it.npcId);
    return { prop: building?.residentSprite ?? 'npc_smith', size: 58, glow: 0x9df3ff };
  }
  if (it.kind === 'structure') {
    // Keyed by StationId exhaustively: the sim only produces dispatch ids
    // (placeBuilding gates on isStationId), so a new id without art stops compiling.
    const DISPATCH_ART: Record<StationId, string> = {
      hearth: 'station_hearth',
      armory: 'station_armory',
      bulwark: 'station_bulwark',
      training: 'station_training',
    };
    const STATION_SIZES: Record<StationId, number> = {
      hearth: 80,
      armory: 84,
      bulwark: 84,
      training: 84,
    };
    const prop = it.structureId ? DISPATCH_ART[it.structureId] : 'memory_fountain';
    const size = it.structureId ? STATION_SIZES[it.structureId] : 76;
    return { prop, size, glow: 0xffd98a };
  }
  return { prop: 'memory_fountain', size: 78, glow: 0x6fe7ff };
}

export class ActorView {
  /** Under actors: telegraphs, glows, interactables. */
  readonly ground = new Container();
  /** Actors, depth-sorted by feet position. */
  readonly actors = new Container();
  /** Over actors: projectiles and health bars. */
  readonly overlay = new Container();

  private readonly bossAuras = new Graphics();
  private readonly playerAura = new Graphics();
  private readonly telegraphs = new Graphics();
  /** Rectangular room mask so every ground telegraph stops at the walls. */
  private readonly telegraphMask = new Graphics();
  private readonly hazardsG = new Graphics();
  private readonly bars = new Graphics();
  private readonly reticleG = new Graphics();
  /** Locator ring drawn above actors when a large body covers the walker. */
  private readonly playerLocator = new Graphics();
  private readonly afterimages: Array<{ sprite: Sprite; age: number; life: number }> = [];
  private readonly sanctuaryLights: Array<{ sprite: Sprite; phase: number }> = [];
  private dashGhostTimer = 0;
  private readonly player: ActorSprite;
  /** The body again in the worn armor's colours; replaces the plain body while armor is worn. */
  private readonly armorLayer: AnimatedSprite;
  private armorFrames: Texture[] | undefined;
  /** Orbiting glow for the worn trinket. */
  private readonly trinketOrb: Sprite;
  /** Drawn silhouette of the worn headwear, above the head. */
  private readonly headwearG = new Graphics();
  /** Lit blade overlay for a worn weapon relic. */
  private readonly weaponG = new Graphics();
  /** Twinkling sparkle earned by worn reforge ranks. */
  private readonly sparkleG = new Graphics();
  private readonly playerLight: Sprite;
  private readonly enemies = new Map<number, ActorSprite>();
  private readonly projectiles = new Map<number, Tracked>();
  private readonly pickups = new Map<number, Tracked>();
  private readonly interactables = new Map<number, Tracked>();
  private readonly previous = new Map<number, { x: number; y: number }>();
  private previousPlayer = { x: 0, y: 0 };
  private readonly accent: number;
  /** Name labels; `at` is the live interactable, so a walking resident's label distance stays true. */
  private readonly labels: Array<{ text: Text; at: { x: number; y: number } }> = [];
  private labelsEnabled = true;
  private time = 0;
  /** 0 while alive, easing to 1 as the dying walker topples. */
  private deathFall = 0;
  private dashLanding = 0;
  private wasDashing = false;
  /** The player's own strips, cut for the stance the mirror should copy. */
  private mirrorCache: { weapon: WeaponId; sheet: ActorSheet } | undefined;
  /** Per-mob copies, frozen to the stance each hollow self spawned with. */
  private readonly mobSheets = new Map<number, ActorSheet>();

  constructor(
    private readonly sprites: SpriteLibrary,
    private readonly world: World
  ) {
    this.actors.sortableChildren = true;
    // Pickups live in `ground` but must still depth-sort against actors and
    // props by feet position; otherwise loot renders on top of near walls.
    this.ground.sortableChildren = true;
    this.accent = hex(BIOME_ART[world.plan.biome].accent);
    this.ground.addChild(this.bossAuras, this.playerAura, this.telegraphs, this.hazardsG);
    this.ground.addChild(this.telegraphMask);
    this.telegraphs.mask = this.telegraphMask;
    this.player = makeActor(sprites.player, 56);
    this.armorLayer = new AnimatedSprite(sprites.player.idle.frames);
    this.armorLayer.anchor.set(sprites.player.originX, sprites.player.originY);
    this.armorLayer.visible = false;
    this.trinketOrb = this.glow(0xffffff, 16, 0.9);
    this.trinketOrb.visible = false;
    // Between the body and the hit flash, so a hurt flash still washes over the armor.
    this.player.root.addChildAt(this.armorLayer, this.player.root.getChildIndex(this.player.flash));
    this.player.root.addChild(this.trinketOrb);
    this.player.root.addChild(this.weaponG);
    this.headwearG.position.set(0, -33.5);
    this.headwearG.scale.set(0.82);
    this.player.root.addChild(this.headwearG);
    this.player.root.addChild(this.sparkleG);
    this.actors.addChild(this.player.root);
    this.addDecor();
    this.playerLight = this.glow(PLAYER_COLOR, 260, 0.16);
    this.ground.addChild(this.playerLight);
    this.overlay.addChild(this.bars, this.reticleG, this.playerLocator);
    this.capture();
  }

  /** Static furniture in the Sanctuary; no interaction, just a lived-in hall. */
  private addDecor(): void {
    const props = this.sprites.props as unknown as Record<string, Texture>;
    for (const item of this.world.decor) {
      const texture = props[item.prop];
      if (!texture) continue;
      const sprite = new Sprite(texture);
      if (item.layer === 'ground') {
        // Rugs sit on the floor beneath actors and telegraphs.
        sprite.anchor.set(0.5);
        sprite.width = sprite.height = item.size;
        sprite.position.set(item.x, item.y);
        this.ground.addChildAt(sprite, 0);
        continue;
      }
      if (item.layer === 'wall') {
        // Doorway hangings are flat against the wall face: no shadow, no depth
        // sort, and drawn under every actor so the cloth never hides a body.
        sprite.anchor.set(0.5, 0.62);
        sprite.width = sprite.height = item.size;
        if (item.flip) sprite.scale.x *= -1;
        sprite.position.set(item.x, item.y - 18);
        this.ground.addChild(sprite);
        continue;
      }
      const propRoot = new Container();
      const shadow = makeShadow(item.size * 0.22);
      shadow.position.set(0, 4);
      propRoot.addChild(shadow);
      sprite.anchor.set(0.5, 0.86);
      sprite.width = sprite.height = item.size;
      sprite.position.set(0, 4);
      propRoot.addChild(sprite);
      propRoot.position.set(item.x, item.y);
      propRoot.zIndex = item.y;
      this.actors.addChild(propRoot);
      if (item.prop === 'furn_lantern') {
        const glow = this.glow(0xffd98a, 110, 0.22);
        glow.position.set(item.x, item.y - 28);
        this.ground.addChild(glow);
        this.sanctuaryLights.push({ sprite: glow, phase: item.x * 0.03 + item.y * 0.017 });
      }
    }
  }

  /** Records positions before a sim step, for interpolation. */
  capture(): void {
    const p = this.world.player;
    this.previousPlayer = { x: p.x, y: p.y };
    for (const e of this.world.enemies) this.previous.set(e.id, { x: e.x, y: e.y });
    for (const b of this.world.projectiles) this.previous.set(b.id, { x: b.x, y: b.y });
  }

  /** Interpolated player position, also used by the camera. */
  playerPosition(alpha: number): { x: number; y: number } {
    const p = this.world.player;
    const prev = this.previousPlayer;
    return { x: prev.x + (p.x - prev.x) * alpha, y: prev.y + (p.y - prev.y) * alpha };
  }

  private lerp(id: number, x: number, y: number, alpha: number): { x: number; y: number } {
    const prev = this.previous.get(id);
    if (!prev) return { x, y };
    return { x: prev.x + (x - prev.x) * alpha, y: prev.y + (y - prev.y) * alpha };
  }

  private glow(color: number, size: number, alpha: number): Sprite {
    const s = new Sprite(fxTextures().glow);
    s.anchor.set(0.5);
    s.width = s.height = size;
    s.tint = color;
    s.alpha = alpha;
    s.blendMode = 'add';
    return s;
  }

  /**
   * @param view world-space camera rect; hazards outside it are skipped, since
   * only a handful of props can be on screen and the rest cost tessellation.
   */
  update(dt: number, alpha: number, view?: { x: number; y: number; w: number; h: number }): void {
    this.time += dt;
    const room = this.world.currentRoom();
    this.telegraphMask.clear();
    if (room) {
      this.telegraphMask
        .rect(room.x * TILE_SIZE, room.y * TILE_SIZE, room.w * TILE_SIZE, room.h * TILE_SIZE)
        .fill({ color: 0xffffff });
    } else {
      this.telegraphMask.rect(-100000, -100000, 200000, 200000).fill({ color: 0xffffff });
    }
    this.bossAuras.clear();
    this.playerAura.clear();
    this.telegraphs.clear();
    this.hazardsG.clear();
    this.bars.clear();
    this.reticleG.clear();
    this.playerLocator.clear();
    this.updateAfterimages(dt);
    this.drawHazards(view);
    this.drawGateWarnings();
    this.drawBlasts();
    this.drawBombs();
    this.updateLabels();
    this.updateSanctuaryLights();
    this.updatePlayer(dt, alpha);
    this.drawPlayerLocator();
    this.syncEnemies(dt, alpha);
    this.syncProjectiles(alpha);
    this.syncPickups();
    this.syncInteractables();
    // Strip clocks share the sim clock: during hitstop the poses freeze,
    // so the strips pause with them instead of running ahead of the blow.
    const frozen = this.world.frozen;
    const setPlaying = (s: AnimatedSprite): void => {
      if (frozen) s.stop();
      else s.play();
    };
    setPlaying(this.player.body);
    setPlaying(this.player.flash);
    for (const sprite of this.enemies.values()) {
      setPlaying(sprite.body);
      setPlaying(sprite.flash);
    }
  }

  private updateAfterimages(dt: number): void {
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const g = this.afterimages[i];
      g.age += dt;
      if (g.age >= g.life) {
        g.sprite.destroy();
        this.afterimages.splice(i, 1);
        continue;
      }
      g.sprite.alpha = 0.55 * (1 - g.age / g.life);
    }
  }

  private updateSanctuaryLights(): void {
    const still = prefersReducedMotion();
    for (const light of this.sanctuaryLights) {
      light.sprite.alpha = still ? 0.24 : 0.18 + 0.06 * Math.sin(this.time * 2.8 + light.phase);
      const scale = still ? 1 : 1 + 0.08 * Math.sin(this.time * 2.1 + light.phase);
      light.sprite.scale.set(scale);
    }
  }

  private updatePlayer(dt: number, alpha: number): void {
    const p = this.world.player;
    const a = this.player;
    const sheet = this.sprites.player;
    const pos = this.playerPosition(alpha);
    a.root.position.set(pos.x, pos.y);
    a.root.zIndex = pos.y;

    // Lantern light flares during dash or flow surge, subtly tinted by the wielded stance;
    // at maximum flow (Csikszentmihalyi Overdrive), it radiates a vibrant cyan flow glow.
    const maxFlow = p.resonance >= 10;
    const surge =
      p.action === 'dash' ? 1.25 : maxFlow ? 1.35 : 1 + Math.min(0.25, (p.resonance / 10) * 0.25);
    this.playerLight.position.set(pos.x, pos.y);
    this.playerLight.width = this.playerLight.height = 260 * surge;
    this.playerLight.alpha = (maxFlow ? 0.24 : 0.16) * surge;
    this.playerLight.tint = maxFlow
      ? 0x6fe7ff
      : p.weapon === 'spear'
        ? 0xa8f6ff
        : p.weapon === 'greatsword'
          ? 0xffdfb0
          : 0xffffff;

    const attackAnim =
      p.weapon === 'spear'
        ? (sheet.attackSpear ?? sheet.attack)
        : p.weapon === 'greatsword'
          ? (sheet.attackGreatsword ?? sheet.attack)
          : sheet.attack;
    const idleAnim =
      p.weapon === 'spear'
        ? (sheet.idleSpear ?? sheet.idle)
        : p.weapon === 'greatsword'
          ? (sheet.idleGreatsword ?? sheet.idle)
          : sheet.idle;
    const walkAnim =
      p.weapon === 'spear'
        ? (sheet.walkSpear ?? sheet.walk)
        : p.weapon === 'greatsword'
          ? (sheet.walkGreatsword ?? sheet.walk)
          : sheet.walk;
    const dashAnim =
      p.weapon === 'spear'
        ? (sheet.dashSpear ?? sheet.dash)
        : p.weapon === 'greatsword'
          ? (sheet.dashGreatsword ?? sheet.dash)
          : sheet.dash;
    const anim =
      p.action === 'dash'
        ? dashAnim!
        : p.action === 'attack'
          ? attackAnim
          : p.action === 'move'
            ? walkAnim
            : idleAnim;
    if (p.action === 'attack' && a.current === attackAnim && p.swingTime < 0.02)
      a.current = undefined;
    const attackRate =
      anim === attackAnim && p.swingDuration > 0
        ? Math.min(1.5, Math.max(0.75, attackAnim.frames.length / attackAnim.fps / p.swingDuration))
        : anim === dashAnim && dashAnim
          ? Math.min(1.5, Math.max(0.75, dashAnim.frames.length / dashAnim.fps / 0.17))
          : anim === walkAnim
            ? walkRateFor(Math.hypot(p.x - this.previousPlayer.x, p.y - this.previousPlayer.y) * 60)
            : 1;
    play(a, anim, attackRate);
    // Refresh the dyed gear textures before the afterimage samples them; the
    // transform mirror runs after the body pose is final (see below).
    this.refreshGearTextures(p);

    // Dashing ghost afterimages
    let ghostTexture: Texture | undefined;
    if (p.action === 'dash' && !prefersReducedMotion()) {
      this.dashGhostTimer -= dt;
      if (this.dashGhostTimer <= 0) {
        this.dashGhostTimer = 0.04;
        ghostTexture = (this.armorLayer.visible ? this.armorLayer : a.body).texture;
      }
    } else {
      this.dashGhostTimer = 0;
    }

    // Dynamic movement lean and idle breathing. Attack motion stays on the
    // aim axis only: a small forward nudge that eases out, never a vertical
    // bob, squash or tilt pulsing back mid-swing.
    const moving = p.action === 'move';
    const lean = moving ? (pos.x - this.previousPlayer.x) * 0.03 : 0;
    const swingProgress =
      p.action === 'attack' && p.swingDuration > 0
        ? Math.max(0, Math.min(1, p.swingTime / p.swingDuration))
        : 0;
    const swingDrive = p.action === 'attack' ? 1 - swingProgress : 0;
    const swingOffset = p.action === 'attack' ? swingDrive * 3 : 0;
    a.body.rotation = Math.max(-0.15, Math.min(0.15, lean));
    // Death: the walker topples about their feet instead of only fading upright. The fall eases out
    // over the first ~0.7s of the death linger and resets with the next life.
    this.deathFall = p.action === 'dead' ? Math.min(1, this.deathFall + dt / 0.7) : 0;
    const fall = 1 - (1 - this.deathFall) * (1 - this.deathFall);
    if (this.deathFall > 0)
      a.body.rotation =
        (Math.cos(p.aim) < 0 ? 1 : -1) * fall * 1.45 * (prefersReducedMotion() ? 0 : 1);
    a.flash.rotation = a.body.rotation;

    const breathe =
      p.action === 'idle' && !prefersReducedMotion() ? 1 + Math.sin(this.time * 3.5) * 0.025 : 1;
    const facing = Math.cos(p.aim) < 0 ? -1 : 1;
    // Hit impact: a 0.25s squash that flattens and widens the walker as the blow lands, then lets
    // them spring back, so damage has weight beyond the red tint. Not while falling over.
    const hurtImpact = p.action === 'dead' ? 0 : Math.max(0, Math.min(1, p.hurtFlash / 0.25));
    // Dash landing: the instant a dash ends the walker drops into a 0.14s crouch that springs back.
    if (this.wasDashing && p.action !== 'dash' && p.action !== 'dead') this.dashLanding = 1;
    this.wasDashing = p.action === 'dash';
    this.dashLanding = Math.max(0, this.dashLanding - dt / 0.14);
    const squash =
      (p.action === 'dash' ? 0.88 : 1) *
      breathe *
      (1 - 0.18 * fall) *
      (1 - 0.14 * hurtImpact) *
      (1 - 0.12 * this.dashLanding);
    a.body.scale.set((a.baseScale * facing) / squash, a.baseScale * squash);
    const shadowStretch = p.action === 'dash' ? 1.22 : 1;
    a.shadow.scale.set(shadowStretch, p.action === 'dash' ? 0.72 : 1);
    a.shadow.alpha = p.action === 'dash' ? 0.26 : 0.38;
    a.body.x = Math.cos(p.aim) * swingOffset;
    a.body.y = Math.sin(p.aim) * swingOffset;
    a.flash.scale.copyFrom(a.body.scale);
    a.flash.x = a.body.x;
    a.flash.y = a.body.y;
    // The recoloured gear layer replaces the body while worn, so hurt feedback
    // must flash the dyed silhouette the player is actually looking at.
    const flashSource = this.armorLayer.visible ? this.armorLayer : a.body;
    if (a.flash.textures !== flashSource.textures) a.flash.textures = flashSource.textures;
    a.flash.currentFrame = flashSource.currentFrame;
    // Hurt flash, then a blink while invulnerable.
    a.flash.alpha = p.hurtFlash > 0 ? 0.8 : 0;
    a.flash.tint = 0xff4040;
    const blinking =
      p.invulnerable > 0 &&
      p.action !== 'dash' &&
      (prefersReducedMotion() || Math.floor(this.time * 20) % 2 === 0);
    a.body.alpha =
      p.action === 'dead'
        ? Math.max(0.15, a.body.alpha - dt * 1.2)
        : blinking
          ? 0.45
          : p.action === 'dash'
            ? 0.7
            : 1;
    if (ghostTexture) {
      const ghost = new Sprite(ghostTexture);
      ghost.anchor.copyFrom(a.body.anchor);
      ghost.position.set(pos.x, pos.y);
      ghost.scale.copyFrom(a.body.scale);
      ghost.rotation = a.body.rotation;
      const stanceGhost =
        p.weapon === 'spear' ? 0xa8f6ff : p.weapon === 'greatsword' ? 0xffb04a : 0x6fe7ff;
      ghost.tint = stanceGhost;
      ghost.blendMode = 'add';
      ghost.alpha = 0.55;
      ghost.zIndex = pos.y - 1;
      this.actors.addChild(ghost);
      this.afterimages.push({ sprite: ghost, age: 0, life: 0.22 });
    }
    this.drawPlayerAura(p, pos.x, pos.y);
    this.drawAimReticle(p, pos.x, pos.y);
    this.syncGear(p);
  }

  /** Repaint the armor/cape texture so a dash afterimage copies the current gear. */
  private refreshGearTextures(p: Player): void {
    if (!this.player) return;
    const looks = gearLooks(p.equipment, p.weapon);
    const body = this.player.body;
    const layer = this.armorLayer;
    layer.visible = (looks.armor !== null && looks.armorId !== null) || looks.cape !== null;
    body.visible = !layer.visible;
    if (layer.visible) {
      const key = `${looks.armorId ?? '-'}|${looks.capeId ?? '-'}`;
      const frames = recolorFrames(body.textures as Texture[], key, looks.armor, looks.cape);
      if (frames !== this.armorFrames) {
        this.armorFrames = frames;
        layer.textures = frames;
      }
      layer.currentFrame = body.currentFrame;
    }
  }
  /** Shows the worn armor's robe colours and cape's cloak colour, plus the trinket glow. */
  private syncGear(p: Player): void {
    const looks = gearLooks(p.equipment, p.weapon);
    const body = this.player.body;
    const layer = this.armorLayer;
    layer.visible = (looks.armor !== null && looks.armorId !== null) || looks.cape !== null;
    body.visible = !layer.visible;
    if (layer.visible) {
      const key = `${looks.armorId ?? '-'}|${looks.capeId ?? '-'}`;
      const frames = recolorFrames(body.textures as Texture[], key, looks.armor, looks.cape);
      if (frames !== this.armorFrames) {
        this.armorFrames = frames;
        layer.textures = frames;
      }
      layer.currentFrame = body.currentFrame;
      layer.position.copyFrom(body.position);
      layer.scale.copyFrom(body.scale);
      layer.rotation = body.rotation;
      layer.alpha = body.alpha;
    }
    this.drawHeadwear(p.action === 'dead' ? null : looks.head);
    this.drawWeaponRelic(p.action === 'dead' ? null : looks.weapon, p.weapon);
    this.drawSparkle(p.action === 'dead' ? null : looks.sparkle, body, p);
    if (looks.weapon !== null && p.action !== 'dead') {
      // Mirror the body's lean, squash and swing offset so the glow stays on
      // the blade through attacks and dashes, like the hat stays on the hood.
      const sx = body.scale.x / this.player.baseScale;
      const sy = body.scale.y / this.player.baseScale;
      this.weaponG.scale.set(sx, sy);
      this.weaponG.rotation = body.rotation;
      this.weaponG.alpha = body.alpha * (p.hurtFlash > 0 ? 0.45 : 1);
      this.weaponG.position.set(body.x, body.y);
    }
    if (looks.head !== null && p.action !== 'dead') {
      // The hat is a separate layer on player.root. Mirror the body's flip,
      // lean and squash so it stays sewn to the hood on hits and dashes.
      const body = this.player.body;
      const sx = body.scale.x / this.player.baseScale;
      const sy = body.scale.y / this.player.baseScale;
      this.headwearG.scale.set(0.82 * sx, 0.82 * sy);
      this.headwearG.rotation = body.rotation;
      this.headwearG.alpha = body.alpha * (p.hurtFlash > 0 ? 0.45 : 1);
      this.headwearG.position.set(body.x, body.y - 33.5 * sy);
    }
    const orb = this.trinketOrb;
    orb.visible = looks.trinket !== null && p.action !== 'dead';
    if (!looks.trinket) return;
    // Reduced motion freezes both the orbit and the pulse, matching the
    // stilled paper-doll orb in the CSS.
    const still = prefersReducedMotion();
    const angle = still ? 0.6 : this.time * 2.2;
    // The orb orbits the hand, so it must follow the same flip, squash and
    // attack offset as the blade and the hat on the layers beside it.
    const sx = body.scale.x / this.player.baseScale;
    const sy = body.scale.y / this.player.baseScale;
    orb.position.set(body.x + Math.cos(angle) * 20 * sx, body.y + (-34 + Math.sin(angle) * 7) * sy);
    orb.rotation = body.rotation;
    orb.alpha = 0.9 * body.alpha * (p.hurtFlash > 0 ? 0.45 : 1);
    orb.tint = looks.trinket.color;
    orb.width = orb.height =
      16 * looks.trinket.scale * (still ? 1 : 1 + Math.sin(this.time * 5) * 0.12);
  }

  /** A worn weapon relic lights the blade the live stance sheet already draws. */
  private drawWeaponRelic(weapon: WeaponLook | null, stance: string): void {
    const g = this.weaponG;
    g.clear();
    g.visible = weapon !== null;
    if (!weapon) return;
    const [x1, y1, x2, y2] = weaponGlowLine(stance);
    g.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 7, color: weapon.glow, alpha: 0.22 });
    g.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 2.5, color: weapon.color, alpha: 0.95 });
  }

  /**
   * Reforge sparkle: star glints orbiting the wanderer, count and size
   * growing with the best rank worn (gearLook.sparkleForRank). Twinkle is
   * still under reduced motion, like the trinket orb.
   */
  private drawSparkle(
    sparkle: { stars: number; size: number } | null,
    body: { x: number; y: number; alpha: number; scale: { x: number; y: number } },
    p: Player
  ): void {
    const g = this.sparkleG;
    g.clear();
    const stars = sparkle?.stars ?? 0;
    g.visible = stars > 0;
    if (!sparkle || stars === 0) return;
    const sx = body.scale.x / this.player.baseScale;
    const sy = body.scale.y / this.player.baseScale;
    const still = prefersReducedMotion();
    const alpha = 0.85 * body.alpha * (p.hurtFlash > 0 ? 0.45 : 1);
    for (let i = 0; i < stars; i++) {
      const angle = still ? i * 1.7 : this.time * 1.4 + (i * 2 * Math.PI) / stars;
      const radius = 20 + (i % 3) * 4;
      const cx = body.x + Math.cos(angle) * radius * sx;
      const cy = body.y - 20 + Math.sin(angle) * radius * 0.55 * sy;
      const twinkle = still ? 1 : 0.6 + 0.4 * Math.sin(this.time * 5 + i * 1.3);
      const r = (sparkle.size / 2) * twinkle;
      // A four-point glint: two tapered arms through the star's centre.
      g.moveTo(cx - r, cy)
        .lineTo(cx + r, cy)
        .stroke({ width: 1.1, color: 0xffe9a8, alpha });
      g.moveTo(cx, cy - r)
        .lineTo(cx, cy + r)
        .stroke({ width: 1.1, color: 0xffe9a8, alpha });
      g.circle(cx, cy, Math.max(0.8, r * 0.32)).fill({ color: 0xfff6d8, alpha });
    }
  }

  /** Worn headwear: each relic gets its own silhouette and colours. */
  private drawHeadwear(head: HeadLook | null): void {
    const g = this.headwearG;
    g.clear();
    g.visible = head !== null;
    if (!head) return;
    const hue = head.color;
    const trim = head.trim;
    switch (head.shape) {
      case 'hood':
        // A soft cowl that wraps the top of the head and falls to the shoulders.
        g.moveTo(-7.5, 1)
          .lineTo(-7.5, -3)
          .quadraticCurveTo(0, -11.5, 7.5, -3)
          .lineTo(7.5, 1)
          .closePath()
          .fill({ color: hue, alpha: 0.95 });
        g.moveTo(-6, -1).lineTo(6, -1).stroke({ width: 1.4, color: trim, alpha: 0.9 });
        break;
      case 'helm':
        // A domed helm with a nose guard.
        g.moveTo(-7, 2)
          .lineTo(-7, -3)
          .quadraticCurveTo(-6, -9, 0, -9)
          .quadraticCurveTo(6, -9, 7, -3)
          .lineTo(7, 2)
          .closePath()
          .fill({ color: hue, alpha: 0.96 });
        g.moveTo(-6.5, -1).lineTo(6.5, -1).stroke({ width: 1.5, color: trim, alpha: 0.95 });
        g.moveTo(0, -1).lineTo(0, 3).stroke({ width: 1.8, color: trim, alpha: 0.9 });
        break;
      case 'circlet':
        // A thin band with a single gem, so the face stays visible.
        g.moveTo(-6.5, -1.5).lineTo(6.5, -1.5).stroke({ width: 1.8, color: hue, alpha: 0.96 });
        g.circle(0, -4, 1.9).fill({ color: trim, alpha: 0.96 });
        break;
      case 'visor':
        // A dark faceplate with a glowing eye slit.
        g.moveTo(-7, 2)
          .lineTo(-7, -3)
          .quadraticCurveTo(-6, -8, 0, -8)
          .quadraticCurveTo(6, -8, 7, -3)
          .lineTo(7, 2)
          .closePath()
          .fill({ color: hue, alpha: 0.94 });
        g.moveTo(-5, -1).lineTo(5, -1).stroke({ width: 2, color: trim, alpha: 0.98 });
        break;
    }
  }

  /** Subtle, atmospheric weapon stance aim reticle in world space. */
  private drawAimReticle(p: Player, x: number, y: number): void {
    if (p.action === 'dead') return;
    const g = this.reticleG;
    const swinging = p.action === 'attack';
    const dashing = p.action === 'dash';
    const still = prefersReducedMotion();
    const baseAlpha = swinging
      ? 0.2
      : dashing
        ? 0.15
        : still
          ? 0.45
          : 0.45 + 0.15 * Math.sin(this.time * 5);
    const aim = p.aim;
    const dist = p.weapon === 'spear' ? 48 : p.weapon === 'greatsword' ? 44 : 40;
    const rx = x + Math.cos(aim) * dist;
    const ry = y + Math.sin(aim) * dist;

    if (p.weapon === 'spear') {
      const color = 0xa8f6ff;
      // Forward piercing chevron
      const tipX = x + Math.cos(aim) * (dist + 6);
      const tipY = y + Math.sin(aim) * (dist + 6);
      const leftX = x + Math.cos(aim - 0.24) * (dist - 4);
      const leftY = y + Math.sin(aim - 0.24) * (dist - 4);
      const rightX = x + Math.cos(aim + 0.24) * (dist - 4);
      const rightY = y + Math.sin(aim + 0.24) * (dist - 4);
      g.moveTo(leftX, leftY).lineTo(tipX, tipY).lineTo(rightX, rightY).stroke({
        width: 1.8,
        color,
        alpha: baseAlpha,
      });
      // Needle tip glint
      g.circle(tipX, tipY, 1.5).fill({ color: 0xffffff, alpha: baseAlpha * 1.2 });
    } else if (p.weapon === 'greatsword') {
      const color = 0xffdfb0;
      // Wide heavyweight swing sector arc
      const halfArc = 0.55;
      const steps = 8;
      const pts: number[] = [];
      for (let i = 0; i <= steps; i++) {
        const a = aim - halfArc + (halfArc * 2 * i) / steps;
        pts.push(x + Math.cos(a) * dist, y + Math.sin(a) * dist);
      }
      g.poly(pts, false).stroke({ width: 2.2, color, alpha: baseAlpha });
      // Central apex pip
      g.circle(rx, ry, 2).fill({ color: 0xffffff, alpha: baseAlpha });
    } else {
      // Sword: balanced twin curved brackets and diamond center pip
      const color = 0x6fe7ff;
      const halfArc = 0.38;
      const gap = 0.08;
      // Left bracket
      const leftPts: number[] = [];
      for (let i = 0; i <= 4; i++) {
        const a = aim - halfArc + ((halfArc - gap) * i) / 4;
        leftPts.push(x + Math.cos(a) * dist, y + Math.sin(a) * dist);
      }
      g.poly(leftPts, false).stroke({ width: 1.6, color, alpha: baseAlpha });
      // Right bracket
      const rightPts: number[] = [];
      for (let i = 0; i <= 4; i++) {
        const a = aim + gap + ((halfArc - gap) * i) / 4;
        rightPts.push(x + Math.cos(a) * dist, y + Math.sin(a) * dist);
      }
      g.poly(rightPts, false).stroke({ width: 1.6, color, alpha: baseAlpha });
      // Diamond center pip
      g.poly([rx, ry - 2.5, rx + 2.5, ry, rx, ry + 2.5, rx - 2.5, ry]).fill({
        color: 0xffffff,
        alpha: baseAlpha * 1.1,
      });
    }

    // Overdrive resonant motes circling the reticle
    if (p.resonance >= 10) {
      const moteA = still ? 0 : this.time * 6;
      g.circle(rx + Math.cos(moteA) * 6, ry + Math.sin(moteA) * 6, 1.5).fill({
        color: 0xffd98a,
        alpha: baseAlpha * 1.3,
      });
    }
  }

  /** Flow Overdrive radiant aura and orbiting motes when player is at max resonance. */
  private drawPlayerAura(p: Player, x: number, y: number): void {
    if (p.resonance < 10 || p.action === 'dead') return;
    const g = this.playerAura;
    const still = prefersReducedMotion();
    const angle = still ? 0.6 : this.time * 3.5;
    const radius = 24;
    const alpha = still ? 0.45 : 0.45 + 0.15 * Math.sin(this.time * 8);

    // Radiant flow rings
    g.circle(x, y, radius).stroke({ width: 2, color: 0x6fe7ff, alpha });
    g.circle(x, y, radius * 1.35).stroke({ width: 1.5, color: 0xffd98a, alpha: alpha * 0.7 });

    // Orbiting resonant motes
    const count = 4;
    for (let i = 0; i < count; i++) {
      const a = angle + (i * Math.PI * 2) / count;
      const mx = x + Math.cos(a) * (radius * 1.35);
      const my = y + Math.sin(a) * (radius * 1.35);
      g.circle(mx, my, 2.5).fill({ color: 0x6fe7ff, alpha: alpha * 0.9 });
    }
  }

  /**
   * A boss's silhouette can swallow the walker at blade range. Draw a small
   * locator ring above the actor layer while a much larger body overlaps the
   * player, so the player can always read their own position and iframes.
   */
  private drawPlayerLocator(): void {
    const p = this.world.player;
    if (p.action === 'dead') return;
    const covered = this.world.enemies.some((enemy) => {
      if (enemy.state === 'spawning' || enemy.state === 'dying') return false;
      if (enemy.radius < p.radius + 8) return false;
      return Math.hypot(enemy.x - p.x, enemy.y - p.y) < enemy.radius + 46;
    });
    if (!covered) return;
    const pos = this.player.root.position;
    const alpha = prefersReducedMotion() ? 0.55 : 0.55 + 0.25 * Math.sin(this.time * 7);
    const g = this.playerLocator;
    g.circle(pos.x, pos.y - 6, 16).stroke({ width: 2, color: 0x6fe7ff, alpha });
    g.circle(pos.x, pos.y - 6, 10).stroke({ width: 1, color: 0xffffff, alpha: alpha * 0.7 });
  }

  private syncEnemies(dt: number, alpha: number): void {
    const alive = new Set<number>();
    for (const e of this.world.enemies) {
      alive.add(e.id);
      let actor = this.enemies.get(e.id);
      if (!actor) {
        const sheet = this.enemySheet(e);
        actor = makeActor(sheet, e.def.displayHeight * (e.elite ? 1.15 : 1));
        if (e.def.tint !== undefined) actor.body.tint = e.def.tint;
        if (e.elite) actor.root.addChildAt(this.glow(0xffc84a, e.radius * 5, 0.35), 0);
        this.enemies.set(e.id, actor);
        this.actors.addChild(actor.root);
      }
      this.drawEnemy(e, actor, dt, alpha);
    }
    for (const [id, actor] of this.enemies) {
      if (alive.has(id)) continue;
      actor.root.destroy({ children: true });
      this.enemies.delete(id);
      this.previous.delete(id);
      this.mobSheets.delete(id);
    }
  }

  /** Sprites per enemy; the mirror copy is cut from the player's live stance. */
  private enemySheet(e: Enemy): ActorSheet {
    if (e.def.sprite !== 'mirror')
      return this.sprites.enemies[e.def.sprite] ?? this.sprites.enemies.scavenger;
    const weapon = this.world.player.weapon;
    // A hollow self keeps the stance it copied when it appeared, so switching
    // weapons mid-fight does not pop its animation frames.
    if (!e.isBoss) {
      let sheet = this.mobSheets.get(e.id);
      if (!sheet) {
        sheet = mirrorSheet(this.sprites.player, weapon);
        this.mobSheets.set(e.id, sheet);
      }
      return sheet;
    }
    // The Waking Mirror follows the live stance: that is its whole trick.
    if (this.mirrorCache?.weapon !== weapon)
      this.mirrorCache = { weapon, sheet: mirrorSheet(this.sprites.player, weapon) };
    return this.mirrorCache.sheet;
  }

  private drawEnemy(e: Enemy, a: ActorSprite, _dt: number, alpha: number): void {
    const sheet = this.enemySheet(e);
    const pos = this.lerp(e.id, e.x, e.y, alpha);
    a.root.position.set(pos.x, pos.y);
    a.root.zIndex = pos.y;

    const prevPos = this.previous.get(e.id);
    const stepped = !prevPos || Math.hypot(e.x - prevPos.x, e.y - prevPos.y) > 0.25;
    const moving = e.state === 'chase' && stepped;
    const anim =
      e.state === 'dying'
        ? sheet.death
        : e.state === 'windup' || e.state === 'attack'
          ? sheet.attack
          : moving
            ? sheet.walk
            : sheet.idle;
    // Windup plays slightly slow (telegraphed weight), walk follows sim speed.
    const measured = prevPos ? Math.hypot(e.x - prevPos.x, e.y - prevPos.y) * 60 : e.def.speed;
    const rate =
      e.state === 'windup'
        ? e.windupTotal > 0
          ? Math.min(
              1.25,
              Math.max(
                0.35,
                sheet.attack.frames.length / sheet.attack.fps / Math.max(e.windupTotal, 0.001)
              )
            )
          : 0.8
        : moving
          ? e.def.sprite === 'mirror'
            ? 1
            : walkRateFor(measured)
          : 1;
    play(a, anim, rate);
    const facing =
      (e.state === 'windup' || e.state === 'attack') && Math.abs(e.dirX) > 0.2
        ? Math.sign(e.dirX)
        : this.world.player.x < e.x
          ? -1
          : 1;
    const bob =
      moving && !prefersReducedMotion() ? Math.abs(Math.sin(this.time * 9 + e.id)) * 0.06 : 0;
    // Windup: crouch and tremble; spawning: grow in; attack: lunging stretch.
    const windup = e.state === 'windup';
    const attacking = e.state === 'attack';
    const staggered = e.state === 'stagger';
    // A steady forward commitment for the whole active phase, so short and
    // long attacks (strike vs sweep) never pulse back mid-swing.
    const lunge = attacking ? 0.1 : 0;
    // Windup and stagger jitter is the fastest motion on screen; hold it still
    // when the walker has asked for reduced motion.
    const tremble = prefersReducedMotion()
      ? 0
      : windup
        ? Math.sin(this.time * 60) * 1.2
        : staggered
          ? Math.sin(this.time * 40) * 1.5
          : 0;
    const grow = e.state === 'spawning' ? Math.max(0.1, 1 - e.stateTime / 0.7) : 1;
    // A slow, per-mob desynced breath while nothing else poses the body.
    const calm =
      !moving &&
      !windup &&
      !attacking &&
      !staggered &&
      e.state !== 'spawning' &&
      e.state !== 'dying';
    const breathe =
      calm && !prefersReducedMotion() ? 1 + Math.sin(this.time * 2.6 + e.id) * 0.022 : 1;
    // Impact: a landed blow (flash is 0.1s) flattens and widens the body for a beat, so hits have
    // weight beyond the white flash. Not while dying, which has its own fade.
    const impact = e.state === 'dying' ? 0 : Math.max(0, Math.min(1, e.flash / 0.1));
    // Collapse: over the 0.5s death a slain body sags, flattening by 35% and spreading by 20%, so a
    // kill reads as a thing falling apart rather than a sprite fading.
    const collapse = e.state === 'dying' ? Math.max(0, Math.min(1, 1 - e.stateTime / 0.5)) : 0;
    a.body.scale.set(
      (a.baseScale *
        facing *
        grow *
        (windup ? 1.08 : staggered ? 0.94 : 1 + lunge * 0.5) *
        (1 + 0.1 * impact) *
        (1 + 0.2 * collapse)) /
        breathe,
      a.baseScale *
        grow *
        (1 + bob) *
        (windup ? 0.92 : staggered ? 1.06 : 1 - lunge * 0.2) *
        (1 - 0.1 * impact) *
        (1 - 0.35 * collapse) *
        breathe
    );
    // Kinetic knockback recoil tilt away from the impact vector
    const knockSpeed = Math.abs(e.knockX) + Math.abs(e.knockY);
    const knockLean = knockSpeed > 2 ? e.knockX * 0.0018 * facing : 0;
    a.body.rotation = Math.max(-0.24, Math.min(0.24, knockLean));
    a.flash.rotation = a.body.rotation;
    const deathProgress = e.state === 'dying' ? Math.max(0, 1 - e.stateTime / 0.5) : 0;
    const attackReach = attacking ? lunge * 14 : 0;
    a.body.x = tremble + e.dirX * attackReach;
    a.body.y = e.dirY * attackReach - deathProgress * 8;
    a.body.tint = e.state === 'dying' ? 0xc8c0dc : (e.def.tint ?? 0xffffff);
    a.flash.scale.copyFrom(a.body.scale);
    a.flash.x = a.body.x;
    a.flash.y = a.body.y;
    if (a.flash.textures !== a.body.textures) a.flash.textures = a.body.textures;
    a.flash.currentFrame = a.body.currentFrame;
    a.flash.tint = windup ? 0xff6a3a : staggered ? 0xffdf80 : 0xffffff;
    a.flash.alpha =
      e.flash > 0
        ? 0.9
        : windup
          ? prefersReducedMotion()
            ? 0.3
            : 0.25 + 0.25 * Math.sin(this.time * 30)
          : staggered
            ? 0.35
            : 0;
    a.body.alpha =
      e.state === 'spawning' ? grow : e.state === 'dying' ? Math.max(0, e.stateTime / 0.5) : 1;
    a.shadow.scale.set(
      (attacking ? 1 + lunge * 0.5 : 1) * grow,
      (windup ? 0.82 : attacking ? 0.9 : 1) * grow
    );
    a.shadow.alpha = a.body.alpha;

    if (staggered) {
      const still = prefersReducedMotion();
      const headY = pos.y - e.def.displayHeight * (e.elite ? 1.15 : 1) * 0.92;
      const rx = e.radius * 0.95;
      const ry = e.radius * 0.38;
      this.telegraphs
        .ellipse(pos.x, headY, rx, ry)
        .stroke({ width: 1.2, color: 0xffdf80, alpha: 0.35 });
      for (let i = 0; i < 3; i++) {
        const aOrbit = (still ? 0 : this.time * 4.5) + (i / 3) * Math.PI * 2;
        const ox = pos.x + Math.cos(aOrbit) * rx;
        const oy = headY + Math.sin(aOrbit) * ry;
        const starRot = (still ? 0 : this.time * 5) + i;
        this.telegraphs.star(ox, oy, 4, 5.5, 2.2, starRot).fill({ color: 0xffdf80, alpha: 0.5 });
        this.telegraphs.star(ox, oy, 4, 3.5, 1.4, starRot).fill({ color: 0xffffff, alpha: 0.95 });
      }
    }

    if (e.isBoss && e.state !== 'dying' && e.state !== 'spawning')
      this.drawBossAura(e, pos.x, pos.y);
    if (
      (e.def.behavior === 'chill_caster' || e.def.behavior === 'slow_aura') &&
      e.state !== 'dying' &&
      e.state !== 'spawning'
    )
      this.drawFieldAura(e, pos.x, pos.y);
    if (e.elite && e.state !== 'dying' && e.state !== 'spawning') {
      this.drawEliteCrown(e, pos.x, pos.y);
      this.drawEliteAura(e, pos.x, pos.y);
    }
    if (e.state === 'spawning') this.drawSpawnRune(e, pos.x, pos.y);
    if (e.state === 'windup') this.drawTelegraph(e, pos.x, pos.y);
    else if (e.state === 'attack' && e.attack === 'sweep') this.drawSweepBeam(e, pos.x, pos.y);
    if (!e.isBoss && e.health < e.maxHealth && e.state !== 'dying')
      this.drawHealthBar(e, pos.x, pos.y);
  }

  /** Ground circles for field auras (chill pulse, slow field) so their radii are readable. */
  private drawFieldAura(e: Enemy, x: number, y: number): void {
    const g = this.bossAuras;
    if (e.def.behavior === 'chill_caster') {
      const chill = e.chill ?? CHILL_PERIOD;
      g.circle(x, y, CHILL_RADIUS).stroke({ width: 2, color: 0x9df3ff, alpha: 0.3 });
      if (chill <= 0.5)
        g.circle(x, y, Math.max(6, CHILL_RADIUS * (chill / 0.5))).stroke({
          width: 2,
          color: 0x9df3ff,
          alpha: 0.55,
        });
    } else {
      g.circle(x, y, SLOW_AURA_RADIUS).stroke({ width: 2, color: 0x8fbf3a, alpha: 0.28 });
    }
  }

  /** Rotating runic aura beneath bosses that intensifies across phase transitions into critical frenzy. */
  private drawBossAura(e: Enemy, x: number, y: number): void {
    const g = this.bossAuras;
    const phase = bossAuraTier(e.health, e.maxHealth, e.def);
    const speed = phase === 4 ? 4.8 : phase === 3 ? 3.4 : phase === 2 ? 2.2 : 1.2;
    const still = prefersReducedMotion();
    const angle = still ? 0 : this.time * speed;
    const radius = e.radius * 2.2;
    // The mirror keeps the player's cyan until it starts to lose its shape.
    const mirror = e.def.id === 'mirror_self';
    const color = mirror
      ? phase === 4
        ? 0xff2060
        : phase === 3
          ? 0xff5aa8
          : phase === 2
            ? 0x9e8cff
            : 0x6fe7ff
      : phase === 4
        ? 0xff1830
        : phase === 3
          ? 0xff3b3b
          : phase === 2
            ? 0xff7a3a
            : 0xb86cff;
    const alpha =
      (phase === 4 ? 0.8 : phase === 3 ? 0.65 : phase === 2 ? 0.45 : 0.3) +
      (still ? 0 : 0.1 * Math.sin(this.time * (phase === 4 ? 10 : 6)));

    // Outer and inner concentric runic bands
    g.circle(x, y, radius).stroke({ width: phase === 4 ? 2.5 : 2, color, alpha });
    g.circle(x, y, radius * 0.72).stroke({ width: 1.5, color, alpha: alpha * 0.7 });

    // Radial notches / spokes
    const count = phase === 4 ? 16 : phase === 3 ? 12 : 8;
    for (let i = 0; i < count; i++) {
      const a = angle + (i * Math.PI * 2) / count;
      g.moveTo(x + Math.cos(a) * (radius * 0.72), y + Math.sin(a) * (radius * 0.72))
        .lineTo(x + Math.cos(a) * (radius + 4), y + Math.sin(a) * (radius + 4))
        .stroke({ width: 1.5, color, alpha });
    }

    // Outer orbital glyphs
    const glyphCount = phase === 4 ? 6 : 4;
    for (let i = 0; i < glyphCount; i++) {
      const a = -angle * 1.5 + (i * Math.PI * 2) / glyphCount;
      const gx = x + Math.cos(a) * (radius + 8);
      const gy = y + Math.sin(a) * (radius + 8);
      g.circle(gx, gy, phase === 4 ? 3.5 : 3).fill({
        color: phase === 4 ? 0xffe080 : 0xffffff,
        alpha: alpha * 0.9,
      });
    }
  }

  /** Golden crest above elite enemies. */
  private drawEliteCrown(e: Enemy, x: number, y: number): void {
    const g = this.bars;
    const visualHeight = e.def.displayHeight * (e.elite ? 1.15 : 1);
    const top = y - visualHeight * 0.95 - 14;
    const pulse = prefersReducedMotion() ? 0.85 : 0.75 + 0.25 * Math.sin(this.time * 4 + e.id);
    // 3-peak golden crown
    g.moveTo(x - 8, top + 6)
      .lineTo(x - 10, top - 2)
      .lineTo(x - 4, top + 2)
      .lineTo(x, top - 6)
      .lineTo(x + 4, top + 2)
      .lineTo(x + 10, top - 2)
      .lineTo(x + 8, top + 6)
      .closePath()
      .fill({ color: 0xffd98a, alpha: pulse })
      .stroke({ width: 1.2, color: 0xffffff, alpha: pulse });
  }

  /** Amber ward sigil and cardinal champion runes beneath elite enemies. */
  private drawEliteAura(e: Enemy, x: number, y: number): void {
    const g = this.bossAuras;
    const still = prefersReducedMotion();
    const pulse = still ? 0.5 : 0.4 + 0.22 * Math.sin(this.time * 3.5 + e.id);
    const r = e.radius * 1.5;
    // Outer and inner concentric rings
    g.circle(x, y, r).stroke({ width: 1.5, color: 0xffb84a, alpha: pulse });
    g.circle(x, y, r * 0.72).stroke({ width: 1.0, color: 0xffd98a, alpha: pulse * 0.6 });

    // 4 cardinal diamond spikes pointing outward
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + (still ? 0 : this.time * 0.9);
      const tipX = x + Math.cos(a) * (r + 5);
      const tipY = y + Math.sin(a) * (r + 5);
      const baseX = x + Math.cos(a) * (r - 2);
      const baseY = y + Math.sin(a) * (r - 2);
      const perpA = a + Math.PI / 2;
      const w = 2.5;
      g.poly([
        tipX,
        tipY,
        baseX + Math.cos(perpA) * w,
        baseY + Math.sin(perpA) * w,
        baseX - Math.cos(perpA) * w,
        baseY - Math.sin(perpA) * w,
      ]).fill({
        color: 0xffd98a,
        alpha: pulse * 1.2,
      });
    }

    // 4 orbiting embers
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 - (still ? 0 : this.time * 1.4);
      g.circle(x + Math.cos(a) * (r * 1.15), y + Math.sin(a) * (r * 1.15), 2.5).fill({
        color: 0xffe6a0,
        alpha: pulse * 1.1,
      });
    }
  }

  /**
   * Iron gates of a room that still owes waves pulse crimson, so the player can
   * read where reinforcements will pour in and hold the right angle.
   */
  private drawGateWarnings(): void {
    const g = this.telegraphs;
    const t = this.time;
    const still = prefersReducedMotion();
    for (const room of this.world.floor.rooms) {
      if (!room.gates || room.gates.length === 0) continue;
      const state = this.world.rooms[room.id];
      if (!state || state.phase !== 'active' || state.wavesLeft <= 0) continue;
      const isFinalUpcoming = state.wavesLeft === 1 && (state.totalWaves ?? 1) > 1;
      const pulse = still
        ? isFinalUpcoming
          ? 0.72
          : 0.44
        : isFinalUpcoming
          ? 0.5 + 0.45 * Math.sin(t * 9 + room.id)
          : 0.3 + 0.28 * Math.sin(t * 5.5 + room.id);
      const color = isFinalUpcoming ? 0xff2020 : 0xff5a3a;
      for (const gate of room.gates)
        for (const tile of gate.tiles) {
          g.rect(tile.x * TILE_SIZE, tile.y * TILE_SIZE, TILE_SIZE, TILE_SIZE).stroke({
            width: isFinalUpcoming ? 2.5 : 2,
            color,
            alpha: pulse,
          });
        }
    }
  }

  /** Traps, poison pools and breakables, under the actors. */
  private drawHazards(view?: { x: number; y: number; w: number; h: number }): void {
    const g = this.hazardsG;
    const still = prefersReducedMotion();
    const t = still ? 0 : this.time;
    const margin = 96;
    for (const h of this.world.hazards) {
      if (
        view &&
        (h.x < view.x - margin ||
          h.x > view.x + view.w + margin ||
          h.y < view.y - margin ||
          h.y > view.y + view.h + margin)
      )
        continue;
      if (h.disabled) {
        g.circle(h.x, h.y, h.radius * 0.5).stroke({ width: 1, color: 0x555566, alpha: 0.4 });
        continue;
      }
      if (h.kind === 'trap') {
        const armed = h.timer <= 0;
        g.circle(h.x, h.y, h.radius * 0.8).stroke({
          width: 2,
          color: 0xffd98a,
          alpha: armed ? 0.55 + 0.25 * Math.sin(t * 5) : 0.25,
        });
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + t * 0.6;
          g.moveTo(h.x + Math.cos(a) * 8, h.y + Math.sin(a) * 8)
            .lineTo(h.x + Math.cos(a) * 20, h.y + Math.sin(a) * 20)
            .stroke({ width: 2, color: 0xffb060, alpha: armed ? 0.8 : 0.35 });
        }
        continue;
      }
      // A blast has lit this prop: a fast hot pulse reads as a burning fuse.
      if (h.ignite !== undefined && h.ignite > 0) {
        const fuse = Math.min(1, 1 - h.ignite / 0.42);
        g.circle(h.x, h.y, h.radius + 5 + fuse * 4).stroke({
          width: 2,
          color: 0xffb060,
          alpha: 0.55 + 0.35 * Math.sin(t * 34 + h.id),
        });
        g.circle(h.x, h.y - h.radius * 0.4, 3 + fuse * 3).fill({
          color: 0xfff0b0,
          alpha: 0.5 + 0.4 * Math.sin(t * 26 + h.id),
        });
      }
      if (h.kind === 'barrel') {
        this.drawBarrel(g, h, t);
        continue;
      }
      if (h.kind === 'crate') {
        this.drawCrate(g, h);
        continue;
      }
      if (h.kind === 'urn') {
        this.drawUrn(g, h);
        continue;
      }
      if (h.kind === 'crystal') {
        this.drawCrystal(g, h, t);
        continue;
      }
      const warning = h.phase === 'warning';
      const active = h.phase === 'active';
      const pulse = 0.35 + 0.25 * Math.sin(t * 6 + h.id);
      if (h.kind === 'ice') {
        // A sheet of pale ice with a few frost spurs; it thins as it melts.
        const fade = Math.max(0.2, Math.min(1, h.timer / h.period));
        g.circle(h.x, h.y, h.radius).fill({ color: 0x2e5a78, alpha: 0.28 * fade });
        g.circle(h.x, h.y, h.radius * 0.86).fill({ color: 0x9fd8f5, alpha: 0.34 * fade });
        g.circle(h.x, h.y, h.radius).stroke({ width: 2, color: 0xd8f4ff, alpha: 0.5 * fade });
        for (let i = 0; i < 4; i++) {
          const a = i * 1.7 + h.id * 0.4;
          const r = h.radius * 0.55;
          const cx = h.x + Math.cos(a) * r;
          const cy = h.y + Math.sin(a) * r * 0.7;
          g.moveTo(cx, cy - 6)
            .lineTo(cx + 3, cy)
            .lineTo(cx, cy + 6)
            .lineTo(cx - 3, cy)
            .closePath();
          g.fill({ color: 0xe8fbff, alpha: 0.55 * fade });
        }
      } else if (h.kind === 'mud') {
        // A brown puddle with a few slow bubbles; it thins out as it drains.
        const fade = Math.max(0.25, Math.min(1, h.timer / h.period));
        g.circle(h.x, h.y, h.radius).fill({ color: 0x6a4a2a, alpha: 0.4 * fade });
        g.circle(h.x, h.y, h.radius * 0.72).fill({ color: 0x8a6a44, alpha: 0.35 * fade });
        g.circle(h.x, h.y, h.radius).stroke({ width: 2, color: 0xa88a5a, alpha: 0.4 * fade });
        for (let i = 0; i < 3; i++) {
          const a = t * 0.3 + i * 2.1;
          g.circle(h.x + Math.cos(a) * h.radius * 0.55, h.y + Math.sin(a) * h.radius * 0.4, 2).fill(
            {
              color: 0xc0a070,
              alpha: 0.5 * fade,
            }
          );
        }
      } else if (h.kind === 'poison') {
        g.circle(h.x, h.y, h.radius).fill({ color: 0x7ad06a, alpha: 0.22 });
        g.circle(h.x, h.y, h.radius).stroke({ width: 2, color: 0xaef090, alpha: pulse });
        for (let i = 0; i < 3; i++) {
          const a = t * 0.8 + i * 2.1;
          g.circle(h.x + Math.cos(a) * h.radius * 0.5, h.y + Math.sin(a) * h.radius * 0.4, 3).fill({
            color: 0xc8ff9a,
            alpha: 0.6,
          });
        }
      } else if (h.kind === 'spike') {
        g.circle(h.x, h.y, h.radius).fill({
          color: 0xff3b3b,
          alpha: (warning ? 0.22 : active ? 0.1 : 0.05) + pulse * 0.08,
        });
        if (warning) g.circle(h.x, h.y, h.radius).stroke({ width: 2, color: 0xff6a6a, alpha: 0.8 });
        if (active) {
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            const x = h.x + Math.cos(a) * h.radius * 0.6;
            const y = h.y + Math.sin(a) * h.radius * 0.6;
            g.moveTo(x - 5, y + 6)
              .lineTo(x, y - 12)
              .lineTo(x + 5, y + 6)
              .closePath()
              .fill({
                color: 0xd8d8f0,
                alpha: 0.9,
              });
          }
        }
      } else if (h.kind === 'flame') {
        g.circle(h.x, h.y, h.radius).fill({ color: 0xff6a2a, alpha: warning ? 0.24 : 0.08 });
        if (warning) g.circle(h.x, h.y, h.radius).stroke({ width: 2, color: 0xffa060, alpha: 0.9 });
        if (active) {
          g.circle(h.x, h.y, h.radius * 0.7).fill({ color: 0xffa040, alpha: 0.55 });
          g.circle(h.x, h.y, h.radius * 0.4).fill({ color: 0xffe0a0, alpha: 0.75 });
        }
      } else {
        // Rockfall: a shadow crosshair tightens just before the stones land.
        const k = warning ? 1 - Math.max(0, h.timer) / 0.7 : 1;
        g.circle(h.x, h.y, h.radius * (0.4 + k * 0.6)).stroke({
          width: 2,
          color: 0xffb060,
          alpha: 0.7,
        });
        if (warning)
          g.moveTo(h.x, h.y - 90)
            .lineTo(h.x, h.y)
            .stroke({ width: 3, color: 0xffa060, alpha: 0.5 });
      }
    }
  }

  /** A staved barrel with iron hoops, a dark open head and a faint rim pulse. */
  private drawBarrel(g: Graphics, h: Hazard, t: number): void {
    const { x, y } = this.shaken(h);
    g.ellipse(x, y + 11, 14, 5).fill({ color: 0x000000, alpha: 0.35 });
    g.ellipse(x, y, 14, 12).fill({ color: 0x8a5a2a });
    g.ellipse(x, y, 14, 12).stroke({ width: 1.5, color: 0x4a2e16 });
    for (let i = -2; i <= 2; i++) {
      const sx = x + i * 5.4;
      g.moveTo(sx, y - 9)
        .lineTo(sx, y + 9)
        .stroke({ width: 1, color: 0x5e3d1e, alpha: 0.55 });
    }
    g.ellipse(x, y - 5, 14, 4).stroke({ width: 2.5, color: 0x6a5a48, alpha: 0.95 });
    g.ellipse(x, y + 5, 14, 4).stroke({ width: 2.5, color: 0x52443a, alpha: 0.95 });
    for (const bx of [-8, 0, 8]) {
      g.circle(x + bx, y - 5, 0.9).fill({ color: 0x221a14 });
      g.circle(x + bx, y + 5, 0.9).fill({ color: 0x221a14 });
    }
    g.ellipse(x, y - 7, 9, 4).fill({ color: 0x33200f });
    g.ellipse(x, y - 7, 9, 4).stroke({
      width: 1,
      color: 0xffc080,
      alpha: 0.35 + 0.12 * Math.sin(t * 4 + h.id),
    });
    const a0 = Math.PI * 1.05;
    const a1 = Math.PI * 1.45;
    const r = 8;
    g.moveTo(x - 4 + Math.cos(a0) * r, y - 3 + Math.sin(a0) * r)
      .arc(x - 4, y - 3, r, a0, a1)
      .stroke({
        width: 1.5,
        color: 0xd8a060,
        alpha: 0.4,
      });
    this.drawBreakDamage(g, h, 0xffa040, x, y);
  }

  /** A banded supply crate: plank seams, iron corners and a stamped memory mark. */
  private drawCrate(g: Graphics, h: Hazard): void {
    const { x, y } = this.shaken(h);
    g.ellipse(x, y + 12, 15, 5).fill({ color: 0x000000, alpha: 0.35 });
    g.rect(x - 13, y - 11, 26, 22).fill({ color: 0x8a6236 });
    g.rect(x - 13, y - 11, 26, 22).stroke({ width: 1.5, color: 0x452a12 });
    for (const sy of [-4, 3]) {
      g.moveTo(x - 12, y + sy)
        .lineTo(x + 12, y + sy)
        .stroke({ width: 1, color: 0x5e3f20, alpha: 0.8 });
    }
    g.rect(x - 13, y - 11, 26, 3).fill({ color: 0xb98a52, alpha: 0.8 });
    g.moveTo(x - 10, y + 8)
      .lineTo(x + 10, y - 8)
      .stroke({ width: 2.5, color: 0x6c4a28, alpha: 0.9 });
    for (const [ox, oy] of [
      [-13, -11],
      [7, -11],
      [-13, 5],
      [7, 5],
    ]) {
      g.rect(x + ox, y + oy, 6, 6).fill({ color: 0x7a7a86 });
      g.rect(x + ox, y + oy, 6, 6).stroke({ width: 1, color: 0x3a3a44 });
      g.circle(x + ox + 3, y + oy + 3, 1).fill({ color: 0xc8c8d2 });
    }
    g.poly([x, y - 3, x + 4, y + 1, x, y + 5, x - 4, y + 1]).stroke({
      width: 1,
      color: 0xffd98a,
      alpha: 0.5,
    });
    this.drawBreakDamage(g, h, 0xffb060, x, y);
  }

  /** A terracotta urn with a gilded band and a lipful of old dust. */
  private drawUrn(g: Graphics, h: Hazard): void {
    const { x, y } = this.shaken(h);
    g.ellipse(x, y + 13, 11, 4).fill({ color: 0x000000, alpha: 0.35 });
    g.ellipse(x, y + 2, 11, 13).fill({ color: 0xb06a48 });
    g.ellipse(x, y + 2, 11, 13).stroke({ width: 1.5, color: 0x5e3320 });
    g.rect(x - 4, y - 13, 8, 8).fill({ color: 0xa05e40 });
    g.ellipse(x, y - 13, 7, 3).fill({ color: 0x7a4028 });
    g.ellipse(x, y - 13, 7, 3).stroke({ width: 1, color: 0xd89a70, alpha: 0.7 });
    g.ellipse(x, y - 2, 11, 3.5).stroke({ width: 2, color: 0xffd98a, alpha: 0.75 });
    g.ellipse(x, y - 6, 8, 2.5).stroke({ width: 1, color: 0xffe6a8, alpha: 0.6 });
    g.circle(x - 10, y - 4, 3).stroke({ width: 1.5, color: 0x8a4a32 });
    g.circle(x + 10, y - 4, 3).stroke({ width: 1.5, color: 0x8a4a32 });
    g.circle(x - 4, y, 3).fill({ color: 0xe8b090, alpha: 0.28 });
    this.drawBreakDamage(g, h, 0xffc890, x, y);
  }

  /** A memory crystal cluster: violet facets, a lit core and orbiting motes. */
  private drawCrystal(g: Graphics, h: Hazard, t: number): void {
    const { x, y } = this.shaken(h);
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.4 + h.id);
    g.ellipse(x, y + 11, 15, 5).fill({ color: 0x000000, alpha: 0.32 });
    g.circle(x, y + 9, 15).fill({ color: 0xb89cff, alpha: 0.08 + pulse * 0.06 });
    g.poly([x - 13, y + 3, x - 7, y - 10, x - 4, y + 8]).fill({ color: 0x5a44a0 });
    g.poly([x + 14, y + 5, x + 9, y - 6, x + 5, y + 8]).fill({ color: 0x6a52b0 });
    g.poly([x, y - 24, x + 7, y - 8, x + 4, y + 10, x - 5, y + 8, x - 7, y - 6]).fill({
      color: 0x7a5ec8,
    });
    g.poly([x, y - 24, x + 7, y - 8, x + 1, y - 1]).fill({ color: 0xd8c8ff, alpha: 0.9 });
    g.poly([x, y - 16, x + 3, y - 6, x, y + 2, x - 3, y - 6]).fill({
      color: 0xffffff,
      alpha: 0.45 + pulse * 0.35,
    });
    g.poly([x, y - 24, x + 7, y - 8, x + 4, y + 10, x - 5, y + 8, x - 7, y - 6]).stroke({
      width: 1,
      color: 0xe8dcff,
      alpha: 0.75,
    });
    g.circle(x, y - 4, 4 + pulse * 2).fill({ color: 0xfff0ff, alpha: 0.3 + pulse * 0.2 });
    for (let i = 0; i < 3; i++) {
      const a = t * 0.7 + (i / 3) * Math.PI * 2;
      g.circle(x + Math.cos(a) * 16, y - 6 + Math.sin(a) * 9, 1.6).fill({
        color: 0xd8c8ff,
        alpha: 0.35 + pulse * 0.35,
      });
    }
    this.drawBreakDamage(g, h, 0xb89cff, x, y);
  }

  /** A struck prop jitters briefly; the offset rides on the hazard's hit timer. */
  private shaken(h: Hazard): { x: number; y: number } {
    if (!h.hitFlash || prefersReducedMotion()) return { x: h.x, y: h.y };
    const amp = h.hitFlash * 30;
    return {
      x: h.x + Math.sin(this.time * 110 + h.id) * amp,
      y: h.y + Math.cos(this.time * 90 + h.id * 1.7) * amp * 0.4,
    };
  }

  /** Cracks and a hot rim show a breakable has taken a hit. */
  private drawBreakDamage(g: Graphics, h: Hazard, accent: number, x: number, y: number): void {
    if (h.hp >= h.maxHp) return;
    const wear = 1 - h.hp / h.maxHp;
    const da0 = -Math.PI * 0.85;
    const da1 = Math.PI * 0.15;
    const dr = h.radius + 5;
    g.moveTo(x + Math.cos(da0) * dr, y + Math.sin(da0) * dr)
      .arc(x, y, dr, da0, da1)
      .stroke({
        width: 1.5,
        color: accent,
        alpha: 0.3 + wear * 0.5,
      });
    const base = (h.id * 2.399) % (Math.PI * 2);
    for (let i = 0; i < 3; i++) {
      const a = base + i * 2.1;
      const inner = h.radius * 0.15;
      const outer = h.radius * (0.55 + wear * 0.3);
      g.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner)
        .lineTo(x + Math.cos(a + 0.3) * outer, y + Math.sin(a + 0.3) * outer)
        .lineTo(x + Math.cos(a - 0.15) * outer * 0.8, y + Math.sin(a - 0.15) * outer * 0.8)
        .stroke({ width: 1, color: 0x1a1008, alpha: 0.45 + wear * 0.35 });
    }
  }

  private drawBlasts(): void {
    const g = this.hazardsG;
    for (const b of this.world.blasts) {
      const threat = zoneThreatRadius(b.radius);
      const k = 1 - Math.min(1, Math.max(0, b.delay) / 0.7);
      g.circle(b.x, b.y, threat).fill({ color: 0xff5a3a, alpha: 0.1 + k * 0.2 });
      g.circle(b.x, b.y, threat).stroke({ width: 2, color: 0xff8a5a, alpha: 0.8 });
      g.circle(b.x, b.y, threat * k).fill({ color: 0xffb070, alpha: 0.25 });
    }
    const still = prefersReducedMotion();
    for (const m of this.world.mines) {
      const armed = m.arm <= 0;
      const blink = still ? 0.65 : 0.45 + 0.4 * Math.sin(this.time * 12 + m.id);
      if (armed)
        g.circle(m.x, m.y, zoneThreatRadius(MINE_RADIUS)).stroke({
          width: 1.5,
          color: 0xff4a4a,
          alpha: 0.22,
        });
      g.circle(m.x, m.y, 9).fill({ color: 0x2a1010, alpha: 0.9 });
      g.circle(m.x, m.y, 9).stroke({ width: 2, color: armed ? 0xff4a4a : 0x886655, alpha: blink });
      g.circle(m.x, m.y, 3).fill({ color: armed ? 0xff8a6a : 0x665544, alpha: 0.9 });
    }
  }

  /** Bombs: a dark ball with a sparking fuse; the spark speeds up near zero. */
  private drawBombs(): void {
    const g = this.hazardsG;
    const still = prefersReducedMotion();
    for (const b of this.world.bombs) {
      const urgency = Math.max(0, Math.min(1, 1 - b.fuse / 1.4));
      const blink = still
        ? 0.4 + 0.6 * (0.5 + 0.5 * urgency)
        : 0.4 + 0.6 * Math.abs(Math.sin(this.time * (6 + urgency * 18) + b.id));
      // The blast reaches `b.radius + playerRadius`; show the threat ring so the ball is not the only cue.
      const threat = zoneThreatRadius(b.radius);
      g.circle(b.x, b.y, threat).fill({
        color: b.owner === 'player' ? 0x1d4a55 : 0x5a1d1d,
        alpha: 0.08 + 0.1 * urgency,
      });
      g.circle(b.x, b.y, threat).stroke({
        width: 2,
        color: b.owner === 'player' ? 0x9df3ff : 0xff7a6a,
        alpha: 0.18 + 0.25 * urgency,
      });
      g.ellipse(b.x, b.y + 6, 13, 5).fill({ color: 0x000000, alpha: 0.35 });
      g.circle(b.x, b.y, 11).fill({ color: b.owner === 'player' ? 0x2b2a3a : 0x2a1717 });
      g.circle(b.x, b.y, 11).stroke({
        width: 2,
        color: b.owner === 'player' ? 0x9df3ff : 0xff7a6a,
        alpha: 0.85,
      });
      g.circle(b.x + 5, b.y - 12, 3).fill({ color: 0xffd98a, alpha: blink });
      g.circle(b.x, b.y, 7).fill({ color: 0xffa040, alpha: urgency * 0.25 });
    }
  }

  private drawSpawnRune(e: Enemy, x: number, y: number): void {
    const t = 1 - e.stateTime / 0.7;
    this.telegraphs
      .circle(x, y, e.radius * 2.2 * (0.5 + t * 0.5))
      .stroke({ width: 2, color: this.accent, alpha: 0.8 * (1 - t * 0.5) });
    this.telegraphs.circle(x, y, e.radius * 1.2 * t).fill({ color: this.accent, alpha: 0.18 });
  }

  /** Warning shapes during an enemy's windup; they fill in as the attack nears. */
  private drawTelegraph(e: Enemy, x: number, y: number): void {
    const g = this.telegraphs;
    const angle = Math.atan2(e.dirY, e.dirX);
    // Floor lifted 0.25 -> 0.35: thin outlines disappeared on bright frost
    // and sanctuary floors at the start of the windup, when the read matters.
    const total = windupDuration(e);
    const progress = Math.min(1, Math.max(0, 1 - e.stateTime / total));
    const urgency = 0.35 + 0.45 * progress;
    switch (e.attack) {
      case 'strike': {
        const reach = e.def.attackRange + 14 + e.radius;
        g.moveTo(x, y)
          .arc(x, y, reach, angle - 0.95, angle + 0.95)
          .lineTo(x, y)
          .fill({ color: TELEGRAPH_COLOR, alpha: urgency * 0.45 });
        // Contact-radius edge rays: the arc test slack bulges past ±0.95.
        for (const edge of [angle - 0.95, angle + 0.95]) {
          g.moveTo(x, y)
            .lineTo(x + Math.cos(edge) * reach, y + Math.sin(edge) * reach)
            .stroke({ width: 22, color: TELEGRAPH_COLOR, alpha: urgency * 0.45 });
        }
        // Advancing arc contour as the swing readies
        const progressReach = reach * (0.3 + 0.7 * progress);
        g.arc(x, y, progressReach, angle - 0.95, angle + 0.95).stroke({
          width: 3,
          color: 0xffa070,
          alpha: urgency * 0.9,
        });
        break;
      }
      case 'combo': {
        // A player-style three-hit chain: each swing resolves from the
        // centre the sim advances to (14px steps), so draw all three
        // advancing sectors plus the full-union edge rays.
        const reach = e.def.attackRange + 18 + 12;
        // Replay the sim's 14px advance steps on a collision clone so
        // wall-blocked centres match where the swings actually resolve.
        const clone = { x, y, radius: e.radius };
        for (let k = 0; k < 3; k++) {
          const a = angle + [-0.4, 0.4, 0][k];
          const stepScale = moveScaleAfter(e.status ?? NO_STATUS, (ACTIVE.combo * (k + 1)) / 3);
          // Fill each swing's own sector at its advancing centre (±1.0 covers
          // the contact slack); drawing the union at the origin overdraws.
          g.moveTo(clone.x, clone.y)
            .arc(clone.x, clone.y, reach, a - 1, a + 1)
            .lineTo(clone.x, clone.y)
            .fill({ color: TELEGRAPH_COLOR, alpha: urgency * 0.22 });
          g.moveTo(clone.x, clone.y)
            .arc(clone.x, clone.y, reach, a - 0.9, a + 0.9)
            .lineTo(clone.x, clone.y)
            .stroke({ width: 1.5, color: 0xffb0c8, alpha: urgency * (0.45 + k * 0.15) });
          for (const edge of [a - 1, a + 1]) {
            g.moveTo(clone.x, clone.y)
              .lineTo(clone.x + Math.cos(edge) * reach, clone.y + Math.sin(edge) * reach)
              .stroke({ width: 22, color: TELEGRAPH_COLOR, alpha: urgency * 0.38 });
          }
          moveAndCollide(
            this.world.grid,
            clone,
            Math.cos(a) * 14 * stepScale,
            Math.sin(a) * 14 * stepScale,
            'enemy'
          );
        }
        break;
      }
      case 'dashStrike': {
        // A committed closing lane: leave it sideways, not backward. The lane
        // matches the real travel distance so it never over-promises danger.
        const threat = dashStrikeThreatRange(e.def, e.radius);
        const length = sweepLaneLength(
          this.world.grid,
          x,
          y,
          Math.atan2(e.dirY, e.dirX),
          (threat - (e.radius + 15)) * travelScaleOver(e.status ?? NO_STATUS, ACTIVE.dashStrike) +
            (e.radius + 15)
        );
        const w = e.radius + 15;
        const nx = -e.dirY * w;
        const ny = e.dirX * w;
        const ex = x + e.dirX * length;
        const ey = y + e.dirY * length;
        g.poly([x + nx, y + ny, ex + nx, ey + ny, ex - nx, ey - ny, x - nx, y - ny]).fill({
          color: TELEGRAPH_COLOR,
          alpha: urgency * 0.34,
        });
        for (let i = 1; i <= 3; i++) {
          const px = x + e.dirX * (length / 3) * i;
          const py = y + e.dirY * (length / 3) * i;
          g.moveTo(px - nx * 0.7, py - ny * 0.7)
            .lineTo(px + e.dirX * 7, py + e.dirY * 7)
            .lineTo(px + nx * 0.7, py + ny * 0.7)
            .stroke({ width: 2, color: 0xffd0e0, alpha: urgency * 0.85 });
        }
        break;
      }
      case 'slam': {
        const r = zoneThreatRadius(slamRadius(e));
        g.circle(x, y, r).fill({ color: TELEGRAPH_COLOR, alpha: urgency * 0.35 });
        g.circle(x, y, r).stroke({ width: 2, color: TELEGRAPH_COLOR, alpha: 0.8 });
        // Expanding inner shockwave indicator ring
        const progressR = r * (0.2 + 0.8 * progress);
        g.circle(x, y, progressR).stroke({ width: 1.5, color: 0xffe0a0, alpha: urgency * 0.85 });
        break;
      }
      case 'lunge':
      case 'charge': {
        const laneThreat =
          e.attack === 'charge' ? chargeRange(e.def, e.radius) : lungeThreatRange(e.def, e.radius);
        const length = sweepLaneLength(
          this.world.grid,
          x,
          y,
          Math.atan2(e.dirY, e.dirX),
          (laneThreat - (e.radius + 15)) *
            travelScaleOver(
              e.status ?? NO_STATUS,
              e.attack === 'charge' ? ACTIVE.charge : ACTIVE.lunge
            ) +
            (e.radius + 15)
        );
        const w = e.radius + 15;
        const nx = -e.dirY * w;
        const ny = e.dirX * w;
        const ex = x + e.dirX * length;
        const ey = y + e.dirY * length;
        g.poly([x + nx, y + ny, ex + nx, ey + ny, ex - nx, ey - ny, x - nx, y - ny]).fill({
          color: TELEGRAPH_COLOR,
          alpha: urgency * 0.4,
        });
        g.poly([x + nx, y + ny, ex + nx, ey + ny, ex - nx, ey - ny, x - nx, y - ny]).stroke({
          width: 2.5,
          color: 0xffa070,
          alpha: urgency * 0.8,
        });
        break;
      }
      case 'shot':
      case 'spread':
      case 'volley':
      case 'bolt': {
        const offsets = e.attack === 'spread' ? [-0.32, 0, 0.32] : [0];
        for (const o of offsets) {
          const dx = Math.cos(angle + o);
          const dy = Math.sin(angle + o);
          const laneSpeed =
            e.attack === 'bolt'
              ? 430
              : e.attack === 'volley'
                ? phaseTuning(e).speed + 40
                : e.attack === 'spread'
                  ? e.isBoss
                    ? phaseTuning(e).speed + 20
                    : 210
                  : 230;
          const length = clipLaneToRoom(
            x,
            y,
            dx,
            dy,
            laneSpeed * ENEMY_PROJECTILE_LIFE,
            this.world.currentRoom()
          );
          g.moveTo(x, y)
            .lineTo(x + dx * length, y + dy * length)
            .stroke({
              width: e.attack === 'bolt' ? 2 : 3,
              color: TELEGRAPH_COLOR,
              alpha: urgency * 0.8,
            });
        }
        break;
      }
      case 'ring':
        g.circle(x, y, ringTelegraphRadius(e.radius, progress)).stroke({
          width: 3,
          color: TELEGRAPH_COLOR,
          alpha: urgency,
        });
        break;
      case 'summon':
        g.circle(x, y, 70).stroke({ width: 2, color: this.accent, alpha: urgency });
        break;
      case 'beam': {
        const width = (e.isBoss ? 34 : 24) + 22;
        const length = sweepLaneLength(this.world.grid, x, y, angle, BEAM_LENGTH + width / 2);
        // Taper to nothing well before the far end: a lane leaving the screen
        // should read as "danger continues", not as a hard bright border.
        const segments = 8;
        for (let i = 0; i < segments; i++) {
          const a0 = (length / segments) * i;
          const a1 = (length / segments) * (i + 1);
          const fade = Math.pow(1 - i / segments, 1.7);
          g.moveTo(x + Math.cos(angle) * a0, y + Math.sin(angle) * a0)
            .lineTo(x + Math.cos(angle) * a1, y + Math.sin(angle) * a1)
            .stroke({
              width,
              color: TELEGRAPH_COLOR,
              alpha: urgency * 0.34 * fade,
            });
        }
        // The bright core stops early; beyond it only the soft lane remains.
        g.moveTo(x, y)
          .lineTo(x + Math.cos(angle) * length * 0.55, y + Math.sin(angle) * length * 0.55)
          .stroke({ width: 3, color: 0xffd0d0, alpha: urgency * 0.85 });
        break;
      }
      case 'mortar': {
        // Blasts land across the locked aim point (frozen when tracking
        // stops), not the live walker: the warning sits where the sim strikes.
        const p = this.world.player;
        const ax = e.aimX ?? p.x;
        const ay = e.aimY ?? p.y;
        const aim = Math.atan2(ay - y, ax - x);
        const perp = aim + Math.PI / 2;
        const ring = mortarRadius(e.isBoss);
        const threat = zoneThreatRadius(ring);
        for (const point of mortarRingPoints(ax, ay, perp, ring, this.world.currentRoom())) {
          g.circle(point.x, point.y, threat).fill({
            color: TELEGRAPH_COLOR,
            alpha: urgency * 0.12,
          });
          g.circle(point.x, point.y, threat).stroke({
            width: 2,
            color: TELEGRAPH_COLOR,
            alpha: urgency,
          });
        }
        break;
      }
      case 'mines': {
        // Mines land around the locked aim point, so the warning shows the
        // exact three landing points the sim will use.
        const p = this.world.player;
        const ax = e.aimX ?? p.x;
        const ay = e.aimY ?? p.y;
        for (const a of mineOffsets(e)) {
          g.circle(
            ax + Math.cos(a) * MINE_DISTANCE,
            ay + Math.sin(a) * MINE_DISTANCE,
            zoneThreatRadius(MINE_RADIUS)
          ).fill({
            color: 0xffb060,
            alpha: urgency * 0.1,
          });
          g.circle(
            ax + Math.cos(a) * MINE_DISTANCE,
            ay + Math.sin(a) * MINE_DISTANCE,
            zoneThreatRadius(MINE_RADIUS)
          ).stroke({
            width: 2,
            color: 0xffb060,
            alpha: urgency,
          });
        }
        break;
      }
      case 'spiral': {
        // Warm danger ring with one marker per real bullet, so the gaps in
        // the tell are the gaps in the attack (and there are none).
        const radius = e.radius + 24;
        g.circle(x, y, radius).stroke({ width: 3, color: 0xff8a5a, alpha: urgency });
        for (const a of spiralAngles(e)) {
          g.moveTo(x + Math.cos(a) * (radius + 6), y + Math.sin(a) * (radius + 6))
            .lineTo(x + Math.cos(a) * (radius + 26), y + Math.sin(a) * (radius + 26))
            .stroke({ width: 2, color: 0xffb060, alpha: urgency * 0.9 });
          g.circle(x + Math.cos(a) * (radius + 30), y + Math.sin(a) * (radius + 30), 3).fill({
            color: 0xffe0a0,
            alpha: urgency,
          });
        }
        break;
      }
      case 'blink': {
        // 1. Collapsing void singularity at the caster's origin
        const collapseR = Math.max(4, e.radius * 1.8 * Math.max(0.1, 1 - progress));
        g.circle(x, y, collapseR).stroke({
          width: 2,
          color: 0xbfa0ff,
          alpha: urgency * 0.9,
        });
        g.circle(x, y, collapseR * 0.5).fill({
          color: 0x8a5aff,
          alpha: urgency * 0.4,
        });

        // 2. Incoming strike zone at the landing point locked at windup.
        // The old tell centred this on the player, but the boss can land 58px
        // away, so the real 86px strike zone extended past the warning.
        const p = this.world.player;
        const tx = e.blinkX ?? p.x;
        const ty = e.blinkY ?? p.y;
        const strikeR = 86;
        g.moveTo(x, y)
          .lineTo(tx, ty)
          .stroke({ width: 1.5, color: 0xbfa0ff, alpha: urgency * 0.45 });
        g.circle(tx, ty, strikeR).fill({
          color: 0x7a3aff,
          alpha: urgency * 0.18,
        });
        g.circle(tx, ty, strikeR).stroke({
          width: 2,
          color: 0xbfa0ff,
          alpha: urgency * 0.85,
        });
        const lockR = strikeR * (0.3 + 0.7 * progress);
        g.circle(tx, ty, lockR).stroke({
          width: 1.5,
          color: 0x9df3ff,
          alpha: urgency * 0.9,
        });
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2 + (prefersReducedMotion() ? 0 : this.time * 2);
          g.moveTo(tx + Math.cos(a) * (strikeR - 6), ty + Math.sin(a) * (strikeR - 6))
            .lineTo(tx + Math.cos(a) * (strikeR + 6), ty + Math.sin(a) * (strikeR + 6))
            .stroke({ width: 2, color: 0xffe6ff, alpha: urgency });
        }
        break;
      }
      case 'bomb': {
        // The lane ends where the drag actually stops the bomb, and the
        // blast disc is drawn at its threat radius around that landing.
        const landing = this.world.predictBombLanding(
          x + Math.cos(angle) * 18,
          y + Math.sin(angle) * 18,
          Math.cos(angle) * 260,
          Math.sin(angle) * 260,
          1.55,
          this.world.bombs
        );
        g.moveTo(x, y)
          .lineTo(landing.x, landing.y)
          .stroke({ width: 10, color: 0xffa060, alpha: urgency * 0.3 });
        g.circle(landing.x, landing.y, zoneThreatRadius(62)).stroke({
          width: 2,
          color: 0xffa060,
          alpha: urgency,
        });
        g.circle(x, y, 26).stroke({ width: 2, color: 0xffa060, alpha: urgency });
        break;
      }
      case 'swarm':
        g.circle(x, y, 56).stroke({ width: 2, color: 0xffc070, alpha: urgency });
        break;
      case 'hook': {
        // A tether along the lane locked at windup commit, live player as fallback.
        const p = this.world.player;
        const dx = (e.aimX ?? p.x) - x;
        const dy = (e.aimY ?? p.y) - y;
        const dist = Math.hypot(dx, dy);
        const reach = Math.min(330, dist);
        const hx = x + (dx / (dist || 1)) * reach;
        const hy = y + (dy / (dist || 1)) * reach;
        g.moveTo(x, y)
          .lineTo(hx, hy)
          .stroke({ width: 2 * HOOK_TOLERANCE, color: 0xff8a8a, alpha: urgency * 0.18 });
        g.moveTo(x, y).lineTo(hx, hy).stroke({ width: 3, color: 0xff8a8a, alpha: urgency });
        g.circle(hx, hy, 24).stroke({ width: 2, color: 0xffb060, alpha: urgency });
        break;
      }
      case 'quake': {
        // Four delayed eruptions in a line toward the player; only the rings
        // that land inside the arena are reachable, so clip the rest.
        const points = quakeRingPoints(
          x,
          y,
          Math.cos(angle),
          Math.sin(angle),
          this.world.currentRoom()
        );
        for (const [index, point] of points.entries()) {
          g.circle(point.x, point.y, zoneThreatRadius(QUAKE_RADIUS)).stroke({
            width: 2,
            color: 0xff8a5a,
            alpha: urgency * (1 - (index + 1) * 0.12),
          });
        }
        break;
      }
      case 'fan': {
        for (const o of [-0.5, -0.25, 0, 0.25, 0.5]) {
          const fanLen = (e.isBoss ? phaseTuning(e).speed + 10 : 210) * ENEMY_PROJECTILE_LIFE;
          g.moveTo(x, y)
            .lineTo(x + Math.cos(angle + o) * fanLen, y + Math.sin(angle + o) * fanLen)
            .stroke({ width: 3, color: 0xff7a5a, alpha: urgency * 0.7 });
        }
        break;
      }
      case 'wall': {
        // A curtain across the lane, with a visible gap to dive through.
        // The guide sits on the true gap center from the shared helper, so
        // it always marks the lane the sim actually leaves open.
        const nx = Math.cos(angle + Math.PI / 2);
        const ny = Math.sin(angle + Math.PI / 2);
        const gap = wallGapIndex(e.id);
        for (let i = 0; i < WALL_BOLT_OFFSETS.length; i++) {
          if (i === gap || i === gap + 1) continue;
          const ox = x + nx * WALL_BOLT_OFFSETS[i];
          const oy = y + ny * WALL_BOLT_OFFSETS[i];
          g.moveTo(ox, oy)
            .lineTo(ox + Math.cos(angle) * 90, oy + Math.sin(angle) * 90)
            .stroke({ width: 10, color: 0xff8a5a, alpha: urgency * 0.35 });
        }
        const guide = wallGapGuideSegment(x, y, angle, e.id);
        g.moveTo(guide.fromX, guide.fromY)
          .lineTo(guide.toX, guide.toY)
          .stroke({ width: 2, color: 0x9df3ff, alpha: urgency * 0.8 });
        break;
      }
      case 'pillars': {
        for (let i = 1; i <= 5; i++) {
          const side = i % 2 === 0 ? 44 : -44;
          g.circle(
            x + Math.cos(angle) * 58 * i + Math.cos(angle + Math.PI / 2) * side,
            y + Math.sin(angle) * 58 * i + Math.sin(angle + Math.PI / 2) * side,
            zoneThreatRadius(PILLARS_RADIUS)
          ).stroke({ width: 2, color: 0xff9a5a, alpha: urgency * (1 - i * 0.1) });
        }
        break;
      }
      case 'sweep': {
        const span = SWEEP_SPAN;
        const cap = sweepBeamWidth(e.isBoss) / 2 + 11;
        // Lane-profile polygon: sample the sim lane every ~2 degrees and
        // fill out to lane+cap per ray, so doorways and pillars shape the
        // warning instead of a max-radius pie overdrawing them.
        const points: number[] = [x, y];
        const jambStrokes: Array<[number, number, number, number]> = [];
        let prevR = -1;
        let prevPx = x;
        let prevPy = y;
        for (let i = 0; i <= 52; i++) {
          const ray = angle - span / 2 + (span * i) / 52;
          const r = sweepLaneLength(this.world.grid, x, y, ray) + cap;
          const px = x + Math.cos(ray) * r;
          const py = y + Math.sin(ray) * r;
          // Lane discontinuity (doorway jamb/pillar edge): the radial
          // polygon cuts the corner, so capsule-stroke the jump segment.
          if (prevR >= 0 && Math.abs(r - prevR) > 24) jambStrokes.push([prevPx, prevPy, px, py]);
          prevR = r;
          prevPx = px;
          prevPy = py;
          points.push(px, py);
        }
        g.poly(points).fill({ color: 0xff6a4a, alpha: urgency * 0.22 });
        for (const [jx0, jy0, jx1, jy1] of jambStrokes) {
          // Refine the jump into sub-strokes so the capsule strip fills the
          // jamb corner instead of chording across it.
          for (let k = 0; k < 8; k++) {
            const t0 = k / 8;
            const t1 = (k + 1) / 8;
            g.moveTo(jx0 + (jx1 - jx0) * t0, jy0 + (jy1 - jy0) * t0)
              .lineTo(jx0 + (jx1 - jx0) * t1, jy0 + (jy1 - jy0) * t1)
              .stroke({ width: 2 * cap, color: 0xff6a4a, alpha: urgency * 0.22 });
          }
        }
        // Capsule edges: the hit cone bulges by asin(cap/r) past the span
        // edge near the boss, so stroke both edge capsules and cap discs.
        g.circle(x, y, cap).fill({ color: 0xff6a4a, alpha: urgency * 0.22 });
        for (const edge of [angle - span / 2, angle + span / 2]) {
          const edgeLen = sweepLaneLength(this.world.grid, x, y, edge);
          const ex = x + Math.cos(edge) * edgeLen;
          const ey = y + Math.sin(edge) * edgeLen;
          g.moveTo(x, y)
            .lineTo(ex, ey)
            .stroke({ width: 2 * cap, color: 0xff6a4a, alpha: urgency * 0.22 });
          g.circle(ex, ey, cap).fill({ color: 0xff6a4a, alpha: urgency * 0.22 });
        }
        break;
      }
    }
  }

  /** The live rotating beam while a sweep resolves. */
  private drawSweepBeam(e: Enemy, x: number, y: number): void {
    const angle = sweepBeamAngle(e);
    const range = sweepLaneLength(this.world.grid, x, y, angle);
    const g = this.telegraphs;
    const cap = sweepBeamWidth(e.isBoss) / 2 + 11;
    const reach = range + cap;
    g.moveTo(x, y)
      .lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach)
      .stroke({ width: sweepBeamWidth(e.isBoss) + 22, color: 0xff7a4a, alpha: 0.4 });
    g.moveTo(x, y)
      .lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach)
      .stroke({ width: 3, color: 0xffe0c0, alpha: 0.9 });
  }

  private drawHealthBar(e: Enemy, x: number, y: number): void {
    const w = Math.max(28, e.radius * 2.4);
    const h = e.isBoss ? 6 : 4;
    const ratio = Math.max(0, Math.min(1, e.health / e.maxHealth));
    const visualHeight = e.def.displayHeight * (e.elite ? 1.15 : 1);
    const top = y - visualHeight * 0.95 - 8;
    this.bars.rect(x - w / 2 - 2, top - 2, w + 4, h + 4).fill({ color: 0x000000, alpha: 0.82 });
    this.bars.rect(x - w / 2 - 1, top - 1, w + 2, h + 2).fill({ color: 0x1a1622, alpha: 0.92 });
    this.bars.rect(x - w / 2, top, w * ratio, h).fill({ color: e.elite ? 0xffc84a : 0xff4d5e });
    this.bars.rect(x - w / 2, top, w * ratio, 1).fill({ color: 0xffffff, alpha: 0.3 });
  }

  private syncProjectiles(alpha: number): void {
    const fx = fxTextures();
    this.sync(
      this.projectiles,
      this.world.projectiles,
      this.overlay,
      (b: Projectile) => {
        const root = new Container();
        const color = b.owner === 'player' ? PLAYER_COLOR : ENEMY_SHOT_COLOR;
        const thin = b.owner === 'enemy' && Math.hypot(b.vx, b.vy) >= 400;
        const tail = new Sprite(fx.comet);
        tail.anchor.set(0.18, 0.5);
        tail.blendMode = 'add';
        tail.tint = color;
        tail.width = b.radius * 7.5;
        tail.height = b.radius * 3.4 * (thin ? 0.55 : 1);
        const halo = new Sprite(fx.glow);
        halo.anchor.set(0.5);
        halo.width = halo.height = b.radius * 7 * (thin ? 0.65 : 1);
        halo.tint = color;
        halo.blendMode = 'add';
        const core = new Graphics()
          .circle(0, 0, b.radius * 0.8 * (thin ? 0.6 : 1))
          .fill({ color: 0xffffff });
        root.addChild(tail, halo, core);
        return root;
      },
      (b, root) => {
        const pos = this.lerp(b.id, b.x, b.y, alpha);
        root.position.set(pos.x, pos.y);
        root.alpha = Math.min(1, b.life * 4);
        const tail = root.children[0] as Sprite;
        const still = prefersReducedMotion();
        if (tail) {
          tail.rotation = Math.atan2(b.vy, b.vx) + Math.PI;
          tail.alpha = still ? 0.65 : 0.65 + 0.35 * Math.sin(this.time * 24 + b.id);
        }
      }
    );
  }

  private syncPickups(): void {
    const ui = this.sprites.ui;
    this.sync(
      this.pickups,
      this.world.pickups,
      this.ground,
      (item: Pickup) => {
        const root = new Container();
        let color: number;
        if (item.kind === 'shard') color = 0xb89cff;
        else if (item.kind === 'fragment') color = 0xffd98a;
        else if (item.kind === 'bomb') color = 0xffa060;
        else if (item.kind === 'trap') color = 0xffe08a;
        else if (item.kind === 'mana') color = 0x4fb8ff;
        else if (item.kind === 'equipment') {
          const rarity = item.equipment ? equipmentDef(item.equipment.defId).rarity : 'common';
          color = rarity === 'epic' ? 0xd86cff : rarity === 'rare' ? 0x45caff : 0xffd060;
        } else {
          color = 0xff5a6a;
        }

        const glowSize = item.kind === 'fragment' ? 120 : item.kind === 'equipment' ? 76 : 40;
        const glowAlpha = item.kind === 'fragment' ? 0.6 : item.kind === 'equipment' ? 0.55 : 0.45;
        root.addChild(this.glow(color, glowSize, glowAlpha));

        if (item.kind === 'bomb' || item.kind === 'trap' || item.kind === 'equipment') {
          const g = new Graphics();
          if (item.kind === 'bomb') {
            g.circle(0, 0, 8).fill({ color: 0x241f2e });
            g.circle(0, 0, 8).stroke({ width: 2, color });
            g.circle(4, -8, 2).fill({ color: 0xffd98a });
          } else if (item.kind === 'trap') {
            g.circle(0, 0, 9).stroke({ width: 2, color });
            for (let i = 0; i < 6; i++) {
              const a = (i / 6) * Math.PI * 2;
              g.moveTo(Math.cos(a) * 3, Math.sin(a) * 3)
                .lineTo(Math.cos(a) * 9, Math.sin(a) * 9)
                .stroke({ width: 1.5, color });
            }
          } else {
            // Equipment relic: faceted jewel emblem on an ornate bezel
            const rarity = item.equipment ? equipmentDef(item.equipment.defId).rarity : 'common';
            const rim = rarity === 'epic' ? 0xffc8ff : rarity === 'rare' ? 0xbbf3ff : 0xffebb8;
            g.poly([0, -12, 9, 0, 0, 12, -9, 0]).fill({ color: 0x161022 });
            g.poly([0, -12, 9, 0, 0, 12, -9, 0]).stroke({ width: 1.6, color: rim });
            g.poly([0, -8, 6, 0, 0, 8, -6, 0]).fill({ color });
            g.poly([0, -8, 6, 0, 0, 0]).fill({ color: 0xffffff, alpha: 0.65 });
            g.circle(0, 0, 1.8).fill({ color: 0xffffff });
          }
          root.addChild(g);
        } else {
          const texture: Texture | undefined =
            item.kind === 'shard'
              ? ui.fragment_shard
              : item.kind === 'fragment'
                ? ui.memory_fragment
                : item.kind === 'mana'
                  ? ui.mana
                  : ui.health;
          if (texture) {
            const s = new Sprite(texture);
            s.anchor.set(0.5);
            // Shards were 14px and vanished next to 30px fragments; 18px
            // keeps the value hierarchy while staying pickup-readable.
            const size =
              item.kind === 'fragment'
                ? 30
                : item.kind === 'shard'
                  ? 18
                  : item.kind === 'potion'
                    ? 22
                    : 16;
            s.width = s.height = size;
            root.addChild(s);
          }
        }
        return root;
      },
      (item, root) => {
        const still = prefersReducedMotion();
        const bob = still
          ? 0
          : item.kind === 'fragment'
            ? Math.sin(this.time * 3 + item.id) * 4
            : item.kind === 'equipment'
              ? Math.sin(this.time * 2.6 + item.id) * 3.5
              : item.kind === 'shard'
                ? Math.sin(this.time * 3.6 + item.id) * 2.5
                : item.kind === 'potion'
                  ? Math.sin(this.time * 2.8 + item.id) * 2.2
                  : Math.sin(this.time * 2.2 + item.id) * 1.2;
        root.position.set(item.x, item.y + bob);
        // Feet-basis depth sort, matching actors/decor/interactables.
        root.zIndex = item.y;
        if (item.kind === 'shard' || item.kind === 'equipment') {
          root.rotation = still ? 0 : Math.sin(this.time * 2.2 + item.id) * 0.12;
        }
        if (root.children[0]) {
          const pulse = still
            ? 0.5
            : item.kind === 'fragment'
              ? 0.45 + 0.25 * Math.sin(this.time * 4 + item.id)
              : item.kind === 'equipment'
                ? 0.42 + 0.22 * Math.sin(this.time * 3.8 + item.id)
                : item.kind === 'shard'
                  ? 0.38 + 0.18 * Math.sin(this.time * 4.5 + item.id)
                  : 0.35 + 0.15 * Math.sin(this.time * 3 + item.id);
          root.children[0].alpha = pulse;
        }
      }
    );
  }

  private syncInteractables(): void {
    const still = prefersReducedMotion();
    const props = this.sprites.props;
    this.sync(
      this.interactables,
      this.world.interactables,
      this.actors,
      (it: Interactable) => {
        const root = new Container();
        if (it.kind === 'portal') {
          root.addChild(this.glow(this.accent, 220, 0.7));
          const rift = new Sprite(props.void_rift);
          rift.anchor.set(0.5);
          rift.width = rift.height = 84;
          root.addChild(rift);
          const runeOrbit = new Sprite(fxTextures().rune);
          runeOrbit.anchor.set(0.5);
          runeOrbit.width = runeOrbit.height = 110;
          runeOrbit.tint = this.accent;
          runeOrbit.blendMode = 'add';
          runeOrbit.alpha = 0.4;
          root.addChild(runeOrbit);
        } else {
          const look = interactableLook(it);
          root.addChild(makeShadow(look.size * 0.4));
          root.addChild(this.glow(look.glow, 140, it.kind === 'chest' ? 0.45 : 0.3));
          const texture = (props as unknown as Record<string, Texture>)[look.prop];
          if (texture) {
            const s = new Sprite(texture);
            // Feet-basis anchor shared with decor/props (0.5, 0.86) so
            // y-close overlap sorts without a 2-10px pop.
            s.anchor.set(0.5, 0.86);
            s.width = s.height = look.size;
            root.addChild(s);
          }
          if (hasWaterEffect(it.kind, it.structureId) || it.kind === 'chest') {
            root.addChild(new Graphics());
          }
        }
        if (it.label) {
          const label = new Text({
            text: it.label,
            style: {
              fontFamily: 'Cinzel, Georgia, serif',
              fontSize: 11,
              fill: 0xffe3a0,
              stroke: { color: 0x000000, width: 3 },
            },
          });
          label.anchor.set(0.5);
          label.resolution = 2;
          // The exit sign sits above its arch so it never covers the doorway.
          label.position.set(0, it.kind === 'npc' ? -70 : -112);
          root.addChild(label);
          this.labels.push({ text: label, at: it });
        }
        return root;
      },
      (it, root) => {
        root.position.set(it.x, it.y);
        root.zIndex = it.y;
        if (it.kind === 'portal') {
          root.children[1].rotation = still ? 0 : this.time * 0.8;
          root.children[0].alpha = still ? 0.55 : 0.55 + 0.2 * Math.sin(this.time * 3);
          if (root.children[2]) {
            root.children[2].rotation = still ? 0 : -this.time * 0.45;
            root.children[2].alpha = still ? 0.3 : 0.3 + 0.15 * Math.sin(this.time * 2.2);
          }
        } else {
          if (it.kind === 'lever') {
            const s = root.children[2] as Sprite | undefined;
            if (s) s.scale.x = it.used ? -Math.abs(s.scale.x) : Math.abs(s.scale.x);
            if (root.children[1]) {
              root.children[1].alpha = it.used
                ? 0.06
                : still
                  ? 0.35
                  : 0.35 + 0.15 * Math.sin(this.time * 3);
            }
          } else {
            // Spent chests and wells go dark.
            root.children[1].alpha = it.used
              ? 0
              : still
                ? 0.3
                : 0.3 + 0.12 * Math.sin(this.time * 2.5);
            root.children[2].alpha = it.used ? 0.55 : 1;
            if (it.kind === 'cache')
              (root.children[1] as { tint: number }).tint = it.armed ? 0xff3b3b : 0xff8a5a;
            if (
              it.kind === 'npc' ||
              it.kind === 'merchant' ||
              it.kind === 'wayfarer' ||
              it.kind === 'ferryman'
            ) {
              const resident = root.children[2] as Sprite | undefined;
              if (resident) residentMotion(resident, it, this.time);
            }
          }
          if (it.kind === 'chest') {
            const fx = root.children[3] as Graphics | undefined;
            if (fx && fx instanceof Graphics) {
              fx.clear();
              if (it.used) {
                const pulse = still ? 0.5 : 0.5 + 0.5 * Math.sin(this.time * 3 + it.id);
                fx.rect(-14, -54, 28, 30).fill({ color: 0xffd98a, alpha: 0.12 + 0.08 * pulse });
                for (let i = 0; i < 3; i++) {
                  const progress = still
                    ? (i + 0.5) / 3
                    : (this.time * 0.8 + i * 0.33 + (it.id % 5) * 0.2) % 1;
                  const py = -24 - progress * 32;
                  const px = still ? (i - 1) * 5 : Math.sin(this.time * 4 + i * 2) * 8;
                  fx.circle(px, py, 1.2).fill({ color: 0xffffff, alpha: (1 - progress) * 0.8 });
                }
              } else {
                const gleam = still ? 0.6 : 0.4 + 0.4 * Math.sin(this.time * 3.5 + it.id);
                fx.circle(0, -18, 2.5).fill({ color: 0xfff0b0, alpha: gleam });
              }
            }
          }
          if (hasWaterEffect(it.kind, it.structureId)) {
            const water = root.children[3] as Graphics | undefined;
            if (water && water instanceof Graphics) {
              water.clear();
              const wy = -18;
              const rx = 18;
              const ry = 8;
              const waterColor = 0x1b587a;
              const waterRim = 0x9df3ff;
              const baseAlpha = it.used ? 0.4 : 0.85;
              water.ellipse(0, wy, rx, ry).fill({ color: waterColor, alpha: baseAlpha });
              if (!it.used) {
                for (let i = 0; i < 3; i++) {
                  const progress = still ? (i + 0.5) / 3 : (this.time * 0.9 + i * 0.33) % 1;
                  const rippleRx = 3 + (rx - 4) * progress;
                  const rippleRy = 1.5 + (ry - 2) * progress;
                  const ripAlpha = (1 - progress) * 0.7;
                  water.ellipse(0, wy, rippleRx, rippleRy).stroke({
                    width: 1.2,
                    color: waterRim,
                    alpha: ripAlpha,
                  });
                }
                for (let i = 0; i < 3; i++) {
                  const a = still ? i * 2.1 : this.time * 2 + i * 2.1;
                  const gx = Math.cos(a) * (rx * 0.5);
                  const gy = wy + Math.sin(a) * (ry * 0.5);
                  water.circle(gx, gy, 1.2).fill({
                    color: 0xffffff,
                    alpha: still ? 0.65 : 0.65 + 0.35 * Math.sin(this.time * 6 + i),
                  });
                }
              }
            }
          }
        }
      }
    );
  }

  /** Creates, updates and removes display objects to mirror an entity list. */
  private sync<T extends { id: number }>(
    tracked: Map<number, Tracked>,
    items: readonly T[],
    layer: Container,
    create: (item: T) => Container,
    update: (item: T, root: Container) => void
  ): void {
    for (const t of tracked.values()) t.seen = false;
    for (const item of items) {
      let t = tracked.get(item.id);
      if (!t) {
        t = { root: create(item), seen: true };
        tracked.set(item.id, t);
        layer.addChild(t.root);
      }
      t.seen = true;
      update(item, t.root);
    }
    for (const [id, t] of tracked) {
      if (t.seen) continue;
      t.root.destroy({ children: true });
      tracked.delete(id);
      this.previous.delete(id);
    }
  }

  /** World labels are hidden while any menu is open, so they cannot bleed through panels. */
  setLabelsVisible(visible: boolean): void {
    this.labelsEnabled = visible;
    if (!visible) for (const label of this.labels) label.text.visible = false;
  }

  /** Names fade in as the walker approaches, and never sit under the prompt. */
  private updateLabels(): void {
    const p = this.world.player;
    for (const label of this.labels) {
      const distance = Math.hypot(label.at.x - p.x, label.at.y - p.y);
      const near = this.labelsEnabled && distance > 54 && distance < 260;
      label.text.visible = near;
      if (near) label.text.alpha = Math.min(1, (260 - distance) / 60);
    }
  }

  destroy(): void {
    for (const layer of [this.ground, this.actors, this.overlay]) layer.destroy({ children: true });
  }
}
