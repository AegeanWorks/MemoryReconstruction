import { describe, expect, it } from 'vitest';
import { applyRelicRequest, applyTribute } from '../../src/sim/quests';
import { relicRank } from '../../src/sim/hub';
import { defaultMeta } from '../../src/save/SaveStore';
import type { Meta } from '../../src/save/SaveStore';

/** A vault with one reforged, attuned relic and one other reforged relic. */
function banked(): Meta {
  const meta = defaultMeta();
  meta.vault = ['choir_staff', 'ember_ward'];
  meta.relicRanks = { choir_staff: 3, ember_ward: 2 };
  meta.attunedRelic = 'choir_staff';
  meta.echoes = 500;
  return meta;
}

/** What App.ts does with a settlement: this.meta = { ...this.meta, ...settled }. */
function merged(meta: Meta, settled: object | undefined): Meta {
  return { ...meta, ...(settled as object) };
}

describe('handing a reforged relic to a resident', () => {
  it('drops that relic and its reforge rank, as selling it does', () => {
    // The relic leaves the vault, so its rank cannot linger to come back with
    // the next copy of that kind. sellRelic deletes the rank for the same
    // reason; this path forgot it.
    const after = merged(banked(), applyRelicRequest(banked() as never, 'archivist'));
    expect(after.vault).toEqual(['ember_ward']);
    // 500 + 140 request echoes + 77 half-refund of the rank-3 rare spend (155).
    expect(after.echoes).toBe(717);
    expect(after.relicRanks.choir_staff).toBeUndefined();
  });

  it("keeps every other relic reforged rank untouched", () => {
    const after = merged(banked(), applyRelicRequest(banked() as never, 'archivist'));
    expect(relicRank(after as never, 'ember_ward')).toBe(2);
  });

  it('clears attunement when the relic given away was the attuned one', () => {
    const after = merged(banked(), applyRelicRequest(banked() as never, 'archivist'));
    expect(after.attunedRelic).toBeNull();
  });

  it('keeps attunement when a different relic was attuned', () => {
    const meta = banked();
    meta.attunedRelic = 'ember_ward';
    const after = merged(meta, applyRelicRequest(meta as never, 'archivist'));
    expect(after.attunedRelic).toBe('ember_ward');
  });

  it('starts a re-obtained copy of that kind at rank zero', () => {
    const after = merged(banked(), applyRelicRequest(banked() as never, 'archivist'));
    const reacquired = { ...after, vault: [...after.vault, 'choir_staff'] };
    expect(relicRank(reacquired as never, 'choir_staff')).toBe(0);
  });

  it("leaves ranks and attunement alone when a tribute is paid instead", () => {
    const meta = banked();
    const after = merged(meta, applyTribute(meta as never, 'archivist'));
    expect(after.relicRanks).toEqual({ choir_staff: 3, ember_ward: 2 });
    expect(after.attunedRelic).toBe('choir_staff');
  });
});
