import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NO_INPUT } from '../src/sim/entities';
import { createRun } from '../src/sim/run';
import { World } from '../src/sim/world';
import { Rng, floorSeed } from '../src/sim/rng';
import { generateFloor } from '../src/sim/dungeon';
import { bestiaryDetail, enemyDef, floorPlan, FLOOR_PLANS } from '../src/sim/content';
import { BOSS_PATTERNS, chargeRange, phaseAbilities } from '../src/sim/enemies';
import { Tile } from '../src/sim/tiles';
import {
  attuneBreaksSet,
  createExpedition,
  echoBreakdown,
  reforgeRefundEchoes,
  type SanctuaryProgress,
} from '../src/sim/hub';
import {
  applyRelicRequest,
  bountyForDay,
  chooseDailyBountyChoice,
  chooseWeeklyBountyChoice,
  claimDailyBounty,
  completedRelicRequest,
  hasClaimedChapterForNpc,
  npcStories,
} from '../src/sim/quests';
import { permanentBonusStacks } from '../src/sim/bonuses';
import { refreshStats } from '../src/sim/player';
import { defaultMeta, recordRun } from '../src/save/SaveStore';
import { EQUIPMENT, isJunkCommon } from '../src/sim/equipment';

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

describe('wave45 combat feel', () => {
  it('seals the soul-anchor window for its full two seconds', () => {
    const w = freshWorld();
    const p = w.player;
    p.equipment.trinket = { uid: 1, defId: 'soul_anchor' };
    p.invulnerable = 0;
    p.health = 5;
    w.damagePlayer(999, p.x + 10, p.y, 0);
    expect(p.health).toBeGreaterThan(0);
    for (let i = 0; i < 80; i++) w.step(NO_INPUT, DT);
    const hp = p.health;
    w.damagePlayer(10, p.x + 20, p.y, 110, true, true);
    expect(p.health).toBe(hp);
  });

  it('buffers weapon/bomb/trap/rage taps during stagger until recovery', () => {
    const w = freshWorld();
    const p = w.player;
    p.stagger = 0.45;
    p.bombs = 2;
    p.traps = 1;
    p.rage = 'none' as never;
    w.step({ ...NO_INPUT, weapon: 1, bomb: true, trap: true, rage: true, aimX: p.x + 100, aimY: p.y }, DT);
    expect(p.weapon).toBe('sword');
    for (let i = 0; i < 60; i++) w.step({ ...NO_INPUT, aimX: p.x + 100, aimY: p.y }, DT);
    expect(p.weapon).toBe('spear');
    expect(p.bombs).toBe(1);
    expect(p.traps).toBe(0);
    expect(p.rage).toBe('frenzy');
  });

  it('heals at the chain frame beside a buffered attack', () => {
    const w = freshWorld();
    const p = w.player;
    p.health = 50;
    p.potions = 1;
    const e = w.spawnEnemy('scavenger', p.x + 40, p.y, -1);
    e.state = 'chase';
    e.cooldown = 999;
    e.health = 9999;
    e.maxHealth = 9999;
    w.step({ ...NO_INPUT, attack: true, aimX: p.x + 100, aimY: p.y }, DT);
    w.step({ ...NO_INPUT, potion: true, attack: true, aimX: p.x + 100, aimY: p.y }, DT);
    let chain: { health: number; potions: number } | null = null;
    for (let i = 0; i < 40 && !chain; i++) {
      w.step({ ...NO_INPUT, aimX: p.x + 100, aimY: p.y }, DT);
      if (p.combo === 1 && p.swingTime >= 0) chain = { health: p.health, potions: p.potions };
    }
    expect(chain).toEqual({ health: 95, potions: 0 });
  });

  it('keeps a queued attack alive through art and switch execution', () => {
    const w = freshWorld();
    const p = w.player;
    w.step({ ...NO_INPUT, attack: true, aimX: p.x + 100, aimY: p.y }, DT);
    w.step({ ...NO_INPUT, attack: true, aimX: p.x + 100, aimY: p.y }, DT);
    expect(p.attackBuffer).toBeGreaterThan(0);
    w.step({ ...NO_INPUT, art: true, aimX: p.x + 100, aimY: p.y }, DT);
    expect(p.artCooldown).toBeGreaterThan(0);
    expect(p.swingTime).toBeGreaterThanOrEqual(0);
  });

  it('charges the spear art along the tip ramp', () => {
    const dropAt = (dist: number): number => {
      const w = freshWorld();
      const p = w.player;
      p.weapon = 'spear';
      p.stats.critChance = 0;
      const e = w.spawnEnemy('scavenger', p.x + dist, p.y, -1);
      e.state = 'chase';
      e.cooldown = 999;
      e.health = 99999;
      e.maxHealth = 99999;
      w.hazards.length = 0;
      const before = e.health;
      w.step({ ...NO_INPUT, art: true, aimX: p.x + 200, aimY: p.y }, DT);
      return before - e.health;
    };
    expect(dropAt(140)).toBeGreaterThan(dropAt(10) + 4);
    const cd = (weapon: string): number => {
      const w = freshWorld();
      const p = w.player;
      p.weapon = weapon as never;
      w.step({ ...NO_INPUT, art: true, aimX: p.x + 100, aimY: p.y }, DT);
      return Math.round(p.artCooldown);
    };
    expect(cd('sword')).toBe(5);
    expect(cd('greatsword')).toBe(9);
  });
});

