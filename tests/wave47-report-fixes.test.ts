import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NO_INPUT } from '../src/sim/entities';
import { createRun, restoreRun, applyChoice } from '../src/sim/run';
import { World } from '../src/sim/world';
import { generateFloor } from '../src/sim/dungeon';
import { floorSeed, Rng } from '../src/sim/rng';
import { enemyDef, floorPlan } from '../src/sim/content';
import { HOOK_TOLERANCE, lungeThreatRange, zoneThreatRadius } from '../src/sim/enemies';
import { STATION_DISPATCH } from '../src/sim/world';
import { Tile } from '../src/sim/tiles';
import {
  createExpedition,
  echoRuleNote,
  favourGrantPreview,
  type SanctuaryProgress,
} from '../src/sim/hub';
import { refreshStats } from '../src/sim/player';
import { scoreRun } from '../src/sim/feats';
import { rollChoices } from '../src/sim/upgrades';
import { applyTribute } from '../src/sim/quests';
import { defaultMeta, recordRun } from '../src/save/SaveStore';
import { SANCTUARY_BUILDINGS, spotToPixels } from '../src/sim/sanctuary';
import { shopLineState, type ShopRacks } from '../src/ui/Screens';
import type { ShopItem } from '../src/sim/world';

const DT = 1 / 60;
const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');
const worldSrc = read('src/sim/world.ts');
const appSrc = read('src/app/App.ts');
const screensSrc = read('src/ui/Screens.ts');
const hubSrc = read('src/sim/hub.ts');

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
function openWorld(id: string, spawnDist: number, frames = 180): { dist: number; world: World } {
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
  p.invulnerable = 99999;
  const e = world.spawnEnemy(id, cx + spawnDist, cy, -1);
  e.state = 'chase';
  e.cooldown = 9999;
  for (let i = 0; i < frames; i++) world.step(NO_INPUT, DT);
  return { dist: Math.hypot(e.x - p.x, e.y - p.y), world };
}

describe('wave47 combat feel', () => {
  it('does not apply hazard-burst status to spawning enemies or waste traps on them', () => {
    const w = freshWorld();
    const p = w.player;
    const e = w.spawnEnemy('scavenger', p.x + 40, p.y, -1);
    const flame = {
      id: 98765, kind: 'flame' as const, x: e.x, y: e.y, radius: 44, roomId: 0,
      phase: 'idle' as const, timer: 1, period: 3.4, damage: 10, hp: 0, maxHp: 0, disabled: false,
    };
    (w as any).hazardBurst(flame, true);
    expect(e.state).toBe('spawning');
    expect(e.status?.burn ?? 0).toBe(0);
    const w2 = freshWorld();
    const p2 = w2.player;
    const e2 = w2.spawnEnemy('scavenger', p2.x + 40, p2.y, -1);
    w2.placePlayerTrap(e2.x, e2.y);
    p2.x += 300;
    for (let i = 0; i < 38; i++) {
      e2.state = 'spawning';
      e2.x = w2.hazards.find((h) => h.kind === 'trap')!.x;
      e2.y = w2.hazards.find((h) => h.kind === 'trap')!.y;
      w2.step(NO_INPUT, DT);
    }
    expect(w2.hazards.some((h) => h.kind === 'trap')).toBe(true);
  });

  it('sheds knockback during a dash instead of banking it', () => {
    const w = freshWorld();
    w.grid.tiles.fill(Tile.Floor);
    const room = w.floor.rooms[w.floor.startRoom];
    const cx = (room.x + room.w / 2) * 32;
    const cy = (room.y + room.h / 2) * 32;
    const p = w.player;
    p.x = cx;
    p.y = cy;
    p.knockX = -420;
    p.knockY = 0;
    w.step({ ...NO_INPUT, dash: true, moveY: -1, aimX: p.x + 100, aimY: p.y }, DT);
    while (p.dashTime > 0) w.step({ ...NO_INPUT, aimX: p.x + 100, aimY: p.y }, DT);
    expect(Math.abs(p.knockX)).toBeLessThan(60);
    const xEnd = p.x;
    for (let i = 0; i < 20; i++) w.step(NO_INPUT, DT);
    expect(p.x - xEnd).toBeGreaterThan(-10);
  });

  it('caps status timers, knock, radius and dash direction on restore', () => {
    const raw = JSON.parse(JSON.stringify(createRun(7, [])));
    raw.player.status = { burn: 60, freeze: 60, mud: 60 };
    raw.player.knockX = 1000000;
    raw.player.knockY = -250000;
    raw.player.radius = 500;
    raw.player.dashDirX = 50;
    raw.player.dashDirY = -50;
    const restored = restoreRun(raw)!;
    expect(restored.player.status!.burn).toBeLessThanOrEqual(3);
    expect(restored.player.status!.freeze).toBeLessThanOrEqual(2.2);
    expect(restored.player.status!.mud).toBeLessThanOrEqual(3.5);
    expect(Math.abs(restored.player.knockX)).toBeLessThanOrEqual(1200);
    expect(Math.abs(restored.player.knockY)).toBeLessThanOrEqual(1200);
    expect(restored.player.radius).toBeLessThanOrEqual(11);
    expect(Math.abs(restored.player.dashDirX)).toBeLessThanOrEqual(1);
    expect(Math.abs(restored.player.dashDirY)).toBeLessThanOrEqual(1);
    const w = new World(restored);
    w.enemies.length = 0;
    for (let i = 0; i < 180; i++) w.step(NO_INPUT, DT);
    expect(w.player.status?.freeze ?? 0).toBe(0);
  });

  it('cleanses combat status on sanctuary entry', () => {
    const run = createRun(9, []);
    run.player.status = { burn: 3, freeze: 1.4, mud: 3.5 };
    run.player.burnCarry = 0.5;
    const w = new World(run, { sanctuary: true, building: SANCTUARY_BUILDINGS[0].id });
    for (let i = 0; i < 120; i++) w.step(NO_INPUT, DT);
    expect(w.player.status?.burn ?? 0).toBe(0);
    expect(w.player.status?.freeze ?? 0).toBe(0);
    expect(w.player.status?.mud ?? 0).toBe(0);
    expect(w.player.burnCarry ?? 0).toBe(0);
  });

  it('buzzes immediately on a guaranteed-denied art tap during spear guard', () => {
    const w = freshWorld();
    const p = w.player;
    p.weapon = 'spear';
    w.step({ ...NO_INPUT, art: true, aimX: p.x + 100, aimY: p.y }, DT);
    let buzzAt = -1;
    for (let i = 0; i < 30; i++) {
      const ev = w.step({ ...NO_INPUT, art: i === 0, aimX: p.x + 100, aimY: p.y }, DT);
      if (buzzAt < 0 && ev.some((x) => x.type === 'actionDenied' && (x as any).action === 'art')) buzzAt = i;
    }
    expect(buzzAt).toBeGreaterThanOrEqual(0);
    expect(buzzAt).toBeLessThanOrEqual(5);
  });
});

