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

describe('station labels between the phone and desktop breakpoints', () => {
  it('uses two columns from 821px to 1080px so the longest names fit', () => {
    const band = mediaBlock('(min-width: 821px) and (max-width: 1080px)');
    expect(band).toMatch(/\.station-row\s*\{[^}]*grid-template-columns:\s*repeat\(2,/);
  });

  it('leaves the hub-lower two-panel layout alone in that band', () => {
    const band = mediaBlock('(min-width: 821px) and (max-width: 1080px)');
    expect(band).not.toMatch(/\.hub-lower/);
  });

  it('keeps four columns for wide desktops', () => {
    expect(css).toMatch(
      /\.station-row\s*\{[^}]*grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/
    );
  });

  it('keeps the phone and short-screen rule intact', () => {
    const phone = mediaBlock('(max-width: 820px), (max-height: 520px)');
    expect(phone).toMatch(/\.station-row\s*\{[^}]*repeat\(2,/);
    expect(phone).toMatch(/\.hub-lower\s*\{[^}]*grid-template-columns:\s*1fr/);
  });
});
