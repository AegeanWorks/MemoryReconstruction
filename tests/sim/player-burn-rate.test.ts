import { describe, expect, it } from 'vitest';
import { NO_INPUT } from '../../src/sim/entities';
import type { SimEvent } from '../../src/sim/events';
import { createRun } from '../../src/sim/run';
import { applyStatus, BURN_DPS, NO_STATUS } from '../../src/sim/status';
import { World } from '../../src/sim/world';

const DT = 1 / 60;

function burnFor(seconds: number): { lost: number; events: SimEvent[]; world: World } {
  const world = new World(createRun(4242, []));
  world.enemies.length = 0;
  world.hazards.length = 0;
  world.player.invulnerable = 0;
  world.player.status = applyStatus(NO_STATUS, 'burn', seconds);
  const start = world.player.health;
  const events: SimEvent[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    events.push(...world.step({ ...NO_INPUT }, DT));
  }
  return { lost: start - world.player.health, events, world };
}

describe('player burn pays the documented damage over time', () => {
  it('deals BURN_DPS across three seconds', () => {
    const { lost } = burnFor(3);
    expect(lost).toBeCloseTo(BURN_DPS * 3, 0);
  });

  it('does not fire full-hit cues for damage over time', () => {
    const { events } = burnFor(3);
    expect(events.filter((event) => event.type === 'playerHurt')).toHaveLength(0);
    expect(events.filter((event) => event.type === 'shake')).toHaveLength(0);
  });

  it('does not grant invulnerability frames or break a rage stance', () => {
    const world = new World(createRun(4242, []));
    world.enemies.length = 0;
    world.hazards.length = 0;
    world.player.invulnerable = 0;
    world.player.rage = 'frenzy';
    world.player.status = applyStatus(NO_STATUS, 'burn', 1);
    for (let i = 0; i < 60; i++) world.step({ ...NO_INPUT }, DT);
    expect(world.player.invulnerable).toBeLessThanOrEqual(0);
    expect(world.player.rage).toBe('frenzy');
    expect(world.player.burnCarry).toBe(0);
  });
});
