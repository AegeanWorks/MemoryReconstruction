import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createRun, restoreRun } from '../src/sim/run';
import { frameAlpha, maskIoU } from './helpers/png-alpha';

const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');
const effects = read('src/view/Effects.ts');
const css = read('src/ui/ui.css');

describe('wave twenty two sim report fixes', () => {
  it('never pushes a vault relic past the bag capacity', () => {
    const hub = read('src/sim/hub.ts');
    expect(hub).toContain('const canWear = !p.equipment[def.slot] && weaponAllows(def, p.weapon);');
    expect(hub).toContain('if (!canWear && p.inventory.length >= INVENTORY_SLOTS) continue;');
  });

  it('coerces the saved attack combo state', () => {
    const run = JSON.parse(JSON.stringify(createRun(1, [])));
    run.player.combo = 1.5;
    run.player.comboWindow = 1;
    run.player.swingTime = 'bad';
    const restored = restoreRun(run)!;
    expect(Number.isInteger(restored.player.combo)).toBe(true);
    expect(restored.player.combo).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(restored.player.swingTime)).toBe(true);
    expect(Number.isFinite(restored.player.comboWindow)).toBe(true);
  });

  it('gives the Forgotten its own guardian silhouette', () => {
    const generator = read('scripts/generate_art_assets.py');
    const sig = generator.slice(
      generator.indexOf('GUARDIAN_SIGNATURES'),
      generator.indexOf('BIOME_ART')
    );
    expect(sig).toContain('"forgotten":');
    const dir = join(__dirname, '../assets/sprites/enemies');
    const boss = frameAlpha(join(dir, 'forgotten.png'), 192, 0, 0);
    const half = new Uint8Array(96 * 96);
    for (let y = 0; y < 96; y++)
      for (let x = 0; x < 96; x++) half[y * 96 + x] = boss[y * 2 * 192 + x * 2];
    const mob = frameAlpha(join(dir, 'slagGolem.png'), 96, 0, 0);
    expect(maskIoU(half, mob)).toBeLessThan(0.9);
  });

  it('bursts supply pickups in their own colours', () => {
    const block = effects.slice(
      effects.indexOf("case 'pickup':"),
      effects.indexOf("case 'fragmentFound':")
    );
    expect(block).toContain("e.kind === 'health'");
    expect(block).toContain("e.kind === 'potion'");
    expect(block).toContain('0xff5a6a');
    expect(block).toContain('0xffe08a');
  });

  it('tints the relic ring and label by rarity', () => {
    const block = effects.slice(
      effects.indexOf("case 'equipment':"),
      effects.indexOf("case 'hazardBurst':")
    );
    expect(block).not.toContain('0xffd98a');
    expect(block).toContain('rarityColor');
  });

  it('coerces transient physics and i-frame state on load', () => {
    const run = JSON.parse(JSON.stringify(createRun(1, [])));
    run.player.knockX = 'x';
    run.player.knockY = null;
    run.player.dashTime = 'bad';
    run.player.invulnerable = {};
    run.player.hurtFlash = Number.NaN;
    const restored = restoreRun(run)!;
    for (const k of ['knockX', 'knockY', 'dashTime', 'invulnerable', 'hurtFlash'] as const)
      expect(Number.isFinite(restored.player[k]), k).toBe(true);
  });

  it('removes hidden boss and prompt text from the a11y tree', () => {
    for (const selector of ['.boss-bar.hidden', '.prompt.hidden']) {
      const start = css.indexOf(selector + ' {');
      const block = css.slice(start, css.indexOf('}', start));
      expect(block, selector).toMatch(/visibility:\s*hidden|display:\s*none/);
    }
  });
});
