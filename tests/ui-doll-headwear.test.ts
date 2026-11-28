import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import equipmentJson from '../src/data/equipment.json';
import { HEAD_LOOKS } from '../src/view/gearLook';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const grid = read('../src/ui/InventoryGrid.ts');
const css = read('../src/ui/ui.css');

const heads = (equipmentJson as { items: Array<{ id: string; slot: string }> }).items
  .filter((item) => item.slot === 'head')
  .map((item) => item.id);

describe('the paper doll wears the head piece', () => {
  it('draws the worn head look on the figure, not only in its slot box', () => {
    const hatAt = grid.indexOf("class: 'doll-headwear'");
    expect(hatAt).toBeGreaterThan(grid.indexOf('if (looks.head)'));
    expect(grid).toContain('hat.dataset.shape = looks.head.shape');
    expect(grid.slice(hatAt, hatAt + 400)).toContain('looks.head.color');
    expect(grid.slice(hatAt, hatAt + 400)).toContain('looks.head.trim');
    expect(grid.slice(hatAt, hatAt + 400)).toContain('figure.append(hat)');
  });

  it('gives every shipped head shape its own silhouette in the doll CSS', () => {
    const shapes = new Set(heads.map((id) => HEAD_LOOKS[id].shape));
    expect(shapes.size).toBeGreaterThan(0);
    expect(css).toContain('.doll-headwear');
    for (const shape of shapes) {
      expect(css, shape).toContain('.doll-headwear[data-shape="' + shape + '"]');
    }
  });

  it('colours the silhouette from the relic look and keeps it out of drag targets', () => {
    const start = css.indexOf('.doll-headwear {');
    expect(start).toBeGreaterThan(-1);
    const block = css.slice(start, start + 900);
    expect(block).toContain('--hat:');
    expect(block).toContain('--hat-trim:');
    expect(block).toContain('pointer-events: none');
  });
});
