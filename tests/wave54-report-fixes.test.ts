import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NO_INPUT } from '../src/sim/entities';
import { createRun, grantXp, restoreRun, xpForLevel } from '../src/sim/run';
import { World } from '../src/sim/world';
import { generateFloor } from '../src/sim/dungeon';
import { floorSeed } from '../src/sim/rng';
import { floorPlan } from '../src/sim/content';
import { Tile } from '../src/sim/tiles';
import { refreshStats } from '../src/sim/player';
import { BOSS_PATTERNS } from '../src/sim/enemies';
import {
  applyEquipment,
  EQUIPMENT,
  equipmentDef,
  reforgeScale,
  reforgeSparkle,
  relicSellShards,
} from '../src/sim/equipment';
import { computeStats } from '../src/sim/upgrades';
import {
  createExpedition,
  echoBreakdown,
  purchaseRestoration,
  reforgeSpendEchoes,
  relicSellEchoes,
  type SanctuaryProgress,
} from '../src/sim/hub';
import { modSummary } from '../src/ui/Screens';
import * as equipmentNs from '../src/sim/equipment';
import * as questsNs from '../src/sim/quests';

const DT = 1 / 60;
const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');
const appSrc = read('src/app/App.ts');
const screensSrc = read('src/ui/Screens.ts');
const viewSrc = read('src/view/ActorView.ts');
const worldSrc = read('src/sim/world.ts');

const clampReforgeRank = (
  equipmentNs as unknown as { clampReforgeRank?: (v: unknown) => number }
).clampReforgeRank;
const contractOpen = (
  questsNs as unknown as { contractOpen?: (meta: never, quest: never) => boolean }
).contractOpen;

function freshWorld(depth = 0, seed = 7): World {
  const run = createRun(seed, []);
  run.depth = depth;
  const w = new World(run);
  w.enemies.length = 0;
  return w;
}
function clearedCentre(w: World): { x: number; y: number } {
  w.grid.tiles.fill(Tile.Floor);
  const room = w.floor.rooms.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
  return { x: (room.x + room.w / 2) * 32, y: (room.y + room.h / 2) * 32 };
}
function progress(patch: Partial<SanctuaryProgress> = {}): SanctuaryProgress {
  return { echoes: 0, restorations: {}, checkpoint: 0, vault: [], ...patch };
}
const denial = (evs: readonly { type: string }[], action: string): boolean =>
  evs.some((e) => e.type === 'actionDenied' && (e as { action?: string }).action === action);

