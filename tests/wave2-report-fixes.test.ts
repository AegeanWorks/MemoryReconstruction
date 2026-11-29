import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { enemyDef } from '../src/sim/content';
import { weeklyBounty } from '../src/sim/quests';
import { createRun, restoreRun } from '../src/sim/run';

const root = join(__dirname, '..');
const read = (path: string): string => readFileSync(join(root, path), 'utf8');
const screens = read('src/ui/Screens.ts');
const actor = read('src/view/ActorView.ts');
const css = read('src/ui/ui.css');
const gear = actor.slice(actor.indexOf('private syncGear('), actor.indexOf('/** A worn weapon relic'));

describe('wave two report fixes', () => {
  it('describes Story as more damage, not a tougher walker', () => {
    expect(screens).not.toContain('Softer enemies, harder walker.');
    expect(screens).toContain('The walker hits harder');
  });

  it('names the weekly contract after a real species', () => {
    expect(weeklyBounty('2026-W02').name).toBe(`${enemyDef('rime_duelist').name}s`);
  });

  it('keeps a legally spent dash charge at zero on restore', () => {
    const run = createRun(1, []) as unknown as Record<string, any>;
    run.player.dashCharges = 0;
    expect(restoreRun(JSON.parse(JSON.stringify(run)))!.player.dashCharges).toBe(0);
  });

  it('fades worn gear with the body during i-frames and dashes', () => {
    expect(gear).toMatch(/weaponG\.alpha\s*=.*body\.alpha/);
    expect(gear).toMatch(/headwearG\.alpha\s*=.*body\.alpha/);
    expect(gear).toMatch(/orb\.alpha\s*=.*body\.alpha/);
  });

  it('still wins the reduced-motion cascade for doll loops', () => {
    const base = css.indexOf('animation: doll-orb');
    expect(css.indexOf('.doll-orb {\n    animation: none;', base)).toBeGreaterThan(base);
  });
});
