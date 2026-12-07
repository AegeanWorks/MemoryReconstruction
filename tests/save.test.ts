import { describe, expect, it } from 'vitest';
import { SaveStore, defaultMeta, recordRun, type KeyValueStore } from '../src/save/SaveStore';
import { relicRank } from '../src/sim/hub';
import { createRun, restoreRun } from '../src/sim/run';

function memoryStorage(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe('SaveStore', () => {
  it('returns defaults when nothing is saved', () => {
    const store = new SaveStore(memoryStorage());
    expect(store.loadMeta()).toEqual(defaultMeta());
    expect(store.hasRun()).toBe(false);
  });

  it('round-trips meta and runs', () => {
    const store = new SaveStore(memoryStorage());
    const meta = { ...defaultMeta(), fragments: ['fragment_001'], runs: 2 };
    store.saveMeta(meta);
    expect(store.loadMeta()).toEqual(meta);
    const run = createRun(42, []);
    run.depth = 3;
    store.saveRun(run);
    expect(store.loadRun()?.depth).toBe(3);
    store.clearRun();
    expect(store.hasRun()).toBe(false);
  });

  it('falls back to defaults on corrupt or old-format data', () => {
    const storage = memoryStorage();
    const store = new SaveStore(storage);
    storage.data.set('memory-reconstruction.meta.v1', '{not json');
    expect(store.loadMeta()).toEqual(defaultMeta());
    storage.data.set(
      'memory-reconstruction.meta.v1',
      JSON.stringify({ version: 1, fragments: 'x' })
    );
    expect(store.loadMeta()).toEqual(defaultMeta());
    storage.data.set('memory-reconstruction.run.v1', JSON.stringify({ version: 0 }));
    expect(store.loadRun()).toBeUndefined();
  });

  it('keeps working when storage throws (private mode, quota)', () => {
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    const store = new SaveStore(broken);
    expect(store.loadMeta()).toEqual(defaultMeta());
    expect(store.saveMeta(defaultMeta())).toBe(false);
    expect(() => store.clearRun()).not.toThrow();
  });

  it('defaults engagement fields on snapshots saved before they existed', () => {
    const raw = JSON.parse(JSON.stringify(createRun(7, []))) as Record<string, unknown>;
    const player = raw.player as Record<string, unknown>;
    const stats = raw.stats as Record<string, unknown>;
    delete player.resonance;
    delete player.resonanceTime;
    delete player.dashGrazes;
    delete player.weapon;
    delete player.bombs;
    delete player.traps;
    delete stats.grazes;
    delete stats.bestResonance;
    delete stats.surges;
    delete stats.floorsRestored;
    const restored = restoreRun(raw);
    expect(restored?.player.resonance).toBe(0);
    expect(restored?.player.dashGrazes).toEqual([]);
    expect(restored?.stats.bestResonance).toBe(0);
    expect(restored?.stats.floorsRestored).toBe(0);
    expect(restored?.player.weapon).toBe('sword');
    expect(restored?.player.bombs).toBe(0);
    expect(restored?.player.traps).toBe(0);
  });

  it('coerces junk counters instead of leaving them to poison the run', () => {
    // A truncated or hand-edited save can carry an array or object where a
    // counter belongs. ??= let those through, and elapsed then concatenated a
    // string every frame, so the recap showed a wall of digits instead of a time.
    const raw = JSON.parse(JSON.stringify(createRun(1, [], 'normal')));
    raw.stats.elapsed = [];
    raw.stats.kills = {};
    raw.stats.bossKills = Number.NaN;
    raw.stats.grazes = -5;
    const restored = restoreRun(raw);
    expect(restored).toBeDefined();
    expect(restored?.stats.elapsed).toBe(0);
    expect(restored?.stats.kills).toBe(0);
    expect(restored?.stats.bossKills).toBe(0);
    expect(restored?.stats.grazes).toBe(0);
    expect(Number.isFinite(restored?.stats.elapsed)).toBe(true);
  });

  it('defaults sanctuary fields on meta saved before the hub existed', () => {    const storage = memoryStorage();
    const store = new SaveStore(storage);
    storage.data.set(
      'memory-reconstruction.meta.v1',
      JSON.stringify({
        version: 1,
        fragments: ['fragment_001'],
        runs: 3,
        victories: 1,
        bestDepth: 2,
        settings: { masterVolume: 0.8, musicVolume: 0.5, sfxVolume: 0.8, screenShake: true },
      })
    );
    const meta = store.loadMeta();
    expect(meta.fragments).toEqual(['fragment_001']);
    expect(meta.runs).toBe(3);
    expect(meta.echoes).toBe(0);
    expect(meta.restorations).toEqual({});
    expect(meta.checkpoint).toBe(0);
    expect(meta.kills).toBe(0);
    expect(meta.bossKills).toBe(0);
    expect(meta.startingWeapon).toBe('sword');
    expect(meta.boon).toBeNull();
    expect(meta.vault).toEqual([]);
    expect(meta.quests).toEqual({ accepted: [], claimed: [], acceptedAt: {} });
  });

  it('keeps progress when settings are partial (pre-volume saves)', () => {
    const storage = memoryStorage();
    const store = new SaveStore(storage);
    storage.data.set(
      'memory-reconstruction.meta.v1',
      JSON.stringify({
        version: 1,
        fragments: ['fragment_001'],
        runs: 3,
        victories: 1,
        bestDepth: 2,
        settings: { masterVolume: 0.8, musicVolume: 0.5 },
      })
    );
    const meta = store.loadMeta();
    expect(meta.fragments).toEqual(['fragment_001']);
    expect(meta.runs).toBe(3);
    expect(meta.settings.masterVolume).toBe(0.8);
    expect(meta.settings.musicVolume).toBe(0.5);
    expect(meta.settings.sfxVolume).toBe(0.8);
    expect(meta.settings.screenShake).toBe(true);
  });

  it('drops an attuned relic that is not in the vault', () => {
    const storage = memoryStorage();
    const store = new SaveStore(storage);
    storage.data.set(
      'memory-reconstruction.meta.v1',
      JSON.stringify({
        ...defaultMeta(),
        vault: ['rusted_edge'],
        attunedRelic: 'echo_dagger',
      })
    );
    const meta = store.loadMeta();
    expect(meta.vault).toEqual(['rusted_edge']);
    expect(meta.attunedRelic).toBeNull();
  });

  it('drops phantom relic ids from the vault instead of loading a crashing kit', () => {
    const storage = memoryStorage();
    const store = new SaveStore(storage);
    storage.data.set(
      'memory-reconstruction.meta.v1',
      JSON.stringify({
        version: 1,
        fragments: [],
        runs: 0,
        victories: 0,
        bestDepth: 0,
        settings: { masterVolume: 0.8, musicVolume: 0.5, sfxVolume: 0.8, screenShake: true },
        vault: ['rusted_edge', 'not_a_relic'],
        attunedRelic: 'ghost_charm',
        relicRanks: { rusted_edge: 2, ghost_charm: 1 },
      })
    );
    const meta = store.loadMeta();
    expect(meta.vault).toEqual(['rusted_edge']);
    expect(meta.attunedRelic).toBeNull();
    expect(meta.relicRanks).toEqual({ rusted_edge: 2 });
  });

  it('drops a reforge rank for a relic the vault no longer holds', () => {
    // Saves written before Cycle 205 kept the rank of a relic that had been
    // handed to a resident. The kind still exists, so the load kept the rank,
    // and the next copy of that kind arrived already forged for free.
    const storage = memoryStorage();
    const store = new SaveStore(storage);
    storage.data.set(
      'memory-reconstruction.meta.v1',
      JSON.stringify({
        version: 1,
        fragments: [],
        runs: 0,
        victories: 0,
        bestDepth: 0,
        settings: { masterVolume: 0.8, musicVolume: 0.5, sfxVolume: 0.8, screenShake: true },
        vault: ['ember_ward'],
        attunedRelic: null,
        relicRanks: { choir_staff: 3, ember_ward: 2 },
      })
    );
    const meta = store.loadMeta();
    expect(meta.vault).toEqual(['ember_ward']);
    expect(meta.relicRanks).toEqual({ ember_ward: 2 });
    // Earning a fresh copy must start at rank zero.
    expect(relicRank({ ...meta, vault: [...meta.vault, 'choir_staff'] }, 'choir_staff')).toBe(0);
  });

  it('banks echoes and unlocks a checkpoint when a run ends', () => {
    const run = createRun(1, []);
    run.depth = 4;
    run.player.shards = 100;
    run.stats.floorsRestored = 1;
    const meta = recordRun(defaultMeta(), run, false);
    // Wave 53: one restored floor unlocks 30 of the 50 shard-half cap,
    // so the bank is 30 + 10 floors + 8 depth = 48.
    expect(meta.echoes).toBe(48);
    expect(meta.checkpoint).toBe(3);
    const won = recordRun(defaultMeta(), run, true);
    expect(won.echoes).toBe(148);
  });

  it('merges a run into meta progress', () => {
    const run = createRun(1, []);
    run.depth = 2;
    run.fragmentsFound = ['fragment_001', 'fragment_002'];
    const meta = recordRun(
      { ...defaultMeta(), fragments: ['fragment_001'], bestDepth: 1 },
      run,
      false
    );
    expect(meta.fragments.sort()).toEqual(['fragment_001', 'fragment_002']);
    expect(meta.runs).toBe(1);
    expect(meta.bestDepth).toBe(3);
    // A distinct run (new runId) settles normally; the same snapshot cannot settle twice.
    expect(recordRun(meta, { ...run, runId: run.runId + '-won' }, true).victories).toBe(1);
  });

  it('unlocks the three deep and lifetime feats the run-level test leaves out', () => {
    // Abyss Walker keys off section 15, Slayer off 500 lifetime kills and Victor
    // off a win, so each needs a run shaped differently from the mixed case above.
    const deep = createRun(9, []);
    deep.depth = 14;
    expect(recordRun(defaultMeta(), deep, false).feats).toContain('abyss_walker');

    const shallow = createRun(9, []);
    shallow.depth = 1;
    expect(recordRun(defaultMeta(), shallow, false).feats).not.toContain('abyss_walker');
    expect(recordRun({ ...defaultMeta(), kills: 499 }, shallow, false).feats).not.toContain('slayer');
    expect(recordRun({ ...defaultMeta(), kills: 500 }, shallow, false).feats).toContain('slayer');

    expect(recordRun(defaultMeta(), shallow, false).feats).not.toContain('victor');
    expect(recordRun(defaultMeta(), shallow, true).feats).toContain('victor');
  });

  it('unlocks feats, records a best score and keeps the daily streak', () => {
    const run = createRun(3, []);
    run.depth = 7;
    run.stats.bossKills = 4;
    run.stats.floorsRestored = 1;
    run.stats.grazes = 30;
    run.stats.surges = 3;
    run.stats.clutchKills = 3;
    run.stats.colosseumsWon = 1;
    run.stats.bestResonance = 12;
    run.stats.bestResonance = 10;
    const first = recordRun(defaultMeta(), run, false);
    for (const feat of ['first_steps', 'delver', 'executioner', 'restorer', 'champion', 'flow_master', 'grazer', 'surge_rider', 'comeback']) {
      expect(first.feats).toContain(feat);
    }
    expect(first.victories).toBe(0);
    expect(first.feats).not.toContain('victor');
    expect(first.bestScore).toBeGreaterThan(0);
    expect(first.bestResonance).toBe(run.stats.bestResonance);
    expect(first.lastRun).toEqual({
      depth: run.depth,
      score: first.bestScore,
      won: false,
      feats: first.feats,
      difficulty: 'normal',
    });
    expect(first.runHistory).toHaveLength(1);
    expect(first.runHistory[0]).toMatchObject({ depth: run.depth, score: first.bestScore, won: false });
    expect(first.runHistory[0].seed).toBe(run.seed >>> 0);
    const capped = recordRun(
      { ...defaultMeta(), runHistory: Array.from({ length: 12 }, (_, i) => ({ depth: i, score: i, won: false, date: '2026-01-01' })) },
      run,
      false
    );
    expect(capped.runHistory).toHaveLength(12);
    expect(capped.runHistory[11].score).toBe(first.bestScore);
    // Idempotent: re-settling the same run changes nothing.
    const again = recordRun({ ...first, runs: 0 }, run, false);
    expect(again.feats).toEqual(first.feats);
    expect(again.bestScore).toBe(first.bestScore);

    // Daily: first day starts the streak, same day is idempotent, next day grows it.
    const day1 = recordRun(
      defaultMeta(),
      { ...run, runId: run.runId + '-d1', dailyKey: '2026-11-02' },
      false
    );
    expect(day1.daily.streak).toBe(1);
    const same = recordRun(
      { ...day1, runs: 0 },
      { ...run, runId: run.runId + '-d1', dailyKey: '2026-11-02' },
      false
    );
    expect(same.daily.streak).toBe(1);
    expect(same.daily.best['2026-11-02']).toBe(day1.daily.best['2026-11-02']);
    const day2 = recordRun(
      { ...same, runs: 0 },
      { ...run, runId: run.runId + '-d2', dailyKey: '2026-11-03' },
      false
    );
    expect(day2.daily.streak).toBe(2);
    expect(day2.daily.bestStreak).toBe(2);
    const gap = recordRun(
      { ...day2, runs: 0 },
      { ...run, runId: run.runId + '-d3', dailyKey: '2026-11-10' },
      false
    );
    expect(gap.daily.streak).toBe(1);
  });
});
