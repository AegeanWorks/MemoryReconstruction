import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '../src/ui/ui.css'), 'utf8');
const hud = readFileSync(join(__dirname, '../src/ui/Hud.ts'), 'utf8');

describe('touch key hints', () => {
  it('still labels keys for keyboard players', () => {
    expect(hud).toContain("class: 'key'");
    expect(css).toContain('.key {');
  });

  it('hides the key chips on coarse pointers', () => {
    const start = css.indexOf('@media (pointer: coarse) {');
    expect(start).toBeGreaterThanOrEqual(0);
    const block = css.slice(start, css.indexOf('\n}', start));
    expect(block).toMatch(/\.key\s*\{\s*display:\s*none;\s*\}/);
  });
});
