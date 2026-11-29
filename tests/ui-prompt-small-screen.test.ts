import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '../src/ui/ui.css'), 'utf8');
const query = '@media (max-width: 560px), (max-height: 460px)';

describe('interaction prompt on small and short screens', () => {
  it('moves the prompt above the full-width vitals plate', () => {
    expect(css, 'small/short prompt block').toContain(query);
    const start = css.indexOf(query);
    const block = css.slice(start, css.indexOf('}', start) + 1);
    expect(block).toContain('.prompt');
    expect(block).toContain('bottom: calc(190px + var(--safe-bottom))');
    expect(block).toContain('white-space: normal');
    expect(block).toContain('max-width: calc(100vw - 24px)');
  });
});
