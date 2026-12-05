import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FEATS, evaluateFeats, featProgress } from '../src/sim/feats';
import { createRun } from '../src/sim/run';
import { UPGRADES } from '../src/sim/upgrades';
import { createExpedition, type SanctuaryProgress } from '../src/sim/hub';
import {
  FEAT_PERMANENT_BONUSES,
  featPermanentBonus,
  permanentBonusStacks,
} from '../src/sim/bonuses';

const read = (p: string): string => readFileSync(join(__dirname, p), 'utf8');
const screens = read('../src/ui/Screens.ts');
const app = read('../src/app/App.ts');

function progress(patch: Partial<SanctuaryProgress> = {}): SanctuaryProgress {
  return { echoes: 0, restorations: {}, checkpoint: 0, ...patch };
}

const NEW_FEATS = [
  'deeper',
  'threshold',
  'blooded',
  'reaper',
  'seasoned',
  'collector',
  'vaultkeeper',
  'remembered',
  'guardianbane',
  'untouchable',
  'elite_hunter',
  'phoenix',
];

describe('wave38: more feats in the ladder', () => {
  it('doubles the catalog to at least twenty-four unique feats', () => {
    expect(FEATS.length).toBeGreaterThanOrEqual(24);
    expect(new Set(FEATS.map((f) => f.id)).size).toBe(FEATS.length);
    for (const id of NEW_FEATS) expect(FEATS.some((f) => f.id === id), id).toBe(true);
  });

  it('earns the new feats at their thresholds and not below them', () => {
    const run = createRun(3, []);
    run.depth = 21;
    run.stats.bossKills = 8;
    run.stats.grazes = 75;
    run.stats.eliteKills = 10;
    run.stats.clutchKills = 8;
    const earned = evaluateFeats(
      { fragments: 10, kills: 2000, victories: 5, vaultSize: 11 },
      run,
      true
    );
    for (const id of NEW_FEATS) expect(earned, id).toContain(id);

    const shy = createRun(3, []);
    shy.depth = 3;
    const shyEarned = evaluateFeats(
      { fragments: 9, kills: 1999, victories: 4, vaultSize: 10 },
      shy,
      false
    );
    // Just below each new threshold: nothing new unlocks (the lower tiers
    // blooded/collector do unlock at these numbers, and should).
    expect(shyEarned).toContain('blooded');
    expect(shyEarned).toContain('collector');
    for (const id of ['deeper', 'threshold', 'reaper', 'seasoned', 'vaultkeeper', 'remembered']) {
      expect(shyEarned, id).not.toContain(id);
    }
  });

  it('previews progress for the countable new feats', () => {
    const ctx = {
      kills: 150,
      bestDepth: 6,
      bestResonance: 3,
      victories: 2,
      vaultSize: 7,
      fragments: 4,
    };
    expect(featProgress('deeper', ctx)).toEqual({ current: 5, target: 5 });
    expect(featProgress('blooded', ctx)).toEqual({ current: 100, target: 100 });
    expect(featProgress('reaper', ctx)).toEqual({ current: 150, target: 2000 });
    expect(featProgress('seasoned', ctx)).toEqual({ current: 2, target: 5 });
    expect(featProgress('collector', ctx)).toEqual({ current: 5, target: 5 });
    expect(featProgress('remembered', ctx)).toEqual({ current: 4, target: 10 });
  });
});

describe('wave38: every feat pays a permanent small bonus', () => {
  it('maps every feat to one real upgrade, spread thin', () => {
    const upgradeIds = new Set(UPGRADES.map((u) => u.id));
    for (const feat of FEATS) {
      const bonus = FEAT_PERMANENT_BONUSES[feat.id];
      expect(bonus, feat.id).toBeDefined();
      expect(upgradeIds.has(bonus.upgrade), feat.id).toBe(true);
      expect(featPermanentBonus(feat.id)).toEqual(bonus);
    }
    const stacks = permanentBonusStacks([], {}, FEATS.map((f) => f.id));
    expect(Object.values(stacks).reduce((a, b) => a + b, 0)).toBe(FEATS.length);
    // Wave 39: bonuses shrank to micro increments rotating over six feat-only
    // upgrades, so no single micro pool exceeds ceil(feats/6) stacks.
    expect(Math.max(...Object.values(stacks))).toBeLessThanOrEqual(Math.ceil(FEATS.length / 6));
  });

  it('applies earned feat bonuses to every expedition, and only earned ones', () => {
    const withFeats = createExpedition(7, [], 0, progress({ feats: FEATS.map((f) => f.id) }));
    expect(withFeats.player.upgrades.feat_vigor ?? 0).toBeGreaterThanOrEqual(1);
    const bare = createExpedition(7, [], 0, progress());
    expect(bare.player.upgrades.feat_vigor ?? 0).toBe(0);
    expect(bare.player.upgrades.swift ?? 0).toBe(0);
    const one = createExpedition(7, [], 0, progress({ feats: ['first_steps'] }));
    expect(one.player.upgrades.feat_vigor ?? 0).toBe(1);
    expect(one.player.upgrades.feat_flow ?? 0).toBe(0);
  });
});

describe('wave38: feats have their own menu', () => {
  it('renders a dedicated feats screen naming each permanent bonus', () => {
    const start = screens.indexOf('export function featsScreen(');
    expect(start).toBeGreaterThanOrEqual(0);
    const slice = screens.slice(start, screens.indexOf('export function reliquaryScreen', start));
    expect(slice).toContain('feat-card');
    expect(slice).toContain('featPermanentBonus(');
    expect(slice).toContain('Permanent:');
    expect(slice).toContain('featProgress(');
  });

  it('opens the menu from the hub through the app shell', () => {
    expect(screens).toContain('onFeats');
    expect(screens).toContain('Feats menu');
    expect(app).toContain('showFeats');
    expect(app).toContain('featsScreen(');
  });
});
