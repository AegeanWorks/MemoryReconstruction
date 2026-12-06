import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { enemyDef } from '../src/sim/content';
import { createRun, restoreRun } from '../src/sim/run';
import { bossAuraTier } from '../src/view/bossAura';
import { HEAD_LOOKS } from '../src/view/gearLook';
import { bossBarEnraged } from '../src/ui/Hud';

const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');
const screens = read('src/ui/Screens.ts');
const hud = read('src/ui/Hud.ts');
const world = read('src/sim/world.ts');
const colors = JSON.parse(read('src/data/relic_colors.json')) as Record<string, { hue: number }>;

function hue(value: number): number {
  const r = ((value >> 16) & 255) / 255;
  const g = ((value >> 8) & 255) / 255;
  const b = (value & 255) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  const s = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (s * 60 + 360) % 360;
}
function distance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

describe('wave four report fixes', () => {
  it('advertises Reroll only when it is actually available', () => {
    expect(screens).toContain(
      'choiceHint(choice.options.length, affordable && choice.options.length > 0)'
    );
    expect(screens).not.toContain('choiceHint(choice.options.length, rerollButton !== null)');
  });

  it('focuses the last card on ArrowLeft with no card focused', () => {
    expect(screens).toContain('focused < 0');
  });

  it('derives the boss aura tier from authored phases', () => {
    expect(bossAuraTier(700, 1000, enemyDef('keeper'))).toBe(2);
    expect(bossAuraTier(320, 1000, enemyDef('forgotten'))).toBe(3);
    expect(bossAuraTier(63, 100)).toBe(1);
  });

  it('marks the boss bar from authored phases', () => {
    expect(bossBarEnraged(700, 1000, enemyDef('keeper'))).toBe(true);
    expect(bossBarEnraged(320, 1000, enemyDef('forgotten'))).toBe(true);
    expect(bossBarEnraged(900, 1000, enemyDef('keeper'))).toBe(false);
    expect(bossBarEnraged(30, 100)).toBe(true);
    expect(hud).toContain('const beats = boss.def.phases;');
    expect(hud).toContain('beats?.[0]?.healthThreshold ?? BOSS_PHASE_THRESHOLDS.phase1');
  });

  it('uses one orb size base in the bag and the world', () => {
    expect(read('src/ui/InventoryGrid.ts')).toContain('16 * looks.trinket.scale');
    expect(read('src/view/ActorView.ts')).toContain('16 * looks.trinket.scale');
  });

  it('derives headwear colours from their icon hues', () => {
    for (const id of ['scout_hood', 'iron_helm', 'oracle_circlet', 'void_visor'])
      expect(distance(hue(HEAD_LOOKS[id].color), colors[id].hue), id).toBeLessThanOrEqual(12);
  });

  it('refuses a merchant relic that cannot be kept', () => {
    expect(world.replace(/\s+/g, ' ')).toContain('rollEquipment(this.rng, this.run.depth, this.rollContext(source))');
    expect(world.replace(/\s+/g, ' ')).toContain("rollEquipment( new Rng(this.rng.getState()), this.run.depth, this.rollContext('merchant')");
    expect(world).toContain('new Rng(this.rng.getState())');
    expect(world).toContain('preview.slot');
  });

  it('coerces corrupt flow timers and dash id lists on restore', () => {
    const run = createRun(1, []) as unknown as Record<string, any>;
    run.player.resonanceTime = 'oops';
    run.player.dashHits = 7;
    const restored = restoreRun(JSON.parse(JSON.stringify(run)))! as unknown as Record<string, any>;
    expect(Number.isFinite(restored.player.resonanceTime)).toBe(true);
    expect(Array.isArray(restored.player.dashHits)).toBe(true);
  });
});
