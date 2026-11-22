import { describe, expect, it } from 'vitest';
import { echoPartsLine } from '../src/ui/Screens';
import { echoBreakdown } from '../src/sim/hub';
import { createRun } from '../src/sim/run';

describe('the echo parts line under an end screen', () => {
  it('names each part with its amount, in the order the settlement lists them', () => {
    expect(
      echoPartsLine([
        { label: 'Shards', value: 50 },
        { label: 'Floors', value: 10 },
        { label: 'Victory', value: 60 },
      ])
    ).toBe('Shards +50 · Floors +10 · Victory +60');
  });

  it('says nothing was banked when every part is zero', () => {
    expect(echoPartsLine([])).toBe('no echoes banked');
    expect(echoPartsLine(echoBreakdown(createRun(1, []), false).parts)).toBe('no echoes banked');
  });

  it('adds up to the total the screen already reports', () => {
    const run = createRun(5, []);
    run.player.shards = 90;
    run.stats.floorsRestored = 1;
    run.stats.grazes = 3;
    const breakdown = echoBreakdown(run, true);
    const line = echoPartsLine(breakdown.parts);
    for (const part of breakdown.parts) expect(line).toContain(`${part.label} +${part.value}`);
    expect(breakdown.parts.reduce((sum, part) => sum + part.value, 0)).toBe(breakdown.total);
  });
});
