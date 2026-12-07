import { describe, expect, it } from 'vitest';
import { createRun } from '../../src/sim/run';
import type { Difficulty } from '../../src/sim/run';
import { scoreRun } from '../../src/sim/feats';

/** A run with every scored counter zeroed, so each weight can be isolated. */
function bareRun(difficulty: Difficulty = 'normal'): ReturnType<typeof createRun> {
  const run = createRun(1, [], difficulty);
  const s = run.stats;
  s.kills = 0;
  s.bossKills = 0;
  s.floorsRestored = 0;
  s.colosseumsWon = 0;
  s.clutchKills = 0;
  s.grazes = 0;
  s.surges = 0;
  run.depth = 0;
  return run;
}

describe('run scoring', () => {
  it('pays the documented weight for each counter', () => {
    const run = bareRun();
    const base = scoreRun(run, false).total;
    // Depth 0 is worth 100 on its own.
    expect(base).toBe(100);

    const cases: Array<[string, (r: ReturnType<typeof createRun>) => void, number]> = [
      ['kills', (r) => (r.stats.kills = 10), 50],
      ['guardians', (r) => (r.stats.bossKills = 2), 300],
      ['restored', (r) => (r.stats.floorsRestored = 1), 200],
      ['colosseum', (r) => (r.stats.colosseumsWon = 1), 250],
      ['clutch', (r) => (r.stats.clutchKills = 2), 150],
      ['grazes', (r) => (r.stats.grazes = 15), 30],
      ['surges', (r) => (r.stats.surges = 2), 100],
      // Depth is (depth + 1) * 100, and depth 0 already contributes 100.
      ['depth', (r) => (r.depth = 4), 400],
    ];
    for (const [label, apply, expected] of cases) {
      const r = bareRun();
      apply(r);
      expect(scoreRun(r, false).total - base, label).toBe(expected);
    }
  });

  it('adds 1000 for a victory and nothing for a defeat', () => {
    const run = bareRun();
    expect(scoreRun(run, true).total - scoreRun(run, false).total).toBe(1000);
  });

  it('pays a nightmare premium and a story discount on the whole total', () => {
    const nightmare = bareRun('nightmare');
    nightmare.stats.kills = 40;
    nightmare.depth = 5;
    const normal = bareRun('normal');
    normal.stats.kills = 40;
    normal.depth = 5;
    const story = bareRun('story');
    story.stats.kills = 40;
    story.depth = 5;

    // Wave 46: the Depth yardstick is exempt from the difficulty multiplier;
    // only performance parts scale, so identical-stat runs score by content.
    const raw = scoreRun(normal, false).total;
    const depthPart = 600; // (depth 5 + 1) * 100
    expect(scoreRun(nightmare, false).total).toBe(
      depthPart + Math.round((raw - depthPart) * 1.25)
    );
    expect(scoreRun(story, false).total).toBe(depthPart + Math.round((raw - depthPart) * 0.8));
  });

  it('shows a breakdown whose parts add up to the total', () => {
    const run = bareRun('normal');
    run.depth = 3;
    run.stats.kills = 21;
    run.stats.bossKills = 1;
    run.stats.grazes = 7;
    const breakdown = scoreRun(run, true);
    const summed = breakdown.parts.reduce((sum, part) => sum + part.value, 0);
    expect(summed).toBe(breakdown.total);
    expect(breakdown.parts.some((p) => p.label === 'Victory')).toBe(true);
  });

  it('never scores a run below zero', () => {
    const run = bareRun('story');
    run.stats.kills = 0;
    run.depth = 0;
    expect(scoreRun(run, false).total).toBeGreaterThan(0);
  });
});