describe('wave45 enemies and bosses', () => {
  it('quotes trial boss HP the way they spawn', () => {
    for (const plan of FLOOR_PLANS) {
      const detail = bestiaryDetail(plan.boss, true);
      const spawned = Math.round(enemyDef(plan.boss, true).maxHealth * (1 + 0.22 * plan.depth));
      expect(detail?.stats?.health, plan.boss).toBe(spawned);
    }
  });

  it('authors tiered phase grants tranche 4', () => {
    const twoBeat: Record<string, string[]> = {
      storm_warlord: ['dashStrike', 'ring'],
      bone_tyrant: ['pillars', 'slam'],
      drowned_blademaster: ['sweep', 'slam'],
      mire_sovereign: ['quake', 'volley'],
      thorn_matriarch: ['spiral', 'beam'],
    };
    for (const [id, kinds] of Object.entries(twoBeat)) {
      const def = enemyDef(id);
      expect(def.phases?.length, id).toBe(2);
      expect(phaseAbilities(def, 2), id).toEqual(kinds);
      for (const k of kinds) expect(BOSS_PATTERNS[id], id).not.toContain(k);
    }
    const oneBeat: Record<string, string> = {
      clockwork_regent: 'mines',
      cinder_warden: 'ring',
      crystal_guardian: 'slam',
    };
    for (const [id, kind] of Object.entries(oneBeat)) {
      const def = enemyDef(id);
      expect(def.phases?.length, id).toBe(1);
      expect(phaseAbilities(def, 1), id).toEqual([kind]);
    }
    expect(enemyDef('spirit').phases).toBeUndefined();
    expect(enemyDef('storm_warlord').speed).toBe(127);
  });

  it('telegraphs the full charge reach', () => {
    const def = enemyDef('storm_warlord', true);
    expect(chargeRange(def)).toBeGreaterThanOrEqual(520 * 0.6 + def.radius + 15);
    expect(chargeRange(def)).toBeGreaterThan(330);
  });

  it('holds distinct caster distances by species', () => {
    const holdDist = (defId: string, spawnDist = 200): number => {
      const w = freshWorld(12);
      const p = w.player;
      p.invulnerable = 9999;
      p.health = 99999;
      p.stats.maxHealth = 99999;
      const e = w.spawnEnemy(defId, p.x + spawnDist, p.y, -1);
      e.state = 'chase';
      for (let i = 0; i < 180; i++) w.step(NO_INPUT, DT);
      return Math.hypot(e.x - p.x, e.y - p.y);
    };
    expect(holdDist('ossuary_chanter', 200)).toBeGreaterThanOrEqual(230);
    expect(holdDist('bombardier', 150)).toBeLessThanOrEqual(185);
    const dflt = holdDist('prism_entity', 170);
    expect(dflt).toBeGreaterThan(165);
    expect(dflt).toBeLessThan(215);
  });

  it('smooths boss health within a quarter step', () => {
    const expected: Record<string, number> = {
      crystal_golem: 190,
      crystal_guardian: 210,
      drowned_blademaster: 280,
      forgotten: 440,
      mire_sovereign: 410,
      thorn_matriarch: 330,
      storm_warlord: 324,
      hive_queen: 350,
      dread_champion: 327,
      ruin_warlord: 374,
      reliquary_warden: 442,
    };
    for (const rel of ['src/data/enemies.json', 'assets/data/enemies.json']) {
      const data = JSON.parse(readFileSync(join(__dirname, '..', rel), 'utf8')) as {
        enemies: Array<{ id: string; stats: { health: number } }>;
      };
      for (const [id, hp] of Object.entries(expected)) {
        expect(data.enemies.find((e) => e.id === id)?.stats.health, rel + ' ' + id).toBe(hp);
      }
      expect(Object.keys(data), rel).toEqual(['enemies']);
    }
  });

  it('kills smoke bosses inside the smoothed band', () => {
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
      const boss = w.spawnEnemy(bossId, p.x + 120, p.y, -1, true);
      boss.state = 'chase';
      for (let frame = 0; frame < 180 * 60; frame++) {
        if (w.run.pendingChoices.length > 0) w.run.pendingChoices = [];
        const dx = boss.x - p.x;
        const dy = boss.y - p.y;
        const dist = Math.hypot(dx, dy);
        const chase = w.chaseDirection(p.x, p.y);
        const back = chase ? { x: -chase.x, y: -chase.y } : { x: dx / (dist || 1), y: dy / (dist || 1) };
        const move = dist > 55 ? back : { x: 0, y: 0 };
        w.step(
          {
            ...NO_INPUT,
            moveX: move.x,
            moveY: move.y,
            aimX: boss.x,
            aimY: boss.y,
            attack: dist < 130,
          },
          DT
        );
        if (boss.health <= 0 || (boss.state as string) === 'dying') return frame * DT;
      }
      return -1;
    };
    const t3 = ttk(3, 'crystal_guardian');
    const t2 = ttk(2, 'crystal_golem');
    const t15 = ttk(15, 'hive_queen');
    const t14 = ttk(14, 'storm_warlord');
    expect(t3).toBeGreaterThan(0);
    expect(t15).toBeGreaterThan(0);
    expect(t15).toBeGreaterThanOrEqual(0.7 * t14);
    expect(t3).toBeGreaterThanOrEqual(0.8 * t2);
  }, 300000);
});

