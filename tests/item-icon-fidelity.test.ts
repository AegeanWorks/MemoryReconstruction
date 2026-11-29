import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import equipmentJson from '../src/data/equipment.json';
import relicColors from '../src/data/relic_colors.json';
import { TRINKET_LOOKS, WEAPON_LOOKS } from '../src/view/gearLook';

const root = join(__dirname, '..');
const colors = relicColors as Record<string, { hue: number }>;
const audit = JSON.parse(readFileSync(join(root, 'docs/qa/art-pass-audit.json'), 'utf8')) as Record<string, number>;
const items = (equipmentJson as { items: Array<{ id: string; slot: string }> }).items;

function rgbHue(value: number): number {
  const r = ((value >> 16) & 255) / 255;
  const g = ((value >> 8) & 255) / 255;
  const b = (value & 255) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return -1;
  const sector = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (sector * 60 + 360) % 360;
}

function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

describe('item icon fidelity', () => {
  it('colors the worn blade within 30 degrees of its icon', () => {
    for (const item of items.filter((i) => i.slot === 'weapon')) {
      const look = WEAPON_LOOKS[item.id];
      const distance = hueDistance(rgbHue(look.color), colors[item.id].hue);
      expect(distance, `${item.id}: blade ${rgbHue(look.color).toFixed(1)} vs icon ${colors[item.id].hue}`).toBeLessThanOrEqual(30);
    }
  });

  it('colors each orbiting trinket from its own icon', () => {
    for (const item of items.filter((i) => i.slot === 'trinket')) {
      const look = TRINKET_LOOKS[item.id];
      const distance = hueDistance(rgbHue(look.color), colors[item.id].hue);
      expect(distance, `${item.id}: orb ${rgbHue(look.color).toFixed(1)} vs icon ${colors[item.id].hue}`).toBeLessThanOrEqual(12);
    }
  });

  it('gives every relic icon a real finishing lift', () => {
    const icons = Object.entries(audit).filter(([path]) => path.startsWith('sprites/ui/relic_'));
    expect(icons.length).toBe(28);
    const weak = icons.filter(([, delta]) => delta < 20).map(([path, delta]) => `${path}=${delta}`);
    expect(weak).toEqual([]);
  });
});
