import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = readFileSync(join(__dirname, '../src/view/ActorView.ts'), 'utf8');

describe('the walker topples when they die', () => {
  const start = src.indexOf('Death: the walker topples');
  const body = src.slice(start, src.indexOf('const breathe', start));

  it('eases a 0..1 fall over the death linger and resets with the next life', () => {
    expect(start).toBeGreaterThan(-1);
    expect(body).toContain("p.action === 'dead' ? Math.min(1, this.deathFall + dt / 0.7) : 0");
    expect(body).toContain('const fall = 1 - (1 - this.deathFall) * (1 - this.deathFall)');
  });

  it('tips the body sideways away from the aim by up to about 83 degrees', () => {
    expect(body).toContain('Math.cos(p.aim) < 0 ? 1 : -1');
    expect(body).toContain('fall * 1.45');
    expect(body).toContain('a.flash.rotation = a.body.rotation');
  });

  it('squashes the fallen body and hides the upright headwear', () => {
    expect(src).toContain('(1 - 0.18 * fall)');
    expect(src).toContain("this.drawHeadwear(p.action === 'dead' ? null : looks.head)");
  });
});
