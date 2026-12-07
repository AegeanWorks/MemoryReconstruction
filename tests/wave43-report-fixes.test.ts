import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NO_INPUT } from '../src/sim/entities';
import { createRun, type RunState } from '../src/sim/run';
import { World } from '../src/sim/world';
import { Rng } from '../src/sim/rng';
import { BASE_STATS, UPGRADES, rollChoices } from '../src/sim/upgrades';
import { aspectDef } from '../src/sim/aspects';
import { refreshStats, weaponDef } from '../src/sim/player';
import {
  EQUIPMENT,
  RELIC_SETS,
  equipmentDef,
  rollEquipment,
  scaledModValue,
  type RollContext,
} from '../src/sim/equipment';
import { generateFloor } from '../src/sim/dungeon';
import { enemyDef, floorPlan, FLOOR_PLANS } from '../src/sim/content';
import { BOSS_PATTERNS, phaseAbilities } from '../src/sim/enemies';
import { enemyWaveCap } from '../src/sim/tuning';
import { scoreRun } from '../src/sim/feats';
import {
  RESTORATIONS,
  createExpedition,
  echoBreakdown,
  masterworkCost,
  nextRestorationCost,
  purchaseMasterwork,
  reforgeRefundEchoes,
  restoredLevels,
  type SanctuaryProgress,
} from '../src/sim/hub';
import {
  QUESTS,
  applyRelicRequest,
  currentRelicRequest,
  questBoardEntries,
  stateAmbientLine,
  type QuestSnapshot,
} from '../src/sim/quests';
import { defaultMeta } from '../src/save/SaveStore';

const DT = 1 / 60;
const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
function progress(patch: Partial<SanctuaryProgress> = {}): SanctuaryProgress {
  return { echoes: 0, restorations: {}, checkpoint: 0, vault: [], ...patch };
}
function freshWorld(depth = 0, seed = 7): World {
  const run = createRun(seed, []);
  run.depth = depth;
  const w = new World(run);
  w.enemies.length = 0;
  return w;
}
const qsnapshot = (over: Partial<QuestSnapshot> = {}): QuestSnapshot => ({
  fragments: 0,
  kills: 0,
  restored: 0,
  depth: 0,
  bosses: 0,
  elites: 0,
  relics: 0,
  trust: 0,
  ...over,
});
function runWith(stats: Partial<RunState['stats']>, depth = 10, difficulty: RunState['difficulty'] = 'normal'): RunState {
  const run = createRun(7, [], difficulty);
  run.depth = depth;
  run.startDepth = depth;
  Object.assign(run.stats, stats);
  return run;
}

