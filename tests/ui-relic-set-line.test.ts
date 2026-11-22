import { describe, expect, it } from 'vitest';
import { relicSetLine } from '../src/ui/Screens';
import { RELIC_SETS, applyEquipment, emptyEquipment, wornSetCount } from '../src/sim/equipment';
import type { EquipmentItem, EquipmentSlots } from '../src/sim/equipment';
import { computeStats } from '../src/sim/upgrades';

function item(defId: string, uid = 1): EquipmentItem {
  return { uid, defId };
}

describe('the relic sheet set line', () => {
  it('states the count when nothing would change', () => {
    expect(relicSetLine('Reliquary', 3, 2, 2)).toBe('Reliquary · 2/3 worn');
    expect(relicSetLine('Reliquary', 3, 3, 3)).toBe('Reliquary · 3/3 worn');
  });

  it('names the count this piece would reach', () => {
    // Two Reliquary pieces worn and the third in the bag: the sheet used to
    // say "2/3 worn" while showing the piece that completes the set.
    expect(relicSetLine('Reliquary', 3, 2, 3)).toBe('Reliquary · 2/3 worn now · 3/3 with this');
  });

  it('never claims a set completes when this piece is already counted', () => {
    const { set } = { set: RELIC_SETS.find((s) => s.id === 'reliquary')! };
    const worn: EquipmentSlots = {
      ...emptyEquipment(),
      armor: item('colossus_plate'),
      head: item('iron_helm'),
    };
    expect(wornSetCount(set, worn)).toBe(2);
    const withWard: EquipmentSlots = { ...worn, trinket: item('ember_ward') };
    // The hypothetical block the sheet will pass in must count the candidate.
    expect(wornSetCount(set, withWard)).toBe(3);
    expect(relicSetLine(set.name, set.pieces.length, 2, 3)).toContain('3/3 with this');
  });

  it('matches the stat block a swap actually produces', () => {
    // The 3-piece Reliquary bonus is +8% damage reduction, so the hypothetical
    // block must show it the moment the third piece is worn.
    const two: EquipmentSlots = {
      ...emptyEquipment(),
      armor: item('colossus_plate'),
      head: item('iron_helm'),
    };
    const three: EquipmentSlots = { ...two, trinket: item('ember_ward') };
    const before = applyEquipment(computeStats({}), two);
    const after = applyEquipment(computeStats({}), three);
    expect(after.damageReduction).toBeGreaterThan(before.damageReduction);
  });
});
