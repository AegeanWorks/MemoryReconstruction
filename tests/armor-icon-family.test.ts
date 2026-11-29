import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { frameAlpha, maskIoU } from './helpers/png-alpha';

const root = join(__dirname, '..');
const generator = readFileSync(join(root, 'scripts/generate_relic_icons.py'), 'utf8');
const mantle = generator.slice(generator.indexOf('def duelist_mantle('), generator.indexOf('def _cord('));
const icon = (id: string): Uint8Array =>
  frameAlpha(join(root, 'assets/sprites/ui', `relic_${id}.png`), 64, 0, 0);

describe('relic icons match their slot and identity', () => {
  it('draws the armor-slot mantle from the shared torso silhouette', () => {
    expect(mantle).toContain('_torso(');
    const iou = maskIoU(icon('duelist_mantle'), icon('scavenger_vest'));
    expect(iou, `duelist_mantle/scavenger_vest IoU ${iou.toFixed(3)}`).toBeGreaterThanOrEqual(0.9);
  });

  it('keeps every armor-slot icon in the torso silhouette family', () => {
    const equipment = JSON.parse(
      readFileSync(join(__dirname, '../src/data/equipment.json'), 'utf8')
    ) as { items: Array<{ id: string; slot: string }> };
    const reference = icon('scavenger_vest');
    for (const item of equipment.items.filter((i) => i.slot === 'armor')) {
      const iou = maskIoU(icon(item.id), reference);
      // Colossus Plate's shoulder plates legitimately extend the base torso.
      expect(iou, `${item.id} IoU ${iou.toFixed(3)}`).toBeGreaterThanOrEqual(0.85);
    }
  });

  it('gives the ember drape its own flame-shaped hem', () => {
    const iou = maskIoU(icon('ember_drape'), icon('tidecloak'));
    expect(iou, `ember_drape/tidecloak IoU ${iou.toFixed(3)}`).toBeLessThan(0.95);
  });
});
