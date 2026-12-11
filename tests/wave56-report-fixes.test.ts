import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NO_INPUT } from '../src/sim/entities';
import { createRun } from '../src/sim/run';
import { World } from '../src/sim/world';
import { Tile } from '../src/sim/tiles';
import { refreshStats } from '../src/sim/player';
import * as playerNs from '../src/sim/player';
import { meditationNote } from '../src/ui/Screens';

const DT = 1 / 60;
const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');
const screensSrc = read('src/ui/Screens.ts');
const viewSrc = read('src/view/ActorView.ts');
const hudSrc = read('src/ui/Hud.ts');
const soundSrc = read('src/audio/Sound.ts');
const effectsSrc = read('src/view/Effects.ts');
const rendererSrc = read('src/view/Renderer.ts');
const appSrc = read('src/app/App.ts');
const saveStoreSrc = read('src/save/SaveStore.ts');

const weaponArtCooldown = (
  playerNs as unknown as { WEAPON_ART_COOLDOWN?: Record<string, number> }
).WEAPON_ART_COOLDOWN;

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
const sliceFrom = (src: string, needle: string, len: number): string => {
  const at = src.indexOf(needle);
  return at < 0 ? '' : src.slice(at, at + len);
};

describe('wave56 sales, burn and blast truth', () => {
  it('marks duplicate relic sales as duplicates, not bag-full', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.inventory = [{ uid: 41, defId: 'ember_charm' } as never];
    w.pickups.push({
      id: 99010, kind: 'equipment', x: p.x, y: p.y, amount: 1,
      equipment: { uid: 42, defId: 'ember_charm' }, age: 0, vx: 0, vy: 0,
    } as never);
    let ev: { sold?: number; duplicate?: boolean } | undefined;
    for (let i = 0; i < 30 && !ev; i++) {
      const evs = w.step(NO_INPUT, DT);
      ev = evs.find((e) => e.type === 'equipment') as never;
    }
    expect(ev?.sold).toBeGreaterThan(0);
    expect(ev?.duplicate).toBe(true);
    expect(p.inventory).toHaveLength(1);
    expect(hudSrc).toContain('e.duplicate');
  });

  it('keeps genuine bag-full sales unmarked', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.inventory = Array.from({ length: 20 }, (_, i) => ({
      uid: 100 + i, defId: 'ember_charm', rank: 1,
    })) as never;
    p.equipment.weapon = { uid: 77, defId: 'training_blade' } as never;
    w.pickups.push({
      id: 99011, kind: 'equipment', x: p.x, y: p.y, amount: 1,
      equipment: { uid: 200, defId: 'echo_dagger' }, age: 0, vx: 0, vy: 0,
    } as never);
    let ev: { sold?: number; duplicate?: boolean } | undefined;
    for (let i = 0; i < 30 && !ev; i++) {
      const evs = w.step(NO_INPUT, DT);
      ev = evs.find((e) => e.type === 'equipment') as never;
    }
    expect(ev?.sold).toBeGreaterThan(0);
    expect(ev?.duplicate).toBeFalsy();
  });

  it('emits player hit ticks while burning, with a keyed tone', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.health = 100;
    p.status = { burn: 3, freeze: 0, mud: 0 };
    let hits = 0;
    for (let i = 0; i < 120; i++) {
      const evs = w.step(NO_INPUT, DT);
      hits += evs.filter((e) => e.type === 'hit' && (e as { target?: string }).target === 'player').length;
    }
    expect(hits).toBeGreaterThanOrEqual(1);
    expect(p.health).toBeLessThan(100);
    expect(soundSrc).toContain('playerBurn');
  });

  it('draws post-launch blast and bomb warnings at threat radius', () => {
    const blasts = sliceFrom(viewSrc, 'private drawBlasts', 2600);
    expect(blasts).toContain('zoneThreatRadius(b.radius)');
    expect(blasts).toContain('zoneThreatRadius(MINE_RADIUS)');
    const bombs = sliceFrom(viewSrc, 'private drawBombs', 2200);
    expect(bombs).toContain('zoneThreatRadius(b.radius)');
  });
});

describe('wave56 actor animation truth', () => {
  it('syncs the player attack strip rate to swingDuration', () => {
    const at = viewSrc.indexOf('play(a, anim');
    expect(viewSrc.slice(Math.max(0, at - 900), at + 200)).toContain('attackRate');
    expect(viewSrc.slice(Math.max(0, at - 900), at + 200)).toContain('swingDuration');
  });

  it('idles parked enemies instead of treadmill-walking', () => {
    const at = viewSrc.indexOf('const moving = e.state');
    expect(at).toBeGreaterThan(0);
    const slice = viewSrc.slice(Math.max(0, at - 500), at + 500);
    expect(slice).toContain('stepped');
  });

  it('hides boss and elite regalia during spawn-in', () => {
    const bossAt = viewSrc.indexOf('drawBossAura(e');
    expect(viewSrc.slice(Math.max(0, bossAt - 200), bossAt + 60)).toContain("state !== 'spawning'");
    const eliteAt = viewSrc.indexOf('drawEliteCrown(e');
    expect(viewSrc.slice(Math.max(0, eliteAt - 200), eliteAt + 60)).toContain("state !== 'spawning'");
  });
});

