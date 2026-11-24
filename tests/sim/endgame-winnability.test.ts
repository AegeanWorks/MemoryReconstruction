import { describe, expect, it } from 'vitest';
import { ROOM_DAMAGE_CAP, enemyDamageMultiplier } from '../../src/sim/content';

describe('late-run damage stays bounded', () => {
  it('caps the run-wide room counter at the documented twenty rooms', () => {
    expect(ROOM_DAMAGE_CAP).toBe(20);
    expect(enemyDamageMultiplier(26, 100, 3)).toBe(enemyDamageMultiplier(26, 20, 3));
    expect(enemyDamageMultiplier(26, 10, 1)).toBeLessThan(enemyDamageMultiplier(26, 20, 1));
  });

  it('keeps depth and wave growth intact', () => {
    expect(enemyDamageMultiplier(26, 20, 3)).toBeGreaterThan(enemyDamageMultiplier(18, 20, 1));
    expect(enemyDamageMultiplier(26, 20, 3)).toBeCloseTo(1 + 1.3 + 1 + 0.2, 5);
  });
});
