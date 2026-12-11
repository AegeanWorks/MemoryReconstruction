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
import { createExpedition, echoBreakdown, startingKitPlan, type SanctuaryProgress } from '../src/sim/hub';
import { EQUIPMENT } from '../src/sim/equipment';
import { refreshStats } from '../src/sim/player';
import { applyTribute, giftPoolIds } from '../src/sim/quests';
import type { HubStationId } from '../src/sim/sanctuary';

// @ts-expect-error -- hub station art must cover all eight ids
const _incompleteArt: Record<HubStationId, string> = { restoration: 'hearth' };
void _incompleteArt;
// @ts-expect-error -- hub station actions must cover all eight ids
const _incompleteActions: Record<HubStationId, () => void> = { training: () => {} };
void _incompleteActions;

const DT = 1 / 60;
const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');
const worldSrc = read('src/sim/world.ts');
const appSrc = read('src/app/App.ts');
const viewSrc = read('src/view/ActorView.ts');
const hubSrc = read('src/sim/hub.ts');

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
/** A world with one stagger-pinned dummy at +60px and a committed sword swing. */
function swingDamage(toggle: boolean): number {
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
  if (toggle) p.rage = 'frenzy';
  for (let i = 0; i < 40 && e.health >= 500; i++) {
    e.x = p.x + 40;
    e.y = p.y;
    w.step({ ...NO_INPUT, aimX: p.x + 200, aimY: p.y }, DT);
  }
  return 500 - e.health;
}

describe('wave53 commit snapshots and movement truth', () => {
  it('does not upgrade a committed swing by toggling rage mid-swing', () => {
    const base = swingDamage(false);
    const toggled = swingDamage(true);
    expect(base).toBeGreaterThan(0);
    expect(toggled).toBe(base);
  });

  it('does not upgrade a bolt already in flight', () => {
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
      const e = w.spawnEnemy('scavenger', p.x + 200, p.y, -1);
      e.state = 'stagger';
      e.stateTime = 9999;
      e.health = e.maxHealth = 500;
      w.step({ ...NO_INPUT, bolt: true, aimX: p.x + 220, aimY: p.y }, DT);
      if (toggle) p.rage = 'frenzy';
      for (let i = 0; i < 60 && e.health >= 500; i++) {
        e.x = p.x + 200;
        e.y = p.y;
        w.step(NO_INPUT, DT);
      }
      return 500 - e.health;
    };
    const base = drop(false);
    expect(base).toBeGreaterThan(0);
    expect(drop(true)).toBe(base);
  });

  it('slows a dash for frozen and mudded walkers', () => {
    const dashDistance = (frozen: boolean): number => {
      const w = freshWorld();
      const c = clearedCentre(w);
      w.hazards.length = 0;
      const p = w.player;
      p.x = c.x;
      p.y = c.y;
      p.dashCharges = 2;
      if (frozen) p.status = { burn: 0, freeze: 2, mud: 0 };
      const from = { x: p.x, y: p.y };
      w.step({ ...NO_INPUT, dash: true, moveX: 1, aimX: p.x + 200, aimY: p.y }, DT);
      while (p.dashTime > 0) w.step({ ...NO_INPUT, aimX: p.x + 200, aimY: p.y }, DT);
      return Math.hypot(p.x - from.x, p.y - from.y);
    };
    const clean = dashDistance(false);
    const frozen = dashDistance(true);
    expect(clean).toBeGreaterThan(80);
    expect(frozen).toBeLessThan(clean * 0.6);
  });

  it('grants spear-art i-frames only when the pierce travels', () => {
    const artGuard = (walled: boolean): number => {
      const w = freshWorld();
      const c = clearedCentre(w);
      w.hazards.length = 0;
      const p = w.player;
      p.x = c.x;
      p.y = c.y;
      p.weapon = 'spear';
      p.artCooldown = 0;
      p.invulnerable = 0;
      p.guardTime = 0;
      if (walled) {
        const tx = Math.floor((p.x + 12) / 32);
        for (let y = 0; y < w.grid.height; y++) w.grid.set(tx, y, Tile.Wall);
      }
      w.step({ ...NO_INPUT, art: true, aimX: p.x + 200, aimY: p.y }, DT);
      return p.invulnerable;
    };
    expect(artGuard(false)).toBeGreaterThan(0);
    expect(artGuard(true)).toBe(0);
  });

  it('holds an interact tap made just out of reach', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    const chest = {
      id: 61, kind: 'chest' as const, x: p.x + 50, y: p.y, roomId: 0,
      cost: 0, used: false,
    };
    w.interactables.push(chest as never);
    w.step({ ...NO_INPUT, interact: true }, DT);
    for (let i = 0; i < 20 && !chest.used; i++) {
      w.step({ ...NO_INPUT, moveX: 1, aimX: p.x + 200, aimY: p.y }, DT);
    }
    expect(chest.used).toBe(true);
  });

  it('consumes a cache arm tap without double-firing the break', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    const cache: any = {
      id: 62, kind: 'cache', x: p.x, y: p.y, roomId: 0, cost: 0, used: false, armed: false,
    };
    w.interactables.push(cache);
    w.step({ ...NO_INPUT, interact: true }, DT);
    expect(cache.armed).toBe(true);
    expect(cache.used).toBe(false);
    for (let i = 0; i < 30; i++) w.step(NO_INPUT, DT);
    expect(cache.used).toBe(false);
  });
});

