import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MUSIC_TRACKS, trackFor } from '../src/audio/music';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');

describe('the guardian theme escalates', () => {
  it('keeps the original theme on entry and phase one', () => {
    const intro = trackFor('ruins', 'battle', true);
    expect(intro?.id).toBe('boss-ambient');
    expect(trackFor('ruins', 'battle', true, false)?.id).toBe('boss-ambient');
  });

  it('selects a distinct enraged theme at phase two', () => {
    const enraged = trackFor('ruins', 'battle', true, true);
    expect(enraged?.id).toBe('boss-enraged');
    expect(enraged?.mode).toBe('battle');
    expect(MUSIC_TRACKS.find((t) => t.id === 'boss-enraged')).toBeDefined();
  });

  it('switches music when the boss enrages', () => {
    const app = read('../src/app/App.ts');
    expect(app).toContain("case 'bossPhase':");
    const start = app.indexOf("case 'bossPhase':");
    const body = app.slice(start, start + 320);
    expect(body).toContain("playMusic(");
    expect(body).toContain('true');
  });

  it('ships the enraged loop as a WAV', () => {
    expect(readFileSync(join(__dirname, '../assets/music/boss-enraged.wav')).length).toBeGreaterThan(
      1000
    );
  });
});
