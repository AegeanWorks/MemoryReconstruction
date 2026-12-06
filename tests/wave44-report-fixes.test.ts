import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NO_INPUT } from '../src/sim/entities';
import { createRun } from '../src/sim/run';
import { World, eliteChance } from '../src/sim/world';
import { Rng } from '../src/sim/rng';
import { UPGRADES, rollChoices } from '../src/sim/upgrades';
import { refreshStats } from '../src/sim/player';
import {
  EQUIPMENT,
  RELIC_SETS,
  relicsExhaustedFor,
  scaledModValue,
  wornSetCount,
  emptyEquipment,
  equipmentDef,
} from '../src/sim/equipment';
import { generateFloor } from '../src/sim/dungeon';
import { bestiaryDetail, enemyDef, floorPlan, FLOOR_PLANS } from '../src/sim/content';
import { BOSS_PATTERNS, phaseAbilities } from '../src/sim/enemies';
import { Tile } from '../src/sim/tiles';
import {
  createExpedition,
  reforgeCost,
  type SanctuaryProgress,
} from '../src/sim/hub';
import {
  applyRelicRequest,
  bountyChoiceIndex,
  bountyForDay,
  claimDailyBounty,
  claimWeeklyBounty,
  dailyBounty,
  dailyBountyChoices,
  firstSectionForSpecies,
  weeklyBounty,
  weeklyBountyChoices,
} from '../src/sim/quests';
import { defaultMeta } from '../src/save/SaveStore';
import { shopLineState, type ShopRacks } from '../src/ui/Screens';

const DT = 1 / 60;
const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
const css = readFileSync(join(__dirname, '../src/ui/ui.css'), 'utf8');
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

