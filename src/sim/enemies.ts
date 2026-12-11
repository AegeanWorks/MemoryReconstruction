/**
 * Enemy behaviour. Every attack has a windup the view telegraphs, then an
 * attack phase, then a recovery window the player can punish. Enemies deal
 * no contact damage; only telegraphed attacks hurt.
 */
import { angleBetween, circlesTouch, inArc, type Arena } from './combat';
import { ENEMY_WINDUP_SCALE, type EnemyDef } from './content';
import type { AttackKind, Enemy } from './entities';
import { hasLineOfSight, moveAndCollide } from './physics';
import { NO_STATUS, moveScale, normalizeStatus, tickStatus, type StatusTimers } from './status';

/** Windup seconds per attack kind; longer for heavier attacks. */
const WINDUP: Record<AttackKind, number> = {
  strike: 0.42,
  lunge: 0.4,
  slam: 0.75,
  shot: 0.55,
  spread: 0.6,
  ring: 0.7,
  charge: 0.65,
  volley: 0.55,
  summon: 0.8,
  beam: 0.85,
  mortar: 0.7,
  mines: 0.6,
  spiral: 0.75,
  blink: 0.4,
  bomb: 0.6,
  swarm: 0.8,
  hook: 0.45,
  quake: 0.75,
  fan: 0.55,
  sweep: 0.9,
  wall: 0.65,
  pillars: 0.7,
  combo: 0.46,
  dashStrike: 0.45,
  bolt: 0.3,
};

/** Seconds the sweep beam takes to cross its arc. */
export const SWEEP_ACTIVE = 0.7;

/** Seconds the attack phase lasts. */
export const ACTIVE: Record<AttackKind, number> = {
  strike: 0.15,
  lunge: 0.22,
  slam: 0.12,
  shot: 0.1,
  spread: 0.1,
  ring: 0.1,
  charge: 0.6,
  volley: 0.5,
  summon: 0.1,
  beam: 0.2,
  mortar: 0.15,
  mines: 0.15,
  spiral: 0.15,
  blink: 0.15,
  bomb: 0.15,
  swarm: 0.15,
  hook: 0.15,
  quake: 0.15,
  fan: 0.1,
  sweep: SWEEP_ACTIVE,
  wall: 0.15,
  pillars: 0.15,
  /** A three-swing player-style chain. */
  combo: 0.62,
  dashStrike: 0.22,
  bolt: 0.1,
};

/** Seconds an enemy projectile lives; shot lanes in the view use speed x this. */
export const ENEMY_PROJECTILE_LIFE = 3.5;

/** Closing speed of a dash strike; the view uses it to draw an honest lane. */
export function dashStrikeSpeed(def: EnemyDef): number {
  return def.speed * 3.6 + 140;
}

/** How far a dash strike actually travels before its attack phase ends. */
/** Charge threat reach: centre travel plus contact radii, shared with the telegraph. */
export function chargeRange(def: EnemyDef, radius: number = def.radius): number {
  return 520 * ACTIVE.charge + radius + 15;
}

/** Threat radius of a ground zone: blast radius plus the player contact radius. */
export function zoneThreatRadius(radius: number): number {
  return radius + 11;
}

/** Hook tether tolerance from the locked segment: player radius + 20 slop. */
export const HOOK_TOLERANCE = 31;

/** Live sweep beam width (boss/trash); shared by resolution and the tell. */
export function sweepBeamWidth(isBoss: boolean): number {
  return isBoss ? 30 : 22;
}

export function dashStrikeRange(def: EnemyDef): number {
  return Math.round((dashStrikeSpeed(def) * Math.ceil(ACTIVE.dashStrike * 60)) / 60);
}

/** Closing speed of a lunge; the view uses it to draw an honest lane. */
export function lungeSpeed(def: EnemyDef): number {
  return def.speed * 4 + 120;
}

/** How far a lunge actually travels before its attack phase ends. */
export function lungeRange(def: EnemyDef): number {
  return Math.round((lungeSpeed(def) * Math.ceil(ACTIVE.lunge * 60)) / 60);
}

/** Lunge threat reach: centre travel plus contact radii, for the telegraph lane. */
export function lungeThreatRange(def: EnemyDef, radius: number = def.radius): number {
  return lungeRange(def) + radius + 15;
}

/** Dash-strike threat reach: centre travel plus contact radii, for the lane. */
export function dashStrikeThreatRange(def: EnemyDef, radius: number = def.radius): number {
  return dashStrikeRange(def) + radius + 15;
}

/** Average movement scale over a travel window, ticking status the way the sim does. */
export function travelScaleOver(status: StatusTimers, seconds: number): number {
  const steps = Math.max(1, Math.ceil(seconds * 60));
  let current = normalizeStatus(status);
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    sum += moveScale(current);
    current = tickStatus(current, 1 / 60).status;
  }
  return sum / steps;
}

/** Movement scale after `seconds` of status decay (combo step times). */
export function moveScaleAfter(status: StatusTimers, seconds: number): number {
  let current = normalizeStatus(status);
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) current = tickStatus(current, 1 / 60).status;
  return moveScale(current);
}

/** Bosses that fight at blade range instead of caster distance. */
export function isMeleeBossId(defId: string): boolean {
  return (
    defId === 'dread_champion' ||
    defId === 'ruin_warlord' ||
    defId === 'drowned_blademaster' ||
    defId === 'storm_warlord' ||
    defId === 'reliquary_warden' ||
    defId === 'mirror_self'
  );
}

/** Attack cycles per boss; also the source of truth for melee classification guards. */
export const BOSS_PATTERNS: Record<string, AttackKind[]> = {
  guardian: ['slam', 'charge', 'spread', 'beam'],
  spirit: ['ring', 'volley', 'spiral', 'summon'],
  crystal_golem: ['slam', 'ring', 'mortar', 'beam'],
  crystal_guardian: ['charge', 'fan', 'beam', 'blink'],
  cinder_warden: ['slam', 'mortar', 'spread', 'beam'],
  leviathan: ['charge', 'ring', 'volley', 'spiral'],
  forgotten: ['ring', 'summon', 'blink', 'mines'],
  frost_warden: ['spread', 'sweep', 'ring', 'slam'],
  thorn_matriarch: ['summon', 'volley', 'mines', 'ring'],
  clockwork_regent: ['mortar', 'beam', 'spiral', 'charge'],
  mire_sovereign: ['mines', 'spiral', 'mortar', 'summon'],
  hive_queen: ['summon', 'bomb', 'swarm', 'spiral'],
  bone_tyrant: ['quake', 'hook', 'bomb', 'charge'],
  choir_hierophant: ['beam', 'spiral', 'swarm', 'hook'],
  hollow_behemoth: ['quake', 'charge', 'mines', 'slam'],
  dread_champion: ['combo', 'dashStrike', 'slam', 'combo', 'sweep', 'charge'],
  ruin_warlord: ['sweep', 'charge', 'hook', 'slam', 'blink', 'quake'],
  reliquary_warden: ['slam', 'beam', 'ring', 'charge', 'mortar'],
  salt_orchard_hydra: ['spiral', 'volley', 'ring', 'mines', 'summon'],
  keeper: ['ring', 'beam', 'bomb', 'quake', 'blink', 'summon'],
  mirror_self: ['combo', 'dashStrike', 'bolt', 'ring', 'combo', 'dashStrike'],
  drowned_blademaster: ['combo', 'dashStrike', 'hook', 'combo', 'blink', 'dashStrike'],
  storm_warlord: ['charge', 'sweep', 'bolt', 'slam', 'charge', 'pillars'],
  abyssal_revenant: ['charge', 'ring', 'volley', 'mines', 'spiral'],
  // The two vault bosses must not inherit the Keeper's cycle through the
  // fallback: each has its own authored rhythm.
  chitin_sovereign: ['summon', 'bomb', 'swarm', 'ring', 'quake'],
  storm_sovereign: ['charge', 'sweep', 'slam', 'bolt', 'ring'],
  first_memory: ['ring', 'beam', 'spiral', 'quake', 'blink', 'summon'],
};

