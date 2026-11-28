import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const art = read('../scripts/generate_art_assets.py');
const icons = read('../scripts/generate_relic_icons.py');
const manifest = JSON.parse(read('../assets/manifest.json')) as { textures?: Record<string, string> };

const playerBody = art.slice(
  art.indexOf('def player_frame('),
  art.indexOf('# Enemies', art.indexOf('def player_frame('))
);
const iconMain = icons.slice(icons.indexOf('def main()'));

describe('a shared finishing pass lifts the walker and every relic icon', () => {
  it('lights the player frames with the same rim enemies already get', () => {
    expect(playerBody).toContain('rim_light(');
    expect(playerBody).toContain('pal["scarf_light"]');
  });

  it('lights every relic icon before it is written', () => {
    expect(icons).toContain('from generate_art_assets import');
    expect(icons).toContain('rim_light');
    expect(iconMain.indexOf('rim_light(')).toBeLessThan(iconMain.indexOf('save_cell('));
  });

  it('records every prop the generator writes in the manifest', () => {
    const files = manifest.textures ?? {};
    for (const id of [
      'prop_furn_lectern',
      'prop_furn_bellows',
      'prop_furn_seed_trays',
      'prop_furn_dummy',
      'prop_furn_ladder',
      'prop_furn_pantry',
    ]) {
      expect(files[id], id).toBeDefined();
    }
  });
});