describe('wave44 combat feel', () => {
  it('keeps the soul-anchor refusal sealed for its whole window', () => {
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

  it('buffers taps during stagger and fires them on recovery, clearing pre-stagger queues', () => {
    const w = freshWorld();
    const p = w.player;
    p.stagger = 0.45;
    p.health = 50;
    p.potions = 1;
    w.step({ ...NO_INPUT, potion: true }, DT);
    expect(p.health).toBe(50);
    for (let i = 0; i < 60; i++) w.step(NO_INPUT, DT);
    expect(p.health).toBeGreaterThan(50);
    // Pre-stagger queue cleared at onset: potion buffered mid-swing, then staggered.
    const w2 = freshWorld();
    const p2 = w2.player;
    p2.health = 50;
    p2.potions = 1;
    w2.step({ ...NO_INPUT, attack: true, aimX: p2.x + 100, aimY: p2.y }, DT);
    w2.step({ ...NO_INPUT, potion: true, aimX: p2.x + 100, aimY: p2.y }, DT);
    p2.health = 90;
    const potionsBefore = p2.potions;
    // Heavy blow lands -> stagger onset clears the queued flask by design.
    w2.damagePlayer(50, p2.x + 10, p2.y, 300, false, false);
    for (let i = 0; i < 60; i++) w2.step(NO_INPUT, DT);
    expect(p2.potions).toBe(potionsBefore);
  });

  it('heals at the chain frame when flask and attack are both buffered', () => {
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

  it('resolves spear thrusts along the swing-start aim', () => {
    const w = freshWorld();
    const p = w.player;
    p.weapon = 'spear';
    const east = w.spawnEnemy('scavenger', p.x + 60, p.y, -1);
    east.state = 'chase';
    east.cooldown = 999;
    east.health = 9999;
    east.maxHealth = 9999;
    const north = w.spawnEnemy('scavenger', p.x, p.y - 60, -1);
    north.state = 'chase';
    north.cooldown = 999;
    north.health = 9999;
    north.maxHealth = 9999;
    w.step({ ...NO_INPUT, attack: true, aimX: p.x + 100, aimY: p.y }, DT);
    w.step({ ...NO_INPUT, aimX: p.x, aimY: p.y - 100 }, DT);
    for (let i = 0; i < 8; i++) w.step({ ...NO_INPUT, aimX: p.x, aimY: p.y - 100 }, DT);
    expect(east.health).toBeLessThan(9999);
    expect(north.health).toBe(9999);
  });

  it('scales spear art damage toward the tip', () => {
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
  });

  it('does not spill overkill through walls', () => {
    const w = freshWorld();
    const p = w.player;
    w.grid.set(Math.floor((p.x + 80) / 32), Math.floor(p.y / 32), Tile.Wall);
    const a = w.spawnEnemy('scavenger', p.x + 48, p.y, -1);
    a.state = 'chase';
    a.maxHealth = 1000;
    a.health = 10;
    const b = w.spawnEnemy('scavenger', p.x + 112, p.y, -1);
    b.state = 'chase';
    b.maxHealth = 9999;
    b.health = 9999;
    w.damageEnemy(a, 100, 'melee', false, 0);
    expect(b.health).toBe(9999);
  });

  it('buffers weapon-switch and interact taps through hitstop', () => {
    const w = freshWorld();
    const p = w.player;
    w.hitstop(0.12);
    w.step({ ...NO_INPUT, weapon: 1 }, DT);
    for (let i = 0; i < 20; i++) w.step(NO_INPUT, DT);
    expect(p.weapon).toBe('spear');
    const w2 = freshWorld();
    const p2 = w2.player;
    p2.weapon = 'spear';
    w2.hitstop(0.12);
    w2.step({ ...NO_INPUT, weapon: 0 }, DT);
    for (let i = 0; i < 20; i++) w2.step(NO_INPUT, DT);
    expect(p2.weapon).toBe('sword');
  });
});

describe('wave44 enemies and bosses', () => {
  it('quotes trial boss HP the way they spawn', () => {
    for (const plan of FLOOR_PLANS) {
      const detail = bestiaryDetail(plan.boss, true);
      const spawned = Math.round(enemyDef(plan.boss, true).maxHealth * (1 + 0.22 * plan.depth));
      expect(detail?.stats?.health, plan.boss).toBe(spawned);
    }
  });

  it('differentiates the melee boss cluster by set and tempo', () => {
    const cluster = ['dread_champion', 'ruin_warlord', 'drowned_blademaster', 'storm_warlord', 'mirror_self', 'reliquary_warden'];
    const jaccard = (a: string[], b: string[]): number => {
      const sa = new Set(a);
      const sb = new Set(b);
      const inter = [...sa].filter((x) => sb.has(x)).length;
      const union = new Set([...sa, ...sb]).size;
      return inter / union;
    };
    for (let i = 0; i < cluster.length; i++)
      for (let j = i + 1; j < cluster.length; j++)
        expect(jaccard(BOSS_PATTERNS[cluster[i]], BOSS_PATTERNS[cluster[j]]), cluster[i] + '/' + cluster[j]).toBeLessThanOrEqual(0.5);
    expect(enemyDef('storm_warlord').speed).toBe(127);
    expect(enemyDef('storm_warlord').attackCooldown).toBeCloseTo(1.125, 5);
    expect(enemyDef('drowned_blademaster').attackCooldown).toBeCloseTo(1.1 / 1.2, 5);
  });

  it('authors tiered phase grants for the remaining long unauthored bosses', () => {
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
      expect(def.phases?.[0].healthThreshold).toBe(0.66);
    }
    expect(enemyDef('spirit').phases).toBeUndefined();
  });

  it('ships no dead eliteModifiers data', () => {
    for (const rel of ['src/data/enemies.json', 'assets/data/enemies.json']) {
      const parsed = JSON.parse(readFileSync(join(__dirname, '..', rel), 'utf8')) as Record<string, unknown>;
      expect(Object.keys(parsed), rel).toEqual(['enemies']);
    }
  });
});

describe('wave44 dungeon', () => {
  it('guarantees three non-start dead ends from depth 2', () => {
    for (const depth of [1, 7, 10]) {
      const plan = floorPlan(depth);
      let ok = 0;
      const total = 100;
      for (let seed = 1; seed <= total; seed++) {
        const floor = generateFloor(seed * 97 + depth, depth, {
          roomCount: plan.roomCount,
          layout: plan.layout,
          bossOnly: plan.bossOnly,
          finale: plan.finale,
        });
        const deadEnds = floor.rooms.filter((r) => r.id !== floor.startRoom && r.doors.length === 1).length;
        if (deadEnds >= 3) ok++;
        expect(floor.rooms.some((r) => r.kind === 'vault'), 'vault d' + depth).toBe(true);
      }
      expect(ok / total, 'depth ' + depth).toBeGreaterThanOrEqual(0.95);
    }
  });

  it('varies the spire skeleton per seed', () => {
    const sets = new Set<string>();
    const bossCells = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const floor = generateFloor(seed * 41 + 14, 14, {
        roomCount: floorPlan(14).roomCount,
        layout: 'spire',
        bossOnly: false,
        finale: false,
      });
      sets.add(floor.rooms.map((r) => r.cellX + ',' + r.cellY).sort().join(';'));
      const boss = floor.rooms[floor.bossRoom];
      bossCells.add(boss.cellX + ',' + boss.cellY);
    }
    // Spire flips collapse to two silhouettes; the shuffle varies the boss cell.
    expect(sets.size).toBeGreaterThanOrEqual(2);
    expect(bossCells.size).toBeGreaterThanOrEqual(4);
  });
});

describe('wave44 progression economy', () => {
  it('guarantees epic vestige picks and never grants a dead shockwave', () => {
    const rarityOf = (id: string): string => UPGRADES.find((u) => u.id === id)?.rarity ?? '';
    for (let seed = 1; seed <= 200; seed++) {
      expect(rarityOf(rollChoices(new Rng(seed), {}, 1, 'normal', 'sword', true)[0])).toBe('epic');
      const gs = rollChoices(new Rng(seed), {}, 1, 'normal', 'greatsword', true)[0];
      expect(['dash_strike', 'deadeye']).toContain(gs);
    }
    const epicStacks = (seed: number, weapon?: string): number => {
      const run = createExpedition(seed, [], 26, progress(weapon ? { startingWeapon: weapon as never } : {}));
      return Object.entries(run.player.upgrades)
        .filter(([id]) => UPGRADES.find((u) => u.id === id)?.rarity === 'epic')
        .reduce((s, [, n]) => s + (n ?? 0), 0);
    };
    for (let seed = 1; seed <= 50; seed++) expect(epicStacks(seed)).toBeGreaterThanOrEqual(2);
    for (let seed = 1; seed <= 200; seed++) {
      const run = createExpedition(seed, [], 26, progress({ startingWeapon: 'greatsword' }));
      expect(run.player.upgrades.shockwave ?? 0).toBe(0);
    }
  });

  it('raises the nightmare elite cap instead of vanishing it', () => {
    expect(eliteChance(20, 'nightmare')).toBeCloseTo(0.48, 5);
    expect(eliteChance(11, 'nightmare')).toBeCloseTo(0.47, 5);
    expect(eliteChance(0, 'nightmare')).toBeCloseTo(0.14, 5);
    expect(eliteChance(20, 'normal')).toBeCloseTo(0.4, 5);
    expect(eliteChance(0, 'story')).toBeCloseTo(0.06, 5);
    expect(eliteChance(26, 'story')).toBeCloseTo(0.4, 5);
  });

  it('halves conditional capacity sightings again', () => {
    const conditional = new Set(['mana_rack', 'bomb_rig', 'trap_kit']);
    const rarityOf = (id: string): string => UPGRADES.find((u) => u.id === id)?.rarity ?? '';
    const rng = new Rng(4242);
    let anyCond = 0;
    let anyEpic = 0;
    for (let i = 0; i < 20000; i++) {
      const picks = rollChoices(rng, {}, 3);
      if (picks.some((id) => conditional.has(id))) anyCond++;
      if (picks.some((id) => rarityOf(id) === 'epic')) anyEpic++;
    }
    expect(anyCond / 20000).toBeLessThan(0.12);
    expect(anyEpic / 20000).toBeGreaterThan(0.09);
  });

  it('resets the pity counter on any epic reroll offer', () => {
    const w = freshWorld();
    const run = w.run;
    run.stats.draftsSinceEpic = 5;
    run.pendingChoices = [{ source: 'level', options: ['edge', 'vitality', 'flow'], rerolls: 0 }];
    w.player.shards = 999999;
    const rarityOf = (id: string): string => UPGRADES.find((u) => u.id === id)?.rarity ?? '';
    for (let i = 0; i < 40 && run.stats.draftsSinceEpic !== 0; i++) {
      expect(w.rerollChoices()).toBe(true);
      void rarityOf;
    }
    expect(run.stats.draftsSinceEpic).toBe(0);
  });

  it('extends reforge ranks to five', () => {
    const base = progress({ vault: ['rusted_edge'], echoes: 99999 });
    expect(reforgeCost(base, 'rusted_edge')).toBe(10);
    const r3 = progress({ vault: ['rusted_edge'], echoes: 99999, relicRanks: { rusted_edge: 3 } });
    expect(reforgeCost(r3, 'rusted_edge')).toBe(50);
    const r4 = progress({ vault: ['rusted_edge'], echoes: 99999, relicRanks: { rusted_edge: 4 } });
    expect(reforgeCost(r4, 'rusted_edge')).toBe(75);
    const r5 = progress({ vault: ['rusted_edge'], echoes: 99999, relicRanks: { rusted_edge: 5 } });
    expect(reforgeCost(r5, 'rusted_edge')).toBeUndefined();
    expect(scaledModValue('meleeDamage', 4, 2.25)).toBe(9);
  });
});

describe('wave44 sanctuary: bounty roads and board', () => {
  it('offers short and long bounty roads beside the legacy mark', () => {
    for (const key of ['1970-01-01', '1970-01-06']) {
      const choices = dailyBountyChoices(key);
      expect(choices[0]).toEqual(dailyBounty(key));
      expect(choices[1].target).toBe(8);
      expect(choices[1].reward).toBe(150);
      expect(['scavenger', 'wildling', 'cave_dweller', 'cinder_hound']).toContain(choices[1].defId);
      expect(choices[2].target).toBe(18);
      expect(choices[2].reward).toBe(400);
    }
    expect(dailyBountyChoices('1970-01-01')[2].defId).toBe('cinder_hound');
    for (const key of ['1970-W01', '1970-W05', '2026-W30']) {
      const choices = weeklyBountyChoices(key);
      expect(choices[0]).toEqual(weeklyBounty(key));
      expect(choices[1].target).toBe(24);
      expect(choices[1].reward).toBe(450);
    }
    expect(firstSectionForSpecies('scavenger')).toBe(1);
    expect(firstSectionForSpecies('cinder_hound')).toBe(5);
    expect(firstSectionForSpecies('grave_warden')).toBe(17);
    expect(firstSectionForSpecies('rime_duelist')).toBe(6);
    expect(firstSectionForSpecies('lantern_wraith')).toBe(10);
    expect(firstSectionForSpecies('no_such_species')).toBeUndefined();
  });

  it('prices claims by the chosen road and locks by kills', () => {
    const key = '1970-01-01';
    const meta = (over: Record<string, unknown> = {}) => ({
      key,
      kills: 18,
      claimed: false,
      choice: 2,
      ...over,
    });
    const long = claimDailyBounty({ dailyBounty: meta() } as never, key);
    expect(long?.reward).toBe(400);
    expect(long?.dailyBounty.claimed).toBe(true);
    expect(long?.dailyBounty.choice).toBe(2);
    expect(claimDailyBounty({ dailyBounty: meta({ kills: 12 }) } as never, key)).toBeUndefined();
    expect(claimDailyBounty({ dailyBounty: meta({ kills: 8, choice: 1 }) } as never, key)?.reward).toBe(150);
    expect(claimDailyBounty({ dailyBounty: meta({ kills: 12, choice: undefined }) } as never, key)?.reward).toBe(250);
    expect(claimDailyBounty({ dailyBounty: meta({ kills: 12, choice: 99 }) } as never, key)?.reward).toBe(250);
    expect(bountyChoiceIndex(99, 3)).toBe(0);
    expect(bountyChoiceIndex(2, 2)).toBe(0);
    const wk = '1970-W01';
    const wmeta = { key: wk, kills: 40, claimed: false, choice: 2 };
    expect(claimWeeklyBounty({ weeklyBounty: wmeta } as never, wk)?.reward).toBe(800);
    const rolled = bountyForDay({ key: '2026-01-01', kills: 5, claimed: true, choice: 2 }, '2026-01-02');
    expect(rolled).toEqual({ key: '2026-01-02', kills: 0, claimed: false, choice: 0 });
    expect(defaultMeta().dailyBounty.choice).toBe(0);
    expect(defaultMeta().weeklyBounty.choice).toBe(0);
  });

  it('shows a contracts section on the notice board', () => {
    const board = screens.slice(screens.indexOf('export function noticeBoardScreen'));
    expect(board).toContain('Contracts & commissions');
    expect(board).toContain('onClaimDaily');
    expect(screens).toContain("'data-bounty': 'daily'");
    expect(screens).toContain("'data-bounty': 'weekly'");
    expect(css).toContain('.quest-card.hidden');
  });
});

describe('wave44 relics: board search, swap-sell, shop honesty', () => {
  it('wears the set-maximising board at expedition start', () => {
    const demo = createExpedition(
      7,
      [],
      0,
      progress({
        vault: ['tide_lens', 'tidecloak', 'crystal_mail', 'oracle_circlet', 'void_shroud', 'void_visor'],
        startingWeapon: 'sword',
      })
    );
    expect(demo.player.equipment.armor?.defId).toBe('crystal_mail');
    expect(demo.player.equipment.head?.defId).toBe('void_visor');
    const tide = RELIC_SETS.find((s) => s.id === 'tidebound')!;
    expect(wornSetCount(tide, demo.player.equipment, 'sword')).toBe(3);
    const full = EQUIPMENT.map((d) => d.id);
    const gs = createExpedition(7, [], 0, progress({ vault: full, startingWeapon: 'greatsword' }));
    expect(gs.player.equipment.weapon?.defId).toBe('ember_core');
  });

  it('swap-sells a junk common instead of a brand-new def at bag-full', () => {
    const w = freshWorld(0, 7);
    const p = w.player;
    p.equipment.cape = { uid: 1, defId: 'tattered_cloak' };
    p.equipment.weapon = { uid: 2, defId: 'rusted_edge' };
    p.equipment.armor = { uid: 3, defId: 'colossus_plate' };
    p.equipment.head = { uid: 4, defId: 'iron_helm' };
    p.equipment.trinket = { uid: 5, defId: 'tide_lens' };
    p.inventory = [
      ...Array.from({ length: 19 }, (_, i) => ({ uid: 100 + i, defId: 'scavenger_vest' })),
      { uid: 119, defId: 'rusted_edge' },
    ];
    const internal = w as unknown as { vaultRelics?: readonly string[] };
    (internal as { vaultRelics?: string[] }).vaultRelics = ['scavenger_vest'];
    const shardsBefore = p.shards;
    w.pickups.push({
      id: 777001,
      kind: 'equipment',
      x: p.x,
      y: p.y,
      amount: 0,
      equipment: { uid: 777002, defId: 'void_mantle' },
      age: 1,
      vx: 0,
      vy: 0,
    });
    w.step(NO_INPUT, DT);
    expect(p.inventory.some((i) => i.defId === 'void_mantle')).toBe(true);
    expect(p.inventory.length).toBe(20);
    expect(p.shards).toBe(shardsBefore + 8);
    expect(p.inventory.filter((i) => i.defId === 'scavenger_vest').length).toBe(18);
  });

  it('disables the shop relic line whenever the bag is full', () => {
    const racks: ShopRacks = {
      shards: 9999,
      healthFlasks: 0,
      maxHealthFlasks: 3,
      manaFlasks: 0,
      maxManaFlasks: 2,
      bombs: 0,
      maxBombs: 4,
      traps: 0,
      maxTraps: 4,
      bagSlots: 20,
      maxBagSlots: 20,
      wornSlots: 0,
      maxWornSlots: 5,
    };
    const state = shopLineState({ id: 'relic', name: 'Merchant relic', detail: '', cost: 60, sold: false }, racks);
    expect(state.disabled).toBe(true);
    const allIds = EQUIPMENT.map((d) => d.id);
    expect(relicsExhaustedFor(allIds.slice(0, 10), allIds.slice(10))).toBe(true);
    expect(relicsExhaustedFor(allIds.slice(0, 10), [])).toBe(false);
    void equipmentDef;
    void emptyEquipment;
  });
});
