import { describe, expect, it } from 'vitest';
import { RESTORATIONS } from '../src/sim/hub';
import { SaveStore, defaultMeta, type KeyValueStore, type Meta } from '../src/save/SaveStore';
import { QUESTS } from '../src/sim/quests';

const META_KEY = 'memory-reconstruction.slot1.meta.v1';
const INDEX_KEY = 'memory-reconstruction.slots.v1';
const HEARTH = RESTORATIONS[0];
const ARMORY = RESTORATIONS[1];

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

/** A slot written directly, as a hand-edited or partly corrupted save would be. */
function loaded(mutate: (meta: Record<string, any>) => void): Meta {
  const storage = new MemoryStore();
  storage.setItem(INDEX_KEY, JSON.stringify({ version: 1, active: 1, savedAt: { '1': '' } }));
  const meta = defaultMeta() as unknown as Record<string, any>;
  mutate(meta);
  storage.setItem(META_KEY, JSON.stringify(meta));
  return new SaveStore(storage).loadMeta();
}

describe('one bad entry in a progress record never costs the rest of it', () => {
  it('keeps a paid-for restoration when a neighbouring level is fractional', () => {
    // The schema validates restorations whole, so one 1.5 reset the record to
    // {}: every structure the player had bought with echoes fell back to 0/12.
    const meta = loaded((m) => {
      m.restorations = { [HEARTH.id]: 2, [ARMORY.id]: 1.5 };
    });
    expect(meta.restorations[HEARTH.id]).toBe(2);
    expect(meta.restorations[ARMORY.id]).toBe(1);
  });

  it('normalises an absurd stored restoration level to its max', () => {
    const meta = loaded((m) => {
      m.restorations = { [HEARTH.id]: 2, [ARMORY.id]: 99 };
    });
    expect(meta.restorations[HEARTH.id]).toBe(2);
    expect(meta.restorations[ARMORY.id]).toBe(ARMORY.maxLevel);
  });

  it('keeps lifetime bestiary defeats when another species count is fractional', () => {
    const meta = loaded((m) => {
      m.bestiary = ['scavenger', 'guardian'];
      m.bestiaryKills = { scavenger: 30, guardian: 2.7 };
    });
    expect(meta.bestiaryKills.scavenger).toBe(30);
    expect(meta.bestiaryKills.guardian).toBe(2);
  });

  it('keeps a forged relic rank when another rank is out of range', () => {
    // Reforge ranks are bought with echoes, so a reset loses real spending.
    const meta = loaded((m) => {
      m.vault = ['ember_ward', 'sun_core'];
      m.relicRanks = { ember_ward: 2, sun_core: 99 };
    });
    expect(meta.relicRanks.ember_ward).toBe(2);
    expect(meta.relicRanks.sun_core).toBe(3);
  });

  it('keeps daily best scores when one day is damaged', () => {
    const meta = loaded((m) => {
      m.daily = { best: { '2026-11-20': 900, '2026-11-21': -5 }, streak: 3, bestStreak: 4, lastKey: '2026-11-21' };
    });
    expect(meta.daily.best['2026-11-20']).toBe(900);
    expect(meta.daily.best['2026-11-21']).toBe(0);
    expect(meta.daily.streak).toBe(3);
  });

  it('keeps quest accept times when one is fractional', () => {
    const id = QUESTS[0].id;
    const meta = loaded((m) => {
      m.quests = { accepted: [id], claimed: [], acceptedAt: { [id]: 1700000000000, ghost: 2.5 } };
    });
    expect(meta.quests.acceptedAt[id]).toBe(1700000000000);
  });

  it('drops a key the game does not define from every record', () => {
    const meta = loaded((m) => {
      m.restorations = { [HEARTH.id]: 1, ghost_structure: 2 };
      m.bestiaryKills = { ghost_species: 5 };
      m.relicRanks = { ghost_relic: 1 };
    });
    expect(Object.keys(meta.restorations)).toEqual([HEARTH.id]);
    expect(meta.bestiaryKills).toEqual({});
    expect(meta.relicRanks).toEqual({});
  });

  it('leaves healthy records exactly as they were', () => {
    const meta = loaded((m) => {
      m.restorations = { [HEARTH.id]: 1 };
      m.bestiaryKills = { scavenger: 4 };
      m.relicRanks = { ember_ward: 1 };
      m.vault = ['ember_ward'];
    });
    expect(meta.restorations).toEqual({ [HEARTH.id]: 1 });
    expect(meta.bestiaryKills).toEqual({ scavenger: 4 });
    expect(meta.relicRanks).toEqual({ ember_ward: 1 });
  });
});
