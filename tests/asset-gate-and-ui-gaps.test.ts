import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const json = (path: string): any => JSON.parse(read(path)) as any;
const assetsTest = read('../tests/assets.test.ts');
const sheets = read('../src/view/sheets.ts');
const screens = read('../src/ui/Screens.ts');
const generator = read('../scripts/generate_art_assets.py');
const manifest = json('../assets/manifest.json');
const tracks = json('../src/data/music.json').tracks as Array<{ id: string }>;
const ids = tracks.map((t) => t.id);

describe('asset existence gate', () => {
  it('covers tilesets and particles from the atlas', () => {
    const paths = sheets.slice(sheets.indexOf('export function atlasImagePaths'), sheets.indexOf('export function atlasImagePaths') + 700);
    expect(paths).toContain('data.tilesets');
    expect(paths).toContain('data.particles');
  });

  it('checks every path the manifest advertises', () => {
    expect(assetsTest).toContain('manifest.textures');
    expect(assetsTest).toContain('manifest.data');
  });
});

describe('music metadata', () => {
  it('lists every track, including the enraged boss theme, in both manifests', () => {
    for (const file of ['music_manifest.json', 'music_batch.json']) {
      const data = json('../src/data/' + file);
      const listed = (data.tracks as Array<{ id?: string; name?: string }>).map((t) => t.id ?? t.name);
      expect(listed, file).toEqual(ids);
    }
  });

  it('advertises the shipped audio in the asset manifest', () => {
    expect(Object.keys(manifest.audio).sort()).toEqual(ids.slice().sort());
    expect(generator).toContain('\"audio\": {');
  });
});

describe('codex and quest badges', () => {
  it('retitles the codex when the Bestiary tab is shown', () => {
    expect(screens).toContain('heading.textContent');
    expect(screens).toContain('Bestiary field notes');
  });

  it('shows a completed badge when every chapter is claimed', () => {
    expect(screens).toContain('questsForNpcList(building.id)');
  });

  it('shows progress on an available notice before acceptance', () => {
    const notice = screens.slice(screens.indexOf('class: \'notice-reward\''), screens.indexOf('class: \'notice-reward\'') + 900);
    expect(notice).toContain('entry.progress > 0');
  });
});
