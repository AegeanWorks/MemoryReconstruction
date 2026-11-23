import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { flowMilestone } from '../../src/sim/feats';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const effects = read('../../src/view/Effects.ts');
const sound = read('../../src/audio/Sound.ts');

describe('resonance cues share the announcer milestones', () => {
  it('only has milestones at 5 and 10', () => {
    expect([3, 5, 6, 10].map(flowMilestone)).toEqual([
      undefined,
      'Flow quickens — x5',
      undefined,
      'The deep notices — flow x10',
    ]);
  });

  it('gates the view ring on the shared helper', () => {
    expect(effects).toContain("import { flowMilestone } from '../sim/feats'");
    const start = effects.indexOf("case 'resonance':");
    const body = effects.slice(start, start + 240);
    expect(body).toContain('flowMilestone(e.count)');
    expect(body).not.toContain('e.count === 3');
    expect(body).not.toContain('e.count === 6');
  });

  it('gates the audio sting on the shared helper', () => {
    expect(sound).toContain("import { flowMilestone } from '../sim/feats'");
    const start = sound.indexOf("case 'resonance':");
    const body = sound.slice(start, start + 240);
    expect(body).toContain('flowMilestone(e.count)');
    expect(body).not.toContain('e.count === 3');
    expect(body).not.toContain('e.count === 6');
  });
});