describe('wave43 combat feel', () => {
  it('lets combo follow-ups pierce hurt i-frames but never dodge grants', () => {
    const w = freshWorld();
    const p = w.player;
    // Hurt-origin i-frames: pierced (wave-40 behaviour preserved).
    p.invulnerable = 0.75;
    p.guardTime = 0;
    p.dashTime = 0;
    const hp = p.health;
    w.damagePlayer(10, p.x + 20, p.y, 110, true, true);
    expect(p.health).toBeLessThan(hp);
    // Dodge grant: blocked, and grazes instead.
    p.invulnerable = 0.24;
    p.guardTime = 0.24;
    p.dashTime = 0.1;
    const hp2 = p.health;
    w.damagePlayer(10, p.x + 20, p.y, 110, true, true);
    expect(p.health).toBe(hp2);
    // Soul-anchor refusal window: blocked too.
    p.dashTime = 0;
    p.guardTime = 0;
    p.invulnerable = 2;
    w.damagePlayer(10, p.x + 20, p.y, 110, true, true);
    expect(p.health).toBe(hp2);
  });

  it('queues flasks pressed mid-swing until the swing resolves', () => {
    const w = freshWorld();
    const p = w.player;
    p.health = 50;
    p.potions = 1;
    w.step({ ...NO_INPUT, attack: true, aimX: p.x + 100, aimY: p.y }, DT);
    expect(p.swingTime).toBeGreaterThan(0);
    w.step({ ...NO_INPUT, potion: true, aimX: p.x + 100, aimY: p.y }, DT);
    expect(p.health).toBe(50);
    for (let i = 0; i < 40; i++) w.step({ ...NO_INPUT, aimX: p.x + 100, aimY: p.y }, DT);
    expect(p.health).toBeGreaterThan(50);
    expect(p.potions).toBe(0);
  });

  it('knocks hazard victims radially from the blast centre', () => {
    const w = freshWorld();
    const p = w.player;
    const e = w.spawnEnemy('scavenger', p.x - 30, p.y, -1);
    e.state = 'chase';
    e.health = 9999;
    e.maxHealth = 9999;
    e.cooldown = 999;
    w.spawnBomb(e.x - 60, e.y, 0, 0, 'player', 62, 0.01);
    for (let i = 0; i < 12; i++) w.step(NO_INPUT, DT);
    expect(e.knockX).toBeGreaterThan(0);
  });

  it('pins the central berserker knockback scale to contact sources only', () => {
    const kb = (rage: string, source: 'melee' | 'hazard'): number => {
      const w = freshWorld();
      const p = w.player;
      p.rage = rage as never;
      const e = w.spawnEnemy('scavenger', p.x + 60, p.y, -1);
      e.state = 'chase';
      e.health = 99999;
      e.maxHealth = 99999;
      w.damageEnemy(e, 10, source, false, 100);
      return e.knockX;
    };
    expect(kb('berserker', 'melee') / kb('none', 'melee')).toBeCloseTo(1.5, 5);
    expect(kb('berserker', 'hazard') / kb('none', 'hazard')).toBeCloseTo(1, 5);
  });

  it('keeps a bolt tap through its cooldown instead of dropping it', () => {
    const w = freshWorld();
    const p = w.player;
    let bolts = 0;
    const count = (evs: Array<{ type: string }>): void => {
      bolts += evs.filter((e) => e.type === 'bolt').length;
    };
    count(w.step({ ...NO_INPUT, bolt: true, aimX: p.x + 100, aimY: p.y }, DT));
    expect(bolts).toBe(1);
    count(w.step({ ...NO_INPUT, bolt: true, aimX: p.x + 100, aimY: p.y }, DT));
    for (let i = 0; i < 30; i++) count(w.step({ ...NO_INPUT, aimX: p.x + 100, aimY: p.y }, DT));
    expect(bolts).toBe(2);
  });

  it('runs a chained dash before a queued art fires', () => {
    const w = freshWorld();
    const p = w.player;
    p.weapon = 'spear';
    w.step({ ...NO_INPUT, dash: true, moveX: 1, aimX: p.x + 100, aimY: p.y }, DT);
    w.step({ ...NO_INPUT, art: true, dash: true, aimX: p.x + 100, aimY: p.y }, DT);
    // The queued art must not fire on the chained-dash step or during it.
    for (let i = 0; i < 12; i++) w.step({ ...NO_INPUT, aimX: p.x + 100, aimY: p.y }, DT);
    expect(p.artCooldown).toBe(0);
    for (let i = 0; i < 40 && p.artCooldown <= 0; i++) {
      w.step({ ...NO_INPUT, aimX: p.x + 100, aimY: p.y }, DT);
      if (p.dashTime > 0) expect(p.artCooldown).toBe(0);
    }
    expect(p.artCooldown).toBeGreaterThan(0);
  });

  it('starts the opener at step zero after a dash from idle', () => {
    const w = freshWorld();
    const p = w.player;
    p.weapon = 'spear';
    w.step({ ...NO_INPUT, dash: true, moveX: 1, aimX: p.x + 100, aimY: p.y, attack: true }, DT);
    for (let i = 0; i < 40 && p.swingTime <= 0; i++)
      w.step({ ...NO_INPUT, aimX: p.x + 100, aimY: p.y }, DT);
    expect(p.swingTime).toBeGreaterThan(0);
    expect(p.combo).toBe(0);
    const w2 = freshWorld();
    const p2 = w2.player;
    p2.weapon = 'sword';
    w2.step({ ...NO_INPUT, attack: true, aimX: p2.x + 100, aimY: p2.y }, DT);
    w2.step({ ...NO_INPUT, dash: true, moveX: 1, aimX: p2.x + 100, aimY: p2.y, attack: true }, DT);
    for (let i = 0; i < 40 && p2.swingTime <= 0; i++)
      w2.step({ ...NO_INPUT, aimX: p2.x + 100, aimY: p2.y }, DT);
    expect(p2.swingTime).toBeGreaterThan(0);
    expect(p2.combo).toBe(1);
  });

  it('writes player-facing strings that match the code', () => {
    expect(aspectDef('stone').description).toContain('dash recharge');
    expect(weaponDef('greatsword').blurb).not.toContain('always');
    const shock = UPGRADES.find((u) => u.id === 'shockwave')!;
    expect(shock.description.toLowerCase()).toContain('landed');
  });
});

