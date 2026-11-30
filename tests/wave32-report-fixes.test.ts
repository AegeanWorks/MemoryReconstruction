import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { frameAlpha } from './helpers/png-alpha';

const grid = readFileSync(join(__dirname, '../src/ui/InventoryGrid.ts'), 'utf8');
const sheets = readFileSync(join(__dirname, '../src/view/sheets.ts'), 'utf8');
const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');

describe('wave thirty two report fixes', () => {
  it('only enters the grid once on an arrow key from outside', () => {
    const start = grid.indexOf('function wireKeys(');
    const block = grid.slice(start, start + 700);
    expect(block).toContain('boxes[0].box.focus();\n      return;');
  });

  it('tags the doll blade with the normalized stance', () => {
    expect(grid).toContain('blade.dataset.stance = stance;');
  });

  it('keeps the bone tyrant attack frames inside their cell', () => {
    const path = join(__dirname, '../assets/sprites/enemies/boneTyrant.png');
    for (const col of [2, 3]) {
      const mask = frameAlpha(path, 192, 2, col);
      let rightmost = -1;
      for (let y = 0; y < 192; y++)
        for (let x = 0; x < 192; x++)
          if (mask[y * 192 + x] > 128) rightmost = Math.max(rightmost, x);
      expect(rightmost).toBeLessThanOrEqual(189);
    }
  });

  it('uses the held stance for the mirror death pose', () => {
    expect(sheets).not.toContain('death: player.death,');
  });

  it('attaches each Screens doc comment to the declaration it describes', () => {
    const pairs: [string, string][] = [
      ['The checkpoint bank stores relic kinds', 'export function relicKinds'],
      [
        'Choose the long-term element that colours every expedition.',
        'export function aspectScreen(',
      ],
      ['Explains how many vault relics stay at home', 'export function homeStayNote('],
      ['A full bag still has room on an empty worn slot', 'export function bagFullNote('],
      ['Relics carried and worn, with click-to-equip rows', 'export function inventoryScreen('],
      ['What the picked box holds, with its actions', 'function relicDetail('],
      ['The quest section: every task, its giver', 'export function questLogScreen('],
    ];
    for (const [comment, decl] of pairs) {
      const i = screens.indexOf(comment);
      expect(i).toBeGreaterThanOrEqual(0);
      const close = screens.indexOf('*/', i);
      expect(
        screens
          .slice(close + 2)
          .trimStart()
          .startsWith(decl)
      ).toBe(true);
    }
  });

  it('gates place-named lore on the section after its floor', () => {
    const src = readFileSync(join(__dirname, '../src/sim/quests.ts'), 'utf8');
    const places: [string, number][] = [
      ['Past the foundry', 6],
      ['The spire drills', 14],
      ['The Gilded Reliquary', 21],
      ['The Salt Orchard', 22],
    ];
    for (const [needle, floor] of places) {
      const i = src.indexOf(needle);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(src.slice(i, i + 320)).toContain('minDepth: ' + (floor + 1));
    }
  });
});
