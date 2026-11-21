import { describe, expect, it } from 'vitest';
import { World } from '../../src/sim/world';
import { createRun } from '../../src/sim/run';
import { roomCentrePx } from '../../src/sim/dungeon';
import { TILE_SIZE } from '../../src/sim/tiles';
import type { InputFrame } from '../../src/sim/entities';

const NO_INPUT: InputFrame = {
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

/** A spear-armed walker standing in the start room with crits disabled. */
function spearWorld(): { world: any; p: any } {
  const run = createRun(11, [], 'normal');
  const world = new World(run) as any;
  const room = world.floor.rooms.find((r: any) => r.kind === 'start');
  const centre = roomCentrePx(room);
  const p = world.player;
  p.x = centre.x;
  p.y = centre.y + TILE_SIZE;
  p.weapon = 'spear';
  p.stats.critChance = 0;
  p.invulnerable = 999;
  world.enemies.length = 0;
  return { world, p };
}

/** Swings once at a target `distance` away and returns the damage it took. */
function damageAt(distance: number): number {
  const { world, p } = spearWorld();
  p.aim = 0;
  const target = world.spawnEnemy('scavenger', p.x + distance, p.y, -1);
  target.state = 'chase';
  target.cooldown = 999;
  const before = target.health;
  for (let i = 0; i < 40; i++) {
    world.step({ ...NO_INPUT, attack: true, aimX: p.x + 100, aimY: p.y }, 1 / 60);
    if (target.health < before) break;
  }
  return before - target.health;
}

describe('the spear rewards spacing', () => {
  it('bites harder near the tip of its reach than at the haft', () => {
    // Both distances land inside the spear's arc; the far one clears the 60% of
    // reach mark that grants the 1.2x tip bonus.
    const haft = damageAt(60);
    const tip = damageAt(95);
    expect(haft).toBeGreaterThan(0);
    expect(tip).toBeGreaterThan(haft);
  });

  it('lands the same damage across the haft, so only the tip is special', () => {
    expect(damageAt(20)).toBe(damageAt(60));
  });
});
