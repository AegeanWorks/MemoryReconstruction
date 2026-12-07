import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NO_INPUT } from '../src/sim/entities';
import { createRun } from '../src/sim/run';
import { World } from '../src/sim/world';
import { Tile } from '../src/sim/tiles';
import {
  FLOOR_PLANS,
  arenaBossFor,
  enemyDef,
  floorPlan,
} from '../src/sim/content';
import { generateFloor } from '../src/sim/dungeon';
import { FlowField } from '../src/sim/pathing';
import { TileGrid } from '../src/sim/tiles';
import { createExpedition, removeRelicFromRun, type SanctuaryProgress } from '../src/sim/hub';
import { applyAspect } from '../src/sim/aspects';
import { computeStats } from '../src/sim/upgrades';
import { relicSellShards, equipmentDef } from '../src/sim/equipment';
import { npcStories, type QuestSnapshot } from '../src/sim/quests';
import { SaveStore, defaultMeta, recordRun } from '../src/save/SaveStore';
import { MUSIC_EXTENSIONS } from '../src/audio/music';
import { refreshStats } from '../src/sim/player';

const read = (p: string): string => readFileSync(join(__dirname, p), 'utf8');
const screens = read('../src/ui/Screens.ts');
const app = read('../src/app/App.ts');
const worldSrc = read('../src/sim/world.ts');
const actorView = read('../src/view/ActorView.ts');
const DT = 1 / 60;

function progress(patch: Partial<SanctuaryProgress> = {}): SanctuaryProgress {
  return { echoes: 0, restorations: {}, checkpoint: 0, ...patch };
}

function freshWorld(): World {
  const w = new World(createRun(7, []));
  w.enemies.length = 0;
  return w;
}

describe('wave40 dungeon: arena bosses and room counts match their floors', () => {
  it('never fields an arena boss authored more than two sections ahead', () => {
    const nativeDepth = new Map(FLOOR_PLANS.map((p, i) => [p.boss, i] as const));
    for (let depth = 0; depth < FLOOR_PLANS.length; depth++) {
      const boss = arenaBossFor(depth);
      const native = nativeDepth.get(boss);
      expect(native, 'depth ' + depth + ' boss ' + boss).toBeLessThanOrEqual(depth + 2);
    }
  });

  it('generates the authored room count on the previously-lying plans', () => {
    const actual: Record<number, number> = {
      3: 13, 7: 11, 10: 12, 14: 10, 15: 13, 16: 12, 18: 13, 19: 12, 21: 12, 24: 10, 26: 5,
    };
    for (const [depthText, count] of Object.entries(actual)) {
      const depth = Number(depthText);
      const plan = floorPlan(depth);
      const floor = generateFloor(42, depth, {
        roomCount: plan.roomCount,
        layout: plan.layout,
        bossOnly: plan.bossOnly,
        finale: plan.finale,
      });
      // Spur growth may add rooms past the authored count (wave 44 dead-end guarantee).
      expect(floor.rooms.length, 'depth ' + depth).toBeGreaterThanOrEqual(count);
      expect(plan.roomCount, 'authored depth ' + depth).toBe(count);
    }
  });

  it('routes enemies across a colosseum-sized room (flow field past 40 tiles)', () => {
    const grid = new TileGrid(42, 30);
    for (let y = 0; y < 30; y++) for (let x = 0; x < 42; x++) grid.set(x, y, Tile.Floor);
    const field = new FlowField(grid);
    field.update(16, 16);
    expect(field.direction(41 * 32 + 16, 29 * 32 + 16)).toBeDefined();
  });

  it('makes the final bosses HP-stronger than the mid-game trials', () => {
    const eff = (id: string, depth: number, trial: boolean): number => {
      const raw = enemyDef(id, true).maxHealth * (1 + 0.22 * depth);
      return trial ? raw * 1.5 : raw;
    };
    const mirror = eff('mirror_self', 17, true);
    expect(eff('keeper', 25, false)).toBeGreaterThan(mirror);
    expect(eff('first_memory', 26, false)).toBeGreaterThan(mirror);
    expect(eff('chitin_sovereign', 23, false)).toBeGreaterThan(eff('salt_orchard_hydra', 22, false) * 0.9);
  });
});

describe('wave40 progression: paid permanents actually pay', () => {
  it('lands every flask/guard/flow permanent stack and the flow boon', () => {
    const run = createExpedition(7, [], 0, progress({
      restorations: { infirmary: 2, bulwark: 2, wellspring: 2 },
      quests: { claimed: ['long_tales', 'full_table', 'the_far_gate', 'keepers_gate', 'lights_out'] },
      trust: { hearthkeeper: 3, warden: 3, lamplighter: 3 },
      boon: 'flow',
    }));
    // Wave 45 clips permanent stacks before paid restorations land, so
    // every purchased stack arrives again (flask 5, guard 5, flow 4 + boon).
    expect(run.player.stats.maxPotions).toBe(8);
    expect(run.player.stats.damageReduction).toBeCloseTo(0.5, 6);
    expect(run.player.stats.maxMana).toBe(135);
  });

  it('never lets the Stone aspect reduce damage reduction', () => {
    const stats = { ...computeStats({}), damageReduction: 0.63 };
    applyAspect(stats, 'stone');
    expect(stats.damageReduction).toBeGreaterThanOrEqual(0.63);
  });
});

