import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BOSS_PHASE_THRESHOLDS, bossPhaseFor } from '../src/sim/enemies';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const enemies = read('../src/sim/enemies.ts');
const hud = read('../src/ui/Hud.ts');
const css = read('../src/ui/ui.css');

describe('boss phase ticks', () => {
  it('owns the thresholds in one exported table', () => {
    expect(BOSS_PHASE_THRESHOLDS).toEqual({ phase1: 0.6, phase2: 0.3 });
    expect(bossPhaseFor(61, 100)).toBe(0);
    expect(bossPhaseFor(60, 100)).toBe(1);
    expect(bossPhaseFor(30, 100)).toBe(2);
    expect(enemies).toContain('BOSS_PHASE_THRESHOLDS.phase1');
    expect(enemies).toContain('BOSS_PHASE_THRESHOLDS.phase2');
  });

  it('is written onto the boss bar from that table', () => {
    expect(hud).toContain('BOSS_PHASE_THRESHOLDS');
    expect(hud).toContain("setProperty('--phase-1'");
    expect(hud).toContain("setProperty('--phase-2'");
  });

  it('is consumed by the tick pseudo-elements', () => {
    expect(css).toContain('.boss-bar .bar::before {');
    expect(css).toContain('left: var(--phase-1, 60%)');
    expect(css).toContain('left: var(--phase-2, 30%)');
  });
});
