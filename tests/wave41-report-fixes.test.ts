import { describe, expect, it } from 'vitest';
import { NO_INPUT } from '../src/sim/entities';
import { createRun, xpForLevel } from '../src/sim/run';
import { World } from '../src/sim/world';
import { Rng } from '../src/sim/rng';
import { rollChoices, UPGRADES } from '../src/sim/upgrades';
import { swingImpact, spearTipScale, weaponDef } from '../src/sim/player';
import { rageAttackScale, rageDamageScale } from '../src/sim/rage';
import { applyAspect } from '../src/sim/aspects';
import { computeStats } from '../src/sim/upgrades';
import {
  EQUIPMENT,
  rollEquipment,
  equipmentDef,
  type RollContext,
} from '../src/sim/equipment';
import { generateFloor } from '../src/sim/dungeon';
import { floorPlan } from '../src/sim/content';
import {
  createExpedition,
  reforgeCost,
  relicSellEchoes,
  CAIRN_COST,
  type SanctuaryProgress,
} from '../src/sim/hub';
import {
  applyQuestClaim,
  applyTrustFavour,
  contractRushEchoes,
  stampContract,
  type QuestSnapshot,
} from '../src/sim/quests';
import { recoverFor } from '../src/sim/enemies';
import { defaultMeta } from '../src/save/SaveStore';

const DT = 1 / 60;
function progress(patch: Partial<SanctuaryProgress> = {}): SanctuaryProgress {
  return { echoes: 0, restorations: {}, checkpoint: 0, vault: [], ...patch };
}
function freshWorld(depth = 0): World {
  const run = createRun(7, []);
  run.depth = depth;
  const w = new World(run);
  w.enemies.length = 0;
  return w;
}
const snapshot = (over: Partial<QuestSnapshot> = {}): QuestSnapshot => ({
  fragments: 0, kills: 0, restored: 0, depth: 0, bosses: 0, elites: 0, relics: 0, trust: 0, ...over,
});

