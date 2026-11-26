import { describe, expect, it } from 'vitest';
import { NO_INPUT } from '../../src/sim/entities';
import { createRun } from '../../src/sim/run';
import { World } from '../../src/sim/world';
import { WEAPONS } from '../../src/sim/weapons';

const DT = 1 / 60;

/** A depth-6 world stripped of its roster, with the walker aimed along +x. */
function bare(weapon: (typeof WEAPONS)[number]['id']): World {
  const run = createRun(5, [], 'normal');
  run.depth = 6;
  const world = new World(run);
  world.enemies.length = 0;
  world.hazards.length = 0;
  const p = world.player;
  p.weapon = weapon;
  p.artCooldown = 0;
  p.health = p.stats.maxHealth = 1e6;
  return world;
}

/** Input aimed straight along +x: updatePlayer derives aim from the pointer. */
const AIM_RIGHT = (world: World) => ({
  ...NO_INPUT,
  aimX: world.player.x + 100,
  aimY: world.player.y,
});

/**
 * Fires one art at an enemy pinned `offsetX` to the walker's right and reports
 * the health it lost. The enemy is stepped past its spawn fade-in first
 * (damageEnemy refuses a spawning enemy by design) and then re-pinned, so it
 * cannot drift into range and mask a radius that is too short.
 */
function artDamage(weapon: (typeof WEAPONS)[number]['id'], offsetX: number): number {
  const world = bare(weapon);
  const p = world.player;
  const enemy = world.spawnEnemy('scavenger', p.x + offsetX, p.y, 0)!;
  for (let i = 0; i < 120 && enemy.state === 'spawning'; i++) world.step(NO_INPUT, DT);
  enemy.x = p.x + offsetX;
  enemy.y = p.y;
  p.artCooldown = 0;
  p.stagger = 0;
  const before = enemy.health;
  world.step({ ...AIM_RIGHT(world), art: true }, DT);
  return before - enemy.health;
}

describe('every stance art actually lands on an enemy in front of the walker', () => {
  it('hits with each stance at a distance the art says it reaches', () => {
    // Sword nova 120, greatsword quake 165, spear pierce 150 along the aim line.
    expect(artDamage('sword', 90), 'sword art did no damage').toBeGreaterThan(0);
    expect(artDamage('greatsword', 140), 'greatsword art did no damage').toBeGreaterThan(0);
    expect(artDamage('spear', 120), 'spear art did no damage').toBeGreaterThan(0);
  });

  it('does not reach past its own radius', () => {
    // A radius typo that hit everything would be as wrong as one that hit nothing.
    expect(artDamage('sword', 200)).toBe(0);
    expect(artDamage('spear', 260)).toBe(0);
  });

  it('goes on cooldown, so the art cannot be spammed', () => {
    const world = bare('sword');
    const p = world.player;
    world.step({ ...AIM_RIGHT(world), art: true }, DT);
    expect(p.artCooldown).toBeGreaterThan(0);
    const enemy = world.spawnEnemy('scavenger', p.x + 60, p.y, 0)!;
    for (let i = 0; i < 120 && enemy.state === 'spawning'; i++) world.step(NO_INPUT, DT);
    enemy.x = p.x + 60;
    enemy.y = p.y;
    const before = enemy.health;
    world.step({ ...AIM_RIGHT(world), art: true }, DT);
    expect(enemy.health).toBe(before);
  });
});
