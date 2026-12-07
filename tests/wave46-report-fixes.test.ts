import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NO_INPUT } from '../src/sim/entities';
import type { Arena } from '../src/sim/combat';
import type { Enemy } from '../src/sim/entities';
import { createRun, restoreRun } from '../src/sim/run';
import { World } from '../src/sim/world';
import { generateFloor } from '../src/sim/dungeon';
import { floorSeed } from '../src/sim/rng';
import { enemyDef, floorPlan } from '../src/sim/content';
import {
  blinkLanding,
  dashStrikeRange,
  dashStrikeThreatRange,
  lungeRange,
  lungeThreatRange,
} from '../src/sim/enemies';
import {
  createExpedition,
  echoBreakdown,
  echoRuleNote,
  ECHO_RULES,
  reforgeSpendEchoes,
  startingKitPlan,
  type SanctuaryProgress,
} from '../src/sim/hub';
import { refreshStats } from '../src/sim/player';
import { scoreRun } from '../src/sim/feats';
import { Tile } from '../src/sim/tiles';
import { relicSureToBeSold, shopLineState, type ShopRacks } from '../src/ui/Screens';
import type { ShopItem } from '../src/sim/world';

const DT = 1 / 60;
const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');
const worldSrc = read('src/sim/world.ts');
const playerSrc = read('src/sim/player.ts');
const hubSrc = read('src/sim/hub.ts');
const appSrc = read('src/app/App.ts');
const screensSrc = read('src/ui/Screens.ts');

function freshWorld(depth = 0, seed = 7): World {
  const run = createRun(seed, []);
  run.depth = depth;
  const w = new World(run);
  w.enemies.length = 0;
  return w;
}
function progress(patch: Partial<SanctuaryProgress> = {}): SanctuaryProgress {
  return { echoes: 0, restorations: {}, checkpoint: 0, vault: [], ...patch };
}
function holdDistance(id: string, spawnDist = 120, frames = 180): number {
  const run = createRun(20261107, []);
  run.depth = 7;
  const world = new World(run);
  world.enemies.length = 0;
  world.grid.tiles.fill(Tile.Floor);
  const room = world.floor.rooms.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
  const cx = (room.x + room.w / 2) * 32;
  const cy = (room.y + room.h / 2) * 32;
  const p = world.player;
  p.x = cx;
  p.y = cy;
  const e = world.spawnEnemy(id, cx + spawnDist, cy, -1);
  e.state = 'chase';
  e.cooldown = 999;
  for (let i = 0; i < frames; i++) world.step(NO_INPUT, DT);
  return Math.hypot(e.x - p.x, e.y - p.y);
}

