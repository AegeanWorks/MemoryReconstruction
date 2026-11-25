import { describe, expect, it } from 'vitest';
import { sellRelic } from '../src/sim/hub';
import { SaveStore, defaultMeta, type KeyValueStore, type Meta } from '../src/save/SaveStore';

const META_KEY = 'memory-reconstruction.slot1.meta.v1';
const INDEX_KEY = 'memory-reconstruction.slots.v1';
const RELIC = 'ember_ward';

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

function storeWithVault(vault: string[]): SaveStore {
  const storage = new MemoryStore();
  storage.setItem(INDEX_KEY, JSON.stringify({ version: 1, active: 1, savedAt: { '1': '' } }));
  const meta: Meta = { ...defaultMeta(), vault };
  storage.setItem(META_KEY, JSON.stringify(meta));
  return new SaveStore(storage);
}

const progress = (vault: string[], echoes = 0) => ({
  echoes,
  restorations: {},
  checkpoint: 0,
  vault,
});

describe('a duplicated vault relic is one relic, not a money press', () => {
  it('de-duplicates the vault when a slot is loaded', () => {
    // The Reliquary lists the vault, the Set Out screen sells from it and
    // feats count its length, so a repeated id read as two owned relics.
    const meta = storeWithVault([RELIC, RELIC, 'sun_core']).loadMeta();
    expect(meta.vault).toEqual([RELIC, 'sun_core']);
  });

  it('still refuses phantom ids while de-duplicating', () => {
    const meta = storeWithVault([RELIC, 'not_a_relic', RELIC]).loadMeta();
    expect(meta.vault).toEqual([RELIC]);
  });

  it('refuses a second sale of a relic that is already gone', () => {
    // sellRelic removed only the first copy, so a save holding the id twice
    // could be sold twice: full price each time for one relic.
    const first = sellRelic(progress([RELIC, RELIC]), RELIC)!;
    expect(first.vault).toEqual([]);
    expect(first.echoes).toBeGreaterThan(0);
    expect(sellRelic(first, RELIC)).toBeUndefined();
  });

  it('pays for the relic exactly once even if a duplicate is present', () => {
    const single = sellRelic(progress([RELIC]), RELIC)!;
    const doubled = sellRelic(progress([RELIC, RELIC]), RELIC)!;
    expect(doubled.echoes).toBe(single.echoes);
    expect(doubled.vault).toEqual([]);
  });

  it('leaves a healthy vault in order', () => {
    const meta = storeWithVault(['sun_core', RELIC]).loadMeta();
    expect(meta.vault).toEqual(['sun_core', RELIC]);
  });
});
