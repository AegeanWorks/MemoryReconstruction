import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { frameAlpha, maskIoU } from './helpers/png-alpha';

const root = join(__dirname, '..');
const generator = readFileSync(join(root, 'scripts/generate_art_assets.py'), 'utf8');
const hound = generator.slice(generator.indexOf('def _hound('), generator.indexOf('def _hierophant('));
const warden = generator.slice(generator.indexOf('def _warden('), generator.indexOf('def _serpent('));
const sheet = (id: string, frame: number): Uint8Array =>
  frameAlpha(join(root, 'assets/sprites/enemies', `${id}.png`), frame, 0, 0);

describe('authored mob signatures', () => {
  it('draws the grave and void hound signatures instead of ignoring them', () => {
    expect(hound).toContain('style.get("grave")');
    expect(hound).toContain('style.get("void")');
    expect(generator).toContain('"void": True');
  });

  it('draws the storm warden signature that the style already declares', () => {
    expect(warden).toContain('style.get("storm")');
  });

  it('separates the grave hound from the null hound silhouette', () => {
    const iou = maskIoU(sheet('graveHound', 96), sheet('nullHound', 96));
    expect(iou, `graveHound/nullHound IoU ${iou.toFixed(3)}`).toBeLessThan(0.9);
  });
  it('separates the barnacled hulk from the bog leech', () => {
    const iou = maskIoU(sheet('brineHulk', 96), sheet('bogLeech', 96));
    expect(iou, `brineHulk/bogLeech IoU ${iou.toFixed(3)}`).toBeLessThan(0.9);
  });
  it('gives the drowned blademaster the drowned duelist signature', () => {
    const source = readFileSync(join(root, 'scripts/generate_art_assets.py'), 'utf8');
    const block = source.slice(source.indexOf('"drownedBlademaster": {'));
    expect(block.slice(0, 400)).toContain('"drowned": True');
  });
});