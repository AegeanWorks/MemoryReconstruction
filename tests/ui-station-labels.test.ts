import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '../src/ui/ui.css'), 'utf8');

describe('Sanctuary station labels', () => {
  it('drops the station row to two columns on narrow or short screens', () => {
    const start = css.indexOf('@media (max-width: 820px), (max-height: 520px)');
    expect(start, 'missing the two-column station breakpoint').toBeGreaterThanOrEqual(0);
    const block = css.slice(start, css.indexOf('}', css.indexOf('.station-row', start)));
    expect(block).toMatch(/\.station-row\s*\{[^}]*grid-template-columns:\s*repeat\(2,/);
  });

  it('keeps four columns for wide desktop hubs', () => {
    expect(css).toMatch(
      /\.station-row\s*\{[^}]*grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/
    );
  });
});
