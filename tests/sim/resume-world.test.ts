import { describe, expect, it } from 'vitest';
import { SaveStore, defaultMeta, type KeyValueStore } from '../../src/save/SaveStore';
import { createRun } from '../../src/sim/run';
import { NO_INPUT } from '../../src/sim/entities';
import { World } from '../../src/sim/world';
import { FLOOR_PLANS } from '../../src/sim/content';

const DT = 1 / 60;

class MemoryStore implements KeyValueStore {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

/**
 * The Continue path: a run saved at a section entrance, loaded back, and
 * rebuilt into a World. The App does exactly `new World(this.store.loadRun())`
 * (App.enterFloor), and no test covered it - a broken resume loses a player's
 * expedition, which is the most severe thing this game can do.
 */
function resumeAt(depth: number): { world: World; saved: ReturnType<SaveStore['loadRun']> } {
  const store = new SaveStore(new MemoryStore());
  store.saveMeta(defaultMeta());
  const run = createRun(4242, []);
  run.depth = depth;
  expect(store.saveRun(run)).toBe(true);
  const saved = store.loadRun();
  expect(saved, 'a saved run must load back').toBeDefined();
  return { world: new World(saved!), saved };
}

describe('a saved expedition can be resumed into a playable world', () => {
  it('rebuilds the same section with the walker standing on open ground', () => {
    for (const depth of [0, 4, 12, 26]) {
      const { world, saved } = resumeAt(depth);
      const plan = FLOOR_PLANS[depth];
      expect(saved!.depth).toBe(depth);
      expect(saved!.seed).toBe(4242);
      expect(world.plan.biome).toBe(plan.biome);
      // The walker must not be embedded in rock, or nothing can be played.
      expect(
        world.grid.isSolidAtPixel(world.player.x, world.player.y, 'player'),
        `section ${depth + 1}: walker spawned inside a wall`
      ).toBe(false);
      // A resumed section still offers its guaranteed stall and waystone, and
      // the spawn room is where the walker stands.
      expect(world.interactables.some((i) => i.kind === 'merchant')).toBe(true);
      expect(world.interactables.some((i) => i.kind === 'waystone')).toBe(true);
      expect(world.floorObjectives().roomsTotal).toBeGreaterThan(0);
    }
  });

  it('advances a resumed world without throwing', () => {
    const { world } = resumeAt(6);
    // A second of play must be clean: spawning, pathing, pickups, hazards.
    expect(() => {
      for (let i = 0; i < 60; i++) world.step(NO_INPUT, DT);
    }).not.toThrow();
    expect(Number.isFinite(world.player.health)).toBe(true);
  });

  it('does not pay the floor bonus merely by resuming', () => {
    // The save is taken at the section entrance, so a resume replays the
    // section from the start: building the world must grant nothing.
    const { world } = resumeAt(8);
    expect(world.floorObjectives().claimed).toBe(false);
    expect(world.run.stats.floorsRestored).toBe(0);
  });

  it('keeps the walker exactly as the save recorded it', () => {
    const store = new SaveStore(new MemoryStore());
    store.saveMeta(defaultMeta());
    const run = createRun(99, []);
    run.depth = 5;
    run.player.health = 41;
    run.player.shards = 77;
    run.player.weapon = 'greatsword';
    store.saveRun(run);
    const resumed = new World(store.loadRun()!);
    expect(resumed.player.weapon).toBe('greatsword');
    expect(resumed.player.shards).toBe(77);
    // Health is capped by the current max at most; a legal value survives.
    expect(resumed.player.health).toBe(41);
  });
});