describe('wave43 enemies and bosses', () => {
  it('gives elites a speed and cooldown profile', () => {
    const w = freshWorld(4);
    const normal = w.spawnEnemy('scavenger', w.player.x + 100, w.player.y, -1, false, 1, false);
    const elite = w.spawnEnemy('scavenger', w.player.x + 140, w.player.y, -1, false, 1, true);
    expect(elite.def.speed).toBe(Math.round(normal.def.speed * 1.1));
    expect(elite.def.attackCooldown).toBeCloseTo(normal.def.attackCooldown * 0.9, 5);
    expect(elite.elite).toBe(true);
  });

  it('sends the stalker through the elite pathway', () => {
    const w = freshWorld(1);
    (w as unknown as { stalkerArmed: boolean }).stalkerArmed = true;
    (w as unknown as { spawnStalker: (r: unknown) => void }).spawnStalker(
      w.floor.rooms.find((r) => r.kind === 'combat')
    );
    expect((w as unknown as { stalkerArmed: boolean }).stalkerArmed).toBe(false);
    const stalker = w.enemies.find((e) => e.elite);
    expect(stalker).toBeDefined();
    expect(stalker!.def.speed).toBe(Math.round(enemyDef(stalker!.def.id).speed * 1.1));
  });

  it('keeps an armed stalker armed on empty-roster trial floors', () => {
    const trial = FLOOR_PLANS.find((p) => p.boss === 'hollow_behemoth')!;
    expect(trial.roster).toEqual([]);
    const run = createRun(7, []);
    run.depth = trial.depth;
    const w = new World(run);
    (w as unknown as { stalkerArmed: boolean }).stalkerArmed = true;
    (w as unknown as { spawnStalker: (r: unknown) => boolean }).spawnStalker(w.floor.rooms[0]);
    expect((w as unknown as { stalkerArmed: boolean }).stalkerArmed).toBe(true);
  });

  it('has no cyclic pattern adjacencies of the same family', () => {
    const radial = new Set(['ring', 'spiral']);
    const zone = new Set(['mortar', 'mines', 'quake', 'pillars']);
    for (const [id, pattern] of Object.entries(BOSS_PATTERNS)) {
      for (let i = 0; i < pattern.length; i++) {
        const a = pattern[i];
        const b = pattern[(i + 1) % pattern.length];
        expect(a === b, id).toBe(false);
        expect(radial.has(a) && radial.has(b), id + ' radial ' + a + '>' + b).toBe(false);
        expect(zone.has(a) && zone.has(b), id + ' zone ' + a + '>' + b).toBe(false);
        expect(
          (a === 'summon' && b === 'swarm') || (a === 'swarm' && b === 'summon'),
          id + ' summon/swarm'
        ).toBe(false);
      }
    }
    expect(phaseAbilities(enemyDef('hollow_behemoth'), 2)).toEqual(['beam', 'ring']);
  });

  it('authors phase grants for the five longest unauthored fights', () => {
    const expected: Record<string, string[]> = {
      storm_sovereign: ['volley', 'mines'],
      chitin_sovereign: ['charge', 'volley'],
      salt_orchard_hydra: ['beam', 'mortar'],
      reliquary_warden: ['sweep', 'summon'],
      ruin_warlord: ['ring', 'mortar'],
    };
    for (const [id, kinds] of Object.entries(expected)) {
      const def = enemyDef(id);
      expect(def.phases?.length, id).toBe(2);
      expect(phaseAbilities(def, 2), id).toEqual(kinds);
      for (const kind of kinds) expect(BOSS_PATTERNS[id], id).not.toContain(kind);
    }
  });

  it('bounds within-roster effective HP spread to four times', () => {
    for (const plan of FLOOR_PLANS) {
      if (plan.roster.length === 0) continue;
      const effs = plan.roster.map((id) => enemyDef(id).maxHealth * (1 + 0.22 * plan.depth));
      const ratio = Math.max(...effs) / Math.min(...effs);
      expect(ratio, 'depth ' + plan.depth).toBeLessThanOrEqual(4.0);
    }
    const d18 = FLOOR_PLANS[18];
    expect(d18.roster).toContain('void_walker');
    expect(d18.roster).not.toContain('scavenger');
  });

  it('never rolls elites for boss summons', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const run = createRun(seed * 13, []);
      run.depth = 15;
      const w = new World(run);
      w.enemies.length = 0;
      const boss = w.spawnEnemy('hive_queen', w.player.x + 80, w.player.y, -1, true);
      boss.attack = 'summon';
      boss.state = 'windup';
      boss.stateTime = 0.01;
      const before = w.enemies.length;
      for (let i = 0; i < 30; i++) w.step(NO_INPUT, DT);
      const adds = w.enemies.slice(before);
      expect(adds.length).toBeGreaterThan(0);
      for (const add of adds) expect(add.elite).toBe(false);
    }
  });
});