describe('wave54 combat commit snapshots', () => {
  function swingKnock(startRage: string, toggle: string | null): { dmg: number; kb: number } {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.weapon = 'sword';
    refreshStats(p);
    p.stats.critChance = 0;
    p.rage = startRage as never;
    const e = w.spawnEnemy('scavenger', p.x + 40, p.y, -1);
    e.state = 'stagger';
    e.stateTime = 9999;
    e.health = e.maxHealth = 500;
    w.step({ ...NO_INPUT, attack: true, aimX: p.x + 200, aimY: p.y }, DT);
    if (toggle) p.rage = toggle as never;
    for (let i = 0; i < 40 && e.health >= 500; i++) {
      e.x = p.x + 40;
      e.y = p.y;
      w.step({ ...NO_INPUT, aimX: p.x + 200, aimY: p.y }, DT);
    }
    return { dmg: 500 - e.health, kb: e.knockX };
  }

  it('keeps a committed swing knockback through a berserker toggle', () => {
    const control = swingKnock('none', null);
    const toggled = swingKnock('none', 'berserker');
    expect(control.dmg).toBeGreaterThan(0);
    expect(toggled.dmg).toBe(control.dmg);
    expect(toggled.kb).toBeCloseTo(control.kb, 0);
  });

  it('keeps berserker knockback when rage drops mid-swing', () => {
    const up = swingKnock('berserker', null);
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.weapon = 'sword';
    refreshStats(p);
    p.stats.critChance = 0;
    p.rage = 'berserker';
    const e = w.spawnEnemy('scavenger', p.x + 40, p.y, -1);
    e.state = 'stagger';
    e.stateTime = 9999;
    e.health = e.maxHealth = 500;
    w.step({ ...NO_INPUT, attack: true, aimX: p.x + 200, aimY: p.y }, DT);
    p.rage = 'none';
    for (let i = 0; i < 40 && e.health >= 500; i++) {
      e.x = p.x + 40;
      e.y = p.y;
      w.step({ ...NO_INPUT, aimX: p.x + 200, aimY: p.y }, DT);
    }
    expect(e.knockX).toBeCloseTo(up.kb, 0);
  });

  it('keeps dash-strike knockback through a berserker toggle', () => {
    const strike = (toggle: boolean): { dmg: number; kb: number } => {
      const w = freshWorld(0, 7);
      const c = clearedCentre(w);
      w.hazards.length = 0;
      const p = w.player;
      p.x = c.x;
      p.y = c.y;
      p.upgrades = { dash_strike: 1 };
      refreshStats(p);
      p.stats.critChance = 0;
      p.rage = 'none';
      const e = w.spawnEnemy('scavenger', p.x + 75, p.y, -1);
      e.state = 'stagger';
      e.stateTime = 9999;
      e.health = e.maxHealth = 500;
      w.step({ ...NO_INPUT, dash: true, moveX: 1, aimX: p.x + 200, aimY: p.y }, DT);
      if (toggle) p.rage = 'berserker';
      for (let i = 0; i < 30 && e.health >= 500; i++) {
        w.step({ ...NO_INPUT, moveX: 1, aimX: p.x + 200, aimY: p.y }, DT);
      }
      return { dmg: 500 - e.health, kb: e.knockX };
    };
    const control = strike(false);
    expect(control.dmg).toBeGreaterThan(0);
    expect(strike(true).kb).toBeCloseTo(control.kb, 0);
  });

  it('does not upgrade an in-flight bolt by toggling crit odds', () => {
    const drop = (toggle: boolean): number => {
      const w = freshWorld();
      const c = clearedCentre(w);
      w.hazards.length = 0;
      const p = w.player;
      p.x = c.x;
      p.y = c.y;
      p.rage = 'none';
      p.mana = 60;
      p.stats.critChance = 0;
      p.stats.critMultiplier = 2;
      const e = w.spawnEnemy('scavenger', p.x + 200, p.y, -1);
      e.state = 'stagger';
      e.stateTime = 9999;
      e.health = e.maxHealth = 500;
      w.step({ ...NO_INPUT, bolt: true, aimX: p.x + 220, aimY: p.y }, DT);
      if (toggle) p.stats.critChance = 1;
      for (let i = 0; i < 60 && e.health >= 500; i++) {
        e.x = p.x + 200;
        e.y = p.y;
        w.step(NO_INPUT, DT);
      }
      return 500 - e.health;
    };
    expect(drop(false)).toBeGreaterThan(0);
    expect(drop(true)).toBe(drop(false));
  });

  it('keeps dash-strike damage through a mid-dash stance switch', () => {
    const strike = (doSwitch: boolean): number => {
      const w = freshWorld(0, 7);
      const c = clearedCentre(w);
      w.hazards.length = 0;
      const p = w.player;
      p.x = c.x;
      p.y = c.y;
      p.upgrades = { dash_strike: 1 };
      p.equipment.weapon = { uid: 9901, defId: 'echo_dagger', rank: 0 } as never;
      p.weapon = 'spear';
      refreshStats(p);
      p.dashCharges = 2;
      const e = w.spawnEnemy('scavenger', p.x + 75, p.y, -1);
      e.state = 'stagger';
      e.stateTime = 9999;
      e.health = e.maxHealth = 500;
      w.step({ ...NO_INPUT, dash: true, moveX: 1, aimX: p.x + 200, aimY: p.y }, DT);
      if (doSwitch) w.step({ ...NO_INPUT, weapon: 0, moveX: 1, aimX: p.x + 200, aimY: p.y }, DT);
      for (let i = 0; i < 30 && e.health >= 500; i++) {
        w.step({ ...NO_INPUT, moveX: 1, aimX: p.x + 200, aimY: p.y }, DT);
      }
      return 500 - e.health;
    };
    expect(strike(false)).toBeGreaterThan(0);
    expect(strike(true)).toBe(strike(false));
  });

  it('keeps dash distance through a mid-dash stat change', () => {
    const travel = (toggle: boolean): number => {
      const w = freshWorld();
      const c = clearedCentre(w);
      w.hazards.length = 0;
      const p = w.player;
      p.x = c.x;
      p.y = c.y;
      p.dashCharges = 2;
      const from = { x: p.x, y: p.y };
      w.step({ ...NO_INPUT, dash: true, moveX: 1, aimX: p.x + 200, aimY: p.y }, DT);
      if (toggle) p.stats.dashDistance = 2;
      while (p.dashTime > 0) w.step({ ...NO_INPUT, aimX: p.x + 200, aimY: p.y }, DT);
      return Math.hypot(p.x - from.x, p.y - from.y);
    };
    expect(travel(false)).toBeGreaterThan(80);
    expect(Math.abs(travel(true) - travel(false))).toBeLessThan(2);
  });

  it('does not upgrade a committed swing by mutating melee mid-swing', () => {
    const swingDamage = (toggle: boolean): number => {
      const w = freshWorld();
      const c = clearedCentre(w);
      w.hazards.length = 0;
      const p = w.player;
      p.x = c.x;
      p.y = c.y;
      p.weapon = 'sword';
      refreshStats(p);
      p.stats.critChance = 0;
      p.rage = 'none';
      const e = w.spawnEnemy('scavenger', p.x + 40, p.y, -1);
      e.state = 'stagger';
      e.stateTime = 9999;
      e.health = e.maxHealth = 500;
      w.step({ ...NO_INPUT, attack: true, aimX: p.x + 200, aimY: p.y }, DT);
      if (toggle) p.stats.meleeDamage *= 2;
      for (let i = 0; i < 40 && e.health >= 500; i++) {
        e.x = p.x + 40;
        e.y = p.y;
        w.step({ ...NO_INPUT, aimX: p.x + 200, aimY: p.y }, DT);
      }
      return 500 - e.health;
    };
    expect(swingDamage(false)).toBeGreaterThan(0);
    expect(swingDamage(true)).toBe(swingDamage(false));
  });
});

