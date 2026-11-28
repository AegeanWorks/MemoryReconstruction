import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { rushMinutesLeft } from '../src/sim/quests';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const hud = read('../src/ui/Hud.ts');
const map = read('../src/ui/Minimap.ts');
const css = read('../src/ui/ui.css');
const app = read('../src/app/App.ts');
const contentSrc = read('../src/sim/content.ts');
const quests = read('../src/sim/quests.ts');

describe('HUD and map from the swarm audit', () => {
  it('drops keyboard tokens on touch layouts', () => {
    const kit = hud.slice(hud.indexOf('this.kit,'), hud.indexOf('this.kit,') + 500);
    expect(kit).toContain('this.touch');
    expect(hud).toContain("this.touch ? '' : '[E]  '");
  });

  it('only advertises marker legend entries the map can actually draw', () => {
    const hint = map.slice(map.indexOf('export function minimapMarkerHint'), map.indexOf('function knownRooms'));
    expect(hint).toContain('known.has(room.id)');
    expect(hint).toContain('world.floor.rooms.find');
  });

  it('does not shrink the map caption with the canvas', () => {
    const block = css.slice(css.indexOf('@media (max-width: 1120px)'), css.indexOf('@media (max-width: 1120px)') + 400);
    expect(block).not.toContain('transform: scale(');
    const coarse = css.slice(css.indexOf('@media (pointer: coarse) and (max-height: 460px)'), css.indexOf('@media (pointer: coarse) and (max-height: 460px)') + 300);
    expect(coarse).not.toContain('transform: scale(');
  });
});

describe('quest progress from the swarm audit', () => {
  it('mixes live run counters into the quest snapshot', () => {
    const snapshot = app.slice(app.indexOf('private questSnapshotNow()'), app.indexOf('private questTrackerText()'));
    expect(snapshot).toContain('this.world.run');
    expect(snapshot).toContain('const stats = run?.stats');
    expect(snapshot).toContain('stats?.kills');
    expect(snapshot).toContain('stats.eliteKills');
    expect(snapshot).toContain('stats?.bossKills');
  });

  it('includes echo-arena appearances in a species habitat list', () => {
    const habitats = contentSrc.slice(contentSrc.indexOf('export function enemyHabitats'), contentSrc.indexOf('export interface BestiaryDetail'));
    expect(habitats).toContain('arenaBossFor(depth)');
  });

  it('never promises a rush bonus from a future timestamp', () => {
    expect(rushMinutesLeft(Date.now() + 600000, Date.now())).toBe(0);
    expect(quests).toContain('now < acceptedAt');
  });
});
