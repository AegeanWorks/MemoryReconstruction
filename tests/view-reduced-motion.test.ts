import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');

describe('reduced motion on the canvas', () => {
  it('owns one media-query helper in the view layer', () => {
    const atmosphere = read('../src/view/atmosphere.ts');
    expect(atmosphere).toContain('export function prefersReducedMotion()');
    expect(atmosphere).toContain("'(prefers-reduced-motion: reduce)'");
  });

  it('still enemy idle breathing under reduced motion', () => {
    const actor = read('../src/view/ActorView.ts');
    expect(actor).toContain('prefersReducedMotion()');
    const calm = actor.indexOf('const calm =');
    expect(calm).toBeGreaterThanOrEqual(0);
    const start = actor.indexOf('const breathe =', calm);
    const body = actor.slice(start, start + 180);
    expect(body).toContain('prefersReducedMotion()');
  });

  it('still the darkness pulse under reduced motion', () => {
    const renderer = read('../src/view/Renderer.ts');
    expect(renderer).toContain('prefersReducedMotion()');
    const start = renderer.indexOf('const pulse =');
    const body = renderer.slice(start, start + 120);
    expect(body).toContain('prefersReducedMotion()');
  });
});
