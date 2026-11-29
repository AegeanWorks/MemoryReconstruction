import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const doll = read('../src/ui/dollArt.ts');
const actor = read('../src/view/ActorView.ts');
const gear = actor.slice(actor.indexOf('private syncGear('), actor.indexOf('/** A worn weapon relic'));

describe('gear renderers stay in agreement', () => {
  it('gives the paper doll the same single-snapshot recolour as the walker', () => {
    expect(doll).toContain('recolorArmorAndCape(data.data, armor, cape, ctx.canvas.width)');
    expect(doll).not.toContain('recolorCapePixels(');
  });

  it('sews the headwear overlay to the body swing offset', () => {
    expect(gear).toContain('this.weaponG.position.set(body.x, body.y)');
    expect(gear).toMatch(/this\.headwearG\.position\.set\(body\.x, body\.y/);
  });
});
