import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FEATS, evaluateFeats, featProgress } from '../src/sim/feats';
import { createRun } from '../src/sim/run';
import { createExpedition, type SanctuaryProgress } from '../src/sim/hub';
import { permanentBonusStacks } from '../src/sim/bonuses';

const read = (p: string): string => readFileSync(join(__dirname, p), 'utf8');
const screens = read('../src/ui/Screens.ts');

function progress(patch: Partial<SanctuaryProgress> = {}): SanctuaryProgress {
  return { echoes: 0, restorations: {}, checkpoint: 0, ...patch };
}

describe('wave39: one hundred feats', () => {
  it('has exactly one hundred unique feats', () => {
    expect(FEATS.length).toBe(100);
    expect(new Set(FEATS.map((f) => f.id)).size).toBe(100);
    for (const id of ['sec_27', 'kills_10000', 'wins_25', 'frag_40', 'vault_28', 'bosslife_100', 'elitelife_250', 'runkills_750', 'dmg_30000', 'rooms_50', 'grazes_150', 'floors_6', 'elites_20', 'first_bolt']) {
      expect(FEATS.some((f) => f.id === id), id).toBe(true);
    }
  });

  it('earns the far tiers only at their thresholds', () => {
    const run = createRun(5, []);
    run.depth = 26;
    run.stats.kills = 750;
    run.stats.damageDealt = 30000;
    run.stats.roomsCleared = 50;
    run.stats.grazes = 150;
    run.stats.floorsRestored = 6;
    run.stats.eliteKills = 20;
    run.stats.onboarding = 2;
    const earned = evaluateFeats(
      { fragments: 40, kills: 10000, victories: 25, vaultSize: 28, bossKills: 100, eliteKills: 250 },
      run,
      true
    );
    for (const id of ['sec_27', 'kills_10000', 'wins_25', 'frag_40', 'vault_28', 'bosslife_100', 'elitelife_250', 'runkills_750', 'dmg_30000', 'rooms_50', 'grazes_150', 'floors_6', 'elites_20', 'first_bolt']) {
      expect(earned, id).toContain(id);
    }

    const shy = createRun(5, []);
    shy.depth = 25;
    shy.stats.kills = 749;
    const shyEarned = evaluateFeats(
      { fragments: 39, kills: 9999, victories: 24, vaultSize: 27, bossKills: 99, eliteKills: 249 },
      shy,
      false
    );
    for (const id of ['sec_27', 'kills_10000', 'wins_25', 'frag_40', 'vault_28', 'bosslife_100', 'elitelife_250', 'runkills_750']) {
      expect(shyEarned, id).not.toContain(id);
    }
  });

  it('previews progress for the new countable ladders', () => {
    const ctx = {
      kills: 260,
      bestDepth: 12,
      bestResonance: 4,
      victories: 3,
      vaultSize: 9,
      fragments: 22,
      bossKills: 30,
      eliteKills: 60,
    };
    expect(featProgress('sec_13', ctx)).toEqual({ current: 12, target: 13 });
    expect(featProgress('kills_250', ctx)).toEqual({ current: 250, target: 250 });
    expect(featProgress('wins_10', ctx)).toEqual({ current: 3, target: 10 });
    expect(featProgress('frag_20', ctx)).toEqual({ current: 20, target: 20 });
    expect(featProgress('vault_15', ctx)).toEqual({ current: 9, target: 15 });
    expect(featProgress('bosslife_25', ctx)).toEqual({ current: 25, target: 25 });
    expect(featProgress('elitelife_100', ctx)).toEqual({ current: 60, target: 100 });
  });
});

describe('wave39: feat bonuses stay small', () => {
  it('rotates one tiny micro bonus per feat across six micro upgrades', () => {
    const stacks = permanentBonusStacks([], {}, FEATS.map((f) => f.id));
    expect(Object.values(stacks).reduce((a, b) => a + b, 0)).toBe(100);
    expect(Object.keys(stacks).sort()).toEqual(
      ['feat_edge', 'feat_flow', 'feat_guard', 'feat_precise', 'feat_swift', 'feat_vigor'].sort()
    );
    for (const count of Object.values(stacks)) expect(count).toBeLessThanOrEqual(17);
  });

  it('moves stats by micro amounts only, even with every feat earned', () => {
    const bare = createExpedition(7, [], 0, progress());
    const laden = createExpedition(7, [], 0, progress({ feats: FEATS.map((f) => f.id) }));
    // 17 vigor stacks at +2 health each: noticeable, not decisive.
    expect(laden.player.stats.maxHealth - bare.player.stats.maxHealth).toBe(34);
    expect(laden.player.stats.critChance - bare.player.stats.critChance).toBeCloseTo(0.032, 6);
    expect(laden.player.stats.moveSpeed / bare.player.stats.moveSpeed).toBeLessThan(1.12);
    expect(laden.player.stats.meleeDamage / bare.player.stats.meleeDamage).toBeLessThan(1.12);
  });
});

describe('wave39: the hub strip stays compact at one hundred feats', () => {
  it('lists only earned feats on the hub (the menu shows all)', () => {
    const start = screens.indexOf('export function sanctuaryScreen');
    const hub = screens.slice(start, screens.indexOf('export function featsScreen', start));
    expect(hub).toContain('meta.feats.includes(feat.id)');
    expect(hub).toContain('filter');
  });
});