/**
 * Per-step damage for the mirror's three-hit combo. The base stat still grows
 * with the player's level, but the combo total is capped so a fresh checkpoint
 * walker cannot be deleted by one clean combo.
 */
export function mirrorComboStepDamage(defDamage: number, maxHealth: number, step: number): number {
  const multipliers = [0.4, 0.4, 0.75] as const;
  const total = multipliers.reduce((sum, m) => sum + m, 0);
  const cap = Math.max(1, Math.floor((maxHealth - 1) / total));
  return Math.round(Math.min(defDamage, cap) * multipliers[step]);
}

/** Boss phase tuning: cooldown factor, ring bullets, bullet speed. */
const PHASES = [
  { cooldown: 1, ring: 10, speed: 170 },
  { cooldown: 0.8, ring: 14, speed: 195 },
  { cooldown: 0.62, ring: 18, speed: 220 },
] as const;

/** Authored phases can outnumber the three tuning tiers; reuse the last one. */
export function phaseTuning(enemy: Enemy): (typeof PHASES)[number] {
  return PHASES[Math.min(enemy.phase, PHASES.length - 1)];
}

const SPAWN_TIME = 0.7;
const STAGGER_TIME = 0.16;
/** A recovered mob cannot be re-staggered instantly; breaks bolt stun-lock. */
const STAGGER_GUARD = 0.55;
const DEATH_TIME = 0.5;
const MAX_SUMMONS = 4;

export function createEnemy(
  id: number,
  def: EnemyDef,
  x: number,
  y: number,
  roomId: number,
  scale: { health: number; damage: number },
  elite: boolean
): Enemy {
  const health = Math.round(def.maxHealth * scale.health * (elite ? 1.6 : 1));
  return {
    id,
    def: {
      ...def,
      damage: Math.round(def.damage * scale.damage * (elite ? 1.3 : 1)),
      // Elites cycle faster, not just harder: telegraphs stay honest because
      // windups are untouched; only the pace between attacks tightens.
      speed: Math.round(def.speed * (elite ? 1.1 : 1)),
      attackCooldown: def.attackCooldown * (elite ? 0.9 : 1),
    },
    x,
    y,
    radius: def.radius * (elite ? 1.15 : 1),
    health,
    maxHealth: health,
    state: 'spawning',
    stateTime: SPAWN_TIME,
    windupTotal: 0,
    cooldown: 0,
    attack: defaultAttack(def),
    dirX: 1,
    dirY: 0,
    knockX: 0,
    knockY: 0,
    flash: 0,
    staggerGuard: 0,
    shatterGuard: 0,
    roomId,
    elite,
    isBoss: def.archetype === 'boss',
    phase: 0,
    patternIndex: 0,
    attackLanded: false,
    strafe: 1,
    status: NO_STATUS,
  };
}

/** Signature attack per special behaviour, so new enemies read differently. */
const BEHAVIOR_ATTACK: Record<string, AttackKind> = {
  storm_caller: 'fan',
  sweeper: 'sweep',
  wall_warden: 'wall',
  pillar_warden: 'pillars',
  // Cycle 109: a lane laser and a wide radial stomp.
  laser_warden: 'beam',
  stomper: 'slam',
  splitter: 'spread',
  mud_spitter: 'shot',
};

/** Deterministic trash-caster rotation by depth tier (patternIndex drives it). */
function casterRotation(def: EnemyDef, depth: number, patternIndex: number): AttackKind {
  if (depth < 4) return defaultAttack(def);
  const rotation: AttackKind[] =
    depth >= 10
      ? ['shot', 'mortar', 'beam', 'hook', 'mines']
      : depth >= 8
        ? ['shot', 'mortar', 'beam', 'mines']
        : ['shot', 'mortar', 'shot', 'mines'];
  // The species signature owns the third cast of every cycle, so signature
  // casters keep their identity attack (wall, pillars, fan...) at depth.
  const signature = BEHAVIOR_ATTACK[def.behavior];
  if (signature) rotation[2] = signature;
  return rotation[patternIndex % rotation.length];
}

export function defaultAttack(def: EnemyDef): AttackKind {
  const signature = BEHAVIOR_ATTACK[def.behavior];
  if (signature) return signature;
  switch (def.archetype) {
    case 'skirmisher':
      return 'lunge';
    case 'duelist':
      return 'combo';
    case 'caster':
      return def.behavior === 'splitter' ? 'spread' : 'shot';
    case 'brute':
      return 'slam';
    case 'boss':
      return (BOSS_PATTERNS[def.id] ?? BOSS_PATTERNS.keeper)[0];
    default:
      return 'strike';
  }
}

/** Puts an enemy into its stagger state after a hit (bosses and attackers keep going). */
export function staggerEnemy(enemy: Enemy): void {
  if (
    enemy.isBoss ||
    enemy.state === 'attack' ||
    enemy.state === 'spawning' ||
    enemy.staggerGuard > 0
  )
    return;
  // Interrupt: a hit during windup cancels the telegraphed attack and staggers.
  enemy.state = 'stagger';
  enemy.stateTime = STAGGER_TIME;
  enemy.staggerGuard = STAGGER_GUARD;
}

export function killEnemy(enemy: Enemy): void {
  enemy.state = 'dying';
  enemy.stateTime = DEATH_TIME;
}

/** Advances one enemy. Returns false once its death animation has finished. */
export function updateEnemy(arena: Arena, enemy: Enemy, dt: number): boolean {
  enemy.flash = Math.max(0, enemy.flash - dt);
  enemy.staggerGuard = Math.max(0, enemy.staggerGuard - dt);
  enemy.shatterGuard = Math.max(0, (enemy.shatterGuard ?? 0) - dt);
  enemy.cooldown = Math.max(0, enemy.cooldown - dt);
  enemy.stateTime -= dt;
  applyKnockback(arena, enemy, dt);

  switch (enemy.state) {
    case 'spawning':
      if (enemy.stateTime <= 0) {
        enemy.state = 'chase';
        enemy.cooldown = arena.rng.range(0.5, 1.2);
      }
      break;
    case 'dying':
      return enemy.stateTime > 0;
    case 'stagger':
      if (enemy.stateTime <= 0) enemy.state = 'chase';
      break;
    case 'chase':
      // Freeze and mud hold a quarry back instead of stopping it dead.
      chase(arena, enemy, dt * moveScale(enemy.status ?? NO_STATUS));
      break;
    case 'windup':
      windup(arena, enemy);
      break;
    case 'attack':
      attack(arena, enemy, dt);
      break;
    case 'recover':
      if (enemy.stateTime <= 0) enemy.state = 'chase';
      break;
  }
  return true;
}

