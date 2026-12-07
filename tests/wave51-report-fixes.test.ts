import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NO_INPUT } from '../src/sim/entities';
import { createRun } from '../src/sim/run';
import { World } from '../src/sim/world';
import { generateFloor } from '../src/sim/dungeon';
import { floorSeed } from '../src/sim/rng';
import { floorPlan } from '../src/sim/content';
import { Tile } from '../src/sim/tiles';
import { createExpedition, echoBreakdown, type SanctuaryProgress } from '../src/sim/hub';
import { refreshStats } from '../src/sim/player';
import { applyTribute, giftPoolIds } from '../src/sim/quests';
import { bestLineText } from '../src/ui/Screens';
import { displayPercent } from '../src/ui/Hud';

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

describe('wave51 combat feel', () => {
  it('shockwaves from a prop-connected finisher', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.weapon = 'greatsword';
    refreshStats(p);
    p.stats.critChance = 0;
    const behind = w.spawnEnemy('mire_warden', p.x - 50, p.y, -1);
    behind.state = 'stagger';
    behind.stateTime = 9999;
    behind.health = behind.maxHealth = 500;
    w.hazards.push({
      id: 93001, kind: 'crate', x: p.x + 50, y: p.y, radius: 14, roomId: 0,
      phase: 'idle', timer: 9, period: 9, damage: 0, hp: 10, maxHp: 10, disabled: false,
    });
    p.combo = 0;
    p.comboWindow = 1;
    p.aim = 0;
    w.step({ ...NO_INPUT, attack: true, aimX: p.x + 200, aimY: p.y }, DT);
    for (let i = 0; i < 70; i++) {
      behind.x = p.x - 50;
      behind.y = p.y;
      w.step({ ...NO_INPUT, aimX: p.x + 200, aimY: p.y }, DT);
    }
    expect(behind.health).toBeLessThan(500);
  });

  it('buzzes a mathematically-starved stagger dash tap', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.stagger = 0.45;
    p.dashCharges = 0;
    p.stats.dashRecharge = 10;
    const evs = w.step({ ...NO_INPUT, dash: true, aimX: p.x + 200, aimY: p.y }, DT);
    expect(evs.some((e: any) => e.type === 'actionDenied' && e.action === 'dash')).toBe(true);
    const w2 = freshWorld();
    const c2 = clearedCentre(w2);
    const p2 = w2.player;
    p2.x = c2.x;
    p2.y = c2.y;
    p2.stagger = 0.45;
    p2.dashCharges = 0.97;
    p2.stats.dashRecharge = 10;
    w2.step({ ...NO_INPUT, dash: true, aimX: p2.x + 200, aimY: p2.y }, DT);
    expect(p2.dashBuffer).toBeGreaterThan(0);
  });

  it('ignites with weapon arts under the ember aspect', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.aspect = 'ember';
    p.weapon = 'sword';
    refreshStats(p);
    p.stats.critChance = 0;
    const e = w.spawnEnemy('scavenger', p.x + 60, p.y, -1);
    e.state = 'stagger';
    e.stateTime = 9999;
    e.health = e.maxHealth = 500;
    w.step({ ...NO_INPUT, art: true, aimX: p.x + 200, aimY: p.y }, DT);
    expect(e.health).toBeLessThan(500);
    expect(e.status?.burn ?? 0).toBeGreaterThan(1.5);
  });

  it('re-arms the clutch after a soul-anchor revive', () => {
    const w = freshWorld();
    const p = w.player;
    p.equipment.trinket = { uid: 1, defId: 'soul_anchor' } as never;
    p.health = 50;
    p.clutchUsed = true;
    w.damagePlayer(999, p.x + 10, p.y, 0);
    expect(p.health).toBeGreaterThan(0);
    expect(p.clutchUsed).toBe(false);
  });
});

describe('wave51 enemies tells', () => {
  it('strokes sweep discontinuity capsules', () => {
    const view = read('src/view/ActorView.ts');
    const at = view.indexOf("case 'sweep'");
    const slice = view.slice(at, at + 3200);
    expect(slice).toContain('52');
    expect(slice).toContain('jump');
  });

  it('draws combo swings at their advancing centres', () => {
    const view = read('src/view/ActorView.ts');
    const at = view.indexOf("case 'combo'");
    const slice = view.slice(at, at + 1600);
    expect(slice).toContain('moveAndCollide');
  });

  it('draws lanes at contact halfwidth and beams at sim length', () => {
    const view = read('src/view/ActorView.ts');
    expect(view).toContain('e.radius + 15');
    expect(view).toContain('BEAM_LENGTH + width / 2');
  });
});

