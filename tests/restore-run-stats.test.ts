import { describe, expect, it } from 'vitest';
import { createRun, restoreRun } from '../src/sim/run';
import { SaveStore, defaultMeta, recordRun, type KeyValueStore, type Meta } from '../src/save/SaveStore';

class MemoryStore implements KeyValueStore {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

const INDEX_KEY = 'memory-reconstruction.slots.v1';

function storeHolding(meta: Meta): SaveStore {
  const storage = new MemoryStore();
  storage.setItem(INDEX_KEY, JSON.stringify({ version: 1, active: 1, savedAt: { '1': '' } }));
  const store = new SaveStore(storage);
  store.saveMeta(meta);
  return store;
}

/** A run as a crafted or imported save would carry it: counters JSON cannot keep legal. */
function runWith(stats: Record<string, unknown>) {
  const run = createRun(1, []) as unknown as Record<string, any>;
  Object.assign(run.stats, stats);
  return restoreRun(JSON.parse(JSON.stringify(run)))!;
}

describe('a saved run cannot corrupt the career counters it settles into', () => {
  it('loads every stat as a whole, non-negative count', () => {
    const restored = runWith({
      kills: -5,
      bossKills: -1,
      eliteKills: 2.5,
      grazes: null,
      surges: 'many',
      floorsRestored: -3,
      bestResonance: -9,
      elapsed: -1,
      damageDealt: -40,
      roomsCleared: -2,
      colosseumsWon: -1,
      clutchKills: -1,
      onboarding: -7,
    });
    for (const [key, value] of Object.entries(restored.stats)) {
      expect(typeof value, `${key} is not a number`).toBe('number');
      expect(Number.isInteger(value), `${key} is not whole`).toBe(true);
      expect(value, `${key} is negative`).toBeGreaterThanOrEqual(0);
    }
  });

  it('settles a poisoned run into a career that still loads intact', () => {
    // recordRun adds the run's counters into meta, and meta is strict on load:
    // a negative or fractional sum made that counter reset to 0 next time the
    // slot was read, silently erasing a career total. Corruption may credit
    // the legal whole part, but it may never subtract from or reset a total.
    const before: Meta = { ...defaultMeta(), kills: 3000, bossKills: 40, eliteKills: 12, echoes: 500 };
    const store = storeHolding(before);
    const run = runWith({ kills: -5, bossKills: -1, eliteKills: 2.5, grazes: null });
    store.saveMeta(recordRun(store.loadMeta(), run, false));

    const after = store.loadMeta();
    expect(after.kills).toBeGreaterThanOrEqual(3000);
    expect(after.bossKills).toBeGreaterThanOrEqual(40);
    expect(after.eliteKills).toBeGreaterThanOrEqual(12);
    expect(after.eliteKills).toBe(14);
    expect(after.echoes).toBeGreaterThanOrEqual(500);
  });

  it('never lets a corrupt run subtract banked echoes', () => {
    // echoesEarned reads the graze and restore counters, so a negative one
    // could take echoes away; a non-numeric one produced NaN and the whole
    // echoes field reset to 0 on the next load.
    const store = storeHolding({ ...defaultMeta(), echoes: 800 });
    const run = runWith({ grazes: -5000, floorsRestored: -50, surges: null });
    store.saveMeta(recordRun(store.loadMeta(), run, false));
    expect(store.loadMeta().echoes).toBeGreaterThanOrEqual(800);
  });

  it('leaves a healthy run stats untouched', () => {
    // elapsed and damageDealt are genuine measurements, not counters: the
    // death recap prints them and they legitimately hold fractions. A future
    // "simplification" that routed them through count() would truncate them,
    // so this test fails if that happens.
    const restored = runWith({
      kills: 17,
      grazes: 9,
      bestResonance: 4,
      elapsed: 123.5,
      damageDealt: 900.75,
    });
    expect(restored.stats.kills).toBe(17);
    expect(restored.stats.grazes).toBe(9);
    expect(restored.stats.bestResonance).toBe(4);
    expect(restored.stats.elapsed).toBe(123.5);
    expect(restored.stats.damageDealt).toBe(900.75);
  });
});
