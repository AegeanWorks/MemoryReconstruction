import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gearLooks } from '../src/view/gearLook';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const screens = read('../src/ui/Screens.ts');
const css = read('../src/ui/ui.css');
const actor = read('../src/view/ActorView.ts');
const grid = read('../src/ui/InventoryGrid.ts');
const empty = { weapon: null, armor: null, trinket: null, head: null, cape: null };

describe('stance-aware gear looks', () => {
  it('drops a stance-locked relic when its stance is not held', () => {
    const equipment = { ...empty, armor: { uid: 1, defId: 'colossus_plate' } };
    expect(gearLooks(equipment, 'sword').armor).toBeNull();
    expect(gearLooks(equipment, 'greatsword').armorId).toBe('colossus_plate');
    const trinket = { ...empty, trinket: { uid: 2, defId: 'storm_dial' } };
    expect(gearLooks(trinket, 'sword').trinket).toBeNull();
    expect(gearLooks(trinket, 'spear').trinketId).toBe('storm_dial');
  });

  it('passes the held stance from both renderers', () => {
    expect(actor).toContain('gearLooks(p.equipment, p.weapon)');
    expect(grid).toContain('gearLooks(player.equipment, player.weapon)');
  });
});

describe('Sanctuary backdrop and restoration label', () => {
  it('uses a base-relative backdrop URL', () => {
    expect(css).not.toContain("url('/sprites/");
    expect(css).toContain('var(--sanctuary-bg');
    expect(screens).toContain("assetUrl('sprites/backgrounds/sanctuary.png')");
  });
  it('announces a fully restored structure as finished, not restorable', () => {
    expect(screens).toContain("'fully restored'");
    expect(screens).toContain('Masterwork done');
  });
});