describe('wave51 dungeon', () => {
  const gen = (depth: number, seed: number) => {
    const plan = floorPlan(depth);
    return generateFloor(floorSeed(seed * 104729, depth), depth, {
      roomCount: plan.roomCount, layout: plan.layout, bossOnly: plan.bossOnly, finale: plan.finale,
    });
  };
  const expandedShare = (depth: number, n = 200): number => {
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

  it('locks post-F7 expansion bands', () => {
    expect(expandedShare(13)).toBeGreaterThanOrEqual(0.95);
    const d1 = expandedShare(1);
    // Wave 52: the first floor keeps four spare dead ends, so its colosseum
    // expands on essentially every seed (was 48.5%).
    expect(d1).toBeGreaterThanOrEqual(0.95);
    expect(expandedShare(25)).toBeGreaterThanOrEqual(0.955);
  }, 300000);

  it('keeps d16 expansion at the restored level', () => {
    let expanded = 0;
    for (let s = 1; s <= 400; s++) {
      const f = gen(16, s);
      const colo = f.rooms.find((r) => r.kind === 'colosseum');
      if (colo && colo.w >= 30) expanded++;
    }
    expect(expanded).toBeGreaterThanOrEqual(396);
  }, 300000);
});

describe('wave51 progression', () => {
  it('prints the pooled best once and only when it leads', () => {
    expect(bestLineText({ bestScore: 140, bestScoreByDifficulty: { story: 140, normal: 0, nightmare: 0 } })).toBe('Story 140');
    expect(bestLineText({ bestScore: 6050, bestScoreByDifficulty: { story: 0, normal: 435, nightmare: 0 } })).toContain('Best ever 6050');
    expect(bestLineText({ bestScore: 0, bestScoreByDifficulty: { story: 0, normal: 0, nightmare: 0 } })).toContain('—');
  });

  it('quotes boss kill shards unconditionally', () => {
    let quoted = false;
    for (let seed = 1; seed <= 10 && !quoted; seed++) {
      const w = freshWorld(3, seed);
      const p = w.player;
      const boss = w.spawnEnemy('crystal_golem', p.x + 60, p.y, -1, true);
      boss.state = 'chase';
      w.damageEnemy(boss, 999999, 'melee', false, 0);
      const ev2 = w.step(NO_INPUT, DT);
      const texts = ev2.filter((e: any) => e.type === 'notice').map((e: any) => e.text as string);
      if (texts.some((t) => /\+\d+ shards/.test(t))) quoted = true;
    }
    expect(quoted).toBe(true);
  });
});

describe('wave51 sanctuary', () => {
  it('clears stale screenBacks when a run starts', () => {
    const at = appSrc.indexOf('private startRun(');
    expect(appSrc.slice(at, at + 500)).toContain('screenBack = undefined');
  });

  it('reserves every resident\'s unclaimed rewards from gifts', () => {
    const vault = giftPoolIds().filter((id) => !['echo_dagger', 'scavenger_vest'].includes(id));
    const t = applyTribute(
      { echoes: 99999, vault: [...vault], trust: { archivist: 2 }, trustGifted: [], quests: { claimed: [] } } as never,
      'archivist'
    );
    expect(t?.gift).toBe('scavenger_vest');
  });

  it('ranks exits above the merchant and broke shrines below ferries', () => {
    const w = freshWorld(3, 7);
    const p = w.player;
    // Wave 52: a target-less waystone demotes; mark another room visited so
    // this fixture's waystone has somewhere to lead.
    const other = w.floor.rooms.find((r) => r.id !== w.floor.startRoom)!;
    (w as any).visited[other.id] = true;
    w.interactables.push(
      { id: 8901, kind: 'waystone', x: p.x, y: p.y, roomId: 0 } as never,
      { id: 8902, kind: 'merchant', x: p.x + 72, y: p.y, roomId: 0 } as never
    );
    w.player.x = p.x + 42;
    expect(w.nearbyInteractable()?.kind).toBe('waystone');
  });

  it('keeps dispatch ids typed at the event boundary', () => {
    expect(read('src/view/ActorView.ts')).toContain('Record<StationId, string>');
  });
});

describe('wave51 relics', () => {
  it('quotes the Cairn grant by difficulty on the purchase screen', () => {
    expect(hubSrc).toContain('cairnGrantPerOffering');
    expect(screensSrc).toContain('cairnGrantPerOffering');
  });

  it('pins the Cairn rebate at sqrt scale', () => {
    const mk = (d: 'story' | 'nightmare', shards: number) => {
      const run = createRun(1, [], d);
      run.player.shards = shards;
      run.stats.floorsRestored = 10;
      return run;
    };
    // Ten restored floors add their own 100 echoes to the rebate pins.
    // Shard half + the ten floors' 100, then the difficulty multiplier.
    expect(echoBreakdown(mk('nightmare', 150), false).total).toBe(219);
    expect(echoBreakdown(mk('story', 120), false).total).toBe(128);
  });

  it('drives the boss bar from the displayed percent', () => {
    expect(hudSrc).toContain('displayPercent(boss.health, boss.maxHealth) / 100');
    expect(displayPercent(99.4, 100)).toBe(99);
    expect(displayPercent(180, 180)).toBe(100);
  });
});