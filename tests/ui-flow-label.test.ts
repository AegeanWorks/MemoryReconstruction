import { describe, expect, it } from 'vitest';
import { flowLabel } from '../src/ui/Screens';
import { RESONANCE_MAX, resonanceMultiplier } from '../src/sim/run';

describe('the best-flow figure reads as a multiplier on every screen', () => {
  it('prints the multiplier, never the raw streak count', () => {
    // resonanceMax 10 at step 0.05: a full streak is x1.50. The hub used to
    // print the count under an "x" prefix - "Best flow x10" - while the death
    // screen printed "x1.50" for the same achievement and the live HUD read
    // "FLOW 10 - x1.50".
    expect(flowLabel(10)).toBe('x1.50');
    expect(flowLabel(10)).not.toBe('x10');
  });

  it('agrees with resonanceMultiplier for every reachable streak', () => {
    for (let count = 0; count <= RESONANCE_MAX; count++) {
      expect(flowLabel(count)).toBe(`x${resonanceMultiplier(count).toFixed(2)}`);
    }
  });

  it('reads a fresh career as x1.00', () => {
    expect(flowLabel(0)).toBe('x1.00');
  });

  it('clamps a corrupt count instead of printing an impossible multiplier', () => {
    expect(flowLabel(99)).toBe('x1.50');
    expect(flowLabel(-3)).toBe('x1.00');
  });
});