describe('wave46 combat feel', () => {
  it('funds a same-frame bolt tap with a same-frame mana flask', () => {
    const w = freshWorld();
    const p = w.player;
    p.mana = 10;
    p.manaPotions = 1;
    const ev = w.step({ ...NO_INPUT, bolt: true, manaPotion: true, aimX: p.x + 100, aimY: p.y }, DT);
    expect(ev.some((e) => e.type === 'actionDenied' && (e as any).action === 'bolt')).toBe(false);
    for (let i = 0; i < 10; i++) w.step({ ...NO_INPUT, aimX: p.x + 100, aimY: p.y }, DT);
    expect(w.projectiles.length).toBeGreaterThan(0);
    expect(p.manaPotions).toBe(0);
  });

  it('does not start an attack in the dash guard tail while an art is queued', () => {
    const w = freshWorld();
    const p = w.player;
    p.stats.critChance = 0;
    const e = w.spawnEnemy('scavenger', p.x + 60, p.y, -1);
    e.state = 'chase';
    e.cooldown = 999;
    e.health = 99999;
    e.maxHealth = 99999;
    w.step({ ...NO_INPUT, dash: true, moveX: 1, aimX: p.x + 100, aimY: p.y }, DT);
    w.step({ ...NO_INPUT, art: true, aimX: p.x + 100, aimY: p.y }, DT);
    let swungBeforeArt = false;
    let swingAtArt = false;
    let artFrame = -1;
    let dropAfterArt = 0;
    for (let i = 0; i < 40; i++) {
      const before = e.health;
      const tap = artFrame < 0 && p.dashTime <= 0 && (p.guardTime ?? 0) > 0 && (p.attackBuffer ?? 0) <= 0;
      const ev = w.step(
        { ...NO_INPUT, ...(tap ? { attack: true } : {}), aimX: e.x + 100, aimY: e.y },
        DT,
      );
      if (ev.some((x) => x.type === 'weaponArt')) artFrame = i;
      else if (artFrame < 0 && p.swingTime >= 0 && !tap) swungBeforeArt = true;
      if (artFrame === i && p.swingTime >= 0) swingAtArt = true;
      if (artFrame >= 0 && i > artFrame) dropAfterArt += before - e.health;
      e.x = p.x + 60;
      e.y = p.y;
    }
    expect(artFrame).toBeGreaterThanOrEqual(0);
    expect(swungBeforeArt).toBe(false);
    expect(swingAtArt).toBe(true);
    expect(dropAfterArt).toBeGreaterThan(0);
  });

  it('seals blink arrival grants with soulTime at both sites', () => {
    const grants = worldSrc.match(/soulTime = Math\.max/g) ?? [];
    expect(grants.length).toBeGreaterThanOrEqual(3);
    const w = freshWorld();
    const p = w.player;
    p.health = 100;
    p.invulnerable = 1;
    p.soulTime = 1;
    w.damagePlayer(10, p.x + 10, p.y, 110, true, true);
    expect(p.health).toBe(100);
    for (let i = 0; i < 30; i++) w.step(NO_INPUT, DT);
    const hp = p.health;
    w.damagePlayer(10, p.x + 10, p.y, 110, true, true);
    expect(p.health).toBe(hp);
  });

  it('caps transient timers on restore', () => {
    const raw = JSON.parse(JSON.stringify(createRun(7, [])));
    raw.player.burnCarry = 9999;
    raw.player.artBuffer = 9999;
    raw.player.invulnerable = 9999;
    raw.player.dashTime = 9999;
    raw.player.swingTime = 9999;
    raw.player.swingDuration = 9999;
    const restored = restoreRun(raw);
    expect(restored).not.toBeNull();
    expect(restored!.player.burnCarry).toBe(0);
    expect(restored!.player.artBuffer).toBeLessThanOrEqual(0.18);
    expect(restored!.player.invulnerable).toBeLessThanOrEqual(2);
    expect(restored!.player.dashTime).toBeLessThanOrEqual(0.17);
    expect(restored!.player.swingDuration).toBeLessThanOrEqual(1.35);
    expect(restored!.player.swingTime).toBeLessThanOrEqual(restored!.player.swingDuration);
    const w = new World(restored!);
    w.enemies.length = 0;
    w.step(NO_INPUT, DT);
    expect(w.player.health).toBe(100);
  });

  it('scales player bomb and trap enemy damage with melee growth', () => {
    const w = freshWorld();
    const p = w.player;
    p.stats.critChance = 0;
    p.stats.meleeDamage = 60.1;
    const e = w.spawnEnemy('scavenger', p.x + 30, p.y, -1);
    e.state = 'chase';
    e.cooldown = 9999;
    e.health = 999999;
    e.maxHealth = 999999;
    p.x = e.x + 200;
    const before = e.health;
    w.spawnBomb(e.x, e.y, 0, 0, 'player', 62, 0.01);
    for (let i = 0; i < 4; i++) w.step(NO_INPUT, DT);
    expect(before - e.health).toBeGreaterThan(140);
    const w2 = freshWorld();
    const p2 = w2.player;
    p2.stats.meleeDamage = 60.1;
    const e2 = w2.spawnEnemy('scavenger', p2.x, p2.y, -1);
    e2.state = 'chase';
    e2.cooldown = 9999;
    e2.health = 999999;
    e2.maxHealth = 999999;
    const before2 = e2.health;
    w2.placePlayerTrap(e2.x, e2.y);
    p2.x += 300;
    for (let i = 0; i < 120; i++) {
      const trap = w2.hazards.find((h) => h.kind === 'trap');
      if (!trap) break;
      e2.x = trap.x;
      e2.y = trap.y;
      w2.step(NO_INPUT, DT);
      if (e2.health < before2) break;
    }
    expect(before2 - e2.health).toBeGreaterThan(100);
  });

  it('does not emit status from spawning enemies', () => {
    const w = freshWorld();
    const p = w.player;
    const e = w.spawnEnemy('scavenger', p.x + 20, p.y, -1);
    w.hazards.push({
      id: 99999, kind: 'ice', x: e.x, y: e.y, radius: 40, roomId: 0,
      phase: 'idle', timer: 999, period: 999, damage: 0, hp: 0, maxHp: 0, disabled: false,
    });
    for (let i = 0; i < 6; i++) {
      e.x = p.x + 20;
      e.y = p.y;
      w.step(NO_INPUT, DT);
    }
    expect(e.state).toBe('spawning');
    expect(e.status?.freeze ?? 0).toBe(0);
    const chill = worldSrc.slice(worldSrc.indexOf('chill_caster') - 400, worldSrc.indexOf('chill_caster') + 200);
    expect(worldSrc).toContain("enemy.state !== 'spawning'");
    expect(chill).toContain('spawning');
  });
});