describe('wave45 dungeon', () => {
  it('never strands a room off the tile grid', () => {
    for (const [seed, depth] of [
      [121, 2],
      [7, 4],
      [126, 12],
      [9, 25],
    ] as const) {
      const plan = floorPlan(depth);
      const floor = generateFloor(floorSeed(seed * 104729, depth), depth, {
        roomCount: plan.roomCount,
        layout: plan.layout,
        bossOnly: plan.bossOnly,
        finale: plan.finale,
      });
      const start = floor.rooms[floor.startRoom];
      const seen = new Set<string>();
      const queue: Array<[number, number]> = [[start.x + 1, start.y + 1]];
      seen.add(start.x + 1 + ',' + (start.y + 1));
      while (queue.length > 0) {
        const [x, y] = queue.pop()!;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nx = x + dx;
          const ny = y + dy;
          const key = nx + ',' + ny;
          if (seen.has(key) || floor.grid.isSolid(nx, ny)) continue;
          seen.add(key);
          queue.push([nx, ny]);
        }
      }
      for (const room of floor.rooms) {
        let reached = false;
        for (let ty = room.y; ty < room.y + room.h && !reached; ty++)
          for (let tx = room.x; tx < room.x + room.w && !reached; tx++)
            if (seen.has(tx + ',' + ty) && !floor.grid.isSolid(tx, ty)) reached = true;
        if (!reached && room.kind === 'vault') {
          // Sealed vaults are solid until opened; their door must still touch open floor.
          for (const door of room.doors) {
            for (const t of door.tiles) {
              for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
                if (seen.has(t.x + dx + ',' + (t.y + dy))) reached = true;
              }
            }
          }
        }
        expect(reached, 'depth ' + depth + ' seed ' + seed + ' room ' + room.id + ' ' + room.kind).toBe(true);
      }
    }
  });

  it('expands most atoll colosseums via eligible dead ends', () => {
    const plan = floorPlan(7);
    let colosseums = 0;
    let expanded = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const floor = generateFloor(seed * 104729 + 7, 7, {
        roomCount: plan.roomCount,
        layout: plan.layout,
        bossOnly: plan.bossOnly,
        finale: plan.finale,
      });
      for (const room of floor.rooms) {
        if (room.kind !== 'colosseum') continue;
        colosseums++;
        if (room.w >= 30) expanded++;
      }
    }
    expect(colosseums).toBeGreaterThan(80);
    expect(expanded / colosseums).toBeGreaterThan(0.8);
  });
});

