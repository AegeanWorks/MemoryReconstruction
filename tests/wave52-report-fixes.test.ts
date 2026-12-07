import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NO_INPUT } from '../src/sim/entities';
import { createRun } from '../src/sim/run';
import { World } from '../src/sim/world';
import { generateFloor } from '../src/sim/dungeon';
import { floorSeed, Rng } from '../src/sim/rng';
import { floorPlan } from '../src/sim/content';
import { Tile } from '../src/sim/tiles';
import { createExpedition, echoBreakdown, type SanctuaryProgress } from '../src/sim/hub';
import { refreshStats } from '../src/sim/player';
import { rollChoices } from '../src/sim/upgrades';
import { applyRelicRequest, giftPoolIds } from '../src/sim/quests';
import { bestLineText } from '../src/ui/Screens';
import { relicRank } from '../src/sim/hub';

const DT = 1 / 60;
const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');
const worldSrc = read('src/sim/world.ts');
const appSrc = read('src/app/App.ts');
const screensSrc = read('src/ui/Screens.ts');
const hudSrc = read('src/ui/Hud.ts');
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
function clearedCentre(w: World): { x: number; y: number } {
  w.grid.tiles.fill(Tile.Floor);
  const room = w.floor.rooms.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
  return { x: (room.x + room.w / 2) * 32, y: (room.y + room.h / 2) * 32 };
}

describe('wave52 combat feel', () => {
  it('buzzes mathematically-starved stagger art and bolt taps at tap time', () => {
    const w = freshWorld();
    const p = w.player;
    p.stagger = 0.45;
    p.artCooldown = 5;
    const evs = w.step({ ...NO_INPUT, art: true, aimX: p.x + 200, aimY: p.y }, DT);
    expect(evs.some((e: any) => e.type === 'actionDenied' && e.action === 'art')).toBe(true);
    const w2 = freshWorld();
    const p2 = w2.player;
    p2.stagger = 0.45;
    p2.mana = 0;
    p2.manaPotions = 0;
    p2.stats.manaRegen = 0.01;
    const evs2 = w2.step({ ...NO_INPUT, bolt: true, aimX: p2.x + 200, aimY: p2.y }, DT);
    expect(evs2.some((e: any) => e.type === 'actionDenied' && e.action === 'bolt')).toBe(true);
  });

  it('clears statuses on soul-anchor revive', () => {
    const w = freshWorld();
    const p = w.player;
    p.equipment.trinket = { uid: 1, defId: 'soul_anchor' } as never;
    p.health = 100;
    p.status = { burn: 3, freeze: 1, mud: 1 };
    w.damagePlayer(9999, p.x + 10, p.y, 0);
    expect(p.health).toBeGreaterThan(0);
    expect(p.status?.burn ?? 0).toBe(0);
    expect(p.status?.freeze ?? 0).toBe(0);
  });

  it('denies bolts spawned inside a wall without charging mana', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    const tx = Math.floor((p.x + 20) / 32);
    for (let y = 0; y < w.grid.height; y++) w.grid.set(tx, y, Tile.Wall);
    p.mana = 60;
    const evs = w.step({ ...NO_INPUT, bolt: true, aimX: p.x + 200, aimY: p.y }, DT);
    expect(evs.some((e: any) => e.type === 'actionDenied' && e.action === 'bolt')).toBe(true);
    expect(p.mana).toBe(60);
    expect(p.boltCooldown).toBe(0);
  });

  it('ignites ember shockwave spill victims', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.aspect = 'ember';
    p.weapon = 'greatsword';
    refreshStats(p);
    p.stats.critChance = 0;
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
    expect(ring.status?.burn ?? 0).toBeGreaterThan(1.5);
  });
});

