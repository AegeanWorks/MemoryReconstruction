/**
 * Plain-data entity records. Everything here is JSON-serializable so a world
 * can be inspected or snapshotted without custom code.
 */
import type { EnemyDef } from './content';
import type { AspectId } from './aspects';
import type { EquipmentItem, EquipmentSlots } from './equipment';
import type { RageMode } from './rage';
import type { StatusTimers } from './status';
import type { PlayerStats } from './upgrades';
import type { WeaponId } from './weapons';

export type PlayerAction = 'idle' | 'move' | 'attack' | 'dash' | 'dead';

export interface Player {
  x: number;
  y: number;
  radius: number;
  /** Aim angle in radians; also the facing used for sprites. */
  aim: number;
  action: PlayerAction;
  health: number;
  mana: number;
  stats: PlayerStats;
  /** Upgrade id -> times taken. */
  upgrades: Record<string, number>;
  /** Permanent aspect mark applied after upgrades and equipment. */
  aspect?: AspectId;
  /** Current melee stance. */
  weapon: WeaponId;
  /** Throwable bombs carried. */
  bombs: number;
  /** Placeable traps carried. */
  traps: number;
  /** Seconds until the stance weapon art is ready again. */
  artCooldown: number;
  /** Worn relics, one per slot. */
  equipment: EquipmentSlots;
  /** Unequipped relics carried this expedition. */
  inventory: EquipmentItem[];
  /** Monotonic id for new relic drops. */
  nextEquipmentId: number;
  level: number;
  xp: number;
  shards: number;
  potions: number;
  /** Mana flasks carried; drink one with R to refill part of the mana bar. */
  manaPotions: number;
  /** Dash charges, fractional while recharging. */
  dashCharges: number;
  /** Combo step of the current or last swing (0..2). */
  combo: number;
  /** Seconds into the current swing; -1 when not swinging. */
  swingTime: number;
  swingDuration: number;
  swingHitDone: boolean;
  /** Seconds left in which the next swing continues the combo. */
  comboWindow: number;
  /** Rate limit for bolt-denied feedback while bolt is held dry. */
  boltDeniedCd?: number;
  /** Enemies landed on by the current swing (recovery-cancel input). */
  swingLanded?: number;
  /** Seconds left on a queued strike pressed during a swing or dash. */
  attackBuffer: number;
  /** Seconds left on a queued interact pressed just out of reach. */
  interactBuffer?: number;
  /** Rage multiplier captured when the current swing/dash committed. */
  swingRage?: number;
  dashRage?: number;
  /** Berserker knockback factor captured when the swing/dash committed. */
  swingKnockScale?: number;
  dashKnockScale?: number;
  /** Melee/crit captured when the swing committed (impact reads these, not live stats). */
  swingMelee?: number;
  swingLifesteal?: number;
  swingCritChance?: number;
  swingCritMultiplier?: number;
  /** Melee/crit/dash-distance captured when the dash committed. */
  dashMelee?: number;
  dashCritChance?: number;
  dashCritMultiplier?: number;
  dashDistanceFactor?: number;
  /** Seconds left on a queued bolt pressed during a dash. */
  boltBuffer: number;
  /** Seconds left on a queued dash pressed during another dash. */
  dashBuffer: number;
  /** One-shot actions pressed mid-dash wait for the dash to land. */
  artBuffer?: number;
  /** Weapon the buffered art was tapped with (identity survives a queued switch). */
  artWeapon?: WeaponId;
  potionBuffer?: number;
  manaPotionBuffer?: number;
  dashTime: number;
  dashDirX: number;
  dashDirY: number;
  /** Enemies already hit by the current dash (Phantom Rush). */
  dashHits: number[];
  /** Enemies already grazed by the current dash. */
  dashGrazes: number[];
  /** Kills in the current flow streak (0 when the window lapsed). */
  resonance: number;
  /** Seconds left before the flow streak lapses. */
  resonanceTime: number;
  boltCooldown: number;
  invulnerable: number;
  /** Dodge-granted i-frames (dash, spear art); combo follow-ups cannot pierce these. */
  guardTime?: number;
  /** Soul-anchor refusal window; combo follow-ups cannot pierce it either. */
  soulTime?: number;
  /** One-shot taps made during stagger, fired on the recovery frame. */
  pendingWeapon?: number;
  pendingBomb?: boolean;
  pendingTrap?: boolean;
  pendingRage?: boolean;
  /** Aim locked at swing start; spear thrusts resolve along it. */
  swingAim?: number;
  knockX: number;
  knockY: number;
  /** Seconds of stagger left: heavy blows interrupt swings and slow the walker. */
  stagger: number;
  /** Seconds the hurt flash shows. */
  hurtFlash: number;
  /** Has the near-miss clutch surge been used in the current critical-health state? */
  clutchUsed?: boolean;
  /** Burn, freeze and mud timers carried by the walker. */
  status?: StatusTimers;
  /** Fractional burn damage waiting to be paid as a whole number. */
  burnCarry?: number;
  /** Voluntary rage stance: frenzy breaks on a hit, berserker does not. */
  rage?: RageMode;
}