describe('wave53 dispatch and Esc hardening', () => {
  it('requires typed station ids at the event boundary', () => {
    expect(appSrc).toContain('showStationProp(id: StationId)');
    expect(appSrc).toContain('isStationId(e.id)');
    expect(worldSrc).toContain('WARNED_STATIONS');
    expect(viewSrc).toContain('DISPATCH_ART: Record<StationId, string>');
    expect(viewSrc).not.toContain('RESTORATION_ART');
  });

  it('clears stale backs in overlay openers and routes Back buttons through the hook', () => {
    const inv = appSrc.indexOf('private showInventory');
    expect(appSrc.slice(inv, inv + 400)).toContain('screenBack = undefined');
    const pro = appSrc.indexOf('private showPrologue');
    expect(appSrc.slice(pro, pro + 700)).toContain('this.click(wrapped)');
    const saves = appSrc.indexOf('private showSaves');
    expect(appSrc.slice(saves, saves + 2200)).toContain('this.click(wrapped)');
  });

  it('refines sweep jamb capsules and fills combo sectors per centre', () => {
    const sweep = viewSrc.slice(viewSrc.indexOf("case 'sweep'"), viewSrc.indexOf("case 'sweep'") + 3600);
    expect(sweep).toContain('k < 8');
    expect(sweep).toContain('2 * cap');
    const combo = viewSrc.slice(viewSrc.indexOf("case 'combo'"), viewSrc.indexOf("case 'combo'") + 2200);
    expect(combo).toContain('a - 1, a + 1');
  });
});

