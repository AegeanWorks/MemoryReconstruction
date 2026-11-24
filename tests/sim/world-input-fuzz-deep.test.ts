import { describe, expect, it } from 'vitest';
import { createRun } from '../../src/sim/run';
import type { Difficulty } from '../../src/sim/run';
import { TILE_SIZE } from '../../src/sim/tiles';
import { World } from '../../src/sim/world';

type Frame = Parameters<World['step']>[0];

function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function randomFrame(random: () => number, world: World): Frame {
  const p = world.player;
  const moveAngle = random() * Math.PI * 2;
  const move = random() < 0.2 ? 0 : 1;
  const aimAngle = random() * Math.PI * 2;
  const frame: Frame = {
    moveX: Math.cos(moveAngle) * move,
    moveY: Math.sin(moveAngle) * move,
    aimX: p.x + Math.cos(aimAngle) * 120,
    aimY: p.y + Math.sin(aimAngle) * 120,
    attack: random() < 0.45,
    bolt: random() < 0.2,
    dash: random() < 0.12,
    potion: random() < 0.02,
    manaPotion: random() < 0.02,
    interact: random() < 0.01,
    weapon: random() < 0.1 ? Math.floor(random() * 3) : -1,
    bomb: random() < 0.03,
    trap: random() < 0.03,
    art: random() < 0.1,
    rage: random() < 0.05,
  };
  if (random() < 1 / 30) {
    const keys: Array<keyof Frame> = ['moveX', 'moveY', 'aimX', 'aimY'];
    const key = keys[Math.floor(random() * keys.length)];
    (frame[key] as number) = random() < 0.5 ? Number.NaN : Number.POSITIVE_INFINITY;
  }
  return frame;
}

const INPUT_BASE = {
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

describe('random play in deep sections', () => {
  it('keeps every invariant on all difficulties at sections 1, 19, 25 and 27', () => {
    const violations: string[] = [];
    let simulated = 0;

    for (const difficulty of ['story', 'normal', 'nightmare'] as Difficulty[]) {
      for (const depth of [0, 18, 24, 26]) {
        for (let seed = 1; seed <= 10; seed++) {
          const random = rng(seed * 2246822519 + depth * 97);
          const run = createRun(seed, [], difficulty);
          run.depth = depth;
          const world = new World(run);
          const grid = world.grid;
          const maxX = grid.width * TILE_SIZE;
          const maxY = grid.height * TILE_SIZE;
          const where = `${difficulty} d${depth} seed ${seed}`;

          for (let step = 0; step < 150; step++) {
            try {
              world.step(randomFrame(random, world), 1 / 60);
            } catch (error) {
              violations.push(`${where} step ${step}: threw ${String(error).slice(0, 80)}`);
              break;
            }
            simulated++;
            const p = world.player;
            const at = `${where} step ${step}`;

            if (!(Number.isFinite(p.x) && Number.isFinite(p.y))) violations.push(`${at}: position`);
            else if (!(p.x > 0 && p.x < maxX && p.y > 0 && p.y < maxY))
              violations.push(`${at}: bounds`);
            else if (grid.isSolidAtPixel(p.x, p.y)) violations.push(`${at}: inside wall`);

            if (!(Number.isFinite(p.health) && p.health >= 0)) violations.push(`${at}: health`);
            else if (p.health > p.stats.maxHealth + 1e-6) violations.push(`${at}: health over max`);
            if (!(Number.isFinite(p.mana) && p.mana >= 0)) violations.push(`${at}: mana`);
            if (!(Number.isFinite(p.xp) && p.xp >= 0)) violations.push(`${at}: xp`);
            if (!(Number.isFinite(p.shards) && p.shards >= 0)) violations.push(`${at}: shards`);
            if (!(Number.isInteger(p.level) && p.level >= 1)) violations.push(`${at}: level`);
            if (!Number.isFinite(world.run.stats.elapsed)) violations.push(`${at}: elapsed`);

            for (const e of world.enemies) {
              if (!(Number.isFinite(e.x) && Number.isFinite(e.y))) {
                violations.push(`${at}: enemy position`);
                break;
              }
              if (!(Number.isFinite(e.health) && e.health >= 0)) {
                violations.push(`${at}: enemy health`);
                break;
              }
            }
            for (const pr of world.projectiles) {
              if (!(Number.isFinite(pr.x) && Number.isFinite(pr.y))) {
                violations.push(`${at}: projectile`);
                break;
              }
            }
            for (const b of world.blasts) {
              if (!(Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.radius))) {
                violations.push(`${at}: blast`);
                break;
              }
            }
            if (violations.length > 12) break;
            if (world.dead || world.awaitingChoice) break;
          }
          if (violations.length > 12) break;
        }
        if (violations.length > 12) break;
      }
      if (violations.length > 12) break;
    }

    expect(simulated).toBeGreaterThan(6000);
    expect(violations).toEqual([]);
  });
});
