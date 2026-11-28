import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const look = read('../src/view/gearLook.ts');
const actor = read('../src/view/ActorView.ts');
const grid = read('../src/ui/InventoryGrid.ts');
const css = read('../src/ui/ui.css');

describe('worn weapon relics are visible', () => {
  it('gives every weapon relic a look and reports it through gearLooks', () => {
    expect(look).toContain('export const WEAPON_LOOKS');
    expect(look).toContain('weaponId: string | null;');
    expect(look).toContain('weapon: WeaponLook | null;');
  });

  it('draws the held weapon relic on the walker', () => {
    expect(actor).toContain('drawWeaponRelic');
    expect(actor).toContain('looks.weapon');
    expect(actor).toContain('weaponG');
  });

  it('shows the relic icon on the paper doll', () => {
    expect(grid).toContain("class: 'doll-weapon'");
    expect(grid).toContain('relicIconUrl(looks.weaponId!');
    expect(css).toContain('.doll-weapon');
  });
});