describe('wave56 effects and audio cues', () => {
  it('puffs footstep dust by distance, not a per-frame gate', () => {
    expect(effectsSrc).toContain('stepDistance');
    expect(effectsSrc).not.toContain('moved < 4');
  });

  it('bursts and numbers the mana flask like the health flask', () => {
    expect(effectsSrc).toContain("case 'manaPotion'");
    expect(effectsSrc).toContain('e.restored');
  });

  it('gives blink a launch tone that survives an invalid landing', () => {
    const at = soundSrc.indexOf('ENEMY_ATTACK_AUDIO');
    const slice = soundSrc.slice(at, at + 2600);
    expect(slice).not.toContain("blink: { op: 'none' }");
    expect(slice).toContain('blink');
  });

  it('gates the low-HP red edge on the hurt-flash setting', () => {
    const at = rendererSrc.indexOf('hpRatio < 0.28');
    expect(at).toBeGreaterThan(0);
    const end = rendererSrc.indexOf('hurtFlash > 0', at);
    expect(rendererSrc.slice(at, end)).toContain('screenFlashEnabled');
  });
});

describe('wave56 controls and focus truth', () => {
  it('exports per-stance art cooldowns and derives the controls row', () => {
    expect(weaponArtCooldown).toEqual({ sword: 5, spear: 7, greatsword: 9 });
    expect(screensSrc).not.toContain('7s cooldown');
    expect(screensSrc).toContain('WEAPON_ART_COOLDOWN');
    expect(screensSrc).toContain('frenzy +35%');
  });

  it('focuses a control, not the scroll region, when a screen opens', () => {
    const at = screensSrc.indexOf('Focus the first control');
    expect(at).toBeGreaterThan(0);
    expect(screensSrc.slice(at, at + 1400)).toContain('isRegionPanel');
  });

  it('does not open the bag from pause into live gameplay', () => {
    const at = appSrc.indexOf("action === 'inventory'");
    expect(at).toBeGreaterThan(0);
    expect(appSrc.slice(at, at + 420)).not.toContain("'paused'");
  });

  it('forwards replay difficulty through the first-descent prologue', () => {
    expect(appSrc).toContain('startExpedition(startDepth, replaySeed, difficulty)');
  });

  it('announces a failed abandon save instead of losing the run silently', () => {
    const at = appSrc.indexOf('onAbandon');
    expect(appSrc.slice(at, at + 700)).toContain('screens.notice');
  });
});

describe('wave56 gear and hub copy truth', () => {
  it('shows scaled numbers on the ranked detail card', () => {
    const at = screensSrc.indexOf('function detailCard');
    const slice = screensSrc.slice(at, at + 2600);
    expect(slice).toContain('modSummary(def.mods, reforgeScale(item.rank');
    expect(slice).toContain('(item.rank ?? 0) === 0');
  });

  it('prints dash-recharge chips at two decimals', () => {
    const at = screensSrc.indexOf('function deltaChip');
    expect(screensSrc.slice(at, at + 1600)).toContain('toFixed(2)');
  });

  it('labels bulk junk-sell with its shard total', () => {
    const at = screensSrc.indexOf('const junkButton');
    expect(at).toBeGreaterThan(0);
    expect(screensSrc.slice(at - 600, at + 600)).toContain('relicSellShards');
  });

  it('states the reforge exceptions in the subtitle', () => {
    expect(screensSrc).not.toContain('strengthens every number');
    expect(screensSrc).toContain('penalties stay flat');
  });

  it('notes free boon switching when echoes run low', () => {
    expect(meditationNote(0, 'edge')).not.toContain('You need');
    expect(meditationNote(0, 'edge')).toContain('free');
    expect(meditationNote(0, null)).toContain('You need 20 more echoes');
  });

  it('repairs the garbled favour pause sentence', () => {
    expect(screensSrc).not.toContain('stack while the favour is held');
    expect(screensSrc).toContain('while the favour is held your permanent full-trust stack pauses');
  });

  it('notes free boon switching when echoes run low', () => {
    expect(screensSrc).toContain('switching the boon you hold is free');
    expect(screensSrc).toContain("rowActionLabel('Switch', option.name, 'free')");
  });
});

describe('wave56 save-slot guard', () => {
  it('refuses deletion of newer-version slots in the store', () => {
    expect(saveStoreSrc).toContain('isNewerSlot(slot)');
    const at = appSrc.indexOf('deleteSlot(slot)');
    expect(appSrc.slice(Math.max(0, at - 300), at + 300)).toContain('could not be deleted');
  });
});