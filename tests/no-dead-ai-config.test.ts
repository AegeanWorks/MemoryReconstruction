import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');
const manifest = JSON.parse(readFileSync(join(root, 'assets/manifest.json'), 'utf8')) as {
  data: Record<string, string>;
};

describe('no dead AI tuning config ships', () => {
  it('removes both copies that nothing reads', () => {
    expect(existsSync(join(root, 'src/data/ai.config.json'))).toBe(false);
    expect(existsSync(join(root, 'assets/data/ai.config.json'))).toBe(false);
  });

  it('stops advertising it in the manifest or generator', () => {
    expect(manifest.data.ai).toBeUndefined();
    const generator = readFileSync(join(root, 'scripts/generate_art_assets.py'), 'utf8');
    expect(generator).not.toContain('data/ai.config.json');
  });
});
