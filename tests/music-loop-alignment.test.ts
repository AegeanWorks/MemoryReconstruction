import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const script = readFileSync(join(__dirname, '../scripts/synthesize_music.py'), 'utf8');

describe('battle loops land on the bar grid', () => {
  it('derives the render length from whole bars before allocating the buffer', () => {
    const helper = script.indexOf('def loop_seconds_for(');
    expect(helper).toBeGreaterThan(-1);
    expect(helper).toBeLessThan(script.indexOf('total = int('));
    expect(script).toContain('max(1, round(seconds / bar_time))');
  });

  it('checks shipped WAV durations against the same helper', () => {
    expect(script).toContain('loop mismatch');
    expect(script).toContain('abs(duration - expected)');
  });
});
