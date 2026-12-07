import { describe, expect, it } from 'vitest';
import { NO_INPUT } from '../src/sim/entities';
import { createRun } from '../src/sim/run';
import { World } from '../src/sim/world';
import { Rng } from '../src/sim/rng';
import { BASE_STATS, rollChoices, computeStats } from '../src/sim/upgrades';
import { applyAspect } from '../src/sim/aspects';
import { refreshStats } from '../src/sim/player';
import {
  EQUIPMENT,
  RELIC_SETS,
  applyEquipment,
  emptyEquipment,
  equipmentDef,
  rollEquipment,
  scaledModValue,
  wornSetCount,
  relicSellShards,
  type RollContext,
} from '../src/sim/equipment';
import { generateFloor } from '../src/sim/dungeon';
import { enemyDef, floorPlan, FLOOR_PLANS } from '../src/sim/content';
import {
  attuneRelic,
  createExpedition,
  spendStarters,
  type SanctuaryProgress,
} from '../src/sim/hub';
import {
  applyTribute,
  questBonus,
  questDef,
  questRawProgress,
  QUESTS,
  type QuestSnapshot,
} from '../src/sim/quests';
import { phaseAbilities } from '../src/sim/enemies';
import { NO_STATUS, applyStatus } from '../src/sim/status';
import { defaultMeta } from '../src/save/SaveStore';
import { vaultCarryPlan } from '../src/ui/Screens';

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

describe('wave42 combat feel', () => {
  it('queues a flask pressed mid-dash until the dash lands', () => {
    const w = freshWorld();
    const p = w.player;
    p.health = 50;
    p.potions = 1;
    w.step({ ...NO_INPUT, dash: true, moveX: 1 }, DT);
    w.step({ ...NO_INPUT, potion: true }, DT);
    expect(p.dashTime).toBeGreaterThan(0);
    expect(p.health).toBe(50);
    for (let i = 0; i < 30; i++) w.step(NO_INPUT, DT);
    expect(p.health).toBeGreaterThan(50);
    expect(p.potions).toBe(0);
  });

  it('queues the weapon art pressed mid-dash', () => {
    const w = freshWorld();
    const p = w.player;
    p.weapon = 'spear';
    w.step({ ...NO_INPUT, dash: true, moveX: 1 }, DT);
    w.step({ ...NO_INPUT, art: true, aimX: p.x + 100, aimY: p.y }, DT);
    expect(p.dashTime).toBeGreaterThan(0);
    expect(p.artCooldown).toBe(0);
    for (let i = 0; i < 30; i++) w.step({ ...NO_INPUT, aimX: p.x + 100, aimY: p.y }, DT);
    expect(p.artCooldown).toBeGreaterThan(0);
  });

  it('shoves dash-through enemies along the dash, not backwards', () => {
    const w = freshWorld();
    const p = w.player;
    p.upgrades = { dash_reach: 2, dash_strike: 1 };
    refreshStats(p);
    const enemy = w.spawnEnemy('scavenger', p.x + 14, p.y + 25, 0);
    (enemy as { radius: number }).radius = 10;
    enemy.state = 'chase';
    w.step({ ...NO_INPUT, dash: true, moveX: 1 }, DT);
    expect(p.dashHits).toContain(enemy.id);
    expect(enemy.knockX).toBeGreaterThan(0);
  });

  it('scales enemy burn with melee growth and chip ticks do not interrupt', () => {
    const w = freshWorld();
    const p = w.player;
    p.upgrades = { edge: 4 };
    refreshStats(p);
    const enemy = w.spawnEnemy('scavenger', p.x + 80, p.y, -1);
    enemy.state = 'chase';
    enemy.health = 99999;
    enemy.maxHealth = 99999;
    enemy.status = applyStatus(NO_STATUS, 'burn', 3);
    const before = enemy.health;
    for (let i = 0; i < 180; i++) w.step(NO_INPUT, DT);
    expect(before - enemy.health).toBeGreaterThanOrEqual(30);
    const caster = w.spawnEnemy('scavenger', p.x + 120, p.y, -1);
    caster.health = 9999;
    caster.maxHealth = 9999;
    caster.state = 'windup';
    w.damageEnemy(caster, 1, 'hazard', false, 0);
    expect(caster.state).toBe('windup');
    const heavy = w.spawnEnemy('scavenger', p.x + 140, p.y, -1);
    heavy.health = 9999;
    heavy.maxHealth = 9999;
    heavy.state = 'windup';
    w.damageEnemy(heavy, 50, 'hazard', false, 0);
    expect(heavy.state).toBe('stagger');
  });

  it('makes stone pay its defence tax in dash recharge too', () => {
    const stats = { ...BASE_STATS };
    applyAspect(stats, 'stone');
    expect(stats.dashRecharge).toBeCloseTo(BASE_STATS.dashRecharge * 1.2, 5);
  });

  it('grants i-frames on the spear art pierce', () => {
    const w = freshWorld();
    const p = w.player;
    p.weapon = 'spear';
    w.step({ ...NO_INPUT, art: true, aimX: p.x + 100, aimY: p.y }, DT);
    expect(p.invulnerable).toBeGreaterThan(0.15);
  });

  it('never drafts Echo Strike for a greatsword main', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const picks = rollChoices(new Rng(seed), {}, 3, 'normal', 'greatsword');
      expect(picks).not.toContain('shockwave');
    }
    const swordPicks = rollChoices(new Rng(7), {}, 3, 'normal', 'sword');
    expect(swordPicks).toHaveLength(3);
  });
});

