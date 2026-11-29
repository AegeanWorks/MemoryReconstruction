import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { weaponGlowLine } from '../src/view/gearLook';

const actor = readFileSync(join(__dirname, '../src/view/ActorView.ts'), 'utf8');
const gear = actor.slice(actor.indexOf('private syncGear('), actor.indexOf('/** Worn headwear'));

describe('worn weapon glow follows the held stance', () => {
  it('draws a distinct blade line for sword, spear and greatsword', () => {
    const sword = weaponGlowLine('sword');
    const spear = weaponGlowLine('spear');
    const great = weaponGlowLine('greatsword');
    expect(sword).not.toEqual(spear);
    expect(spear).not.toEqual(great);
    expect(Math.abs(spear[3] - spear[1])).toBeGreaterThan(Math.abs(sword[3] - sword[1]));
    expect(Math.abs(great[2] - great[0])).toBeGreaterThan(Math.abs(sword[2] - sword[0]));
    expect(weaponGlowLine('unknown')).toEqual(sword);
  });

  it('passes the live stance into the glow and mirrors the body transform', () => {
    expect(gear).toContain('this.drawWeaponRelic(p.action === \'dead\' ? null : looks.weapon, p.weapon)');
    expect(gear).toContain('weaponGlowLine(stance)');
    expect(gear).toContain('this.weaponG.rotation = body.rotation');
    expect(gear).toContain('this.weaponG.scale.set(sx, sy)');
  });
});