describe('wave45 progression economy', () => {
  it('lands paid restoration stacks after the permanent clip', () => {
    const allMax = Object.fromEntries(
      (['hearth', 'armory', 'infirmary', 'wellspring', 'watchtower', 'bulwark', 'vault'] as const).map(
        (id) => [id, id === 'watchtower' || id === 'vault' ? 1 : 2]
      )
    );
    const run = createExpedition(
      7,
      [],
      0,
      progress({
        restorations: allMax,
        quests: { claimed: ['stones', 'roots_deep', 'the_last_tale'] },
        trust: { gardener: 3 },
        vault: [],
      })
    );
    expect(run.player.upgrades.vitality).toBe(6);
  });

  it('scales kill rewards by difficulty', () => {
    const xpFor = (difficulty: 'story' | 'normal' | 'nightmare'): number => {
      const run = createRun(7, [], difficulty);
      const w = new World(run);
      w.enemies.length = 0;
      const e = w.spawnEnemy('memory_echo', w.player.x + 60, w.player.y, -1);
      e.state = 'chase';
      w.damageEnemy(e, 99999, 'melee', false, 0);
      return w.run.player.xp;
    };
    const story = xpFor('story');
    const normal = xpFor('normal');
    const nightmare = xpFor('nightmare');
    expect(nightmare).toBeGreaterThan(normal);
    expect(normal).toBeGreaterThan(story);
    expect(nightmare / story).toBeGreaterThan(1.4);
    expect(nightmare / story).toBeLessThan(1.7);
  });

  it('caps graze echoes at one hundred', () => {
    const run = createRun(7, []);
    run.stats.grazes = 150;
    const bd = echoBreakdown(run, false);
    expect(bd.parts.find((p) => p.label === 'Grazes')?.value).toBe(100);
  });

  it('does not bank a best score for a zero-play abandon', () => {
    const idle = createRun(7, []);
    idle.depth = 26;
    expect(recordRun(defaultMeta(), idle, false).bestScore).toBe(0);
    const played = createRun(7, []);
    played.depth = 3;
    played.stats.kills = 5;
    expect(recordRun(defaultMeta(), played, false).bestScore).toBeGreaterThan(0);
  });

  it('refunds the full reforge spend on commission delivery', () => {
    const settled = applyRelicRequest(
      {
        echoes: 0,
        vault: ['ember_core'],
        trust: { smith: 2 },
        trustGifted: [],
        relicRequests: ['smith'],
        relicRanks: { ember_core: 5 },
        attunedRelic: null,
      } as never,
      'smith'
    )!;
    // stage-2 echoes 350 + full spend 40+80+120+175+255 = 670
    expect(settled.echoes).toBe(1020);
  });
});

