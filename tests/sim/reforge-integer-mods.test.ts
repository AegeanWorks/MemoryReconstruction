import { describe, expect, it } from 'vitest';
import { applyEquipment, emptyEquipment } from '../../src/sim/equipment';
import { computeStats } from '../../src/sim/upgrades';
import type { EquipmentSlots } from '../../src/sim/equipment';

function withRelic(slot: 'armor' | 'head', defId: string, rank: number) {
  const equipment = { ...emptyEquipment(), [slot]: { uid: 1, defId, rank } } as EquipmentSlots;
  return applyEquipment(computeStats({}), equipment);
}

describe('reforge improves integer relic mods', () => {
  it('raises a +1 max-potions mod at rank three', () => {
    const base = withRelic('armor', 'mire_talisman', 0);
    const reforged = withRelic('armor', 'mire_talisman', 3);
    expect(base.maxPotions).toBe(computeStats({}).maxPotions + 1);
    expect(reforged.maxPotions).toBeGreaterThan(base.maxPotions);
  });

  it('raises a +1 bolt-pierce mod at rank three', () => {
    const base = withRelic('head', 'void_visor', 0);
    const reforged = withRelic('head', 'void_visor', 3);
    expect(base.boltPierce).toBeGreaterThan(0);
    expect(reforged.boltPierce).toBeGreaterThan(base.boltPierce);
  });
});