function applyKnockback(arena: Arena, enemy: Enemy, dt: number): void {
  if (Math.abs(enemy.knockX) + Math.abs(enemy.knockY) < 1) return;
  moveAndCollide(arena.grid, enemy, enemy.knockX * dt, enemy.knockY * dt, 'enemy');
  const decay = Math.exp(-10 * dt);
  enemy.knockX *= decay;
  enemy.knockY *= decay;
}

function step(
  arena: Arena,
  enemy: Enemy,
  dirX: number,
  dirY: number,
  speed: number,
  dt: number
): void {
  moveAndCollide(arena.grid, enemy, dirX * speed * dt, dirY * speed * dt, 'enemy');
}

function chase(arena: Arena, enemy: Enemy, dt: number): void {
  const p = arena.player;
  const dx = p.x - enemy.x;
  const dy = p.y - enemy.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist;
  const ny = dy / dist;
  const def = enemy.def;
  const reach = def.attackRange + p.radius;
  const sight = hasLineOfSight(arena.grid, enemy.x, enemy.y, p.x, p.y, 'enemy');
  if (p.action === 'dead') return;
  // Straight in when the way is clear, otherwise around obstacles via the flow field.
  const toward = sight
    ? { x: nx, y: ny }
    : (arena.chaseDirection(enemy.x, enemy.y) ?? { x: nx, y: ny });

  switch (def.archetype) {
    case 'caster': {
      // Hold a preferred distance and strafe; back off when crowded.
      const preferred =
        def.behavior === 'wall_warden'
          ? 270
          : def.behavior === 'laser_warden'
            ? 240
            : def.behavior === 'pillar_warden'
              ? 215
              : def.id === 'bombardier'
                ? 165
                : def.behavior === 'storm_caller'
                  ? 205
                  : Math.max(150, Math.min(250, def.attackRange * 0.75));
      const radial = dist < preferred - 40 ? -1 : dist > preferred + 50 ? 1 : 0;
      if (arena.rng.chance(dt * 0.4)) enemy.strafe *= -1;
      if (!sight) step(arena, enemy, toward.x, toward.y, def.speed, dt);
      else
        step(
          arena,
          enemy,
          nx * radial - ny * enemy.strafe * 0.7,
          ny * radial + nx * enemy.strafe * 0.7,
          def.speed,
          dt
        );
      if (enemy.cooldown <= 0 && sight && dist < 380) {
        const bomber =
          def.id === 'bombardier' || def.id === 'hive_drone' || def.id === 'hive_slinger';
        // From depth 4 the deterministic rotation replaces the signature
        // attack for trash casters, so deep runs read as a pattern to learn.
        if (!bomber && arena.depth >= 4) {
          beginWindup(arena, enemy, casterRotation(def, arena.depth, enemy.patternIndex));
          break;
        }
        const signature = BEHAVIOR_ATTACK[def.behavior];
        if (signature && !(signature === 'bomb' && dist > 240)) {
          beginWindup(arena, enemy, signature);
          break;
        }
        if (signature === 'bomb' && dist > 240) break;
        const kind = bomber ? 'bomb' : casterRotation(def, arena.depth, enemy.patternIndex);
        if (!(kind === 'bomb' && dist > 240)) beginWindup(arena, enemy, kind);
      }
      break;
    }
    case 'skirmisher': {
      // Circle at mid range, then dart in. Ambushers lurk wide and dart only
      // from close; hit-and-runners circle faster, so pinning one takes
      // cornering, not just spacing.
      const lurk = def.behavior === 'ambush';
      const dartRun = def.behavior === 'hit_and_run';
      const circling = dist < (lurk ? 210 : 150);
      if (arena.rng.chance(dt * 0.5)) enemy.strafe *= -1;
      if (circling)
        step(
          arena,
          enemy,
          -ny * enemy.strafe,
          nx * enemy.strafe,
          def.speed * (dartRun ? 1.15 : 0.9),
          dt
        );
      else step(arena, enemy, toward.x, toward.y, def.speed, dt);
      if (enemy.cooldown <= 0 && sight && dist < (lurk ? 115 : 175)) {
        // A charger always answers range with a head-down run.
        const kind =
          def.behavior === 'charger'
            ? 'charge'
            : arena.depth >= 8 && arena.rng.chance(0.22)
              ? 'bomb'
              : arena.depth >= 6 && arena.rng.chance(0.35)
                ? 'blink'
                : 'lunge';
        beginWindup(arena, enemy, kind);
      }
      break;
    }
    case 'duelist': {
      // The mirror discipline: hold sword range, circle, then swing, stab or dash.
      const preferred = 96;
      if (arena.rng.chance(dt * 0.6)) enemy.strafe *= -1;
      const radial = dist < preferred - 30 ? -1 : dist > preferred + 34 ? 1 : 0;
      if (!sight) step(arena, enemy, toward.x, toward.y, def.speed, dt);
      else
        step(
          arena,
          enemy,
          nx * radial - ny * enemy.strafe * 0.6,
          ny * radial + nx * enemy.strafe * 0.6,
          def.speed,
          dt
        );
      if (enemy.cooldown <= 0 && sight) {
        const threat = dashStrikeThreatRange(def, enemy.radius);
        const kind: AttackKind =
          dist > 118 && dist <= threat && (dist <= 200 || !arena.rng.chance(0.55))
            ? 'dashStrike'
            : dist > 118
              ? 'bolt'
              : 'combo';
        beginWindup(arena, enemy, kind);
      }
      break;
    }
    case 'teleporter': {
      // Phased stalker: lurk at mid-range, then blink behind player and strike!
      const preferred = 135;
      if (arena.rng.chance(dt * 0.5)) enemy.strafe *= -1;
      const radial = dist < preferred - 30 ? -1 : dist > preferred + 40 ? 1 : 0;
      if (!sight) step(arena, enemy, toward.x, toward.y, def.speed, dt);
      else
        step(
          arena,
          enemy,
          nx * radial - ny * enemy.strafe * 0.7,
          ny * radial + nx * enemy.strafe * 0.7,
          def.speed,
          dt
        );
      if (enemy.cooldown <= 0 && sight) {
        if (dist > 75) {
          beginWindup(arena, enemy, 'blink');
        } else {
          beginWindup(arena, enemy, arena.rng.chance(0.65) ? 'combo' : 'strike');
        }
      }
      break;
    }
    case 'boss': {
      const melee = isMeleeBossId(def.id);
      const targetDist = melee ? 55 : 140;
      if (dist > targetDist)
        step(arena, enemy, toward.x, toward.y, def.speed * (melee ? 1.25 : 1), dt);
      if (enemy.cooldown <= 0) {
        const pattern = enemy.pattern ?? BOSS_PATTERNS[def.id] ?? BOSS_PATTERNS.keeper;
        const kind = pattern[enemy.patternIndex % pattern.length];
        const chosen =
          (kind === 'summon' || kind === 'swarm') && summonCount(arena, enemy) >= MAX_SUMMONS
            ? 'ring'
            : kind;
        // Melee patterns must be in reach and aimed patterns need sight;
        // otherwise the boss keeps chasing instead of swinging at air and
        // burning pattern slots on whiffs.
        const meleeReach =
          chosen === 'slam'
            ? slamRadius(enemy) + p.radius + 30
            : chosen === 'combo' || chosen === 'strike'
              ? def.attackRange + 48
              : chosen === 'dashStrike'
                ? dashStrikeRange(def) + 30
                : chosen === 'charge'
                  ? 340
                  : chosen === 'sweep'
                    ? SWEEP_RANGE + sweepBeamWidth(enemy.isBoss) / 2 + 11 + 30
                    : chosen === 'quake'
                      ? 62 * 4 + QUAKE_RADIUS + 11 + 30
                      : chosen === 'pillars'
                        ? 58 * 5 + PILLARS_RADIUS + 11 + 30
                        : chosen === 'beam'
                          ? BEAM_LENGTH + (enemy.isBoss ? 34 : 24) / 2 + 11 + 30
                          : chosen === 'ring'
                            ? phaseTuning(enemy).speed * ENEMY_PROJECTILE_LIFE + 19 + 30
                            : chosen === 'spiral'
                              ? phaseTuning(enemy).speed * 0.85 * ENEMY_PROJECTILE_LIFE + 19 + 30
                              : chosen === 'bomb'
                                ? 240
                                : chosen === 'hook'
                                  ? 330 + HOOK_TOLERANCE + 30
                                  : chosen === 'spread'
                                    ? (phaseTuning(enemy).speed + 20) * ENEMY_PROJECTILE_LIFE +
                                      19 +
                                      30
                                    : chosen === 'fan'
                                      ? (phaseTuning(enemy).speed + 10) * ENEMY_PROJECTILE_LIFE +
                                        19 +
                                        30
                                      : chosen === 'volley'
                                        ? (phaseTuning(enemy).speed + 40) * ENEMY_PROJECTILE_LIFE +
                                          19 +
                                          30
                                        : undefined;
        const needsSight =
          chosen === 'beam' ||
          chosen === 'spread' ||
          chosen === 'volley' ||
          chosen === 'shot' ||
          chosen === 'fan' ||
          chosen === 'bolt' ||
          chosen === 'hook';
        if ((meleeReach === undefined || dist <= meleeReach) && (!needsSight || sight)) {
          enemy.patternIndex++;
          beginWindup(arena, enemy, chosen);
        }
      }
      break;
    }
    default: {
      // Melee and brute close in; three behaviors keep their names meaningful:
      // relentless presses through the trade band, territorial guards its
      // patch, and sound hunters search slower without line of sight.
      const press = def.behavior === 'relentless';
      const holdGround = def.behavior === 'territorial';
      const searchSlow = def.behavior === 'sound_hunter' && !sight;
      const stopAt = reach * (press ? 0.45 : 0.75);
      if (dist > stopAt && !(holdGround && dist > 300))
        step(arena, enemy, toward.x, toward.y, def.speed * (searchSlow ? 0.6 : 1), dt);
      if (
        enemy.cooldown <= 0 &&
        dist <= reach + (def.archetype === 'brute' ? 30 : press ? 18 : 8)
      ) {
        beginWindup(arena, enemy, def.archetype === 'brute' ? 'slam' : 'strike');
      }
    }
  }
}

