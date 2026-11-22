import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CAIRN_MAX,
  CAIRN_SHARDS,
  cairnOfferings,
  createExpedition,
  spendStarters,
} from '../src/sim/hub';
import { defaultMeta } from '../src/save/SaveStore';

const app = readFileSync(join(__dirname, '../src/app/App.ts'), 'utf8');

describe('a one-shot starting resource is spent by every kind of expedition', () => {
  it('clears the banked offerings and the meditation boon', () => {
    // Both are bought once and apply to one expedition. The normal start path
    // cleared them inline; the daily path never did, so a daily run took the
    // shards and the boon without spending them.
    const banked = defaultMeta();
    banked.offerings = CAIRN_MAX;
    banked.boon = 'vitality';
    const spent = spendStarters(banked);
    expect(cairnOfferings(spent)).toBe(0);
    expect(spent.boon).toBeNull();
    expect(spent).not.toBe(banked);
  });

  it('leaves a meta that has nothing to spend exactly as it was', () => {
    const empty = defaultMeta();
    expect(spendStarters(empty)).toBe(empty);
  });

  it('makes the next expedition start empty once they are spent', () => {
    const banked = defaultMeta();
    banked.offerings = 2;
    banked.boon = 'edge';
    const first = createExpedition(5, [], 0, banked);
    expect(first.player.shards).toBe(2 * CAIRN_SHARDS);
    const spent = spendStarters(banked);
    const second = createExpedition(5, [], 0, spent);
    expect(second.player.shards).toBe(0);
    const firstEdge = first.player.upgrades.edge ?? 0;
    const secondEdge = second.player.upgrades.edge ?? 0;
    expect(secondEdge).toBe(firstEdge - 1);
  });

  it('is called by both the normal and the daily start paths', () => {
    // App.ts owns the run lifecycle; a source check is the project's test for
    // wiring that has no headless seam.
    const starts = app.slice(
      app.indexOf('private startExpedition'),
      app.indexOf('private startDailyExpedition')
    );
    const daily = app.slice(
      app.indexOf('private startDailyExpedition'),
      app.indexOf('private endRun')
    );
    expect(starts).toContain('spendStarters');
    expect(daily).toContain('spendStarters');
  });
});
