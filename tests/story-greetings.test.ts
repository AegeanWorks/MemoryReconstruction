import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NPCS } from '../src/sim/quests';

const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
/** The Keeper's prologue beat that the Archivist used to quote verbatim. */
const KEEPER_BEATS = ['I keep what the world drops', 'write them back into the index'];

describe('resident voices', () => {
  it('keeps the Keeper prologue line intact', () => {
    for (const beat of KEEPER_BEATS) expect(screens).toContain(beat);
  });

  it('does not let a resident greeting quote a prologue beat', () => {
    for (const [id, npc] of Object.entries(NPCS)) {
      for (const beat of KEEPER_BEATS) {
        expect(npc.greeting, `${id} quotes "${beat}"`).not.toContain(beat);
      }
    }
  });

  it('gives every resident a distinct greeting', () => {
    const greetings = Object.values(NPCS).map((npc) => npc.greeting);
    expect(new Set(greetings).size).toBe(greetings.length);
  });

  it('keeps the Archivist bureaucratic rather than mythic', () => {
    const greeting = NPCS.archivist.greeting.toLowerCase();
    expect(greeting).toContain('index');
    expect(greeting).toMatch(/file|shelf|sort|stamp/);
  });
});