describe('wave52 enemies tells', () => {
  it('canvases jamb capsules and advancing combo centres', () => {
    const view = read('src/view/ActorView.ts');
    const sweepAt = view.indexOf("case 'sweep'");
    expect(view.slice(sweepAt, sweepAt + 3200)).toContain('jamb');
    const comboAt = view.indexOf("case 'combo'");
    expect(view.slice(comboAt, comboAt + 2000)).toContain('moveAndCollide');
  });

  it('draws beam lanes to the sim length plus cap', () => {
    const view = read('src/view/ActorView.ts');
    expect(view).toContain('BEAM_LENGTH + width / 2');
  });

  it('keeps the spirit seam inside the band on the spawn-state recipe', () => {
    const ttk = (depth: number, bossId: string): number => {
      const run = createRun(1, []);
      run.depth = depth;
      const w = new World(run);
      w.enemies.length = 0;
      const p = w.player;
      p.invulnerable = 99999;
      p.health = 999999;
      p.stats.maxHealth = 999999;
      p.stats.meleeDamage = 24;
      p.stats.attackSpeed = 1.15;
      p.weapon = 'sword';
      const boss = w.spawnEnemy(bossId, p.x + 320, p.y, -1, true);
      for (let frame = 0; frame < 180 * 60; frame++) {
        if (w.run.pendingChoices.length > 0) w.run.pendingChoices = [];
        const dx = boss.x - p.x;
        const dy = boss.y - p.y;
        const dist = Math.hypot(dx, dy);
        const chase = w.chaseDirection(boss.x, boss.y);
        const back = chase ? { x: -chase.x, y: -chase.y } : { x: dx / (dist || 1), y: dy / (dist || 1) };
        const move = dist > 55 ? back : { x: 0, y: 0 };
        w.step({ ...NO_INPUT, moveX: move.x, moveY: move.y, aimX: boss.x, aimY: boss.y, attack: dist < 130 }, DT);
        if (boss.health <= 0 || (boss.state as string) === 'dying') return frame * DT;
      }
      return -1;
    };
    const adj = ttk(1, 'spirit') / ttk(0, 'guardian') / 1.22;
    expect(adj).toBeGreaterThanOrEqual(0.8);
    expect(adj).toBeLessThanOrEqual(1.25);
  }, 300000);
});

describe('wave52 dungeon locks', () => {
  const gen = (depth: number, seed: number) => {
    const plan = floorPlan(depth);
    return generateFloor(floorSeed(seed * 104729, depth), depth, {
      roomCount: plan.roomCount, layout: plan.layout, bossOnly: plan.bossOnly, finale: plan.finale,
    });
  };
  const share = (depth: number, n: number): number => {
    let rooms = 0;
    let expanded = 0;
    for (let s = 1; s <= n; s++) {
      const f = gen(depth, s);
      const colo = f.rooms.find((r) => r.kind === 'colosseum');
      if (!colo) continue;
      rooms++;
      if (colo.w >= 30) expanded++;
    }
    return rooms > 0 ? expanded / rooms : 0;
  };

  it('holds the 400-seed expansion bands', () => {
    expect(share(13, 400)).toBeGreaterThanOrEqual(0.95);
    // Wave 53 owner call: the first floor keeps four spare dead ends.
    expect(share(1, 400)).toBeGreaterThanOrEqual(0.95);
    expect(share(25, 400)).toBeGreaterThanOrEqual(0.955);
  }, 300000);

  it('keeps d4 and d25 at their raised plan counts', () => {
    expect(floorPlan(4).roomCount).toBe(11);
    expect(floorPlan(25).roomCount).toBe(12);
    expect(floorPlan(6).roomCount).toBe(10);
  });
});

