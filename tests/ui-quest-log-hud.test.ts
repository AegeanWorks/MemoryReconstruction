import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const app = readFileSync(join(__dirname, '../src/app/App.ts'), 'utf8');

/** The `hud.setDimmed(...)` block, so the overlay-state list can be read as one unit. */
function dimmedStates(): string[] {
  const start = app.indexOf('setDimmed(');
  expect(start, 'missing setDimmed call').toBeGreaterThanOrEqual(0);
  const end = app.indexOf(');', start);
  const block = app.slice(start, end);
  return [...block.matchAll(/this\.state === '([a-z]+)'/g)].map((m) => m[1]);
}

describe('the live HUD clears out from under full-screen overlays', () => {
  it('hides the HUD for the in-run journal, not just pause, map, choice and inventory', () => {
    expect(dimmedStates().sort()).toEqual(['choice', 'inventory', 'map', 'paused', 'quests']);
  });

  it('keeps the HUD dimming scoped to dungeon runs', () => {
    const start = app.indexOf('setDimmed(');
    const end = app.indexOf(');', start);
    expect(app.slice(start, end)).toContain("this.world?.mode === 'dungeon'");
  });
});
