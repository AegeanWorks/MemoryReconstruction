import { readFileSync } from 'node:fs';
import { createRun, restoreRun } from '../src/sim/run';
import { settleDaily } from '../src/save/SaveStore';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { frameAlpha } from './helpers/png-alpha';

const topEdge = (name: string, frame: number): number => {
  const mask = frameAlpha(
    join(__dirname, '../assets/sprites/enemies/' + name + '.png'),
    192,
    Math.floor(frame / 4),
    frame % 4
  );
  let count = 0;
  for (let x = 0; x < 192; x++) if (mask[x] > 128) count++;
  return count;
};

describe('wave thirty five report fixes', () => {
  it('keeps the clockwork regent gear halo inside its cell', () => {
    for (let frame = 0; frame < 12; frame++)
      expect(topEdge('clockworkRegent', frame), 'clockworkRegent frame ' + frame).toBe(0);
  });

  it('keeps the storm warlord lightning horns inside its cell', () => {
    for (let frame = 0; frame < 12; frame++)
      expect(topEdge('stormWarlord', frame), 'stormWarlord frame ' + frame).toBe(0);
  });

  it('rasterizes stance icons at an integer scale', () => {
    const css = readFileSync(join(__dirname, '../src/ui/ui.css'), 'utf8');
    for (const sel of ['.gear-weapon-icon', '.weapon-preview-icon']) {
      const i = css.indexOf(sel + ' {');
      expect(i).toBeGreaterThanOrEqual(0);
      const block = css.slice(i, css.indexOf('}', i));
      const size = Number(/width:\s*(\d+)px/.exec(block)![1]);
      expect(64 % size, sel).toBe(0);
    }
  });

  it('keeps the greatsword finish blade inside its cell', () => {
    const path = join(__dirname, '../assets/sprites/player/attack_greatsword.png');
    for (let frame = 2; frame <= 5; frame++) {
      const mask = frameAlpha(path, 64, 0, frame);
      let edge = 0;
      for (let y = 0; y < 64; y++) if (mask[y * 64 + 63] > 128) edge++;
      expect(edge, 'attack_greatsword frame ' + frame).toBe(0);
    }
  });

  it('exposes touch controls to assistive technology', () => {
    const src = readFileSync(join(__dirname, '../src/ui/TouchControls.ts'), 'utf8');
    expect(src).not.toContain("'aria-hidden': 'true'");
    const start = src.indexOf('function makeButton(');
    const block = src.slice(start, src.indexOf('let finger', start));
    expect(block).toContain("tabindex: '0'");
  });

  it('switches boss music with the HUD enrage rule', () => {
    const app = readFileSync(join(__dirname, '../src/app/App.ts'), 'utf8');
    const start = app.indexOf("case 'bossPhase':");
    const block = app.slice(start, app.indexOf("case 'roomLocked'", start));
    expect(block).not.toContain('e.phase === 2');
    expect(block).toContain('phases?.length');
  });

  it('keeps the freshly settled daily best inside the retained window', () => {
    const later = Array.from({ length: 30 }, (_, i) => '2026-01-' + String(i + 1).padStart(2, '0'));
    const best = Object.fromEntries(later.map((day) => [day, 10]));
    const next = settleDaily(
      { best, streak: 5, bestStreak: 5, lastKey: later[29] },
      '2025-12-31',
      900
    );
    expect(next.best['2025-12-31']).toBe(900);
  });

  it('coerces death recap fields on restore', () => {
    const run = JSON.parse(JSON.stringify(createRun(1, [])));
    run.deathSection = NaN;
    run.deathRoom = 7;
    const restored = restoreRun(run)!;
    expect(restored.deathSection).toBeUndefined();
    expect(restored.deathRoom === undefined || typeof restored.deathRoom === 'string').toBe(true);
  });
});
