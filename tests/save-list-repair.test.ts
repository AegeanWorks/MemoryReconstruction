import { describe, expect, it } from 'vitest';
import { MEMORY_FRAGMENTS } from '../src/sim/content';
import { FEATS } from '../src/sim/feats';
import { NPCS } from '../src/sim/quests';
import { SaveStore, defaultMeta, type KeyValueStore, type Meta } from '../src/save/SaveStore';
import { createRun } from '../src/sim/run';

const META_KEY = 'memory-reconstruction.slot1.meta.v1';
const RUN_KEY = 'memory-reconstruction.slot1.run.v1';
const INDEX_KEY = 'memory-reconstruction.slots.v1';
const FRAGMENT = MEMORY_FRAGMENTS[0].id;
const NPC = Object.keys(NPCS)[0];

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

function loaded(mutate: (meta: Record<string, any>) => void): Meta {
  const storage = new MemoryStore();
  storage.setItem(INDEX_KEY, JSON.stringify({ version: 1, active: 1, savedAt: { '1': '' } }));
  const meta = defaultMeta() as unknown as Record<string, any>;
  mutate(meta);
  storage.setItem(META_KEY, JSON.stringify(meta));
  return new SaveStore(storage).loadMeta();
}

describe('one non-string entry never wipes a whole list', () => {
  it('keeps the recovered memories when another entry is not a string', () => {
    // z.array(z.string()) fails as a unit, so a single stray null reset the
    // list to [] and the title read "Memories 0/40".
    const meta = loaded((m) => {
      m.fragments = [FRAGMENT, 5, null];
    });
    expect(meta.fragments).toEqual([FRAGMENT]);
  });

  it('keeps the bestiary record when another entry is not a string', () => {
    const meta = loaded((m) => {
      m.bestiary = ['scavenger', { id: 'guardian' }];
    });
    expect(meta.bestiary).toEqual(['scavenger']);
  });

  it('keeps earned feats when another entry is not a string', () => {
    const meta = loaded((m) => {
      m.feats = [FEATS[0].id, 7];
    });
    expect(meta.feats).toEqual([FEATS[0].id]);
  });

  it('keeps the trust gift and relic-request tallies', () => {
    const meta = loaded((m) => {
      m.trustGifted = [NPC, false];
      m.relicRequests = [NPC, 3];
    });
    expect(meta.trustGifted).toEqual([NPC]);
    expect(meta.relicRequests).toEqual([NPC]);
  });

  it('preserves order and repeats in a clean list', () => {
    // Cycle 260 established that the stored memory list is kept verbatim; only
    // entries that are not ids at all are dropped.
    const meta = loaded((m) => {
      m.fragments = [FRAGMENT, FRAGMENT];
    });
    expect(meta.fragments).toEqual([FRAGMENT, FRAGMENT]);
  });

  it('keeps a saved run usable when its fragment lists hold junk', () => {
    // The run's own lists are repaired by restoreRun; this proves the pair of
    // rules agree, so a resumed expedition still counts only real memories.
    const storage = new MemoryStore();
    storage.setItem(INDEX_KEY, JSON.stringify({ version: 1, active: 1, savedAt: { '1': '' } }));
    const store = new SaveStore(storage);
    const base = createRun(3, []) as unknown as Record<string, unknown>;
    base.fragmentsFound = [FRAGMENT, 5];
    base.knownFragments = [FRAGMENT, null];
    storage.setItem(RUN_KEY, JSON.stringify(base));
    expect(store.loadRun()?.fragmentsFound).toEqual([FRAGMENT]);
    expect(store.loadRun()?.knownFragments).toEqual([FRAGMENT]);
  });
});
