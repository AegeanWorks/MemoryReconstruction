import { describe, expect, it } from 'vitest';
import { World } from '../../src/sim/world';
import { createRun } from '../../src/sim/run';
import { Tile } from '../../src/sim/tiles';

/** Finds a floor that holds a sealed vault, scanning run seeds at depth 3. */
function floorWithSealedVault(): { world: World; vault: any; seed: number } {
  for (let seed = 1; seed <= 20; seed++) {
    const run = createRun(seed, [], 'normal');
    run.depth = 3;
    const world = new World(run) as any;
    const vault = world.floor.rooms.find((room: any) => room.kind === 'vault');
    if (vault) return { world, vault, seed };
  }
  throw new Error('no depth-3 seed produced a sealed vault');
}

describe('a sealed vault', () => {
  it('is walled shut at every doorway until the lever opens it', () => {
    const { world, vault } = floorWithSealedVault();
    const doorTiles: Array<{ x: number; y: number }> = vault.doors.flatMap((d: any) => d.tiles);

    expect(vault.sealed).toBe(true);
    expect(vault.secretTiles.length).toBeGreaterThan(0);
    // Sealed means the way in is a wall, which is why floor reachability tests
    // are allowed to exempt vaults.
    expect(doorTiles.every((t) => world.grid.get(t.x, t.y) === Tile.Wall)).toBe(true);
  });

  it('becomes a real room once the lever is pulled', () => {
    const { world, vault } = floorWithSealedVault();
    const doorTiles: Array<{ x: number; y: number }> = vault.doors.flatMap((d: any) => d.tiles);

    world.openVault(vault);

    expect(vault.sealed).toBe(false);
    expect(vault.secretTiles).toBeUndefined();
    expect(doorTiles.every((t) => world.grid.get(t.x, t.y) !== Tile.Wall)).toBe(true);
  });

  it('opens only once, so a second pull cannot disturb the revealed room', () => {
    const { world, vault } = floorWithSealedVault();
    const doorTiles: Array<{ x: number; y: number }> = vault.doors.flatMap((d: any) => d.tiles);
    world.openVault(vault);
    const afterFirst = doorTiles.map((t) => world.grid.get(t.x, t.y));

    world.openVault(vault);
    const afterSecond = doorTiles.map((t) => world.grid.get(t.x, t.y));

    expect(afterSecond).toEqual(afterFirst);
  });
});
