import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
const beast = screens.slice(screens.indexOf('function beastArt('), screens.indexOf('/** A tiny inline SVG'));

describe('bestiary thumbnails match the live creature', () => {
  it('uses the enemy tint instead of raw donor-sheet art', () => {
    expect(beast).toContain('enemyDef(id).tint');
    expect(beast).toContain('tintedSheetUrl(');
    expect(screens).toMatch(/data\.data\[i\] \* .* \/ 255/);
  });
});
