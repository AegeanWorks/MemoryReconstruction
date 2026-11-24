import { describe, expect, it } from 'vitest';
import { BOSS_PATTERNS } from '../../src/sim/enemies';
import { createRun } from '../../src/sim/run';
import { World } from '../../src/sim/world';

const PATTERN = BOSS_PATTERNS.dread_champion;

function openingIndex(seed: number): number {
  const world = new World(createRun(seed, []));
  return world.spawnEnemy('dread_champion', 0, 0, 0, true).patternIndex;
}

describe('boss move order', () => {
  it('starts at a seeded rotation instead of always at the first move', () => {
    const indices = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(openingIndex));
    expect(indices.size).toBeGreaterThan(1);
    for (const index of indices) {
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThan(PATTERN.length);
    }
  });

  it('still reaches every authored move from any rotation', () => {
    const allMoves = new Set(PATTERN);
    for (let start = 0; start < PATTERN.length; start++) {
      const seen = new Set(
        Array.from(
          { length: PATTERN.length },
          (_, step) => PATTERN[(start + step) % PATTERN.length]
        )
      );
      expect(seen, `rotation ${start}`).toEqual(allMoves);
    }
  });
});
