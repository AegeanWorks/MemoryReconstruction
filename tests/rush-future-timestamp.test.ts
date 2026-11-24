import { describe, expect, it } from 'vitest';
import { rushBonus, rushMinutesLeft, rushRemaining, RUSH_WINDOW_MS } from '../src/sim/quests';

const now = 1_000_000_000;
const future = now + 15 * 60_000; // "accepted" 15 minutes in the future

describe('rush window rejects future acceptance timestamps', () => {
  it('pays no bonus for a future acceptedAt', () => {
    expect(rushBonus(100, future, now)).toBe(0);
  });

  it('never reports more than the full window remaining', () => {
    expect(rushRemaining(future, now)).toBeLessThanOrEqual(RUSH_WINDOW_MS);
    expect(rushMinutesLeft(future, now)).toBeLessThanOrEqual(30);
  });

  it('keeps the real in-window behaviour', () => {
    expect(rushBonus(100, now - 15 * 60_000, now)).toBe(50);
    expect(rushMinutesLeft(now - 15 * 60_000, now)).toBe(15);
    expect(rushBonus(100, now - 31 * 60_000, now)).toBe(0);
    expect(rushBonus(100, undefined, now)).toBe(0);
  });
});
