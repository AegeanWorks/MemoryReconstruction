import { describe, expect, it } from 'vitest';
import { generateFloor, type FloorMap, type MapLayout } from '../../src/sim/dungeon';
import { Tile } from '../../src/sim/tiles';

const layouts: MapLayout[] = [
  'branch',
  'ring',
  'spine',
  'grid',
  'diamond',
  'cross',
  'clover',
  'terrace',
  'atoll',
  'spire',
];

function isEnterable(tile: Tile): boolean {
  return tile === Tile.Floor || tile === Tile.Door || tile === Tile.Gate;
}

/** Every walkable tile connected to the start room, with doors treated as open. */
function floodedTiles(floor: FloorMap): Set<number> {
  const grid = floor.grid;
  const start = floor.rooms[floor.startRoom];
  const sx = start.x + Math.floor(start.w / 2);
  const sy = start.y + Math.floor(start.h / 2);
  const seen = new Set<number>([grid.index(sx, sy)]);
  const queue: Array<[number, number]> = [[sx, sy]];
  while (queue.length) {
    const [x, y] = queue.pop()!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (!grid.inBounds(nx, ny)) continue;
      const key = grid.index(nx, ny);
      if (seen.has(key)) continue;
      if (!isEnterable(grid.get(nx, ny))) continue;
      seen.add(key);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

/** A room counts as reached when any tile under its footprint is reachable. */
function roomReached(floor: FloorMap, id: number, flooded: Set<number>): boolean {
  const room = floor.rooms[id];
  for (let ty = room.y; ty < room.y + room.h; ty++) {
    for (let tx = room.x; tx < room.x + room.w; tx++) {
      if (flooded.has(floor.grid.index(tx, ty))) return true;
    }
  }
  return false;
}

describe('floor connectivity', () => {
  it('reaches every non-vault room from the start on all layouts', () => {
    const unreachable: string[] = [];
    for (const layout of layouts) {
      for (const depth of [1, 9, 18, 27]) {
        for (let seed = 1; seed <= 3; seed++) {
          const floor = generateFloor(seed * 7919 + depth, depth, { roomCount: 9, layout });
          const flooded = floodedTiles(floor);
          for (const room of floor.rooms) {
            // A vault is a solid wall block until its own lever opens it, so it
            // is unreachable by design at generation time. tests/sim/vault-lever
            // proves the doorway is walled while sealed and becomes a door once
            // the lever is pulled.
            if (room.kind === 'vault') continue;
            if (!roomReached(floor, room.id, flooded)) {
              unreachable.push(`${layout} d${depth} s${seed}: room ${room.id} (${room.kind})`);
            }
          }
        }
      }
    }
    expect(unreachable).toEqual([]);
  });

  it('always connects the start room to the boss room', () => {
    const unreachable: string[] = [];
    for (const layout of layouts) {
      for (const depth of [1, 13, 27]) {
        for (let seed = 1; seed <= 3; seed++) {
          const floor = generateFloor(seed * 104729 + depth, depth, { roomCount: 9, layout });
          if (!roomReached(floor, floor.bossRoom, floodedTiles(floor))) {
            unreachable.push(`${layout} d${depth} s${seed}`);
          }
        }
      }
    }
    expect(unreachable).toEqual([]);
  });
});
