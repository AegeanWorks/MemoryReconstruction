import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bossBarEnraged } from '../src/ui/Hud';
import { bossPhaseFor } from '../src/sim/enemies';
import { bossAuraTier } from '../src/view/bossAura';

const hud = readFileSync(join(__dirname, '../src/ui/Hud.ts'), 'utf8');

describe('the boss bar tell follows the simulation', () => {
  it('flags the bar exactly when the sim enters its final phase', () => {
    // The bar used its own 0.3 literal; the sim exports bossPhaseFor with the
    // same threshold, so a retune of one would leave the red state behind.
    for (const fraction of [1, 0.9, 0.61, 0.6, 0.45, 0.31, 0.3, 0.2, 0.01, 0]) {
      const health = fraction * 1000;
      expect(bossBarEnraged(health, 1000), `at ${fraction}`).toBe(bossPhaseFor(health, 1000) === 2);
    }
  });

  it('never lights the aura top tier while the bar is still calm', () => {
    // Tier 4 is a flare inside phase two, not a new phase, so the two tells
    // must nest: an enraged bar is always aura tier 3 or 4, and a tier-4 flare
    // can never appear before the bar turns.
    for (const fraction of [0.61, 0.6, 0.45, 0.3001, 0.3, 0.2999, 0.25, 0.2499, 0]) {
      const health = fraction * 800;
      const enraged = bossBarEnraged(health, 800);
      const tier = bossAuraTier(health, 800);
      if (enraged) expect(tier, `at ${fraction}`).toBeGreaterThanOrEqual(3);
      if (tier === 4) expect(enraged, `at ${fraction}`).toBe(true);
    }
  });

  it('treats a dead boss as enraged and an invalid maximum as calm', () => {
    expect(bossBarEnraged(0, 100)).toBe(true);
    expect(bossBarEnraged(50, 0)).toBe(false);
  });

  it('never re-introduces the duplicated threshold in the HUD', () => {
    expect(hud).toContain('bossBarEnraged(');
    expect(hud).not.toContain('ratio <= 0.3');
  });
});
