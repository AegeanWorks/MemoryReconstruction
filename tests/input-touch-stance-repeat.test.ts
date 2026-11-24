import { describe, expect, it } from 'vitest';
import { TouchState } from '../src/input/touch';

describe('repeated touch stance taps', () => {
  it('advances one stance per tap even before the sim consumes the latch', () => {
    const touch = new TouchState();
    expect(touch.nextWeapon(0)).toBe(1);
    // A second tap in the same frame sees the same live weapon (still 0), but the button says
    // "next stance", so it must target stance 2 rather than overwriting the latch with 1 again.
    expect(touch.nextWeapon(0)).toBe(2);
    expect(touch.consume().weapon).toBe(2);
  });

  it('wraps from the last stance to the first across two taps', () => {
    const touch = new TouchState();
    expect(touch.nextWeapon(2)).toBe(0);
    expect(touch.nextWeapon(2)).toBe(1);
    expect(touch.consume().weapon).toBe(1);
  });

  it('behaves as before when only one tap occurs', () => {
    const touch = new TouchState();
    expect(touch.nextWeapon(1)).toBe(2);
    expect(touch.consume().weapon).toBe(2);
  });
});
