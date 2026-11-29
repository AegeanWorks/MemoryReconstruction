import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ARMOR_LOOKS, CAPE_LOOKS, recolorArmorAndCape } from '../src/view/gearLook';

const root = join(__dirname, '..');
const art = readFileSync(join(root, 'scripts/generate_art_assets.py'), 'utf8');
const icons = readFileSync(join(root, 'scripts/generate_relic_icons.py'), 'utf8');
const playerBody = art.slice(art.indexOf('def player_frame('), art.indexOf('# Enemies', art.indexOf('def player_frame(')));
const iconMain = icons.slice(icons.indexOf('def main()'));

function rgbToHue(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const d = max - min;
  if (d === 0) return -1;
  const sector = max === r / 255 ? ((g / 255 - b / 255) / d) % 6 : max === g / 255 ? (b / 255 - r / 255) / d + 2 : (r / 255 - g / 255) / d + 4;
  return (sector * 60 + 360) % 360;
}

function hsv(h: number, s: number, v: number): [number, number, number] {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  const [r, g, b] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h / 60) % 6];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

describe('complete finishing pass and independent gear recolours', () => {
  it('bevels the twelve player stance sheets', () => {
    expect(playerBody).toContain('rim_light(');
    expect(playerBody).toContain('bevel_light(');
  });

  it('bevels all twenty-eight relic icons before writing them', () => {
    expect(icons).toContain('    bevel_light,');
    expect(iconMain.indexOf('bevel_light(')).toBeLessThan(iconMain.indexOf('save_cell('));
  });

  it('keeps a crystal-mail robe from being repainted by a worn cape', () => {
    // Robe blue (hue 230) and cloak cyan (hue 190) are independent source bands.
    const data = new Uint8ClampedArray([...hsv(230, 0.7, 0.85), 255, ...hsv(190, 0.7, 0.85), 255]);
    recolorArmorAndCape(data, ARMOR_LOOKS.crystal_mail, CAPE_LOOKS.tidecloak, 2);
    const robe = rgbToHue(data[0], data[1], data[2]);
    const cape = rgbToHue(data[4], data[5], data[6]);
    expect(robe, 'robe hue was overwritten by the cape pass').toBeCloseTo(197.5, -0.7);
    expect(cape, 'cloak hue').toBeCloseTo(215.2, -0.7);
  });
});
