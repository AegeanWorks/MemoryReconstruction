import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runTable, type SoakCell } from '../support/soak';

interface Baseline {
  generated: string;
  cells: SoakCell[];
}

const baseline = JSON.parse(
  readFileSync(join(__dirname, '../fixtures/soak-baseline.json'), 'utf8')
) as Baseline;

const key = (c: SoakCell): string => `${c.depth}:${c.seed}:${c.difficulty}`;

describe('combat-load soak baseline', () => {
  it('stays inside the committed pacing tolerances', () => {
    const current = new Map(runTable().map((c) => [key(c), c]));
    for (const expected of baseline.cells) {
      const cell = current.get(key(expected));
      expect(cell, key(expected)).toBeDefined();
      const label = `${key(expected)}`;
      // Kills must not regress; one leak is tolerated for RNG drift.
      expect(cell!.killed, `${label} kills`).toBeGreaterThanOrEqual(
        Math.max(0, expected.killed - 1)
      );
      // Time-to-clear: ±20%, or the same timeout verdict.
      expect(cell!.frames, `${label} frames`).toBeGreaterThanOrEqual(
        Math.floor(expected.frames * 0.8)
      );
      expect(cell!.frames, `${label} frames`).toBeLessThanOrEqual(
        Math.ceil(expected.frames * 1.2)
      );
      expect(cell!.timedOut, `${label} timeout`).toBe(expected.timedOut);
      // Loot and level pace: loose bands; they move with tuning on purpose.
      expect(cell!.shards, `${label} shards`).toBeGreaterThanOrEqual(
        Math.floor(expected.shards * 0.65)
      );
      expect(cell!.shards, `${label} shards`).toBeLessThanOrEqual(
        Math.ceil(expected.shards * 1.35)
      );
      expect(Math.abs(cell!.levels - expected.levels), `${label} levels`).toBeLessThanOrEqual(1);
    }
  });

  it('keeps clear time rising with depth', () => {
    const at = (depth: number): number =>
      baseline.cells.find((c) => c.depth === depth && c.seed === 1 && c.difficulty === 'normal')!
        .frames;
    expect(at(0)).toBeLessThan(at(6));
    expect(at(6)).toBeLessThan(at(12));
    expect(at(12)).toBeLessThan(at(18));
  });
});