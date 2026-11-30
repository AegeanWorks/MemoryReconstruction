import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { frameAlpha } from './helpers/png-alpha';

const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');

describe('wave thirty one report fixes', () => {
  it('drops the keyboard-only status clause on touch', () => {
    const app = read('src/app/App.ts');
    expect(app).toContain('tap a relic to inspect it.');
    expect(app).toContain("matchMedia('(pointer: coarse)')");
  });

  it('lets arrow keys enter the grid when focus is outside it', () => {
    const grid = read('src/ui/InventoryGrid.ts');
    const start = grid.indexOf('function wireKeys(');
    const block = grid.slice(start, start + 700);
    expect(block).toContain('if (at < 0)');
    expect(block).toContain('boxes[0].box.focus()');
  });

  it('keeps the magma hound flame spike inside its cell', () => {
    const mask = frameAlpha(join(__dirname, '../assets/sprites/enemies/magmaHound.png'), 96, 0, 0);
    let rightmost = -1;
    for (let y = 0; y < 96; y++)
      for (let x = 0; x < 96; x++) if (mask[y * 96 + x] > 128) rightmost = Math.max(rightmost, x);
    expect(rightmost).toBeLessThanOrEqual(93);
  });

  it('gives the third boss phase its own flare', () => {
    const fx = read('src/view/Effects.ts');
    const block = fx.slice(fx.indexOf("case 'bossPhase':"), fx.indexOf("case 'lootSurge':"));
    expect(block).toContain('e.phase >= 3');
  });

  it('documents all five worn-slot boxes', () => {
    const grid = read('src/ui/InventoryGrid.ts');
    const header = grid.slice(0, grid.indexOf('*/'));
    expect(header).toContain('five');
    expect(header).not.toContain('three worn-slot boxes');
  });

  it('normalizes a legacy stance before building art URLs', () => {
    const grid = read('src/ui/InventoryGrid.ts');
    const screens = read('src/ui/Screens.ts');
    expect(grid).toContain('stanceArtId(');
    expect(screens).toContain('stanceArtId(');
  });
});
