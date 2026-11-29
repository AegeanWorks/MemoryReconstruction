import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '../src/ui/ui.css'), 'utf8');

describe('station row breakpoint', () => {
  it('keeps two columns until the Places pane is wide enough', () => {
    const query = '@media (min-width: 821px) and (max-width: 1279px) {';
    expect(css, 'mid-width station band').toContain(query);
    const start = css.indexOf(query);
    const block = css.slice(start, css.indexOf('}', start) + 1);
    expect(block).toContain('.station-row');
    expect(block).toMatch(/grid-template-columns:\s*repeat\(2,/);
    expect(css).not.toContain('(min-width: 821px) and (max-width: 1080px)');
  });
});