describe('wave42 enemies: committed aims and signatures', () => {
  it('restores the signature attack as the third caster cast at depth >= 4', () => {
    const run = createRun(7, []);
    run.depth = 16;
    const w = new World(run);
    w.enemies.length = 0;
    const p = w.player;
    const e = w.spawnEnemy('ossuary_chanter', p.x + 150, p.y, -1);
    e.state = 'chase';
    const seen: string[] = [];
    for (let i = 0; i < 400 && seen.length < 5; i++) {
      e.cooldown = 0;
      w.step({ ...NO_INPUT, aimX: p.x + 100, aimY: p.y }, DT);
      const state = e.state as string;
      if (state === 'windup' && e.attack) seen.push(e.attack);
      if (state === 'windup') {
        e.state = 'chase';
        e.stateTime = 0;
      }
    }
    expect(seen.slice(0, 5)).toEqual(['shot', 'mortar', 'wall', 'hook', 'mines']);
  });

  it('fires every volley shot along the frozen windup lane', () => {
    const w = freshWorld();
    const p = w.player;
    const e = w.spawnEnemy('scavenger', p.x - 100, p.y - 200, -1);
    e.state = 'attack';
    e.attack = 'volley';
    e.stateTime = 0.5;
    e.dirX = 1;
    e.dirY = 0;
    e.cooldown = 999;
    for (let i = 0; i < 40; i++) w.step(NO_INPUT, DT);
    const shots = w.projectiles.filter((b) => b.owner === 'enemy');
    expect(shots.length).toBeGreaterThanOrEqual(3);
    for (const b of shots) {
      const angle = Math.atan2(b.vy, b.vx);
      expect(Math.abs(angle)).toBeLessThan(0.05);
    }
  });

  it('commits hook aim: leaving the locked lane dodges, staying gets pulled', () => {
    const setup = (strafe: boolean): number => {
      const w = freshWorld();
      const p = w.player;
      p.invulnerable = 0;
      const e = w.spawnEnemy('scavenger', p.x - 200, p.y, -1);
      e.state = 'windup';
      e.attack = 'hook';
      e.stateTime = 0.45;
      e.dirX = 1;
      e.dirY = 0;
      e.cooldown = 999;
      for (let i = 0; i < 60 && e.aimX === undefined; i++) w.step(NO_INPUT, DT);
      expect(e.aimX).toBeDefined();
      if (strafe) p.y -= 150;
      for (let i = 0; i < 90; i++) {
        e.cooldown = 999;
        w.step(NO_INPUT, DT);
      }
      return p.health;
    };
    const dodged = setup(true);
    const hit = setup(false);
    expect(dodged).toBe(freshWorld().player.health);
    expect(hit).toBeLessThan(dodged);
  });

  it('authors phase grants for the four trial bosses and the finale', () => {
    const expected: Record<string, string[]> = {
      choir_hierophant: ['volley', 'ring'],
      hollow_behemoth: ['beam', 'ring'],
      mirror_self: ['fan', 'charge'],
      abyssal_revenant: ['sweep', 'summon'],
      first_memory: ['volley', 'mortar'],
    };
    for (const [id, kinds] of Object.entries(expected)) {
      const def = enemyDef(id);
      expect(def.phases?.length, id).toBe(2);
      expect(phaseAbilities(def, 1), id).toEqual([kinds[0]]);
      expect(phaseAbilities(def, 2), id).toEqual(kinds);
    }
  });
});

