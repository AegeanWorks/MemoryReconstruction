import { describe, expect, it } from 'vitest';
import { SaveStore, type KeyValueStore } from '../src/save/SaveStore';
import { deleteSlotEnabled } from '../src/ui/SavesScreen';
import { createRun } from '../src/sim/run';

const META_KEY = 'memory-reconstruction.slot1.meta.v1';
const RUN_KEY = 'memory-reconstruction.slot1.run.v1';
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

/** A slot whose career vanished but whose expedition blob survived. */
function storeWithOrphanRun(): { store: SaveStore; storage: MemoryStore } {
  const storage = new MemoryStore();
  storage.setItem(INDEX_KEY, JSON.stringify({ version: 1, active: 1, savedAt: { '1': 'x' } }));
  storage.setItem(RUN_KEY, JSON.stringify(createRun(9, [])));
  return { store: new SaveStore(storage), storage };
}

describe('a slot that still holds an expedition is not an empty slot', () => {
  it('reports the orphaned run rather than claiming the slot is empty', () => {
    // loadRun() reads the run key whatever the career says, so the title's
    // Continue can offer this expedition. Reporting hasRun:false made the
    // Saves screen contradict that and hid the blob from the player.
    const { store } = storeWithOrphanRun();
    const slot = store.listSlots().find((entry) => entry.slot === 1)!;
    expect(slot.empty).toBe(true);
    expect(slot.hasRun).toBe(true);
  });

  it('exports the orphaned expedition so it can be backed up', () => {
    const { store } = storeWithOrphanRun();
    const file = store.exportSlot(1);
    expect(file, 'orphan slot could not be exported').toBeDefined();
    expect(JSON.parse(file!).run).toBeDefined();
  });

  it('restores the expedition when its export is imported into another slot', () => {
    const { store } = storeWithOrphanRun();
    const file = store.exportSlot(1)!;
    const target = new SaveStore(new MemoryStore());
    expect(target.importSlot(2, file).ok).toBe(true);
    expect(target.listSlots().find((entry) => entry.slot === 2)!.hasRun).toBe(true);
  });

  it('keeps its Delete action available so the blob can be cleared', () => {
    // Deleting was disabled whenever the career was missing, so this blob
    // could never be freed from the UI.
    const { store } = storeWithOrphanRun();
    const slot = store.listSlots().find((entry) => entry.slot === 1)!;
    expect(deleteSlotEnabled(slot)).toBe(true);
    store.deleteSlot(1);
    expect(store.listSlots().find((entry) => entry.slot === 1)!.hasRun).toBe(false);
  });

  it('still greys Delete out for a slot holding nothing at all', () => {
    const store = new SaveStore(new MemoryStore());
    const slot = store.listSlots().find((entry) => entry.slot === 1)!;
    expect(slot.empty).toBe(true);
    expect(slot.hasRun).toBe(false);
    expect(deleteSlotEnabled(slot)).toBe(false);
  });

  it('offers Delete for a normal career', () => {
    const store = new SaveStore(new MemoryStore());
    store.saveMeta({ ...store.loadMeta(), echoes: 40 });
    const slot = store.listSlots().find((entry) => entry.slot === 1)!;
    expect(slot.empty).toBe(false);
    expect(deleteSlotEnabled(slot)).toBe(true);
  });
});
