import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NO_INPUT } from '../src/sim/entities';
import type { Interactable } from '../src/sim/entities';
import { createRun } from '../src/sim/run';
import { World, STATION_DISPATCH } from '../src/sim/world';
import { generateFloor } from '../src/sim/dungeon';
import { floorSeed, Rng } from '../src/sim/rng';
import { floorPlan } from '../src/sim/content';
import { Tile } from '../src/sim/tiles';
import {
  bestLineText,
  shopLineState,
  type ShopRacks,
} from '../src/ui/Screens';
import { displayHealth, displayPercent } from '../src/ui/Hud';
import { createExpedition, type SanctuaryProgress } from '../src/sim/hub';
import { rollChoices } from '../src/sim/upgrades';
import { applyTribute, giftPoolIds } from '../src/sim/quests';
import { refreshStats } from '../src/sim/player';
import type { ShopItem } from '../src/sim/world';

const DT = 1 / 60;
const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');
const worldSrc = read('src/sim/world.ts');
const appSrc = read('src/app/App.ts');
const screensSrc = read('src/ui/Screens.ts');
const hudSrc = read('src/ui/Hud.ts');

// @ts-expect-error -- bogus structure ids must not typecheck once StationId is enforced
const _bogus: Interactable = { id: 1, kind: 'structure', x: 0, y: 0, used: false, cost: 0, structureId: 'bogus_station' };
void _bogus;
// @ts-expect-error -- incomplete station art map must not compile
const _props: Record<keyof typeof STATION_DISPATCH, string> = { hearth: 'station_hearth' };
void _props;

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

describe('wave50 combat feel', () => {
  it('queues co-taps pressed on the chained-dash frame', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.dashCharges = 2;
    p.dashBuffer = 0.18;
    w.step(
      { ...NO_INPUT, attack: true, bolt: true, art: true, potion: true, manaPotion: true, aimX: p.x + 200, aimY: p.y },
      DT
    );
    expect(p.dashTime).toBeGreaterThan(0);
    expect(p.attackBuffer).toBeGreaterThan(0);
    expect(p.artBuffer).toBeGreaterThan(0);
    expect(p.potionBuffer).toBeGreaterThan(0);
    expect(p.manaPotionBuffer).toBeGreaterThan(0);
    expect(p.boltBuffer).toBeGreaterThan(0);
  });

  it('refuses ground patch and aura status inside i-frames', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.invulnerable = 2;
    w.hazards.push({
      id: 91000, kind: 'ice', x: p.x, y: p.y, radius: 40, roomId: 0,
      phase: 'idle', timer: 9, period: 9, damage: 0, hp: 0, maxHp: 0, disabled: false,
    });
    w.step(NO_INPUT, DT);
    expect(p.status?.freeze ?? 0).toBe(0);
    const w2 = freshWorld();
    const c2 = clearedCentre(w2);
    const p2 = w2.player;
    p2.x = c2.x;
    p2.y = c2.y;
    p2.invulnerable = 2;
    const e2 = w2.spawnEnemy('mire_warden', p2.x + 100, p2.y, -1);
    e2.state = 'chase';
    e2.cooldown = 99999;
    w2.step(NO_INPUT, DT);
    expect(p2.status?.mud ?? 0).toBe(0);
  });

  it('ignites ember shockwave-ring victims', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.aspect = 'ember';
    p.weapon = 'greatsword';
    refreshStats(p);
    p.invulnerable = 0;
    const direct = w.spawnEnemy('scavenger', p.x + 60, p.y, -1);
    direct.state = 'stagger';
    direct.stateTime = 9999;
    direct.health = direct.maxHealth = 500;
    const ring = w.spawnEnemy('mire_warden', p.x - 50, p.y, -1);
    ring.state = 'stagger';
    ring.stateTime = 9999;
    ring.health = ring.maxHealth = 500;
    p.combo = 0;
    p.comboWindow = 1;
    p.aim = 0;
    w.step({ ...NO_INPUT, attack: true, aimX: p.x + 200, aimY: p.y }, DT);
    for (let i = 0; i < 40 && ring.health >= 500; i++) {
      direct.x = p.x + 60;
      direct.y = p.y;
      ring.x = p.x - 50;
      ring.y = p.y;
      w.step({ ...NO_INPUT, aimX: p.x + 200, aimY: p.y }, DT);
    }
    expect(ring.health).toBeLessThan(500);
    expect(ring.status?.burn ?? 0).toBeGreaterThan(1.9);
  });

  it('blocks player bolts on breakable props', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.mana = 60;
    const crate = {
      id: 93000, kind: 'crate' as const, x: p.x + 60, y: p.y, radius: 14, roomId: 0,
      phase: 'idle' as const, timer: 9, period: 9, damage: 0, hp: 10, maxHp: 10, disabled: false,
    };
    w.hazards.push(crate);
    const e = w.spawnEnemy('scavenger', p.x + 160, p.y, -1);
    e.state = 'stagger';
    e.stateTime = 9999;
    e.health = e.maxHealth = 500;
    w.step({ ...NO_INPUT, bolt: true, aimX: p.x + 200, aimY: p.y }, DT);
    for (let i = 0; i < 60; i++) w.step({ ...NO_INPUT, aimX: p.x + 200, aimY: p.y }, DT);
    expect(crate.hp).toBeLessThan(10);
    expect(e.health).toBe(500);
  });

  it('silences staggered chanters', () => {
    const w = freshWorld();
    const p = w.player;
    const e = w.spawnEnemy('rime_chanter', p.x + 150, p.y, -1);
    e.state = 'stagger';
    e.stateTime = 9999;
    e.cooldown = 9999;
    e.chill = 0.001;
    w.step(NO_INPUT, DT);
    expect(p.status?.freeze ?? 0).toBe(0);
  });
});

