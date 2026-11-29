import { describe, expect, it } from 'vitest';
import atlasJson from '../src/data/sprite_atlas.json';
import { enemyDef, guardianIds } from '../src/sim/content';

const atlas = new Set(
  Object.keys((atlasJson as { enemies: Record<string, unknown> }).enemies)
);

describe('every guardian wears its own model', () => {
  it('never makes two section bosses share a sprite sheet', () => {
    const seen = new Map<string, string>();
    for (const id of guardianIds()) {
      const sprite = enemyDef(id).sprite;
      expect(seen.get(sprite), `${id} borrows ${sprite} from ${seen.get(sprite)}`).toBeUndefined();
      seen.set(sprite, id);
    }
    expect(seen.size).toBe(guardianIds().length);
  });

  it('resolves every boss sheet in the atlas, except the mirror', () => {
    for (const id of guardianIds()) {
      const sprite = enemyDef(id).sprite;
      if (sprite === 'mirror') continue;
      expect(atlas.has(sprite), `${id} -> ${sprite}`).toBe(true);
    }
  });
  it('wears the dedicated sheet when one was authored for the enemy', () => {
    expect(enemyDef('forgotten', true).sprite).toBe('forgotten');
    expect(atlas.has('forgotten')).toBe(true);
  });
});