import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { enemyDef } from '../src/sim/content';
import { phaseAbilities } from '../src/sim/enemies';
import { activeModifier, createRun, restoreRun } from '../src/sim/run';
import { resolveDrop } from '../src/ui/inventoryDrag';

const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');
const css = read('src/ui/ui.css');
const screens = read('src/ui/Screens.ts');
const generator = read('scripts/generate_art_assets.py');
const source = { from: 'bag' as const, slot: 'armor' as const, defId: 'duelist_mantle' };

describe('wave eleven report fixes', () => {
  it('only rejects stance-locked relics on an equip drop', () => {
    expect(resolveDrop(source, { kind: 'bag' }, 'sword')).toEqual({ action: 'none' });
    expect(resolveDrop(source, { kind: 'none' }, 'sword')).toEqual({ action: 'none' });
    const wrong = resolveDrop(source, { kind: 'slot', slot: 'cape' }, 'sword');
    expect(wrong).toMatchObject({ action: 'reject' });
    expect((wrong as { reason: string }).reason).toContain('armor gear');
  });

  it('names the stance with its display name', () => {
    const rejected = resolveDrop(source, { kind: 'doll' }, 'greatsword');
    expect((rejected as { reason: string }).reason).toContain('Long Sword');
  });

  it('restates the Sanctuary reduced-motion override after the late animations', () => {
    const after = css.slice(css.lastIndexOf('animation: hub-hearth-flicker'));
    const start = after.indexOf('@media (prefers-reduced-motion: reduce)');
    expect(start).toBeGreaterThanOrEqual(0);
    const block = after.slice(start, start + 600);
    expect(block).toContain('animation: none');
    expect(block).toContain('.screen.sanctuary-hub');
  });

  it('keeps a screen notice across the re-render that follows it', () => {
    expect(screens).toContain('pendingNotice');
    expect(screens).toContain('this.pendingNotice');
  });

  it('honours the authored eye motif for the abyssal revenant', () => {
    const serpent = generator.slice(
      generator.indexOf('def _serpent('),
      generator.indexOf('def _matriarch(')
    );
    expect(serpent).toContain('_enemy_eyes(');
    expect(serpent).toContain('style, spread=');
  });

  it('honours the plague caster slit visor', () => {
    const plague = generator.slice(
      generator.indexOf('def _plague_caster('),
      generator.indexOf('def _hive_guard(')
    );
    expect(plague).not.toContain("eyes='pair'");
  });

  it('drops phantom twist ids from imported saves', () => {
    for (const key of ['dailyMod', 'omen']) {
      const run = JSON.parse(JSON.stringify(createRun(1, [])));
      run[key] = 'phantom_twist';
      const restored = restoreRun(run)!;
      expect(activeModifier(restored)).toBeUndefined();
    }
  });

  it('maps authored boss-phase abilities into attack kinds', () => {
    expect(phaseAbilities(enemyDef('keeper'), 1)).toEqual(expect.arrayContaining(['spiral']));
    expect(phaseAbilities(enemyDef('keeper'), 2)).toEqual(expect.arrayContaining(['volley']));
    expect(phaseAbilities(enemyDef('forgotten'), 1)).toEqual(expect.arrayContaining(['swarm']));
  });
});