describe('wave43 dungeon', () => {
  it('orients fixed layouts per seed instead of repeating one skeleton', () => {
    for (const [depth, minStarts, minSets] of [
      [7, 3, 3],
      [9, 3, 3],
      [14, 2, 2],
    ] as const) {
      const plan = floorPlan(depth);
      const starts = new Set<string>();
      const sets = new Set<string>();
      for (let seed = 1; seed <= 40; seed++) {
        const floor = generateFloor(seed * 41 + depth, depth, {
          roomCount: plan.roomCount,
          layout: plan.layout,
          bossOnly: plan.bossOnly,
          finale: plan.finale,
        });
        const start = floor.rooms[floor.startRoom];
        starts.add(start.cellX + ',' + start.cellY);
        sets.add(floor.rooms.map((r) => r.cellX + ',' + r.cellY).sort().join(';'));
      }
      expect(starts.size, 'depth ' + depth + ' starts').toBeGreaterThanOrEqual(minStarts);
      expect(sets.size, 'depth ' + depth + ' sets').toBeGreaterThanOrEqual(minSets);
    }
  });

  it('caps the unexpanded colosseum near the expanded total', () => {
    expect(enemyWaveCap(216, true)).toBe(19);
    expect(enemyWaveCap(1260, true)).toBe(22);
    expect(enemyWaveCap(216, false)).toBe(15);
  });

  it('places the arena on a detour where dead ends survive', () => {
    let totalArenas = 0;
    let totalThrough = 0;
    for (const depth of [4, 6]) {
      const plan = floorPlan(depth);
      let arenas = 0;
      let through = 0;
      let treasureFloors = 0;
      let combatFloors = 0;
      for (let seed = 1; seed <= 200; seed++) {
        const floor = generateFloor(seed * 53 + depth, depth, {
          roomCount: plan.roomCount,
          layout: depth === 4 ? 'branch' : plan.layout,
          bossOnly: plan.bossOnly,
          finale: plan.finale,
        });
        if (floor.rooms.some((r) => r.kind === 'treasure')) treasureFloors++;
        if (floor.rooms.some((r) => r.kind === 'combat')) combatFloors++;
        for (const room of floor.rooms) {
          if (room.kind !== 'arena') continue;
          arenas++;
          if (room.doors.length >= 2) through++;
        }
      }
      expect(arenas, 'depth ' + depth).toBeGreaterThan(40);
      expect(treasureFloors).toBe(200);
      expect(combatFloors).toBe(200);
      totalArenas += arenas;
      totalThrough += through;
    }
    expect(totalThrough / totalArenas).toBeLessThan(0.5);
  });
});

