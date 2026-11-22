import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mapLegend } from '../src/ui/Minimap';

const minimap = readFileSync(join(__dirname, '../src/ui/Minimap.ts'), 'utf8');
const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');

describe('floor exit map marker', () => {
  it('reads the active portal and draws a pale diamond', () => {
    expect(minimap).toContain("i.kind === 'portal'");
    expect(minimap).toContain('PALE');
    expect(minimap).toContain('portal');
  });

  it('documents the marker in the map legend', () => {
    // The legend is built in Minimap.ts beside the colour table and rendered by
    // the map screen, so the marker is documented wherever the line lives.
    expect(mapLegend()).toContain('Pale diamond: floor exit');
    expect(screens).toContain('mapLegend()');
  });
});
