import { describe, expect, it } from 'vitest';
import { createRun, grantXp, RESONANCE_MAX } from '../../src/sim/run';
import type { Difficulty } from '../../src/sim/run';
import {
  equipmentDef,
  EQUIPMENT_SLOTS,
  INVENTORY_SLOTS,
  REFORGE_MAX,
} from '../../src/sim/equipment';
import { rollChoices } from '../../src/sim/upgrades';
import { World } from '../../src/sim/world';
import type { ShopItemId } from '../../src/sim/world';

type Frame = Parameters<World['step']>[0];

const SHOP_LINES: ShopItemId[] = ['health', 'mana', 'bomb', 'trap', 'relic'];

function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function frame(random: () => number, world: World): Frame {
  const p = world.player;
  const a = random() * Math.PI * 2;
  const b = random() * Math.PI * 2;
  return {
    moveX: Math.cos(a),
    moveY: Math.sin(a),
    aimX: p.x + Math.cos(b) * 120,
    aimY: p.y + Math.sin(b) * 120,
    attack: random() < 0.5,
    bolt: random() < 0.2,
    dash: random() < 0.1,
    potion: random() < 0.05,
    manaPotion: random() < 0.05,
    interact: false,
    weapon: random() < 0.1 ? Math.floor(random() * 3) : -1,
    bomb: random() < 0.05,
    trap: random() < 0.05,
    art: random() < 0.1,
    rage: random() < 0.05,
  };
}

/**
 * Everything a wardrobe or a purse must never break, checked after every step.
 * The existing deep fuzz covers positions and core numbers; this covers the
 * capacities that shop lines, rerolls and relic pickups can push against.
 */
function audit(world: World): string[] {
  const p = world.player;
  const bad: string[] = [];
  const cap = (name: string, value: number, max: number) => {
    if (!Number.isInteger(value) || value < 0 || value > max)
      bad.push(`${name} ${value} outside 0..${max}`);
  };
  cap('potions', p.potions, p.stats.maxPotions);
  cap('manaFlask', p.manaPotions, p.stats.maxManaFlask);
  cap('bombs', p.bombs, p.stats.maxBombs);
  cap('traps', p.traps, p.stats.maxTraps);
  if (p.inventory.length > INVENTORY_SLOTS)
    bad.push(`bag ${p.inventory.length} over ${INVENTORY_SLOTS}`);
  if (!Number.isInteger(p.shards) || p.shards < 0) bad.push(`shards ${p.shards}`);
  if (!Number.isInteger(p.resonance) || p.resonance < 0 || p.resonance > RESONANCE_MAX)
    bad.push(`resonance ${p.resonance}`);

  const seen = new Set<number>();
  const inspect = (item: { uid: number; defId: string; rank?: number } | null, where: string) => {
    if (!item) return;
    try {
      equipmentDef(item.defId);
    } catch {
      bad.push(`${where} has unknown relic ${item.defId}`);
    }
    if (seen.has(item.uid)) bad.push(`${where} reuses uid ${item.uid}`);
    seen.add(item.uid);
    if (item.rank !== undefined && (!Number.isInteger(item.rank) || item.rank < 0 || item.rank > REFORGE_MAX))
      bad.push(`${where} rank ${item.rank}`);
  };
  for (const slot of EQUIPMENT_SLOTS) inspect(p.equipment[slot], `worn ${slot}`);
  p.inventory.forEach((item, i) => inspect(item, `bag[${i}]`));
  if (p.nextEquipmentId <= Math.max(0, ...seen)) bad.push('nextEquipmentId not past every uid');
  return bad;
}

describe('economy and wardrobe invariants under random play with shopping', () => {
  it('holds across difficulties and sections, buying from the stall and rerolling offers', () => {
    const violations: string[] = [];
    let shops = 0;
    let rerolls = 0;
    let audits = 0;

    for (const difficulty of ['story', 'normal', 'nightmare'] as Difficulty[]) {
      for (const depth of [0, 6, 14, 24]) {
        for (let seed = 1; seed <= 8; seed++) {
          const random = rng(seed * 7919 + depth * 131 + difficulty.length);
          const run = createRun(seed, [], difficulty);
          run.depth = depth;
          const world = new World(run);
          // A funded walker actually exercises the stall; the shards are the
          // subject of the audit, not a shortcut around it.
          world.player.shards = 4000;
          const merchant = world.interactables.find((i) => i.kind === 'merchant');
          const where = `${difficulty} d${depth} seed ${seed}`;

          for (let step = 0; step < 260; step++) {
            // Level-ups are too rare in 260 steps of random play to reach the
            // reroll path, so the fuzz grants XP the same way a kill does.
            if (step % 40 === 39 && !world.awaitingChoice)
              grantXp(world.run, 4000, () =>
                rollChoices(world.rng, world.player.upgrades, 3, 'normal')
              );
            if (world.awaitingChoice) {
              const choice = world.run.pendingChoices[0];
              if (choice.options.length === 0) {
                world.chooseUpgrade('');
              } else if (random() < 0.5) {
                if (world.rerollChoices()) rerolls++;
                else world.chooseUpgrade(choice.options[0]);
              } else {
                world.chooseUpgrade(choice.options[Math.floor(random() * choice.options.length)]);
              }
            }
            if (merchant && random() < 0.06) {
              const line = SHOP_LINES[Math.floor(random() * SHOP_LINES.length)];
              if (world.buyFromShop(merchant.id, line)) shops++;
            }
            try {
              world.step(frame(random, world), 1 / 60);
            } catch (error) {
              violations.push(`${where} step ${step}: threw ${String(error).slice(0, 60)}`);
              break;
            }
            audits++;
            for (const problem of audit(world)) violations.push(`${where} step ${step}: ${problem}`);
            if (violations.length > 10) break;
            if (world.dead) break;
          }
          if (violations.length > 10) break;
        }
        if (violations.length > 10) break;
      }
      if (violations.length > 10) break;
    }

    // Prove the fuzz actually reached the systems it claims to cover: a broad
    // net over capacities, bag size, uid uniqueness and relic validity that the
    // narrow per-contract tests cannot reach together.
    expect(shops, 'no shop purchase happened').toBeGreaterThan(20);
    expect(rerolls, 'no reroll happened').toBeGreaterThan(0);
    expect(audits, 'too few audit samples').toBeGreaterThan(5000);
    expect(violations).toEqual([]);
  }, 300000);
});
