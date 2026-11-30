import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');

describe('wave eighteen report fixes', () => {
  it('pluralises the per-slot memory count', () => {
    const saves = read('src/ui/SavesScreen.ts');
    expect(saves).toContain("memor${slot.fragments === 1 ? 'y' : 'ies'}");
  });

  it('pluralises the claimed chapter count', () => {
    const screens = read('src/ui/Screens.ts');
    expect(screens).toContain('chapter${kept === 1 ?');
  });
});
