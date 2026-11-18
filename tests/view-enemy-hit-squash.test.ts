import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = readFileSync(join(__dirname, '../src/view/ActorView.ts'), 'utf8');

describe('a landed hit squashes the enemy', () => {
  const start = src.indexOf('Impact: a landed blow');
  const body = src.slice(start, src.indexOf('Kinetic knockback', start));

  it('derives impact from the 0.1s hit flash, clamped to 0..1, and skips dying', () => {
    expect(start).toBeGreaterThan(-1);
    expect(body).toContain("e.state === 'dying' ? 0 : Math.max(0, Math.min(1, e.flash / 0.1))");
  });

  it('widens x and flattens y by up to 10%', () => {
    expect(body).toContain('(1 + 0.1 * impact)');
    expect(body).toContain('(1 - 0.1 * impact)');
  });
});