describe('wave54 combat placement and stagger denials', () => {
  it('denies a trap whose point lands inside a wall', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    void c;
    const ty = Math.floor(p.y / 32);
    const tx = Math.floor((p.x + 20) / 32);
    w.grid.set(tx, ty, Tile.Wall);
    p.x = tx * 32 - 11.5;
    p.y = ty * 32 + 16;
    p.traps = 2;
    const evs = w.step({ ...NO_INPUT, trap: true, aimX: p.x + 200, aimY: p.y }, DT);
    expect(denial(evs, 'trap')).toBe(true);
    expect(p.traps).toBe(2);
    expect(w.hazards.some((h) => h.kind === 'trap')).toBe(false);
  });

  it('places a trap on open ground and spends the charge', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.traps = 2;
    w.step({ ...NO_INPUT, trap: true, aimX: p.x + 200, aimY: p.y }, DT);
    expect(p.traps).toBe(1);
    expect(w.hazards.some((h) => h.kind === 'trap')).toBe(true);
  });

  it('denies a bomb whose spawn point is inside a wall', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    void c;
    const ty = Math.floor(p.y / 32);
    const tx = Math.floor((p.x + 16) / 32);
    w.grid.set(tx, ty, Tile.Wall);
    p.x = tx * 32 - 11.5;
    p.y = ty * 32 + 16;
    p.bombs = 2;
    const evs = w.step({ ...NO_INPUT, bomb: true, aimX: p.x + 200, aimY: p.y }, DT);
    expect(denial(evs, 'bomb')).toBe(true);
    expect(p.bombs).toBe(2);
  });

  it('buzzes certainly-denied stagger taps on the tap frame', () => {
    const tapDenial = (setup: (p: World['player']) => void, input: object, action: string) => {
      const w = freshWorld();
      const c = clearedCentre(w);
      w.hazards.length = 0;
      const p = w.player;
      p.x = c.x;
      p.y = c.y;
      p.stagger = 0.45;
      setup(p);
      return denial(w.step({ ...NO_INPUT, ...input, aimX: p.x + 200, aimY: p.y }, DT), action);
    };
    expect(tapDenial((p) => void (p.bombs = 0), { bomb: true }, 'bomb')).toBe(true);
    expect(tapDenial((p) => void (p.traps = 0), { trap: true }, 'trap')).toBe(true);
    expect(
      tapDenial(
        (p) => {
          p.mana = p.stats.maxMana;
        },
        { manaPotion: true },
        'manaPotion'
      )
    ).toBe(true);
    expect(
      tapDenial(
        (p) => {
          p.health = p.stats.maxHealth;
          p.status = { burn: 0, freeze: 0, mud: 0 };
        },
        { potion: true },
        'potion'
      )
    ).toBe(true);
  });

  it('still executes stagger-pended actions that can succeed on recovery', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.stagger = 0.45;
    p.bombs = 2;
    w.step({ ...NO_INPUT, bomb: true, aimX: p.x + 200, aimY: p.y }, DT);
    for (let i = 0; i < 40; i++) w.step({ ...NO_INPUT, aimX: p.x + 200, aimY: p.y }, DT);
    expect(p.bombs).toBe(1);
    const w2 = freshWorld();
    const c2 = clearedCentre(w2);
    w2.hazards.length = 0;
    const p2 = w2.player;
    p2.x = c2.x;
    p2.y = c2.y;
    p2.stagger = 0.45;
    p2.health = 50;
    w2.step({ ...NO_INPUT, potion: true, aimX: p2.x + 200, aimY: p2.y }, DT);
    for (let i = 0; i < 40; i++) w2.step(NO_INPUT, DT);
    expect(p2.health).toBeGreaterThan(50);
  });
});

