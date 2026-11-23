import { describe, expect, it } from 'vitest';
import { generateFloor } from '../../src/sim/dungeon';

const SEEDS = [1, 2, 3, 7, 42, 1337, 9001, 12345, 54321, 20261124];

describe('opening floor pacing', () => {
  it('never rolls the multi-wave colosseum on Section 1', () => {
    for (const seed of SEEDS) {
      // Seven rooms is the shipped opening-floor plan (content.ts depth 0).
      const floor = generateFloor(seed, 0, { roomCount: 7 });
      expect(
        floor.rooms.filter((room) => room.kind === 'colosseum'),
        `seed ${seed} put a colosseum on the teaching floor`
      ).toHaveLength(0);
    }
  });

  it('still offers the colosseum once the walker knows the stances', () => {
    let found = 0;
    for (const seed of SEEDS) {
      const floor = generateFloor(seed, 2, { roomCount: 10 });
      if (floor.rooms.some((room) => room.kind === 'colosseum')) found++;
    }
    expect(found).toBeGreaterThan(0);
  });
});
