import { describe, expect, it } from 'vitest';
import { NO_INPUT, type Hazard } from '../../src/sim/entities';
import { createRun } from '../../src/sim/run';
import { World } from '../../src/sim/world';

const DT = 1 / 60;

function newWorld(seed = 1234, depth = 0): World {
  const run = createRun(seed, []);
  run.depth = depth;
  return new World(run);
}

/** A lingering ground patch centred exactly on the walker. */
function groundPatch(kind: 'ice' | 'mud', x: number, y: number): Hazard {
  return {
    id: 9001,
    kind,
    x,
    y,
    radius: 80,
    roomId: 0,
    phase: 'idle',
    timer: 30,
    period: 0,
    damage: 0,
    hp: 0,
    maxHp: 0,
    disabled: false,
  };
}

/** Steps the world with the patch in place and reports the freeze/mud timers. */
function statusAfterPatch(kind: 'ice' | 'mud', disabled: boolean): number {
  const world = newWorld();
  world.hazards.length = 0;
  const p = world.player;
  const patch = groundPatch(kind, p.x, p.y);
  patch.disabled = disabled;
  world.hazards.push(patch);
  if (disabled) {
    world.disableHazards(undefined);
    // The lever's disarm must be the only difference between the two runs.
    expect(world.hazards[0].disabled).toBe(true);
  } else {
    expect(world.hazards[0].disabled).toBe(false);
  }
  for (let i = 0; i < 10; i++) world.step(NO_INPUT, DT);
  return (kind === 'ice' ? p.status?.freeze : p.status?.mud) ?? 0;
}

describe('a disarmed room really falls quiet', () => {
  it('a live ice patch freezes the walker standing on it', () => {
    // Proves the measurement works: without the lever the patch does apply.
    expect(statusAfterPatch('ice', false)).toBeGreaterThan(0);
  });

  it('a live mud patch slows the walker standing on it', () => {
    expect(statusAfterPatch('mud', false)).toBeGreaterThan(0);
  });

  it('a levers ice patch no longer freezes the walker', () => {
    // disableHazards marks mud and ice as well (they are not breakables), and
    // updateHazards honours the flag - but updateGround, which owns the ground
    // effects, never read it, so pulling a lever reported "the room falls
    // quiet" while its ice kept freezing anyone who walked across it.
    expect(statusAfterPatch('ice', true)).toBe(0);
  });

  it('a levers mud patch no longer slows the walker', () => {
    expect(statusAfterPatch('mud', true)).toBe(0);
  });
});