describe('wave45 sanctuary loop', () => {
  it('suppresses the favour resident permanent stack', () => {
    expect(permanentBonusStacks([], { smith: 3 }, [], 'smith').edge).toBeUndefined();
    expect(permanentBonusStacks([], { smith: 3 }, [], null).edge).toBe(1);
    expect(permanentBonusStacks([], { smith: 3 }, [], 'warden').edge).toBe(1);
    const withFavour = createExpedition(
      1,
      [],
      0,
      progress({ trust: { smith: 3 }, favour: 'smith', vault: [] })
    );
    const earnedBack = createExpedition(
      1,
      [],
      0,
      progress({ trust: { smith: 2 }, favour: 'smith', vault: [] })
    );
    const stacked = createExpedition(
      1,
      [],
      0,
      progress({ trust: { smith: 3 }, favour: null, vault: [] })
    );
    expect(withFavour.player.upgrades.edge).toBe(earnedBack.player.upgrades.edge);
    expect((withFavour.player.upgrades.edge ?? 0) - 1).toBe(stacked.player.upgrades.edge ?? 0);
  });

  it('wires claimed-chapter stories into dialogue data', () => {
    expect(hasClaimedChapterForNpc('smith', ['edges'])).toBe(true);
    expect(hasClaimedChapterForNpc('smith', ['names'])).toBe(false);
    expect(hasClaimedChapterForNpc('nobody', ['edges'])).toBe(false);
  });

  it('hardens bounty claims against degenerate progress', () => {
    const nan = claimDailyBounty(
      { echoes: 0, dailyBounty: { key: '1970-01-01', kills: Number.NaN, claimed: false, choice: 0 } } as never,
      '1970-01-01'
    );
    expect(nan).toBeUndefined();
    expect(
      bountyForDay({ key: '1970-01-01', kills: -5, claimed: false, choice: 0 }, '1970-01-01').kills
    ).toBe(0);
    expect(
      bountyForDay({ key: '1970-01-01', kills: 3.9, claimed: false, choice: 1 }, '1970-01-01').kills
    ).toBe(3);
    const meta0 = {
      echoes: 0,
      dailyBounty: { key: '1970-01-01', kills: 0, claimed: false, choice: 0 },
    };
    expect(chooseDailyBountyChoice(meta0, '1970-01-01', 3)).toBeUndefined();
    expect(chooseDailyBountyChoice(meta0, '1970-01-01', 1.5)).toBeUndefined();
    expect(chooseDailyBountyChoice(meta0, '1970-01-01', 2)?.choice).toBe(2);
    const locked = { ...meta0, dailyBounty: { ...meta0.dailyBounty, kills: 1 } };
    expect(chooseDailyBountyChoice(locked, '1970-01-01', 1)).toBeUndefined();
    expect(
      chooseWeeklyBountyChoice(
        { echoes: 0, weeklyBounty: { key: '1970-W01', kills: 0, claimed: false, choice: 0 } } as never,
        '1970-W01',
        2
      )
    ).toBeUndefined();
  });

  it('surfaces completed commissions and board state words', () => {
    expect(completedRelicRequest({ relicRequests: ['smith'], relicRequests2: ['smith'] }, 'smith')?.defId).toBe('ember_core');
    expect(completedRelicRequest({ relicRequests: ['smith'] }, 'smith')).toBeUndefined();
    expect(completedRelicRequest({}, 'smith')).toBeUndefined();
    const board = screens.slice(screens.indexOf('export function noticeBoardScreen'));
    expect(board).toContain('ready to claim');
    expect(board).toContain('choose a road in the quest log');
    expect(board).toContain('commission');
  });
});

