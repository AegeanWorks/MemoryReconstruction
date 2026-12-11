import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NO_INPUT } from '../src/sim/entities';
import { createRun } from '../src/sim/run';
import { World } from '../src/sim/world';
import { generateFloor } from '../src/sim/dungeon';
import { floorSeed } from '../src/sim/rng';
import { floorPlan, enemyDef } from '../src/sim/content';
import { Tile } from '../src/sim/tiles';
import { refreshStats } from '../src/sim/player';
import * as playerNs from '../src/sim/player';
import { buildingById, restorationDecor } from '../src/sim/sanctuary';

const DT = 1 / 60;
const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');
const screensSrc = read('src/ui/Screens.ts');
const viewSrc = read('src/view/ActorView.ts');
const effectsSrc = read('src/view/Effects.ts');
const cssSrc = read('src/ui/ui.css');
const worldSrc = read('src/sim/world.ts');
const eventsSrc = read('src/sim/events.ts');
const rendererSrc = read('src/view/Renderer.ts');
const levelSrc = read('src/view/LevelView.ts');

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
function ruleBody(css: string, selector: string): string {
  const at = css.indexOf(selector);
  if (at < 0) return '';
  const brace = css.indexOf('{', at);
  const end = css.indexOf('}', brace);
  return css.slice(brace, end);
}
const pastel = (hex: number): [number, number, number] => {
  const ch = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
  return ch.map((c) => Math.round(c + (255 - c) * 0.35)) as [number, number, number];
};

describe('wave57 style data truth', () => {
  it('separates rime_duelist from frost_stalker by pastel tint', () => {
    const a = pastel(enemyDef('rime_duelist').tint ?? 0xffffff);
    const b = pastel(enemyDef('frost_stalker').tint ?? 0xffffff);
    const diff = Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
    expect(diff).toBeGreaterThanOrEqual(20);
  });

  it('exports per-stance art cooldowns and derives the controls row', () => {
    expect(weaponArtCooldown).toEqual({ sword: 5, spear: 7, greatsword: 9 });
    expect(screensSrc).not.toContain('7s cooldown');
    expect(screensSrc).toContain('WEAPON_ART_COOLDOWN');
    expect(screensSrc).toContain('frenzy +35%');
  });

  it('places sanctuary restoration extras on free tiles', () => {
    const smith = buildingById('smith')!;
    expect(restorationDecor(smith, 1).map((d) => d.prop)).toContain('furn_banner');
    expect(restorationDecor(smith, 2).filter((d) => d.prop === 'furn_candle')).toHaveLength(2);
    const keeper = buildingById('hearthkeeper')!;
    expect(restorationDecor(keeper, 2).map((d) => d.prop)).toContain('furn_rug');
  });

  it('fires bossIntro when the boss actually spawns', () => {
    const run = createRun(11, []);
    run.depth = 5;
    const w = new World(run);
    let introStep = -1;
    let spawnStep = -1;
    for (let f = 0; f < 200; f++) {
      const evs = w.step(NO_INPUT, DT);
      if (introStep < 0 && evs.some((e) => e.type === 'bossIntro')) introStep = f;
      if (spawnStep < 0 && w.enemies.some((e) => e.isBoss)) spawnStep = f;
      if (introStep >= 0 && spawnStep >= 0) break;
    }
    expect(introStep).toBeGreaterThanOrEqual(0);
    expect(spawnStep).toBe(introStep);
  });
});

describe('wave57 dungeon deco order', () => {
  it('decorates restored vault floors', () => {
    let vaultDeco = 0;
    let vaultTiles = 0;
    for (const depth of [2, 6, 10]) {
      const plan = floorPlan(depth);
      for (let s = 1; s <= 12; s++) {
        const f = generateFloor(floorSeed(s * 104729, depth), depth, {
          roomCount: plan.roomCount, layout: plan.layout, bossOnly: plan.bossOnly, finale: plan.finale,
        });
        const vault = f.rooms.find((r) => r.kind === 'vault');
        if (!vault) continue;
        for (let y = vault.y; y < vault.y + vault.h; y++)
          for (let x = vault.x; x < vault.x + vault.w; x++) {
            vaultTiles++;
            const deco = f.grid.deco[f.grid.index(x, y)] as unknown as number;
            if (deco !== 0 && deco !== undefined) vaultDeco++;
          }
      }
    }
    expect(vaultTiles).toBeGreaterThan(0);
    expect(vaultDeco).toBeGreaterThan(0);
  });
});

