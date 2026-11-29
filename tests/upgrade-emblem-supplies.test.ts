import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { upgradeEmblem } from '../src/ui/Screens';

const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
const start = screens.indexOf("supplyRow('Memory Flasks'");
const supplies = screens.slice(start, start + 420);

describe('upgrade emblems and supply capacities', () => {
  it('uses the spear emblem for the piercing and rush techniques', () => {
    expect(upgradeEmblem('bolt_pierce')).toBe('sprites/ui/weapon_spear.png');
    expect(upgradeEmblem('dash_strike')).toBe('sprites/ui/weapon_spear.png');
  });

  it('maps real upgrade ids instead of stale ones', () => {
    for (const id of ['guard', 'leech', 'flask'])
      expect(upgradeEmblem(id), id).toBe('sprites/ui/health.png');
  });

  it('shows every capped supply out of its cap', () => {
    expect(supplies).toContain('${p.manaPotions}/${s.maxManaFlask}');
    expect(supplies).toContain('${p.bombs}/${s.maxBombs}');
    expect(supplies).toContain('${p.traps}/${s.maxTraps}');
  });
});