describe('wave46 enemies', () => {
  it('ships the coherent iteration-2 boss HP set in both data copies', () => {
    const expected: Record<string, number> = {
      crystal_golem: 190,
      crystal_guardian: 210,
      cinder_warden: 200,
      clockwork_regent: 250,
      drowned_blademaster: 280,
      leviathan: 342,
      mire_sovereign: 410,
      thorn_matriarch: 330,
    };
    for (const rel of ['assets/data/enemies.json', 'src/data/enemies.json']) {
      const parsed = JSON.parse(read(rel));
      expect(Object.keys(parsed)).toEqual(['enemies']);
      const byId = new Map<string, number>(parsed.enemies.map((d: any) => [d.id, d.stats.health]));
      for (const [id, hp] of Object.entries(expected)) expect(byId.get(id), `${rel} ${id}`).toBe(hp);
    }
  });

  it('exports honest lunge and dashStrike threat ranges', () => {
    const hound = enemyDef('magma_hound');
    expect(lungeThreatRange(hound)).toBeGreaterThanOrEqual(lungeRange(hound) + hound.radius + 15);
    const dread = enemyDef('dread_champion', true);
    expect(dashStrikeThreatRange(dread)).toBeGreaterThan(dashStrikeRange(dread) + 40);
  });

  it('keeps blink landings inside the fight room with two rooms present', () => {
    const rooms = [
      { x: 0, y: 0, w: 320, h: 320 },
      { x: 352, y: 0, w: 320, h: 320 },
    ];
    const arena = {
      grid: { isSolidAtPixel: () => false },
      rng: { range: () => 0 },
      player: { x: 310, y: 160 },
      roomBoundsAt: (x: number, y: number) =>
        rooms.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h),
    } as unknown as Arena;
    const landing = blinkLanding(arena, { x: 160, y: 160 } as Enemy);
    expect(landing.x).toBeLessThanOrEqual(320);
  });

  it('gives territorial and relentless melee their named disciplines', () => {
    expect(holdDistance('wildling', 340)).toBeGreaterThan(290);
    expect(holdDistance('void_walker', 120)).toBeLessThan(70);
    expect(holdDistance('scavenger', 340)).toBeLessThan(120);
  });
});

describe('wave46 dungeon', () => {
  const gen = (depth: number, seed: number) => {
    const plan = floorPlan(depth);
    return generateFloor(floorSeed(seed * 104729, depth), depth, {
      roomCount: plan.roomCount, layout: plan.layout, bossOnly: plan.bossOnly, finale: plan.finale,
    });
  };
  const deadNonStart = (depth: number, seed: number): number => {
    const f = gen(depth, seed);
    return f.rooms.filter((r) => r.id !== f.startRoom && r.doors.length === 1).length;
  };

  it('completes the dead-end guarantee on stall depths', () => {
    for (const depth of [4, 15, 18, 25]) {
      let ok = 0;
      const n = 120;
      for (let s = 1; s <= n; s++) if (deadNonStart(depth, s) >= 4) ok++;
      expect(ok / n, `depth ${depth}`).toBeGreaterThanOrEqual(0.99);
    }
  }, 300000);

  it('claws back ring and grid room counts toward plan', () => {
    const mean = (depth: number): number => {
      let total = 0;
      const n = 120;
      for (let s = 1; s <= n; s++) total += gen(depth, s).rooms.length;
      return total / n;
    };
    expect(mean(8)).toBeLessThanOrEqual(10.8);
    expect(mean(13)).toBeLessThanOrEqual(12.8);
    // Wave 52: d6 plan returns to 10 (combat=1 tail), bound re-litigated.
    expect(mean(6)).toBeLessThanOrEqual(11.6);
  }, 300000);

  it('lets terrace and atoll honour roomCount', () => {
    const mean = (depth: number): number => {
      let total = 0;
      const n = 120;
      for (let s = 1; s <= n; s++) total += gen(depth, s).rooms.length;
      return total / n;
    };
    expect(mean(7)).toBeLessThanOrEqual(13.6);
    expect(mean(22)).toBeLessThanOrEqual(13.6);
    expect(mean(10)).toBeLessThanOrEqual(15.2);
    expect(mean(19)).toBeLessThanOrEqual(15.2);
  }, 300000);
});

