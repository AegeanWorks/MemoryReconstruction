import { describe, expect, it } from 'vitest';
import { NO_INPUT } from '../../src/sim/entities';
import { BOSS_PATTERNS, isMeleeBossId } from '../../src/sim/enemies';
import { createRun } from '../../src/sim/run';
import { World } from '../../src/sim/world';
import { Tile } from '../../src/sim/tiles';

const DT = 1 / 60;
const MELEE_MOVES = new Set(['combo', 'dashStrike']);

/** Distance a boss holds after three seconds of chasing a walker in the start room. */
function holdDistance(bossId: string): number {
  const run = createRun(20261107, []);
  run.depth = 7;
  const world = new World(run);
  world.enemies.length = 0;
  world.grid.tiles.fill(Tile.Floor);
  const room = world.floor.rooms.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
  const cx = (room.x + room.w / 2) * 32;
  const cy = (room.y + room.h / 2) * 32;
  const p = world.player;
  p.x = cx;
  p.y = cy;
  const boss = world.spawnEnemy(bossId, cx + 120, cy, -1, true);
  boss.state = 'chase';
  boss.cooldown = 999;
  for (let i = 0; i < 180; i++) world.step(NO_INPUT, DT);
  return Math.hypot(boss.x - p.x, boss.y - p.y);
}

describe('melee boss classification follows the attack data', () => {
  it('classifies every boss with a blade-range pattern as melee', () => {
    const meleeIds = Object.entries(BOSS_PATTERNS)
      .filter(([, pattern]) => pattern.some((move) => MELEE_MOVES.has(move)))
      .map(([id]) => id);
    expect(meleeIds.length).toBeGreaterThan(0);
    for (const id of meleeIds) {
      expect(
        isMeleeBossId(id),
        `${id} has ${BOSS_PATTERNS[id].join('/')} but holds at caster range`
      ).toBe(true);
    }
  });

  it('brings the mirror self to blade range so its combos can land', () => {
    expect(isMeleeBossId('mirror_self')).toBe(true);
    expect(holdDistance('mirror_self')).toBeLessThan(90);
  });
});