describe('wave40 combat: walls, buffers, stagger, dash-strikes', () => {
  it('drops a same-frame dash+attack tap into a swing after the dash', () => {
    const world = freshWorld();
    const p = world.player;
    world.step({ ...NO_INPUT, dash: true, attack: true, moveX: 1 }, DT);
    for (let i = 0; i < 25; i++) world.step(NO_INPUT, DT);
    expect(p.swingTime).toBeGreaterThan(0);
  });

  it('does not heal through stagger with a flask', () => {
    const world = freshWorld();
    const p = world.player;
    p.health = 50;
    p.stagger = 0.4;
    world.step({ ...NO_INPUT, potion: true }, DT);
    expect(p.health).toBe(50);
  });

  it('buffers a dash tapped during hitstop instead of discarding it', () => {
    const world = freshWorld();
    const p = world.player;
    const chargesBefore = p.dashCharges;
    world.hitstop(0.07);
    world.step({ ...NO_INPUT, dash: true, moveX: 1 }, DT);
    for (let i = 0; i < 30; i++) world.step(NO_INPUT, DT);
    expect(p.dashCharges).toBeLessThan(chargesBefore - 0.3);
  });

  it('hits a Phantom Rush enemy the long dash passes over at its lane edge', () => {
    const world = freshWorld();
    const p = world.player;
    p.upgrades = { dash_reach: 2, dash_strike: 1 };
    refreshStats(p);
    p.aim = 0;
    const enemy = world.spawnEnemy('scavenger', p.x + 14, p.y + 25, 0);
    enemy.state = 'chase';
    enemy.radius = 10;
    enemy.health = 999;
    world.step({ ...NO_INPUT, dash: true, moveX: 1 }, DT);
    expect(p.dashHits).toContain(enemy.id);
  });

  it('does not let a sword swing hit through a wall', () => {
    const world = freshWorld();
    const p = world.player;
    p.aim = 0;
    const wallTx = Math.floor(p.x / 32) + 1;
    const wallTy = Math.floor(p.y / 32);
    world.grid.set(wallTx, wallTy, Tile.Wall);
    const enemy = world.spawnEnemy('scavenger', p.x + 70, p.y, 0);
    enemy.health = 999;
    const hp = enemy.health;
    world.step({ ...NO_INPUT, attack: true }, DT);
    for (let i = 0; i < 15; i++) world.step(NO_INPUT, DT);
    expect(enemy.health).toBe(hp);
  });

  it('keeps burn ticks from shattering freeze', () => {
    const world = freshWorld();
    const p = world.player;
    const enemy = world.spawnEnemy('scavenger', p.x + 140, p.y, 0);
    enemy.health = 9999;
    enemy.maxHealth = 9999;
    enemy.status = { ...(enemy.status ?? { freeze: 0, burn: 0, mud: 0 }), freeze: 3, burn: 3 };
    for (let i = 0; i < 60; i++) world.step(NO_INPUT, DT);
    expect(enemy.status?.freeze ?? 0).toBeGreaterThan(0.5);
  });

  it('scales overkill spill once, not twice, under rage', () => {
    const world = freshWorld();
    const p = world.player;
    p.rage = 'frenzy';
    const target = world.spawnEnemy('scavenger', p.x + 60, p.y, 0);
    target.state = 'chase';
    target.health = 20; // above the 30% finisher line (max 50), below the frenzy-scaled hit (27)
    const bystander = world.spawnEnemy('scavenger', target.x + 40, target.y, 0);
    bystander.state = 'chase';
    bystander.health = 999;
    const before = bystander.health;
    world.damageEnemy(target, 20, 'melee', false, 0);
    // Scaled once: 20 x frenzy 1.35 = 27, dealt 20, excess 7, spill is half = 4
    // (the old double-scaled spill would have dealt more).
    expect(before - bystander.health).toBe(4);
  });

  it('keeps a kited boss chasing instead of swinging air from 400px', () => {
    const world = freshWorld();
    const p = world.player;
    const boss = world.spawnEnemy('dread_champion', p.x + 400, p.y, 0);
    boss.cooldown = 0;
    boss.patternIndex = 0;
    for (let i = 0; i < 60; i++) world.step(NO_INPUT, DT);
    expect(boss.state).toBe('chase');
    expect(boss.patternIndex).toBe(0);
  });

  it('lets follow-up combo steps bypass hurt i-frames', () => {
    const world = freshWorld();
    const p = world.player;
    const hp = p.health;
    world.damagePlayer(10, p.x - 20, p.y, 0, true);
    const afterFirst = p.health;
    expect(afterFirst).toBeLessThan(hp);
    world.damagePlayer(10, p.x - 20, p.y, 0, true);
    expect(p.health).toBe(afterFirst);
    world.damagePlayer(10, p.x - 20, p.y, 0, true, true);
    expect(p.health).toBeLessThan(afterFirst);
  });
});

