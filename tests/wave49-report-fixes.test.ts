import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NO_INPUT } from '../src/sim/entities';
import { createRun } from '../src/sim/run';
import { World, STATION_DISPATCH } from '../src/sim/world';
import { generateFloor } from '../src/sim/dungeon';
import { floorSeed, Rng } from '../src/sim/rng';
import { enemyDef, floorPlan } from '../src/sim/content';
import { sweepLaneLength } from '../src/sim/enemies';
import { Tile } from '../src/sim/tiles';
import {
  boonGrantPreview,
  echoRuleNote,
  favourGrantPreviewFor,
  type SanctuaryProgress,
} from '../src/sim/hub';
import { rollChoices, upgradeDef } from '../src/sim/upgrades';
import { applyTribute, giftPoolIds } from '../src/sim/quests';
import { defaultMeta, recordRun } from '../src/save/SaveStore';
import { SANCTUARY_BUILDINGS } from '../src/sim/sanctuary';
import { bestLineText, grantText, shopLineState, type ShopRacks } from '../src/ui/Screens';
import type { ShopItem } from '../src/sim/world';
import { relicSellShards, equipmentDef } from '../src/sim/equipment';
import { displayHealth } from '../src/ui/Hud';

// @ts-expect-error -- incomplete handler map must not compile once the dispatch table is const-asserted
const _incompleteHandlers: Record<keyof typeof STATION_DISPATCH, number> = {};
void _incompleteHandlers;

const DT = 1 / 60;
const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');
const worldSrc = read('src/sim/world.ts');
const appSrc = read('src/app/App.ts');
const screensSrc = read('src/ui/Screens.ts');

function freshWorld(depth = 0, seed = 7, difficulty: 'normal' | 'nightmare' | 'story' = 'normal'): World {
  const run = createRun(seed, [], difficulty);
  run.depth = depth;
  const w = new World(run);
  w.enemies.length = 0;
  return w;
}
function progress(patch: Partial<SanctuaryProgress> = {}): SanctuaryProgress {
  return { echoes: 0, restorations: {}, checkpoint: 0, vault: [], ...patch };
}
function clearedCentre(w: World): { x: number; y: number } {
  w.grid.tiles.fill(Tile.Floor);
  const room = w.floor.rooms.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
  return { x: (room.x + room.w / 2) * 32, y: (room.y + room.h / 2) * 32 };
}
function wallColumn(w: World, tx: number): void {
  for (let y = 0; y < w.grid.height; y++) w.grid.set(tx, y, Tile.Wall);
}
const MAXED = {
  restorations: { armory: 2, hearth: 2, infirmary: 2, wellspring: 2, watchtower: 2, bulwark: 2 },
  masterwork: { armory: 1, hearth: 1, infirmary: 1, wellspring: 1, watchtower: 1, bulwark: 1 },
  quests: { claimed: ['long_tales', 'full_table', 'the_far_gate', 'keepers_gate', 'lights_out'] },
};

