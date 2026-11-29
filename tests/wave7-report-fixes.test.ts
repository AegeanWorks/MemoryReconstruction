import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAPE_LOOKS, recolorCapePixels } from '../src/view/gearLook';

const css = readFileSync(join(__dirname, '../src/ui/ui.css'), 'utf8');
const actor = readFileSync(join(__dirname, '../src/view/ActorView.ts'), 'utf8');
const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');

function hue(r: number, g: number, b: number): number {
  const mx = Math.max(r, g, b);
  const d = mx - Math.min(r, g, b);
  if (d === 0) return 0;
  const s = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (s * 60 + 360) % 360;
}

describe('wave seven item report fixes', () => {
  it('dyes the upper cloak rows without touching the eyes', () => {
    const data = new Uint8ClampedArray(64 * 64 * 4);
    const put = (x: number, y: number, rgb: number[]): void => data.set(rgb, (y * 64 + x) * 4);
    put(12, 24, [28, 56, 56, 255]);
    put(36, 20, [73, 185, 212, 255]);
    recolorCapePixels(data, CAPE_LOOKS.ember_drape, 64);
    const cloak = Array.from(data.slice((24 * 64 + 12) * 4, (24 * 64 + 12) * 4 + 3));
    const eye = Array.from(data.slice((20 * 64 + 36) * 4, (20 * 64 + 36) * 4 + 3));
    const diff = Math.abs(hue(cloak[0], cloak[1], cloak[2]) - CAPE_LOOKS.ember_drape.hue);
    expect(Math.min(diff, 360 - diff)).toBeLessThan(30);
    expect(eye).toEqual([73, 185, 212]);
  });

  it('sets the greatsword doll icon above the sword icon', () => {
    const top = (stance: string): number => {
      const start = css.indexOf(`.doll-weapon[data-stance='${stance}']`);
      const body = css.slice(start, css.indexOf('}', start));
      return parseFloat(body.match(/top:\s*([\d.]+)%/)![1]);
    };
    expect(top('greatsword')).toBeLessThan(top('sword'));
  });

  it('holds the elite crown steady under reduced motion', () => {
    const crown = actor.slice(
      actor.indexOf('private drawEliteCrown('),
      actor.indexOf('private drawEliteAura(')
    );
    expect(crown).toContain('prefersReducedMotion()');
  });

  it('holds the windup flash steady under reduced motion', () => {
    const flash = actor.slice(
      actor.indexOf('a.flash.tint = windup'),
      actor.indexOf('a.body.alpha =', actor.indexOf('a.flash.tint = windup'))
    );
    expect(flash).toContain('prefersReducedMotion()');
  });

  it('teaches stance-accurate combos in the Controls panel', () => {
    expect(screens).not.toContain('a three-hit combo');
    expect(screens).toContain('WEAPONS.map((weapon) => weapon.steps.length)');
  });

  it('does not promise relics from ordinary guardians', () => {
    expect(screens).not.toContain('bosses leave relics');
    expect(screens).toContain('the echo trials leave relics');
  });
});
