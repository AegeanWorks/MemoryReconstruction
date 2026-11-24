import { describe, expect, it } from 'vitest';
import { createRun } from '../../src/sim/run';
import { World } from '../../src/sim/world';

const TILE = 32;

function crampedWorld() {
  const world = new World(createRun(20261107, []));
  const room = world.floor.rooms.find((r) => r.kind === 'combat')!;
  const cx = (room.x + room.w / 2) * TILE;
  const cy = (room.y + room.h / 2) * TILE;
  world.player.x = cx;
  world.player.y = cy;
  // Only tiles inside 140px of the walker are walkable: the preferred 40-attempt
  // loop can never find a spot, but a relaxed fallback should.
  world.grid.isSolid = (tx: number, ty: number): boolean =>
    Math.hypot((tx + 0.5) * TILE - cx, (ty + 0.5) * TILE - cy) >= 140;
  return { world, room, cx, cy };
}

describe('wave spawn fallback', () => {
  it('finds a nearby walkable tile when none is far enough away', () => {
    const { world, room, cx, cy } = crampedWorld();
    const spawn = (
      world as unknown as {
        spawnPoint: (r: typeof room) => { x: number; y: number } | undefined;
      }
    ).spawnPoint(room);
    expect(spawn).toBeDefined();
    expect(Math.hypot(spawn!.x - cx, spawn!.y - cy)).toBeLessThan(140);
  });
});