export type EnemyState =
  'spawning' | 'chase' | 'windup' | 'attack' | 'recover' | 'stagger' | 'dying';

/** Boss and caster attack shapes, also used by the view to draw telegraphs. */
export type AttackKind =
  | 'strike'
  | 'lunge'
  | 'slam'
  | 'shot'
  | 'spread'
  | 'ring'
  | 'charge'
  | 'volley'
  | 'summon'
  | 'beam'
  | 'mortar'
  | 'mines'
  | 'spiral'
  | 'blink'
  | 'bomb'
  | 'swarm'
  | 'hook'
  | 'quake'
  | 'fan'
  | 'sweep'
  | 'wall'
  | 'pillars'
  | 'combo'
  | 'dashStrike'
  | 'bolt';

export interface Enemy {
  id: number;
  def: EnemyDef;
  x: number;
  y: number;
  radius: number;
  health: number;
  maxHealth: number;
  state: EnemyState;
  /** Seconds left in the current state. */
  stateTime: number;
  /** Frozen total of the current windup so a phase change cannot move the tell. */
  windupTotal: number;
  /** Seconds until the next attack may start. */
  cooldown: number;
  attack: AttackKind;
  /** Locked attack direction during windup and attack. */
  dirX: number;
  dirY: number;
  knockX: number;
  knockY: number;
  /** Seconds the white hit flash shows. */
  flash: number;
  /** Remaining immunity to a fresh stagger; stops non-boss stun-lock. */
  staggerGuard: number;
  /** Ice cannot re-freeze right after a shatter spends the freeze. */
  shatterGuard: number;
  roomId: number;
  elite: boolean;
  isBoss: boolean;
  /** Boss phase 0..2, advancing at 60% and 30% health. */
  phase: number;
  /** Index into the boss pattern rotation. */
  patternIndex: number;
  /** Phase-granted attacks appended to the authored pattern for this boss. */
  pattern?: AttackKind[];
  /** Player already hit by this attack, so one swing deals damage once. */
  attackLanded: boolean;
  /** Strafe sign for casters and skirmishers. */
  strafe: number;
  /** Blink landing point locked at windup, so the tell can show it. */
  blinkX?: number;
  /** Locked mortar/mines aim point, frozen when tracking stops. */
  aimX?: number;
  aimY?: number;
  blinkY?: number;
  /** Burn, freeze and mud timers carried by this enemy. */
  status?: StatusTimers;
  /** Fractional burn damage waiting to be paid as a whole number. */
  burnCarry?: number;
  /** Seconds until a frost caster's next chilling pulse. */
  chill?: number;
}

export type ProjectileOwner = 'player' | 'enemy';

export interface Projectile {
  id: number;
  owner: ProjectileOwner;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  /** Seconds before it fades. */
  life: number;
  /** Extra enemies it may pass through. */
  pierce: number;
  hitIds: number[];
  /** Player has already been rewarded for a near miss on this shot. */
  grazed?: boolean;
  /** Rage multiplier captured when the shot was fired. */
  rageScale?: number;
  /** Crit odds captured when the bolt was fired (impact rolls with these). */
  critChance?: number;
  critMultiplier?: number;
}

/** A delayed ground explosion (mortars, rockfall, mines). */
export interface Blast {
  id: number;
  x: number;
  y: number;
  radius: number;
  /** Seconds until it detonates. */
  delay: number;
  damage: number;
}

/** A thrown bomb: arcs, bounces off walls, fuses, then explodes. */
export interface Bomb {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds until it explodes. */
  fuse: number;
  radius: number;
  damage: number;
  owner: 'player' | 'enemy';
}

/** A proximity mine that arms after a short delay. */
export interface Mine {
  id: number;
  x: number;
  y: number;
  damage: number;
  /** Seconds until armed. */
  arm: number;
  /** Seconds until it fizzles out. */
  life: number;
}

export type PickupKind =
  'shard' | 'health' | 'potion' | 'mana' | 'fragment' | 'equipment' | 'bomb' | 'trap';

