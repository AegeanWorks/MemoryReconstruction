import { describe, expect, it } from 'vitest';
import { createRun, restoreRun } from '../src/sim/run';

function restoreWith(mutate: (player: Record<string, any>) => void) {
  const run = createRun(1, []) as unknown as Record<string, any>;
  mutate(run.player);
  return restoreRun(JSON.parse(JSON.stringify(run)))!;
}

function allUids(player: { equipment: Record<string, any>; inventory: Array<{ uid: unknown }> }) {
  const worn = Object.values(player.equipment)
    .filter((item) => !!item)
    .map((item) => item.uid as unknown);
  return [...worn, ...player.inventory.map((item) => item.uid)];
}

describe('restoreRun keeps every relic uid an unambiguous identity', () => {
  it('gives two carried relics that share a uid two distinct uids', () => {
    // Equip, sell and discard all resolve a relic by uid, so a duplicate made
    // an action on the second copy hit the first one.
    const restored = restoreWith((p) => {
      p.inventory = [
        { uid: 4, defId: 'ember_ward' },
        { uid: 4, defId: 'ember_ward' },
      ];
      p.nextEquipmentId = 5;
    });
    expect(allUids(restored.player)).toEqual([4, 5]);
  });

  it('keeps a worn relic and a carried relic from sharing a uid', () => {
    const restored = restoreWith((p) => {
      p.equipment.trinket = { uid: 2, defId: 'ember_ward' };
      p.inventory = [{ uid: 2, defId: 'ember_ward' }];
      p.nextEquipmentId = 3;
    });
    expect(new Set(allUids(restored.player)).size).toBe(2);
    expect(restored.player.equipment.trinket?.uid).toBe(2);
  });

  it('advances nextEquipmentId past every uid already in use', () => {
    // A nextEquipmentId of 1 under a relic with uid 9 gave the next pickup a
    // uid that the bag already held.
    const restored = restoreWith((p) => {
      p.inventory = [{ uid: 9, defId: 'ember_ward' }];
      p.nextEquipmentId = 1;
    });
    expect(restored.player.nextEquipmentId).toBeGreaterThan(9);
  });

  it('replaces a missing, fractional or non-numeric uid before it can travel', () => {
    const restored = restoreWith((p) => {
      p.inventory = [
        { defId: 'ember_ward' },
        { uid: 3.5, defId: 'ember_ward' },
        { uid: 'seven', defId: 'ember_ward' },
      ];
    });
    for (const uid of allUids(restored.player)) {
      expect(typeof uid, `uid ${String(uid)} is not a number`).toBe('number');
      expect(Number.isInteger(uid as number), `uid ${String(uid)} is not whole`).toBe(true);
    }
    expect(new Set(allUids(restored.player)).size).toBe(3);
  });

  it('leaves a healthy load byte-identical', () => {
    const restored = restoreWith((p) => {
      p.equipment.trinket = { uid: 1, defId: 'ember_ward', rank: 2 };
      p.inventory = [
        { uid: 2, defId: 'ember_ward' },
        { uid: 3, defId: 'ember_ward' },
      ];
      p.nextEquipmentId = 4;
    });
    expect(restored.player.nextEquipmentId).toBe(4);
    expect(allUids(restored.player)).toEqual([1, 2, 3]);
  });
});
