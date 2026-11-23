import { describe, expect, it } from 'vitest';
import { choiceHint } from '../src/ui/Screens';

describe('the upgrade choice hint names only cards on screen', () => {
  it('still names all three for a full offer', () => {
    expect(choiceHint(3, false)).toBe('Click a card · 1 / 2 / 3');
    expect(choiceHint(3, true)).toBe('Click a card · 1 / 2 / 3 · R rerolls');
  });

  it('names only the one card of a late single-card offer', () => {
    expect(choiceHint(1, false)).toBe('Click a card · 1');
    expect(choiceHint(1, true)).toBe('Click a card · 1 · R rerolls');
  });

  it('names two digits for a two-card offer, with the reroll key when offered', () => {
    expect(choiceHint(2, false)).toBe('Click a card · 1 / 2');
    expect(choiceHint(2, true)).toBe('Click a card · 1 / 2 · R rerolls');
  });

  it('never advertises a key with no card behind it', () => {
    for (let count = 1; count <= 3; count++) {
      for (const hasReroll of [false, true]) {
        const digits = (choiceHint(count, hasReroll).match(/\d/g) ?? []).map(Number);
        expect(digits.length, `count ${count}`).toBeGreaterThan(0);
        expect(digits.every((digit) => digit <= count), `count ${count}`).toBe(true);
      }
    }
  });
});
