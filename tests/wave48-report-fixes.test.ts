import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NO_INPUT } from '../src/sim/entities';
import { createRun, restoreRun, applyChoice } from '../src/sim/run';
import { World } from '../src/sim/world';
import { generateFloor } from '../src/sim/dungeon';
import { floorSeed, Rng } from '../src/sim/rng';
import { enemyDef, floorPlan } from '../src/sim/content';
import {
  HOOK_TOLERANCE,
  lungeThreatRange,
  sweepBeamWidth,
  zoneThreatRadius,
} from '../src/sim/enemies';
import { Tile } from '../src/sim/tiles';
import {
  attunePieceDelta,
  createExpedition,
  echoRuleNote,
  favourGrantPreviewFor,
  type SanctuaryProgress,
} from '../src/sim/hub';
import { refreshStats } from '../src/sim/player';
import { rollChoices, upgradeDef } from '../src/sim/upgrades';
import { QUESTS, applyQuestClaim, applyTribute } from '../src/sim/quests';
import { defaultMeta, recordRun } from '../src/save/SaveStore';
import { SANCTUARY_BUILDINGS, spotToPixels } from '../src/sim/sanctuary';
import { grantText, shopLineState, starterNote, type ShopRacks } from '../src/ui/Screens';
import { boonGrantPreview } from '../src/sim/hub';

const DT = 1 / 60;
const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');
const worldSrc = read('src/sim/world.ts');
const appSrc = read('src/app/App.ts');
const screensSrc = read('src/ui/Screens.ts');
const hubSrc = read('src/sim/hub.ts');
const inputSrc = read('src/sim/player.ts');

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
function press(w: World, target: { x: number; y: number }): void {
  w.player.x = target.x;
  w.player.y = target.y;
  w.step({ ...NO_INPUT, interact: true }, DT);
}
const MAXED = {
  restorations: { armory: 2, hearth: 2, infirmary: 2, wellspring: 2, watchtower: 2, bulwark: 2 },
  masterwork: { armory: 1, hearth: 1, infirmary: 1, wellspring: 1, watchtower: 1, bulwark: 1 },
  quests: { claimed: ['long_tales', 'full_table', 'the_far_gate', 'keepers_gate', 'lights_out'] },
};

