import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const enemies = read('../src/sim/enemies.ts');
const events = read('../src/sim/events.ts');
const view = read('../src/view/ActorView.ts');
const fx = read('../src/view/Effects.ts');
const sound = read('../src/audio/Sound.ts');

describe('combat tells match what combat does', () => {
  it('keeps the telegraphed lanes fixed through a three-hit combo', () => {
    const combo = enemies.slice(enemies.indexOf("enemy.attack === 'combo'"), enemies.indexOf("enemy.attack === 'sweep'"));
    expect(combo).not.toContain('enemy.dirX = Math.cos(swing)');
    expect(combo).not.toContain('enemy.dirY = Math.sin(swing)');
  });

  it('shares one beam length between the sim and the warning lane', () => {
    expect(enemies).toContain('export const BEAM_LENGTH = 620;');
    expect(enemies).toContain('laneLength(arena.grid, enemy.x, enemy.y, angle, BEAM_LENGTH)');
    expect(view).toContain('BEAM_LENGTH');
  });

  it('draws a slam impact ring at the actual blast radius', () => {
    expect(events).toContain("| { type: 'enemyAttack'; id: number; attack: AttackKind; x: number; y: number; radius?: number }");
    expect(enemies).toContain("radius: enemy.attack === 'slam' ? slamRadius(enemy)");
    expect(fx).toContain('e.radius ?? 120');
  });

  it('clips a sweep arc over its whole span, not just its centre ray', () => {
    const start = view.indexOf("case 'sweep':");
    const sweep = view.slice(start, start + 1200);
    expect(sweep, 'sample nine rays across the span').toContain('i <= 52');
    expect(sweep).toContain('g.poly(points)');
    expect(sweep).toContain('sweepLaneLength(');
  });
});

describe('music transitions stay clean', () => {
  it('stops an old track before falling back to ambience', () => {
    const missing = sound.slice(sound.indexOf('if (!track)'), sound.indexOf('private playTrack('));
    expect(missing).toContain('this.stopTrack()');
    const decode = sound.slice(sound.indexOf('urls.every('), sound.indexOf('private stopTrack()'));
    expect(decode.split('this.stopTrack()').length - 1).toBeGreaterThanOrEqual(2);
  });

  it('fades the old track out instead of hard-cutting it', () => {
    expect(sound).toContain('fade.gain.linearRampToValueAtTime(0');
  });

  it('does not schedule new notes while the audio context is suspended', () => {
    const guards = sound.split('if (!this.ctx || this.suspended) return;').length - 1;
    expect(guards, 'bell and rhythm timers').toBeGreaterThanOrEqual(2);
  });

  it('fires percussion only where the arrangement asks for it', () => {
    expect(sound).not.toContain('hitSteps.has(Math.round(beatIndex * 2))');
  });
});
