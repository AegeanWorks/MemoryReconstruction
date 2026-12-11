/**
 * Combat contract shared by the player and enemy logic.
 *
 * `Arena` is what the World exposes to actors; keeping it an interface lets
 * player.ts and enemies.ts stay free of any import of world.ts.
 */
import type { Enemy, Player, Projectile } from './entities';
import type { SimEvent } from './events';
import type { Rng } from './rng';
import type { RunState } from './run';
import type { TileGrid } from './tiles';

export type DamageSource = 'melee' | 'bolt' | 'dash' | 'shockwave' | 'hazard';

export interface Arena {
  readonly grid: TileGrid;
  readonly rng: Rng;
  readonly player: Player;
  readonly enemies: readonly Enemy[];
  readonly run: RunState;
  /** Interior rectangle of the room containing a pixel point, if any. */
  roomBoundsAt(x: number, y: number): { x: number; y: number; w: number; h: number } | undefined;
  emit(event: SimEvent): void;
  /** Applies damage, knockback, lifesteal and kill rewards. Returns damage dealt. */
  damageEnemy(
    enemy: Enemy,
    amount: number,
    source: DamageSource,
    crit: boolean,
    knockback: number,
    preScaled?: boolean,
    knockDirX?: number,
    knockDirY?: number,
    /** Rage multiplier captured when the attack committed (defaults live). */
    rageScale?: number,
    /** Knockback factor captured when the attack committed (defaults to live rage). */
    knockScale?: number,
    /** Lifesteal captured when the swing committed (defaults live). */
    lifesteal?: number
  ): number;
  /**
   * Applies damage unless the player is invulnerable; knockback points away
   * from (fromX, fromY). Enemy attacks pass `grazeable` so a dash through the
   * blow pays a graze instead of vanishing into the i-frames.
   */
  damagePlayer(
    amount: number,
    fromX: number,
    fromY: number,
    knockback: number,
    grazeable?: boolean,
    /** Follow-up combo steps: land even inside hurt i-frames. */
    throughHurtIframes?: boolean
  ): void;
  spawnProjectile(projectile: Omit<Projectile, 'id' | 'hitIds'>): void;
  /**
   * Spawns an enemy (with its spawn telegraph) into a room. `eliteOverride`
   * pins the section's elite roll: false guarantees a normal spawn, true
   * guarantees an elite, and omitting it lets the section's chance decide.
   */
  spawnEnemy(
    defId: string,
    x: number,
    y: number,
    roomId: number,
    asBoss?: boolean,
    wave?: number,
    eliteOverride?: boolean
  ): Enemy;
  /** Unit direction from (x, y) toward the player around obstacles; undefined if unreachable. */
  chaseDirection(x: number, y: number): { x: number; y: number } | undefined;
  /** Freezes the simulation briefly to sell a heavy hit. */
  hitstop(seconds: number): void;
  /** Rewards a near miss with mana, dash charge and a refreshed flow window. */
  graze(x: number, y: number): void;
  /**
   * Damages destructible props in reach; returns how many were struck. Pass an
   * angle and half-arc to restrict it to the swing's sector.
   */
  hitHazards(
    x: number,
    y: number,
    radius: number,
    damage: number,
    angle?: number,
    halfArc?: number
  ): number;
  /** Queues a delayed ground explosion. */
  spawnBlast(x: number, y: number, radius: number, delay: number, damage: number): void;
  /** Drops an armed proximity mine. */
  spawnMine(x: number, y: number, damage: number): void;
  /** Lays a slowing mud patch at a point; it fades on its own. */
  spawnMud(x: number, y: number, radius?: number): void;
  /** Throws a bomb in a direction; it bounces off walls and fuses out. */
  spawnBomb(
    x: number,
    y: number,
    vx: number,
    vy: number,
    owner: 'player' | 'enemy',
    damage: number,
    fuse: number
  ): void;
  /** Places a player trap that arms after a moment and hurts both sides. */
  placePlayerTrap(x: number, y: number): void;
  /** Current section depth, so late enemies can pick late attacks. */
  readonly depth: number;
  /** This floor's enemy roster, so summons scale with the section. */
  readonly roster: readonly string[];
}

export function angleBetween(x0: number, y0: number, x1: number, y1: number): number {
  return Math.atan2(y1 - y0, x1 - x0);
}

/** Smallest signed difference between two angles, in (-PI, PI]. */
export function angleDelta(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * True when a target circle touches the sector at (cx, cy) facing `angle`
 * with the given reach and half-angle. Targets overlapping the origin always count.
 */
export function inArc(
  cx: number,
  cy: number,
  angle: number,
  reach: number,
  halfAngle: number,
  tx: number,
  ty: number,
  targetRadius: number
): boolean {
  const dist = Math.hypot(tx - cx, ty - cy);
  if (dist > reach + targetRadius) return false;
  if (dist <= targetRadius + 4) return true;
  // Widen the arc by the angle the target's radius subtends.
  const slack = Math.asin(Math.min(1, targetRadius / dist));
  return Math.abs(angleDelta(angle, angleBetween(cx, cy, tx, ty))) <= halfAngle + slack;
}

export function circlesTouch(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number
): boolean {
  const r = ar + br;
  return (bx - ax) * (bx - ax) + (by - ay) * (by - ay) <= r * r;
}

/** Rolls a crit and returns the final damage and whether it critted. */
/**
 * The radius a shot should test against: the body circle is small on purpose,
 * but a tall sprite draws far wider than that, so shots aimed at its arms or
 * head must land. Half the drawn width, never smaller than the body.
 */
export function shotHitRadius(radius: number, displayHeight: number): number {
  return Math.max(radius, displayHeight * 0.3);
}

export function rollDamage(
  rng: Rng,
  base: number,
  critChance: number,
  critMultiplier: number
): { amount: number; crit: boolean } {
  const crit = rng.chance(critChance);
  const spread = rng.range(0.9, 1.1);
  return { amount: Math.max(1, Math.round(base * spread * (crit ? critMultiplier : 1))), crit };
}