/**
 * The Waking Mirror swings whatever the player is holding; dread champion and
 * ruin warlord swing heavy greatswords; other duellists fight with a sword.
 */
function slashWeapon(arena: Arena, enemy: Enemy): 'sword' | 'spear' | 'greatsword' {
  if (enemy.def.id === 'mirror_self') return arena.player.weapon;
  if (
    enemy.def.id === 'dread_champion' ||
    enemy.def.id === 'ruin_warlord' ||
    enemy.def.id === 'drowned_blademaster' ||
    enemy.def.id === 'storm_warlord'
  )
    return 'greatsword';
  return 'sword';
}

function summonCount(arena: Arena, boss: Enemy): number {
  return arena.enemies.filter((e) => !e.isBoss && e.roomId === boss.roomId && e.state !== 'dying')
    .length;
}

/** A blink may only land on open floor inside the room the fight is in. */
function validBlinkLanding(arena: Arena, x: number, y: number, enemy?: Enemy): boolean {
  if (arena.grid.isSolidAtPixel(x, y) || arena.roomBoundsAt(x, y) === undefined) return false;
  if (!enemy) return true;
  const home =
    arena.roomBoundsAt(enemy.x, enemy.y) ?? arena.roomBoundsAt(arena.player.x, arena.player.y);
  return !home || (x >= home.x && x <= home.x + home.w && y >= home.y && y <= home.y + home.h);
}

/**
 * Lock the blink landing near the player without letting the stalker slip
 * through a locked door into a corridor it can never be reached from.
 */
export function blinkLanding(arena: Arena, enemy: Enemy): { x: number; y: number } {
  const p = arena.player;
  let a = arena.rng.range(0, Math.PI * 2);
  let tx = p.x + Math.cos(a) * 58;
  let ty = p.y + Math.sin(a) * 58;
  for (let i = 0; i < 8 && !validBlinkLanding(arena, tx, ty, enemy); i++) {
    a = arena.rng.range(0, Math.PI * 2);
    tx = p.x + Math.cos(a) * 58;
    ty = p.y + Math.sin(a) * 58;
  }
  if (!validBlinkLanding(arena, tx, ty, enemy)) return { x: enemy.x, y: enemy.y };
  return { x: tx, y: ty };
}

/** Exact windup seconds for an enemy's current attack and boss phase. */
export function windupDuration(enemy: Enemy): number {
  // A boss can cross a phase threshold while a windup is already running. The
  // frozen total keeps the view's progress bar on the duration the sim started
  // with instead of shortening the warning under the player.
  if (enemy.windupTotal > 0) return enemy.windupTotal;
  return (
    (WINDUP[enemy.attack] / ENEMY_WINDUP_SCALE) *
    (enemy.isBoss ? Math.max(0.75, phaseTuning(enemy).cooldown) : 1)
  );
}

/**
 * How far a lane attack (beam/sweep) travels before solid geometry stops
 * it. Interior pillars are cover: the lane ends where the wall begins, for
 * both the sim damage test and the telegraph the view draws from it.
 */
function laneLength(
  grid: Arena['grid'],
  x: number,
  y: number,
  angle: number,
  maxLen: number
): number {
  const stepLen = 8;
  let d = stepLen;
  while (d < maxLen) {
    if (grid.isSolidAtPixel(x + Math.cos(angle) * d, y + Math.sin(angle) * d, 'enemy'))
      return Math.max(0, d - stepLen);
    d += stepLen;
  }
  return maxLen;
}

/** Sweep lane length to solid geometry (sim truth, shared with the tell). */
export function sweepLaneLength(
  grid: Arena['grid'],
  x: number,
  y: number,
  angle: number,
  maxLen: number = SWEEP_RANGE
): number {
  return laneLength(grid, x, y, angle, maxLen);
}

