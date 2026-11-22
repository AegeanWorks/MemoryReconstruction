import { describe, expect, it } from 'vitest';
import { bankNote, relicKinds } from '../src/ui/Screens';
import { emptyEquipment } from '../src/sim/equipment';
import { bankSummary, createRun } from '../src/sim/run';
import type { EquipmentItem } from '../src/sim/equipment';

/** A fresh run carrying exactly the given bag relics, nothing banked. */
function carried(items: EquipmentItem[]) {
  const run = createRun(7, []);
  run.player.equipment = emptyEquipment();
  run.player.inventory = items;
  return run;
}

describe('checkpoint bank wording', () => {
  it('names kinds, because the bank stores one entry per relic kind', () => {
    expect(relicKinds(1)).toBe('1 relic kind');
    expect(relicKinds(4)).toBe('4 relic kinds');
  });

  it('says nothing is banked yet rather than "0 relics kept"', () => {
    expect(bankNote(0, 1)).toBe(
      'Checkpoint bank · nothing banked yet · 1 kind at risk until the next checkpoint.'
    );
  });

  it('reports what a fall would lose without inflating it by duplicates', () => {
    // Two carried Sun Cores are one kind. The bag used to say "1 new relic at
    // risk" while a fall dropped both items; "kind" now names the count.
    const run = carried([
      { uid: 1, defId: 'sun_core' },
      { uid: 2, defId: 'sun_core' },
    ]);
    const { kept, atRisk } = bankSummary(run);
    expect(kept).toBe(0);
    expect(atRisk).toBe(1);
    expect(bankNote(kept, atRisk)).toContain('1 kind at risk');
    expect(bankNote(kept, atRisk)).not.toContain('1 new relic at risk');
  });

  it('says every kind is banked rather than "everything carried is safe"', () => {
    const run = carried([{ uid: 1, defId: 'sun_core' }]);
    run.bankedRelics = ['sun_core'];
    const { kept, atRisk } = bankSummary(run);
    expect(atRisk).toBe(0);
    expect(bankNote(kept, atRisk)).toBe(
      'Checkpoint bank · 1 relic kind banked · every kind carried is banked.'
    );
    expect(bankNote(kept, atRisk)).not.toContain('safe');
  });
});
