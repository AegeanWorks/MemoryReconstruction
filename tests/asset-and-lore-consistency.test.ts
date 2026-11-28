import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fragmentHabitat } from '../src/sim/content';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const json = (path: string): unknown => JSON.parse(read(path)) as unknown;
const manifest = json('../assets/manifest.json') as { data: Record<string, string> };
const GENERATED = new Set(['sprite_atlas', 'graphics_assets']);

describe('manifest data mirrors from the asset audit', () => {
  it('keeps every advertised data file in step with src/data', () => {
    for (const [key, rel] of Object.entries(manifest.data)) {
      if (GENERATED.has(key)) continue;
      const name = rel.split('/').pop()!;
      expect(json('../assets/' + rel), key + ' mirror').toEqual(json('../src/data/' + name));
    }
  });

  it('generates those mirrors from the canonical files', () => {
    const script = read('../scripts/generate_art_assets.py');
    expect(script).toContain('for key, rel in manifest["data"].items()');
  });
});

describe('graphics docs and fragment hints', () => {
  it('documents the real stance strips and both actor cell sizes', () => {
    const docs = read('../docs/Graphics.md');
    expect(docs).toContain('96x96 mob');
    expect(docs).toContain('192x192 boss');
    expect(docs).not.toContain('idle, walk, attack, dash strips');
  });

  it('never promises a Sanctuary fragment on a dungeon floor', () => {
    const memories = read('../src/ui/Screens.ts');
    expect(memories).toContain("where === 'Sanctuary of Reconstruction'");
    expect(memories).toContain('still adrift in the deep');
    expect(fragmentHabitat('fragment_500')).toBeDefined();
  });
});
