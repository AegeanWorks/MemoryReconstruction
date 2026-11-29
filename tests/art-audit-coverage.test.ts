import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');
const audit = JSON.parse(readFileSync(join(root, 'docs/qa/art-pass-audit.json'), 'utf8')) as Record<string, number>;
const atlas = JSON.parse(readFileSync(join(root, 'src/data/sprite_atlas.json'), 'utf8')) as {
  player: { animations: Record<string, { texture: string }> };
};
const playerSheets = [...new Set(Object.values(atlas.player.animations).map((a) => a.texture))];
const relicIcons = readdirSync(join(root, 'assets/sprites/ui'))
  .filter((name) => name.startsWith('relic_') && name.endsWith('.png'))
  .map((name) => `sprites/ui/${name}`);

describe('pixel audit covers every asset class', () => {
  it('keeps the pinned pre-bevel baseline for the newly audited classes', () => {
    const script = readFileSync(join(root, 'scripts/audit_art_pass.py'), 'utf8');
    expect(script).toContain('632c041');
    expect(script).toContain("atlas['player']");
    expect(script).toContain('relic_');
  });

  it('proves a bevel lift on all twelve player sheets and 28 relic icons', () => {
    expect(playerSheets.length).toBe(12);
    expect(relicIcons.length).toBe(28);
    for (const path of [...playerSheets, ...relicIcons]) {
      expect(audit[path], `${path} missing from the pixel audit`).toBeGreaterThan(0);
    }
    expect(Object.keys(audit).length).toBeGreaterThanOrEqual(114);
  });
});
