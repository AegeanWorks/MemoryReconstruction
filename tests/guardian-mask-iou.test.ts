import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { enemyDef, guardianIds } from '../src/sim/content';
import { frameAlpha, maskIoU } from './helpers/png-alpha';

const sprites = [...new Map(
  guardianIds()
    .filter((id) => enemyDef(id).sprite !== 'mirror')
    .map((id) => [enemyDef(id).sprite, id] as const)
).entries()];
const masks = sprites.map(([sprite, id]) => ({
  id,
  mask: frameAlpha(join(__dirname, '../assets/sprites/enemies', `${sprite}.png`), 192, 0, 0),
}));

describe('guardian idle silhouettes', () => {
  it('compares every guardian pair by alpha mask', () => {
    expect(masks.length).toBeGreaterThan(20);
    const overlaps: Array<[string, string, number]> = [];
    for (let i = 0; i < masks.length; i++)
      for (let j = i + 1; j < masks.length; j++)
        overlaps.push([masks[i].id, masks[j].id, maskIoU(masks[i].mask, masks[j].mask)]);
    const duplicates = overlaps.filter(([, , iou]) => iou >= 0.9);
    expect(duplicates.map(([a, b, iou]) => `${a}/${b}=${iou.toFixed(3)}`)).toEqual([]);
  });
});