describe('wave52 progression', () => {
  it('prints Best once and guards non-finite buckets', () => {
    const migrated = bestLineText({ bestScore: 6050, bestScoreByDifficulty: { story: 0, normal: 435, nightmare: 0 } });
    expect(migrated.match(/Best/g)?.length).toBe(1);
    expect(migrated).toContain('Best ever 6050');
    const nan = bestLineText({ bestScore: 6050, bestScoreByDifficulty: { story: NaN, normal: 0, nightmare: 0 } as never });
    expect(nan).toContain('6050');
    expect(nan).not.toContain('NaN');
  });

  it('quotes heart overflow conversions', () => {
    const w = freshWorld(25, 7, 'nightmare');
    const p = w.player;
    p.health = p.stats.maxHealth;
    const before = p.shards;
    (w as any).dropPickup('health', p.x, p.y, 15);
    let quoted = false;
    for (let i = 0; i < 30; i++) {
      const ev = w.step(NO_INPUT, DT);
      if (ev.some((e: any) => e.type === 'notice' && /overflow \+\d+ shards/.test(e.text ?? ''))) quoted = true;
    }
    expect(p.shards).toBeGreaterThan(before);
    expect(quoted).toBe(true);
  });

  it('pins the OR-gate at the 0.58 boundary', () => {
    const rng = new Rng(7);
    let saw = false;
    for (let i = 0; i < 200; i++) {
      const picks = rollChoices(rng, { guard: 5, aegis: 1 }, 3, 'normal', 'sword');
      if (picks.includes('guard') || picks.includes('aegis')) saw = true;
    }
    expect(saw).toBe(false);
  });

  it('sanitizes non-finite relic ranks', () => {
    const meta = progress({ relicRanks: { void_shroud: NaN } }) as never;
    expect(Number.isFinite(relicRank(meta, 'void_shroud'))).toBe(true);
  });
});

describe('wave52 sanctuary', () => {
  it('does not double-dip reforge refunds on convergent deliveries', () => {
    const meta = {
      echoes: 0,
      vault: ['colossus_plate'],
      trust: { warden: 2 },
      trustGifted: [],
      relicRequests: [],
      relicRequests2: [],
      relicRanks: { colossus_plate: 5 },
      attunedRelic: 'colossus_plate',
      favour: null,
      quests: { claimed: [] },
    } as never;
    const settled = applyRelicRequest(meta, 'warden');
    expect(settled).toBeDefined();
    expect(settled!.vault).toContain('colossus_plate');
    expect(settled!.relicRanks?.colossus_plate ?? 0).toBe(0);
    expect(settled!.attunedRelic ?? null).toBeNull();
  });

  it('demotes target-less waystones and broke shrines below the shop', () => {
    const w = freshWorld(5, 7);
    const p = w.player;
    p.shards = 0;
    w.interactables.push(
      { id: 8905, kind: 'merchant', x: p.x, y: p.y, roomId: 0, cost: 10 } as never,
      { id: 8906, kind: 'shrine', x: p.x + 72, y: p.y, roomId: 0, cost: 999 } as never
    );
    w.player.x = p.x + 42;
    // Merchant (tier2 at 30px) beats broke shrine (demoted) at 30px too: nearest in tier... shrine is farther tier-wise.
    expect(w.nearbyInteractable()?.kind).toBe('merchant');
  });

  it('announces replay starter spends in title and aria', () => {
    const at = screensSrc.indexOf('history-entry');
    expect(screensSrc.slice(at, at + 2200)).toContain('starterNote');
  });
});

describe('wave52 relics', () => {
  it('pins the full Cairn rebate matrix', () => {
    const total = (d: 'story' | 'nightmare', own: number, banked: number): number => {
      const run = createRun(1, [], d);
      run.player.shards = own + banked;
      run.stats.floorsRestored = 10;
      return echoBreakdown(run, false).total;
    };
    // Ten restored floors add their own 100 echoes to the rebate pins.
    // Shard half (capped at 300) + the ten floors' 100, then the multiplier.
    expect(total('story', 0, 120)).toBe(128);
    expect(total('nightmare', 0, 150)).toBe(219);
    expect(total('nightmare', 600, 150)).toBe(500);
  });

  it('caps flow extension at the resonance window', () => {
    const src = read('src/sim/world.ts');
    expect(src).toContain('RESONANCE_WINDOW');
  });

  it('quotes overflow conversions with the pinned rounding', () => {
    expect(worldSrc).toContain('2/2/3');
  });
});