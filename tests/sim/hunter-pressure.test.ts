import { describe, expect, it } from 'vitest';
import { World } from '../../src/sim/world';
import { createRun } from '../../src/sim/run';
import { roomCentrePx } from '../../src/sim/dungeon';
import { enemyDef } from '../../src/sim/content';

/** A world standing in a depth-4 floor with a healthy, invulnerable walker. */
function world(): any {
  const run = createRun(8, [], 'normal');
  run.depth = 4;
  const w = new World(run) as any;
  w.player.health = 99999;
  w.player.stats.maxHealth = 99999;
  w.player.invulnerable = 9999;
  return w;
}

/** Clears one combat room the way the game does when its last enemy falls. */
function clearCombatRoom(w: any): void {
  const room = w.floor.rooms.find(
    (r: any) => r.kind === 'combat' && w.rooms[r.id].phase !== 'cleared'
  );
  expect(room, 'needs an uncleared combat room').toBeTruthy();
  // Pre-empt the random ambush and memory storm so this measures the stalker
  // rule alone rather than a room that reopened itself.
  w.rooms[room.id].ambushed = true;
  w.rooms[room.id].stormed = true;
  w.clearRoom(room);
}

describe('hunter pressure', () => {
  it('arms a stalker after every third cleared fighting room', () => {
    const w = world();
    expect(w.isStalked).toBe(false);

    clearCombatRoom(w);
    expect(w.isStalked, 'after 1').toBe(false);
    clearCombatRoom(w);
    expect(w.isStalked, 'after 2').toBe(false);
    clearCombatRoom(w);
    expect(w.isStalked, 'after 3').toBe(true);
  });

  it('clears the armed state when the stalker actually joins a fight', () => {
    const w = world();
    for (let i = 0; i < 3; i++) clearCombatRoom(w);
    expect(w.isStalked).toBe(true);

    // Opening a fresh fight consumes the armed stalker.
    const next =
      w.floor.rooms.find((r: any) => r.kind === 'combat' && w.rooms[r.id].phase !== 'cleared') ??
      w.floor.rooms.find((r: any) => r.kind === 'arena' && w.rooms[r.id].phase !== 'cleared') ??
      w.floor.rooms.find(
        (r: any) => r.kind === 'colosseum' && w.rooms[r.id].phase !== 'cleared'
      );
    const centre = roomCentrePx(next);
    w.player.x = centre.x;
    w.player.y = centre.y;
    w.advance(1 / 60, {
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
    });
    // It may take a few frames for the room to activate and spawn.
    for (let i = 0; i < 30 && w.isStalked; i++) {
      w.advance(1 / 60, {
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
      });
    }
    expect(w.isStalked).toBe(false);
  });
});

describe('the stalker profile', () => {
  it('is the same every time, whatever the section would have rolled', () => {
    const base = enemyDef('scavenger').maxHealth;
    const ratios = new Set<number>();
    for (let seed = 1; seed <= 12; seed++) {
      const run = createRun(seed, [], 'normal');
      run.depth = 4;
      const w: any = new World(run);
      w.player.health = 99999;
      w.player.stats.maxHealth = 99999;
      w.player.invulnerable = 9999;
      w.stalkerArmed = true;
      w.plan.roster = ['scavenger'];
      const room = w.floor.rooms.find((r: any) => r.kind === 'combat');
      w.spawnStalker(room);
      const stalker = w.enemies[w.enemies.length - 1];
      ratios.add(+(stalker.maxHealth / base).toFixed(2));
    }
    // One profile, not one per coin flip: the stalker must not inherit a second
    // elite multiplier depending on the section's random roll.
    expect([...ratios]).toHaveLength(1);
  });
});
