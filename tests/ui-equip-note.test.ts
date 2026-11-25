import { describe, expect, it } from 'vitest';
import { equipNote } from '../src/ui/Screens';

describe('the relic sheet never claims an equip that did not happen', () => {
  it('reports a refused weapon-locked equip without claiming the relic was worn', () => {
    // The sim refuses (equipItem returns false) and toasts "needs the sword
    // stance", but the sheet used to answer "Equipped Echo Dagger." beside it.
    const note = equipNote('locked', 'Echo Dagger');
    expect(note).not.toContain('Equipped');
    expect(note).toContain('Echo Dagger');
    expect(note.toLowerCase()).toContain('stance');
  });

  it('reports a relic that left the bag before the click', () => {
    expect(equipNote('missing', 'Echo Dagger')).toBe('That relic is no longer carried.');
  });

  it('names both relics when a swap really happened', () => {
    expect(equipNote('swapped', 'Emberward', 'Rusted Arming Sword')).toBe(
      'Equipped Emberward; Rusted Arming Sword returned to the bag.'
    );
  });

  it('reports a plain equip into an empty slot', () => {
    expect(equipNote('equipped', 'Emberward')).toBe('Equipped Emberward.');
  });

  it('never mentions a returned relic when the slot was empty', () => {
    expect(equipNote('equipped', 'Emberward')).not.toContain('returned');
  });
});
