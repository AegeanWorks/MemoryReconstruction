import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CORE_MEMORIES } from '../src/sim/content';
import { coreTeaser } from '../src/ui/Screens';

const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');

describe('partial memory cores', () => {
  it('teases with the first sentence of the core text', () => {
    expect(coreTeaser('The keeper lit a lamp. It burned for years. Then the names went out.')).toBe(
      'The keeper lit a lamp.'
    );
  });

  it('has a usable teaser for every authored core', () => {
    for (const core of CORE_MEMORIES) {
      const teaser = coreTeaser(core.text);
      expect(teaser.length, core.id).toBeGreaterThan(0);
      expect(core.text.startsWith(teaser), core.id).toBe(true);
    }
  });

  it('is shown once a fragment is found but withheld while the core is empty', () => {
    expect(screens).toContain('coreTeaser(');
    const call = screens.indexOf('coreTeaser(core.text)');
    expect(call).toBeGreaterThanOrEqual(0);
    const body = screens.slice(Math.max(0, call - 160), call + 80);
    expect(body).toContain('found.length > 0');
  });
});
