import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '../src/ui/ui.css'), 'utf8');

describe('a locked feat wears the empty diamond', () => {
  const at = css.lastIndexOf('.feat.locked::before {');
  const rule = css.slice(at, css.indexOf('}', at));

  it('marks the chip with the outline twin of the unlocked diamond', () => {
    expect(at).toBeGreaterThan(-1);
    expect(rule).toContain("content: '◇'");
  });

  it('uses the dim ink token, never translucent white that fails contrast', () => {
    expect(rule).toContain('color: var(--ink-dim)');
    expect(rule).not.toContain('rgba(255, 255, 255');
  });
});
