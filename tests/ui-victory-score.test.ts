import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { scoreRun } from '../src/sim/feats';
import { createRun } from '../src/sim/run';

const root = join(__dirname, '..');
const screens = readFileSync(join(root, 'src/ui/Screens.ts'), 'utf8');
const app = readFileSync(join(root, 'src/app/App.ts'), 'utf8');
const css = readFileSync(join(root, 'src/ui/ui.css'), 'utf8');
const death = screens.slice(screens.indexOf('export function deathScreen'), screens.indexOf('export function victoryScreen'));
const victory = screens.slice(screens.indexOf('export function victoryScreen'), screens.indexOf('export function ', screens.indexOf('export function victoryScreen') + 10));

describe('itemised run score on the end screens', () => {
  it('passes the computed score breakdown into both end screens', () => {
    expect(app.match(/scoreParts: score\.parts/g)?.length ?? 0).toBe(2);
    expect(death).toContain('scoreParts?:');
    expect(victory).toContain('scoreParts?:');
  });

  it('renders an auditable score line beside the total', () => {
    for (const [name, body] of [['death', death], ['victory', victory]] as const) {
      expect(body, name).toContain("class: 'score-parts'");
      expect(body, name).toContain('scorePartsLine(opts.scoreParts)');
      expect(body, name).toContain("'aria-label': 'Run summary'");
      expect(body, name).toMatch(/tabindex:\s*'0'/);
      expect(body, name).toMatch(/role:\s*'region'/);
    }
  });

  it('styles the audit lines distinctly from the echo total', () => {
    expect(css).toMatch(/\.score-parts\s*\{/);
    expect(css).toMatch(/\.echo-parts\s*\{/);
    expect(css).toMatch(/\.panel\.stats-panel:focus-visible\s*\{/);
  });

  it('keeps the displayed parts adding up to the total at every difficulty', () => {
    for (const difficulty of ['story', 'normal', 'nightmare'] as const) {
      const run = createRun(1, [], difficulty);
      run.depth = 4;
      run.stats.kills = 37;
      run.stats.bossKills = 2;
      run.stats.grazes = 9;
      const breakdown = scoreRun(run, true);
      const summed = breakdown.parts.reduce((sum, part) => sum + part.value, 0);
      expect(summed, difficulty).toBe(breakdown.total);
      expect(breakdown.parts.every((part) => part.value >= 0), difficulty).toBe(true);
    }
  });
});
