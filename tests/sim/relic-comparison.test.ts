import { describe, expect, it } from 'vitest';
import {
  EQUIPMENT,
  applyEquipment,
  emptyEquipment,
  isStatGain,
  isStrictUpgrade,
  relicSellShards,
  slotFor,
} from '../../src/sim/equipment';
import type { EquipmentItem, EquipmentSlot, EquipmentSlots } from '../../src/sim/equipment';
import { computeStats } from '../../src/sim/upgrades';

/** Builds a carried copy of a real relic, optionally reforged. */
function carried(defId: string, rank = 0): EquipmentItem {
  return { uid: 1, defId, rank };
}

/** A full stat block with one relic worn in the given slot. */
function wearing(slot: EquipmentSlot, defId: string, rank = 0) {
  const equipment = { ...emptyEquipment(), [slot]: carried(defId, rank) } as EquipmentSlots;
  return applyEquipment(computeStats({}), equipment);
}

describe('relic comparison', () => {
  it('knows which direction each stat improves', () => {
    expect(isStatGain('maxHealth', 100, 110)).toBe(true);
    expect(isStatGain('maxHealth', 110, 100)).toBe(false);
    // These two are the exception: a shorter dash recharge and a cheaper bolt
    // are gains even though the number falls.
    expect(isStatGain('dashRecharge', 1.1, 0.88)).toBe(true);
    expect(isStatGain('dashRecharge', 0.88, 1.1)).toBe(false);
    expect(isStatGain('boltCost', 18, 16)).toBe(true);
    expect(isStatGain('maxHealth', 100, 100)).toBe(false);
  });

  it('calls a swap an upgrade only when no stat falls', () => {
    const before = computeStats({});
    const better = { ...before, maxHealth: before.maxHealth + 20 };
    const mixed = {
      ...before,
      maxHealth: before.maxHealth + 20,
      moveSpeed: before.moveSpeed - 5,
    };
    expect(isStrictUpgrade(before, better)).toBe(true);
    expect(isStrictUpgrade(before, mixed)).toBe(false);
    expect(isStrictUpgrade(before, before)).toBe(false);
  });

  it('calls the reforged mail an upgrade over the plate now penalties stay flat', () => {
    // Wave 36 reforge math (+25% a rank): the rank-3 mail now beats the plate
    // on health (153 vs 140) and armour but its scaled move penalty (-8.75%)
    // falls a step below the plate's (-8%), so neither swap is a strict
    // upgrade. The old numbers (HP -1, Move -2.1, Armor -2.9pp against the
    // mail) no longer hold at the stronger step.
    const reforgedMail = wearing('armor', 'crystal_mail', 3);
    const plate = wearing('armor', 'colossus_plate');
    expect(isStrictUpgrade(reforgedMail, plate)).toBe(false);
    // Wave 40 F6: speed penalties no longer scale with rank, so the mail's
    // -5% now strictly beats the plate's -8% alongside its HP/armour gains.
    expect(isStrictUpgrade(plate, reforgedMail)).toBe(true);
  });

  it('calls neither the ward nor the anchor a strict upgrade at rank two', () => {
    // At the wave-36 step the twice-reforged anchor's +10 health scales to
    // +15 (115 total), past the ward's 112, while the ward still adds armour
    // the anchor lacks: a genuine health-for-armour trade, strict neither way.
    const anchor = wearing('trinket', 'soul_anchor', 2);
    const ward = wearing('trinket', 'ember_ward');
    expect(isStrictUpgrade(anchor, ward)).toBe(false);
    expect(isStrictUpgrade(ward, anchor)).toBe(false);
  });

  it('reports the slot a relic occupies', () => {
    for (const def of EQUIPMENT) {
      expect(slotFor(def.id), def.id).toBe(def.slot);
    }
  });

  it('prices a sale by rarity alone', () => {
    for (const def of EQUIPMENT) {
      const expected = def.rarity === 'epic' ? 24 : def.rarity === 'rare' ? 14 : 8;
      expect(relicSellShards(def), def.id).toBe(expected);
    }
  });
});
