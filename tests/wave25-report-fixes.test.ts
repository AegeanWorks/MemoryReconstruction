import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createRun, restoreRun } from '../src/sim/run';
import { waveEnemyCount } from '../src/sim/content';

describe('wave twenty five report fixes', () => {
  it('adds the restless extra enemy even when the wave is capped', () => {
    expect(waveEnemyCount(50, 8, 1, 1)).toBe(9);
  });

  it('coerces an unknown aspect id on restore', () => {
    const run = JSON.parse(JSON.stringify(createRun(1, [])));
    run.player.aspect = 'bogus';
    expect(restoreRun(run)!.player.aspect).toBe('none');
  });

  it('holds the low-health vignette under reduced motion', () => {
    const renderer = readFileSync(join(__dirname, '../src/view/Renderer.ts'), 'utf8');
    const start = renderer.indexOf('if (hpRatio < 0.28) {');
    const block = renderer.slice(start, renderer.indexOf('this.flash.rect(', start));
    expect(block).toContain('prefersReducedMotion()');
  });

  it('omits keyboard hints from the touch Sanctuary prompts', () => {
    const app = readFileSync(join(__dirname, '../src/app/App.ts'), 'utf8');
    expect(app).not.toContain('  ·  E`;');
  });

  it('omits keyboard hints from the touch inventory', () => {
    const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
    expect(screens).toContain("touch ? '' : `[${");
    expect(screens).toContain("touch ? '' : 'Q — drink'");
  });
});
