import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import atlasJson from '../src/data/sprite_atlas.json';

const atlas = atlasJson as { enemies: Record<string, { animations: { death: { frames: number } } }> };
const sheets = readFileSync(join(__dirname, '../src/view/sheets.ts'), 'utf8');

describe('death animations use every authored frame', () => {
  it('declares four death frames for every enemy', () => {
    const ids = Object.keys(atlas.enemies);
    expect(ids.length).toBeGreaterThan(60);
    for (const id of ids) expect(atlas.enemies[id].animations.death.frames, id).toBe(4);
  });

  it('loads the atlas count instead of truncating to three', () => {
    expect(sheets).toContain("death: row('death')");
    expect(sheets).not.toContain("death: row('death', 3)");
  });
});
