import { describe, expect, it } from 'vitest';
import { World } from '../../src/sim/world';
import { createRun } from '../../src/sim/run';
import { enemyDef } from '../../src/sim/content';

const INPUT = {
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

const BASE = enemyDef('scavenger').maxHealth;

/** A depth-4 world with a scavenger-only roster and an invulnerable walker. */
function world(seed = 1): any {
  const run = createRun(seed, [], 'normal');
  run.depth = 4;
  const w = new World(run) as any;
  const p = w.player;
  p.health = p.stats.maxHealth = 99999;
  p.invulnerable = 9999;
  w.enemies.length = 0;
  w.interactables.length = 0;
  w.plan.roster = ['scavenger'];
  return w;
}

/** Stands on an interactable and presses interact once. */
function press(w: any, target: any): void {
  w.player.x = target.x;
  w.player.y = target.y;
  w.step({ ...INPUT, interact: true }, 1 / 60);
}

describe('every enemy the game marks elite also has elite stats', () => {
  it('cache collectors are all elite, with one profile', () => {
    const ratios = new Set<number>();
    for (let seed = 1; seed <= 16; seed++) {
      const w = world(seed);
      const cache = {
        id: 1,
        kind: 'cache',
        x: w.player.x + 12,
        y: w.player.y,
        roomId: 0,
        cost: 0,
        used: false,
        armed: false,
      };
      w.interactables.push(cache);
      press(w, cache);
      press(w, cache);
      expect(w.enemies).toHaveLength(2);
      const pinned = w.spawnEnemy('scavenger', w.player.x, w.player.y, -1, false, 1, true);
      for (const e of w.enemies) {
        expect(e.elite, `seed ${seed} flag`).toBe(true);
        ratios.add(+(e.maxHealth / BASE).toFixed(2));
        // Full pinned-elite profile, not a lone HP multiple (wave 48).
        expect(e.maxHealth).toBe(pinned.maxHealth);
        expect(e.def.damage).toBe(pinned.def.damage);
        expect(e.def.speed).toBe(pinned.def.speed);
        expect(e.radius).toBe(pinned.radius);
      }
    }
    expect([...ratios]).toHaveLength(1);
    expect([...ratios][0]).toBeCloseTo(3.01, 1);
  });

  it('a mimic chest wakes as a real elite', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const w = world(seed);
      const chest = {
        id: 2,
        kind: 'chest',
        x: w.player.x + 12,
        y: w.player.y,
        roomId: 0,
        mimic: true,
        used: false,
      };
      w.interactables.push(chest);
      press(w, chest);
      const mimic = w.enemies[w.enemies.length - 1];
      expect(mimic, `seed ${seed}`).toBeTruthy();
      expect(mimic.elite).toBe(true);
      // Elite stats are 1.6x the unscaled health at this depth.
      expect(+(mimic.maxHealth / BASE).toFixed(2)).toBeCloseTo(1.88 * 1.6, 1);
    }
  });

  it('a memory storm elite keeps its stats and the rest stay normal', () => {
    // The storm is gated on section 11+, so this floor is deeper than the others.
    const w = world(3);
    w.run.depth = 10;
    // The storm pack is capped by the roster size, so give it three entries.
    w.plan.roster = ['scavenger', 'scavenger', 'scavenger'];
    const scale = 1 + 0.22 * 10;
    // Skip the ambush branch, force the storm branch, and make the room final.
    const room = w.floor.rooms.find((r: any) => r.kind === 'combat');
    w.rooms[room.id].ambushed = true;
    w.rng.chance = () => true;
    w.player.x = (room.x + room.w / 2) * 32;
    w.player.y = (room.y + room.h / 2) * 32;
    w.clearRoom(room);
    // The storm pack now telegraphs in 'spawning' for 0.6s before it chases.
    const storm = w.enemies.filter(
      (e: any) => e.state === 'spawning' || e.state === 'chase' || e.state === 'windup'
    );
    expect(storm.length).toBeGreaterThan(1);
    for (const e of storm) {
      const ratio = e.maxHealth / BASE;
      // An elite must have elite health and vice versa: never one without the other.
      if (e.elite) expect(ratio).toBeGreaterThan(scale * 1.5);
      else expect(ratio).toBeCloseTo(scale, 1);
    }
  });
});
