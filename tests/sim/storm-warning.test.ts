import { describe, expect, it } from 'vitest';
import { NO_INPUT } from '../../src/sim/entities';
import { createRun } from '../../src/sim/run';
import { World } from '../../src/sim/world';

const DT = 1 / 60;

function stormWorld(): { world: World; roomId: number } {
  const run = createRun(20261107, []);
  run.depth = 10;
  const world = new World(run);
  const room = world.floor.rooms.find((r) => r.kind === 'combat')!;
  const state = world.rooms[room.id];
  state.ambushed = true; // skip the earlier ambush branch
  state.wavesLeft = 0;
  world.rng.chance = () => true;
  (world as unknown as { clearRoom: (r: typeof room) => void }).clearRoom(room);
  return { world, roomId: room.id };
}

describe('memory storm warning', () => {
  it('gives the surprise pack a readable spawning window', () => {
    const { world, roomId } = stormWorld();
    const pack = world.enemies.filter((e) => e.roomId === roomId);
    expect(pack.length).toBeGreaterThan(0);
    expect(pack.every((e) => e.state === 'spawning')).toBe(true);
    expect(Math.min(...pack.map((e) => e.stateTime))).toBeGreaterThanOrEqual(0.5);
  });

  it('activates the pack after the warning, not in the notice frame', () => {
    const { world, roomId } = stormWorld();
    const pack = world.enemies.filter((e) => e.roomId === roomId);
    expect(pack.every((e) => e.state === 'spawning')).toBe(true);
    for (let i = 0; i < 45; i++) world.step(NO_INPUT, DT);
    expect(pack.some((e) => e.state !== 'spawning')).toBe(true);
  });
});