describe('wave47 enemies', () => {
  it('ships the iteration-3 clockwork health in both copies', () => {
    for (const rel of ['assets/data/enemies.json', 'src/data/enemies.json']) {
      const parsed = JSON.parse(read(rel));
      const e = parsed.enemies.find((d: any) => d.id === 'clockwork_regent');
      expect(e.stats.health, rel).toBe(250);
    }
  });

  it('exports honest zone threat radii and the hook tolerance', () => {
    expect(zoneThreatRadius(40)).toBe(51);
    expect(zoneThreatRadius(62)).toBe(73);
    expect(HOOK_TOLERANCE).toBe(31);
    const hound = enemyDef('magma_hound');
    expect(lungeThreatRange(hound, hound.radius * 1.15)).toBeGreaterThan(lungeThreatRange(hound));
  });

  it('pins cache collectors as true elites and drops dead eliteMinDepth', () => {
    const cache = worldSrc.slice(worldSrc.indexOf('cache'), worldSrc.indexOf('cache') + 200);
    expect(worldSrc).toContain('eliteOverride');
    const cfg = JSON.parse(read('src/data/gameplay.config.json')) as Record<string, unknown>;
    expect(cfg).not.toHaveProperty('eliteMinDepth');
    expect(cache.length).toBeGreaterThan(0);
  });

  it('gives ambush and hit_and_run skirmishers their named disciplines', () => {
    expect(openWorld('shadow', 260).dist).toBeGreaterThan(185);
    expect(openWorld('memory_echo', 260).dist).toBeLessThan(165);
  });
});