function beginWindup(arena: Arena, enemy: Enemy, kind: AttackKind): void {
  // Trash casters rotate their mine/spiral patterns per cast; bosses advance
  // their pattern at the gate in chase() instead.
  if (!enemy.isBoss) enemy.patternIndex++;
  const p = arena.player;
  const angle = angleBetween(enemy.x, enemy.y, p.x, p.y);
  enemy.state = 'windup';
  enemy.attack = kind;
  enemy.windupTotal = 0;
  enemy.stateTime = windupDuration(enemy);
  enemy.windupTotal = enemy.stateTime;
  enemy.dirX = Math.cos(angle);
  enemy.dirY = Math.sin(angle);
  enemy.attackLanded = false;
  enemy.aimX = undefined;
  enemy.aimY = undefined;
  if (kind === 'mines') {
    enemy.aimX = p.x;
    enemy.aimY = p.y;
  }
  if (kind === 'blink') {
    // Lock the landing point now so the ground tell can mark the real strike
    // zone instead of a circle around the player that the landing can outgrow.
    const landing = blinkLanding(arena, enemy);
    enemy.blinkX = landing.x;
    enemy.blinkY = landing.y;
  }
  arena.emit({ type: 'enemyWindup', id: enemy.id, attack: kind });
}

function windup(arena: Arena, enemy: Enemy): void {
  // Ranged attackers keep tracking until the last moment; melee commits early.
  // Fan and wall aim like spread and volley, so they track like them: without
  // this the 0.55-0.65s windup fires at stale air against any strafing walker.
  const tracks =
    enemy.attack === 'shot' ||
    enemy.attack === 'spread' ||
    enemy.attack === 'volley' ||
    enemy.attack === 'fan' ||
    enemy.attack === 'wall' ||
    enemy.attack === 'beam' ||
    enemy.attack === 'mortar' ||
    enemy.attack === 'hook' ||
    enemy.attack === 'bolt';
  if (tracks && enemy.stateTime > 0.15) {
    const angle = angleBetween(enemy.x, enemy.y, arena.player.x, arena.player.y);
    enemy.dirX = Math.cos(angle);
    enemy.dirY = Math.sin(angle);
  }
  if (
    (enemy.attack === 'mortar' || enemy.attack === 'hook') &&
    enemy.stateTime <= 0.15 &&
    enemy.aimX === undefined
  ) {
    enemy.aimX = arena.player.x;
    enemy.aimY = arena.player.y;
  }
  if (enemy.stateTime > 0) return;
  enemy.state = 'attack';
  enemy.stateTime = ACTIVE[enemy.attack];
  arena.emit({
    type: 'enemyAttack',
    id: enemy.id,
    attack: enemy.attack,
    x: enemy.x,
    y: enemy.y,
    radius: enemy.attack === 'slam' ? slamRadius(enemy) : undefined,
  });
  launch(arena, enemy);
}

/**
 * Sweep beam and ground-zone geometry. One source of truth for the sim
 * resolution and the view telegraphs, so a warning never understates the
 * hazard it names: the beam fills the full arc out to SWEEP_RANGE, and each
 * zone ring matches its blast radius exactly.
 */
export const SWEEP_SPAN = 1.8;
export const SWEEP_RANGE = 520;
export const QUAKE_RADIUS = 40;
/** Shared with the warning lane so the tell ends where the beam ends. */
export const BEAM_LENGTH = 620;
export const PILLARS_RADIUS = 38;

/** The rotating beam's angle; sim resolution and the view beam share it. */
export function sweepBeamAngle(enemy: Pick<Enemy, 'dirX' | 'dirY' | 'stateTime'>): number {
  const base = Math.atan2(enemy.dirY, enemy.dirX);
  const progress = 1 - enemy.stateTime / SWEEP_ACTIVE;
  return base - SWEEP_SPAN / 2 + progress * SWEEP_SPAN;
}

/**
 * Mortar spread: three blasts across the walker's launch-time position, on
 * the perpendicular axis. One source of truth for the sim landing pattern
 * and the view warning, so the rings sit where the blasts will.
 */
export const MORTAR_OFFSETS = [-70, 0, 70];

export function mortarRadius(isBoss: boolean): number {
  return isBoss ? 52 : 40;
}

/** The three mine landing angles, shared by the sim and the ground telegraph. */
export function mineOffsets(enemy: Enemy): readonly number[] {
  const base = enemy.patternIndex * 0.7 + enemy.phase * 1.3;
  return [0, 1, 2].map((i) => base + (i / 3) * Math.PI * 2);
}

/** Mine landing distance from the walker and its lethal blast radius. */
export const MINE_DISTANCE = 56;
export const MINE_RADIUS = 62;

/** The spiral bullet angles, shared by the sim and the ground telegraph. */
export function spiralAngles(enemy: Enemy): readonly number[] {
  const count = enemy.isBoss ? phaseTuning(enemy).ring : 8;
  const twist = (enemy.patternIndex + enemy.phase) * 0.35;
  return Array.from({ length: count }, (_, i) => twist + (i / count) * Math.PI * 2);
}

/**
 * Wall-warden curtain: bolt offsets across the lane and which pair is left
 * open. One source of truth for the sim launch and the view telegraph, so
 * the warning and the curtain can never disagree about where the gap is.
 */
export const WALL_BOLT_OFFSETS = [-100, -60, -20, 20, 60, 100];

export function wallGapIndex(enemyId: number): number {
  return enemyId % 4;
}

export function wallGapCenter(enemyId: number): number {
  const gap = wallGapIndex(enemyId);
  return (WALL_BOLT_OFFSETS[gap] + WALL_BOLT_OFFSETS[gap + 1]) / 2;
}

