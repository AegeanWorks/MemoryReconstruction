import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dashTrainingNote } from '../src/ui/Screens';
import { DASH_TRAINING_COSTS } from '../src/sim/hub';
import { defaultMeta } from '../src/save/SaveStore';

const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');

function banked(echoes: number, tier = 0) {
  const meta = defaultMeta();
  meta.echoes = echoes;
  meta.dashReach = tier;
  return meta;
}

describe('the Training Yard dash note', () => {
  it('stays quiet when the next tier can be afforded', () => {
    expect(dashTrainingNote(banked(DASH_TRAINING_COSTS[0]))).toBeNull();
    expect(dashTrainingNote(banked(9999))).toBeNull();
  });

  it('names exactly how many more echoes the next tier needs', () => {
    // A disabled "150 echoes" button alone left a short purse guessing.
    expect(dashTrainingNote(banked(40))).toBe(
      `You need ${DASH_TRAINING_COSTS[0] - 40} more echoes to train the next tier.`
    );
    expect(dashTrainingNote(banked(0, 1))).toBe(
      `You need ${DASH_TRAINING_COSTS[1]} more echoes to train the next tier.`
    );
  });

  it('says nothing once both tiers are learned, even with an empty purse', () => {
    expect(dashTrainingNote(banked(0, 2))).toBeNull();
  });

  it('never prices a tier the player already owns', () => {
    const note = dashTrainingNote(banked(0, 1))!;
    expect(note).toContain(String(DASH_TRAINING_COSTS[1]));
    expect(note).not.toContain(`${DASH_TRAINING_COSTS[1] + 1} more`);
  });

  it('is superseded: the Training Yard sells no dash training any more', () => {
    // Wave 36: dash reach moved to the Long Stride skill card inside a run,
    // so the Training Yard must not render the old purchase note at all.
    const start = screens.indexOf('export function trainingScreen');
    const slice = screens.slice(start, screens.indexOf('MEDITATION_ART', start));
    expect(slice).not.toContain('dashTrainingNote(');
    expect(slice).not.toContain('dash-training');
    expect(slice).toContain('Long Stride');
  });
});
