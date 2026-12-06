import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { modSummary } from '../src/ui/Screens';
import { createRun, restoreRun } from '../src/sim/run';

const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');

describe('wave twenty six report fixes', () => {
  it('uses the canonical stance palette for the weapon-switch flash', () => {
    const fx = read('src/view/Effects.ts');
    const start = fx.indexOf("case 'weaponSwitch':");
    const block = fx.slice(start, fx.indexOf('break;', start));
    expect(block).toContain("e.weapon === 'spear' ? 0xa8f6ff");
    expect(block).toContain("e.weapon === 'greatsword' ? 0xffb04a");
    expect(block).toContain(': 0x6fe7ff');
  });

  it('gives the Storm Sovereign its lightning signature', () => {
    const generator = read('scripts/generate_art_assets.py');
    const regent = generator.slice(
      generator.indexOf('def _regent('),
      generator.indexOf('def _sovereign(')
    );
    expect(regent).toContain('style.get("storm")');
    const style = generator.slice(
      generator.indexOf('"stormSovereign"'),
      generator.indexOf('"stormSovereign"') + 600
    );
    expect(style).toContain('"storm": True');
  });

  it('labels dash recharge by sign', () => {
    expect(modSummary({ dashRecharge: 0.3 })).toBe('0.3s slower dash recharge');
    expect(modSummary({ dashRecharge: -0.22 })).toBe('0.22s faster dash recharge');
  });

  it('falls back to the sword pose for an unknown doll stance', () => {
    const css = read('src/ui/ui.css');
    const start = css.indexOf('.doll-weapon {');
    expect(css.slice(start, css.indexOf('}', start))).toContain('top: 39%');
  });

  it('coerces dailyKey and radius on restore', () => {
    const run = JSON.parse(JSON.stringify(createRun(1, [])));
    run.dailyKey = 123;
    run.player.radius = null;
    const restored = restoreRun(run)!;
    expect(restored.dailyKey).toBeUndefined();
    expect(Number.isFinite(restored.player.radius)).toBe(true);
    expect(restored.player.radius).toBeGreaterThan(0);
  });

  it('sends reroll failures to the visible notice', () => {
    const app = read('src/app/App.ts');
    const start = app.indexOf('private showChoice(');
    const block = app.slice(start, app.indexOf('private startDailyExpedition('));
    expect(block).not.toContain('this.hud.toast(');
    expect(block).toContain('Every echo is already mastered.');
  });

  it('announces HUD toasts in a live region', () => {
    const hud = read('src/ui/Hud.ts');
    const start = hud.indexOf("class: 'toasts'");
    expect(hud.slice(start - 120, start + 120)).toContain("'aria-live': 'polite'");
  });
});