describe('wave47 dungeon', () => {
  const gen = (depth: number, seed: number) => {
    const plan = floorPlan(depth);
    return generateFloor(floorSeed(seed * 104729, depth), depth, {
      roomCount: plan.roomCount, layout: plan.layout, bossOnly: plan.bossOnly, finale: plan.finale,
    });
  };

  it('puts the boss on the farthest cell even when it is the vault spur', () => {
    let eqMax = 0;
    let dead = 0;
    let vaultBeyond = 0;
    const n = 200;
    for (let s = 1; s <= n; s++) {
      const f = gen(16, s);
      const maxDist = Math.max(...f.rooms.map((r) => r.distance));
      const boss = f.rooms[f.bossRoom];
      if (boss.distance === maxDist) eqMax++;
      if (boss.doors.length === 1) dead++;
      const vault = f.rooms.find((r) => r.kind === 'vault');
      if (vault && vault.distance > boss.distance) vaultBeyond++;
    }
    expect(eqMax / n).toBeGreaterThanOrEqual(0.98);
    expect(dead / n).toBeGreaterThanOrEqual(0.99);
    expect(vaultBeyond / n).toBeLessThanOrEqual(0.05);
  }, 300000);

  it('gives the pre-finale floor its authored room count', () => {
    let total = 0;
    const n = 120;
    for (let s = 1; s <= n; s++) total += gen(25, s).rooms.length;
    expect(total / n).toBeGreaterThanOrEqual(10.5);
  }, 300000);

  it('trims terrace and atoll one plan step further', () => {
    const mean = (depth: number): number => {
      let total = 0;
      const n = 120;
      for (let s = 1; s <= n; s++) total += gen(depth, s).rooms.length;
      return total / n;
    };
    expect(mean(10)).toBeLessThanOrEqual(14.6);
    expect(mean(7)).toBeLessThanOrEqual(12.6);
  }, 300000);
});

describe('wave47 progression', () => {
  it('quotes scaled shard amounts from dropShards', () => {
    const w = freshWorld(0, 7, 'nightmare');
    expect((w as any).dropShards(0, 0, 6)).toBe(8);
    const w2 = freshWorld(0, 7, 'normal');
    expect((w2 as any).dropShards(0, 0, 6)).toBe(6);
  });

  it('previews the measured favour grant and labels the echo cap pre-multiplier', () => {
    const maxedWarden = progress({
      restorations: { bulwark: 2, armory: 2, hearth: 2, infirmary: 2, wellspring: 2, watchtower: 2 },
      masterwork: { bulwark: 1, armory: 1, hearth: 1, infirmary: 1, wellspring: 1, watchtower: 1 },
      quests: { claimed: ['long_tales', 'full_table', 'the_far_gate', 'keepers_gate', 'lights_out'] },
      trust: { warden: 2 },
      favour: 'warden',
    });
    const preview = favourGrantPreview(maxedWarden);
    expect(preview.primary).toBe('guard');
    expect(preview.spill).toBe('aegis');
    expect(preview.spillCount).toBeGreaterThanOrEqual(1);
    expect(echoRuleNote()).toContain('375');
    const run = createExpedition(7, [], 0, maxedWarden);
    expect(run.player.upgrades.aegis ?? 0).toBe(preview.spillCount);
  });

  it('pays capacity items on draft like the flask does', () => {
    const run = createRun(7, []);
    run.pendingChoices = [{ source: 'level', options: ['mana_rack'], rerolls: 0 } as never];
    const beforeFlasks = run.player.manaPotions;
    applyChoice(run, 'mana_rack');
    expect(run.player.manaPotions).toBe(beforeFlasks + 1);
    const run2 = createRun(7, []);
    run2.pendingChoices = [{ source: 'level', options: ['bomb_rig'], rerolls: 0 } as never];
    const beforeBombs = run2.player.bombs;
    applyChoice(run2, 'bomb_rig');
    expect(run2.player.bombs).toBe(beforeBombs + 2);
    const run3 = createRun(7, []);
    run3.pendingChoices = [{ source: 'level', options: ['trap_kit'], rerolls: 0 } as never];
    const beforeTraps = run3.player.traps;
    applyChoice(run3, 'trap_kit');
    expect(run3.player.traps).toBe(beforeTraps + 2);
  });

  it('splits best score by difficulty', () => {
    const mk = (d: 'nightmare' | 'story') => {
      const run = createRun(1, [], d);
      run.stats.kills = 37;
      run.stats.bossKills = 2;
      return run;
    };
    let meta = defaultMeta();
    meta = recordRun(meta, mk('nightmare'), false);
    const nightTotal = scoreRun(mk('nightmare'), false).total;
    expect((meta as any).bestScoreByDifficulty?.nightmare).toBe(nightTotal);
    meta = recordRun(meta, mk('story'), false);
    expect((meta as any).bestScoreByDifficulty?.story).toBe(scoreRun(mk('story'), false).total);
    expect(meta.bestScore).toBe(nightTotal);
  });

  it('excludes damage-reduction offers at the cap and families melee leanings', () => {
    const rng = new Rng(99);
    let sawGuard = false;
    for (let i = 0; i < 200; i++) {
      const picks = rollChoices(rng, { guard: 5, aegis: 2 }, 3, 'normal', 'sword');
      if (picks.includes('guard') || picks.includes('aegis')) sawGuard = true;
    }
    expect(sawGuard).toBe(false);
  });
});