describe('wave49 combat feel', () => {
  it('holds refill-window bolt and art taps instead of buzzing them away', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.mana = 17.5;
    w.step({ ...NO_INPUT, bolt: true, aimX: p.x + 200, aimY: p.y }, DT);
    expect(p.boltBuffer).toBeGreaterThan(0);
    let bolts = 0;
    for (let i = 0; i < 15; i++)
      bolts += w.step({ ...NO_INPUT, aimX: p.x + 200, aimY: p.y }, DT).filter((e) => e.type === 'bolt').length;
    expect(bolts).toBe(1);
    const w2 = freshWorld();
    const q = w2.player;
    q.artCooldown = 0.1;
    w2.step({ ...NO_INPUT, art: true, aimX: q.x + 200, aimY: q.y }, DT);
    expect(q.artBuffer).toBeGreaterThan(0);
    let arts = 0;
    for (let i = 0; i < 15; i++)
      arts += w2.step({ ...NO_INPUT, aimX: q.x + 200, aimY: q.y }, DT).filter((e) => e.type === 'weaponArt').length;
    expect(arts).toBe(1);
  });

  it('earns swing impact and the early chain from prop contact', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    w.hazards.push({
      id: 90001, kind: 'crate', x: p.x + 45, y: p.y, radius: 14, roomId: 0,
      phase: 'idle', timer: 9, period: 9, damage: 0, hp: 10, maxHp: 10, disabled: false,
    });
    w.step({ ...NO_INPUT, attack: true, aimX: p.x + 200, aimY: p.y }, DT);
    w.step({ ...NO_INPUT, attack: true, aimX: p.x + 200, aimY: p.y }, DT);
    let secondAt = -1;
    for (let i = 1; i <= 30 && secondAt < 0; i++) {
      if (w.step({ ...NO_INPUT, aimX: p.x + 200, aimY: p.y }, DT).some((e) => e.type === 'swing')) secondAt = i;
    }
    expect(w.hazards.some((h) => h.kind === 'crate')).toBe(false);
    expect(secondAt).toBeGreaterThan(0);
    expect(secondAt).toBeLessThan(18);
  });

  it('does not break props through walls with a swing arc', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    w.hazards.push({
      id: 92000, kind: 'crate', x: p.x + 45, y: p.y, radius: 14, roomId: 0,
      phase: 'idle', timer: 9, period: 9, damage: 0, hp: 10, maxHp: 10, disabled: false,
    });
    wallColumn(w, Math.floor((p.x + 24) / 32));
    for (let i = 0; i < 20; i++)
      w.step(i === 0 ? { ...NO_INPUT, attack: true, aimX: p.x + 200, aimY: p.y } : NO_INPUT, DT);
    expect(w.hazards[0].hp).toBe(10);
  });

  it('keeps chill pulses and slow auras behind walls', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    wallColumn(w, Math.floor((p.x + 75) / 32));
    const e = w.spawnEnemy('rime_chanter', p.x + 150, p.y, -1);
    e.state = 'chase';
    e.cooldown = 9999;
    e.chill = 0.001;
    w.step(NO_INPUT, DT);
    expect(p.status?.freeze ?? 0).toBe(0);
    const w2 = freshWorld();
    const c2 = clearedCentre(w2);
    const p2 = w2.player;
    p2.x = c2.x;
    p2.y = c2.y;
    wallColumn(w2, Math.floor((p2.x + 75) / 32));
    const e2 = w2.spawnEnemy('mire_warden', p2.x + 100, p2.y, -1);
    e2.state = 'chase';
    e2.cooldown = 9999;
    w2.step(NO_INPUT, DT);
    expect(p2.status?.mud ?? 0).toBe(0);
  });
});

describe('wave49 enemies', () => {
  it('ships the iteration-5 spirit health in both copies', () => {
    for (const rel of ['assets/data/enemies.json', 'src/data/enemies.json']) {
      const parsed = JSON.parse(read(rel));
      const e = parsed.enemies.find((d: any) => d.id === 'spirit');
      expect(e.stats.health, rel).toBe(165);
    }
  });

  it('measures sweep lanes with the sim lane length', () => {
    const w = freshWorld(7);
    clearedCentre(w);
    const p = w.player;
    wallColumn(w, Math.floor((p.x + 200) / 32));
    const len = sweepLaneLength(w.grid, p.x, p.y, 0);
    expect(len).toBeGreaterThanOrEqual(160);
    expect(len).toBeLessThanOrEqual(200);
  });

  it('predicts chain-clamped bomb landings', () => {
    const w = freshWorld(7);
    const c = clearedCentre(w);
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    const sx = c.x - 300;
    const sy = c.y;
    // Stationary chain source on the flight line, explodes at ~0.25s.
    const chain = w.spawnBomb(sx + 51, sy, 0, 0, 'enemy', 62, 0.25);
    void chain;
    w.spawnBomb(sx, sy, 260, 0, 'enemy', 62, 1.55);
    const predicted = (w as any).predictBombLanding(sx, sy, 260, 0, 1.55, w.bombs.slice(0, -1));
    let boom: any = null;
    for (let i = 0; i < 200 && !boom; i++) {
      const ev = w.step(NO_INPUT, DT);
      // The tracked bomb is the second explosion; skip the chain source's.
      const hits = ev.filter((e: any) => e.type === 'bombExploded');
      if (hits.length > 0 && w.bombs.length === 0) boom = hits[0];
      else if (hits.length > 0 && boom === null && (hits[0] as any).x !== sx + 51) boom = hits[0];
    }
    expect(boom).not.toBeNull();
    expect(Math.hypot(boom.x - predicted.x, boom.y - predicted.y)).toBeLessThanOrEqual(8);
  });

  it('holds casters cleanly from close range and searches slowly without sight', () => {
    const holdFrom = (id: string, dist: number, frames: number): { final: number; travelled: number } => {
      const run = createRun(20261107, []);
      run.depth = 7;
      const world = new World(run);
      world.enemies.length = 0;
      world.grid.tiles.fill(Tile.Floor);
      const room = world.floor.rooms.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
      const cx = (room.x + room.w / 2) * 32;
      const cy = (room.y + room.h / 2) * 32;
      const pl = world.player;
      pl.x = cx;
      pl.y = cy;
      pl.invulnerable = 99999;
      const e = world.spawnEnemy(id, cx + dist, cy, -1);
      e.state = 'chase';
      e.cooldown = 99999;
      let travelled = 0;
      let px = e.x;
      let py = e.y;
      for (let i = 0; i < frames; i++) {
        world.step(NO_INPUT, DT);
        // Keep the probe clean of the room wave.
        for (let j = world.enemies.length - 1; j >= 0; j--)
          if (world.enemies[j] !== e) world.enemies.splice(j, 1);
        travelled += Math.hypot(e.x - px, e.y - py);
        px = e.x;
        py = e.y;
      }
      return { final: Math.hypot(e.x - pl.x, e.y - pl.y), travelled };
    };
    expect(holdFrom('thorn_spitter', 110, 120).final).toBeLessThanOrEqual(135);
    const scout = holdFrom('cave_dweller', 200, 60);
    expect(scout.travelled).toBeGreaterThan(0);
  });
});

