import { existsSync, readFileSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { NPCS } from '../src/sim/quests';
import { atlasImagePaths } from '../src/view/sheets';
import { shade } from '../src/view/tileArt';

const manifest = JSON.parse(
  readFileSync(path.resolve(__dirname, '../assets/manifest.json'), 'utf8')
) as { textures: Record<string, string>; data: Record<string, string> };

describe('assets', () => {
  it('has every image the sprite atlas references', () => {
    const missing = atlasImagePaths().filter(
      (p) => !existsSync(path.resolve(__dirname, '../assets', p))
    );
    expect(missing).toEqual([]);
    for (const icon of [
      'health',
      'mana',
      'stamina',
      'memory_fragment',
      'fragment_shard',
      'weapon_sword',
      'weapon_spear',
      'weapon_greatsword',
    ]) {
      expect(
        existsSync(path.resolve(__dirname, `../assets/sprites/ui/${icon}.png`))
      ).toBe(true);
    }
  });

  it('has every texture and data file the manifest advertises', () => {
    for (const [key, rel] of Object.entries(manifest.textures))
      expect(existsSync(path.resolve(__dirname, '../assets', rel)), key).toBe(true);
    for (const [key, rel] of Object.entries(manifest.data))
      expect(existsSync(path.resolve(__dirname, '../assets', rel)), key).toBe(true);
  });

  it('has every NPC dialogue portrait prop sprite', () => {
    for (const npcId of Object.keys(NPCS)) {
      expect(
        existsSync(path.resolve(__dirname, `../assets/sprites/props/npc_${npcId}.png`))
      ).toBe(true);
    }
  });

  it('shades colours to hex that can be shaded again', () => {
    const once = shade('#808080', 0.5);
    expect(once).toMatch(/^#[0-9a-f]{6}$/);
    expect(shade(once, -0.5)).toMatch(/^#[0-9a-f]{6}$/);
    expect(shade('#000000', 1)).toBe('#ffffff');
  });

  it('shades colors with precision across light and dark bounds', () => {
    expect(shade('#102030', 0)).toBe('#102030');
    expect(shade('#ffffff', -1)).toBe('#000000');
    expect(shade('#ffffff', 0.5)).toBe('#ffffff');
    expect(shade('#333333', 0.25)).toMatch(/^#[0-9a-f]{6}$/);
  });
});