export interface Pickup {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  amount: number;
  /** Fragment id for kind 'fragment'. */
  fragmentId?: string;
  /** Relic for kind 'equipment'. */
  equipment?: EquipmentItem;
  /** Seconds since dropped; shards scatter briefly before homing. */
  age: number;
  vx: number;
  vy: number;
}

export type InteractableKind =
  | 'chest'
  | 'shrine'
  | 'portal'
  | 'lever'
  | 'fountain'
  | 'merchant'
  | 'structure'
  | 'npc'
  | 'gate'
  | 'door'
  | 'archive'
  /** A sealed cache: breaking it pays double, and something notices. */
  | 'cache'
  /** A wandering in-run memory trader who offers one generous choice. */
  | 'wayfarer'
  /** A fast-travel stone: start <-> deepest visited room, once per floor. */
  | 'waystone'
  /** A paid in-run ferryman who crosses the walker to the floor guardian. */
  | 'ferryman';

/** Sanctuary station ids that dispatch to a hub panel. */
export type StationId = 'armory' | 'hearth' | 'bulwark' | 'training';

export interface Interactable {
  id: number;
  kind: InteractableKind;
  x: number;
  y: number;
  used: boolean;
  /** Shards a shrine or merchant purchase costs. */
  cost: number;
  /** Room a lever disables hazards in. */
  roomId?: number;
  /** Sanctuary structure id (hearth, armory, ...). */
  structureId?: StationId;
  /** Sanctuary NPC id. */
  npcId?: string;
  /** Sanctuary building id a door belongs to. */
  buildingId?: string;
  /** True for the doorway that leads back out of a building's interior. */
  interior?: boolean;
  /** Floating name shown above Sanctuary stations. */
  label?: string;
  /** A chest that turns out to be a mimic. */
  mimic?: boolean;
  /** A cursed cache whose seal has been strained once (breaks on re-use). */
  armed?: boolean;
  /** What a Sanctuary resident is doing: working, walking its route, or attending the walker. */
  pose?: 'work' | 'walk' | 'attend';
  /** Which way a Sanctuary resident faces: 1 right, -1 left. */
  facing?: 1 | -1;
}

export type HazardKind =
  | 'spike'
  | 'flame'
  | 'poison'
  | 'rockfall'
  | 'barrel'
  | 'trap'
  | 'crate'
  | 'crystal'
  | 'urn'
  | 'mud'
  | 'ice';
export type HazardPhase = 'idle' | 'warning' | 'active';

/** A passive floor danger or a destructible barrel. */
export interface Hazard {
  id: number;
  kind: HazardKind;
  x: number;
  y: number;
  radius: number;
  roomId: number;
  phase: HazardPhase;
  /** Seconds until the next phase change. */
  timer: number;
  period: number;
  damage: number;
  hp: number;
  maxHp: number;
  disabled: boolean;
  /** Seconds of hit shake left on a breakable, set when a blow lands but it holds. */
  hitFlash?: number;
  /** Seconds until a nearby blast sets this breakable off; set by other explosions. */
  ignite?: number;
  /**
   * Player-placed traps do not fire while their owner is still standing on
   * them; they arm once the player steps clear, then treat everyone equally.
   */
  safePlayer?: boolean;
  /** True for traps the player laid: enemy-side damage scales with melee. */
  playerPlaced?: boolean;
}

/** One frame of player intent, produced by the input layer or a test. */
export interface InputFrame {
  /** Movement direction; any length, normalized by the sim. */
  moveX: number;
  moveY: number;
  /** Aim target in world pixels. */
  aimX: number;
  aimY: number;
  attack: boolean;
  bolt: boolean;
  dash: boolean;
  potion: boolean;
  /** Drink a mana flask this frame. */
  manaPotion: boolean;
  interact: boolean;
  /** Weapon index to switch to, or -1 to keep the current one. */
  weapon: number;
  /** Throw a bomb this frame. */
  bomb: boolean;
  /** Place a trap this frame. */
  trap: boolean;
  /** Trigger the stance weapon art. */
  art: boolean;
  /** Cycle the rage stance this frame. */
  rage: boolean;
}

export const NO_INPUT: Readonly<InputFrame> = {
  moveX: 0,
  moveY: 0,
  aimX: 0,
  aimY: 0,
  attack: false,
  bolt: false,
  dash: false,
  potion: false,
  manaPotion: false,
  interact: false,
  weapon: -1,
  bomb: false,
  trap: false,
  art: false,
  rage: false,
};
