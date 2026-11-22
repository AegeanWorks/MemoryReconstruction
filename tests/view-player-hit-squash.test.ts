import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = readFileSync(join(__dirname, '../src/view/ActorView.ts'), 'utf8');

describe('a landed hit squashes the walker', () => {
  const start = src.indexOf('Hit impact: a 0.25s squash');
  const body = src.slice(start, src.indexOf('const shadowStretch', start));

  it('drives the squash from the 0.25s hurt timer, clamped to 0..1', () => {
    expect(start).toBeGreaterThan(-1);
    expect(body).toContain('Math.max(0, Math.min(1, p.hurtFlash / 0.25))');
  });

  it('flattens by up to 14% and skips the fall so the two do not stack', () => {
    expect(body).toContain("p.action === 'dead' ? 0 :");
    expect(body).toContain('(1 - 0.14 * hurtImpact)');
  });
});