/** The instant part of an attack, fired as the attack phase begins. */
function launch(arena: Arena, enemy: Enemy): void {
  const p = arena.player;
  const def = enemy.def;
  const phase = phaseTuning(enemy);
  const angle = Math.atan2(enemy.dirY, enemy.dirX);
  switch (enemy.attack) {
    case 'strike':
      if (
        inArc(enemy.x, enemy.y, angle, def.attackRange + 14, 0.95, p.x, p.y, p.radius) &&
        hasLineOfSight(arena.grid, enemy.x, enemy.y, p.x, p.y, 'enemy')
      ) {
        arena.damagePlayer(def.damage, enemy.x, enemy.y, 260, true);
        enemy.attackLanded = true;
      }
      enemy.knockX += enemy.dirX * 160;
      enemy.knockY += enemy.dirY * 160;
      break;
    case 'slam': {
      const radius = slamRadius(enemy);
      if (
        circlesTouch(enemy.x, enemy.y, radius, p.x, p.y, p.radius) &&
        hasLineOfSight(arena.grid, enemy.x, enemy.y, p.x, p.y, 'enemy')
      )
        arena.damagePlayer(def.damage, enemy.x, enemy.y, 380, true);
      arena.emit({ type: 'shake', strength: enemy.isBoss ? 9 : 5 });
      break;
    }
    case 'shot':
      shoot(arena, enemy, angle, 230, def.damage);
      // A mud spitter also fouls the ground where it aimed.
      if (def.behavior === 'mud_spitter') arena.spawnMud(p.x, p.y, 46);
      break;
    case 'spread':
      for (const offset of [-0.32, 0, 0.32])
        shoot(arena, enemy, angle + offset, enemy.isBoss ? phase.speed + 20 : 210, def.damage);
      break;
    case 'ring': {
      const count = enemy.isBoss ? phase.ring : 8;
      const twist = arena.rng.range(0, Math.PI * 2);
      for (let i = 0; i < count; i++)
        shoot(arena, enemy, twist + (i / count) * Math.PI * 2, phase.speed, def.damage);
      break;
    }
    case 'summon':
      summon(arena, enemy);
      break;
    case 'beam': {
      // A long line attack: dodge out of the lane, not away from the caster.
      const length = laneLength(arena.grid, enemy.x, enemy.y, angle, BEAM_LENGTH);
      const width = enemy.isBoss ? 34 : 24;
      const ex = enemy.x + Math.cos(angle) * length;
      const ey = enemy.y + Math.sin(angle) * length;
      if (segmentDistance(p.x, p.y, enemy.x, enemy.y, ex, ey) <= width / 2 + p.radius)
        arena.damagePlayer(def.damage, enemy.x, enemy.y, 220, true);
      arena.emit({ type: 'beam', x: enemy.x, y: enemy.y, angle, length, width });
      arena.emit({ type: 'shake', strength: 6 });
      break;
    }
    case 'mortar': {
      const mx = enemy.aimX ?? p.x;
      const my = enemy.aimY ?? p.y;
      for (const offset of MORTAR_OFFSETS) {
        const a = angle + Math.PI / 2;
        arena.spawnBlast(
          mx + Math.cos(a) * offset,
          my + Math.sin(a) * offset,
          mortarRadius(enemy.isBoss),
          0.62,
          def.damage
        );
      }
      break;
    }
    case 'mines': {
      const mx = enemy.aimX ?? p.x;
      const my = enemy.aimY ?? p.y;
      for (const a of mineOffsets(enemy))
        arena.spawnMine(
          mx + Math.cos(a) * MINE_DISTANCE,
          my + Math.sin(a) * MINE_DISTANCE,
          Math.round(def.damage * 0.9)
        );
      break;
    }
    case 'spiral': {
      for (const a of spiralAngles(enemy)) shoot(arena, enemy, a, phase.speed * 0.85, def.damage);
      break;
    }
    case 'blink': {
      let tx = enemy.blinkX;
      let ty = enemy.blinkY;
      if (tx === undefined || ty === undefined) {
        const landing = blinkLanding(arena, enemy);
        tx = landing.x;
        ty = landing.y;
      }
      const oldX = enemy.x;
      const oldY = enemy.y;
      if (validBlinkLanding(arena, tx, ty, enemy)) {
        enemy.x = tx;
        enemy.y = ty;
        arena.emit({ type: 'blink', x: oldX, y: oldY, toX: tx, toY: ty });
      }
      if (Math.hypot(p.x - enemy.x, p.y - enemy.y) <= 86)
        arena.damagePlayer(def.damage, enemy.x, enemy.y, 320, true);
      break;
    }
    case 'bomb':
      arena.spawnBomb(
        enemy.x + Math.cos(angle) * 18,
        enemy.y + Math.sin(angle) * 18,
        Math.cos(angle) * 260,
        Math.sin(angle) * 260,
        'enemy',
        Math.round(def.damage * 0.9),
        1.55
      );
      break;
    case 'swarm': {
      const roster = arena.roster.length > 0 ? arena.roster : ['scavenger'];
      // Swarm shares the same add cap as summon; spawn only the free slots so
      // a partial cap still gets some pressure without flooding the arena.
      const count = Math.min(3, Math.max(0, MAX_SUMMONS - summonCount(arena, enemy)));
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + arena.rng.range(0, 1);
        const x = enemy.x + Math.cos(a) * 56;
        const y = enemy.y + Math.sin(a) * 56;
        if (arena.grid.isSolidAtPixel(x, y)) continue;
        // Adds keep the spawning state createEnemy gives them, like summon adds.
        arena.spawnEnemy(arena.rng.pick(roster), x, y, enemy.roomId, false, 1, false);
      }
      break;
    }
    case 'hook': {
      // The tether resolves against the lane locked at windup commit, not
      // the live walker: strafing off the telegraphed lane dodges it.
      const aimX = enemy.aimX ?? p.x;
      const aimY = enemy.aimY ?? p.y;
      const aimDist = Math.hypot(aimX - enemy.x, aimY - enemy.y) || 1;
      const reach = Math.min(330, aimDist);
      const endX = enemy.x + ((aimX - enemy.x) / aimDist) * reach;
      const endY = enemy.y + ((aimY - enemy.y) / aimDist) * reach;
      arena.emit({ type: 'hook', x: enemy.x, y: enemy.y, toX: endX, toY: endY });
      if (
        hasLineOfSight(arena.grid, enemy.x, enemy.y, endX, endY, 'enemy') &&
        segmentDistance(p.x, p.y, enemy.x, enemy.y, endX, endY) <= HOOK_TOLERANCE
      ) {
        arena.damagePlayer(Math.round(def.damage * 0.6), enemy.x, enemy.y, 40, true);
        p.knockX += (enemy.x - p.x) * 3.4;
        p.knockY += (enemy.y - p.y) * 3.4;
      }
      break;
    }
    case 'quake':
      for (let i = 1; i <= 4; i++)
        arena.spawnBlast(
          enemy.x + Math.cos(angle) * 62 * i,
          enemy.y + Math.sin(angle) * 62 * i,
          QUAKE_RADIUS,
          0.42 + i * 0.09,
          Math.round(def.damage * 0.8)
        );
      break;
    case 'fan': {
      // A wide five-shot cone: step through it or get around the caster.
      const speed = enemy.isBoss ? phase.speed + 10 : 210;
      for (const offset of [-0.5, -0.25, 0, 0.25, 0.5])
        shoot(arena, enemy, angle + offset, speed, def.damage);
      break;
    }
    case 'wall': {
      // A curtain of bolts with one gap: dash the gap or leave the lane.
      const gap = wallGapIndex(enemy.id);
      for (let i = 0; i < WALL_BOLT_OFFSETS.length; i++) {
        if (i === gap || i === gap + 1) continue;
        const offset = WALL_BOLT_OFFSETS[i];
        const px = enemy.x + Math.cos(angle + Math.PI / 2) * offset;
        const py = enemy.y + Math.sin(angle + Math.PI / 2) * offset;
        if (arena.grid.isSolidAtPixel(px, py)) continue;
        arena.spawnProjectile({
          owner: 'enemy',
          x: px,
          y: py,
          vx: Math.cos(angle) * 175,
          vy: Math.sin(angle) * 175,
          radius: 8,
          damage: def.damage,
          life: 4,
          pierce: 0,
        });
      }
      break;
    }
    case 'pillars':
      // Eruptions march toward the player, alternating off the centre line.
      for (let i = 1; i <= 5; i++) {
        const side = i % 2 === 0 ? 44 : -44;
        arena.spawnBlast(
          enemy.x + Math.cos(angle) * 58 * i + Math.cos(angle + Math.PI / 2) * side,
          enemy.y + Math.sin(angle) * 58 * i + Math.sin(angle + Math.PI / 2) * side,
          PILLARS_RADIUS,
          0.32 + i * 0.13,
          Math.round(def.damage * 0.85)
        );
      }
      break;
    case 'sweep':
      // The beam damage is resolved frame by frame in attack().
      arena.emit({ type: 'shake', strength: 4 });
      break;
    case 'bolt':
      // The player's own bolt: one fast, thin shot with a short tell.
      shoot(arena, enemy, angle, 430, Math.round(def.damage * 0.6));
      break;
    case 'lunge':
    case 'charge':
    case 'volley':
    case 'combo':
    case 'dashStrike':
      // Continuous attacks resolve over the attack phase.
      break;
  }
}

/** Shortest distance from a point to a line segment. */
function segmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

