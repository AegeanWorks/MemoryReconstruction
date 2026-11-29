import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
const menu = screens.slice(screens.indexOf('export function sanctuaryMenuScreen'), screens.indexOf('export function ', screens.indexOf('export function sanctuaryMenuScreen') + 10));

describe('resident room menu', () => {
  it('uses the authored room line instead of generic copy', () => {
    expect(menu).toContain('SANCTUARY_BUILDINGS.find');
    expect(menu).toContain('blurb');
    expect(menu).toContain("b.name === opts.buildingName");
  });
  it('names the destination consistently with other menus', () => {
    expect(menu).toContain("button('Title Screen', opts.onTitle)");
  });
});
