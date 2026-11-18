import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = readFileSync(join(__dirname, '../src/view/ActorView.ts'), 'utf8');

describe('a slain enemy collapses as it fades', () => {
  const start = src.indexOf('Collapse: over the 0.5s death');
  const body = src.slice(start, src.indexOf('Kinetic knockback', start));

  it('derives collapse from the 0.5s dying timer, clamped to 0..1, and only while dying', () => {
    expect(start).toBeGreaterThan(-1);
    expect(body).toContain(
      "e.state === 'dying' ? Math.max(0, Math.min(1, 1 - e.stateTime / 0.5)) : 0"
    );
  });

  it('spreads x by up to 20% and flattens y by up to 35%', () => {
    expect(body).toContain('(1 + 0.2 * collapse)');
    expect(body).toContain('(1 - 0.35 * collapse)');
  });
});
