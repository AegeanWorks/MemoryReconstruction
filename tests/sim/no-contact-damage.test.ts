import { describe, expect, it } from 'vitest';
import { World } from '../../src/sim/world';
import { createRun } from '../../src/sim/run';
import { FLOOR_PLANS, allEnemyIds } from '../../src/sim/content';

/**
 * The README promises "every enemy attack has a red ground telegraph ... before
 * it lands; enemies never deal contact damage". Nothing guarded that across the
 * roster: a new species (or an elite variant) with a proximity tick would break
 * a core combat-readability guarantee with every existing test still green.
 *
 * The shortest windup the sim knows is 0.4 s (lunge and blink), so any damage
 * inside the first 0.35 s of an enemy standing on an idle walker cannot have
 * come from a telegraphed attack.
 */
const IDLE = {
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

/** Frames in 0.35 s at the fixed 1/60 s step, rounded down. */
const FLOOR_FRAMES = 21;

/** A depth-6 world with its own roster removed, so one probe subject remains. */
function bareWorld(): World {
  const run = createRun(5, [], 'normal');
  run.depth = 6;
  const world = new World(run);
  world.enemies.length = 0;
  world.hazards.length = 0;
  return world;
}

/** The frame index of the first health loss, or -1 when none lands. */
function firstDamageFrame(world: World, frames: number): number {
  const player = world.player;
  const health = player.health;
  for (let frame = 0; frame < frames; frame++) {
    world.step(IDLE, 1 / 60);
    if (player.health < health) return frame;
    expect(Number.isFinite(player.health), 'health became non-finite').toBe(true);
  }
  return -1;
}

describe('no enemy deals contact damage', () => {
  it('never damages an idle walker before the shortest telegraphed windup', () => {
    const early: string[] = [];
    for (const id of allEnemyIds()) {
      for (const elite of [false, true]) {
        const world = bareWorld();
        const player = world.player;
        player.health = player.stats.maxHealth;
        // Stand the subject exactly on the walker, the worst case for a
        // proximity tick and the position no telegraph can justify.
        if (!world.spawnEnemy(id, player.x, player.y, 0, elite)) continue;
        const frame = firstDamageFrame(world, 180);
        if (frame >= 0 && frame < FLOOR_FRAMES)
          early.push(`${id}${elite ? ' (elite)' : ''} hit on frame ${frame}`);
      }
    }
    expect(early).toEqual([]);
  }, 240000);

  it('never damages an idle walker on the first frames of a guardian fight', () => {
    const early: string[] = [];
    for (const plan of FLOOR_PLANS) {
      const world = bareWorld();
      const player = world.player;
      player.health = player.stats.maxHealth = 1000000;
      player.stats.damageReduction = 0;
      if (!world.spawnEnemy(plan.boss, player.x, player.y, 0, true)) continue;
      const frame = firstDamageFrame(world, 240);
      if (frame >= 0 && frame < FLOOR_FRAMES)
        early.push(`${plan.boss} (section ${plan.depth + 1}) hit on frame ${frame}`);
    }
    expect(early).toEqual([]);
  }, 240000);
});
