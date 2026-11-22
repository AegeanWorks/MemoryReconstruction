import { describe, expect, it } from 'vitest';
import { choiceHint } from '../src/ui/Screens';

describe('upgrade choice hint', () => {
  it('names the numbered cards and the reroll key when a reroll is offered', () => {
    expect(choiceHint(3, true)).toBe('Click a card · 1 / 2 / 3 · R rerolls');
  });

  it('drops the reroll key when the reroll button is absent', () => {
    expect(choiceHint(3, false)).toBe('Click a card · 1 / 2 / 3');
    expect(choiceHint(3, false)).not.toContain('R rerolls');
  });

  it('never names a card when every echo is already mastered', () => {
    // A level-up with nothing left to offer still opens this screen; its only
    // control is Continue, so "Click a card · 1 / 2 / 3" pointed at nothing.
    const hint = choiceHint(0, false);
    expect(hint).toBe('Every echo is already mastered.');
    expect(hint).not.toContain('card');
    expect(hint).not.toContain('1 / 2 / 3');
  });
});
