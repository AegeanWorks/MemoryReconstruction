import { describe, expect, it } from 'vitest';
import { createRun, restoreRun } from '../src/sim/run';

function restoreWith(supplies: Record<string, unknown>) {
  const run = JSON.parse(JSON.stringify(createRun(1, []))) as Record<string, unknown>;
  const player = run.player as Record<string, unknown>;
  Object.assign(player, supplies);
  return restoreRun(JSON.parse(JSON.stringify(run)))!;
}

describe('restoreRun keeps every supply count usable', () => {
  it('floors a negative bomb count at zero', () => {
    expect(restoreWith({ bombs: -3 }).player.bombs).toBe(0);
  });

  it('replaces a non-numeric bomb count instead of loading NaN', () => {
    expect(restoreWith({ bombs: 'five' }).player.bombs).toBe(0);
  });

  it('floors a negative trap count at zero', () => {
    expect(restoreWith({ traps: -2 }).player.traps).toBe(0);
  });

  it('replaces a non-numeric trap count instead of loading NaN', () => {
    expect(restoreWith({ traps: 'many' }).player.traps).toBe(0);
  });

  it('still caps an over-cap bomb count', () => {
    const restored = restoreWith({ bombs: 999 });
    expect(restored.player.bombs).toBe(restored.player.stats.maxBombs);
  });
});
