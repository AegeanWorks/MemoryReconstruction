import { describe, expect, it } from 'vitest';
import { createRun, restoreRun } from '../src/sim/run';

function restoreWith(
  supplies: Partial<{ potions: number; bombs: number; traps: number; manaPotions: number }>
) {
  const run = createRun(1, []);
  Object.assign(run.player, supplies);
  return restoreRun(JSON.parse(JSON.stringify(run)))!;
}

describe('restoreRun clamps every carried supply', () => {
  it('clamps an over-cap potion count to maxPotions', () => {
    const restored = restoreWith({ potions: 999 });
    expect(restored.player.potions).toBeLessThanOrEqual(restored.player.stats.maxPotions);
    expect(restored.player.potions).toBeGreaterThanOrEqual(0);
  });

  it('clamps a negative potion count to zero', () => {
    const restored = restoreWith({ potions: -2 });
    expect(restored.player.potions).toBe(0);
  });

  it('keeps a healthy count unchanged', () => {
    const restored = restoreWith({ potions: 2 });
    expect(restored.player.potions).toBe(2);
  });
});
