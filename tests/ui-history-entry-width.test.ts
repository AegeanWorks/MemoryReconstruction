import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '../src/ui/ui.css'), 'utf8');

function ruleBody(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  expect(start, `missing ${selector}`).toBeGreaterThanOrEqual(0);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

describe('past expeditions row', () => {
  it('keeps each run entry at its intrinsic width so Replay never clips', () => {
    expect(ruleBody('.history-entry')).toMatch(/flex:\s*none/);
  });

  it('lets the short-screen row scroll rather than squeezing its chips', () => {
    const blockStart = css.indexOf('@media (max-height: 820px)');
    expect(blockStart).toBeGreaterThanOrEqual(0);
    const block = css.slice(blockStart, blockStart + 4000);
    expect(block).toMatch(/\.feats-panel\s*\{[^}]*overflow-x:\s*auto/);
    expect(block).toMatch(/\.feat\s*\{[^}]*flex:\s*0 0 auto/);
  });
});