describe('wave48 combat feel', () => {
  it('does not status a walker whose damage was refused by i-frames', () => {
    const w = freshWorld();
    const p = w.player;
    p.invulnerable = 0.24;
    const flame = {
      id: 98765, kind: 'flame' as const, x: p.x, y: p.y, radius: 44, roomId: 0,
      phase: 'idle' as const, timer: 1, period: 3.4, damage: 10, hp: 0, maxHp: 0, disabled: false,
    };
    (w as any).hazardBurst(flame, true);
    expect(p.status?.burn ?? 0).toBe(0);
    const w2 = freshWorld();
    const p2 = w2.player;
    const before = p2.health;
    (w2 as any).hazardBurst({ ...flame, id: 98766 }, true);
    expect(p2.health).toBeLessThan(before);
    expect(p2.status?.burn ?? 0).toBeGreaterThan(0);
    const w3 = freshWorld();
    const p3 = w3.player;
    const e = w3.spawnEnemy('scavenger', p3.x + 150, p3.y, -1);
    e.state = 'chase';
    e.cooldown = 9999;
    e.def = { ...e.def, behavior: 'chill_caster' };
    e.chill = 0.001;
    p3.invulnerable = 0.2;
    w3.step(NO_INPUT, DT);
    expect(p3.status?.freeze ?? 0).toBe(0);
  });

  it('buffers a starved dash tap pressed mid-dash', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.dashCharges = 1.9;
    let dashes = 0;
    const run = (inp: any): void => {
      dashes += w.step(inp, DT).filter((x: any) => x.type === 'dash').length;
    };
    run({ ...NO_INPUT, dash: true, moveX: 1, aimX: p.x + 200, aimY: p.y });
    run({ ...NO_INPUT, dash: true, moveX: 1, aimX: p.x + 200, aimY: p.y });
    expect(p.dashBuffer).toBeGreaterThan(0);
    for (let i = 0; i < 20; i++) run({ ...NO_INPUT, moveX: 1, aimX: p.x + 200, aimY: p.y });
    expect(dashes).toBe(2);
  });

  it('walks at partial speed on a partial stick tilt', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    const x0 = p.x;
    for (let i = 0; i < 30; i++)
      w.step({ ...NO_INPUT, moveX: 0.3, aimX: p.x + 200, aimY: p.y }, DT);
    expect(p.x - x0).toBeGreaterThan(15);
    expect(p.x - x0).toBeLessThan(45);
  });

  it('resets combat transients on sanctuary entry and mutes arts at home', () => {
    const run = createRun(31, []);
    const rp = run.player;
    rp.dashTime = 0.17;
    rp.dashDirX = 1;
    rp.swingTime = 0.05;
    rp.swingDuration = 0.3;
    rp.stagger = 0.45;
    rp.pendingBomb = true;
    rp.pendingTrap = true;
    rp.attackBuffer = 0.18;
    rp.potionBuffer = 0.18;
    rp.health = 50;
    rp.bombs = 2;
    rp.traps = 1;
    rp.potions = 1;
    const w = new World(run, { sanctuary: true, building: SANCTUARY_BUILDINGS[0].id });
    expect(rp.dashTime).toBe(0);
    expect(rp.swingTime).toBeLessThan(0);
    expect(rp.pendingBomb).toBeUndefined();
    for (let i = 0; i < 45; i++) w.step(NO_INPUT, DT);
    expect([rp.bombs, rp.traps, rp.potions]).toEqual([2, 1, 1]);
    const ev = w.step({ ...NO_INPUT, art: true, aimX: rp.x + 100, aimY: rp.y }, DT);
    expect(ev.some((e) => e.type === 'weaponArt')).toBe(false);
    expect(rp.artCooldown).toBe(0);
  });

  it('does not freeze the sim on a whiffed weapon art', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    w.player.x = c.x;
    w.player.y = c.y;
    w.step({ ...NO_INPUT, art: true, aimX: w.player.x + 200, aimY: w.player.y }, DT);
    const frozenSteps = (): number => {
      let n = 0;
      const t0 = w.time;
      for (let i = 0; i < 15 && w.time === t0; i++) {
        w.step(NO_INPUT, DT);
        n++;
      }
      return n;
    };
    expect(frozenSteps()).toBeLessThanOrEqual(1);
    const w2 = freshWorld();
    const c2 = clearedCentre(w2);
    w2.player.x = c2.x;
    w2.player.y = c2.y;
    const e = w2.spawnEnemy('scavenger', c2.x + 60, c2.y, -1);
    e.state = 'chase';
    e.cooldown = 9999;
    w2.step({ ...NO_INPUT, art: true, aimX: e.x, aimY: e.y }, DT);
    let landed = 0;
    const t0 = w2.time;
    for (let i = 0; i < 15 && w2.time === t0; i++) {
      w2.step(NO_INPUT, DT);
      landed++;
    }
    expect(landed).toBeGreaterThan(0);
  });
});

