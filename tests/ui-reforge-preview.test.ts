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
      // maxHealth is an integer stat: the sim rounds the scaled mod, so allow half a point.
      expect(worn(rank).maxHealth - base).toBeCloseTo(raw * reforgeScale(rank), 0);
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
    expect(screens).toContain('Math.round(REFORGE_STEP * 100)');
  });
});