describe('wave54 enemies gates and tells', () => {
  const slot = (id: string, kind: string): number =>
    (BOSS_PATTERNS[id] as readonly string[]).indexOf(kind);
  function bossAt(defId: string, kind: string, dist: number) {
    const w = freshWorld(0, 11);
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.health = 10000;
    const b = w.spawnEnemy(defId, p.x + dist, p.y, 0);
    b.state = 'chase';
    b.cooldown = 0;
    b.patternIndex = slot(defId, kind);
    return { w, p, b };
  }

  it('keeps far short-reach boss patterns in chase instead of whiffing', () => {
    const cases: Array<[string, string, number]> = [
      ['frost_warden', 'sweep', 800],
      ['bone_tyrant', 'quake', 800],
      ['frost_warden', 'ring', 800],
      ['storm_warlord', 'pillars', 800],
      ['bone_tyrant', 'bomb', 800],
    ];
    for (const [defId, kind, dist] of cases) {
      const { w, b } = bossAt(defId, kind, dist);
      const idx = b.patternIndex;
      w.step(NO_INPUT, DT);
      w.step(NO_INPUT, DT);
      expect(b.state, `${defId} ${kind}@${dist}`).toBe('chase');
      expect(b.patternIndex).toBe(idx);
    }
  });

  it('still fires a sweep inside its reach', () => {
    const { w, b } = bossAt('frost_warden', 'sweep', 400);
    w.step(NO_INPUT, DT);
    w.step(NO_INPUT, DT);
    expect(b.state).toBe('windup');
  });

  it('gives swarm adds the spawn-in every other add gets', () => {
    const { w, b } = bossAt('hive_queen', 'swarm', 140);
    const firstSeen = new Map<number, { frame: number; state: string }>();
    let windupTooSoon = false;
    for (let f = 0; f < 300; f++) {
      w.step(NO_INPUT, DT);
      for (const e of w.enemies) {
        if (e.id === b.id) continue;
        const seen = firstSeen.get(e.id);
        if (!seen) firstSeen.set(e.id, { frame: f, state: e.state });
        else if (e.state === 'windup' && f - seen.frame < 42) windupTooSoon = true;
      }
      if (firstSeen.size >= 3 && f > 120) break;
    }
    expect(firstSeen.size).toBeGreaterThan(0);
    for (const seen of firstSeen.values()) expect(seen.state).toBe('spawning');
    expect(windupTooSoon).toBe(false);
  });

  function comboRun(frozen: boolean) {
    const { w, p, b } = bossAt('dread_champion', 'combo', 50);
    void p;
    if (frozen) b.status = { burn: 0, freeze: 5, mud: 0 };
    let start: { x: number; y: number } | null = null;
    const slashes: Array<{ x: number; y: number }> = [];
    for (let f = 0; f < 300 && slashes.length < 3; f++) {
      const evs = w.step(NO_INPUT, DT);
      if (!start && b.state === 'windup') start = { x: b.x, y: b.y };
      for (const e of evs)
        if (e.type === 'enemySlash') slashes.push({ x: e.x, y: e.y });
    }
    return { start, slashes, end: { x: b.x, y: b.y } };
  }

  it('scales frozen combo advance like every other enemy travel', () => {
    const clean = comboRun(false);
    const frozen = comboRun(true);
    expect(clean.start).not.toBeNull();
    expect(frozen.start).not.toBeNull();
    const disp = (r: ReturnType<typeof comboRun>): number =>
      Math.hypot(r.end.x - r.start!.x, r.end.y - r.start!.y);
    expect(disp(clean)).toBeGreaterThan(30);
    expect(disp(frozen)).toBeLessThan(20);
  });

  it('draws combo slashes at the centres that resolved', () => {
    const r = comboRun(false);
    expect(r.slashes.length).toBe(3);
    expect(Math.hypot(r.slashes[0].x - r.start!.x, r.slashes[0].y - r.start!.y)).toBeLessThan(2);
  });

  it('scales lane telegraphs by the enemy status slow', () => {
    const hits = viewSrc.match(/travelScaleOver|moveScaleAfter/g)?.length ?? 0;
    expect(hits).toBeGreaterThanOrEqual(3);
  });
});