describe('wave48 enemies', () => {
  it('ships the iteration-4 storm health in both copies', () => {
    for (const rel of ['assets/data/enemies.json', 'src/data/enemies.json']) {
      const parsed = JSON.parse(read(rel));
      const e = parsed.enemies.find((d: any) => d.id === 'storm_warlord');
      expect(e.stats.health, rel).toBe(324);
    }
  });

  it('exports the shared sweep beam width and draws it with contact', () => {
    expect(sweepBeamWidth(true)).toBe(30);
    expect(sweepBeamWidth(false)).toBe(22);
    const view = read('src/view/ActorView.ts');
    expect(view).toContain('sweepBeamWidth');
    expect(view).toContain('zoneThreatRadius(62)');
  });

  it('predicts enemy bomb landings that match the explosion', () => {
    const w = freshWorld(7);
    const c = clearedCentre(w);
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    const sx = c.x - 300;
    const sy = c.y;
    const predicted = (w as any).predictBombLanding(sx, sy, 260, 0, 1.55);
    w.spawnBomb(sx, sy, 260, 0, 'enemy', 62, 1.55);
    let boom: any = null;
    for (let i = 0; i < 200 && !boom; i++) {
      const ev = w.step(NO_INPUT, DT);
      boom = ev.find((e: any) => e.type === 'bombExploded') ?? null;
    }
    expect(boom).not.toBeNull();
    expect(Math.hypot(boom.x - predicted.x, boom.y - predicted.y)).toBeLessThanOrEqual(8);
  });

  it('holds casters from their authored attack ranges', () => {
    const hold = (id: string): number => {
      const run = createRun(20261107, []);
      run.depth = 7;
      const world = new World(run);
      world.enemies.length = 0;
      const room = world.floor.rooms.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
      const cx = (room.x + room.w / 2) * 32;
      const cy = (room.y + room.h / 2) * 32;
      const pl = world.player;
      pl.x = cx;
      pl.y = cy;
      pl.invulnerable = 99999;
      const e = world.spawnEnemy(id, cx + 320, cy, -1);
      e.state = 'chase';
      e.cooldown = 99999;
      world.grid.tiles.fill(Tile.Floor);
      for (let i = 0; i < 240; i++) world.step(NO_INPUT, DT);
      return Math.hypot(e.x - pl.x, e.y - pl.y);
    };
    const far = hold('void_cantor');
    const near = hold('thorn_spitter');
    expect(far).toBeGreaterThanOrEqual(210);
    expect(near).toBeLessThanOrEqual(230);
    expect(far - near).toBeGreaterThanOrEqual(30);
  });
});

describe('wave48 dungeon', () => {
  const gen = (depth: number, seed: number) => {
    const plan = floorPlan(depth);
    return generateFloor(floorSeed(seed * 104729, depth), depth, {
      roomCount: plan.roomCount, layout: plan.layout, bossOnly: plan.bossOnly, finale: plan.finale,
    });
  };
  const meanRooms = (depth: number): number => {
    let t = 0;
    const n = 120;
    for (let s = 1; s <= n; s++) t += gen(depth, s).rooms.length;
    return t / n;
  };

  it('gives d2 its fuller spine count', () => {
    expect(meanRooms(2)).toBeGreaterThanOrEqual(9.8);
  }, 300000);

  it('trims terrace a second step and rooms the spire', () => {
    expect(meanRooms(10)).toBeLessThanOrEqual(13.2);
    expect(meanRooms(14)).toBeGreaterThanOrEqual(11.8);
  }, 300000);

  it('locks the colosseum dead-pool ceiling', () => {
    let through = 0;
    let expanded = 0;
    let rooms = 0;
    const n = 200;
    for (let s = 1; s <= n; s++) {
      const f = gen(8, s);
      const colo = f.rooms.find((r) => r.kind === 'colosseum');
      if (!colo) continue;
      rooms++;
      if (colo.doors.length > 1) through++;
      if (colo.w >= 30) expanded++;
    }
    expect(rooms).toBeGreaterThan(150);
    expect(through).toBe(0);
    // Wave 49 F7 tie-break: expandable spurs win ties, so d8 now expands ~always.
    expect(expanded / rooms).toBeGreaterThanOrEqual(0.95);
  }, 300000);
});