describe('wave43 progression economy', () => {
  it('settles echoes by sections advanced and difficulty', () => {
    const run = runWith(
      { floorsRestored: 2, grazes: 0, bestResonance: 10, kills: 10 },
      26
    );
    run.startDepth = 0;
    const won = echoBreakdown(run, true);
    expect(won.parts.find((p) => p.label === 'Depth')?.value).toBe(52);
    expect(won.parts.find((p) => p.label === 'Floors')?.value).toBe(20);
    expect(won.parts.find((p) => p.label === 'Flow peak')?.value).toBe(20);
    expect(won.parts.find((p) => p.label === 'Victory')?.value).toBe(100);
    const startHere = runWith({ floorsRestored: 2 }, 26);
    expect(echoBreakdown(startHere, true).parts.some((p) => p.label === 'Depth')).toBe(false);
    for (const diff of ['story', 'nightmare'] as const) {
      const r = runWith({ floorsRestored: 3, bestResonance: 5, grazes: 4 }, 5, diff);
      r.startDepth = 0;
      r.player.shards = 37;
      const bd = echoBreakdown(r, false);
      expect(bd.parts.reduce((s, p) => s + p.value, 0)).toBe(bd.total);
    }
    const story = runWith({ floorsRestored: 2 }, 3, 'story');
    story.startDepth = 3;
    const night = runWith({ floorsRestored: 2 }, 3, 'nightmare');
    night.startDepth = 3;
    expect(echoBreakdown(night, false).total).toBeGreaterThan(echoBreakdown(story, false).total);
  });

  it('prices restorations cheap first, escalating second', () => {
    const base = progress();
    expect(nextRestorationCost(base, 'hearth')).toBe(100);
    expect(
      nextRestorationCost(progress({ restorations: { hearth: 1 } }), 'hearth')
    ).toBe(200);
    expect(
      nextRestorationCost(progress({ restorations: { hearth: 2 } }), 'hearth')
    ).toBeUndefined();
    expect(nextRestorationCost(progress({ restorations: { bulwark: 1 } }), 'bulwark')).toBe(350);
    let total = 0;
    for (const def of RESTORATIONS)
      for (let level = 0; level < def.maxLevel; level++) total += def.cost * (level + 1);
    expect(total).toBe(2075);
  });

  it('guarantees an epic by the twelfth straight draft', () => {
    const rarityOf = (id: string): string => UPGRADES.find((u) => u.id === id)?.rarity ?? '';
    for (let seed = 1; seed <= 200; seed++) {
      const picks = rollChoices(new Rng(seed), {}, 3, 'normal', 'sword', true);
      expect(rarityOf(picks[0]), 'seed ' + seed).toBe('epic');
      const gs = rollChoices(new Rng(seed), {}, 3, 'normal', 'greatsword', true);
      expect(rarityOf(gs[0]), 'gs seed ' + seed).toBe('epic');
    }
    const w = freshWorld();
    const run = w.run;
    run.stats.draftsSinceEpic = 11;
    run.pendingChoices = [{ source: 'level', options: ['edge', 'vitality', 'flow'], rerolls: 0 }];
    w.player.shards = 9999;
    expect(w.rerollChoices()).toBe(true);
    // reroll at the threshold inherits pity and resets the counter
    expect(run.stats.draftsSinceEpic).toBe(0);
  });

  it('scores elite kills', () => {
    const run = runWith({ kills: 200, eliteKills: 40, bossKills: 0, floorsRestored: 0, colosseumsWon: 0, clutchKills: 0, grazes: 0, surges: 0 }, 10);
    const scored = scoreRun(run, false);
    expect(scored.parts.find((p) => p.label === 'Elites')?.value).toBe(1000);
    const nightmare = runWith({ kills: 50, eliteKills: 4 }, 10, 'nightmare');
    nightmare.startDepth = 10;
    const night = scoreRun(nightmare, false);
    expect(night.parts.reduce((s, p) => s + p.value, 0)).toBe(night.total);
  });

  it('doubles the reroll price on each reroll of the same choice', () => {
    const w = freshWorld();
    w.run.pendingChoices = [{ source: 'level', options: ['edge', 'vitality', 'flow'], rerolls: 0 }];
    w.player.shards = 99999;
    const base = w.rerollCost();
    expect(w.rerollChoices()).toBe(true);
    expect(w.rerollCost()).toBe(base * 2);
    expect(w.rerollChoices()).toBe(true);
    expect(w.rerollCost()).toBe(base * 4);
  });
});

