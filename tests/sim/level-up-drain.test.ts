import { describe, expect, it } from 'vitest';
import { NO_INPUT } from '../../src/sim/entities';
import { createRun } from '../../src/sim/run';
import { World } from '../../src/sim/world';

const DT = 1 / 60;

/** A depth-6 world stripped of its roster, so only probe enemies exist. */
function bare(): World {
  const run = createRun(5, [], 'normal');
  run.depth = 6;
  const world = new World(run);
  world.enemies.length = 0;
  world.hazards.length = 0;
  world.player.health = world.player.stats.maxHealth = 1e6;
  return world;
}

/** Total upgrade stacks the walker holds. */
function stacks(world: World): number {
  return Object.values(world.player.upgrades).reduce((sum, n) => sum + (n ?? 0), 0);
}

/**
 * Kills one scavenger, stepping it past its spawn fade-in first because
 * damageEnemy refuses a spawning enemy.
 */
function killOne(world: World): boolean {
  const p = world.player;
  const enemy = world.spawnEnemy('scavenger', p.x + 40, p.y, 0);
  if (!enemy) return false;
  for (let t = 0; t < 120 && enemy.state === 'spawning'; t++) world.step(NO_INPUT, DT);
  world.damageEnemy(enemy, 99999, 'melee', false, 0);
  world.step(NO_INPUT, DT);
  return true;
}

/** Kills scavengers until the walker has a pending card (level 2 costs 42 xp, a scavenger gives 25). */
function killUntilChoice(world: World): void {
  for (let i = 0; i < 10 && world.run.pendingChoices.length === 0; i++) killOne(world);
}

describe('every level-up card is spent exactly once', () => {
  it('drains exactly one card and grants exactly one stack per pick', () => {
    // Verified end-to-end in the browser against the built bundle; pinned here
    // so the sim half cannot regress. The UI's deliberate-click guard is a
    // separate concern: it limits how fast a player may pick, never how many
    // picks are owed. The sim pauses while a card is pending, so a kill that
    // levels the walker banks exactly one card at a time.
    const world = bare();
    let picks = 0;
    for (let round = 0; round < 12 && picks < 3; round++) {
      expect(killOne(world), 'a scavenger should spawn').toBe(true);
      // Bounded: a bug that fails to spend a card must fail the test, not hang it.
      for (let guard = 0; guard < 20 && world.run.pendingChoices.length > 0; guard++) {
        const pending = world.run.pendingChoices.length;
        const choice = world.run.pendingChoices[0];
        expect(choice.options.length, 'a card must offer at least one option').toBeGreaterThan(0);
        const before = stacks(world);
        world.chooseUpgrade(choice.options[0]);
        expect(world.run.pendingChoices.length, 'a pick spends one card').toBe(pending - 1);
        expect(stacks(world), 'a pick grants one stack').toBe(before + 1);
        picks++;
      }
    }
    expect(picks, 'kills should have levelled the walker a few times').toBeGreaterThanOrEqual(3);
    expect(world.run.pendingChoices.length).toBe(0);
    expect(world.awaitingChoice).toBe(false);
  });

  it('resumes play once the last card is spent', () => {
    const world = bare();
    killUntilChoice(world);
    expect(world.awaitingChoice).toBe(true);
    for (let guard = 0; guard < 20 && world.run.pendingChoices.length > 0; guard++)
      world.chooseUpgrade(world.run.pendingChoices[0].options[0]);
    // A frame must advance normally instead of re-opening a choice.
    world.step(NO_INPUT, DT);
    expect(world.awaitingChoice).toBe(false);
  });

  it('dismisses an empty offer without granting a stack', () => {
    // restoreRun can leave an offer with no options; the screen shows Continue
    // and calls chooseUpgrade(''), which must close the card without a stack.
    const world = bare();
    killUntilChoice(world);
    expect(world.awaitingChoice).toBe(true);
    const pending = world.run.pendingChoices.length;
    const before = stacks(world);
    world.run.pendingChoices[0].options.length = 0;
    world.chooseUpgrade('');
    expect(world.run.pendingChoices.length).toBe(pending - 1);
    expect(stacks(world)).toBe(before);
  });
});
