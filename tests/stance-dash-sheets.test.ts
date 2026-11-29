import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { frameAlpha, maskIoU } from './helpers/png-alpha';

const sheet = (name: string): Uint8Array =>
  frameAlpha(join(__dirname, '../assets/sprites/player', `${name}.png`), 64, 0, 0);

describe('dash keeps each weapon stance distinct', () => {
  it('draws three different blade silhouettes while dashing', () => {
    for (const [a, b] of [
      ['dash', 'dash_spear'],
      ['dash', 'dash_greatsword'],
      ['dash_spear', 'dash_greatsword'],
    ]) {
      const iou = maskIoU(sheet(a), sheet(b));
      expect(iou, `${a}/${b} IoU ${iou.toFixed(3)}`).toBeLessThan(0.93);
    }
  });
});
