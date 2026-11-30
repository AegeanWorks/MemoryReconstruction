import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createRun, restoreRun } from '../src/sim/run';
import { settleDaily } from '../src/save/SaveStore';

describe('wave thirty report fixes', () => {
  it('drops phantom daily-best keys on settlement', () => {
    const next = settleDaily(
      { best: { '2026-11-01': 100, zzzz: 999 }, streak: 1, bestStreak: 1, lastKey: '2026-11-01' },

      '2026-11-02',

      50
    );
    expect(next.best.zzzz).toBeUndefined();
    expect(next.best['2026-11-01']).toBe(100);
  });

  it('coerces a non-finite aim on restore', () => {
    const run = JSON.parse(JSON.stringify(createRun(1, [])));
    run.player.aim = 'NaN';
    const restored = restoreRun(run)!;
    expect(Number.isFinite(restored.player.aim)).toBe(true);
  });

  it('passes the touch flag into the inventory screen', () => {
    const app = readFileSync(join(__dirname, '../src/app/App.ts'), 'utf8');
    const start = app.indexOf('inventoryScreen(');
    const block = app.slice(start, start + 500);
    expect(block).toContain("matchMedia('(pointer: coarse)')");
  });

  it('copies the final body pose into dash afterimages', () => {
    const actor = readFileSync(join(__dirname, '../src/view/ActorView.ts'), 'utf8');
    expect(actor.indexOf('ghost.scale.copyFrom(a.body.scale)')).toBeGreaterThan(
      actor.indexOf('a.body.scale.set(')
    );
    expect(actor).toContain('ghost.rotation = a.body.rotation');
  });

  it('consumes the authored ears flag in the cave crawler', () => {
    const generator = readFileSync(join(__dirname, '../scripts/generate_art_assets.py'), 'utf8');
    const cave = generator.slice(
      generator.indexOf('def _cave_crawler('),
      generator.indexOf('def _plague_caster(')
    );
    expect(cave).toContain('style.get("ears")');
  });

  it('stills boss intro and phase effects under reduced motion', () => {
    const fx = readFileSync(join(__dirname, '../src/view/Effects.ts'), 'utf8');
    expect(fx).toContain('prefersReducedMotion');
    const intro = fx.slice(fx.indexOf("case 'bossIntro':"), fx.indexOf("case 'bossPhase':"));
    expect(intro).toContain('prefersReducedMotion()');
  });
});
