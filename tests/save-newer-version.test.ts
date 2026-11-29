import { describe, expect, it } from 'vitest';
import { META_VERSION, SaveStore, defaultMeta, type KeyValueStore } from '../src/save/SaveStore';
import { MEMORY_FRAGMENTS } from '../src/sim/content';

const META_KEY = 'memory-reconstruction.meta.v1'; // aikit:allow-secret -- localStorage key name, not a credential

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

describe('a save from a newer build', () => {
  it('exposes the supported version instead of hiding a magic literal', () => {
    expect(META_VERSION).toBe(1);
  });

  it('does not recover v2 career fields into a v1 meta', () => {
    const storage = new MemoryStore();
    storage.setItem(
      META_KEY,
      JSON.stringify({ version: META_VERSION + 1, echoes: 999, fragments: ['f1'] })
    );
    const meta = new SaveStore(storage).loadMeta();
    expect(meta.echoes).toBe(defaultMeta().echoes);
    expect(meta.fragments).toEqual([]);
  });

  it('refuses to overwrite the newer file with a downgraded save', () => {
    const storage = new MemoryStore();
    const raw = JSON.stringify({ version: META_VERSION + 1, echoes: 999, fragments: ['f1'] });
    storage.setItem(META_KEY, raw);
    const store = new SaveStore(storage);
    store.loadMeta();
    expect(store.saveMeta(defaultMeta())).toBe(false);
    expect(storage.getItem(META_KEY)).toBe(raw);
  });

  it('still recovers a same-version save field by field', () => {
    const storage = new MemoryStore();
    storage.setItem(
      META_KEY,
      JSON.stringify({ version: META_VERSION, echoes: 777, fragments: [MEMORY_FRAGMENTS[1].id] })
    );
    const meta = new SaveStore(storage).loadMeta();
    expect(meta.echoes).toBe(777);
    expect(meta.fragments).toEqual([MEMORY_FRAGMENTS[1].id]);
  });
});