describe('wave43 sanctuary: commissions, masterwork, board', () => {
  it('refunds the full reforge spend on relic delivery and opens second commissions', () => {
    expect(
      reforgeRefundEchoes(progress({ relicRanks: { ember_core: 2 } }), 'ember_core')
    ).toBe(60);
    expect(
      reforgeRefundEchoes(progress({ relicRanks: { mire_talisman: 3 } }), 'mire_talisman')
    ).toBe(77);
    const meta = {
      echoes: 0,
      vault: ['ember_core'],
      trust: { smith: 2 } as Record<string, number>,
      trustGifted: [] as string[],
      quests: { claimed: [] },
      relicRequests: ['smith'],
      relicRanks: { ember_core: 2 } as Record<string, number>,
      attunedRelic: null as string | null,
    };
    expect(currentRelicRequest(meta, 'smith')?.defId).toBe('ember_core');
    const settled = applyRelicRequest(meta, 'smith')!;
    expect(settled.echoes).toBe(470);
    expect(settled.relicRequests2).toEqual(['smith']);
    expect(settled.relicRanks?.ember_core).toBeUndefined();
    expect(applyRelicRequest({ ...settled, vault: ['ember_core'] }, 'smith')).toBeUndefined();
  });

  it('sells masterwork stacks that land post-cap', () => {
    expect(masterworkCost(progress({ restorations: { hearth: 1 } }), 'hearth')).toBeUndefined();
    const maxed = progress({
      restorations: Object.fromEntries(RESTORATIONS.map((d) => [d.id, d.maxLevel])),
    });
    expect(masterworkCost(maxed, 'hearth')).toBe(500);
    const bought = purchaseMasterwork({ ...maxed, echoes: 9999 }, 'hearth')!;
    expect(bought.echoes).toBe(9499);
    expect(masterworkCost(bought, 'hearth')).toBeUndefined();
    const completionist = (mw: Record<string, number>): SanctuaryProgress =>
      progress({
        restorations: Object.fromEntries(RESTORATIONS.map((d) => [d.id, d.maxLevel])),
        quests: { claimed: QUESTS.map((q) => q.id) },
        trust: Object.fromEntries(Object.keys(defaultMeta().trust ?? {}).length ? [] : ['archivist', 'smith', 'gardener', 'warden', 'lamplighter', 'hearthkeeper'].map((n) => [n, 3])),
        masterwork: mw,
        vault: [],
      });
    const withMw = createExpedition(7, [], 0, completionist({ hearth: 1 }));
    const without = createExpedition(7, [], 0, completionist({}));
    expect((withMw.player.upgrades.vitality ?? 0)).toBe((without.player.upgrades.vitality ?? 0) + 1);
    expect(restoredLevels(completionist({ hearth: 1 }))).toBe(restoredLevels(completionist({})));
    expect(defaultMeta().masterwork).toEqual({});
  });

  it('floats ready board entries first, tracked winning ties', () => {
    const meta = {
      quests: { accepted: ['edges'], claimed: [] as string[] },
      trackedQuest: 'stones' as string | null,
    };
    const entries = questBoardEntries(meta, qsnapshot({ kills: 999, restored: 8 }));
    // smith edges quest needs kills; gardener stones needs restored — both ready only if accepted
    const readyFirst = questBoardEntries(
      { quests: { accepted: ['edges', 'stones'], claimed: [] }, trackedQuest: null },
      qsnapshot({ kills: 999, restored: 0 })
    );
    expect(readyFirst[0].npcId).toBe('smith');
    const tied = questBoardEntries(meta, qsnapshot({ kills: 0, restored: 0 }));
    expect(tied[0].npcId).toBe('gardener');
    void entries;
  });

  it('speaks in resident states through the balloon ambient', () => {
    expect(stateAmbientLine('smith', { restored: 0, favourForNpc: false, relicReady: false })).toBeUndefined();
    expect(
      stateAmbientLine('smith', { restored: 12, favourForNpc: false, relicReady: false })
    ).toBeDefined();
    expect(
      stateAmbientLine('smith', { restored: 12, favourForNpc: true, relicReady: false })
    ).not.toBe(stateAmbientLine('smith', { restored: 12, favourForNpc: false, relicReady: false }));
    const ready = stateAmbientLine('smith', { restored: 12, favourForNpc: true, relicReady: true });
    expect(ready).toBeDefined();
    expect(ready).not.toBe(stateAmbientLine('smith', { restored: 12, favourForNpc: true, relicReady: false }));
  });

  it('stops promising a once-only trust gift in dialogue copy', () => {
    expect(screens).toContain('trustGiftedForThisNpc');
  });
});

