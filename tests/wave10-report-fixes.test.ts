import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createRun, restoreRun } from '../src/sim/run';
import { frameAlpha, maskIoU } from './helpers/png-alpha';

const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');
const app = read('src/app/App.ts');
const minimap = read('src/ui/Minimap.ts');
const actor = read('src/view/ActorView.ts');

describe('wave ten report fixes', () => {
  const snapshot = (): Record<string, any> => JSON.parse(JSON.stringify(createRun(1, [])));

  it('sanitises malformed upgrade stacks on restore', () => {
    const fractional = snapshot();
    fractional.player.upgrades = { vitality: 1.9 };
    const first = restoreRun(fractional)!;
    expect(first.player.upgrades.vitality).toBe(1);
    expect(first.player.stats.maxHealth).toBe(120);
    const stringy = snapshot();
    stringy.player.upgrades = { vitality: '3' };
    const second = restoreRun(stringy)!;
    expect(second.player.upgrades.vitality).toBeUndefined();
    expect(second.player.stats.maxHealth).toBe(100);
  });

  it('coerces art and bolt cooldowns on restore', () => {
    const run = snapshot();
    run.player.artCooldown = {};
    run.player.boltCooldown = 'bad';
    const restored = restoreRun(run)!;
    expect(Number.isFinite(restored.player.artCooldown)).toBe(true);
    expect(Number.isFinite(restored.player.boltCooldown)).toBe(true);
  });

  it('announces menu rewards on the visible screen instead of the hidden HUD', () => {
    // showTraining is absent: wave 36 removed its dash-training purchase
    // (and with it the notice that used to fire there); quest and NPC
    // settlements still announce on the visible screen.
    for (const [start, end] of [
      ['private claimDailyNow(', 'private showQuestOverlay('],
      ['private showNpc(', 'private showSanctuaryMenu('],
    ]) {
      const slice = app.slice(app.indexOf(start), app.indexOf(end));
      expect(slice).toContain('this.screens.notice(');
      expect(slice).not.toContain('this.hud.toast(');
    }
    const source = read('src/ui/Screens.ts');
    expect(source).toContain("'aria-live': 'polite'");
    expect(source).toContain("class: 'screen-notice'");
  });

  it('freezes the minimap pulses under reduced motion', () => {
    expect(minimap).toContain('prefersReducedMotion()');
    expect((minimap.match(/Math\.sin\(time/g) ?? []).length).toBe(4);
    expect((minimap.match(/still\s*\?/g) ?? []).length).toBeGreaterThanOrEqual(4);
  });

  it('holds the boss blink telegraph under reduced motion', () => {
    const blink = actor.slice(actor.indexOf("case 'blink':"), actor.indexOf("case 'bomb':"));
    expect(blink).toContain('prefersReducedMotion()');
  });

  it('keeps the Void Walker silhouette apart from the Shadow', () => {
    const dir = join(__dirname, '../assets/sprites/enemies');
    for (const row of [0, 1, 2, 3])
      for (const col of [0, 1, 2, 3]) {
        const shadow = frameAlpha(join(dir, 'shadow.png'), 96, row, col);
        const rift = frameAlpha(join(dir, 'voidWalker.png'), 96, row, col);
        if (shadow.every((v) => v <= 128) && rift.every((v) => v <= 128)) continue;
        expect(maskIoU(shadow, rift), `${row}/${col}`).toBeLessThan(0.9);
      }
  });
});
