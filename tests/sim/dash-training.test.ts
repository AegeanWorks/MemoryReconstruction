import { describe, expect, it } from 'vitest';
import { BASE_STATS } from '../../src/sim/upgrades';
import {
  DASH_TRAINING_COSTS,
  buyDashTraining,
  createExpedition,
  dashTrainingCost,
  dashTrainingTier,
} from '../../src/sim/hub';
import { SaveStore, defaultMeta } from '../../src/save/SaveStore';
import { World } from '../../src/sim/world';

function banked(echoes: number, tier = 0) {
  const meta = defaultMeta();
  meta.echoes = echoes;
  meta.dashReach = tier;
  return meta;
}

describe('permanent dash training', () => {
  it('starts untrained and prices the two tiers in order', () => {
    const fresh = banked(0);
    expect(dashTrainingTier(fresh)).toBe(0);
    expect(dashTrainingCost(fresh)).toBe(DASH_TRAINING_COSTS[0]);
    const tier1 = banked(0, 1);
    expect(dashTrainingCost(tier1)).toBe(DASH_TRAINING_COSTS[1]);
    expect(dashTrainingCost(banked(0, 2))).toBeUndefined();
  });

  it('charges the listed price and raises the tier by one', () => {
    const meta = banked(500);
    const first = buyDashTraining(meta)!;
    expect(first.echoes).toBe(500 - DASH_TRAINING_COSTS[0]);
    expect(dashTrainingTier(first)).toBe(1);
    const second = buyDashTraining(first)!;
    expect(second.echoes).toBe(500 - DASH_TRAINING_COSTS[0] - DASH_TRAINING_COSTS[1]);
    expect(dashTrainingTier(second)).toBe(2);
  });

  it('refuses when the purse is short and leaves it untouched', () => {
    const meta = banked(DASH_TRAINING_COSTS[0] - 1);
    expect(buyDashTraining(meta)).toBeUndefined();
    expect(meta.echoes).toBe(DASH_TRAINING_COSTS[0] - 1);
    expect(dashTrainingTier(meta)).toBe(0);
  });

  it('refuses once both tiers are trained', () => {
    const meta = banked(9999, 2);
    expect(buyDashTraining(meta)).toBeUndefined();
    expect(meta.echoes).toBe(9999);
  });

  it('clamps a hand-edited tier so the dash cannot pass three times base', () => {
    expect(dashTrainingTier(banked(0, 9))).toBe(2);
  });

  it('no longer applies stored legacy tiers: dash reach is a Long Stride card', () => {
    // Wave 36 moved dash reach off the Training Yard and into the in-run
    // skill cards (the dash_reach upgrade). An old save's stored tiers still
    // parse (see the round-trip test below) but grant nothing at the gate.
    const trained = banked(0, 2);
    const run = createExpedition(5, [], 0, trained);
    expect(run.player.stats.dashDistance).toBe(BASE_STATS.dashDistance);
    expect(run.player.upgrades.dash_reach ?? 0).toBe(0);
    const room = new World(createExpedition(5, [], 0, trained), {
      sanctuary: true,
      building: 'archivist',
    });
    expect(room.player.stats.dashDistance).toBe(BASE_STATS.dashDistance);
    expect(room.mode).toBe('sanctuary');
  });

  it('leaves an untrained expedition at the base reach', () => {
    const run = createExpedition(5, [], 0, banked(0));
    expect(run.player.stats.dashDistance).toBe(BASE_STATS.dashDistance);
  });

  it('survives a save round-trip and defaults for older saves', () => {
    const make = () => {
      const data = new Map<string, string>();
      return {
        data,
        storage: {
          getItem: (k: string) => data.get(k) ?? null,
          setItem: (k: string, v: string) => void data.set(k, v),
          removeItem: (k: string) => void data.delete(k),
        },
      };
    };
    const fresh = defaultMeta();
    expect(fresh.dashReach).toBe(0);
    const saved = make();
    const store = new SaveStore(saved.storage);
    store.saveMeta({ ...fresh, dashReach: 2 });
    // Wave 40 F10a: stored legacy tiers refund on load and zero out.
    expect(store.loadMeta().dashReach).toBe(0);
    expect(store.loadMeta().echoes).toBe(150 + 300);
    // An older save has no dashReach field at all; the schema supplies the default.
    const legacy = { ...defaultMeta() } as Record<string, unknown>;
    delete legacy.dashReach;
    const old = make();
    old.data.set('memory-reconstruction.meta.v1', JSON.stringify(legacy));
    expect(new SaveStore(old.storage).loadMeta().dashReach).toBe(0);
  });
});