export function slamRadius(enemy: Enemy): number {
  return enemy.def.attackRange + (enemy.isBoss ? 60 : 34);
}

function shoot(arena: Arena, enemy: Enemy, angle: number, speed: number, damage: number): void {
  arena.spawnProjectile({
    owner: 'enemy',
    x: enemy.x + Math.cos(angle) * enemy.radius,
    y: enemy.y + Math.sin(angle) * enemy.radius,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: enemy.isBoss ? 8 : 7,
    damage,
    life: ENEMY_PROJECTILE_LIFE,
    pierce: 0,
  });
}

function summon(arena: Arena, boss: Enemy): void {
  // Summons come from the floor's own roster, so late bosses call late enemies.
  const roster = arena.roster.length > 0 ? arena.roster : ['memory_echo', 'scavenger'];
  // A summon starts with up to two adds, but never takes the room past the
  // same cap the swarm pattern uses. Starting at three residents, only one
  // free slot remains.
  const count = Math.min(2, Math.max(0, MAX_SUMMONS - summonCount(arena, boss)));
  for (let i = 0; i < count; i++) {
    const angle = arena.rng.range(0, Math.PI * 2);
    const x = boss.x + Math.cos(angle) * 70;
    const y = boss.y + Math.sin(angle) * 70;
    if (arena.grid.isSolidAtPixel(x, y)) continue;
    arena.spawnEnemy(arena.rng.pick(roster), x, y, boss.roomId, false, 1, false);
  }
}

function attack(arena: Arena, enemy: Enemy, dt: number): void {
  const p = arena.player;
  const def = enemy.def;
  if (enemy.attack === 'lunge' || enemy.attack === 'charge' || enemy.attack === 'dashStrike') {
    const speed =
      (enemy.attack === 'charge'
        ? 520
        : enemy.attack === 'dashStrike'
          ? dashStrikeSpeed(def)
          : lungeSpeed(def)) * moveScale(enemy.status ?? NO_STATUS);
    const hitWall = moveAndCollide(
      arena.grid,
      enemy,
      enemy.dirX * speed * dt,
      enemy.dirY * speed * dt,
      'enemy'
    );
    if (
      !enemy.attackLanded &&
      circlesTouch(enemy.x, enemy.y, enemy.radius + 4, p.x, p.y, p.radius)
    ) {
      arena.damagePlayer(
        def.damage,
        enemy.x,
        enemy.y,
        enemy.attack === 'charge' ? 420 : enemy.attack === 'dashStrike' ? 300 : 260,
        true
      );
      enemy.attackLanded = true;
      if (enemy.attack === 'dashStrike')
        arena.emit({
          type: 'enemySlash',
          x: enemy.x,
          y: enemy.y,
          angle: Math.atan2(enemy.dirY, enemy.dirX),
          combo: 2,
          weapon: slashWeapon(arena, enemy),
        });
    }
    if (hitWall && (enemy.attack === 'charge' || enemy.attack === 'dashStrike')) {
      // Slamming into a wall leaves the attacker open for a moment.
      arena.emit({ type: 'shake', strength: enemy.attack === 'charge' ? 7 : 4 });
      enemy.stateTime = 0;
      finishAttack(arena, enemy, enemy.attack === 'charge' ? 1.1 : 0.7);
      return;
    }
  } else if (enemy.attack === 'combo') {
    // Three player-style swings, each with its own step and arc.
    const hits = 3;
    const before = Math.floor(((ACTIVE.combo - enemy.stateTime - dt) / ACTIVE.combo) * hits);
    const after = Math.floor(((ACTIVE.combo - enemy.stateTime) / ACTIVE.combo) * hits);
    if (after > before && after <= hits) {
      const step = Math.min(hits - 1, after - 1);
      const offset = step === 0 ? -0.4 : step === 1 ? 0.4 : 0;
      // Keep the facing fixed: mutating it each step made the second and
      // third slashes fall on the same axis instead of their telegraphed lanes.
      const swing = Math.atan2(enemy.dirY, enemy.dirX) + offset;
      const reach = def.attackRange + 18;
      // A copy hits lighter than the player it copies: three clean swings are
      // punishing, but never a one-combo kill against a fresh checkpoint.
      const multiplier = step === 2 ? 0.75 : 0.4;
      const amount =
        enemy.def.id === 'mirror_self'
          ? mirrorComboStepDamage(def.damage, p.stats.maxHealth, step)
          : Math.round(def.damage * multiplier);
      if (
        inArc(enemy.x, enemy.y, swing, reach, 1, p.x, p.y, p.radius) &&
        hasLineOfSight(arena.grid, enemy.x, enemy.y, p.x, p.y, 'enemy')
      )
        arena.damagePlayer(amount, enemy.x, enemy.y, step === 2 ? 260 : 110, true, step > 0);
      const hx = enemy.x;
      const hy = enemy.y;
      const stepLen = 14 * moveScale(enemy.status ?? NO_STATUS);
      moveAndCollide(
        arena.grid,
        enemy,
        Math.cos(swing) * stepLen,
        Math.sin(swing) * stepLen,
        'enemy'
      );
      arena.emit({
        type: 'enemySlash',
        x: hx,
        y: hy,
        angle: swing,
        combo: step,
        weapon: slashWeapon(arena, enemy),
      });
    }
  } else if (enemy.attack === 'sweep') {
    // A rotating beam: one clean hit per sweep, telegraphed by the full arc.
    const angle = sweepBeamAngle(enemy);
    const sweepLen = sweepLaneLength(arena.grid, enemy.x, enemy.y, angle);
    const ex = enemy.x + Math.cos(angle) * sweepLen;
    const ey = enemy.y + Math.sin(angle) * sweepLen;
    const width = sweepBeamWidth(enemy.isBoss);
    if (
      !enemy.attackLanded &&
      segmentDistance(p.x, p.y, enemy.x, enemy.y, ex, ey) <= width / 2 + p.radius
    ) {
      arena.damagePlayer(def.damage, enemy.x, enemy.y, 240, true);
      enemy.attackLanded = true;
    }
  } else if (enemy.attack === 'volley') {
    // Five aimed shots across the attack phase. Clamp the pre-step fraction
    // so float dust cannot fire a stale shot at fraction zero, and allow the
    // fifth crossing so the last shot is not suppressed.
    const before = Math.max(
      0,
      Math.floor(((ACTIVE.volley - enemy.stateTime - dt) / ACTIVE.volley) * 5)
    );
    const after = Math.floor(((ACTIVE.volley - enemy.stateTime) / ACTIVE.volley) * 5);
    if (after > before && after <= 5) {
      // All five shots follow the lane frozen at windup commit (dir), so
      // sidestepping the telegraph after the commit dodges the volley.
      const angle = Math.atan2(enemy.dirY, enemy.dirX);
      shoot(arena, enemy, angle, phaseTuning(enemy).speed + 40, def.damage);
    }
  }
  if (enemy.stateTime <= 0) finishAttack(arena, enemy, recoverFor(enemy));
}

function finishAttack(arena: Arena, enemy: Enemy, recover: number): void {
  enemy.state = 'recover';
  enemy.stateTime = recover;
  const base = enemy.isBoss
    ? Math.max(1.1, enemy.def.attackCooldown) * phaseTuning(enemy).cooldown
    : enemy.def.attackCooldown;
  enemy.cooldown = base * arena.rng.range(0.85, 1.2);
}

