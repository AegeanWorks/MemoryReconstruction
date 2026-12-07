import { describe, expect, it } from 'vitest';
import { echoBreakdown, echoesEarned } from '../../src/sim/hub';
import { createRun } from '../../src/sim/run';

function banked(shards: number, floors = 0, grazes = 0, bestResonance = 0) {
  const run = createRun(21, []);
  run.player.shards = shards;
  run.stats.floorsRestored = floors;
  run.stats.grazes = grazes;
  run.stats.bestResonance = bestResonance;
  return run;
}

describe('the echo settlement, line by line', () => {
  it('splits every echo the settlement pays into named parts', () => {
    for (const won of [false, true]) {
      const run = banked(101, 2, 7, 12);
      const parts = echoBreakdown(run, won);
      const sum = parts.parts.reduce((total, part) => total + part.value, 0);
      expect(sum, `won=${won}`).toBe(echoesEarned(run, won));
      expect(parts.total).toBe(sum);
    }
  });

  it('names the shard half, floors, grazes, flow peak and victory', () => {
    const parts = echoBreakdown(banked(101, 2, 7, 12), true);
    const byLabel = Object.fromEntries(parts.parts.map((p) => [p.label, p.value]));
    expect(byLabel.Shards).toBe(50);
    expect(byLabel.Floors).toBe(2 * 10);
    expect(byLabel.Grazes).toBe(7);
    expect(byLabel['Flow peak']).toBe(Math.floor(12 / 5) * 10);
    expect(byLabel.Victory).toBe(100);
  });

  it('leaves a bonus out rather than printing a zero row', () => {
    const parts = echoBreakdown(banked(40, 1), false);
    expect(parts.parts.map((p) => p.label)).toEqual(['Shards', 'Floors']);
    expect(parts.total).toBe(30);
  });

  it('matches the number the end screens report', () => {
    const run = banked(77, 3, 2, 5);
    for (const won of [false, true]) {
      expect(echoBreakdown(run, won).total).toBe(echoesEarned(run, won));
    }
  });
});
