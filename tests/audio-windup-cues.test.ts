import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const sound = readFileSync(join(__dirname, '../src/audio/Sound.ts'), 'utf8');

const ATTACKS = [
  'strike',
  'lunge',
  'slam',
  'shot',
  'spread',
  'ring',
  'charge',
  'volley',
  'summon',
  'beam',
  'mortar',
  'mines',
  'spiral',
  'blink',
  'bomb',
  'swarm',
  'hook',
  'quake',
  'fan',
  'sweep',
  'wall',
  'pillars',
  'combo',
  'dashStrike',
  'bolt',
];

function windupBlock(): string {
  const start = sound.indexOf('export const WINDUP_AUDIO');
  expect(start).toBeGreaterThanOrEqual(0);
  return sound.slice(start, sound.indexOf('\n};', start));
}

describe('enemy windup audio', () => {
  it('has an exhaustive cue table for every attack kind', () => {
    const block = windupBlock();
    for (const attack of ATTACKS) {
      expect(block, `missing windup cue for ${attack}`).toContain(`${attack}:`);
    }
  });

  it('gives melee, beam and area tells different frequency shapes', () => {
    const block = windupBlock();
    const combos = [...block.matchAll(/from:\s*(\d+),\s*to:\s*(\d+)/g)].map(
      (m) => `${m[1]}-${m[2]}`
    );
    expect(new Set(combos).size).toBeGreaterThan(3);
  });

  it('is looked up by the event attack kind, keeping the shared throttle', () => {
    const start = sound.indexOf("case 'enemyWindup':");
    const body = sound.slice(start, start + 260);
    expect(body).toContain('WINDUP_AUDIO[e.attack]');
    expect(body).toContain("'windup'");
  });
});
