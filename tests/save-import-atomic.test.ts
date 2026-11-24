import { describe, expect, it } from 'vitest';
import {
  SaveStore,
  defaultMeta,
  type KeyValueStore,
  type Meta,
} from '../src/save/SaveStore';
import { createRun } from '../src/sim/run';

const SLOT_RUN_KEY = 'memory-reconstruction.slot1.run.v1';

/** Accepts small writes (a meta is a few KB) and refuses the large expedition blob. */
class FullForRuns implements KeyValueStore {
  readonly data = new Map<string, string>();
  refuseRunWrites = false;
  refuseRunRemoval = false;
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.refuseRunWrites && key.endsWith('.run.v1')) throw new Error('QuotaExceededError');
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    if (this.refuseRunRemoval && key.endsWith('.run.v1')) throw new Error('QuotaExceededError');
    this.data.delete(key);
  }
}

function withEchoes(echoes: number): Meta {
  return { ...defaultMeta(), echoes };
}

/** A source slot that exports a career plus an expedition. */
function exportedFile(): string {
  const source = new SaveStore(new FullForRuns());
  source.saveMeta(withEchoes(900));
  source.saveRun(createRun(77, []));
  return source.exportSlot(1)!;
}

describe('importing a save never mixes it with the slot it replaces', () => {
  it('refuses and leaves the old career and expedition when the run cannot be stored', () => {
    const storage = new FullForRuns();
    const store = new SaveStore(storage);
    store.saveMeta(withEchoes(12));
    store.saveRun(createRun(5, []));
    storage.refuseRunWrites = true;
    const result = store.importSlot(1, exportedFile());

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('refused to store');
    expect(store.loadMeta().echoes).toBe(12);
    expect(store.loadRun()?.seed).toBe(5);
  });

  it('refuses and leaves the old expedition when the file has none and the old one cannot be removed', () => {
    const storage = new FullForRuns();
    const store = new SaveStore(storage);
    store.saveMeta(withEchoes(12));
    store.saveRun(createRun(5, []));
    const source = new SaveStore(new FullForRuns());
    source.saveMeta(withEchoes(900));
    const fileWithoutRun = source.exportSlot(1)!;

    storage.refuseRunRemoval = true;
    const result = store.importSlot(1, fileWithoutRun);

    expect(result.ok).toBe(false);
    expect(store.loadMeta().echoes).toBe(12);
    expect(store.loadRun()?.seed).toBe(5);
    expect(storage.getItem(SLOT_RUN_KEY)).not.toBeNull();
  });

  it('still replaces both halves when every write succeeds', () => {
    const storage = new FullForRuns();
    const store = new SaveStore(storage);
    store.saveMeta(withEchoes(12));
    store.saveRun(createRun(5, []));
    expect(store.importSlot(1, exportedFile())).toEqual({ ok: true });
    expect(store.loadMeta().echoes).toBe(900);
    expect(store.loadRun()?.seed).toBe(77);
  });
});
