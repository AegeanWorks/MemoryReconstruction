import { describe, expect, it } from 'vitest';
import { createRun } from '../../src/sim/run';
import { World } from '../../src/sim/world';
import { FINAL_DEPTH, FLOOR_PLANS } from '../../src/sim/content';

/** Builds a floor at a depth without going through the Sanctuary. */
function floorAt(depth: number, seed: number): World {
  const run = createRun(seed, [], 'normal');
  run.depth = depth;
  return new World(run);
}

/** Echo Trials are a single room that is both the entrance and the boss arena. */
const BOSS_ONLY_DEPTHS = FLOOR_PLANS.filter((plan) => plan.bossOnly).map((plan) => plan.depth);

describe('the guaranteed merchant reaches every floor', () => {
  it('places a merchant on every floor depth, including the Echo Trials', () => {
    // The old coverage only built depth-0 floors, so the trial floors had no
    // stall at all: their single boss room matched none of the host kinds.
    for (let depth = 0; depth <= FINAL_DEPTH; depth++) {
      for (const seed of [1, 7, 13]) {
        const world = floorAt(depth, seed);
        const merchants = world.interactables.filter((item) => item.kind === 'merchant');
        expect(merchants.length, `depth ${depth} seed ${seed} has no merchant`).toBeGreaterThan(0);
      }
    }
  });

  it('keeps every merchant reachable from the walker without shadowing a neighbour', () => {
    // nearbyInteractable resolves the first fresh interactable in range, so a
    // stall inside one interact radius of the waystone or the wayfarer would
    // make one of the two unreachable even though both exist.
    for (const depth of BOSS_ONLY_DEPTHS) {
      for (const seed of [1, 3, 5, 8]) {
        const world = floorAt(depth, seed);
        const room = world.floor.rooms[world.floor.startRoom];
        const merchant = world.interactables.find((item) => item.kind === 'merchant');
        expect(merchant, `depth ${depth} seed ${seed}: no merchant`).toBeDefined();
        expect(merchant!.roomId, `depth ${depth} seed ${seed}: stall outside the trial room`).toBe(
          room.id
        );
        const all = world.interactables.slice();
        for (const other of all.filter((item) => item.kind !== 'merchant')) {
          // Resolve the pair alone, so no unrelated prompt can answer instead.
          world.interactables.splice(0, world.interactables.length, merchant!, other);
          const p = world.player;
          p.x = merchant!.x;
          p.y = merchant!.y;
          expect(
            world.nearbyInteractable(),
            `depth ${depth} seed ${seed}: stall shadowed by ${other.kind}`
          ).toBe(merchant);
          p.x = other.x;
          p.y = other.y;
          expect(
            world.nearbyInteractable(),
            `depth ${depth} seed ${seed}: ${other.kind} shadowed by the stall`
          ).toBe(other);
          world.interactables.splice(0, world.interactables.length, ...all);
        }
      }
    }
  });
});
