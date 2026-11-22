import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { KIND_COLOR, KIND_LABEL, mapLegend } from '../src/ui/Minimap';
import { FLOOR_PLANS } from '../src/sim/content';
import { generateFloor } from '../src/sim/dungeon';
import type { RoomKind } from '../src/sim/dungeon';
import { floorSeed } from '../src/sim/rng';

const KINDS = Object.keys(KIND_COLOR) as RoomKind[];
const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');

describe('the room map legend', () => {
  it('names every room kind the map can draw', () => {
    for (const kind of KINDS) {
      expect(KIND_LABEL[kind], kind).toBeTruthy();
    }
    const legend = mapLegend();
    for (const kind of KINDS) {
      expect(legend, kind).toContain(KIND_LABEL[kind]);
    }
  });

  it('lists the colosseum and the vault, which the hand-written line forgot', () => {
    // The old legend named the arena and the guardian but not the colosseum or
    // the sealed vault, so both markers appeared on the map unexplained.
    const legend = mapLegend();
    expect(legend).toContain('colosseum');
    expect(legend).toContain('vault');
  });

  it('names the start room separately from a well, because both draw cyan', () => {
    // KIND_COLOR.start and KIND_COLOR.shrine are both cyan, so one legend entry
    // for "well / fountain" leaves the room you entered unexplained.
    expect(KIND_LABEL.start).not.toBe(KIND_LABEL.shrine);
    expect(mapLegend()).toContain(KIND_LABEL.start);
  });

  it('never repeats a label', () => {
    const labels = KINDS.map((kind) => KIND_LABEL[kind]);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('is built from the same table the map draws, not a second hand-written list', () => {
    expect(screens).toContain('mapLegend()');
    expect(screens).not.toContain('Violet: explored / archive');
  });

  it('covers a kind the generator actually produces', () => {
    // A guard against the table drifting from the generator: every kind a real
    // floor plan can build has to have a legend label.
    const seen = new Set<RoomKind>();
    for (let depth = 0; depth < FLOOR_PLANS.length; depth++) {
      const plan = FLOOR_PLANS[depth];
      for (let runSeed = 1; runSeed <= 12; runSeed++) {
        const floor = generateFloor(floorSeed(runSeed * 7919, depth), depth, {
          roomCount: plan.roomCount,
          finale: plan.finale,
          layout: plan.layout,
          bossOnly: plan.bossOnly,
        });
        for (const room of floor.rooms) seen.add(room.kind);
      }
    }
    for (const kind of seen) expect(KIND_LABEL[kind], kind).toBeTruthy();
  });
});
