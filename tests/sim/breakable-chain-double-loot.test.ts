import { describe, expect, it } from 'vitest';
import { NO_INPUT } from '../../src/sim/entities';
import { createRun } from '../../src/sim/run';
import { World } from '../../src/sim/world';

function chainWorld() {
  const world = new World(createRun(4242, []));
  world.hazards.length = 0;
  const x = world.player.x;
  const y = world.player.y;
  const roomId = world.floor.rooms[0].id;
  const base = {
    radius: 8,
    hp: 1,
    maxHp: 1,
    roomId,
    phase: 'idle',
    timer: 0,
    period: 0,
    disabled: false,
  };
  world.hazards.push({ ...base, id: 9001, kind: 'crystal', x: x + 8, y } as never);
  world.hazards.push({ ...base, id: 9002, kind: 'crate', x: x + 10, y } as never);
  world.hitHazards(x, y, 60, 50);
  return world.step({ ...NO_INPUT }, 1 / 60);
}

describe('breakable chains pay each hazard once', () => {
  it('does not pay a crate twice when a crystal chains into it in the same swing', () => {
    const events = chainWorld();
    const crateBursts = events.filter(
      (event) => event.type === 'hazardBurst' && event.kind === 'crate'
    );
    expect(crateBursts).toHaveLength(1);
  });

  it('still bursts the crystal once', () => {
    const events = chainWorld();
    const crystalBursts = events.filter(
      (event) => event.type === 'hazardBurst' && event.kind === 'crystal'
    );
    expect(crystalBursts).toHaveLength(1);
  });
});
