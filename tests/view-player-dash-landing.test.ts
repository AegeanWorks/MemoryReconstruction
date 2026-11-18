import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = readFileSync(join(__dirname, '../src/view/ActorView.ts'), 'utf8');

describe('ending a dash squashes the walker into a landing', () => {
  const start = src.indexOf('Dash landing: the instant a dash ends');
  const body = src.slice(start, src.indexOf('a.body.scale.set((a.baseScale * facing)', start));

  it('arms on the frame a dash ends, but not into a death', () => {
    expect(start).toBeGreaterThan(-1);
    expect(body).toContain("this.wasDashing && p.action !== 'dash' && p.action !== 'dead'");
    expect(body).toContain('this.dashLanding = 1');
  });

  it('decays over 0.14s and crouches by up to 12%', () => {
    expect(body).toContain('this.dashLanding - dt / 0.14');
    expect(body).toContain('(1 - 0.12 * this.dashLanding)');
  });
});
