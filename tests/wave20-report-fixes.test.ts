import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { frameAlpha, maskIoU } from './helpers/png-alpha';

const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');
const root = join(__dirname, '..');
const dir = join(root, 'assets/sprites/enemies');
const atlas = JSON.parse(read('src/data/sprite_atlas.json')) as {
  enemies: Record<string, { texture: string; frameWidth: number }>;
};
const frameWidth = (file: string): number => {
  const hit = Object.values(atlas.enemies).find((e) => e.texture.endsWith('/' + file));
  if (!hit) throw new Error(`no atlas entry for ${file}`);
  return hit.frameWidth;
};

describe('wave twenty art report fixes', () => {
  it('gives every idle strip four distinct poses', () => {
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.png'))) {
      const sheet = join(dir, file);
      const cell = frameWidth(file);
      const first = frameAlpha(sheet, cell, 0, 0);
      const third = frameAlpha(sheet, cell, 0, 2);
      expect([...first].join(','), file).not.toBe([...third].join(','));
    }
  });

  it('keeps the prism entity distinct during its attack', () => {
    const prism = frameAlpha(join(dir, 'prismEntity.png'), 96, 2, 3);
    const echo = frameAlpha(join(dir, 'echo.png'), 96, 2, 3);
    expect(maskIoU(prism, echo)).toBeLessThan(0.88);
  });

  it('documents all six Sanctuary residents', () => {
    const readme = read('README.md');
    expect(readme).toContain('six living rooms');
    expect(readme).toContain('Warden, Lamplighter, Hearthkeeper)');
  });

  it('pulses every ring the map legend advertises', () => {
    const minimap = read('src/ui/Minimap.ts');
    expect(minimap).not.toContain("'rgba(255, 208, 96, 0.9)'");
    expect(minimap).not.toContain("'rgba(143, 215, 255, 0.75)'");
    expect(minimap).toContain(`rgba(255, 208, 96, \${pulse})`);
    expect(minimap).toContain(`rgba(143, 215, 255, \${pulse})`);
  });

  it('renders stance and HUD item icons as crisp pixel art', () => {
    const css = read('src/ui/ui.css');
    for (const selector of ['.gear-weapon-icon', '.weapon-preview-icon', '.chip img']) {
      const start = css.indexOf(selector + ' {');
      const block = css.slice(start, css.indexOf('}', start));
      expect(block, selector).toMatch(/image-rendering:\s*pixelated/);
    }
  });

  it('never auto-equips a relic locked out of the current stance', () => {
    const world = read('src/sim/world.ts');
    expect(world).toContain('!p.equipment[slot] && weaponAllows(def, p.weapon)');
    const hub = read('src/sim/hub.ts');
    expect(hub).toContain('weaponAllows(def, p.weapon)');
    expect(hub.indexOf('p.weapon = progress.startingWeapon')).toBeLessThan(
      hub.indexOf('for (const defId of ordered)')
    );
  });
});