describe('wave57 doT and allegiance grammar', () => {
  it('flags player burn ticks as dot hits', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    p.health = 100;
    p.status = { burn: 3, freeze: 0, mud: 0 };
    let dotHits = 0;
    for (let i = 0; i < 120; i++) {
      const evs = w.step(NO_INPUT, DT);
      dotHits += evs.filter(
        (e) => e.type === 'hit' && (e as { target?: string }).target === 'player' && (e as { dot?: boolean }).dot === true
      ).length;
    }
    expect(dotHits).toBeGreaterThanOrEqual(1);
    expect(effectsSrc).toContain('e.dot');
  });

  it('flags enemy burn ticks as dot hits', () => {
    const w = freshWorld();
    const c = clearedCentre(w);
    w.hazards.length = 0;
    const p = w.player;
    p.x = c.x;
    p.y = c.y;
    const e = w.spawnEnemy('scavenger', p.x + 200, p.y, -1);
    e.status = { burn: 3, freeze: 0, mud: 0 };
    let dotHits = 0;
    for (let i = 0; i < 120; i++) {
      const evs = w.step(NO_INPUT, DT);
      dotHits += evs.filter(
        (x) => x.type === 'hit' && (x as { target?: string }).target === 'enemy' && (x as { dot?: boolean }).dot === true
      ).length;
    }
    expect(dotHits).toBeGreaterThanOrEqual(1);
  });

  it('marks incoming-wave shockwaves as alerts', () => {
    expect(eventsSrc).toContain('alert?: boolean');
    expect(worldSrc).toContain('alert: true');
    expect(effectsSrc).toContain('e.alert');
  });

  it('shares one explosion orange across blast, bomb and barrel', () => {
    const slice = sliceFrom(effectsSrc, 'bombExploded', 1400);
    expect(slice).toContain('EXPLOSION');
    expect(slice).not.toContain('0xffa060');
    expect(slice).not.toContain('0xffb070');
    expect(slice).not.toContain('0xffb060');
  });

  it('colours interact bursts by kind family', () => {
    const slice = sliceFrom(effectsSrc, "case 'interact'", 500);
    expect(slice).toContain('e.kind');
  });

  it('aligns boss-phase bursts with the aura ramp', () => {
    const slice = sliceFrom(effectsSrc, "case 'bossPhase'", 700);
    expect(slice).toContain('0xff7a3a');
    expect(slice).toContain('0xff3b3b');
  });

  it('gives player slashes a per-step life from weapon durations', () => {
    const slice = sliceFrom(effectsSrc, "case 'swing'", 900);
    expect(slice).toContain('weaponDef');
    expect(slice).toContain('steps[');
  });
});

describe('wave57 motion cadence', () => {
  it('rates walks from measured displacement', () => {
    const at = viewSrc.indexOf('const moving = e.state');
    expect(at).toBeGreaterThan(0);
    expect(viewSrc.slice(Math.max(0, at - 400), at + 900)).toContain('* 60');
    const swingAt = viewSrc.indexOf('attackRate');
    expect(viewSrc.slice(Math.max(0, swingAt - 200), swingAt + 1200)).toContain('walkRateFor');
  });

  it('pauses strip clocks while the sim is frozen', () => {
    const w = freshWorld();
    w.hitstop(0.25);
    expect((w as unknown as { frozen?: boolean }).frozen).toBe(true);
    expect(viewSrc).toContain('world.frozen');
    expect(viewSrc).toContain('.stop()');
  });

  it('syncs enemy attack strips to the frozen windup total', () => {
    const at = viewSrc.indexOf('const moving = e.state');
    expect(viewSrc.slice(Math.max(0, at - 200), at + 1600)).toContain('windupTotal');
  });

  it('syncs the dash strip into the dash duration', () => {
    const at = viewSrc.indexOf('attackRate');
    expect(viewSrc.slice(Math.max(0, at - 200), at + 1400)).toContain('dashAnim');
    expect(viewSrc.slice(Math.max(0, at - 200), at + 1400)).toContain('0.17');
  });

  it('gates the death topple on reduced motion', () => {
    const at = viewSrc.indexOf('this.deathFall > 0');
    expect(viewSrc.slice(Math.max(0, at - 100), at + 600)).toContain('prefersReducedMotion');
  });
});

describe('wave57 actor and dressing warnings', () => {
  it('keeps post-launch mine warnings at threat radius', () => {
    const slice = sliceFrom(viewSrc, 'private drawBlasts', 2600);
    expect(slice).toContain('zoneThreatRadius(MINE_RADIUS)');
    expect(slice).toContain('zoneThreatRadius(b.radius)');
  });

  it('thins the fast enemy bolt sprite by speed', () => {
    const slice = sliceFrom(viewSrc, 'private syncProjectiles', 3400);
    expect(slice).toContain('thin');
  });

  it('excludes interactable and hazard tiles from dressing props', () => {
    expect(rendererSrc).toContain('blockedTiles');
    expect(levelSrc).toContain('blockedTiles');
  });
});

describe('wave57 ui visual system', () => {
  it('gives HUD status chips a pill outline', () => {
    for (const sel of ['.chip.stalked', '.chip.rage', '.chip.status'])
      expect(ruleBody(cssSrc, sel), sel).toContain('border-radius: 999px');
  });

  it('mirrors restoration and aspect hover on focus-within', () => {
    expect(cssSrc).toContain('.restoration:focus-within');
    expect(cssSrc).toContain('.aspect-card:focus-within');
  });

  it('renders memory pips as diamonds', () => {
    expect(ruleBody(cssSrc, '.memory-pips .pip')).toContain('border-radius: 2px');
  });

  it('aligns the dialogue card with the panel tier', () => {
    const body = ruleBody(cssSrc, '.dialogue-card');
    expect(body).toContain('border-radius: 12px');
    expect(body).toContain('min(640px');
  });

  it('snaps fractional font sizes onto the integer scale', () => {
    expect(cssSrc).not.toMatch(/font-size: \d+\.5px/);
  });

  it('tokenises repeated pale gold and common rarity, shares the HP gradient', () => {
    const rootEnd = cssSrc.indexOf('}', cssSrc.indexOf(':root'));
    const root = cssSrc.slice(0, rootEnd);
    const rest = cssSrc.slice(rootEnd);
    expect(root).toContain('--gold-pale: #fff3cf');
    expect(rest).not.toContain('#8fa6b8');
    expect(ruleBody(cssSrc, '.boss-bar .bar-fill')).toContain('#e2293f');
  });
});