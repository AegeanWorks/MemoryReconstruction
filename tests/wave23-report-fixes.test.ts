import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { QUESTS } from '../src/sim/quests';
import { createRun, restoreRun } from '../src/sim/run';
import { frameAlpha, maskIoU } from './helpers/png-alpha';

describe('wave twenty three report fixes', () => {
  it('gives each quest a distinct relic reward', () => {
    const rewards = QUESTS.map((q) => q.rewardItem).filter((id): id is string => !!id);
    expect(new Set(rewards).size, rewards.join(',')).toBe(rewards.length);
  });

  it('coerces dash direction on load', () => {
    const run = JSON.parse(JSON.stringify(createRun(1, [])));
    run.player.dashTime = 0.17;
    run.player.dashDirX = 'x';
    run.player.dashDirY = null;
    const restored = restoreRun(run)!;
    expect(Number.isFinite(restored.player.dashDirX)).toBe(true);
    expect(Number.isFinite(restored.player.dashDirY)).toBe(true);
  });

  it('dims stance-locked relics in bag cells too', () => {
    const grid = readFileSync(join(__dirname, '../src/ui/InventoryGrid.ts'), 'utf8');
    expect(grid).toContain('relicBox(item, null, null, emptyBoxLabel(null, index), player.weapon)');
  });

  it('marks sealed caches on the map and HUD key', () => {
    const minimap = readFileSync(join(__dirname, '../src/ui/Minimap.ts'), 'utf8');
    expect((minimap.match(/'cache'/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });

  it('announces the Notice Board and merchant screens by name', () => {
    const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
    const notice = screens.slice(
      screens.indexOf('export function noticeBoardScreen('),
      screens.indexOf('export function noticeBoardScreen(') + 1200
    );
    const shop = screens.slice(
      screens.indexOf('export function shopScreen('),
      screens.indexOf('export function shopScreen(') + 700
    );
    expect(screens).toContain("h('div', { class: 'heading' }, 'The Notice Board')");
    expect(screens).toContain("h('div', { class: 'heading' }, 'The Merchant')");
    const announce = screens.slice(
      screens.indexOf('private announce('),
      screens.indexOf('close(): void')
    );
    expect(announce).toContain("getAttribute('aria-label')");
  });

  it('keeps wisp and hound silhouettes distinct in every frame', () => {
    const dir = join(__dirname, '../assets/sprites/enemies');
    const frame = (id: string, row: number, col: number): Uint8Array =>
      frameAlpha(join(dir, `${id}.png`), 96, row, col);
    for (const [a, b] of [
      ['echo', 'solderWisp'],
      ['graveHound', 'magmaHound'],
    ]) {
      for (let row = 0; row < 4; row++)
        for (let col = 0; col < 4; col++) {
          const fa = frame(a, row, col);
          const fb = frame(b, row, col);
          if (fa.every((v) => v <= 128) && fb.every((v) => v <= 128)) continue;
          const iou = maskIoU(fa, fb);
          expect(iou, `${a}/${b} ${row}/${col} IoU ${iou.toFixed(3)}`).toBeLessThan(0.9);
        }
    }
  });
});
