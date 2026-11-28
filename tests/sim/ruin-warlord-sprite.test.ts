import { describe, expect, it } from 'vitest';
import { enemyDef } from '../../src/sim/content';

describe('Ruin Warlord presentation', () => {
  it('wears its own obsidian armor, not a borrowed sheet', () => {
    // The bestiary promises "obsidian spiked armor"; a dedicated sheet keeps
    // the warlord distinct from both the depth-0 construct and the cinder warden.
    expect(enemyDef('ruin_warlord', true).sprite).toBe('ruinWarlord');
  });
});
