import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { frameAlpha, maskIoU } from './helpers/png-alpha';

const root = join(__dirname, '..');
const generator = readFileSync(join(root, 'scripts/generate_art_assets.py'), 'utf8');
const oracle = generator.slice(generator.indexOf('def _oracle('), generator.indexOf('def _herald('));
const sheet = (id: string): Uint8Array =>
  frameAlpha(join(root, 'assets/sprites/enemies', `${id}.png`), 96, 0, 0);

describe('oracle families have their own silhouettes', () => {
  it('draws the authored storm signature instead of ignoring the flag', () => {
    expect(oracle).toContain('style.get("storm")');
  });

  it('does not reuse the tide caller pose for the tempest oracle', () => {
    const iou = maskIoU(sheet('tideCaller'), sheet('tempestOracle'));
    expect(iou, `tideCaller/tempestOracle IoU ${iou.toFixed(3)}`).toBeLessThan(0.9);
  });
  it('separates the frost oracle from the tide caller', () => {
    const iou = maskIoU(sheet('tideCaller'), sheet('frostOracle'));
    expect(iou, `tideCaller/frostOracle IoU ${iou.toFixed(3)}`).toBeLessThan(0.9);
  });
});