describe('wave41 combat feel', () => {
  it('scales swing impact by weapon weight and bodies hit, preserving the sword baseline', () => {
    expect(swingImpact('sword', false, 1)).toEqual({ hitstop: 0.035, shake: 2 });
    expect(swingImpact('sword', true, 1)).toEqual({ hitstop: 0.07, shake: 5 });
    const gs = swingImpact('greatsword', true, 3);
    expect(gs.hitstop).toBeGreaterThanOrEqual(0.11);
    expect(gs.shake).toBe(9);
    expect(swingImpact('spear', false, 1).hitstop).toBeLessThan(0.035);
  });

  it('ramps spear tip damage smoothly instead of a cliff', () => {
    expect(spearTipScale(0, 100)).toBeCloseTo(0.85, 5);
    expect(spearTipScale(100, 100)).toBeCloseTo(1.2, 5);
    let prev = -1;
    for (let d = 0; d <= 100; d += 10) {
      const v = spearTipScale(d, 100);
      expect(v).toBeGreaterThan(prev);
      prev = v;
    }
  });

  it('lunges by weapon: spear travels, greatsword plants', () => {
    const spear = freshWorld();
    spear.player.weapon = 'spear';
    spear.step({ ...NO_INPUT, attack: true, aimX: spear.player.x + 100, aimY: spear.player.y }, DT);
    expect(spear.player.knockX).toBeGreaterThan(150);
    const gs = freshWorld();
    gs.player.weapon = 'greatsword';
    gs.step({ ...NO_INPUT, attack: true, aimX: gs.player.x + 100, aimY: gs.player.y }, DT);
    expect(gs.player.knockX).toBeLessThan(60);
    expect(weaponDef('sword').steps[0].lunge).toBeGreaterThan(weaponDef('greatsword').steps[0].lunge);
  });

  it('cancels recovery early only when a buffered swing landed', () => {
    const measure = (withEnemy: boolean): number => {
      const w = freshWorld();
      const p = w.player;
      p.weapon = 'sword';
      if (withEnemy) {
        const e = w.spawnEnemy('scavenger', p.x + 40, p.y, -1);
        e.state = 'chase';
        e.health = 99999;
        e.maxHealth = 99999;
      }
      w.step({ ...NO_INPUT, attack: true, aimX: p.x + 100, aimY: p.y }, DT);
      w.step({ ...NO_INPUT, attack: true, aimX: p.x + 100, aimY: p.y }, DT);
      // Measure active swing time: hitstop freezes swingTime on a landed hit,
      // so wall-clock steps alone would hide the 80% cancel entirely.
      let active = 2 * DT;
      let prevTime = p.swingTime;
      for (let i = 0; i < 40; i++) {
        const prevCombo = p.combo;
        w.step({ ...NO_INPUT, aimX: p.x + 100, aimY: p.y }, DT);
        if (p.swingTime > prevTime || p.combo !== prevCombo) active += DT;
        prevTime = p.swingTime;
        if (p.combo === 1 && p.swingTime >= 0) return active;
      }
      return -1;
    };
    const landed = measure(true);
    const whiffed = measure(false);
    expect(landed).toBeGreaterThan(0);
    expect(landed).toBeLessThan(whiffed);
  });

  it('makes frenzy fast hands at berserker damage, not just a bigger number', () => {
    expect(rageDamageScale('frenzy')).toBeCloseTo(rageDamageScale('berserker'), 5);
    expect(rageAttackScale('frenzy')).toBeGreaterThan(1.1);
    expect(rageAttackScale('berserker')).toBe(1);
    expect(rageAttackScale('none')).toBe(1);
  });

  it('ignites on ember finishers only', () => {
    const w = freshWorld();
    const p = w.player;
    p.aspect = 'ember';
    p.weapon = 'spear';
    const e = w.spawnEnemy('scavenger', p.x + 60, p.y, -1);
    e.state = 'chase';
    e.cooldown = 999;
    e.health = 9999;
    e.maxHealth = 9999;
    w.step({ ...NO_INPUT, attack: true, aimX: p.x + 100, aimY: p.y }, DT);
    for (let i = 0; i < 6; i++) w.step({ ...NO_INPUT, aimX: p.x + 100, aimY: p.y }, DT);
    w.step({ ...NO_INPUT, attack: true, aimX: p.x + 100, aimY: p.y }, DT);
    for (let i = 0; i < 22; i++) {
      e.x = p.x + 60;
      e.y = p.y;
      w.step({ ...NO_INPUT, aimX: p.x + 100, aimY: p.y }, DT);
    }
    expect(e.status?.burn ?? 0).toBeGreaterThan(0);
  });

  it('spends freeze only on melee hits, not bolts', () => {
    const w = freshWorld();
    const e = w.spawnEnemy('scavenger', w.player.x + 80, w.player.y, -1);
    e.state = 'chase';
    e.health = 9999;
    e.maxHealth = 9999;
    e.status = { ...(e.status ?? { freeze: 0, burn: 0, mud: 0 }), freeze: 3 };
    const before = e.health;
    w.damageEnemy(e, 20, 'bolt', false, 0);
    expect(e.status?.freeze).toBe(3);
    expect(before - e.health).toBe(20);
    w.damageEnemy(e, 20, 'melee', false, 0);
    expect(e.status?.freeze).toBe(0);
    expect(before - e.health).toBe(50);
  });
});