describe('wave54 dungeon trials and expansion locks', () => {
  it('gives echo-trial floors breakables in the boss room', () => {
    for (const depth of [5, 11, 17, 20]) {
      for (let s = 1; s <= 20; s++) {
        const run = createRun(s * 104729, []);
        run.depth = depth;
        const w = new World(run);
        const boss = w.floor.rooms.find((r) => r.kind === 'boss');
        expect(boss, `d${depth} seed ${s} boss room`).toBeDefined();
        const crystals = w.hazards.filter(
          (h) =>
            h.kind === 'crystal' &&
            h.x >= boss!.x * 32 &&
            h.x < (boss!.x + boss!.w) * 32 &&
            h.y >= boss!.y * 32 &&
            h.y < (boss!.y + boss!.h) * 32
        );
        expect(crystals.length, `d${depth} seed ${s}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('locks every eligible depth expansion band at 400 seeds', () => {
    const floors: Record<number, number> = {
      1: 380, 2: 396, 3: 380, 4: 384, 6: 380, 7: 396, 8: 396, 9: 396, 10: 396,
      12: 380, 13: 380, 14: 396, 15: 396, 16: 396, 18: 396, 19: 396, 21: 396,
      22: 396, 23: 380, 24: 396, 25: 382,
    };
    for (const [depthStr, min] of Object.entries(floors)) {
      const depth = Number(depthStr);
      const plan = floorPlan(depth);
      let expanded = 0;
      for (let s = 1; s <= 400; s++) {
        const f = generateFloor(floorSeed(s * 104729, depth), depth, {
          roomCount: plan.roomCount, layout: plan.layout, bossOnly: plan.bossOnly, finale: plan.finale,
        });
        const colo = f.rooms.find((r) => r.kind === 'colosseum');
        if (colo && colo.w >= 30) expanded++;
      }
      expect(expanded, `depth ${depth}`).toBeGreaterThanOrEqual(min);
    }
  }, 300000);
});

describe('wave54 relics and progression invariants', () => {
  it('clamps non-finite ranks to zero on every surface', () => {
    expect(clampReforgeRank?.(Number.NaN)).toBe(0);
    expect(clampReforgeRank?.(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampReforgeRank?.(2.7)).toBe(2);
    expect(clampReforgeRank?.(99)).toBe(5);
    expect(reforgeScale(Number.NaN)).toBe(1);
    expect(reforgeScale(Number.POSITIVE_INFINITY)).toBe(1);
    const sparkle = reforgeSparkle(Number.NaN);
    expect(Number.isFinite(sparkle.stars)).toBe(true);
    expect(Number.isFinite(sparkle.size)).toBe(true);
    const ward = equipmentDef('ember_ward');
    expect(relicSellShards(ward, Number.NaN)).toBe(relicSellShards(ward, 0));
    expect(relicSellShards(ward, Number.POSITIVE_INFINITY)).toBe(relicSellShards(ward, 0));
    const infProg = progress({
      echoes: 1000,
      vault: ['ember_ward'],
      relicRanks: { ember_ward: Number.POSITIVE_INFINITY },
    });
    const zeroProg = progress({ echoes: 1000, vault: ['ember_ward'] });
    expect(reforgeSpendEchoes(infProg, 'ember_ward')).toBe(0);
    expect(relicSellEchoes(infProg, 'ember_ward')).toBe(relicSellEchoes(zeroProg, 'ember_ward'));
    const slots = (rank: number) =>
      ({
        weapon: null,
        armor: null,
        trinket: { uid: 1, defId: 'ember_ward', rank },
        head: null,
        cape: null,
      }) as never;
    const nanStats = applyEquipment(computeStats({}), slots(Number.NaN), 'sword');
    const zeroStats = applyEquipment(computeStats({}), slots(0), 'sword');
    expect(Number.isFinite(nanStats.damageReduction)).toBe(true);
    expect(nanStats.maxHealth).toBe(zeroStats.maxHealth);
  });

  it('stamps no rank on drops from non-finite meta ranks', () => {
    const w = freshWorld(0, 7);
    const c = clearedCentre(w);
    w.hazards.length = 0;
    (w as unknown as { relicRanks: Record<string, number> }).relicRanks =
      Object.fromEntries(EQUIPMENT.map((d) => [d.id, Number.POSITIVE_INFINITY]));
    (w as unknown as { dropEquipment(x: number, y: number): void }).dropEquipment(c.x, c.y);
    const pickups = (
      w as unknown as { pickups: Array<{ kind: string; equipment?: { rank?: number } }> }
    ).pickups;
    const drop = pickups.find((pk) => pk.kind === 'equipment');
    expect(drop).toBeDefined();
    expect(drop!.equipment!.rank).toBeUndefined();
  });

  it('caps dash distance at the stated three-times ceiling', () => {
    const slots = (rank: number) =>
      ({
        weapon: null,
        armor: null,
        trinket: { uid: 1, defId: 'clockwork_gear', rank },
        head: null,
        cape: null,
      }) as never;
    const capped = applyEquipment(computeStats({ dash_reach: 2 }), slots(0), 'sword');
    expect(capped.dashDistance).toBeLessThanOrEqual(3);
    const capped5 = applyEquipment(computeStats({ dash_reach: 2 }), slots(5), 'sword');
    expect(capped5.dashDistance).toBeLessThanOrEqual(3);
    const base = applyEquipment(computeStats({}), slots(0), 'sword');
    expect(base.dashDistance).toBeCloseTo(1.25, 5);
  });

  it('labels every paid mod in summaries', () => {
    expect(modSummary(equipmentDef('sun_core').mods, reforgeScale(5))).toContain('mana flask');
    expect(modSummary(equipmentDef('clockwork_gear').mods, 1)).toContain('+25% dash distance');
  });

  it('quotes ranked numbers in the reliquary and set-out rows', () => {
    const hits = screensSrc.split('modSummary(def.mods, reforgeScale(relicRank(').length - 1;
    // The reliquary and set-out rows (0 at HEAD; the reforge row phrases its own call differently).
    expect(hits).toBeGreaterThanOrEqual(2);
  });

  it('fires a bagged soul-anchor spare when the worn anchor shatters', () => {
    const w = freshWorld();
    const p = w.player;
    p.equipment.trinket = { uid: 1, defId: 'soul_anchor' } as never;
    p.inventory = [{ uid: 2, defId: 'soul_anchor' } as never];
    p.health = 50;
    w.damagePlayer(9999, p.x + 10, p.y, 0);
    expect(p.health).toBeGreaterThan(0);
    expect((p.equipment.trinket as { uid: number } | null)?.uid).toBe(2);
    expect(p.inventory.some((i) => i.defId === 'soul_anchor')).toBe(false);
  });

  it('caps restored echo counters at their legit maxima', () => {
    const run = createExpedition(7, [], 0, progress({}));
    run.stats.floorsRestored = 100;
    run.stats.bestResonance = 55;
    const restored = restoreRun(JSON.parse(JSON.stringify(run)))!;
    expect(restored.stats.floorsRestored).toBe(27);
    expect(restored.stats.bestResonance).toBe(10);
    const parts = echoBreakdown(restored, true);
    const byLabel = new Map(parts.parts.map((x) => [x.label, x.value]));
    expect(byLabel.get('Floors')).toBe(270);
    expect(byLabel.get('Flow peak')).toBe(20);
  });

  it('caps restored XP below one level cost', () => {
    const run = createExpedition(7, [], 0, progress({}));
    run.player.xp = 1e9;
    run.player.level = 1;
    const restored = restoreRun(JSON.parse(JSON.stringify(run)))!;
    expect(restored.player.xp).toBeLessThan(xpForLevel(1));
    grantXp(restored, 1, () => []);
    expect(restored.pendingChoices.length).toBeLessThanOrEqual(1);
    const run2 = createExpedition(7, [], 0, progress({}));
    const before = run2.player.xp;
    grantXp(run2, Number.NaN, () => []);
    expect(Number.isFinite(run2.player.xp)).toBe(true);
    expect(run2.player.xp).toBe(before);
  });

  it('caps the restored bag at the inventory slots', () => {
    const run = createExpedition(7, [], 0, progress({}));
    run.player.inventory = Array.from({ length: 25 }, (_, i) => ({
      uid: i + 1,
      defId: 'ember_ward',
    })) as never;
    const restored = restoreRun(JSON.parse(JSON.stringify(run)))!;
    expect(restored.player.inventory.length).toBe(20);
    const run2 = createExpedition(7, [], 0, progress({}));
    run2.player.inventory = Array.from({ length: 20 }, (_, i) => ({
      uid: i + 1,
      defId: 'ember_ward',
    })) as never;
    run2.player.equipment.trinket = { uid: 99, defId: 'scavenger_vest' } as never;
    const restored2 = restoreRun(JSON.parse(JSON.stringify(run2)))!;
    expect(restored2.player.inventory.length).toBe(20);
    expect(restored2.player.inventory.some((i) => i.defId === 'scavenger_vest')).toBe(true);
  });

  it('finite-guards hub meta helpers instead of writing NaN currency', () => {
    const bought = purchaseRestoration(
      {
        echoes: 1000,
        restorations: { hearth: Number.NaN },
        checkpoint: 0,
        vault: [],
      } as never,
      'hearth'
    )!;
    expect(Number.isFinite(bought.echoes)).toBe(true);
    const run = createExpedition(1, [], 0, {
      echoes: 0,
      restorations: {},
      checkpoint: 0,
      vault: [],
      offerings: Number.NaN,
    } as never);
    expect(Number.isFinite(run.player.shards)).toBe(true);
  });

  it('spills a saturated masterwork into its resident secondary', () => {
    const base = progress({
      restorations: { infirmary: 2, bulwark: 2 },
      quests: {
        claimed: ['long_tales', 'full_table', 'the_far_gate', 'keepers_gate'],
      },
      trust: { hearthkeeper: 3, warden: 3 },
    });
    const withMw = createExpedition(
      7,
      [],
      0,
      progress({ ...base, masterwork: { infirmary: 1, bulwark: 1 } })
    );
    const without = createExpedition(7, [], 0, base);
    expect(withMw.player.upgrades.flask).toBe(5);
    expect(without.player.upgrades.flask).toBe(5);
    expect(withMw.player.upgrades.guard).toBe(5);
    expect(without.player.upgrades.guard).toBe(5);
    expect(withMw.player.upgrades.vigor ?? 0).toBe((without.player.upgrades.vigor ?? 0) + 1);
    expect(withMw.player.upgrades.aegis ?? 0).toBe((without.player.upgrades.aegis ?? 0) + 1);
  });
});

describe('wave54 sanctuary copy and routing', () => {
  it('does not promise a favour stack resumes after the spend', () => {
    expect(screensSrc).not.toContain('resumes after it');
    expect(screensSrc).not.toContain('pauses until after that expedition');
  });

  it('gates contract dialogue on the sim eligibility window', () => {
    const quest = { id: 'edges', target: 10 } as never;
    const meta = (runs: number) =>
      ({
        runs,
        trackedQuest: 'edges',
        contractRuns: { edges: 5 },
        contractBaseline: { edges: 0 },
      }) as never;
    expect(contractOpen?.(meta(6), quest)).toBe(true);
    expect(contractOpen?.(meta(8), quest)).toBe(false);
    expect(
      contractOpen?.({ runs: 6, trackedQuest: 'edges' } as never, quest)
    ).toBe(false);
    const at = appSrc.indexOf('contractActive');
    expect(appSrc.slice(at, at + 400)).toContain('contractOpen');
  });

  it('states commission exceptions and attunement loss at delivery', () => {
    const at = screensSrc.indexOf('Give it for good?');
    expect(at).toBeGreaterThan(0);
    const slice = screensSrc.slice(Math.max(0, at - 2500), at + 800);
    expect(slice).toContain('keep yours');
    expect(slice).toMatch(/attunement/i);
  });

  it('describes restorations and masterworks truthfully', () => {
    expect(screensSrc).not.toContain('furniture returns');
    expect(screensSrc).toContain('one more level of the effect');
  });

  function panelSlice(name: string): string {
    const defAt = appSrc.indexOf(`private ${name}(`);
    const at = defAt >= 0 ? defAt : appSrc.indexOf(`${name}(`);
    if (at < 0) return '';
    const next = appSrc.indexOf('\n  private ', at + 1);
    return appSrc.slice(at, next > at ? next : at + 3000);
  }

  it('installs the wrapped back hook in every hub panel', () => {
    for (const name of [
      'showNpc',
      'openHubPanel',
      'showTraining',
      'showMeditation',
      'showReliquary',
      'showAspects',
      'showReforge',
      'showFeats',
      'showCairn',
      'showNoticeBoard',
      'showSanctuaryMenu',
    ]) {
      expect(panelSlice(name), name).toMatch(/screenBack\s*=/);
    }
    expect(panelSlice('showNpc')).toMatch(/showNpc\([^)]*back/);
  });

  it('closes the StationId cast seams', () => {
    expect(appSrc).not.toContain('as StationId');
    expect(worldSrc).not.toContain('as StationId');
    expect(viewSrc).toBeDefined();
  });
});