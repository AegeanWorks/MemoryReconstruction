import { describe, expect, it } from 'vitest';
import equipmentJson from '../src/data/equipment.json';
import {
  ARMOR_LOOKS,
  CAPE_LOOKS,
  HEAD_LOOKS,
  TRINKET_LOOKS,
  WEAPON_LOOKS,
  gearLooks,
  recolorCapePixels,
  recolorPixels,
  type ArmorLook,
} from '../src/view/gearLook';
const items = (equipmentJson as { items: Array<{ id: string; slot: string }> }).items;
const rgba = (r: number, g: number, b: number, a = 255): Uint8ClampedArray =>
  new Uint8ClampedArray([r, g, b, a]);
function hueOf(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}
function recolored(pixel: Uint8ClampedArray, look: ArmorLook): Uint8ClampedArray {
  const copy = new Uint8ClampedArray(pixel);
  recolorPixels(copy, look);
  return copy;
}
describe('every worn relic has a look', () => {
  it('gives each armor in equipment.json a palette', () => {
    for (const item of items.filter((i) => i.slot === 'armor')) {
      expect(ARMOR_LOOKS[item.id], `armor ${item.id} has no look`).toBeDefined();
    }
  });
  it('gives each trinket in equipment.json an orb', () => {
    for (const item of items.filter((i) => i.slot === 'trinket')) {
      expect(TRINKET_LOOKS[item.id], `trinket ${item.id} has no look`).toBeDefined();
    }
  });
  it('gives each head piece in equipment.json a silhouette', () => {
    // The README promises "a worn head piece draws its own silhouette above the
    // head". Armor, trinkets and capes each had this guard; head pieces did not,
    // so a new head relic would render nothing with every test still green.
    for (const item of items.filter((i) => i.slot === 'head')) {
      expect(HEAD_LOOKS[item.id], `head piece ${item.id} has no silhouette`).toBeDefined();
    }
  });
  it('has no look for a relic that does not exist', () => {
    const ids = new Set(items.map((i) => i.id));
    for (const id of [
      ...Object.keys(ARMOR_LOOKS),
      ...Object.keys(TRINKET_LOOKS),
      ...Object.keys(HEAD_LOOKS),
      ...Object.keys(CAPE_LOOKS),
    ]) {
      expect(ids.has(id), `${id} is not in equipment.json`).toBe(true);
    }
  });
  it('keeps every armor visibly different from the others on the robe colour', () => {
    const robe = rgba(52, 62, 108);
    const seen: Array<{ id: string; c: Uint8ClampedArray }> = [];
    for (const [id, look] of Object.entries(ARMOR_LOOKS)) {
      const c = recolored(robe, look);
      for (const other of seen) {
        const dist = Math.hypot(c[0] - other.c[0], c[1] - other.c[1], c[2] - other.c[2]);
        expect(dist, `${id} looks like ${other.id}`).toBeGreaterThan(40);
      }
      seen.push({ id, c });
    }
  });
});
describe('recolorPixels', () => {
  const void_ = ARMOR_LOOKS.void_shroud;
  it('moves the robe blue to the armor hue', () => {
    const [r, g, b] = recolored(rgba(52, 62, 108), void_);
    expect(Math.abs(hueOf(r, g, b) - void_.hue)).toBeLessThan(25);
  });
  it('leaves skin, gold, white, the cyan cape and the dark outline alone', () => {
    for (const px of [
      [173, 132, 105],
      [255, 217, 138],
      [255, 255, 255],
      [73, 185, 212],
      [10, 11, 22],
    ]) {
      expect([...recolored(rgba(px[0], px[1], px[2]), void_)]).toEqual([px[0], px[1], px[2], 255]);
    }
  });
  it('never changes the alpha channel and skips transparent pixels', () => {
    expect(recolored(rgba(52, 62, 108, 128), void_)[3]).toBe(128);
    expect([...recolored(rgba(52, 62, 108, 0), void_)]).toEqual([52, 62, 108, 0]);
  });
  it('keeps the shading: a lighter robe pixel stays lighter than a darker one', () => {
    const light = recolored(rgba(86, 104, 166), void_);
    const dark = recolored(rgba(31, 36, 66), void_);
    expect(light[0] + light[1] + light[2]).toBeGreaterThan(dark[0] + dark[1] + dark[2]);
  });
  it('recolours every pixel of a multi-pixel buffer', () => {
    const buf = new Uint8ClampedArray([52, 62, 108, 255, 52, 62, 108, 255]);
    recolorPixels(buf, void_);
    expect([...buf.slice(0, 4)]).toEqual([...buf.slice(4, 8)]);
    expect([...buf.slice(0, 3)]).not.toEqual([52, 62, 108]);
  });
});
describe('recolorCapePixels', () => {
  const ember = CAPE_LOOKS.ember_drape;
  const recoloredCape = (pixel: Uint8ClampedArray): Uint8ClampedArray => {
    const copy = new Uint8ClampedArray(pixel);
    recolorCapePixels(copy, ember);
    return copy;
  };

  it('moves the cloak cyan to the cape hue', () => {
    const [r, g, b] = recoloredCape(rgba(73, 185, 212));
    expect(Math.abs(hueOf(r, g, b) - ember.hue)).toBeLessThan(25);
  });

  it('leaves the robe, skin, gold and outline alone', () => {
    for (const px of [
      [52, 62, 108],
      [173, 132, 105],
      [255, 217, 138],
      [10, 11, 22],
    ]) {
      expect([...recoloredCape(rgba(px[0], px[1], px[2]))]).toEqual([px[0], px[1], px[2], 255]);
    }
  });

  it('composes with the robe pass so armor and cape keep separate colours', () => {
    const buf = new Uint8ClampedArray([52, 62, 108, 255, 73, 185, 212, 255]);
    recolorPixels(buf, ARMOR_LOOKS.void_shroud);
    recolorCapePixels(buf, ember);
    expect(Math.abs(hueOf(buf[0], buf[1], buf[2]) - ARMOR_LOOKS.void_shroud.hue)).toBeLessThan(25);
    expect(Math.abs(hueOf(buf[4], buf[5], buf[6]) - ember.hue)).toBeLessThan(25);
  });

  it('keeps alpha and skips transparent pixels', () => {
    expect(recoloredCape(rgba(73, 185, 212, 128))[3]).toBe(128);
    expect([...recoloredCape(rgba(73, 185, 212, 0))]).toEqual([73, 185, 212, 0]);
  });
});