describe('wave41 enemies: readable patterns', () => {
  it('locks mortar aim at tracking stop, not launch position', () => {
    const w = freshWorld();
    const p = w.player;
    const e = w.spawnEnemy('scavenger', p.x - 200, p.y, -1);
    e.state = 'windup';
    e.attack = 'mortar';
    e.stateTime = 0.16;
    e.dirX = 1;
    e.dirY = 0;
    w.step(NO_INPUT, DT);
    const lockedX = e.aimX;
    const lockedY = e.aimY;
    expect(lockedX).toBeDefined();
    p.x += 300;
    for (let i = 0; i < 30; i++) w.step(NO_INPUT, DT);
    expect(e.aimX).toBe(lockedX);
    expect(e.aimY).toBe(lockedY);
  });

  it('rotates trash caster attacks deterministically by depth', () => {
    const w = freshWorld(5);
    const p = w.player;
    const e = w.spawnEnemy('prism_entity', p.x + 150, p.y, -1);
    e.state = 'chase';
    const seen: string[] = [];
    for (let i = 0; i < 240 && seen.length < 4; i++) {
      e.cooldown = 0;
      w.step({ ...NO_INPUT, aimX: p.x + 100, aimY: p.y }, DT);
      const state = e.state as string;
      if (state === 'windup' && e.attack) seen.push(e.attack);
      if (state === 'windup') { e.state = 'chase'; e.stateTime = 0; }
    }
    expect(seen.slice(0, 4)).toEqual(['shot', 'mortar', 'spread', 'mines']);
  });

  it('gives heavy attacks longer recoveries than light ones', () => {
    const w = freshWorld();
    const slam = w.spawnEnemy('scavenger', w.player.x - 100, w.player.y, -1);
    (slam as { attack?: string }).attack = 'slam';
    slam.isBoss = false;
    const shot = w.spawnEnemy('scavenger', w.player.x - 120, w.player.y, -1);
    (shot as { attack?: string }).attack = 'shot';
    shot.isBoss = false;
    expect(recoverFor(slam)).toBeGreaterThan(recoverFor(shot));
  });
});

describe('wave41 dungeon pacing', () => {
  it('guarantees a vault on loop-layout floors from depth 1 up', () => {
    for (const depth of [1, 7, 8, 13, 22]) {
      const plan = floorPlan(depth);
      for (let seed = 1; seed <= 12; seed++) {
        const floor = generateFloor(seed * 31 + depth, depth, {
          roomCount: plan.roomCount, layout: plan.layout, bossOnly: plan.bossOnly, finale: plan.finale,
        });
        expect(floor.rooms.some((r) => r.kind === 'vault'), 'depth ' + depth + ' seed ' + seed).toBe(true);
      }
    }
  });

  it('keeps depth 0 floors spur-free (pinned teaching floor unchanged)', () => {
    const plan = floorPlan(0);
    const floor = generateFloor(42, 0, {
      roomCount: plan.roomCount, layout: plan.layout, bossOnly: plan.bossOnly, finale: plan.finale,
    });
    expect(floor.rooms).toHaveLength(7);
  });
});

describe('wave41 progression curves', () => {
  it('flattens the XP tail after level 8 while keeping early costs identical', () => {
    expect(xpForLevel(1)).toBe(42);
    expect(xpForLevel(5)).toBe(275);
    expect(xpForLevel(8)).toBe(1127);
    expect(xpForLevel(9)).toBe(1287);
    expect(xpForLevel(21)).toBe(3207);
    expect(xpForLevel(53)).toBe(8327);
  });

  it('never deals an all-common level-up draft, and leans into taken families', () => {
    const commons = new Set(UPGRADES.filter((u) => !u.featOnly && u.rarity === 'common').map((u) => u.id));
    for (let seed = 1; seed <= 60; seed++) {
      const picks = rollChoices(new Rng(seed), {}, 3);
      expect(picks.some((id) => !commons.has(id)), 'seed ' + seed).toBe(true);
    }
    const boltFamily = ['bolt_power', 'bolt_split', 'bolt_pierce', 'channel'];
    const countBolt = (taken: Record<string, number>): number => {
      let n = 0;
      const rng = new Rng(99);
      for (let i = 0; i < 300; i++) if (boltFamily.includes(rollChoices(rng, taken, 3)[0])) n++;
      return n;
    };
    expect(countBolt({ bolt_split: 1 })).toBeGreaterThan(countBolt({}));
  });

  it('prices the Cairn offering above its bank-back arbitrage', () => {
    expect(CAIRN_COST).toBeGreaterThan(22);
  });
});