describe('wave49 dungeon', () => {
  const gen = (depth: number, seed: number) => {
    const plan = floorPlan(depth);
    return generateFloor(floorSeed(seed * 104729, depth), depth, {
      roomCount: plan.roomCount, layout: plan.layout, bossOnly: plan.bossOnly, finale: plan.finale,
    });
  };

  it('restores terrace colosseum expansion', () => {
    let expanded = 0;
    let rooms = 0;
    const n = 200;
    for (let s = 1; s <= n; s++) {
      const f = gen(10, s);
      const colo = f.rooms.find((r) => r.kind === 'colosseum');
      if (!colo) continue;
      rooms++;
      if (colo.w >= 30) expanded++;
    }
    expect(rooms).toBeGreaterThan(150);
    expect(expanded / rooms).toBeGreaterThanOrEqual(0.95);
  }, 300000);

  it('keeps every spire boss in a dead end', () => {
    let dead = 0;
    const n = 200;
    for (let s = 1; s <= n; s++) {
      const f = gen(14, s);
      if (f.rooms[f.bossRoom].doors.length === 1) dead++;
    }
    expect(dead / n).toBe(1);
  }, 300000);
});

describe('wave49 progression', () => {
  it('shows pooled best beside non-zero buckets only', () => {
    const meta: any = defaultMeta();
    meta.bestScore = 6050;
    expect(bestLineText(meta)).toContain('6050');
    meta.bestScoreByDifficulty = { story: 140, normal: 0, nightmare: 0 };
    const text = bestLineText(meta);
    expect(text).toContain('6050');
    expect(text).not.toContain('Normal 0');
    expect(text).not.toContain('Nightmare 0');
  });

  it('gates drafts on live damage reduction when supplied', () => {
    const rng = new Rng(7);
    let saw = false;
    for (let i = 0; i < 200; i++) {
      const picks = rollChoices(rng, { guard: 4, aegis: 1 }, 3, 'normal', 'sword', false, 0.65);
      if (picks.includes('guard') || picks.includes('aegis')) saw = true;
    }
    expect(saw).toBe(false);
  });

  it('names difficulty in history rows and labels legacy replay', () => {
    const at = screensSrc.indexOf('history-entry');
    expect(screensSrc.slice(at, at + 1400)).toContain('difficulty');
    expect(screensSrc).toContain('at current settings');
  });

  it('names the flask pay on draft', () => {
    expect(upgradeDef('flask').description).toContain('+1 potion now');
  });

  it('quotes chest shard totals without a surge', () => {
    const w = freshWorld(0, 7);
    const p = w.player;
    const chest: any = { id: 777, kind: 'chest', x: p.x + 12, y: p.y, roomId: 0, cost: 0, used: false };
    w.interactables.push(chest);
    p.x = chest.x;
    p.y = chest.y;
    const ev = w.step({ ...NO_INPUT, interact: true }, DT);
    const texts = ev.filter((e: any) => e.type === 'notice').map((e: any) => e.text as string);
    expect(texts.some((t) => /\+\d+ shards/.test(t))).toBe(true);
  });
});

