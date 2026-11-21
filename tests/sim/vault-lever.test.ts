import { describe, expect, it } from 'vitest';
import { World } from '../../src/sim/world';
import { createRun } from '../../src/sim/run';
import { Tile } from '../../src/sim/tiles';

const INPUT = {
  moveX: 0,
  moveY: 0,
  aimX: 1,
  aimY: 0,
  attack: false,
  bolt: false,
  dash: false,
  interact: false,
  potion: false,
  manaPotion: false,
  bomb: false,
  trap: false,
  art: false,
  rage: false,
  weapon: 0,
};

/** Finds a depth-3 floor holding a sealed vault and its lever. */
function vaultFloor(): { world: World; vault: any; lever: any } {
  for (let seed = 1; seed <= 20; seed++) {
    const run = createRun(seed, [], 'normal');
    run.depth = 3;
    const world = new World(run);
    const vault = world.floor.rooms.find((room: any) => room.kind === 'vault');
    if (!vault) continue;
    const lever = world.interactables.find(
      (i: any) => i.kind === 'lever' && i.roomId === vault.id
    );
    if (lever) return { world, vault, lever };
  }
  throw new Error('no depth-3 seed produced a sealed vault with a lever');
}

/**
 * Stands the walker on the lever and presses interact. Other interactables are
 * removed first so `nearbyInteractable` can only resolve to the lever.
 */
function pullLever(world: World, lever: any): void {
  // `interactables` is a readonly array, so clear it in place to leave the lever
  // as the only candidate `nearbyInteractable` can resolve.
  world.interactables.splice(0, world.interactables.length, lever);
  const p = world.player;
  p.x = lever.x;
  p.y = lever.y;
  world.step({ ...INPUT, interact: true }, 1 / 60);
}

describe('a sealed vault', () => {
  it('is walled shut at every doorway until the lever is pulled', () => {
    const { world, vault } = vaultFloor();
    const doors: Array<{ x: number; y: number }> = vault.doors.flatMap((d: any) => d.tiles);

    expect(vault.sealed).toBe(true);
    // Sealed means the way in is solid wall, which is why floor reachability
    // tests are allowed to exempt vaults.
    expect(doors.every((t) => world.grid.get(t.x, t.y) === Tile.Wall)).toBe(true);
  });

  it('opens when the walker presses interact at its lever', () => {
    const { world, vault, lever } = vaultFloor();
    const doors: Array<{ x: number; y: number }> = vault.doors.flatMap((d: any) => d.tiles);

    pullLever(world, lever);

    expect(lever.used).toBe(true);
    expect(vault.sealed).toBe(false);
    expect(vault.secretTiles).toBeUndefined();
    expect(doors.every((t) => world.grid.get(t.x, t.y) !== Tile.Wall)).toBe(true);
  });

  it('does not disturb the revealed room when the lever is used again', () => {
    const { world, vault, lever } = vaultFloor();
    const doors: Array<{ x: number; y: number }> = vault.doors.flatMap((d: any) => d.tiles);
    pullLever(world, lever);
    const opened = doors.map((t) => world.grid.get(t.x, t.y));

    // A used lever no longer resolves as an interactable, so a second press
    // cannot reach it at all.
    pullLever(world, lever);
    expect(doors.map((t) => world.grid.get(t.x, t.y))).toEqual(opened);
  });
});
