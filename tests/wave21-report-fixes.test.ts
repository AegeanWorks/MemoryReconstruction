import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { frameAlpha } from './helpers/png-alpha';

const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');
const atlas = JSON.parse(read('src/data/sprite_atlas.json')) as {
  enemies: Record<string, { texture: string; frameWidth: number }>;
};
const dir = join(__dirname, '../assets/sprites/enemies');
const css = read('src/ui/ui.css');
const grid = read('src/ui/InventoryGrid.ts');
const minimap = read('src/ui/Minimap.ts');
const hud = read('src/ui/Hud.ts');

describe('wave twenty one art report fixes', () => {
  it('gives every walk strip four distinct poses', () => {
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.png'))) {
      const entry = Object.values(atlas.enemies).find((e) => e.texture.endsWith('/' + file));
      expect(entry, file).toBeDefined();
      const sheet = join(dir, file);
      const first = frameAlpha(sheet, entry!.frameWidth, 1, 0);
      const third = frameAlpha(sheet, entry!.frameWidth, 1, 2);
      expect([...first].join(','), file).not.toBe([...third].join(','));
    }
  });

  it('uses the atlas frame width in the idle distinctness guard', () => {
    const source = read('tests/wave20-report-fixes.test.ts');
    expect(source).toContain('frameWidth(file)');
    expect(source).not.toMatch(/frameAlpha\(sheet, 96, 0,/);
  });

  it('matches the doll orb pulse amplitude to the wanderer', () => {
    const pulse = css.slice(
      css.indexOf('@keyframes doll-orb-pulse'),
      css.indexOf('@keyframes doll-orb {')
    );
    expect(pulse).toContain('scale: 0.88');
    expect(pulse).toContain('scale: 1.12');
  });

  it('dims stance-dark relics in their slot boxes', () => {
    expect(grid).toContain('weaponAllows(');
    expect(grid).toContain('inactive');
    expect(css).toContain('.relic-box.inactive');
  });

  it('treats an unvisited merchant as an unclaimed stop', () => {
    expect(minimap).toMatch(/it\.kind === 'fountain' \|\|[\s\S]{0,40}it\.kind === 'merchant'/);
  });

  it('marks the third authored boss phase on the bar', () => {
    expect(hud).toContain("'--phase-3'");
    expect(css).toContain('.boss-bar .bar .phase-tick');
  });
});
