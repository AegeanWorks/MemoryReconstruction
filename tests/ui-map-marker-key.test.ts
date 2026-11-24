import { describe, expect, it } from 'vitest';
import { createRun } from '../src/sim/run';
import { World } from '../src/sim/world';
import { mapLegend, minimapMarkerHint } from '../src/ui/Minimap';

describe('minimap marker key', () => {
  it('names the tick and ring devices on the full map', () => {
    const legend = mapLegend();
    expect(legend).toContain('pulsing ring: unclaimed stop');
    expect(legend).toContain('gold tick: cleared');
    expect(legend).toContain('cyan tick: secrets left');
  });

  it('stays quiet until a marker is actually on the HUD minimap', () => {
    const world = new World(createRun(7, []));
    for (const item of world.interactables) item.used = true;
    expect(minimapMarkerHint(world)).toBeNull();
    const room = world.floor.rooms.find((r) => r.kind === 'combat')!;
    world.rooms[room.id].phase = 'cleared';
    world.visited[room.id] = true;
    expect(minimapMarkerHint(world)).toContain('Gold tick: cleared');
  });
});
