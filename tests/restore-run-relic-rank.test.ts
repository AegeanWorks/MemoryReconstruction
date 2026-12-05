import { describe, expect, it } from 'vitest';
import { createRun, restoreRun } from '../src/sim/run';
import { REFORGE_STEP, reforgeScale } from '../src/sim/equipment';

function withRelic(place: 'worn' | 'bag', rank: unknown) {
  const run = createRun(1, []) as unknown as Record<string, any>;
  const item: { uid: number; defId: string; rank?: unknown } = { uid: 1, defId: 'ember_ward' };
  if (rank !== undefined) item.rank = rank;
  if (place === 'worn') run.player.equipment.trinket = item;
  else run.player.inventory.push(item);
  return restoreRun(JSON.parse(JSON.stringify(run)))!;
}

const FINITE_STATS = ['maxHealth', 'maxMana', 'meleeDamage', 'damageReduction', 'critChance'] as const;

describe('restoreRun keeps every relic reforge rank usable', () => {
  it('loads a worn relic with a non-numeric rank as rank 0 instead of NaN stats', () => {
    // reforgeScale() floors with Math.floor, so a hand-edited "abc" reached
    // Math.max(0, Math.min(3, NaN)) = NaN and every numeric mod became NaN.
    const restored = withRelic('worn', 'abc');
    for (const stat of FINITE_STATS) {
      expect(Number.isFinite(restored.player.stats[stat]), `${stat} is not finite`).toBe(true);
    }
    expect(Number.isFinite(restored.player.health)).toBe(true);
    expect(restored.player.equipment.trinket?.rank ?? 0).toBe(0);
  });

  it('loads a carried relic with a non-numeric rank as rank 0', () => {
    const restored = withRelic('bag', { bad: true });
    expect(restored.player.inventory[0]?.rank ?? 0).toBe(0);
    for (const stat of FINITE_STATS) {
      expect(Number.isFinite(restored.player.stats[stat]), `${stat} is not finite`).toBe(true);
    }
  });

  it('caps an over-rank worn relic at the highest real rank', () => {
    const over = withRelic('worn', 99);
    const max = withRelic('worn', 3);
    expect(over.player.equipment.trinket?.rank).toBe(3);
    expect(over.player.stats).toEqual(max.player.stats);
    expect(reforgeScale(over.player.equipment.trinket?.rank ?? 0)).toBeCloseTo(1 + REFORGE_STEP * 3, 10);
  });

  it('floors a negative or fractional rank into the legal range', () => {
    expect(withRelic('worn', -4).player.equipment.trinket?.rank).toBe(0);
    expect(withRelic('worn', 2.7).player.equipment.trinket?.rank).toBe(2);
  });

  it('leaves a relic that never had a rank without one', () => {
    const restored = withRelic('worn', undefined);
    expect(restored.player.equipment.trinket).toEqual({ uid: 1, defId: 'ember_ward' });
  });
});