/** The sim's boss phase thresholds, shared with the view so its tell cannot drift. */
export const BOSS_PHASE_THRESHOLDS = { phase1: 0.6, phase2: 0.3 } as const;

export function bossPhaseFor(health: number, maxHealth: number): 0 | 1 | 2 {
  const fraction = maxHealth > 0 ? health / maxHealth : 1;
  return fraction <= BOSS_PHASE_THRESHOLDS.phase2
    ? 2
    : fraction <= BOSS_PHASE_THRESHOLDS.phase1
      ? 1
      : 0;
}

/** Phase count at a health fraction, honouring the boss's authored breakpoints. */
export function bossPhaseForDef(def: EnemyDef, health: number, maxHealth: number): number {
  const phases = def?.phases;
  if (!phases || phases.length === 0) return bossPhaseFor(health, maxHealth);
  const fraction = maxHealth > 0 ? health / maxHealth : 1;
  let phase = 0;
  for (const beat of phases) if (fraction <= beat.healthThreshold) phase++;
  return phase;
}

/** Base stats captured before any authored phase multiplier is applied. */
const phaseBases = new WeakMap<Enemy, { speed: number; damage: number }>();

/** Authored phase abilities mapped to the telegraphed attack that delivers them. */
const PHASE_ABILITY_ATTACKS: Record<string, AttackKind> = {
  forgotten_army: 'swarm',
  void_domain: 'spiral',
  timeline_shift: 'spiral',
  reconstruction_beam: 'volley',
  true_ending: 'sweep',
  shock_ring: 'ring',
  tidal_sweep: 'sweep',
  mine_laying: 'mines',
  pillar_eruption: 'pillars',
  quake_stomp: 'quake',
  shard_fan: 'fan',
  first_mortar: 'mortar',
  hymn_volley: 'volley',
  choir_ring: 'ring',
  behemoth_beam: 'beam',
  behemoth_ring: 'ring',
  mirror_fan: 'fan',
  mirror_charge: 'charge',
  abyss_sweep: 'sweep',
  drowned_call: 'summon',
  first_volley: 'volley',
  storm_volley: 'volley',
  storm_mines: 'mines',
  chitin_charge: 'charge',
  chitin_volley: 'volley',
  salt_beam: 'beam',
  salt_mortar: 'mortar',
  reliquary_sweep: 'sweep',
  reliquary_call: 'summon',
  ruin_ring: 'ring',
  ruin_mortar: 'mortar',
  stormlord_dash: 'dashStrike',
  stormlord_ring: 'ring',
  bone_pillars: 'pillars',
  bone_slam: 'slam',
  drowned_sweep: 'sweep',
  drowned_slam: 'slam',
  mire_quake: 'quake',
  mire_volley: 'volley',
  thorn_spiral: 'spiral',
  thorn_beam: 'beam',
  clockwork_mines: 'mines',
  cinder_ring: 'ring',
  crystal_slam: 'slam',
};

/** Attack kinds unlocked by the authored phases a boss has already crossed. */
export function phaseAbilities(def: EnemyDef, phase: number): AttackKind[] {
  const kinds: AttackKind[] = [];
  const phases = def.phases ?? [];
  for (let i = 0; i < Math.min(phase, phases.length); i++)
    for (const id of phases[i].newAbilities ?? []) {
      const kind = PHASE_ABILITY_ATTACKS[id];
      if (kind && !kinds.includes(kind)) kinds.push(kind);
    }
  return kinds;
}
/** Per-attack recovery: heavy attacks stay punishable longer than light casts. */
const RECOVER: Partial<Record<AttackKind, { trash: number; boss: number }>> = {
  slam: { trash: 0.7, boss: 0.85 },
  quake: { trash: 0.7, boss: 0.85 },
  sweep: { trash: 0.65, boss: 0.8 },
  pillars: { trash: 0.65, boss: 0.8 },
  beam: { trash: 0.6, boss: 0.75 },
  combo: { trash: 0.55, boss: 0.7 },
  summon: { trash: 0.55, boss: 0.65 },
  swarm: { trash: 0.55, boss: 0.65 },
  hook: { trash: 0.5, boss: 0.6 },
  blink: { trash: 0.45, boss: 0.55 },
  dashStrike: { trash: 0.45, boss: 0.55 },
  charge: { trash: 0.45, boss: 0.55 },
  strike: { trash: 0.4, boss: 0.5 },
  lunge: { trash: 0.4, boss: 0.5 },
  wall: { trash: 0.35, boss: 0.5 },
  mortar: { trash: 0.35, boss: 0.5 },
  mines: { trash: 0.35, boss: 0.5 },
  bomb: { trash: 0.35, boss: 0.5 },
  shot: { trash: 0.3, boss: 0.45 },
  spread: { trash: 0.3, boss: 0.45 },
  fan: { trash: 0.3, boss: 0.45 },
  volley: { trash: 0.3, boss: 0.45 },
  bolt: { trash: 0.3, boss: 0.45 },
  ring: { trash: 0.3, boss: 0.45 },
  spiral: { trash: 0.3, boss: 0.45 },
};

/** Recovery seconds after the enemy's current attack (shared with tests/view). */
export function recoverFor(enemy: Enemy): number {
  const r = RECOVER[enemy.attack];
  if (!r) return enemy.isBoss ? 0.55 : 0.45;
  return enemy.isBoss ? r.boss : r.trash;
}

/** Advances a boss to its health phase and returns each phase crossed. */
export function updateBossPhase(enemy: Enemy): number[] {
  if (!enemy.isBoss) return [];
  const target = bossPhaseForDef(enemy.def, enemy.health, enemy.maxHealth);
  const crossed: number[] = [];
  while (enemy.phase < target) {
    enemy.phase++;
    crossed.push(enemy.phase);
  }
  if (crossed.length === 0 || !enemy.def) return crossed;
  let base = phaseBases.get(enemy);
  if (!base) {
    base = { speed: enemy.def.speed, damage: enemy.def.damage };
    phaseBases.set(enemy, base);
  }
  const phases = enemy.def.phases ?? [];
  let speedMult = 1;
  let damageMult = 1;
  for (let i = 0; i < Math.min(enemy.phase, phases.length); i++) {
    speedMult *= phases[i].speedMult ?? 1;
    damageMult *= phases[i].damageMult ?? 1;
  }
  const granted = phaseAbilities(enemy.def, enemy.phase);
  if (granted.length) {
    const base = BOSS_PATTERNS[enemy.def.id] ?? BOSS_PATTERNS.keeper;
    // Splice the unlock in as the NEXT attack so the player sees it land now,
    // not a full cycle later. Index into the CURRENT pattern (chase reads
    // patternIndex % pattern.length), inserting only unlocks not yet present.
    const cur = enemy.pattern ?? base;
    const fresh = granted.filter((k) => !cur.includes(k));
    if (fresh.length) {
      const newLen = cur.length + fresh.length;
      const at = Math.min(enemy.patternIndex % newLen, cur.length);
      enemy.pattern = [...cur.slice(0, at), ...fresh, ...cur.slice(at)];
    }
  }
  enemy.def = {
    ...enemy.def,
    speed: Math.round(base.speed * speedMult),
    damage: Math.round(base.damage * damageMult),
  };
  return crossed;
}
