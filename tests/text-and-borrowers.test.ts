import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { enemyDef } from '../src/sim/content';

const root = join(__dirname, '..');
const MOJIBAKE = '\u00e2\u20ac\u201d';

describe('player-facing text and borrower identity', () => {
  it('contains no mojibake em dash in shipped field-guide text', () => {
    for (const file of ['src/data/enemies.json', 'assets/data/enemies.json'])
      expect(readFileSync(join(root, file), 'utf8'), file).not.toContain(MOJIBAKE);
  });

  it('separates borrowers that share a sheet and tint', () => {
    for (const [a, b] of [
      ['bog_spitter', 'mire_lurker'],
      ['mire_warden', 'mire_halberdier'],
    ]) {
      const first = enemyDef(a);
      const second = enemyDef(b);
      expect(first.sprite, `${a}/${b} sheet`).toBe(second.sprite);
      expect(first.tint, `${a}/${b} tint`).toBe(second.tint);
      const gap = Math.abs(first.displayHeight - second.displayHeight) / Math.max(first.displayHeight, second.displayHeight);
      expect(gap, `${a}/${b} display-height gap ${gap.toFixed(3)}`).toBeGreaterThanOrEqual(0.08);
    }
  });
});