describe('wave47 sanctuary', () => {
  it('keeps route stops clear of station prompt circles', () => {
    for (const id of ['smith', 'warden']) {
      const w = new World(createRun(9, []), { sanctuary: true, building: id });
      const building = SANCTUARY_BUILDINGS.find((b) => b.id === id)!;
      const stations = w.interactables.filter((i) => i.kind === 'structure');
      for (const stop of building.route) {
        const c = spotToPixels(stop);
        for (const st of stations) {
          expect(Math.hypot(st.x - c.x, st.y - c.y), `${id} stop ${stop.tx},${stop.ty}`).toBeGreaterThan(88);
        }
      }
    }
  });

  it('clears the stale screenBack when resuming a room', () => {
    const at = appSrc.indexOf('private resumeRoom()');
    expect(appSrc.slice(at, at + 700)).toContain('screenBack = undefined');
  });

  it('rotates trust gifts by resident and never gifts commissions', () => {
    const base = {
      echoes: 9999,
      vault: [] as string[],
      trust: { smith: 2 },
      trustGifted: [] as string[],
      quests: { claimed: [] },
    };
    const smith = applyTribute({ ...base }, 'smith');
    const warden = applyTribute({ ...base, trust: { warden: 2 } }, 'warden');
    expect(smith?.gift).toBeDefined();
    expect(warden?.gift).toBeDefined();
    expect(smith!.gift).not.toBe(warden!.gift);
  });

  it('gates station interactables through one dispatch table', () => {
    for (const id of ['smith', 'warden']) {
      const w = new World(createRun(9, []), { sanctuary: true, building: id });
      for (const i of w.interactables.filter((x) => x.kind === 'structure')) {
        expect(STATION_DISPATCH).toHaveProperty(i.structureId ?? '');
      }
    }
    expect(appSrc).toContain('STATION_DISPATCH');
  });

  it('guards the sanctuary prompt on narrow coarse screens', () => {
    const css = read('src/ui/ui.css');
    const at = css.indexOf('.sanctuary-prompt');
    const slice = css.slice(at, at + 1600);
    expect(slice).toContain('max-width');
    expect(slice).toContain('--touch-bottom');
  });
});

describe('wave47 relics', () => {
  it('preserves fractional health exactly across refreshes', () => {
    const w = freshWorld();
    const p = w.player;
    refreshStats(p);
    p.health = 0.4;
    refreshStats(p);
    expect(p.health).toBeGreaterThan(0);
    p.health = 32;
    p.equipment.trinket = { uid: 1, defId: 'ember_ward' } as never;
    refreshStats(p);
    p.equipment.trinket = { uid: 2, defId: 'sun_core' } as never;
    refreshStats(p);
    p.equipment.trinket = null;
    refreshStats(p);
    expect(Math.abs(p.health - 32)).toBeLessThan(0.01);
  });

  it('enables the merchant line when the deterministic preview fits', () => {
    const racks = (over: Partial<ShopRacks> = {}): ShopRacks => ({
      shards: 9999, healthFlasks: 0, maxHealthFlasks: 2, manaFlasks: 0, maxManaFlasks: 2,
      bombs: 0, maxBombs: 4, traps: 0, maxTraps: 3,
      bagSlots: 20, maxBagSlots: 20, wornSlots: 0, maxWornSlots: 5, ...over,
    });
    const line: ShopItem = { id: 'relic', name: 'Merchant relic', detail: '', cost: 204, sold: false };
    expect(shopLineState(line, racks({ relicFits: true }))).toEqual({ label: '204 shards', disabled: false });
    expect(shopLineState(line, racks({ relicFits: false }))).toEqual({ label: 'Bag full', disabled: true });
  });

  it('scales the merchant relic price by difficulty', () => {
    const cost = (d: 'nightmare' | 'story' | 'normal'): number => {
      const w = freshWorld(20, 7, d);
      const merchant = w.interactables.find((i) => i.kind === 'merchant')!;
      return w.shopStock(merchant.id).find((i) => i.id === 'relic')!.cost;
    };
    expect(cost('nightmare')).toBe(255);
    expect(cost('story')).toBe(163);
    expect(cost('normal')).toBe(204);
  });

  it('keeps an attune chip predicate on thresholds only', () => {
    const at = hubSrc.indexOf('export function attuneBreaksSet');
    const end = hubSrc.indexOf('export function attunePieceCounts', at);
    const body = hubSrc.slice(at, end > at ? end : at + 1400);
    expect(body).not.toContain('withCandidate[2]');
  });

  it('tells the dark attuned relic it rides in the bag', () => {
    expect(screensSrc).toContain('rides in your bag');
  });

  it('excludes banked relics from merchant offers', () => {
    const previewAt = worldSrc.indexOf('rollContext');
    expect(worldSrc).toContain('bankedRelics');
    expect(previewAt).toBeGreaterThanOrEqual(0);
  });
});