import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REFORGE_MAX } from '../src/sim/equipment';
import { DASH_TRAINING_COSTS } from '../src/sim/hub';
import { MAX_TRUST, trustLevel } from '../src/sim/quests';

const store = readFileSync(join(__dirname, '../src/save/SaveStore.ts'), 'utf8');

describe('save caps come from the sim', () => {
  it('keeps the same numeric caps as the hand-written schema', () => {
    expect(DASH_TRAINING_COSTS).toHaveLength(2);
    expect(REFORGE_MAX).toBe(5);
    expect(MAX_TRUST).toBe(3);
  });

  it('derives the meta schema caps from those constants', () => {
    expect(store).toContain('DASH_TRAINING_COSTS.length');
    expect(store).toContain('REFORGE_MAX');
    expect(store).toContain('MAX_TRUST');
    // The one literal cap left is the bounty road index (0..2), not a sim cap.
    expect(store.match(/\.max\(2\)/g)).toHaveLength(1);
    expect(store).not.toContain('.max(3)');
  });

  it('uses the shared trust cap in the sim', () => {
    expect(trustLevel({ trust: { smith: 99 } }, 'smith')).toBe(MAX_TRUST);
  });
});
