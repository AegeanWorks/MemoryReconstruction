import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dailyModifier } from '../src/save/SaveStore';
import { dailyBounty, weeklyBounty } from '../src/sim/quests';
import { resolveDrop } from '../src/ui/inventoryDrag';
import { bagFullNote } from '../src/ui/Screens';

const actor = readFileSync(join(__dirname, '../src/view/ActorView.ts'), 'utf8');
const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
const between = (start: string, end: string): string =>
  actor.slice(actor.indexOf(start), actor.indexOf(end));

describe('wave eight art report fixes', () => {
  it('holds the aim reticle and its motes under reduced motion', () => {
    expect(between('private drawAimReticle(', 'private drawPlayerAura(')).toContain(
      'prefersReducedMotion()'
    );
  });

  it('holds the resonance aura under reduced motion', () => {
    expect(between('private drawPlayerAura(', 'private drawPlayerLocator(')).toContain(
      'prefersReducedMotion()'
    );
  });

  it('holds the boss-cover locator under reduced motion', () => {
    expect(between('private drawPlayerLocator(', 'private syncEnemies(')).toContain(
      'prefersReducedMotion()'
    );
  });

  it('marks a stance-locked relic as a bad drop before the drop happens', () => {
    const source = { from: 'bag' as const, slot: 'armor' as const, defId: 'duelist_mantle' };
    expect(resolveDrop(source, { kind: 'doll' }, 'sword')).toEqual({
      action: 'reject',
      reason: expect.stringContaining('stance'),
    });
    expect(resolveDrop(source, { kind: 'slot', slot: 'armor' }, 'sword').action).toBe('reject');
    expect(resolveDrop(source, { kind: 'doll' }, 'spear')).toEqual({ action: 'equip' });
  });

  it('retries a failed doll recolour instead of caching the undyed sheet', () => {
    const doll = readFileSync(join(__dirname, '../src/ui/dollArt.ts'), 'utf8');
    expect((doll.match(/cache\.delete\(cacheKey\)/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });

  it('still teaches movement, aim and bolt in Controls', () => {
    const start = screens.indexOf('export function controlsScreen(');
    const controls = screens.slice(start, start + 2400);
    expect(controls).toContain("'WASD / Arrows'");
    expect(controls).toContain("'Mouse'");
    expect(controls).toContain("['Right click / K'");
    expect(controls).toContain('WEAPONS.map((weapon) => weapon.steps.length)');
  });

  it('does not claim a full bag sells relics while a worn slot is free', () => {
    expect(bagFullNote(true, 1)).toContain('empty worn slot');
    expect(bagFullNote(true, 0)).toContain('sold for shards');
    expect(bagFullNote(false, 0)).toBeNull();
  });

  it('survives malformed daily and weekly keys from imported saves', () => {
    expect(() => dailyBounty('')).not.toThrow();
    expect(() => dailyBounty('not-a-date')).not.toThrow();
    expect(() => dailyModifier('')).not.toThrow();
    expect(weeklyBounty('').defId).not.toBe(weeklyBounty('2026-W01').defId);
  });
});