describe('wave46 progression', () => {
  const banked = (shards: number, difficulty: 'normal' | 'nightmare' = 'normal', floors = 10) => {
    const run = createRun(21, [], difficulty);
    run.player.shards = shards;
    run.stats.floorsRestored = floors;
    return run;
  };

  it('caps the settlement shards conversion at 300 echoes', () => {
    expect((ECHO_RULES as any).shardEchoCap).toBe(300);
    const parts = echoBreakdown(banked(5000), false);
    const shardPart = parts.parts.find((p) => p.label === 'Shards');
    expect(shardPart?.value).toBe(300);
    expect(parts.total).toBe(parts.parts.reduce((s, p) => s + p.value, 0));
    expect(echoBreakdown(banked(500), false).parts.find((p) => p.label === 'Shards')?.value).toBe(250);
    // Wave 52: the cap is earned by restoring floors — one floor unlocks 30.
    expect(echoBreakdown(banked(500, 'normal', 1), false).parts.find((p) => p.label === 'Shards')?.value).toBe(30);
    expect(echoBreakdown(banked(500, 'normal', 0), false).parts.find((p) => p.label === 'Shards')).toBeUndefined();
    expect(echoRuleNote()).toContain('600');
  });

  it('spills saturated favour and boon stacks to secondary upgrades', () => {
    const run = createExpedition(7, [], 0, progress({
      restorations: { infirmary: 2, bulwark: 2, wellspring: 2 },
      quests: { claimed: ['long_tales', 'full_table', 'the_far_gate', 'keepers_gate', 'lights_out'] },
      trust: { hearthkeeper: 3, warden: 3, lamplighter: 3 },
      masterwork: { wellspring: 1 },
      favour: 'warden',
      boon: 'flow',
    }));
    expect(run.player.upgrades.guard ?? 0).toBeLessThanOrEqual(5);
    expect(run.player.upgrades.aegis ?? 0).toBeGreaterThanOrEqual(1);
    expect(run.player.upgrades.channel ?? 0).toBeGreaterThanOrEqual(1);
  });

  it('scales non-kill shard faucets through the single dropShards point', () => {
    const dropAt = worldSrc.indexOf('private dropShards');
    const drop = worldSrc.slice(dropAt, dropAt + 700);
    expect(drop).toContain('difficultyMultiplier');
  });

  it('exempts the score depth yardstick from the difficulty multiplier', () => {
    const mk = (d: 'normal' | 'nightmare' | 'story') => {
      const run = createRun(1, [], d);
      const s = run.stats;
      s.kills = 0; s.bossKills = 0; s.floorsRestored = 0; s.colosseumsWon = 0;
      s.clutchKills = 0; s.grazes = 0; s.surges = 0;
      run.depth = 25;
      return run;
    };
    const normal = scoreRun(mk('normal'), false).total;
    const nightmare = scoreRun(mk('nightmare'), false).total;
    const story = scoreRun(mk('story'), false).total;
    expect(Math.abs(nightmare - normal)).toBeLessThanOrEqual(2);
    expect(Math.abs(story - normal)).toBeLessThanOrEqual(2);
  });

  it('keeps capacity cards out of vestige rolls', () => {
    const vestigeAt = hubSrc.indexOf('const vestigeTaken');
    const vestige = hubSrc.slice(vestigeAt - 300, vestigeAt + 300);
    expect(vestige).toContain('capacity');
  });
});

