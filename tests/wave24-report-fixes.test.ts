import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { frameAlpha, maskIoU } from './helpers/png-alpha';
import { createRun } from '../src/sim/run';
import { defaultMeta, recordRun } from '../src/save/SaveStore';

const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');

describe('wave twenty four report fixes', () => {
  it('does not print the Notice Board title twice', () => {
    const screens = read('src/ui/Screens.ts');
    const start = screens.indexOf('export function noticeBoardScreen(');
    const block = screens.slice(start, screens.indexOf('export function questLogScreen('));
    expect(block).not.toContain("h('div', { class: 'subtitle' }, 'The Notice Board')");
  });

  it('hides a dimmed HUD from assistive tech', () => {
    const css = read('src/ui/ui.css');
    const start = css.indexOf('.hud.dim {');
    const block = css.slice(start, css.indexOf('}', start));
    expect(block).toMatch(/visibility:\s*hidden/);
  });

  it('holds every interactable FX under reduced motion', () => {
    const actor = read('src/view/ActorView.ts');
    const start = actor.indexOf('private syncInteractables(');
    const block = actor.slice(start, actor.indexOf('/** Creates, updates and removes'));
    const afterPortal = block.slice(block.indexOf("it.kind === 'lever'"));
    expect(afterPortal.includes('Math.sin(this.time')).toBe(true);
    expect((afterPortal.match(/still/g) ?? []).length).toBeGreaterThanOrEqual(8);
  });

  it('keeps the prism wisp distinct during its attack', () => {
    const prism = frameAlpha(join(__dirname, '../assets/sprites/enemies/prismWisp.png'), 96, 2, 3);
    const echo = frameAlpha(join(__dirname, '../assets/sprites/enemies/echo.png'), 96, 2, 3);
    const iou = maskIoU(prism, echo);
    expect(iou, `prismWisp/echo attack IoU ${iou.toFixed(3)}`).toBeLessThan(0.88);
  });

  it('names the correct currency and date in failure and history paths', () => {
    const app = read('src/app/App.ts');
    expect(app).not.toContain('No echoes left to offer');
    const run = createRun(7, []);
    run.dailyKey = '2020-01-01';
    const history = recordRun(defaultMeta(), run, false).runHistory;
    expect(history[history.length - 1].date).toBe('2020-01-01');
  });

  it('announces stance-dark relics as inactive', () => {
    const grid = read('src/ui/InventoryGrid.ts');
    expect(grid).toContain('inactive ?');
    expect(grid).toContain('inactive without the stance');
  });
});