describe('wave49 sanctuary', () => {
  it('previews favour grants hypothetically before the call-in', () => {
    const maxedWarden = progress({ ...MAXED, trust: { warden: 3 } });
    expect(favourGrantPreviewFor(maxedWarden, 'warden')).toMatchObject({
      primary: 'guard', spill: 'aegis', primaryCount: 0, spillCount: 2,
    });
    const held = progress({ ...MAXED, trust: { lamplighter: 2 }, favour: 'lamplighter', boon: 'flow' });
    expect(boonGrantPreview(held)).toMatchObject({ primaryCount: 0, spillCount: 1 });
    expect(grantText({ primary: 'guard', spill: 'aegis', primaryCount: 0, spillCount: 0 })).toBe('no stacks (maxed)');
  });

  it('reserves the pending quest reward on every gift path', () => {
    const vault = giftPoolIds().filter((id) => id !== 'sun_core' && id !== 'storm_dial');
    const t = applyTribute(
      { echoes: 99999, vault: [...vault], trust: { lamplighter: 2 }, trustGifted: [], quests: { claimed: [] } } as never,
      'lamplighter'
    );
    // Wave 50: both missing ids are unclaimed lamplighter rewards, so the
    // gift defers (unmarked) instead of duplicating a later reward.
    expect(t?.gift).toBeUndefined();
  });

  it('registers a wrapped back for the quest log and clears it at roots', () => {
    const at = appSrc.indexOf('private showQuestLog');
    expect(appSrc.slice(at, at + 700)).toContain('screenBack');
    expect(appSrc).toContain('screenBack = undefined');
  });

  it('outranks a nearer ferryman with the shrine', () => {
    const w = freshWorld(3, 7);
    const p = w.player;
    w.interactables.push(
      { id: 8801, kind: 'shrine', x: p.x, y: p.y, roomId: 0 } as never,
      { id: 8802, kind: 'ferryman', x: p.x + 72, y: p.y, roomId: 0 } as never
    );
    w.player.x = p.x + 42;
    expect(w.nearbyInteractable()?.kind).toBe('shrine');
  });

  it('keeps the dispatch table const-asserted for exhaustive handlers', () => {
    expect(Object.keys(STATION_DISPATCH).sort()).toEqual(['armory', 'bulwark', 'hearth', 'training']);
    expect(worldSrc).toContain('as const');
  });
});

describe('wave49 relics', () => {
  it('scales reroll, ferryman and well prices by difficulty', () => {
    const find = (d: 'story' | 'normal' | 'nightmare') => {
      for (let seed = 1; seed <= 40; seed++) {
        const w = freshWorld(12, seed, d);
        const ferry = w.interactables.find((i) => i.kind === 'ferryman');
        const well = w.interactables.find((i) => i.kind === 'shrine');
        if (ferry && well) return { ferry: ferry.cost, well: well.cost, w };
      }
      throw new Error('no seed with both');
    };
    expect(find('story').ferry).toBe(90);
    expect(find('nightmare').ferry).toBe(140);
    expect(find('story').well).toBe(87);
    expect(find('nightmare').well).toBe(136);
    const reroll = (d: 'story' | 'nightmare'): number => {
      const w = freshWorld(12, 7, d);
      w.run.pendingChoices = [{ source: 'level', options: ['edge'], rerolls: 0 } as never];
      return (w as any).rerollCost();
    };
    expect(reroll('story')).toBe(54);
    expect(reroll('nightmare')).toBe(85);
  });

  it('shows set-piece counts beside the break chip', () => {
    const at = screensSrc.indexOf('Breaks a set bonus');
    expect(screensSrc.slice(at - 2000, at + 900)).toContain('Set pieces');
  });

  it('quotes the cache blood price up front', () => {
    const w = freshWorld(3, 11);
    const p = w.player;
    const cache: any = { id: 4243, kind: 'cache', x: p.x + 12, y: p.y, roomId: 0, cost: 0, used: false, armed: false };
    w.interactables.push(cache);
    p.x = cache.x;
    p.y = cache.y;
    const ev = w.step({ ...NO_INPUT, interact: true }, DT);
    const texts = ev.filter((e: any) => e.type === 'notice').map((e: any) => e.text as string);
    expect(texts.some((t) => t.includes('20%'))).toBe(true);
  });

  it('never prints a full bar below a full pool', () => {
    expect(displayHealth(99.4, 100)).toBe(99);
    expect(displayHealth(0.4, 100)).toBe(1);
    expect(displayHealth(100, 100)).toBe(100);
  });

  it('labels an exhausted pool before the bag', () => {
    const racks: ShopRacks = {
      shards: 9999, healthFlasks: 0, maxHealthFlasks: 2, manaFlasks: 0, maxManaFlasks: 2,
      bombs: 0, maxBombs: 4, traps: 0, maxTraps: 3,
      bagSlots: 20, maxBagSlots: 20, wornSlots: 5, maxWornSlots: 5,
      relicsExhausted: true, bagHasJunk: false, relicFits: false,
    };
    const line: ShopItem = { id: 'relic', name: 'Merchant relic', detail: '', cost: 204, sold: false };
    expect(shopLineState(line, racks)).toEqual({ label: 'All relics owned', disabled: true });
  });

  it('scales sell-back shards by difficulty', () => {
    const common = equipmentDef('rusted_edge');
    expect(relicSellShards(common, 0, 0.8)).toBe(6);
    expect(relicSellShards(common, 0, 1.25)).toBe(10);
    expect(relicSellShards(common, 0)).toBe(8);
  });
});