describe('wave46 relics', () => {
  const racks = (over: Partial<ShopRacks> = {}): ShopRacks => ({
    shards: 9999, healthFlasks: 0, maxHealthFlasks: 2, manaFlasks: 0, maxManaFlasks: 2,
    bombs: 0, maxBombs: 4, traps: 0, maxTraps: 3,
    bagSlots: 20, maxBagSlots: 20, wornSlots: 5, maxWornSlots: 5, ...over,
  });
  const relicLine: ShopItem = { id: 'relic', name: 'Merchant relic', detail: '', cost: 372, sold: false };

  it('enables the merchant relic when bag junk can swap-sell', () => {
    expect(relicSureToBeSold(racks({ bagHasJunk: true }))).toBe(false);
    expect(shopLineState(relicLine, racks({ bagHasJunk: true }))).toEqual({ label: '372 shards', disabled: false });
    expect(relicSureToBeSold(racks({ bagHasJunk: false }))).toBe(true);
  });

  it('carries a dark attuned relic in the bag instead of leaving it home', () => {
    const plan = startingKitPlan(['void_cleaver'], { weapon: 'sword', attunedRelic: 'void_cleaver' });
    expect(plan.ordered).toContain('void_cleaver');
    expect(plan.worn.weapon).toBeUndefined();
  });

  it('preserves health fraction across a zero-damage stance visit', () => {
    const run = createRun(7, []);
    const p = run.player;
    p.equipment.trinket = { uid: 9001, defId: 'colossus_plate' } as never;
    p.weapon = 'greatsword';
    refreshStats(p);
    p.health = p.stats.maxHealth;
    p.weapon = 'sword';
    refreshStats(p);
    expect(p.health).toBe(p.stats.maxHealth);
    p.weapon = 'greatsword';
    refreshStats(p);
    expect(p.health).toBe(p.stats.maxHealth);
  });

  it('clamps consumable counts to their caps on refresh', () => {
    const run = createRun(7, []);
    const p = run.player;
    refreshStats(p);
    p.potions = (p.stats.maxPotions ?? 2) + 2;
    p.manaPotions = p.stats.maxManaFlask + 2;
    refreshStats(p);
    expect(p.potions).toBeLessThanOrEqual(p.stats.maxPotions);
    expect(p.manaPotions).toBeLessThanOrEqual(p.stats.maxManaFlask);
  });

  it('caps the merchant relic price past saturation depth', () => {
    expect(worldSrc).toContain('60 + 12 * Math.min(d, 12)');
  });

  it('fixes reliquary honesty leftovers', () => {
    const chip = hubSrc.slice(hubSrc.indexOf('attuneBreaksSet'), hubSrc.indexOf('attuneBreaksSet') + 1600);
    expect(chip).toContain('attunePieceCounts');
    expect(read('src/sim/equipment.ts')).not.toContain('0..3');
    expect(hubSrc).not.toContain('up to three');
    expect(screensSrc).not.toContain('up to three ranks');
  });
});

describe('wave46 sanctuary', () => {
  it('places station interactables in smith and warden rooms', () => {
    const smith = new World(createRun(9, []), { sanctuary: true, building: 'smith' });
    const structures = smith.interactables.filter((i) => i.kind === 'structure').map((i) => i.structureId);
    expect(structures).toEqual(expect.arrayContaining(['armory', 'hearth']));
    const warden = new World(createRun(9, []), { sanctuary: true, building: 'warden' });
    const wstructures = warden.interactables.filter((i) => i.kind === 'structure').map((i) => i.structureId);
    expect(wstructures).toEqual(expect.arrayContaining(['bulwark', 'training']));
    const other = new World(createRun(9, []), { sanctuary: true, building: 'gardener' });
    expect(other.interactables.filter((i) => i.kind === 'structure')).toHaveLength(0);
  });

  it('previews the full forging refund on delivery and the board', () => {
    expect(appSrc).toContain('reforgeSpendEchoes(this.meta, request.defId)');
    expect(appSrc).toContain('rankSpend');
    expect(screensSrc).toContain('forging back');
    const spend = reforgeSpendEchoes(progress({ relicRanks: { ember_core: 2 } }), 'ember_core');
    expect(spend).toBe(120);
  });

  it('drops phantom favour ids on load and excludes commissions from gifts', () => {
    const save = read('src/save/SaveStore.ts');
    const funnel = save.slice(save.indexOf('export function dropPhantomRelics'));
    expect(funnel.slice(0, 2600)).toContain('favour');
    expect(funnel.slice(0, 2600)).toContain('QUESTS');
    const quests = read('src/sim/quests.ts');
    const gift = quests.slice(quests.indexOf('maybeTrustGift'), quests.indexOf('maybeTrustGift') + 1400);
    expect(gift).toContain('giftPoolIds');
  });

  it('dispatches station props from the sanctuary case with prompts', () => {
    expect(appSrc).toContain('showStationProp');
    const promptAt = appSrc.indexOf('private updatePrompt');
    const prompt = appSrc.slice(promptAt, promptAt + 2200);
    expect(prompt).toContain('structure');
  });
});