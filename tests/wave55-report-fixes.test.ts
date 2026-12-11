import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NO_INPUT } from '../src/sim/entities';
import { createRun, restoreRun } from '../src/sim/run';
import { World } from '../src/sim/world';
import { generateFloor } from '../src/sim/dungeon';
import { floorSeed } from '../src/sim/rng';
import { floorPlan, enemyDef } from '../src/sim/content';
import { Tile } from '../src/sim/tiles';
import { refreshStats } from '../src/sim/player';
import {
  BOSS_PATTERNS,
  dashStrikeThreatRange,
  lungeThreatRange,
} from '../src/sim/enemies';
import * as enemiesNs from '../src/sim/enemies';
import { scoreRun } from '../src/sim/feats';
import {
  createExpedition,
  purchaseRestoration,
  type SanctuaryProgress,
} from '../src/sim/hub';
import { vaultCarryPlan } from '../src/ui/Screens';

const travelScaleOver = (
  enemiesNs as unknown as {
    travelScaleOver?: (s: { burn: number; freeze: number; mud: number }, sec: number) => number;
  }
).travelScaleOver;

const DT = 1 / 60;
const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');
const screensSrc = read('src/ui/Screens.ts');
const viewSrc = read('src/view/ActorView.ts');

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
const slot = (id: string, kind: string): number =>
  (BOSS_PATTERNS[id] as readonly string[]).indexOf(kind);
function bossAt(defId: string, kind: string, dist: number, asBoss = true) {
  const w = freshWorld(0, 11);
  const c = clearedCentre(w);
  w.hazards.length = 0;
  const p = w.player;
  p.x = c.x;
  p.y = c.y;
  p.health = 10000;
  const b = w.spawnEnemy(defId, p.x + dist, p.y, 0, asBoss);
  b.state = 'chase';
  b.cooldown = 0;
  const pat = BOSS_PATTERNS[defId];
  b.patternIndex = pat ? (pat as readonly string[]).indexOf(kind) : 0;
  return { w, p, b };
}

