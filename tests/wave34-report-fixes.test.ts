import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { frameAlpha } from './helpers/png-alpha';

const css = readFileSync(join(__dirname, '../src/ui/ui.css'), 'utf8');
const body = (sel: string): string => {
  const i = css.indexOf(sel + ' {');
  expect(i).toBeGreaterThanOrEqual(0);
  return css.slice(i, css.indexOf('}', i));
};
const px = (block: string, prop: string): number => {
  const m = new RegExp(prop + ':\\s*(-?\\d+)px').exec(block);
  return m ? Number(m[1]) : 0;
};

describe('wave thirty four report fixes', () => {
  it('keeps the rank badge off the relic icon', () => {
    const box = body('.relic-box');
    const icon = body('.relic-icon');
    const rank = body('.relic-rank');
    const boxSize = px(box, 'width');
    const iconSize = px(icon, 'width');
    const iconMin = (boxSize - iconSize) / 2;
    const iconMax = iconMin + iconSize;
    const rankRight = boxSize - px(rank, 'right');
    const rankLeft = rankRight - 12;
    const top = /top:\s*(\d+)px/.exec(rank);
    const rankHeight = px(rank, 'line-height') || 12;
    const rankTop = top ? Number(top[1]) : boxSize - px(rank, 'bottom') - rankHeight;
    const rankBottom = rankTop + rankHeight;
    const overlaps =
      rankLeft < iconMax && iconMin < rankRight && rankTop < iconMax && iconMin < rankBottom;
    expect(overlaps).toBe(false);
  });

  it('rasterizes every relic icon at an integer scale', () => {
    for (const sel of ['.doll-weapon', '.relic-icon', '.gear-icon']) {
      const size = px(body(sel), 'width');
      expect(size, sel).toBeGreaterThan(0);
      expect(64 % size, sel).toBe(0);
    }
  });

  it('keeps the choir hierophant halo inside its cell', () => {
    const path = join(__dirname, '../assets/sprites/enemies/choirHierophant.png');
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 4; col++) {
        const mask = frameAlpha(path, 192, row, col);
        let topPixel = 0;
        for (let x = 0; x < 192; x++) if (mask[x] > 128) topPixel++;
        expect(topPixel, 'choirHierophant ' + row + '/' + col).toBe(0);
      }
  });

  it('gates the first-name reveal on the finale section', () => {
    const src = readFileSync(join(__dirname, '../src/sim/quests.ts'), 'utf8');
    const i = src.indexOf('The first name is not in the index');
    expect(i).toBeGreaterThanOrEqual(0);
    expect(src.slice(i, i + 140)).toContain('minDepth: 27');
  });
});
