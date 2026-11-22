import { describe, expect, it } from 'vitest';
import { NO_INPUT } from '../../src/sim/entities';
import type { InputFrame } from '../../src/sim/entities';
import { roomCentrePx } from '../../src/sim/dungeon';
import { createRun } from '../../src/sim/run';
import { refreshStats } from '../../src/sim/player';
import { BASE_STATS, computeStats } from '../../src/sim/upgrades';
import { World } from '../../src/sim/world';

function dashFrame(upgrades: Record<string, number>): number {
  const run = createRun(41, []);
  const world = new World(run);
  const p = run.player;
  p.upgrades = { ...upgrades };
  refreshStats(p);
  // Stand in the start room, clear of enemies, and dash east for one frame.
  const centre = roomCentrePx(world.floor.rooms[world.floor.startRoom]);
  p.x = centre.x;
  p.y = centre.y;
  p.dashCharges = p.stats.dashCharges;
  const start = { x: p.x, y: p.y };
  const input: InputFrame = { ...NO_INPUT, moveX: 1, dash: true };
  world.step(input, 1 / 60);
  return Math.hypot(p.x - start.x, p.y - start.y);
}

describe('dash reach', () => {
  it('starts at the base reach and adds one reach per rank up to three', () => {
    expect(computeStats({}).dashDistance).toBe(BASE_STATS.dashDistance);
    expect(computeStats({ dash_reach: 1 }).dashDistance).toBe(2);
    expect(computeStats({ dash_reach: 2 }).dashDistance).toBe(3);
    // Junk stacks in a save cannot push the dash past three times the base.
    expect(computeStats({ dash_reach: 9 }).dashDistance).toBe(3);
  });

  it('carries the walker two and then three times as far in the same dash time', () => {
    const base = dashFrame({});
    const twice = dashFrame({ dash_reach: 1 });
    const thrice = dashFrame({ dash_reach: 2 });
    expect(base).toBeGreaterThan(0);
    expect(twice / base).toBeGreaterThan(1.85);
    expect(twice / base).toBeLessThan(2.15);
    expect(thrice / base).toBeGreaterThan(2.8);
    expect(thrice / base).toBeLessThan(3.2);
  });

  it('keeps the dash time, so the invulnerability window does not grow with reach', () => {
    const run = createRun(41, []);
    const world = new World(run);
    const p = run.player;
    p.upgrades = { dash_reach: 2 };
    refreshStats(p);
    const centre = roomCentrePx(world.floor.rooms[world.floor.startRoom]);
    p.x = centre.x;
    p.y = centre.y;
    p.dashCharges = p.stats.dashCharges;
    world.step({ ...NO_INPUT, moveX: 1, dash: true }, 1 / 60);
    const remaining = p.dashTime;
    expect(remaining).toBeGreaterThan(0);
    expect(remaining).toBeLessThan(0.17);
    // One dash, one charge, whatever the reach.
    expect(p.stats.dashCharges).toBe(BASE_STATS.dashCharges);
  });

  it('dashes in a Sanctuary room, outside any fight', () => {
    const run = createRun(41, []);
    const world = new World(run, { sanctuary: true, building: 'archivist' });
    const p = world.player;
    p.upgrades = { dash_reach: 2 };
    refreshStats(p);
    p.dashCharges = p.stats.dashCharges;
    world.step({ ...NO_INPUT, moveX: 1, dash: true }, 1 / 60);
    expect(world.mode).toBe('sanctuary');
    // The dash state and a spent charge prove the ability is live outside a fight.
    expect(p.action).toBe('dash');
    expect(p.dashTime).toBeGreaterThan(0);
    expect(p.dashCharges).toBeLessThan(p.stats.dashCharges);
  });
});