describe('gearLooks', () => {
  const empty = { weapon: null, armor: null, trinket: null, head: null, cape: null };
  it('reports nothing for an unarmoured wanderer', () => {
    expect(gearLooks(empty)).toEqual({
      weaponId: null,
      weapon: null,
      armorId: null,
      armor: null,
      trinketId: null,
      trinket: null,
      capeId: null,
      cape: null,
      headId: null,
      head: null,
      maxRank: 0,
      sparkle: { stars: 0, size: 6 },
    });
  });
  it('gives every weapon relic a look and reports the worn one', () => {
    const ids = equipmentJson.items.filter((i) => i.slot === 'weapon').map((i) => i.id);
    for (const id of ids) expect(WEAPON_LOOKS[id], id).toBeDefined();
    const looks = gearLooks({
      ...empty,
      weapon: { uid: 9, defId: 'ember_core' },
    });
    expect(looks.weaponId).toBe('ember_core');
    expect(looks.weapon).toBe(WEAPON_LOOKS.ember_core);
    expect(gearLooks({ ...empty, weapon: { uid: 10, defId: 'mystery' } }).weapon).toBeNull();
  });

  it('reports the worn armor and trinket', () => {
    const looks = gearLooks({
      weapon: null,
      armor: { uid: 1, defId: 'crystal_mail' },
      trinket: { uid: 2, defId: 'sun_core' },
      head: null,
      cape: null,
    });
    expect(looks.armorId).toBe('crystal_mail');
    expect(looks.armor).toBe(ARMOR_LOOKS.crystal_mail);
    expect(looks.trinketId).toBe('sun_core');
    expect(looks.trinket).toBe(TRINKET_LOOKS.sun_core);
  });
  it('ignores a relic id it has no look for instead of throwing', () => {
    const looks = gearLooks({
      weapon: null,
      armor: { uid: 1, defId: 'mystery' },
      trinket: null,
      head: null,
      cape: null,
    });
    expect(looks.armor).toBeNull();
    expect(looks.armorId).toBeNull();
  });
});
