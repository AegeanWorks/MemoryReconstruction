import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '../src/ui/ui.css'), 'utf8');

/** The body of the first `@media <query> {` block, brace matched. */
function mediaBlock(query: string): string {
  const start = css.indexOf(`@media ${query} {`);
  expect(start, `missing @media ${query}`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') {
      depth--;
      if (depth === 0) return css.slice(start, i + 1);
    }
  }
  throw new Error(`unbalanced block for @media ${query}`);
}

describe('touch landscape on a short screen', () => {
  const block = mediaBlock('(pointer: coarse) and (max-height: 460px)');

  it('sizes the minimap canvas so the button cluster has room below it', () => {
    expect(block).toMatch(/\.hud-map \.minimap\s*\{[^}]*width:\s*96px/);
    expect(block).toMatch(/\.hud-map \.minimap\s*\{[^}]*height:\s*70px/);
    expect(block).not.toMatch(/\.hud-map\s*\{[^}]*transform:\s*scale\(/);
  });

  it('compacts only the button cluster, keeping the utility rail at 44px', () => {
    expect(block).toMatch(/\.touch-buttons\s*\{[^}]*grid-template-columns:\s*repeat\(4,\s*40px\)/);
    expect(block).toMatch(/\.touch-buttons \.touch-btn\s*\{[^}]*width:\s*40px/);
    expect(block).not.toMatch(/^\s*\.touch-btn\s*\{/m);
  });

  it('moves the field manual clear of the utility rail and the vitals plate', () => {
    expect(block).toMatch(/\.hint\.checklist\s*\{[^}]*left:\s*calc\(64px \+ var\(--safe-left\)\)/);
    expect(block).toMatch(/max-width:\s*min\(260px,\s*calc\(50vw - 200px\)\)/);
  });
});
