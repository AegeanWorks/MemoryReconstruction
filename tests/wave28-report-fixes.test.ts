import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dashTrainingNote, meditationNote } from '../src/ui/Screens';
import { createRun, restoreRun } from '../src/sim/run';
import { defaultMeta } from '../src/save/SaveStore';
import { DASH_TRAINING_COSTS } from '../src/sim/hub';

const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');

describe('wave twenty eight report fixes', () => {
  it('holds breakable jitter under reduced motion', () => {
    const actor = read('src/view/ActorView.ts');
    const start = actor.indexOf('private shaken(');
    const block = actor.slice(start, actor.indexOf('private drawBreakDamage('));
    expect(block).toContain('prefersReducedMotion()');
  });

  it('pluralises the one-echo-short hints', () => {
    expect(meditationNote(19, null)).toBe('You need 1 more echo to meditate.');
    expect(meditationNote(18, null)).toBe('You need 2 more echoes to meditate.');
    const cost = DASH_TRAINING_COSTS[0];
    expect(dashTrainingNote({ ...defaultMeta(), echoes: cost - 1 })).toBe(
      'You need 1 more echo to train the next tier.'
    );
  });

  it('coerces the clutch-used flag on restore', () => {
    const run = JSON.parse(JSON.stringify(createRun(1, [])));
    run.player.clutchUsed = 'false';
    expect(restoreRun(run)!.player.clutchUsed).toBe(false);
  });

  it('synchronizes gear before copying an afterimage', () => {
    const actor = read('src/view/ActorView.ts');
    const start = actor.indexOf("if (p.action === 'dash'");
    expect(actor.indexOf('this.refreshGearTextures(p);')).toBeLessThan(start);
  });

  it('dims gear overlays during the hurt flash', () => {
    const actor = read('src/view/ActorView.ts');
    const start = actor.indexOf('private syncGear(');
    const gear = actor.slice(start, actor.indexOf('/** Worn headwear'));
    expect(gear).toMatch(/hurtFlash[^;]*weaponG\.alpha|weaponG\.alpha[^;]*hurtFlash/);
    expect(gear).toMatch(/hurtFlash[^;]*headwearG\.alpha|headwearG\.alpha[^;]*hurtFlash/);
  });
});
