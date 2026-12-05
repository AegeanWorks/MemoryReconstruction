import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  REFORGE_MAX,
  REFORGE_STEP,
  applyEquipment,
  emptyEquipment,
  equipmentDef,
  reforgeScale,
  scaledModValue,
  type EquipmentSlots,
} from '../src/sim/equipment';
import { computeStats } from '../src/sim/upgrades';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');

function worn(rank: number) {
  const equipment = {
    ...emptyEquipment(),
    armor: { uid: 1, defId: 'crystal_mail', rank },
  } as EquipmentSlots;
  return applyEquipment(computeStats({}), equipment);
}

describe('the reforge preview multiplier', () => {
  it('matches the multiplier the sim actually applies at every rank', () => {
    const base = computeStats({}).maxHealth;
    const raw = (equipmentDef('crystal_mail')!.mods as Record<string, number>).maxHealth;
    for (let rank = 0; rank <= REFORGE_MAX; rank++) {
      // One rule for preview and sim (wave 36): integer mods grow by at least
      // one per rank, so the applied delta is scaledModValue, not raw*scale.
      expect(worn(rank).maxHealth - base).toBe(scaledModValue('maxHealth', raw, reforgeScale(rank)));
    }
  });

  it('clamps junk ranks the same way the sim does', () => {
    expect(reforgeScale(-5)).toBe(1);
    expect(reforgeScale(99)).toBe(1 + REFORGE_STEP * REFORGE_MAX);
  });

  it('derives both the preview and the note from the shared constant', () => {
    const screens = read('../src/ui/Screens.ts');
    expect(screens).toContain('reforgeScale(rank)');
    expect(screens).not.toContain('1 + 0.12 * rank');
    expect(screens).not.toContain('1 + 0.25 * rank');
    expect(screens).toContain('Math.round(REFORGE_STEP * 100)');
  });
});
