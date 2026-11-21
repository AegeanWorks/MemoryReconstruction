import { describe, expect, it } from 'vitest';
import { World } from '../../src/sim/world';
import { createRun } from '../../src/sim/run';
import type { Difficulty } from '../../src/sim/run';

/**
 * Spawns a named creature at a given depth and difficulty. Elites are stripped by
 * picking a seed that does not roll one, so `maxHealth` reflects the depth term
 * alone rather than the 1.6x elite multiplier on top of it.
 */
function spawn(
  depth: number,
  difficulty: Difficulty,
  defId: string
): { maxHealth: number; elite: boolean } {
  for (let seed = 1; seed <= 60; seed++) {
    const run = createRun(seed, [], difficulty);
    run.depth = depth;
    const world = new World(run);
    const enemy = world.spawnEnemy(defId, 400, 400, -1);
    if (!enemy.elite) return { maxHealth: enemy.maxHealth, elite: false };
  }
  throw new Error(`every seed rolled an elite at depth ${depth}`);
}

describe('depth scaling at spawn', () => {
  it('adds 22% enemy health per section for the same creature', () => {
    const base = spawn(0, 'normal', 'scavenger').maxHealth;
    for (const depth of [5, 10, 19]) {
      const deep = spawn(depth, 'normal', 'scavenger').maxHealth;
      expect(deep / base, `depth ${depth}`).toBeCloseTo(1 + 0.22 * depth, 2);
    }
  });

  it('softens hides on story and thickens them on nightmare', () => {
    const normal = spawn(5, 'normal', 'scavenger').maxHealth;
    const story = spawn(5, 'story', 'scavenger').maxHealth;
    const nightmare = spawn(5, 'nightmare', 'scavenger').maxHealth;
    expect(story / normal).toBeCloseTo(0.85, 2);
    expect(nightmare / normal).toBeCloseTo(1.25, 2);
  });

  it('never marks a depth-0 creature elite but does deeper in', () => {
    // Depth 0 skips the elite roll entirely, so the flag can only be false.
    for (let seed = 1; seed <= 40; seed++) {
      const run = createRun(seed, [], 'normal');
      const world = new World(run);
      expect(world.spawnEnemy('scavenger', 400, 400, -1).elite, `seed ${seed}`).toBe(false);
    }
    // Deeper sections do produce elites across a spread of seeds.
    let elites = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const run = createRun(seed, [], 'normal');
      run.depth = 18;
      const world = new World(run);
      if (world.spawnEnemy('gutter_runner', 400, 400, -1).elite) elites++;
    }
    expect(elites).toBeGreaterThan(0);
  });
});