describe('wave48 progression', () => {
  it('records difficulty on history and shows per-difficulty bests', () => {
    const mk = (d: 'nightmare' | 'story') => {
      const run = createRun(1, [], d);
      run.stats.kills = 37;
      run.stats.bossKills = 2;
      return run;
    };
    let meta = defaultMeta();
    meta = recordRun(meta, mk('story'), false);
    expect((meta.lastRun as any)?.difficulty).toBe('story');
    expect((meta.runHistory[meta.runHistory.length - 1] as any)?.difficulty).toBe('story');
    expect(screensSrc).toContain('bestScoreByDifficulty');
  });

  it('names the boon grant in the starter note and the Story shard figure', () => {
    const maxed = progress({ ...MAXED, trust: { lamplighter: 3 }, boon: 'flow' });
    const note = starterNote(0, 'flow', null, boonGrantPreview(maxed));
    expect(note).toContain('Channel');
    expect(grantText({ primary: 'guard', spill: 'aegis', primaryCount: 0, spillCount: 0 })).not.toContain('+2 stacks');
    expect(echoRuleNote()).toContain('240');
  });

  it('quotes the silent shard caches and the surge amount', () => {
    expect(worldSrc).toContain('yields. +${paidShards} shards');
    expect(worldSrc).toContain('showers you. +${paidShards} shards');
    expect(read('src/ui/Hud.ts')).toContain('amount');
  });

  it('gates damage-reduction offers below the cap', () => {
    const rng = new Rng(7);
    let saw = false;
    for (let i = 0; i < 200; i++) {
      const picks = rollChoices(rng, { guard: 5, aegis: 1 }, 3, 'normal', 'sword');
      if (picks.includes('guard') || picks.includes('aegis')) saw = true;
    }
    expect(saw).toBe(false);
    const rng2 = new Rng(7);
    let sawLow = false;
    for (let i = 0; i < 200; i++) {
      const picks = rollChoices(rng2, { guard: 4, aegis: 1 }, 3, 'normal', 'sword');
      if (picks.includes('guard') || picks.includes('aegis')) sawLow = true;
    }
    expect(sawLow).toBe(true);
  });

  it('names immediate capacity grants and drops stale comments', () => {
    expect(upgradeDef('bomb_rig').description).toContain('+2 bombs now');
    expect(upgradeDef('mana_rack').description).toContain('+1 mana flask now');
    expect(upgradeDef('trap_kit').description).toContain('+2 traps now');
    const ups = read('src/sim/upgrades.ts');
    expect(ups).not.toContain('only pay through merchant bundles');
    expect(hubSrc).not.toContain('in-run drafting is unchanged');
  });
});

describe('wave48 sanctuary', () => {
  it('previews the favour grant hypothetically and orders boon after favour', () => {
    const maxedWarden = progress({ ...MAXED, trust: { warden: 3 } });
    const preview = favourGrantPreviewFor(maxedWarden, 'warden');
    expect(preview).toMatchObject({ primary: 'guard', spill: 'aegis', primaryCount: 0, spillCount: 2 });
    const held = progress({
      ...MAXED,
      trust: { lamplighter: 2 },
      favour: 'lamplighter',
      boon: 'flow',
    });
    expect(boonGrantPreview(held)).toMatchObject({ primaryCount: 0, spillCount: 1 });
  });

  it('dispatches stations through one compile-time handler map', () => {
    expect(appSrc).toContain('Record<keyof typeof STATION_DISPATCH');
    const at = appSrc.indexOf('showStationProp');
    expect(appSrc.slice(at, at + 900)).not.toContain("case 'armory'");
  });

  it('keeps gift rotation stable across the quest-claim path', () => {
    const pool = [
      'rusted_edge', 'echo_dagger', 'scavenger_vest', 'ember_charm', 'thorn_ring', 'sun_core',
      'storm_dial', 'duelist_mantle', 'scout_hood', 'iron_helm', 'oracle_circlet', 'void_visor',
      'tattered_cloak', 'tidecloak', 'ember_drape', 'void_mantle',
    ];
    const missing = ['echo_dagger', 'scavenger_vest', 'ember_charm', 'thorn_ring'];
    const vault = pool.filter((id) => !missing.includes(id));
    const base = {
      echoes: 9999,
      vault: [...vault],
      trust: { smith: 2 },
      trustGifted: [] as string[],
      quests: { claimed: [] },
    };
    const tribute = applyTribute({ ...base, vault: [...vault] }, 'smith');
    const quest = QUESTS.find((q) => q.id === 'edges');
    expect(tribute?.gift).toBeDefined();
    expect(quest).toBeDefined();
    if (quest) {
      const claimed = applyQuestClaim(
        {
          ...base,
          vault: [...vault],
          quests: { accepted: [quest.id], claimed: [], acceptedAt: { [quest.id]: Date.now() } },
        } as never,
        'smith',
        quest as never
      );
      expect(claimed.gift).toBeDefined();
    }
    const nearFull = pool.filter((id) => id !== 'echo_dagger');
    // Wave 49: echo_dagger is the pending edges reward, so the gift defers.
    expect(applyTribute({ ...base, vault: [...nearFull], trust: { smith: 2 } }, 'smith')?.gift).toBeUndefined();
  });

  it('returns station panels on Esc from hub sub-screens', () => {
    const menu = appSrc.slice(appSrc.indexOf('private onMenu'), appSrc.indexOf('private onMenu') + 1600);
    expect(menu).toContain("'hub'");
    const codex = appSrc.slice(appSrc.indexOf('private openCodex'), appSrc.indexOf('private openCodex') + 900);
    expect(codex).toContain('screenBack');
    const resume = appSrc.slice(appSrc.indexOf('private resume()'), appSrc.indexOf('private resume()') + 500);
    expect(resume).toContain('screenBack = undefined');
  });

  it('lifts the sanctuary prompt clear of the touch sticks', () => {
    const css = read('src/ui/ui.css');
    const at = css.indexOf('.sanctuary-prompt');
    const slice = css.slice(at, at + 1800);
    expect(slice).toContain('box-sizing: border-box');
    expect(slice).toContain('+ 124px');
  });

  it('answers the nearest interactable, not the first inserted', () => {
    const w = new World(createRun(9, []), { sanctuary: true, building: 'smith' });
    const npc = w.interactables.find((i) => i.kind === 'npc')!;
    w.interactables.push({
      id: 31337, kind: 'structure', x: npc.x + 60, y: npc.y, roomId: 0,
      structureId: 'hearth', label: 'Restore',
    } as never);
    const station = w.interactables[w.interactables.length - 1];
    w.player.x = npc.x + 20;
    w.player.y = npc.y;
    expect(Math.hypot(station.x - w.player.x, station.y - w.player.y)).toBe(40);
    expect(w.nearbyInteractable()?.kind).toBe('npc');
    w.player.x = station.x - 10;
    expect(w.nearbyInteractable()?.kind).toBe('structure');
  });
});

