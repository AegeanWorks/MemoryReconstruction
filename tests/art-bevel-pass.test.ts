import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');
const audit = JSON.parse(readFileSync(join(root, 'docs/qa/art-pass-audit.json'), 'utf8')) as Record<string, number>;
const generator = readFileSync(join(root, 'scripts/generate_art_assets.py'), 'utf8');

describe('shared bevel pass on mob and UI art', () => {
  it('brightens every enemy sheet and HUD icon against the baseline', () => {
    const entries = Object.entries(audit);
    expect(entries.length).toBeGreaterThanOrEqual(73);
    const unchanged = entries.filter(([, delta]) => delta <= 0).map(([path]) => path);
    expect(unchanged, 'assets with no bevel highlight').toEqual([]);
    expect(entries.reduce((sum, [, delta]) => sum + delta, 0)).toBeGreaterThan(10000);
  });

  it('applies the pass in both the enemy frames and UI icon save loop', () => {
    const enemy = generator.slice(generator.indexOf('def enemy_frame('), generator.indexOf('def tile_image('));
    expect(enemy).toContain('bevel_light(');
    const icons = generator.slice(generator.indexOf('for icon in ui:'), generator.indexOf('# Particles.'));
    expect(icons).toContain('bevel_light(');
  });
});