describe('wave40 equipment economy', () => {
  it('pays reforge rank when selling in-run', () => {
    expect(relicSellShards(equipmentDef('echo_dagger'), 3)).toBe(14 + 15);
    expect(relicSellShards(equipmentDef('echo_dagger'))).toBe(14);
  });

  it('refuses the merchant relic when the peeked roll is stance-dark', () => {
    expect(worldSrc).toContain('weaponAllows(preview');
  });

  it('stamps reforge ranks onto mid-run drops', () => {
    expect(worldSrc).toContain('relicRanks');
  });

  it('scrubs a sold/given relic out of a pending run (no re-banking)', () => {
    const run = createExpedition(7, [], 0, {
      echoes: 0, restorations: {}, checkpoint: 0, vault: ['echo_dagger', 'sun_core'],
    });
    const p = run.player;
    expect(p.equipment.weapon?.defId).toBe('echo_dagger');
    p.inventory.push({ uid: 999, defId: 'echo_dagger' });
    run.bankedRelics = ['echo_dagger', 'sun_core'];
    removeRelicFromRun(run, 'echo_dagger');
    expect(p.equipment.weapon).toBeNull();
    expect(p.inventory.some((i) => i.defId === 'echo_dagger')).toBe(false);
    expect(run.bankedRelics).toEqual(['sun_core']);
  });
});

describe('wave40 save and settlement', () => {
  function memoryStore(initial: Record<string, string> = {}) {
    const data = new Map(Object.entries(initial));
    return {
      data,
      storage: {
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => void data.set(k, v),
        removeItem: (k: string) => void data.delete(k),
      },
    };
  }

  it('settles the same run only once', () => {
    const run = createRun(11, []);
    run.player.shards = 120;
    const once = recordRun(defaultMeta(), run, false);
    const twice = recordRun(once, run, false);
    expect(twice.echoes).toBe(once.echoes);
    expect(twice.runs).toBe(once.runs);
  });

  it('floors fractional scalars instead of zeroing them on recovery', () => {
    const broken = { ...defaultMeta(), echoes: 1234.6, kills: 555.5, offerings: 9 };
    const mem = memoryStore({
      'memory-reconstruction.slot1.meta.v1': JSON.stringify(broken),
    });
    const store = new SaveStore(mem.storage);
    const meta = store.loadMeta();
    expect(meta.echoes).toBe(1234);
    expect(meta.offerings).toBe(3);
  });

  it('refunds legacy paid dash tiers exactly once on load', () => {
    const legacy = { ...defaultMeta(), echoes: 100, dashReach: 2 };
    const mem = memoryStore({
      'memory-reconstruction.slot1.meta.v1': JSON.stringify(legacy),
    });
    const store = new SaveStore(mem.storage);
    const meta = store.loadMeta();
    expect(meta.dashReach).toBe(0);
    expect(meta.echoes).toBe(100 + 150 + 300);
  });
});

describe('wave40 sanctuary dialogue and stories', () => {
  const snapshot: QuestSnapshot = {
    fragments: 0, kills: 0, restored: 0, depth: 0, bosses: 0, elites: 0, relics: 0, trust: 0,
  };

  it('shows the chapter-done story after chapter 1, not the available one', () => {
    const afterClaim = npcStories('smith', snapshot, 0, 'available', 0, true);
    expect(afterClaim.some((l) => l.includes('Cinder work'))).toBe(true);
    expect(afterClaim.some((l) => l.includes('First hammer'))).toBe(false);
    const before = npcStories('smith', snapshot, 0, 'available', 0, false);
    expect(before.some((l) => l.includes('First hammer'))).toBe(true);
  });

  it('labels an unaccepted-but-complete quest honestly in dialogue', () => {
    expect(screens).toContain('accept first');
  });

  it('feeds boss/elite lifetime counts to the feats menu progress', () => {
    const start = screens.indexOf('export function featsScreen(');
    const slice = screens.slice(start, screens.indexOf('export function reliquaryScreen', start));
    expect(slice).toContain('bossKills: meta.bossKills');
    expect(slice).toContain('eliteKills: meta.eliteKills');
  });
});

describe('wave40 ui/view/audio source contracts', () => {
  it(' mounts touch controls outside the hidden HUD and toggles them', () => {
    expect(app).toContain('touchControlsEl');
    expect(app).not.toContain('hud.root.append');
  });

  it('tints the sealed cache glow from its armed state every frame', () => {
    expect(actorView).toMatch(/\.tint = [^\n]*armed/);
  });

  it('probes wav music first (the shipped encoding)', () => {
    expect(MUSIC_EXTENSIONS[0]).toBe('wav');
  });
});
