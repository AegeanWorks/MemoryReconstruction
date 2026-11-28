import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SANCTUARY_BUILDINGS, portraitForNpc } from '../src/sim/sanctuary';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const sanctuary = read('../src/sim/sanctuary.ts');
const screens = read('../src/ui/Screens.ts');

describe('NPC portraits follow the world sprites', () => {
  it('resolves every building to its authored resident sprite', () => {
    expect(sanctuary).toContain('export function portraitForNpc');
    for (const building of SANCTUARY_BUILDINGS) {
      const sprite = (building as unknown as { residentSprite: string }).residentSprite;
      expect(portraitForNpc(building.id), building.id).toBe(sprite);
    }
    expect(portraitForNpc('unknown_npc')).toBe('npc_unknown_npc');
  });

  it('uses the helper in all four UI portrait sites', () => {
    expect(screens).not.toContain('sprites/props/npc_${');
    expect(screens.split('portraitForNpc(').length - 1).toBeGreaterThanOrEqual(4);
  });
});