describe('wave41 loot sources and reforge pricing', () => {
  function shareOf(pred: (id: string) => boolean, rolls: number, ctx?: RollContext, depth = 0): number {
    const rng = new Rng(1234);
    let hits = 0;
    for (let i = 0; i < rolls; i++) if (pred(rollEquipment(rng, depth, ctx).id)) hits++;
    return hits / rolls;
  }

  it('floors boss rarity: no commons, real epic chance at depth 0', () => {
    const common = new Set(EQUIPMENT.filter((e) => e.rarity === 'common').map((e) => e.id));
    const epic = new Set(EQUIPMENT.filter((e) => e.rarity === 'epic').map((e) => e.id));
    expect(shareOf((id) => common.has(id), 600, { source: 'boss' })).toBe(0);
    expect(shareOf((id) => epic.has(id), 600, { source: 'boss' })).toBeGreaterThan(0.15);
    expect(shareOf((id) => common.has(id), 600)).toBeGreaterThan(0.5);
  });

  it('weights drops toward the current stance and uncarried defs', () => {
    const dark = shareOf((id) => id === 'choir_staff', 3000, { weapon: 'sword' });
    const lit = shareOf((id) => id === 'choir_staff', 3000, { weapon: 'spear' });
    expect(dark).toBeLessThan(lit * 0.6);
    const dup = shareOf((id) => id === 'echo_dagger', 3000, { carried: new Set(['echo_dagger']) });
    const fresh = shareOf((id) => id === 'echo_dagger', 3000, {});
    expect(dup).toBeLessThan(fresh * 0.7);
  });

  it('scales reforge cost by rarity with partial sell-back', () => {
    const base = { echoes: 9999, restorations: {}, checkpoint: 0, vault: ['rusted_edge', 'void_cleaver'] };
    expect(reforgeCost({ ...base, vault: ['rusted_edge'] }, 'rusted_edge')).toBe(10);
    expect(reforgeCost(base, 'void_cleaver')).toBe(40);
    expect(relicSellEchoes({ ...base, relicRanks: { void_cleaver: 3 } }, 'void_cleaver')).toBe(35 + 120);
  });

  it('gives bolt and dash builds relic support from unused stats', () => {
    expect(equipmentDef('bog_crown').mods.boltDamage ?? 0).toBeGreaterThan(0);
    expect(equipmentDef('sun_core').mods.maxManaFlask).toBe(1);
    expect(equipmentDef('clockwork_gear').mods.dashDistance ?? 0).toBeGreaterThan(0);
    expect(equipmentDef('ember_drape').mods.dashRecharge ?? 0).toBeLessThan(0);
  });
});

describe('wave41 sanctuary contracts and favours', () => {
  const quest = {
    id: 'edges', npcId: 'smith', name: 'Edges for the Wall', text: 'x', kind: 'kills' as const,
    target: 120, rewardEchoes: 50,
  };

  it('pays rush only when the tracked quest crosses after commitment, within two runs', () => {
    const stamped = stampContract({ runs: 5 }, 'edges', 100);
    const meta = { ...stamped, trackedQuest: 'edges' as string | null };
    expect(contractRushEchoes(quest, meta, snapshot({ kills: 120 }))).toBe(25);
    // Not tracked: no rush.
    expect(contractRushEchoes(quest, { ...meta, trackedQuest: null }, snapshot({ kills: 120 }))).toBe(0);
    // Baseline already past target when stamped: no rush.
    const late = stampContract({ runs: 5 }, 'edges', 120);
    expect(contractRushEchoes(quest, { ...late, trackedQuest: 'edges' }, snapshot({ kills: 130 }))).toBe(0);
    // Window expired after three settled runs.
    const expired = { ...meta, runs: 9 };
    expect(contractRushEchoes(quest, expired, snapshot({ kills: 120 }))).toBe(0);
  });

  it('spends a heart on a favour and pauses the permanent stack', () => {
    const meta = { trust: { smith: 3 } as Record<string, number>, favour: null as string | null };
    const spent = applyTrustFavour(meta, 'smith');
    expect(spent?.trust.smith).toBe(2);
    expect(spent?.favour).toBe('smith');
    expect(applyTrustFavour(spent!, 'gardener')).toBeUndefined();
    expect(applyTrustFavour({ trust: { smith: 2 }, favour: null }, 'smith')).toBeUndefined();
  });

  it('applies favour stacks in the next expedition', () => {
    const keep = createExpedition(7, [], 0, progress({ trust: { smith: 3 }, vault: [] }));
    const favour = createExpedition(7, [], 0, progress({ trust: { smith: 2 }, favour: 'smith', vault: [] }));
    expect((favour.player.upgrades.edge ?? 0)).toBe((keep.player.upgrades.edge ?? 0) + 1);
  });
});
