import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createRun, restoreRun } from '../src/sim/run';

const generator = readFileSync(join(__dirname, '../scripts/generate_art_assets.py'), 'utf8');
const hud = readFileSync(join(__dirname, '../src/ui/Hud.ts'), 'utf8');
const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
const css = readFileSync(join(__dirname, '../src/ui/ui.css'), 'utf8');
const atlas = JSON.parse(readFileSync(join(__dirname, '../src/data/sprite_atlas.json'), 'utf8'));
const slice = (start: string, end: string): string =>
  generator.slice(generator.indexOf(start), generator.indexOf(end));

describe('wave fifteen art report fixes', () => {
  it('draws the declared ear motif on the plague caster and hive guard', () => {
    expect(slice('def _plague_caster(', 'def _hive_guard(')).toContain('style.get("ears")');
    expect(slice('def _hive_guard(', 'def _archer(')).toContain('style.get("ears")');
  });

  it('renders the hound glare eye motif', () => {
    const hound = slice('def _hound(', 'def _hierophant(');
    expect(hound).toContain('_enemy_eyes(');
    expect(hound).toContain('style.get("eyes"');
  });

  it('names the tap action in the touch cache prompt', () => {
    expect(hud).toContain('tap again to break it');
    expect(hud).toContain('(E again breaks it)');
  });

  it('gives touch players a touch control note in the prologue', () => {
    const prologue = screens.slice(
      screens.indexOf('export function prologueScreen('),
      screens.indexOf('export function hubScreen(')
    );
    expect(prologue).toContain('left stick');
    expect(prologue).toContain('Move WASD');
  });

  it('keeps a spent mana bar across a checkpoint restore', () => {
    const run = JSON.parse(JSON.stringify(createRun(1, [])));
    run.player.mana = 0;
    expect(restoreRun(run)!.player.mana).toBe(0);
  });

  it('coerces a corrupt burn carry accumulator', () => {
    const run = JSON.parse(JSON.stringify(createRun(1, [])));
    run.player.burnCarry = 'x';
    const restored = restoreRun(run)!.player.burnCarry;
    expect(Number.isFinite(restored)).toBe(true);
    expect(restored).toBeGreaterThanOrEqual(0);
  });

  it('plays the doll idle strip at the authored frame rate', () => {
    const idle = atlas.player.animations.idle;
    const expected = (idle.frames / idle.fps) * 1000;
    const found = /animation:\s*doll-idle\s*([\d.]+)ms/.exec(css);
    expect(found, 'doll-idle duration in milliseconds').not.toBeNull();
    expect(Math.abs(parseFloat(found![1]) - expected)).toBeLessThanOrEqual(20);
  });

  it('breathes the doll trinket orb like the wanderer', () => {
    const blocks = [...css.matchAll(/\.doll-orb\s*\{([^}]*)\}/g)].map((m) => m[1]);
    expect(blocks.some((block) => block.includes('doll-orb-pulse'))).toBe(true);
    expect(css).toContain('@keyframes doll-orb-pulse');
    expect(blocks.filter((block) => block.includes('animation: none')).length).toBeGreaterThanOrEqual(2);
  });
});
