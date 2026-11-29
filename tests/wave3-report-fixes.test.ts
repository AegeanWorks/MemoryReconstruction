import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAPE_LOOKS, recolorCapePixels } from '../src/view/gearLook';

const read = (path: string): string => readFileSync(join(__dirname, '..', path), 'utf8');
const generator = read('scripts/generate_art_assets.py');
const screens = read('src/ui/Screens.ts');
const css = read('src/ui/ui.css');

describe('wave three report fixes', () => {
  it('does not overpaint slug and mechanical beasts with the wildling rig', () => {
    const beast = generator.slice(generator.indexOf('def _beast('), generator.indexOf('def _duelist('));
    expect(beast).toContain('elif not style.get("slug") and not style.get("mechanical"):');
  });

  it('drops the petal staff when the siren calls lightning', () => {
    const witch = generator.slice(generator.indexOf('def _witch('), generator.indexOf('def _tyrant('));
    expect(witch).toMatch(/if not style\.get\("siren"\):[\s\S]{0,420}blossom/);
  });

  it('never tints the walker eyes with a worn cape', () => {
    const data = new Uint8ClampedArray(64 * 64 * 4);
    const put = (row: number, rgb: number[]): void => {
      data.set(rgb, (row * 64 + 30) * 4);
    };
    put(20, [150, 247, 255, 255]);
    put(35, [111, 231, 255, 255]);
    recolorCapePixels(data, CAPE_LOOKS.ember_drape, 64);
    expect([...data.slice(20 * 64 * 4 + 30 * 4, 20 * 64 * 4 + 30 * 4 + 3)]).toEqual([150, 247, 255]);
    expect([...data.slice(35 * 64 * 4 + 30 * 4, 35 * 64 * 4 + 30 * 4 + 3)]).not.toEqual([111, 231, 255]);
  });

  it('lets the walker replay their first recorded expedition', () => {
    expect(screens).toContain('meta.runHistory.length > 0');
    expect(screens).not.toContain('meta.runHistory.length > 1');
  });

  it('tightens the real station grid on short windows', () => {
    const media = css.slice(css.indexOf('@media (max-height: 720px)'));
    expect(media.slice(0, 700)).toMatch(/\.station-row\s*\{[^}]*gap:\s*6px/);
  });

  it('states dash recharge in seconds in relic descriptions', () => {
    const items = JSON.parse(read('src/data/equipment.json')) as {
      items: Array<{ id: string; description: string; mods: Record<string, number> }>;
    };
    for (const item of items.items.filter((i) => i.mods?.dashRecharge !== undefined))
      expect(item.description, item.id).not.toMatch(/\d+% faster/);
  });
});