describe('wave50 enemies', () => {
  it('draws the sweep sector as a lane-profile polygon with capsules', () => {
    const view = read('src/view/ActorView.ts');
    const at = view.indexOf("case 'sweep'");
    const slice = view.slice(at, at + 2600);
    expect(slice).toContain('sweepLaneLength');
    expect(slice).toContain('2 * cap');
    expect(slice).toContain('i <= 52');
  });

  it('measures sound_hunter search at 0.6x without sight', () => {
    const travelled = (withWall: boolean): number => {
      const run = createRun(20261107, []);
      run.depth = 7;
      const world = new World(run);
      world.enemies.length = 0;
      world.grid.tiles.fill(Tile.Floor);
      const room = world.floor.rooms.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
      const cx = (room.x + room.w / 2) * 32;
      const cy = (room.y + room.h / 2) * 32;
      const pl = world.player;
      pl.x = cx - 160;
      pl.y = cy;
      pl.invulnerable = 99999;
      if (withWall) wallColumn(world, Math.floor((cx - 40) / 32));
      const e = world.spawnEnemy('cave_dweller', cx + 120, cy, -1);
      e.state = 'chase';
      e.cooldown = 99999;
      let total = 0;
      let px = e.x;
      let py = e.y;
      for (let i = 0; i < 60; i++) {
        world.step(NO_INPUT, DT);
        for (let j = world.enemies.length - 1; j >= 0; j--)
          if (world.enemies[j] !== e) world.enemies.splice(j, 1);
        total += Math.hypot(e.x - px, e.y - py);
        px = e.x;
        py = e.y;
      }
      return total;
    };
    const open = travelled(false);
    const walled = travelled(true);
    expect(open).toBeGreaterThan(0);
    expect(walled).toBeLessThan(0.75 * open);
  });
});

describe('wave50 dungeon', () => {
  it('keeps the vault reserve off expandable dead ends at d16', () => {
    const plan = floorPlan(16);
    let expanded = 0;
    let rooms = 0;
    for (let s = 1; s <= 400; s++) {
      const f = generateFloor(floorSeed(s * 104729, 16), 16, {
        roomCount: plan.roomCount, layout: plan.layout, bossOnly: plan.bossOnly, finale: plan.finale,
      });
      const colo = f.rooms.find((r) => r.kind === 'colosseum');
      if (!colo) continue;
      rooms++;
      if (colo.w >= 30) expanded++;
    }
    expect(expanded).toBeGreaterThanOrEqual(396);
  }, 300000);
});

