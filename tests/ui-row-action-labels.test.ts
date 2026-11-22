import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { rowActionLabel } from '../src/ui/Screens';
import { ASPECTS, RESTORATIONS } from '../src/sim/hub';
import { EQUIPMENT } from '../src/sim/equipment';
import { QUESTS } from '../src/sim/quests';
import { SANCTUARY_BUILDINGS } from '../src/sim/sanctuary';

const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');

/** The label a screen reader announces for one row's action. */
function labels(verb: string, names: readonly string[]): string[] {
  return names.map((name) => rowActionLabel(verb, name));
}

describe('row action accessible names', () => {
  it('names the row, and the price when there is one', () => {
    expect(rowActionLabel('Enter', 'The Forge')).toBe('Enter The Forge');
    expect(rowActionLabel('Restore', 'The Forge', '40 echoes')).toBe(
      'Restore The Forge · 40 echoes'
    );
  });

  it('gives every Sanctuary door its own name', () => {
    // Six buttons read "Enter"; without a label a screen reader heard six
    // identical "Enter" buttons and could not tell the Archive from the Hearth.
    const names = labels(
      'Enter',
      SANCTUARY_BUILDINGS.map((b) => b.name)
    );
    expect(names).toHaveLength(SANCTUARY_BUILDINGS.length);
    expect(new Set(names).size).toBe(names.length);
  });

  it('gives every aspect, quest, relic and restoration its own name', () => {
    for (const [verb, names] of [
      ['Choose', ASPECTS.map((a) => a.name)],
      ['Accept', QUESTS.map((q) => q.name)],
      ['Track', QUESTS.map((q) => q.name)],
      ['Attune', EQUIPMENT.map((e) => e.name)],
      ['Reforge', EQUIPMENT.map((e) => e.name)],
      ['Sell', EQUIPMENT.map((e) => e.name)],
      ['Restore', RESTORATIONS.map((r) => r.name)],
    ] as const) {
      const all = labels(verb, names);
      expect(new Set(all).size, verb).toBe(all.length);
    }
  });

  it('wires the helper into every list action that repeats a visible label', () => {
    for (const verb of [
      'Enter',
      'Choose',
      'Replay',
      'Attune',
      'Reforge',
      'Sell',
      'Meditate',
      'Restore',
      'Accept',
    ]) {
      expect(screens).toMatch(new RegExp(`rowActionLabel\\(\\s*'${verb}'`));
    }
    // Track/Untrack share one call shape, so both the notice cards and the
    // quest log build the name from the verb they actually show.
    expect(screens.match(/rowActionLabel\(verb, quest\.name\)/g)).toHaveLength(2);
  });
});
