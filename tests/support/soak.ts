/**
 * Combat-load soak: one B1-geared walker (the same reference build the boss
 * TTK audits use) fights a controlled three-enemy sample from each depth's
 * roster. Invulnerable so the measurement is the load, not bot survival;
 * deterministic, fixed step, no wall clock.
 *
 * Baselines: tests/fixtures/soak-baseline.json, compared with tolerances so a
 * tuning change that shifts pacing is visible in one diff.
 */
import { NO_INPUT } from '../../src/sim/entities';
import { floorPlan } from '../../src/sim/content';
import { createRun, type Difficulty } from '../../src/sim/run';
import { World } from '../../src/sim/world';
import { Tile } from '../../src/sim/tiles';

export const DT = 1 / 60;
export const SOAK_DEPTHS = [0, 6, 12, 18, 25] as const;
export const SOAK_SEEDS = [1, 2] as const;
export const SOAK_DIFFICULTIES: readonly Difficulty[] = ['normal', 'nightmare'];
export const SAMPLE_SIZE = 3;
export const CAP_FRAMES = 1800; // 30s per cell

export interface SoakCell {
  depth: number;
  seed: number;
  difficulty: Difficulty;
  sample: number;
  killed: number;
  frames: number;
  shards: number;
  levels: number;
  timedOut: boolean;
}

function nearestEnemy(world: World): { x: number; y: number } | undefined {
  let best: { x: number; y: number } | undefined;
  let bestDist = Infinity;
  for (const e of world.enemies) {
    if (e.state === 'dying' || e.state === 'spawning') continue;
    const d = Math.hypot(e.x - world.player.x, e.y - world.player.y);
    if (d < bestDist) {
      bestDist = d;
      best = { x: e.x, y: e.y };
    }
  }
  return best;
}

/** One sample wave at one depth, B1 gear, immortal walker. */
export function runCell(depth: number, seed: number, difficulty: Difficulty): SoakCell {
  const run = createRun(seed, [], difficulty);
  run.depth = depth;
  const world = new World(run);
  const p = world.player;
  // B1 reference build (matches the boss TTK recipe).
  p.stats.meleeDamage = 24;
  p.stats.attackSpeed = 1.15;
  p.weapon = 'sword';
  p.invulnerable = 999999;
  p.shards = 0;

  // A clear arena in the largest room, then a deterministic ring of samples.
  const room = world.floor.rooms.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
  world.grid.tiles.fill(Tile.Floor);
  p.x = (room.x + room.w / 2) * 32;
  p.y = (room.y + room.h / 2) * 32;
  world.enemies.length = 0;
  const plan = floorPlan(depth);
  const ring = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
  for (let i = 0; i < SAMPLE_SIZE; i++) {
    const enemy = world.spawnEnemy(
      plan.roster[i % plan.roster.length],
      p.x + Math.cos(ring[i]) * 130,
      p.y + Math.sin(ring[i]) * 130,
      room.id
    );
    enemy.state = 'chase';
    enemy.cooldown = 2;
  }

  const startLevel = p.level;
  let frames = 0;
  let killed = 0;
  for (let f = 0; f < CAP_FRAMES; f++) {
    if (world.run.pendingChoices.length > 0) world.run.pendingChoices = [];
    const target = nearestEnemy(world);
    const dx = target ? target.x - p.x : 0;
    const dy = target ? target.y - p.y : 0;
    const dist = Math.hypot(dx, dy);
    const retreating = p.swingTime >= 0;
    const move = !target ? 0 : retreating ? -1 : dist > 74 ? 1 : 0;
    world.step(
      {
        ...NO_INPUT,
        moveX: target ? (move * dx) / (dist || 1) : 0,
        moveY: target ? (move * dy) / (dist || 1) : 0,
        aimX: target ? target.x : p.x + 100,
        aimY: target ? target.y : p.y,
        attack: target !== undefined && dist <= 75 && p.swingTime < 0,
      },
      DT
    );
    frames++;
    if (world.run.pendingChoices.length > 0) world.run.pendingChoices = [];
    const dead = world.enemies.filter((e) => e.state === 'dying' || e.health <= 0).length;
    killed = Math.min(SAMPLE_SIZE, dead);
    if (killed >= SAMPLE_SIZE || world.enemies.length === 0) break;
  }

  return {
    depth,
    seed,
    difficulty,
    sample: SAMPLE_SIZE,
    killed,
    frames,
    shards: p.shards,
    levels: p.level - startLevel,
    timedOut: killed < SAMPLE_SIZE,
  };
}

export function runTable(): SoakCell[] {
  const cells: SoakCell[] = [];
  for (const depth of SOAK_DEPTHS) {
    for (const seed of SOAK_SEEDS) {
      for (const difficulty of SOAK_DIFFICULTIES) {
        cells.push(runCell(depth, seed, difficulty));
      }
    }
  }
  return cells;
}