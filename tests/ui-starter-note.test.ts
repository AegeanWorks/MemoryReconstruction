import { describe, expect, it } from 'vitest';
import { BOON_NAMES, starterNote } from '../src/ui/Screens';
import { CAIRN_COST, CAIRN_MAX, CAIRN_SHARDS } from '../src/sim/hub';

describe('the Set Out starter line', () => {
  it('says nothing when no offering or boon is waiting', () => {
    expect(starterNote(0, null)).toBeNull();
    expect(starterNote(0, undefined)).toBeNull();
  });

  it('names the shards a full bank will carry, in the same units the Cairn sells', () => {
    const note = starterNote(CAIRN_MAX, null)!;
    expect(note).toContain(`${CAIRN_MAX * CAIRN_SHARDS} starting shards`);
    expect(note).toContain(`${CAIRN_MAX} Cairn offerings`);
    // One offering is singular, so the line never reads "1 offerings".
    expect(starterNote(1, null)).toContain('1 Cairn offering)');
    expect(starterNote(1, null)).not.toContain('1 Cairn offerings');
  });

  it('names the boon beside the shards, and which pronoun the sentence takes', () => {
    const both = starterNote(2, 'edge')!;
    expect(both).toContain(BOON_NAMES.edge);
    expect(both).toContain('both are spent by this expedition');
    const onlyBoon = starterNote(0, 'vitality')!;
    expect(onlyBoon).toContain('it is spent by this expedition');
    expect(onlyBoon).not.toContain('both are');
  });

  it('never implies the bank survives the run', () => {
    const note = starterNote(CAIRN_MAX, 'flow')!;
    expect(note).toContain('spent by this expedition');
    expect(note).not.toContain('next expedition');
  });

  it('shows the shards an offering is worth, which is more than its echo price', () => {
    // An offering costs echoes and pays shards; the Set Out line quotes the
    // shards, so the two constants stay tied if either is retuned.
    expect(CAIRN_SHARDS).toBeGreaterThan(CAIRN_COST);
  });
});