describe('wave55 combat queues and snapshots', () => {
  it('holds interact taps through stagger until recovery', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.health = 50;
    p.stagger = 0.45;
    w.interactables.push({
      id: 99001, kind: 'fountain', x: p.x + 10, y: p.y, used: false, cost: 0,
    } as never);
    const evs = w.step({ ...NO_INPUT, interact: true, aimX: p.x + 200, aimY: p.y }, DT);
    expect(p.health).toBe(50);
    expect(evs.some((e) => e.type === 'interact')).toBe(false);
    for (let i = 0; i < 40; i++) w.step(NO_INPUT, DT);
    expect(p.health).toBeGreaterThan(50);
  });
  it('holds interact taps through a dash until it lands', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.health = 50;
    p.dashCharges = 2;
    w.interactables.push({
      id: 99002, kind: 'fountain', x: p.x + 10, y: p.y, used: false, cost: 0,
    } as never);
    w.step({ ...NO_INPUT, dash: true, moveX: 1, aimX: p.x + 200, aimY: p.y }, DT);
    const evs = w.step({ ...NO_INPUT, interact: true, moveX: 1, aimX: p.x + 200, aimY: p.y }, DT);
    expect(p.health).toBe(50);
    expect(evs.some((e) => e.type === 'interact')).toBe(false);
  });
  it('keeps a buffered art weapon through a mid-dash switch', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.weapon = 'sword';
    refreshStats(p);
    p.dashCharges = 2;
    p.artCooldown = 0;
    w.step({ ...NO_INPUT, dash: true, moveX: 1, aimX: p.x + 200, aimY: p.y }, DT);
    w.step({ ...NO_INPUT, art: true, moveX: 1, aimX: p.x + 200, aimY: p.y }, DT);
    w.step({ ...NO_INPUT, weapon: 2, moveX: 1, aimX: p.x + 200, aimY: p.y }, DT);
    let artEv: { weapon?: string } | undefined;
    let cd = -1;
    for (let i = 0; i < 60 && !artEv; i++) {
      const evs = w.step({ ...NO_INPUT, moveX: 1, aimX: p.x + 200, aimY: p.y }, DT);
      artEv = evs.find((e) => e.type === 'weaponArt') as never;
      if (artEv) cd = p.artCooldown;
    }
    expect(artEv?.weapon).toBe('sword');
    expect(cd).toBeCloseTo(5, 0);
  });
  it('cannot dash-strike an enemy through a wall tile', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.dashCharges = 2;
    p.upgrades = { dash_strike: 1 };
    refreshStats(p);
    p.stats.critChance = 0;
    const tx = Math.floor((p.x + 40) / 32);
    const ty = Math.floor((p.y - 20) / 32);
    w.grid.set(tx, ty, Tile.Wall);
    const e = w.spawnEnemy('scavenger', tx * 32 + 8, ty * 32 + 24, -1);
    e.state = 'stagger';
    e.stateTime = 9999;
    e.health = e.maxHealth = 500;
    w.step({ ...NO_INPUT, dash: true, moveX: 1, aimX: p.x + 200, aimY: p.y }, DT);
    for (let i = 0; i < 20; i++) w.step({ ...NO_INPUT, moveX: 1, aimX: p.x + 200, aimY: p.y }, DT);
    expect(500 - e.health).toBe(0);
  });
  it('breaks props at the committed melee, not a doubled live one', () => {
    const loss = (toggle: boolean): number => {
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
      const h = {
        id: 99003, kind: 'barrel', x: p.x + 40, y: p.y, radius: 14, roomId: 0,
        phase: 'active', timer: 1, period: 1, damage: 0, hp: 999, maxHp: 999, disabled: false,
      } as never;
      w.hazards.push(h as never);
      w.step({ ...NO_INPUT, attack: true, aimX: p.x + 200, aimY: p.y }, DT);
      if (toggle) p.stats.meleeDamage *= 2;
      for (let i = 0; i < 20; i++) w.step({ ...NO_INPUT, aimX: p.x + 200, aimY: p.y }, DT);
      return 999 - (h as { hp: number }).hp;
    };
    expect(loss(false)).toBeGreaterThan(0);
    expect(loss(true)).toBe(loss(false));
  });
  it('heals lifesteal at the committed rate, not a toggled one', () => {
    const heal = (start: number, after: number): number => {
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
      p.health = 50;
      p.stats.lifesteal = start;
      const e = w.spawnEnemy('scavenger', p.x + 40, p.y, -1);
      e.state = 'stagger';
      e.stateTime = 9999;
      e.health = e.maxHealth = 500;
      w.step({ ...NO_INPUT, attack: true, aimX: p.x + 200, aimY: p.y }, DT);
      p.stats.lifesteal = after;
      for (let i = 0; i < 40 && e.health >= 500; i++) {
        e.x = p.x + 40;
        e.y = p.y;
        w.step({ ...NO_INPUT, aimX: p.x + 200, aimY: p.y }, DT);
      }
      return p.health;
    };
    expect(heal(0, 0.5)).toBe(50);
    expect(heal(0.5, 0)).toBeGreaterThan(50);
  });
  it('travels a frozen spear art at the slowed rate', () => {
    const disp = (frozen: boolean): number => {
      const w = freshWorld();
      const c = clearedCentre(w);
      w.hazards.length = 0;
      const p = w.player;
      p.x = c.x;
      p.y = c.y;
      p.weapon = 'spear';
      refreshStats(p);
      p.artCooldown = 0;
      p.stats.critChance = 0;
      if (frozen) p.status = { burn: 0, freeze: 2, mud: 0 };
      const from = { x: p.x, y: p.y };
      w.step({ ...NO_INPUT, art: true, aimX: p.x + 200, aimY: p.y }, DT);
      return Math.hypot(p.x - from.x, p.y - from.y);
    };
    expect(disp(false)).toBeGreaterThan(140);
    expect(disp(true)).toBeLessThan(60);
  });
  it('holds attack and bolt taps through the guard tail', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.weapon = 'spear';
    refreshStats(p);
    p.artCooldown = 0;
    p.stats.critChance = 0;
    w.step({ ...NO_INPUT, art: true, aimX: p.x + 200, aimY: p.y }, DT);
    expect(p.guardTime ?? 0).toBeGreaterThan(0);
    const evs = w.step({ ...NO_INPUT, attack: true, aimX: p.x + 200, aimY: p.y }, DT);
    expect(p.swingTime).toBeLessThan(0);
    expect(evs.some((e) => e.type === 'swing')).toBe(false);
    for (let i = 0; i < 20; i++) w.step({ ...NO_INPUT, aimX: p.x + 200, aimY: p.y }, DT);
    expect(p.swingTime).toBeGreaterThanOrEqual(0);
  });
});
describe('wave55 enemies gates and lanes', () => {
  it('keeps far hook/spread/fan/volley boss casts chasing', () => {
    const far: Array<[string, string]> = [
      ['bone_tyrant', 'hook'],
      ['frost_warden', 'spread'],
      ['crystal_guardian', 'fan'],
      ['spirit', 'volley'],
    ];
    for (const [defId, kind] of far) {
      const { w, b } = bossAt(defId, kind, 800);
      const idx = b.patternIndex;
      w.step(NO_INPUT, DT);
      w.step(NO_INPUT, DT);
      expect(b.state, `${defId} ${kind}@800`).toBe('chase');
      expect(b.patternIndex).toBe(idx);
    }
    const near: Array<[string, string, number]> = [
      ['bone_tyrant', 'hook', 300],
      ['frost_warden', 'spread', 600],
      ['crystal_guardian', 'fan', 600],
      ['spirit', 'volley', 700],
    ];
    for (const [defId, kind, dist] of near) {
      const { w, b } = bossAt(defId, kind, dist);
      w.step(NO_INPUT, DT);
      w.step(NO_INPUT, DT);
      expect(b.state, `${defId} ${kind}@${dist}`).toBe('windup');
    }
  });
  it('quantizes dash/lunge threat travel to whole frames', () => {
    expect(dashStrikeThreatRange(enemyDef('crystal_guardian'), 15)).toBeGreaterThanOrEqual(140);
    expect(lungeThreatRange(enemyDef('memory_echo'), 10)).toBeGreaterThanOrEqual(174);
  });
  it('opts trash duelists into bolt beyond dash threat', () => {
    const pick = (defId: string, dist: number, seed: number): string => {
      const w = freshWorld(0, seed);
      const c = clearedCentre(w);
      w.hazards.length = 0;
      const p = w.player;
      p.x = c.x;
      p.y = c.y;
      p.health = 10000;
      const b = w.spawnEnemy(defId, p.x + dist, p.y, 0);
      b.state = 'chase';
      b.cooldown = 0;
      w.step(NO_INPUT, DT);
      return b.attack ?? '';
    };
    expect(pick('crystal_guardian', 170, 11)).toBe('bolt');
    expect(pick('rime_duelist', 120, 11)).toBe('dashStrike');
    for (let s = 11; s <= 24; s++) expect(pick('rime_duelist', 250, s)).not.toBe('dashStrike');
  });
  it('splices the phase unlock into the next slot at wrap timings', () => {
    const { w, b } = bossAt('guardian', 'slam', 60);
    b.patternIndex = 4;
    b.health = Math.round(b.maxHealth * 0.7);
    w.damageEnemy(b, Math.round(b.maxHealth * 0.1), 'melee', false, 0);
    expect(b.pattern).toBeDefined();
    expect(b.pattern![b.patternIndex % b.pattern!.length]).toBe('ring');
  });
  it('holds a trash bomber first cast inside bomb reach', () => {
    const far = bossAt('bombardier', 'bomb', 300, false);
    far.w.step(NO_INPUT, DT);
    far.w.step(NO_INPUT, DT);
    expect(far.b.state).toBe('chase');
    const near = bossAt('bombardier', 'bomb', 200, false);
    near.w.step(NO_INPUT, DT);
    near.w.step(NO_INPUT, DT);
    expect(near.b.state).toBe('windup');
    expect(near.b.attack).toBe('bomb');
  });
  it('emits the hook resolve event on a whiff', () => {
    const { w, p, b } = bossAt('bone_tyrant', 'hook', 300);
    let hooks = 0;
    let dodged = false;
    for (let i = 0; i < 150; i++) {
      const evs = w.step(NO_INPUT, DT);
      hooks += evs.filter((e) => e.type === 'hook').length;
      if (!dodged && b.state === 'windup') {
        b.aimX = p.x;
        b.aimY = p.y;
        p.y -= 120;
        dodged = true;
      }
      if (hooks > 0) break;
    }
    expect(dodged).toBe(true);
    expect(hooks).toBe(1);
    expect(p.health).toBe(10000);
  });
});
describe('wave55 view lane integration', () => {
  it('integrates status expiry over lane travel', () => {
    expect(travelScaleOver?.({ burn: 0, freeze: 0.1, mud: 0 }, 0.6)).toBeCloseTo(0.874, 2);
    expect(travelScaleOver?.({ burn: 0, freeze: 2.2, mud: 0 }, 0.6)).toBeCloseTo(0.35, 2);
    expect(viewSrc).toContain('travelScaleOver');
  });
  it('draws combo swings in the sim angle order', () => {
    const at = viewSrc.indexOf("case 'combo'");
    const slice = viewSrc.slice(at, viewSrc.indexOf("case 'dashStrike'", at));
    expect(slice).toContain('[-0.4, 0.4, 0]');
  });
  it('drops the unreachable restoration-art lookup', () => {
    expect(viewSrc).not.toContain('RESTORATION_ART');
  });
});
describe('wave55 progression boundaries', () => {
  it('caps featOnly stacks and drops them from restored choices', () => {
    const run = createExpedition(7, [], 0, progress({}));
    run.player.upgrades = { feat_edge: 999 };
    run.pendingChoices = [{ source: 'level', options: ['feat_vigor'], rerolls: 0 } as never];
    const restored = restoreRun(JSON.parse(JSON.stringify(run)))!;
    expect(restored.player.upgrades.feat_edge ?? 0).toBeLessThanOrEqual(17);
    const opts = restored.pendingChoices[0]?.options ?? [];
    expect(opts).not.toContain('feat_vigor');
  });
  it('clamps captured-at-commit fields on restore', () => {
    const run = createExpedition(7, [], 0, progress({}));
    const p = run.player;
    p.swingTime = 0.1;
    p.swingMelee = 1e9;
    p.dashDistanceFactor = 99;
    p.swingRage = 1e9;
    p.dashCritChance = 5;
    p.swingKnockScale = 99;
    const restored = restoreRun(JSON.parse(JSON.stringify(run)))!;
    const rp = restored.player;
    expect(rp.swingMelee ?? 0).toBeLessThanOrEqual(rp.stats.meleeDamage);
    expect(rp.dashDistanceFactor ?? 0).toBeLessThanOrEqual(3);
    expect(rp.swingRage ?? 0).toBeLessThanOrEqual(1.35);
    expect(rp.dashCritChance ?? 0).toBeLessThanOrEqual(1);
    expect(rp.swingKnockScale ?? 0).toBeLessThanOrEqual(1.5);
  });
  it('keeps scoreRun finite and echo-parity at the restore boundary', () => {
    const run = createExpedition(7, [], 0, progress({}));
    run.stats.kills = Number.NaN;
    expect(Number.isFinite(scoreRun(run, false).total)).toBe(true);
    const run2 = createExpedition(7, [], 0, progress({}));
    run2.stats.floorsRestored = 100;
    const restoredPart = scoreRun(run2, false).parts.find((x) => x.label === 'Restored');
    expect(restoredPart!.value).toBeLessThanOrEqual(5400);
    const run3 = createExpedition(7, [], 0, progress({}));
    run3.stats.kills = 1e308;
    const restored3 = restoreRun(JSON.parse(JSON.stringify(run3)))!;
    expect(restored3.stats.kills).toBeLessThanOrEqual(Number.MAX_SAFE_INTEGER);
    expect(Number.isFinite(scoreRun(restored3, false).total)).toBe(true);
  });
  it('finite-guards the remaining hub depth and wallet helpers', () => {
    expect(createExpedition(1, [], Number.NaN, progress({})).depth).toBe(0);
    expect(
      purchaseRestoration(
        { echoes: Number.NaN, restorations: { hearth: 0 }, checkpoint: 0, vault: [] } as never,
        'hearth'
      )
    ).toBeUndefined();
    const run = createExpedition(7, [], 0, progress({}));
    run.deathSection = 1e300;
    const restored = restoreRun(JSON.parse(JSON.stringify(run)))!;
    expect(restored.deathSection ?? 0).toBeLessThanOrEqual(27);
  });
  it('normalises an invalid stance in the carry preview', () => {
    for (const stance of ['bow', ''] as const) {
      const meta = progress({
        startingWeapon: stance as never,
        vault: ['echo_dagger'],
        attunedRelic: 'echo_dagger',
      });
      expect(vaultCarryPlan(meta as never).get('echo_dagger')).toBe('worn');
    }
  });
});
describe('wave55 sanctuary copy pins', () => {
  it('feeds masterwork state into the hub rows', () => {
    const at = screensSrc.indexOf('function hubProgress');
    expect(screensSrc.slice(at, at + 400)).toContain('masterwork:');
  });
  it('states the room-repair cap and honest favour pause', () => {
    expect(screensSrc).not.toContain('(four per level)');
    expect(screensSrc).not.toContain('pauses until you earn');
  });
  it('warns on attunement loss in the sell row', () => {
    const at = screensSrc.indexOf('Sell ·');
    expect(at).toBeGreaterThan(0);
    expect(screensSrc.slice(at, at + 3500)).toContain('selling clears attunement');
  });
});
describe('wave55 dungeon lock tightening', () => {
  const expanded = (depth: number, n: number): number => {
    const plan = floorPlan(depth);
    let count = 0;
    for (let s = 1; s <= n; s++) {
      const f = generateFloor(floorSeed(s * 104729, depth), depth, {
        roomCount: plan.roomCount, layout: plan.layout, bossOnly: plan.bossOnly, finale: plan.finale,
      });
      const colo = f.rooms.find((r) => r.kind === 'colosseum');
      if (colo && colo.w >= 30) count++;
    }
    return count;
  };

  it('locks d1/d13 expansion at the saturated band', () => {
    expect(expanded(1, 400)).toBeGreaterThanOrEqual(396);
    expect(expanded(13, 400)).toBeGreaterThanOrEqual(396);
  }, 300000);

  it('locks d16 boss-room dead-end presence', () => {
    const plan = floorPlan(16);
    let dead = 0;
    for (let s = 1; s <= 400; s++) {
      const f = generateFloor(floorSeed(s * 104729, 16), 16, {
        roomCount: plan.roomCount, layout: plan.layout, bossOnly: plan.bossOnly, finale: plan.finale,
      });
      const boss = f.rooms.find((r) => r.kind === 'boss');
      if (boss && boss.doors.length === 1) dead++;
    }
    expect(dead).toBeGreaterThanOrEqual(398);
  }, 300000);
});