describe('wave45 relics late fixes', () => {
  it('stamps drops with the full reforge rank', () => {
    const run = createRun(7, []);
    const w = new World(run, { relicRanks: { void_mantle: 5 } });
    w.enemies.length = 0;
    const internal = w as unknown as { dropEquipment: (x: number, y: number, s: string) => void };
    let found = false;
    for (let i = 0; i < 3000 && !found; i++) {
      internal.dropEquipment(w.player.x, w.player.y, 'field');
      const pick = [...w.pickups].reverse().find((p) => p.equipment?.defId === 'void_mantle');
      if (pick) {
        expect(pick.equipment?.rank).toBe(5);
        found = true;
      }
      w.pickups.length = 0;
    }
    expect(found).toBe(true);
    expect(isJunkCommon({ uid: 1, defId: 'scavenger_vest' })).toBe(true);
  });

  it('preserves the health fraction across reversible max-stat dances', () => {
    const w = freshWorld();
    const p = w.player;
    p.weapon = 'greatsword';
    p.equipment.armor = { uid: 1, defId: 'colossus_plate' };
    refreshStats(p);
    p.health = p.stats.maxHealth - 30;
    const fraction = p.health / p.stats.maxHealth;
    // Switch away and back: the dance must not raise the health fraction.
    w.step({ ...NO_INPUT, weapon: 0 }, DT);
    w.step({ ...NO_INPUT, weapon: 2 }, DT);
    for (let i = 0; i < 10; i++) w.step(NO_INPUT, DT);
    expect(p.health / p.stats.maxHealth).toBeLessThanOrEqual(fraction + 0.01);
  });

  it('buys the merchant relic when the bag holds junk to swap', () => {
    const w = freshWorld(0, 7);
    const p = w.player;
    const merchant = w.interactables.find((i) => i.kind === 'merchant')!;
    p.equipment.weapon = { uid: 1, defId: 'rusted_edge' };
    p.equipment.armor = { uid: 2, defId: 'colossus_plate' };
    p.equipment.head = { uid: 3, defId: 'iron_helm' };
    p.equipment.cape = { uid: 4, defId: 'tattered_cloak' };
    p.equipment.trinket = { uid: 5, defId: 'tide_lens' };
    p.inventory = Array.from({ length: 20 }, (_, i) => ({
      uid: 100 + i,
      defId: i === 0 ? 'scavenger_vest' : 'ember_charm',
    }));
    p.shards = 9999;
    const before = p.shards;
    expect(w.buyFromShop(merchant.id, 'relic')).toBe(true);
    const dropped = w.pickups.find((i) => i.kind === 'equipment');
    expect(dropped).toBeDefined();
    p.x = dropped!.x;
    p.y = dropped!.y;
    for (let i = 0; i < 40; i++) w.step(NO_INPUT, DT);
    expect(p.inventory.some((i) => i.defId === 'scavenger_vest')).toBe(false);
    expect(p.inventory.some((i) => i.defId === dropped!.equipment!.defId)).toBe(true);
  });

  it('caps soul-anchor spares at one bagged copy', () => {
    const w = freshWorld();
    const p = w.player;
    p.inventory = [{ uid: 50, defId: 'soul_anchor' }];
    const shardsBefore = p.shards;
    w.pickups.push({
      id: 888001,
      kind: 'equipment',
      x: p.x,
      y: p.y,
      amount: 0,
      equipment: { uid: 888002, defId: 'soul_anchor' },
      age: 1,
      vx: 0,
      vy: 0,
    });
    w.step(NO_INPUT, DT);
    expect(p.inventory.filter((i) => i.defId === 'soul_anchor')).toHaveLength(1);
    expect(p.shards).toBeGreaterThan(shardsBefore);
  });
});
