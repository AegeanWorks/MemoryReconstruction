import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import atlasJson from '../src/data/sprite_atlas.json';
import { enemyDef, guardianIds } from '../src/sim/content';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const actor = read('../src/view/ActorView.ts');
const contentSrc = read('../src/sim/content.ts');
const animations = Object.keys(
  (atlasJson as { player: { animations: Record<string, unknown> } }).player.animations
);
const enemies = (atlasJson as { enemies: Record<string, { frameWidth: number }> }).enemies;

describe('stance dashes keep the held weapon', () => {
  it('ships a dash sheet for spear and greatsword', () => {
    expect(animations).toContain('dash_spear');
    expect(animations).toContain('dash_greatsword');
  });

  it('selects the stance dash in the actor view', () => {
    expect(actor).toContain('sheet.dashSpear');
    expect(actor).toContain('sheet.dashGreatsword');
  });

  it('loads both stance strips in the sheet library', () => {
    const sheets = read('../src/view/sheets.ts');
    expect(sheets).toContain('dashSpear');
    expect(sheets).toContain('dashGreatsword');
  });
});

describe('the Dread Champion is a boss model', () => {
  it('uses a dedicated boss-resolution sheet, not a 96px mob sheet', () => {
    const sprite = enemyDef('dread_champion', true).sprite;
    expect(sprite).toBe('dreadChampion');
    expect(enemies[sprite]?.frameWidth).toBeGreaterThanOrEqual(192);
  });

  it('does not tint a dedicated sheet like a borrowed one', () => {
    const tints = contentSrc.slice(
      contentSrc.indexOf('const ENEMY_TINTS'),
      contentSrc.indexOf('}).map(([id, color])', contentSrc.indexOf('const ENEMY_TINTS'))
    );
    expect(tints).not.toContain('dread_champion:');
  });

  it('gives every guardian except the mirror a boss-resolution sheet', () => {
    for (const id of guardianIds()) {
      const sprite = enemyDef(id).sprite;
      if (sprite === 'mirror') continue;
      expect(enemies[sprite]?.frameWidth ?? 0, id + ' -> ' + sprite).toBeGreaterThanOrEqual(192);
    }
  });
});
