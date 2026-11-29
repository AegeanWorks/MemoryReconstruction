import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { enemyDef } from '../src/sim/content';
import { bossPhaseForDef } from '../src/sim/enemies';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');

describe('authored boss phases', () => {
  it('exposes the Keeper thresholds and dialogue', () => {
    const phases = enemyDef('keeper').phases ?? [];
    expect(phases.map((phase) => phase.healthThreshold)).toEqual([0.75, 0.5, 0.25]);
    expect(phases.map((phase) => phase.dialogue)).toEqual([
      'You seek what was lost...',
      'Memory is not static...',
      'Then create anew.',
    ]);
  });

  it('uses the authored breakpoints instead of the shared 60/30 ones', () => {
    const keeper = enemyDef('keeper');
    expect(bossPhaseForDef(keeper, 800, 1000)).toBe(0);
    expect(bossPhaseForDef(keeper, 700, 1000)).toBe(1);
    expect(bossPhaseForDef(keeper, 400, 1000)).toBe(2);
    expect(bossPhaseForDef(keeper, 200, 1000)).toBe(3);
  });

  it('surfaces a crossed phase line to the player', () => {
    expect(read('../src/sim/world.ts')).toMatch(/bossPhase[\s\S]{0,120}dialogue/);
    expect(read('../src/ui/Hud.ts')).toContain('e.dialogue');
  });
});