describe('wave43 relics: merchant pool, count stages, set gate', () => {
  function shareOf(pred: (id: string) => boolean, rolls: number, ctx: RollContext = {}, depth = 10): number {
    const rng = new Rng(1234);
    let hits = 0;
    for (let i = 0; i < rolls; i++) if (pred(rollEquipment(rng, depth, ctx).id)) hits++;
    return hits / rolls;
  }

  it('never sells a relic the walker already owns or banks', () => {
    const commons = EQUIPMENT.filter((e) => e.rarity === 'common').map((e) => e.id);
    for (let seed = 1; seed <= 60; seed++) {
      const run = createRun(seed * 7, []);
      const w = new World(run, { vaultRelics: commons });
      w.enemies.length = 0;
      const merchant = w.interactables.find((i) => i.kind === 'merchant');
      expect(merchant, 'seed ' + seed).toBeDefined();
      const p = w.player;
      for (const slot of ['weapon', 'armor', 'head', 'cape', 'trinket'] as const) {
        const def = EQUIPMENT.find((e) => e.slot === slot && e.rarity === 'common');
        if (def) p.equipment[slot] = { uid: 5000 + seed, defId: def.id };
      }
      p.shards = 99999;
      p.inventory = [];
      expect(w.buyFromShop(merchant!.id, 'relic'), 'seed ' + seed).toBe(true);
      const dropped = w.pickups.find((i) => i.kind === 'equipment');
      expect(dropped?.equipment?.defId).toBeDefined();
      expect(commons).not.toContain(dropped!.equipment!.defId);
    }
    const fullRun = createRun(5, []);
    const full = new World(fullRun, { vaultRelics: EQUIPMENT.map((e) => e.id) });
    const fm = full.interactables.find((i) => i.kind === 'merchant')!;
    full.player.shards = 99999;
    const rngBefore = (full as unknown as { rng: Rng }).rng.getState();
    expect(full.buyFromShop(fm.id, 'relic')).toBe(false);
    expect(full.player.shards).toBe(99999);
    expect((full as unknown as { rng: Rng }).rng.getState()).toBe(rngBefore);
  });

  it('stages count-like reforge payoff at rank two', () => {
    expect(scaledModValue('boltCount', 1, 1.25)).toBe(1);
    expect(scaledModValue('boltCount', 1, 1.5)).toBe(2);
    expect(scaledModValue('boltCount', 1, 1.75)).toBe(2);
    expect(scaledModValue('maxPotions', 1, 1.25)).toBe(1);
    expect(screens).not.toContain('gain +1 per rank');
  });

  it('does not boost set completion for a piece already bagged', () => {
    const worn = new Set(['tide_lens', 'tidecloak']);
    const boosted = shareOf((id) => id === 'crystal_mail', 6000, {
      weapon: 'sword',
      worn,
    });
    const bagged = shareOf((id) => id === 'crystal_mail', 6000, {
      weapon: 'sword',
      worn,
      carried: new Set(['crystal_mail']),
    });
    expect(bagged).toBeLessThan(boosted);
    expect(bagged).toBeLessThan(boosted * 0.7);
  });
});
