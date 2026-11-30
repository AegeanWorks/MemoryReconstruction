import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { slotHeadline } from '../src/ui/SavesScreen';
import { commonSaleNote } from '../src/ui/Screens';
import { enemyDef } from '../src/sim/content';
import { ARMOR_LOOKS, CAPE_LOOKS, recolorCapePixels, recolorPixels } from '../src/view/gearLook';
import atlas from '../src/data/sprite_atlas.json';

describe('wave seventeen report fixes', () => {
  it('pluralises the career headline by count', () => {
    expect(
      slotHeadline({
        empty: false,
        hasRun: false,
        echoes: 1,
        restorations: 1,
        runs: 1,
        bestDepth: 1,
      } as any)
    ).toBe('1 echo · 1 restoration · 1 expedition · section 1');
  });

  it('pluralises the junk-sale status by count', () => {
    expect(commonSaleNote(1, 12)).toBe('Sold 1 common relic for 12 shards.');
    expect(commonSaleNote(2, 24)).toBe('Sold 2 common relics for 24 shards.');
  });

  it('fits every death strip inside the death linger', () => {
    for (const [id, def] of Object.entries(atlas.enemies)) {
      const death = def.animations.death;
      expect(death.frames / death.fps, id).toBeLessThanOrEqual(0.5);
    }
  });

  it('gives tinted borrowers a distinct display size', () => {
    for (const [a, b] of [
      ['quake_colossus', 'slag_golem'],
      ['brine_charger', 'brine_hulk'],
    ]) {
      const first = enemyDef(a);
      const second = enemyDef(b);
      const gap =
        Math.abs(first.displayHeight - second.displayHeight) /
        Math.max(first.displayHeight, second.displayHeight);
      expect(gap, `${a}/${b}`).toBeGreaterThanOrEqual(0.08);
    }
  });

  it('dyes pale cape highlights too', () => {
    const data = new Uint8ClampedArray(64 * 64 * 4);
    data.set([204, 250, 255, 255], (30 * 64 + 30) * 4);
    recolorCapePixels(data, CAPE_LOOKS.ember_drape, 64);
    expect([...data.slice((30 * 64 + 30) * 4, (30 * 64 + 30) * 4 + 3)]).not.toEqual([
      204, 250, 255,
    ]);
  });

  it('leaves the hood untouched but dyes robe pixels below it', () => {
    for (const look of Object.values(ARMOR_LOOKS)) {
      const data = new Uint8ClampedArray(64 * 64 * 4);
      for (let row = 7; row <= 17; row++) data.set([52, 62, 108, 255], (row * 64 + 30) * 4);
      for (let row = 26; row <= 29; row++) data.set([52, 62, 108, 255], (row * 64 + 30) * 4);
      recolorPixels(data, look, 64);
      for (let row = 7; row <= 17; row++)
        expect([...data.slice((row * 64 + 30) * 4, (row * 64 + 30) * 4 + 3)], `hood row ${row}`).toEqual([
          52, 62, 108,
        ]);
      expect([...data.slice((28 * 64 + 30) * 4, (28 * 64 + 30) * 4 + 3)]).not.toEqual([
        52, 62, 108,
      ]);
    }
  });
});