describe('wave53 owner decisions', () => {
  it('earns the shard echo cap back over ten restored floors', () => {
    const run = (shards: number, floors: number) => {
      const r = createRun(1, []);
      r.player.shards = shards;
      r.stats.floorsRestored = floors;
      return r;
    };
    const shardPart = (shards: number, floors: number) =>
      echoBreakdown(run(shards, floors), false).parts.find((p) => p.label === 'Shards')?.value ?? 0;
    expect(shardPart(5000, 0)).toBe(0);
    expect(shardPart(5000, 1)).toBe(30);
    expect(shardPart(5000, 10)).toBe(300);
    expect(shardPart(5000, 27)).toBe(300);
    expect(hubSrc).toContain('ten restored floors');
  });

  it('keeps four spare dead ends on the first floor', () => {
    const plan = floorPlan(1);
    let below = 0;
    let expanded = 0;
    let colosseums = 0;
    for (let s = 1; s <= 200; s++) {
      const f = generateFloor(floorSeed(s * 104729, 1), 1, {
        roomCount: plan.roomCount, layout: plan.layout, bossOnly: plan.bossOnly, finale: plan.finale,
      });
      const dead = f.rooms.filter((r) => r.id !== f.startRoom && r.doors.length === 1).length;
      if (dead < 4) below++;
      const colo = f.rooms.find((r) => r.kind === 'colosseum');
      if (colo) {
        colosseums++;
        if (colo.w >= 30) expanded++;
      }
    }
    expect(below / 200).toBeLessThanOrEqual(0.01);
    expect(expanded / colosseums).toBeGreaterThanOrEqual(0.95);
  }, 300000);

  it('pins the last-gift race: shared vault and trust, order decides the flag', () => {
    const vault = giftPoolIds().filter((id) => id !== 'scavenger_vest');
    const base = {
      echoes: 10000,
      vault: [...vault],
      trust: { archivist: 2, smith: 2 },
      trustGifted: [] as string[],
      quests: { claimed: [] as string[] },
    };
    const first = applyTribute(base as never, 'archivist')!;
    const second = applyTribute(
      { ...base, vault: [...first.vault], trust: { ...base.trust, archivist: 3 }, trustGifted: [...first.trustGifted] } as never,
      'smith'
    )!;
    const reverseFirst = applyTribute(base as never, 'smith')!;
    const reverseSecond = applyTribute(
      { ...base, vault: [...reverseFirst.vault], trust: { ...base.trust, smith: 3 }, trustGifted: [...reverseFirst.trustGifted] } as never,
      'archivist'
    )!;
    expect([...second.vault].sort()).toEqual([...reverseSecond.vault].sort());
    expect(second.trust).toEqual(reverseSecond.trust);
    expect(second.echoes).toBe(reverseSecond.echoes);
    expect(second.gift).toBeUndefined();
    expect(reverseSecond.gift).toBeUndefined();
    expect(first.gift).toBe('scavenger_vest');
    expect(reverseFirst.gift).toBe('scavenger_vest');
    expect(first.trustGifted).toEqual(['archivist']);
    expect(reverseFirst.trustGifted).toEqual(['smith']);
  });
});
describe('wave53 remaining pins', () => {
  it('installs exactly the starting kit the plan previews', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const vault = EQUIPMENT.filter((_, i) => (i * 7 + seed) % 3 !== 0)
        .map((d) => d.id)
        .slice(0, 10);
      const prog = {
        echoes: 0,
        restorations: {},
        checkpoint: 0,
        vault,
        startingWeapon: 'sword' as const,
      };
      const run = createExpedition(seed, [], 0, prog as never);
      const plan = startingKitPlan(vault, {
        weapon: 'sword',
        relicRanks: {},
        attunedRelic: null,
      });
      const planned = Object.entries(plan.worn)
        .filter(([, id]) => !!id)
        .map(([slot, id]) => `${slot}:${id}`)
        .sort();
      const installed = Object.entries(run.player.equipment)
        .filter(([, item]) => !!item)
        .map(([slot, item]) => `${slot}:${item!.defId}`)
        .sort();
      expect(installed, `seed ${seed}`).toEqual(planned);
    }
  });

  it('sells exactly the relic the merchant previewed', () => {
    let checked = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const w = freshWorld(0, seed);
      const merchant = w.interactables.find((i) => i.kind === 'merchant');
      if (!merchant) continue;
      w.player.shards = 9999;
      const preview = w.merchantRelicPreview();
      expect(preview, `seed ${seed}`).not.toBeNull();
      expect(w.buyFromShop(merchant.id, 'relic')).toBe(true);
      const drop = [...w.pickups].reverse().find((p) => p.kind === 'equipment');
      expect(drop?.equipment?.defId, `seed ${seed}`).toBe(preview!.id);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('refreshes stats when the Training Yard changes the stance', () => {
    const at = appSrc.indexOf('private showTraining');
    expect(appSrc.slice(at, at + 1400)).toContain('refreshStats(this.world.player)');
  });

  it('keeps the other expansion locks at their measured bands', () => {
    const share = (depth: number, n: number): number => {
      const plan = floorPlan(depth);
      let rooms = 0;
      let expanded = 0;
      for (let s = 1; s <= n; s++) {
        const f = generateFloor(floorSeed(s * 104729, depth), depth, {
          roomCount: plan.roomCount, layout: plan.layout, bossOnly: plan.bossOnly, finale: plan.finale,
        });
        const colo = f.rooms.find((r) => r.kind === 'colosseum');
        if (!colo) continue;
        rooms++;
        if (colo.w >= 30) expanded++;
      }
      return rooms > 0 ? expanded / rooms : 0;
    };
    // Measured at HEAD: d3 95.5%, d4 95.5%, d12 97.0%, d23 94.5% (200 seeds).
    expect(share(3, 200)).toBeGreaterThanOrEqual(0.94);
    expect(share(23, 200)).toBeGreaterThanOrEqual(0.94);
    expect(share(12, 200)).toBeGreaterThanOrEqual(0.96);
    expect(share(4, 200)).toBeGreaterThanOrEqual(0.94);
  }, 300000);
});