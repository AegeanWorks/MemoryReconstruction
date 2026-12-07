import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { emptyEquipment } from '../src/sim/equipment';
import { NO_INPUT, type Interactable } from '../src/sim/entities';
import { createRun } from '../src/sim/run';
import { World } from '../src/sim/world';
import { gearLooks } from '../src/view/gearLook';
import { frameAlpha } from './helpers/png-alpha';

const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');
const screens = read('src/ui/Screens.ts');

describe('wave five report fixes', () => {
  it('treats an unknown worn relic as nothing worn even with a stance', () => {
    const gear = {
      ...emptyEquipment(),
      armor: { uid: 1, defId: 'mystery' },
      head: { uid: 2, defId: 'mystery_cap' },
    };
    expect(() => gearLooks(gear, 'sword')).not.toThrow();
    expect(gearLooks(gear, 'sword').armor).toBeNull();
    expect(gearLooks(gear, 'sword').head).toBeNull();
  });

  it('documents WeaponLook with a weapon comment', () => {
    const src = read('src/view/gearLook.ts');
    expect(src).not.toMatch(/Headwear silhouettes[\s\S]{0,260}export interface WeaponLook/);
  });

  it('stills the player idle breath under reduced motion', () => {
    const actor = read('src/view/ActorView.ts');
    const start = actor.indexOf('const breathe =');
    const body = actor.slice(start, start + 180);
    expect(body).toContain('prefersReducedMotion()');
  });

  it('starts each attack strip with the authored windup crouch', () => {
    const generator = read('scripts/generate_art_assets.py');
    const common = generator.slice(
      generator.indexOf('def _enemy_common('),
      generator.indexOf('def _enemy_eyes(')
    );
    expect(common).not.toContain('if t > 0.2 else 0.0');
  });

  it('shifts the attack frame zero silhouette back from idle', () => {
    const centroid = (mask: Uint8Array, cell: number): number => {
      let sum = 0;
      let n = 0;
      for (let y = 0; y < cell; y++)
        for (let x = 0; x < cell; x++)
          if (mask[y * cell + x] > 128) {
            sum += x;
            n++;
          }
      return n > 0 ? sum / n : 0;
    };
    for (const [id, cell] of [
      ['scavenger', 96],
      ['bombardier', 96],
    ] as const) {
      const path = join(__dirname, '..', 'assets/sprites/enemies', `${id}.png`);
      const idle = centroid(frameAlpha(path, cell, 0, 0), cell);
      const windup = centroid(frameAlpha(path, cell, 2, 0), cell);
      expect(windup - idle, id).toBeLessThan(-0.01 * cell);
    }
  });

  it('does not check off healing or bolting on a denied action', () => {
    const run = createRun(11, []);
    run.stats.onboarding = 0;
    const world = new World(run);
    world.player.potions = 0;
    world.player.health = world.player.stats.maxHealth;
    world.step({ ...NO_INPUT, potion: true }, 1 / 60);
    expect(run.stats.onboarding & 8).toBe(0);
    world.player.mana = 0;
    world.player.boltCooldown = 0;
    world.step({ ...NO_INPUT, bolt: true }, 1 / 60);
    expect(run.stats.onboarding & 2).toBe(0);
  });

  it('leaves the seeded loot RNG untouched when a relic purchase is refused', () => {
    const run = createRun(11, []);
    const world = new World(run);
    const merchant: Interactable = {
      id: 9001,
      kind: 'merchant',
      x: 120,
      y: 120,
      used: false,
      cost: 0,
    };
    world.interactables.push(merchant);
    const p = world.player;
    p.shards = 500;
    p.equipment = {
      weapon: { uid: 1, defId: 'rusted_edge' },
      armor: { uid: 2, defId: 'scavenger_vest' },
      trinket: { uid: 3, defId: 'sun_core' },
      head: { uid: 4, defId: 'void_visor' },
      cape: { uid: 5, defId: 'ash_cloak' },
    };
    for (let i = 0; i < 20; i++) p.inventory.push({ uid: 100 + i, defId: 'sun_core' });
    const before = world.rng.getState();
    expect(world.buyFromShop(merchant.id, 'relic')).toBe(false);
    expect(world.rng.getState()).toBe(before);
  });

  it('replays a recorded run from its first section', () => {
    expect(screens).toContain('opts.onReplay(entry.seed!, entry.difficulty)');
    expect(read('src/app/App.ts')).toContain('this.startExpedition(0, seed, difficulty)');
    expect(screens).not.toContain('opts.onReplay(entry.seed!, entry.depth)');
  });

  it('derives the cairn full chip from its capacity constant', () => {
    const cairn = screens.slice(
      screens.indexOf('export function cairnScreen'),
      screens.indexOf('function aspectChooseButton')
    );
    expect(cairn).toContain('${CAIRN_MAX}/${CAIRN_MAX} · The cairn is full');
    expect(cairn).not.toContain("'3/3 · The cairn is full'");
  });
});
