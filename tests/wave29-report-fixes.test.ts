import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');
import { createRun, restoreRun } from '../src/sim/run';

describe('wave twenty nine report fixes', () => {
  it('mirrors gear transforms after the body pose is final', () => {
    const actor = read('src/view/ActorView.ts');
    expect(actor.indexOf('a.body.alpha =')).toBeLessThan(actor.lastIndexOf('this.syncGear(p);'));
  });

  it('treats the spear weapon art as a finisher', () => {
    const fx = read('src/view/Effects.ts');
    const block = fx.slice(fx.indexOf("case 'weaponArt':"), fx.indexOf("case 'beam':"));
    expect(block).toContain('spear');
  });

  it('formats crit-damage deltas as percentage points', () => {
    const screens = read('src/ui/Screens.ts');
    expect(screens).toContain("critMultiplier: 'pp'");
  });

  it('gives an active boon a state-aware accessible name', () => {
    const screens = read('src/ui/Screens.ts');
    const start = screens.indexOf('export function meditationScreen(');
    expect(screens).toContain("active\n        ? rowActionLabel('Meditating', option.name)");
  });

  it('validates a pending choice source on restore', () => {
    const run = JSON.parse(JSON.stringify(createRun(1, [])));
    run.pendingChoices = [{ source: 'bogus', options: ['vitality'] }];
    expect(restoreRun(run)!.pendingChoices[0].source).toBe('level');
  });

  it('rejects a non-finite seed on restore', () => {
    const run = JSON.parse(JSON.stringify(createRun(123, [])));
    run.seed = NaN;
    const restored = restoreRun(run);
    expect(restored === undefined || Number.isFinite(restored.seed)).toBe(true);
  });
});
