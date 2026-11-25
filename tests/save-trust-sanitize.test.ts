import { describe, expect, it } from 'vitest';
import { NPCS, MAX_TRUST, questSnapshot, trustHearts } from '../src/sim/quests';
import { SaveStore, defaultMeta, type KeyValueStore, type Meta } from '../src/save/SaveStore';

const META_KEY = 'memory-reconstruction.slot1.meta.v1';
const INDEX_KEY = 'memory-reconstruction.slots.v1';
const [FIRST_NPC, SECOND_NPC] = Object.keys(NPCS);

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

function storeWithTrust(trust: Record<string, unknown>): SaveStore {
  const storage = new MemoryStore();
  storage.setItem(INDEX_KEY, JSON.stringify({ version: 1, active: 1, savedAt: { '1': '' } }));
  const meta = { ...defaultMeta(), trust } as unknown as Meta;
  storage.setItem(META_KEY, JSON.stringify(meta));
  return new SaveStore(storage);
}

describe('one bad trust entry never costs the other residents their hearts', () => {
  it('keeps the good residents when another heart is out of range', () => {
    // The meta schema is strict on the whole record, so a single 9 reset every
    // resident to zero hearts on the next load; the NPC page then read
    // "Trust ..." empty for someone the save said was a friend.
    const loaded = storeWithTrust({ [FIRST_NPC]: 2, [SECOND_NPC]: 9 }).loadMeta();
    expect(loaded.trust[FIRST_NPC]).toBe(2);
    expect(loaded.trust[SECOND_NPC]).toBe(MAX_TRUST);
  });

  it('makes a fractional or negative heart a legal one', () => {
    const loaded = storeWithTrust({ [FIRST_NPC]: 2.7, [SECOND_NPC]: -1 }).loadMeta();
    expect(loaded.trust[FIRST_NPC]).toBe(2);
    expect(loaded.trust[SECOND_NPC]).toBe(0);
  });

  it('drops a phantom resident so it cannot count toward the trust quest', () => {
    const loaded = storeWithTrust({ [FIRST_NPC]: 1, ghost_npc: 3 }).loadMeta();
    expect(loaded.trust).toEqual({ [FIRST_NPC]: 1 });
  });

  it('leaves a healthy trust record alone', () => {
    const trust = { [FIRST_NPC]: 3, [SECOND_NPC]: 1 };
    expect(storeWithTrust(trust).loadMeta().trust).toEqual(trust);
  });
});

describe('the trust metric counts only residents the game has', () => {
  it('ignores a phantom npc id', () => {
    // questSnapshot and the hub both sum every key, so an invented resident
    // with 3 hearts pushed a trust quest toward completion it never earned.
    expect(trustHearts({ [FIRST_NPC]: 3, ghost_npc: 3 })).toBe(3);
  });

  it('clamps and floors each heart', () => {
    expect(trustHearts({ [FIRST_NPC]: 99, [SECOND_NPC]: -4 })).toBe(MAX_TRUST);
    expect(trustHearts({ [FIRST_NPC]: 2.9 })).toBe(2);
    expect(trustHearts({ [FIRST_NPC]: Number.NaN })).toBe(0);
  });

  it('cannot exceed the hearts every resident could earn', () => {
    const maxed = Object.fromEntries(Object.keys(NPCS).map((id) => [id, MAX_TRUST]));
    expect(trustHearts(maxed)).toBe(Object.keys(NPCS).length * MAX_TRUST);
    expect(trustHearts({ ...maxed, ghost_npc: MAX_TRUST })).toBe(
      Object.keys(NPCS).length * MAX_TRUST
    );
  });

  it('reports the same total through questSnapshot as through trustHearts', () => {
    const trust = { [FIRST_NPC]: 2, [SECOND_NPC]: 1, ghost_npc: 3 };
    const snapshot = questSnapshot([], 0, {
      trust,
      vault: [],
      restorations: {},
      echoes: 0,
      checkpoint: 0,
    });
    expect(snapshot.trust).toBe(trustHearts(trust));
  });
});
