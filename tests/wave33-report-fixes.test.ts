import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultMeta } from '../src/save/SaveStore';
import { reliquaryScreen, vaultCarryPlan } from '../src/ui/Screens';
import { frameAlpha } from './helpers/png-alpha';

const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');

describe('wave thirty three report fixes', () => {
  it('honors the starting stance in the vault carry plan', () => {
    const meta = defaultMeta();
    meta.vault = ['echo_dagger'];
    meta.startingWeapon = 'spear';
    expect(vaultCarryPlan(meta).get('echo_dagger')).toBe('bag');
    meta.startingWeapon = 'sword';
    expect(vaultCarryPlan(meta).get('echo_dagger')).toBe('worn');
  });

  it('discloses home-stay relics even with no attunement', () => {
    const src = read('src/ui/Screens.ts');
    const start = src.indexOf('export function reliquaryScreen(');
    const end = src.indexOf('export function ', start + 10);
    const block = src.slice(start, end);
    const noAttune = block.slice(block.indexOf('No relic is attuned'));
    expect(noAttune.slice(0, 260)).toContain('homeNote');
  });

  it('keeps the thunder brute horns inside the cell', () => {
    const path = join(__dirname, '../assets/sprites/enemies/thunderBrute.png');
    for (const [row, col] of [
      [0, 0],
      [2, 3],
    ]) {
      const mask = frameAlpha(path, 96, row, col);
      let rightmost = -1;
      for (let y = 0; y < 96; y++)
        for (let x = 0; x < 96; x++) if (mask[y * 96 + x] > 128) rightmost = Math.max(rightmost, x);
      expect(rightmost).toBeLessThanOrEqual(93);
    }
  });

  it('keeps warden attack silhouettes inside the cell', () => {
    for (const name of ['cinderWarden', 'ruinWarlord']) {
      const path = join(__dirname, '../assets/sprites/enemies/' + name + '.png');
      const mask = frameAlpha(path, 192, 2, 3);
      let rightmost = -1;
      for (let y = 0; y < 192; y++)
        for (let x = 0; x < 192; x++)
          if (mask[y * 192 + x] > 128) rightmost = Math.max(rightmost, x);
      expect(rightmost).toBeLessThanOrEqual(189);
    }
  });

  it('gates bloom and keeper lore on their one-based sections', () => {
    const src = read('src/sim/quests.ts');
    const places: [string, number][] = [
      ['Bloom petals', 14],
      ['Past the Keeper', 26],
    ];
    for (const [needle, expected] of places) {
      const i = src.indexOf(needle);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(src.slice(i, i + 320)).toContain('minDepth: ' + expected);
    }
  });

  it('matches the doll orb orbit to the wanderer scale', () => {
    const css = read('src/ui/ui.css');
    const block = css.slice(css.indexOf('@keyframes doll-orb'), css.indexOf('.relic-icon'));
    expect(block).toContain('translate(40px, 0px)');
    expect(block).toContain('translate(0px, 14px)');
    expect(block).toContain('translate(0px, -14px)');
    expect(block).not.toContain('translate(46px');
  });

  it('rests the stilled doll orb at the matching angle', () => {
    const css = read('src/ui/ui.css');
    expect(css).toContain('transform: translate(33px, 8px);');
    expect(css).not.toContain('transform: translate(38px, 9px);');
  });
});
