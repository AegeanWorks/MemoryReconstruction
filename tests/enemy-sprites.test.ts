import { describe, expect, it } from 'vitest';
import atlasJson from '../src/data/sprite_atlas.json';
import { allEnemyIds, enemyDef, guardianIds } from '../src/sim/content';

const atlas = new Set(
  Object.keys((atlasJson as { enemies: Record<string, unknown> }).enemies)
);

/**
 * `mirror` is not an atlas entry: ActorView builds the hollow self and the
 * Waking Mirror from the player's own stance sheet.
 */
const isSheetBacked = (sprite: string): boolean => sprite === 'mirror';

describe('every enemy resolves to a sprite the atlas actually holds', () => {
  it('maps every species to an atlas entry', () => {
    // ActorView falls back to the scavenger sheet when a sprite key is missing
    // (`sprites.enemies[e.def.sprite] ?? sprites.enemies.scavenger`), so an
    // unmapped enemy renders as the wrong creature in silence. toEnemyDef
    // resolves the key as SPRITE_KEYS[id] ?? id, and the atlas is camelCase, so
    // a species missing from SPRITE_KEYS would land on its snake_case id.
    const missing: string[] = [];
    for (const id of allEnemyIds()) {
      const sprite = enemyDef(id).sprite;
      if (isSheetBacked(sprite)) continue;
      if (!atlas.has(sprite)) missing.push(`${id} -> ${sprite}`);
    }
    expect(missing).toEqual([]);
  });

  it('maps every guardian to an atlas entry, never the scavenger fallback', () => {
    // A guardian rendered as a scavenger would be the most conspicuous version
    // of this bug, so it is named explicitly.
    const missing: string[] = [];
    for (const id of guardianIds()) {
      for (const asBoss of [false, true]) {
        const sprite = enemyDef(id, asBoss).sprite;
        if (isSheetBacked(sprite)) continue;
        if (!atlas.has(sprite)) missing.push(`${id}${asBoss ? ' (boss)' : ''} -> ${sprite}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
