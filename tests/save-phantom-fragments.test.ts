import { describe, expect, it } from 'vitest';
import { MEMORY_FRAGMENTS } from '../src/sim/content';
import { SaveStore, defaultMeta, type KeyValueStore, type Meta } from '../src/save/SaveStore';

const META_KEY = 'memory-reconstruction.slot1.meta.v1';
const INDEX_KEY = 'memory-reconstruction.slots.v1';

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

const REAL = MEMORY_FRAGMENTS[0].id;
const ALSO_REAL = MEMORY_FRAGMENTS[1].id;
const INVENTED = Array.from({ length: 44 }, (_, i) => `invented_fragment_${i + 1}`);

/** A slot written directly, as a hand-edited or corrupted save would be. */
function storeWith(fragments: string[]): SaveStore {
  const storage = new MemoryStore();
  storage.setItem(INDEX_KEY, JSON.stringify({ version: 1, active: 1, savedAt: { '1': '' } }));
  const meta: Meta = { ...defaultMeta(), fragments };
  storage.setItem(META_KEY, JSON.stringify(meta));
  return new SaveStore(storage);
}

describe('a save cannot report more memories than the game has', () => {
  it('summarises a slot by the memories that actually exist', () => {
    // The title, Sanctuary ledger, Set Out, Saves list and quest snapshot all
    // print this count, so a duplicated or invented fragment id read as
    // progress past the real total ("Memories 47/40").
    const store = storeWith([REAL, REAL, ALSO_REAL, ...INVENTED]);
    const summary = store.listSlots().find((slot) => slot.slot === 1);
    expect(summary?.fragments).toBe(2);
  });

  it('keeps the recovered list itself exactly as saved', () => {
    // Crash recovery preserves a same-version save field by field, so the
    // display filter must not silently delete a player's fragment list.
    const store = storeWith([REAL, REAL, ALSO_REAL, ...INVENTED]);
    expect(store.loadMeta().fragments).toEqual([REAL, REAL, ALSO_REAL, ...INVENTED]);
  });

  it('agrees with the Memories panel count on a healthy save', () => {
    const store = storeWith([ALSO_REAL, REAL]);
    const summary = store.listSlots().find((slot) => slot.slot === 1);
    expect(summary?.fragments).toBe(2);
  });

  it('reports no memories for an empty slot', () => {
    const store = new SaveStore(new MemoryStore());
    const summary = store.listSlots().find((slot) => slot.slot === 1);
    expect(summary?.fragments).toBe(0);
  });
});