describe('wave48 relics', () => {
  it('counts banked relics in the merchant exhaustion flag', () => {
    const at = appSrc.indexOf('relicsExhausted: relicsExhaustedFor');
    expect(appSrc.slice(at, at + 220)).toContain('bankedRelics');
  });

  it('shows living fractional health as at least 1 HP', () => {
    expect(screensSrc).toContain('displayHealth(saved.health, saved.maxHealth)');
  });

  it('never heals when the cache takes its blood price', () => {
    const w = freshWorld(3, 11);
    const p = w.player;
    p.health = 0.4;
    const cache: any = {
      id: 4242, kind: 'cache', x: p.x + 12, y: p.y, roomId: 0, cost: 0, used: false, armed: true,
    };
    w.interactables.push(cache);
    press(w, cache);
    expect(p.health).toBeLessThanOrEqual(0.4);
    expect(p.health).toBeGreaterThan(0);
  });

  it('scales consumable prices by difficulty', () => {
    const cost = (d: 'story' | 'normal' | 'nightmare', id: string): number => {
      const w = freshWorld(12, 7, d);
      const merchant = w.interactables.find((i) => i.kind === 'merchant')!;
      return w.shopStock(merchant.id).find((i) => i.id === id)!.cost;
    };
    expect(cost('story', 'health')).toBe(48);
    expect(cost('nightmare', 'health')).toBe(75);
    expect(cost('normal', 'health')).toBe(60);
  });

  it('reports attune piece deltas without firing the chip', () => {
    const vault = [
      'ember_charm', 'tattered_cloak', 'rusted_edge', 'scavenger_vest', 'ember_core',
      'sun_core', 'iron_helm', 'scout_hood', 'tidecloak', 'ember_drape',
    ];
    const delta = attunePieceDelta(vault, 'sword', undefined, 'ember_charm', 'tattered_cloak');
    expect(typeof delta).toBe('number');
    expect(Number.isFinite(delta)).toBe(true);
    expect(screensSrc).toContain('Set pieces');
  });
});