import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MEMORY_FRAGMENTS, fragmentHabitat } from '../src/sim/content';
import { fragLocationHint } from '../src/ui/Screens';

const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');

describe('sealed fragment location hints', () => {
  it('does not double a definite article a biome name already carries', () => {
    expect(fragLocationHint('The Void Between')).toBe('The Void Between');
    expect(fragLocationHint('The Bone Catacombs')).toBe('The Bone Catacombs');
  });

  it('still gives bare biome names a lead-in', () => {
    expect(fragLocationHint('Ember Vault')).toBe('the Ember Vault');
    expect(fragLocationHint('')).toBe('the ');
  });

  it('never renders a doubled article for any shipped fragment', () => {
    const names = MEMORY_FRAGMENTS.map((f) => fragmentHabitat(f.id)).filter(
      (name): name is string => !!name
    );
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      expect(fragLocationHint(name), name).not.toMatch(/^the the /i);
    }
  });

  it('is used by the memories panel', () => {
    expect(screens).toContain('fragLocationHint(');
    expect(screens).toContain('Not yet found ·');
    expect(screens).not.toContain('Not yet found · the ${where}');
  });
});