describe('wave42 dungeon', () => {
  it('gives grand halls their intended wave band from depth 1', () => {
    let checked = 0;
    for (let seed = 1; seed <= 40 && checked < 3; seed++) {
      const run = createRun(seed, []);
      run.depth = 1;
      const w = new World(run);
      const room = w.floor.rooms.find(
        (r) => r.kind === 'combat' && r.w * r.h >= 210
      );
      if (!room) continue;
      const centre = (w as unknown as { floor: typeof w.floor }).floor.rooms[room.id];
      void centre;
      const c = { x: (room.x + room.w / 2) * 32, y: (room.y + room.h / 2) * 32 };
      w.player.x = c.x;
      w.player.y = c.y;
      for (let i = 0; i < 5; i++) w.step(NO_INPUT, DT);
      const state = (w as unknown as { rooms: Array<{ totalWaves?: number }> }).rooms[room.id];
      expect(state.totalWaves ?? 0).toBeGreaterThanOrEqual(3);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('gives depth 25 a full floor instead of a degenerate 5-room plan', () => {
    expect(floorPlan(25).roomCount).toBeGreaterThanOrEqual(8);
    expect(FLOOR_PLANS[25].roomCount).toBe(floorPlan(25).roomCount);
    let shrineFloors = 0;
    let combatFloors = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const floor = generateFloor(seed * 17 + 25, 25, {
        roomCount: floorPlan(25).roomCount,
        layout: floorPlan(25).layout,
        bossOnly: floorPlan(25).bossOnly,
        finale: floorPlan(25).finale,
      });
      if (floor.rooms.some((r) => r.kind === 'shrine')) shrineFloors++;
      if (floor.rooms.some((r) => r.kind === 'combat')) combatFloors++;
    }
    expect(shrineFloors).toBeGreaterThanOrEqual(24);
    expect(combatFloors).toBe(30);
  });

  it('prefers a dead-end detour for the colosseum on branch floors', () => {
    const plan = floorPlan(4);
    let colosseums = 0;
    let through = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const floor = generateFloor(seed * 31 + 4, 4, {
        roomCount: plan.roomCount,
        layout: 'branch',
        bossOnly: plan.bossOnly,
        finale: plan.finale,
      });
      for (const room of floor.rooms) {
        if (room.kind !== 'colosseum') continue;
        colosseums++;
        if (room.doors.length >= 2) through++;
      }
    }
    expect(colosseums).toBeGreaterThan(100);
    expect(through / colosseums).toBeLessThan(0.35);
  });

  it('buries the vault deep instead of beside spawn', () => {
    const plan = floorPlan(9);
    let deep = 0;
    const total = 60;
    for (let seed = 1; seed <= total; seed++) {
      const floor = generateFloor(seed * 13 + 9, 9, {
        roomCount: plan.roomCount,
        layout: plan.layout,
        bossOnly: plan.bossOnly,
        finale: plan.finale,
      });
      const vault = floor.rooms.find((r) => r.kind === 'vault');
      expect(vault, 'seed ' + seed).toBeDefined();
      if ((vault?.distance ?? 0) >= 3) deep++;
    }
    expect(deep / total).toBeGreaterThanOrEqual(0.9);
  });
});

describe('wave42 progression curves', () => {
  it('halves vestige stacks and aligns the starting level', () => {
    const run = createExpedition(99, [], 12, progress());
    expect(run.player.level).toBe(13);
    const stacks = Object.values(run.player.upgrades).reduce((a, b) => a + (b ?? 0), 0);
    expect(stacks).toBe(12);
    const shallow = createExpedition(99, [], 0, progress());
    expect(shallow.player.level).toBe(1);
    expect(Object.values(shallow.player.upgrades).reduce((a, b) => a + (b ?? 0), 0)).toBe(0);
  });

  it('half-weights conditional capacity cards in drafts', () => {
    const conditional = new Set(['mana_rack', 'bomb_rig', 'trap_kit']);
    const rng = new Rng(4242);
    let drafts = 0;
    let hits = 0;
    for (let i = 0; i < 20000; i++) {
      const picks = rollChoices(rng, {}, 3);
      drafts++;
      if (picks.some((id) => conditional.has(id))) hits++;
    }
    expect(hits / drafts).toBeLessThan(0.22);
  });

  it('caps meta-sourced stacks so the favour spend never lands void', () => {
    const meta = progress({
      restorations: { infirmary: 2, bulwark: 2 } as Record<string, number>,
      quests: { claimed: ['full_table', 'keepers_gate'] },
      trust: { hearthkeeper: 3, warden: 3 },
      favour: 'warden',
      vault: [],
    });
    const run = createExpedition(7, [], 0, meta);
    expect(run.player.upgrades.guard).toBe(5);
    const flaskRun = createExpedition(
      7,
      [],
      0,
      progress({ ...meta, favour: 'hearthkeeper', trust: { hearthkeeper: 2, warden: 3 } })
    );
    expect(flaskRun.player.upgrades.flask).toBe(5);
  });

  it('flattens late-depth shard sink slopes at depth-0 prices', () => {
    const run = createRun(7, []);
    run.depth = 26;
    const w = new World(run);
    expect(w.rerollCost()).toBe(124);
    const run25 = createRun(7, []);
    run25.depth = 25;
    const w25 = new World(run25);
    expect(w25.interactables.find((i) => i.kind === 'shrine')?.cost).toBe(200);
    const run4 = createRun(7, []);
    run4.depth = 4;
    const w4 = new World(run4);
    expect(w4.interactables.find((i) => i.kind === 'ferryman')?.cost).toBe(64);
  });
});

describe('wave42 sanctuary contracts and favours', () => {
  it('refuses tribute to a resident whose favour is held', () => {
    const meta = {
      echoes: 1000,
      vault: [] as string[],
      trust: { smith: 2 },
      trustGifted: [] as string[],
      quests: { claimed: [] },
      favour: 'smith' as string | null,
    };
    expect(applyTribute(meta, 'smith')).toBeUndefined();
    const other = applyTribute({ ...meta, favour: 'gardener' }, 'smith');
    expect(other?.trust.smith).toBe(3);
    const spent = spendStarters({ ...progress(), favour: 'smith' });
    expect(spent.favour).toBeNull();
    const after = applyTribute({ ...meta, favour: null }, 'smith');
    expect(after?.echoes).toBe(700);
  });

  it('converts the Far Gate chapter to the relics kind', () => {
    const quest = questDef('the_far_gate')!;
    expect(quest.kind).toBe('relics');
    expect(quest.target).toBe(12);
    expect(questRawProgress(quest, qsnapshot({ relics: 12 }))).toBe(12);
    expect(questBonus(quest)).toEqual({ target: 15, echoes: 96 });
    const kinds = new Set(QUESTS.map((q) => q.kind));
    for (const kind of ['fragments', 'kills', 'restored', 'depth', 'bosses', 'elites', 'relics', 'trust'] as const) {
      expect(kinds.has(kind), kind).toBe(true);
    }
  });
});

describe('wave42 relics: kit, rolls, sets, mods', () => {
  function shareOf(pred: (id: string) => boolean, rolls: number, ctx: RollContext = {}, depth = 10): number {
    const rng = new Rng(1234);
    let hits = 0;
    for (let i = 0; i < rolls; i++) if (pred(rollEquipment(rng, depth, ctx).id)) hits++;
    return hits / rolls;
  }
  const slotOf = (id: string): string => equipmentDef(id).slot;

  it('wears the best owned piece per slot at expedition start', () => {
    const run = createExpedition(
      7,
      [],
      0,
      progress({ vault: ['scavenger_vest', 'crystal_mail'], startingWeapon: 'sword' })
    );
    expect(run.player.equipment.armor?.defId).toBe('crystal_mail');
    const meta = defaultMeta();
    meta.vault = ['scavenger_vest', 'crystal_mail'];
    meta.startingWeapon = 'sword';
    expect(vaultCarryPlan(meta).get('crystal_mail')).toBe('worn');
    expect(vaultCarryPlan(meta).get('scavenger_vest')).toBe('bag');
  });

  it('refuses to attune a stance-dark relic, and dark attuned rides in the bag', () => {
    expect(attuneRelic(progress({ vault: ['void_cleaver'], startingWeapon: 'sword' }), 'void_cleaver')).toBeUndefined();
    const run = createExpedition(
      7,
      [],
      0,
      progress({ vault: ['void_cleaver'], attunedRelic: 'void_cleaver', startingWeapon: 'sword' })
    );
    expect(run.player.equipment.weapon?.defId).not.toBe('void_cleaver');
    expect(run.player.inventory.some((i) => i.defId === 'void_cleaver')).toBe(true);
  });

  it('rolls slot-uniform shares inside rarity pools', () => {
    const head = shareOf((id) => slotOf(id) === 'head', 20000);
    const trinket = shareOf((id) => slotOf(id) === 'trinket', 20000);
    expect(head).toBeGreaterThan(0.17);
    expect(head).toBeLessThan(0.23);
    expect(trinket).toBeLessThanOrEqual(head + 0.05);
  });

  it('weights drops toward completing a worn set', () => {
    const ctx: RollContext = { weapon: 'sword', worn: new Set(['tide_lens', 'tidecloak']) };
    const boosted = shareOf((id) => id === 'crystal_mail', 6000, ctx);
    const plain = shareOf((id) => id === 'crystal_mail', 6000, { weapon: 'sword' });
    expect(boosted).toBeGreaterThan(plain * 1.7);
  });

  it('opens the Ashforged three-piece to spear through the choir staff', () => {
    const set = RELIC_SETS.find((s) => s.id === 'ashforged')!;
    const worn = {
      ...emptyEquipment(),
      weapon: { uid: 1, defId: 'choir_staff' },
      trinket: { uid: 2, defId: 'ember_charm' },
      cape: { uid: 3, defId: 'ember_drape' },
    };
    expect(wornSetCount(set, worn, 'spear')).toBe(3);
  });

  it('gives bolt and dash relics their missing axes, capped at reforge +1', () => {
    const base = computeStats({});
    const wornOne = (defId: string) =>
      applyEquipment({ ...base }, { ...emptyEquipment(), [equipmentDef(defId).slot]: { uid: 1, defId } });
    expect(Math.round(wornOne('bog_crown').boltCount)).toBe((BASE_STATS.boltCount ?? 1) + 1);
    expect(wornOne('choir_staff').boltCost).toBe(BASE_STATS.boltCost - 3);
    expect(wornOne('ember_drape').dashCharges).toBe(BASE_STATS.dashCharges + 1);
    expect(scaledModValue('boltPierce', 1, 1.75)).toBe(2);
    expect(scaledModValue('maxPotions', 1, 1.25)).toBe(1);
    expect(scaledModValue('meleeDamage', 4, 1.75)).toBe(7);
  });

  it('auto-sells exact duplicate pickups except the soul anchor', () => {
    const w = freshWorld();
    const p = w.player;
    p.equipment.weapon = { uid: 900, defId: 'rusted_edge' };
    const shardsBefore = p.shards;
    w.pickups.push({
      id: 424242,
      kind: 'equipment',
      x: p.x,
      y: p.y,
      amount: 0,
      equipment: { uid: 424243, defId: 'rusted_edge' },
      age: 1,
      vx: 0,
      vy: 0,
    });
    w.step(NO_INPUT, DT);
    expect(p.inventory.some((i) => i.defId === 'rusted_edge')).toBe(false);
    expect(p.shards).toBe(shardsBefore + relicSellShards(equipmentDef('rusted_edge'), 0));
    p.equipment.trinket = { uid: 901, defId: 'soul_anchor' };
    const bagBefore = p.inventory.length;
    w.pickups.push({
      id: 424244,
      kind: 'equipment',
      x: p.x,
      y: p.y,
      amount: 0,
      equipment: { uid: 424245, defId: 'soul_anchor' },
      age: 1,
      vx: 0,
      vy: 0,
    });
    w.step(NO_INPUT, DT);
    expect(p.inventory.length).toBe(bagBefore + 1);
  });

  it('reprices the merchant relic and refuses a duplicate preview', () => {
    const w = freshWorld(0);
    const merchant = w.interactables.find((i) => i.kind === 'merchant');
    expect(merchant).toBeDefined();
    expect(w.shopStock(merchant!.id).find((i) => i.id === 'relic')?.cost).toBe(60);
    const run4 = createRun(7, []);
    run4.depth = 4;
    const w4 = new World(run4);
    const merchant4 = w4.interactables.find((i) => i.kind === 'merchant');
    expect(w4.shopStock(merchant4!.id).find((i) => i.id === 'relic')?.cost).toBe(108);
    // Carry every def: whatever the clone-peek rolls is already owned.
    w.player.inventory = EQUIPMENT.map((d, i) => ({ uid: 910 + i, defId: d.id }));
    w.player.shards = 9999;
    const rngBefore = (w as unknown as { rng: Rng }).rng.getState();
    expect(w.buyFromShop(merchant!.id, 'relic')).toBe(false);
    expect((w as unknown as { rng: Rng }).rng.getState()).toBe(rngBefore);
  });
});
