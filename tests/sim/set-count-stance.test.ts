import { describe, expect, it } from 'vitest';
import {
  RELIC_SETS,
  activeSets,
  applyEquipment,
  emptyEquipment,
  wornSetCount,
  type EquipmentItem,
  type EquipmentSlots,
} from '../../src/sim/equipment';
import { computeStats } from '../../src/sim/upgrades';

function item(defId: string, uid = 1): EquipmentItem {
  return { uid, defId };
}

/** Fully worn Reliquary: colossus_plate is greatsword-only. */
const RELIQUARY: EquipmentSlots = {
  ...emptyEquipment(),
  armor: item('colossus_plate'),
  head: item('iron_helm'),
  trinket: item('ember_ward'),
};

const reliquary = RELIC_SETS.find((set) => set.id === 'reliquary')!;

describe('a set count never promises pieces the stance has darkened', () => {
  it('counts a stance-dark piece once the weapon is given', () => {
    // The sheet used to count every worn slot, so a fully worn Reliquary read
    // "3/3 worn" under the sword while only two pieces were live and only the
    // two-piece bonus applied.
    expect(wornSetCount(reliquary, RELIQUARY, 'greatsword')).toBe(3);
    expect(wornSetCount(reliquary, RELIQUARY, 'sword')).toBe(2);
    expect(wornSetCount(reliquary, RELIQUARY, 'spear')).toBe(2);
  });

  it('agrees with the bonuses the simulation actually applies', () => {
    // Whatever the count says, the stats must match: 3 under the greatsword,
    // 2 otherwise, measured on the set's own 3-piece bonus.
    const base = computeStats({});
    const greatsword = applyEquipment(base, RELIQUARY, 'greatsword');
    const sword = applyEquipment(base, RELIQUARY, 'sword');
    expect(wornSetCount(reliquary, RELIQUARY, 'greatsword')).toBe(3);
    expect(wornSetCount(reliquary, RELIQUARY, 'sword')).toBe(2);
    expect(greatsword.damageReduction).toBeGreaterThan(sword.damageReduction);
    expect(greatsword.maxHealth).toBeGreaterThan(sword.maxHealth);
  });

  it('leaves the stance-free count alone for callers that pass no weapon', () => {
    // Backward compatibility: activeSets already hands in a filtered block, so
    // the two-argument form must keep counting whatever it is given.
    expect(wornSetCount(reliquary, RELIQUARY)).toBe(3);
    expect(wornSetCount(reliquary, emptyEquipment(), 'sword')).toBe(0);
  });

  it('does not darken an unrestricted set under any stance', () => {
    // Tidebound is the one set with no stance-locked piece.
    const tidebound = RELIC_SETS.find((set) => set.id === 'tidebound')!;
    const worn: EquipmentSlots = {
      ...emptyEquipment(),
      trinket: item('tide_lens'),
      cape: item('tidecloak'),
      armor: item('crystal_mail'),
    };
    for (const weapon of ['sword', 'spear', 'greatsword']) {
      expect(wornSetCount(tidebound, worn, weapon)).toBe(3);
    }
  });

  it('reports the same live count through the bag chips', () => {
    // The bag's own set chips printed count/pieces, so under the sword a fully
    // worn Reliquary read "Reliquary 3/3" while the sim paid the two-piece
    // bonus only.
    const underSword = activeSets(RELIQUARY, 'sword');
    const underGreatsword = activeSets(RELIQUARY, 'greatsword');
    expect(underSword).toEqual([{ set: reliquary, count: 2 }]);
    expect(underGreatsword).toEqual([{ set: reliquary, count: 3 }]);
  });

  it('darkens the sets that carry a greatsword-only relic', () => {
    // Voidwrought (void_cleaver) and Reliquary (colossus_plate) each include a
    // greatsword-only piece. Ashforged's ember_core now serves sword too, so
    // its count stays live under the sword.
    const fixtures: Array<[string, EquipmentSlots]> = [
      [
        'ashforged',
        {
          ...emptyEquipment(),
          weapon: item('ember_core'),
          trinket: item('ember_charm'),
          cape: item('ember_drape'),
        },
      ],
      [
        'voidwrought',
        {
          ...emptyEquipment(),
          weapon: item('void_cleaver'),
          armor: item('void_shroud'),
          cape: item('void_mantle'),
        },
      ],
      ['reliquary', RELIQUARY],
    ];
    for (const [id, worn] of fixtures) {
      const set = RELIC_SETS.find((entry) => entry.id === id)!;
      expect(wornSetCount(set, worn, 'greatsword'), `${id} under greatsword`).toBe(3);
      expect(wornSetCount(set, worn, 'sword'), `${id} under sword`).toBe(id === 'ashforged' ? 3 : 2);
    }
  });
});
