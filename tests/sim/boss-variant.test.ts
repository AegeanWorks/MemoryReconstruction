import { describe, expect, it } from 'vitest';
import { enemyDef, guardianIds } from '../../src/sim/content';

describe('boss variants of an enemy record', () => {
  it('gives every guardian 3.2x health except the authored final bosses', () => {
    const wrong: string[] = [];
    for (const id of guardianIds()) {
      const normal = enemyDef(id);
      const boss = enemyDef(id, true);
      // Final bosses are authored at full strength already, so they are exempt.
      const expected =
        normal.behavior === 'final_boss'
          ? normal.maxHealth
          : Math.round(normal.maxHealth * 3.2);
      if (boss.maxHealth !== expected) {
        wrong.push(`${id}: ${boss.maxHealth} !== ${expected}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('makes every guardian physically larger and marks it as a boss', () => {
    const wrong: string[] = [];
    for (const id of guardianIds()) {
      const normal = enemyDef(id);
      const boss = enemyDef(id, true);
      if (boss.archetype !== 'boss') wrong.push(`${id}: archetype ${boss.archetype}`);
      if (boss.radius !== normal.radius * 1.3) {
        wrong.push(`${id}: radius ${boss.radius} !== ${normal.radius * 1.3}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('leaves a non-boss call at its authored size', () => {
    const normal = enemyDef('guardian');
    expect(normal.archetype).not.toBe('boss');
    expect(normal.maxHealth).toBeLessThan(enemyDef('guardian', true).maxHealth);
  });
});
