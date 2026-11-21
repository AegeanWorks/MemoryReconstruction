import { describe, expect, it } from 'vitest';
import { World } from '../../src/sim/world';
import { createRun } from '../../src/sim/run';

/** A deep enough floor that the section's elite roll can actually fire. */
function deepWorld(seed: number): any {
  const run = createRun(seed, [], 'normal');
  run.depth = 10;
  return new World(run) as any;
}

describe('the elite override', () => {
  it('builds a normal creature when pinned false, whatever the seed', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const w = deepWorld(seed);
      w.enemies.length = 0;
      const enemy = w.spawnEnemy('scavenger', 400, 400, -1, false, 1, false);
      expect(enemy.elite, `seed ${seed}`).toBe(false);
    }
  });

  it('builds a genuine elite when pinned true', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const w = deepWorld(seed);
      w.enemies.length = 0;
      const normal = w.spawnEnemy('scavenger', 400, 400, -1, false, 1, false);
      const elite = w.spawnEnemy('scavenger', 500, 400, -1, false, 1, true);
      expect(elite.elite).toBe(true);
      expect(elite.maxHealth).toBe(Math.round(normal.maxHealth * 1.6));
    }
  });

  it('still rolls by chance when no override is given', () => {
    const flags = new Set<boolean>();
    for (let seed = 1; seed <= 60; seed++) {
      const w = deepWorld(seed);
      w.enemies.length = 0;
      flags.add(w.spawnEnemy('scavenger', 400, 400, -1).elite);
    }
    // A 36% roll over 60 seeds should show both outcomes.
    expect([...flags].sort()).toEqual([false, true]);
  });

  it('never marks a boss elite, even when pinned true', () => {
    // asBoss short-circuits the roll, so the flag stays off and the boss keeps
    // its authored profile rather than doubling its XP.
    const w = deepWorld(1);
    w.enemies.length = 0;
    const boss = w.spawnEnemy('crystal_golem', 400, 400, -1, true, 1, true);
    expect(boss.elite).toBe(false);
  });
});
