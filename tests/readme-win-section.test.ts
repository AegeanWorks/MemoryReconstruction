import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FLOOR_PLANS } from '../src/sim/content';

const readme = readFileSync(join(__dirname, '../README.md'), 'utf8');

const UNITS = [
  'first',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
  'eleventh',
  'twelfth',
  'thirteenth',
  'fourteenth',
  'fifteenth',
  'sixteenth',
  'seventeenth',
  'eighteenth',
  'nineteenth',
];
const TENS = ['twentieth', 'thirtieth', 'fortieth', 'fiftieth'];

/** 1 -> "first", 27 -> "twenty-seventh"; the README spells section numbers in words. */
function ordinal(n: number): string {
  if (n <= 20) return UNITS[n - 1];
  const tens = Math.floor(n / 10);
  const unit = n % 10;
  const stem = TENS[tens - 2];
  return unit === 0 ? stem : `${stem.replace(/ieth$/, 'y')}-${UNITS[unit - 1]}`;
}

describe('the README names the section the First Memory falls on', () => {
  it('matches the section that actually holds the final guardian', () => {
    const finale = FLOOR_PLANS.find((plan) => plan.finale);
    expect(finale, 'no floor plan is marked as the finale').toBeDefined();
    const section = finale!.depth + 1;
    expect(finale!.depth, 'the finale must be the deepest plan').toBe(FLOOR_PLANS.length - 1);

    // The overview sentence is the player's win condition: "Defeat the First Memory on the
    // twenty-seventh section to win." A stale ordinal here tells a new player the goal is two
    // sections earlier than it is, which is how the two vault sections shifted the finale.
    expect(readme).toContain(`Defeat the First Memory on the ${ordinal(section)} section to win.`);
  });

  it('states a section total that matches the floor plan count', () => {
    const words: Record<number, string> = { 27: 'twenty-seven' };
    const total = FLOOR_PLANS.length;
    expect(words[total], `extend this test's word table for ${total} sections`).toBeDefined();
    expect(readme).toContain(
      `expeditions through ${words[total]} procedurally generated sections`
    );
  });
});
