import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { enemyDef } from '../src/sim/content';
import { BOSS_PATTERNS, defaultAttack } from '../src/sim/enemies';
import { modSummary } from '../src/ui/Screens';

const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
const modPercent = screens.slice(screens.indexOf('const MOD_PERCENT'), screens.indexOf('function modSummary'));

describe('boss patterns and recharge wording', () => {
  it('gives the two vault bosses their own attack cycles', () => {
    for (const id of ['chitin_sovereign', 'storm_sovereign'])
      expect(BOSS_PATTERNS[id], `${id} has no authored pattern`).toBeDefined();
    expect(BOSS_PATTERNS.chitin_sovereign).not.toEqual(BOSS_PATTERNS.keeper);
    expect(BOSS_PATTERNS.storm_sovereign).not.toEqual(BOSS_PATTERNS.keeper);
    expect(BOSS_PATTERNS.chitin_sovereign).not.toEqual(BOSS_PATTERNS.storm_sovereign);
    const a = defaultAttack(enemyDef('chitin_sovereign', true));
    const b = defaultAttack(enemyDef('storm_sovereign', true));
    expect(a).not.toBe(b);
  });

  it('frames a dash-recharge reduction as a benefit, not a negative percent', () => {
    expect(modPercent).not.toContain("'dashRecharge'");
    expect(modSummary({ dashRecharge: -0.22 })).toBe('0.22s faster dash recharge');
  });
});
