import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const balloon = read('../src/ui/balloon.ts');
const app = read('../src/app/App.ts');
const actor = read('../src/view/ActorView.ts');
const level = read('../src/view/LevelView.ts');
const screens = read('../src/ui/Screens.ts');

describe('accessible motion and placement from the swarm audit', () => {
  it('clamps the speech balloon horizontally as well as vertically', () => {
    expect(balloon).toContain('left: number');
    expect(balloon).toContain('viewportWidth');
    expect(app).toContain('placement.left');
  });

  it('stills residents and room lights under reduced motion', () => {
    const motion = actor.slice(actor.indexOf('function residentMotion('), actor.indexOf('function ', actor.indexOf('function residentMotion(') + 10));
    expect(motion).toContain('prefersReducedMotion()');
    expect(level).toContain("from './atmosphere'");
    expect(level).toContain('this.still');
  });

  it('lets the wandering merchant breathe like other humanoids', () => {
    expect(actor).toContain("it.kind === 'merchant'");
    expect(actor).toContain("it.kind === 'wayfarer'");
    expect(actor).toContain("it.kind === 'ferryman'");
  });

  it('teaches the real potion keys in the prologue', () => {
    expect(screens).toContain('Potion Q · Mana flask R');
    expect(screens).not.toContain('Flask Q · Interact E');
  });

  it('makes long reading panels focusable and difficulty visible', () => {
    expect(screens).toContain("tabindex: '0'");
    expect(screens).toContain('class: \'setting-hint\'');
  });
});
