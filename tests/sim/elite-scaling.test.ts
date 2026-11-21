import { describe, expect, it } from 'vitest';
import { createEnemy } from '../../src/sim/enemies';
import { enemyDef, allEnemyIds } from '../../src/sim/content';

const SCALE = { health: 1, damage: 1 };

/** Builds the same creature twice, differing only in the elite flag. */
function pair(defId: string): { normal: any; elite: any; def: any } {
  const def = enemyDef(defId);
  return {
    def,
    normal: createEnemy(1, def, 0, 0, 0, SCALE, false),
    elite: createEnemy(2, def, 0, 0, 0, SCALE, true),
  };
}

describe('elite enemies', () => {
  it('has 1.6x the health of the same creature without the flag', () => {
    const wrong: string[] = [];
    for (const defId of allEnemyIds()) {
      const { normal, elite } = pair(defId);
      const expected = Math.round(normal.maxHealth * 1.6);
      if (elite.maxHealth !== expected) {
        wrong.push(`${defId}: ${elite.maxHealth} !== ${expected}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('deals the rounded 1.3x damage rather than a fractional amount', () => {
    const wrong: string[] = [];
    for (const defId of allEnemyIds()) {
      const { normal, elite } = pair(defId);
      // Damage is an integer, so compare against the rounding the code applies.
      const expected = Math.round(normal.def.damage * 1.3);
      if (elite.def.damage !== expected) {
        wrong.push(`${defId}: ${elite.def.damage} !== ${expected}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('is physically larger and carries the elite flag', () => {
    const { normal, elite } = pair('cinder_wisp');
    expect(elite.elite).toBe(true);
    expect(normal.elite).toBe(false);
    expect(elite.radius / normal.radius).toBeCloseTo(1.15, 6);
  });
});
