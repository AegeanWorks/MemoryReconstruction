import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const grid = read('../src/ui/InventoryGrid.ts');
const css = read('../src/ui/ui.css');
const actor = read('../src/view/ActorView.ts');
const gear = actor.slice(actor.indexOf('private syncGear('), actor.indexOf('/** A worn weapon relic'));

function rule(selector: string): string {
  const start = css.indexOf(selector + ' {');
  expect(start, `missing ${selector}`).toBeGreaterThanOrEqual(0);
  const open = css.indexOf('{', start);
  return css.slice(open + 1, css.indexOf('}', open));
}

describe('doll, settings and overlay alignment', () => {
  it('tags the doll blade with the live stance', () => {
    expect(grid).toContain('blade.dataset.stance = player.weapon');
    expect(rule(".doll-weapon[data-stance='spear']")).toContain('top:');
    expect(rule(".doll-weapon[data-stance='greatsword']")).toContain('top:');
  });

  it('gives the difficulty hint the same wide column as the toggles', () => {
    expect(rule(".setting:has(.setting-options) .setting-hint")).toContain('grid-column: 2 / -1');
  });

  it('sews the trinket orb to the body lean, squash and swing', () => {
    const orb = gear.slice(gear.indexOf('const orb = this.trinketOrb;'));
    expect(orb).toContain('body.x');
    expect(orb).toContain('body.y');
    expect(orb).toMatch(/orb\.rotation = body\.rotation/);
  });
});
