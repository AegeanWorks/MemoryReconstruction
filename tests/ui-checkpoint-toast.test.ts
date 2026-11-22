import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkpointToast, bankToast } from '../src/ui/Screens';
import { equipmentDef, emptyEquipment } from '../src/sim/equipment';
import { bankCarriedRelics, createRun } from '../src/sim/run';

const app = readFileSync(join(__dirname, '../src/app/App.ts'), 'utf8');

describe('checkpoint toasts count relic kinds', () => {
  it('says nothing about banking when no new kind arrived', () => {
    expect(checkpointToast(2)).toBe('Checkpoint · Section 2');
    expect(bankToast(0, 4)).toBeNull();
  });

  it('names kinds, so two copies of one relic are not counted as two relics', () => {
    // The bank stores one entry per def id; three carried items that are two
    // kinds bank two entries, and the toast said "2 relics kept" either way.
    const run = createRun(11, []);
    run.player.equipment = emptyEquipment();
    run.player.inventory = [
      { uid: 1, defId: 'sun_core' },
      { uid: 2, defId: 'sun_core' },
      { uid: 3, defId: 'crystal_mail' },
    ];
    run.bankedRelics = [];
    const fresh = bankCarriedRelics(run);
    expect(fresh).toBe(2);
    expect(run.bankedRelics).toEqual(['sun_core', 'crystal_mail']);
    const line = bankToast(fresh, run.bankedRelics.length)!;
    expect(line).toContain('2 relic kinds');
    expect(line).not.toContain('2 relics');
    expect(line).toContain('2 in the bank');
  });

  it('reports the whole bank, not only what this checkpoint added', () => {
    // "Sanctuary bank · 1 relic kept" read like the bank held one, when the
    // one was this checkpoint's addition to a larger bank.
    const line = bankToast(1, 12)!;
    expect(line).toContain('1 relic kind');
    expect(line).toContain('12 in the bank');
  });

  it('stays singular at one and plural above it', () => {
    expect(checkpointToast(4, 1)).toBe('Checkpoint · Section 4 · 1 relic kind banked');
    expect(checkpointToast(4, 3)).toBe('Checkpoint · Section 4 · 3 relic kinds banked');
  });

  it('is used by the floor banner path instead of hand-written pluralisation', () => {
    expect(app).toContain('checkpointToast(');
    expect(app).toContain('bankToast(');
    expect(app).not.toContain('relic${bankedNow === 1 ?');
    expect(app).not.toContain("relic${bankedNow === 1 ? '' : 's'} kept");
  });

  it('every relic named in the fixtures is a real relic', () => {
    for (const id of ['sun_core', 'crystal_mail']) {
      expect(equipmentDef(id).id).toBe(id);
    }
  });
});
