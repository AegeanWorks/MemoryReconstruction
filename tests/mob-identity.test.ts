import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePng, frameAlpha, maskIoU } from './helpers/png-alpha';

const root = join(__dirname, '..');
const generator = readFileSync(join(root, 'scripts/generate_art_assets.py'), 'utf8');
const beast = generator.slice(generator.indexOf('def _beast('), generator.indexOf('def _duelist('));
const matriarch = generator.slice(generator.indexOf('def _matriarch('), generator.indexOf('def _regent('));
const sheet = (id: string, frame: number): Uint8Array =>
  frameAlpha(join(root, 'assets/sprites/enemies', `${id}.png`), frame, 0, 0);

/** Connected components of the boss's exact eye colour in one idle frame. */
function eyeClusters(): number {
  const { width, pixels } = decodePng(join(root, 'assets/sprites/enemies/saltOrchardHydra.png'));
  const target = [250, 255, 230, 255];
  const seen = new Set<number>();
  let clusters = 0;
  for (let y = 0; y < 192; y++) {
    for (let x = 0; x < 192; x++) {
      const i = y * width + x;
      if (seen.has(i)) continue;
      const p = i * 4;
      if (!target.every((v, k) => pixels[p + k] === v)) continue;
      clusters++;
      const stack = [i];
      seen.add(i);
      while (stack.length) {
        const cur = stack.pop()!;
        const cx = cur % width, cy = Math.floor(cur / width);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= 192 || ny >= 192) continue;
          const ni = ny * width + nx;
          if (seen.has(ni)) continue;
          seen.add(ni);
          const np = ni * 4;
          if (target.every((v, k) => pixels[np + k] === v)) stack.push(ni);
        }
      }
    }
  }
  return clusters;
}

describe('mob identities are authored, not recoloured copies', () => {
  it('gives the wolf and brute silhouettes their own beast branches', () => {
    expect(beast).toContain('style.get("thorn")');
    expect(beast).toContain('style.get("brute")');
    expect(generator).toContain('"briarWolf": {');
    expect(generator).toContain('"thunderBrute": {');
    expect(generator).toContain('"heads":');
    expect(matriarch).toContain('style.get("heads", 1)');
  });

  it('separates the wolf and brute from the wildling mask', () => {
    const wildling = sheet('wildling', 96);
    for (const id of ['briarWolf', 'thunderBrute']) {
      const iou = maskIoU(wildling, sheet(id, 96));
      expect(iou, `${id} IoU ${iou.toFixed(3)}`).toBeLessThan(0.9);
    }
  });

  it('draws more than one flowering head for the hydra', () => {
    expect(eyeClusters()).toBeGreaterThanOrEqual(2);
  });
});