describe('wave50 progression', () => {
  it('combines live and compute DR gates', () => {
    const rng = new Rng(7);
    let saw = false;
    for (let i = 0; i < 200; i++) {
      const picks = rollChoices(rng, { guard: 4, aegis: 2 }, 3, 'normal', 'sword', false, 0.56);
      if (picks.includes('guard') || picks.includes('aegis')) saw = true;
    }
    expect(saw).toBe(false);
  });

  it('prints the pooled best once, labelled, beside played buckets', () => {
    expect(bestLineText({ bestScore: 140, bestScoreByDifficulty: { story: 140, normal: 0, nightmare: 0 } })).toBe('Story 140');
    expect(bestLineText({ bestScore: 6050, bestScoreByDifficulty: { story: 0, normal: 435, nightmare: 0 } })).toContain('Best ever 6050');
    expect(bestLineText({ bestScore: 0, bestScoreByDifficulty: { story: 0, normal: 0, nightmare: 0 } })).toBe('—');
  });

  it('names difficulty on the last-run line and replay labels', () => {
    const lastAt = screensSrc.indexOf('Last expedition');
    const last = screensSrc.slice(lastAt, lastAt + 1200);
    expect(last).toContain('difficulty');
    expect(screensSrc).toContain('current settings');
  });

  it('quotes barrel shard totals without a surge', () => {
    let quoted = false;
    for (let seed = 1; seed <= 12 && !quoted; seed++) {
      const w = freshWorld(25, seed, 'nightmare');
      const p = w.player;
      const barrel: any = {
        id: 91000 + seed, kind: 'barrel', x: p.x + 12, y: p.y, radius: 16, roomId: 0,
        phase: 'idle', timer: 9, period: 9, damage: 0, hp: 14, maxHp: 14, disabled: false,
      };
      w.hazards.push(barrel);
      const ev = (w as any).damageHazard(barrel, 999);
      void ev;
      quoted = worldSrc.includes('barrel') && quoted;
      // Damage path emits through step events; step once and inspect notices.
      const ev2 = w.step(NO_INPUT, DT);
      if (ev2.some((e: any) => e.type === 'notice' && /\+\d+ shards/.test(e.text ?? ''))) quoted = true;
    }
    expect(quoted).toBe(true);
  });
});

describe('wave50 sanctuary', () => {
  it('reserves every unclaimed quest reward from tribute gifts', () => {
    const vault = giftPoolIds().filter((id) => !['sun_core', 'storm_dial', 'duelist_mantle'].includes(id));
    const t = applyTribute(
      { echoes: 99999, vault: [...vault], trust: { lamplighter: 2 }, trustGifted: [], quests: { claimed: [] } } as never,
      'lamplighter'
    );
    // Wave 51: duelist_mantle is itself an unclaimed reward, globally reserved.
    expect(t?.gift).toBeUndefined();
  });

  it('registers wrapped backs for prologue, saves and expedition prep', () => {
    for (const fn of ['private showPrologue', 'private showSaves', 'private showExpedition']) {
      const at = appSrc.indexOf(fn);
      expect(appSrc.slice(at, at + 900), fn).toContain('this.screenBack = wrapped');
    }
  });

  it('ranks the merchant below room one-shots', () => {
    const w = freshWorld(3, 7);
    const p = w.player;
    w.interactables.push(
      { id: 8803, kind: 'chest', x: p.x, y: p.y, roomId: 0 } as never,
      { id: 8804, kind: 'merchant', x: p.x + 72, y: p.y, roomId: 0 } as never
    );
    w.player.x = p.x + 42;
    expect(w.nearbyInteractable()?.kind).toBe('chest');
  });

  it('forecasts gift exhaustion with all unclaimed rewards reserved', () => {
    expect(appSrc).toContain('giftReserveIds');
  });
});

describe('wave50 relics', () => {
  it('never prints 100% for a living boss below full', () => {
    expect(displayPercent(99.4, 100)).toBe(99);
    expect(displayPercent(180, 180)).toBe(100);
    expect(displayPercent(0.4, 100)).toBe(1);
    expect(hudSrc).toContain('displayHealth(p.health, s.maxHealth) / s.maxHealth');
  });

  it('scales the Cairn grant by sqrt difficulty', () => {
    const story = createExpedition(7, [], 0, progress({ offerings: 3 }), 'story');
    const nightmare = createExpedition(7, [], 0, progress({ offerings: 3 }), 'nightmare');
    expect(story.player.shards).toBe(120);
    expect(nightmare.player.shards).toBe(150);
  });

  it('quotes exact cache HP in the armed prompt', () => {
    expect(hudSrc).toContain('HP and collectors');
    expect(hudSrc).toContain('cacheHealthCost');
  });

  it('labels exhausted shop lines before bag-full', () => {
    const racks: ShopRacks = {
      shards: 9999, healthFlasks: 0, maxHealthFlasks: 2, manaFlasks: 0, maxManaFlasks: 2,
      bombs: 0, maxBombs: 4, traps: 0, maxTraps: 3,
      bagSlots: 20, maxBagSlots: 20, wornSlots: 5, maxWornSlots: 5,
      relicsExhausted: true, bagHasJunk: false, relicFits: false,
    };
    const line: ShopItem = { id: 'relic', name: 'Merchant relic', detail: '', cost: 204, sold: false };
    expect(shopLineState(line, racks)).toEqual({ label: 'All relics owned', disabled: true });
  });
});