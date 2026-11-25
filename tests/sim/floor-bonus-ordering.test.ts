import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { roomCentrePx } from '../../src/sim/dungeon';
import { NO_INPUT } from '../../src/sim/entities';
import type { SimEvent } from '../../src/sim/events';
import { createRun } from '../../src/sim/run';
import { TILE_SIZE } from '../../src/sim/tiles';
import { World } from '../../src/sim/world';

const DT = 1 / 60;

function newWorld(seed = 1234, depth = 0): World {
  const run = createRun(seed, []);
  run.depth = depth;
  return new World(run);
}

function stepFor(world: World, seconds: number, input: Partial<typeof NO_INPUT> = {}): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++)
    events.push(...world.step({ ...NO_INPUT, ...input }, DT));
  return events;
}

function teleportToRoom(world: World, kind: string): number {
  const room = world.floor.rooms.find((r) => r.kind === kind)!;
  const c = roomCentrePx(room);
  world.player.x = c.x;
  world.player.y = c.y + TILE_SIZE;
  return room.id;
}

function clearChoices(world: World): void {
  while (world.awaitingChoice) world.chooseUpgrade(world.run.pendingChoices[0].options[0]);
}

/** Kills every enemy in the active room, wave after wave, until it clears. */
function wipeRoom(world: World): SimEvent[] {
  const events: SimEvent[] = [];
  for (let guard = 0; guard < 40 && world.enemies.length > 0; guard++) {
    for (const enemy of [...world.enemies]) world.damageEnemy(enemy, 999999, 'melee', false, 0);
    clearChoices(world);
    events.push(...stepFor(world, 1.2));
  }
  return events;
}

/** Opens the floor's chest, if it has one, so only rooms decide completion. */
function openChest(world: World): void {
  const chest = world.interactables.find((i) => i.kind === 'chest');
  if (!chest) return;
  world.player.x = chest.x;
  world.player.y = chest.y + 20;
  world.step({ ...NO_INPUT, interact: true }, DT);
  clearChoices(world);
}

function objectiveRooms(world: World) {
  return world.floor.rooms.filter(
    (r) => r.kind === 'combat' || r.kind === 'boss' || r.kind === 'arena' || r.kind === 'colosseum'
  );
}

describe('the floor bonus is paid whichever room completes the objective', () => {
  it('pays when the last combat room is cleared after the guardian has fallen', () => {
    // The bonus used to be claimed only by the chest, a cache and the guardian.
    // With the chest already open and the guardian down first, the last combat
    // room completed the objective - the HUD showed it complete - and the
    // shards, potion and banked echoes were never paid.
    const world = newWorld();
    const combats = objectiveRooms(world).filter((room) => room.kind !== 'boss');
    expect(combats.length).toBeGreaterThan(0);
    for (const room of combats.slice(1)) world.rooms[room.id].phase = 'cleared';
    openChest(world);

    teleportToRoom(world, 'boss');
    stepFor(world, 2.4);
    const boss = world.activeBoss();
    expect(boss).toBeDefined();
    world.damageEnemy(boss!, 999999, 'melee', false, 0);
    clearChoices(world);
    stepFor(world, 1.2);
    expect(world.floorObjectives().complete).toBe(false);
    expect(world.run.stats.floorsRestored).toBe(0);

    const last = combats[0];
    const c = roomCentrePx(last);
    world.player.x = c.x;
    world.player.y = c.y + TILE_SIZE;
    const events = stepFor(world, 1.2);
    events.push(...wipeRoom(world));

    expect(world.floorObjectives().complete).toBe(true);
    expect(world.floorObjectives().claimed).toBe(true);
    expect(world.run.stats.floorsRestored).toBe(1);
    expect(events.some((e) => e.type === 'objectiveComplete')).toBe(true);
  }, 120000);

  it('pays when an arena guardian is the last objective cleared', () => {
    // Arena rooms are objectives too, and their clear never claimed the bonus.
    const world = newWorld(1234, 4);
    const arena = world.floor.rooms.find((room) => room.kind === 'arena');
    expect(arena, 'this seed and depth should build an arena').toBeDefined();
    for (const room of objectiveRooms(world))
      if (room.id !== arena!.id) world.rooms[room.id].phase = 'cleared';
    openChest(world);

    teleportToRoom(world, 'arena');
    stepFor(world, 2.4);
    const guardian = world.enemies.find((enemy) => enemy.state !== 'spawning');
    expect(guardian, 'the arena guardian should spawn').toBeDefined();
    world.damageEnemy(guardian!, 999999, 'melee', false, 0);
    clearChoices(world);
    stepFor(world, 1.2);
    wipeRoom(world);

    expect(world.floorObjectives().claimed).toBe(true);
    expect(world.run.stats.floorsRestored).toBe(1);
  }, 120000);

  it('never pays the bonus twice on one floor', () => {
    const world = newWorld();
    const combats = objectiveRooms(world).filter((room) => room.kind !== 'boss');
    for (const room of combats.slice(1)) world.rooms[room.id].phase = 'cleared';
    openChest(world);

    // Clear the last combat room first: the guardian still stands, so the
    // objective is not complete and nothing is paid yet.
    const first = combats[0];
    const c = roomCentrePx(first);
    world.player.x = c.x;
    world.player.y = c.y + TILE_SIZE;
    stepFor(world, 1.2);
    wipeRoom(world);
    expect(world.floorObjectives().complete).toBe(false);
    expect(world.run.stats.floorsRestored).toBe(0);

    // The guardian falling completes it and pays exactly once.
    teleportToRoom(world, 'boss');
    stepFor(world, 2.4);
    const boss = world.activeBoss();
    world.damageEnemy(boss!, 999999, 'melee', false, 0);
    clearChoices(world);
    stepFor(world, 1.2);
    expect(world.floorObjectives().claimed).toBe(true);
    expect(world.run.stats.floorsRestored).toBe(1);

    // Walking the floor afterwards (and any further interaction) cannot pay again.
    stepFor(world, 2);
    expect(world.run.stats.floorsRestored).toBe(1);
  }, 120000);

  it('pays when a mimic chest is the last thing the floor was waiting for', () => {
    // The mimic branch returns before the chest's own claim call, so a chest
    // that turns out to be a mimic as the last objective step completed the
    // floor and paid nothing.
    const world = newWorld();
    for (const room of objectiveRooms(world)) world.rooms[room.id].phase = 'cleared';
    const chest = world.interactables.find((i) => i.kind === 'chest')!;
    chest.mimic = true;
    world.player.x = chest.x;
    world.player.y = chest.y + 20;
    world.step({ ...NO_INPUT, interact: true }, DT);
    clearChoices(world);
    stepFor(world, 1);

    expect(world.floorObjectives().complete).toBe(true);
    expect(world.floorObjectives().claimed).toBe(true);
    expect(world.run.stats.floorsRestored).toBe(1);
  }, 120000);

  it('keeps the README from promising a chest-before-guardian order', () => {
    // The bonus pays whichever of the last room, the chest or the guardian
    // completes the set (the chest-after-guardian case is deliberately
    // generous), so the overview must not tell players they have to open the
    // chest first.
    const readme = readFileSync(join(__dirname, '../../README.md'), 'utf8');
    expect(readme).not.toContain('before the guardian falls');
    expect(readme).toContain('the order does not matter');
  });
});
