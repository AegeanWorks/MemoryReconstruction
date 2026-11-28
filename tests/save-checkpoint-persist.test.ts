import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { META_VERSION, SAVE_FORMAT, SaveStore, defaultMeta, type KeyValueStore } from '../src/save/SaveStore';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const app = read('../src/app/App.ts');
const enterFloor = app.slice(
  app.indexOf('private enterFloor()'),
  app.indexOf('private nextFloor()', app.indexOf('private enterFloor()'))
);

class MemoryStore implements KeyValueStore {
  readonly data = new Map<string, string>();
  constructor(readonly failOn?: (key: string) => boolean) {}
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.failOn?.(key)) throw new Error('quota');
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

const file = JSON.stringify({ format: SAVE_FORMAT, version: 1, meta: defaultMeta(), run: null });

describe('checkpoint persistence', () => {
  it('banks relics before writing the entrance snapshot', () => {
    expect(enterFloor.indexOf('bankCarriedRelics(run)')).toBeLessThan(
      enterFloor.indexOf('this.store.saveRun(run)')
    );
  });

  it('does not charge for a rest whose heal could not be saved', () => {
    const rest = app.slice(app.indexOf('private restSavedRun('), app.indexOf('/** Marks the prologue'));
    expect(rest).toContain('if (!this.store.saveRun(run)) return undefined;');
    expect(rest.indexOf('saveRun(original)')).toBeGreaterThan(-1);
  });

  it('reports a failed write when there is no storage at all', () => {
    const store = new SaveStore(undefined);
    const seen: boolean[] = [];
    store.onWrite = (ok) => seen.push(ok);
    expect(store.saveMeta(defaultMeta())).toBe(false);
    expect(seen).toEqual([false]);
  });

  it('counts a failed shared-settings write as a failed save', () => {
    const storage = new MemoryStore((key) => key === 'memory-reconstruction.settings.v1');
    expect(new SaveStore(storage).saveMeta(defaultMeta())).toBe(false);
  });

  it('refuses to import into a slot written by a newer build', () => {
    const storage = new MemoryStore();
    const raw = JSON.stringify({ version: META_VERSION + 1, echoes: 999 });
    storage.setItem('memory-reconstruction.slot1.meta.v1', raw);
    const store = new SaveStore(storage);
    store.loadMeta(1);
    expect(store.importSlot(1, file).ok).toBe(false);
    expect(storage.getItem('memory-reconstruction.slot1.meta.v1')).toBe(raw);
  });
});
