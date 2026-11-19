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

describe('victory and death stat panels', () => {
  it('keeps its full height instead of being flex-shrunk to a slit', () => {
    expect(ruleBody('.panel.stats-panel')).toMatch(/flex:\s*none/);
  });

  it('lets the screen scroll rather than trapping rows in a short panel', () => {
    const body = ruleBody('.panel.stats-panel');
    expect(body).toMatch(/max-height:\s*none/);
    expect(body).toMatch(/overflow:\s*visible/);
  });

  it('wins the cascade against the base .panel max-height', () => {
    const panel = css.indexOf('\n.panel {');
    const stats = css.indexOf('\n.panel.stats-panel {');
    expect(panel).toBeGreaterThanOrEqual(0);
    expect(stats, 'the stats rule must be a two-class selector').toBeGreaterThanOrEqual(0);
    expect(stats).toBeGreaterThan(panel);
  });

  it('matches the established pause-panel treatment on short screens', () => {
    expect(ruleBody('.panel.pause-panel')).toMatch(/max-height:\s*none/);
    expect(ruleBody('.panel.pause-panel')).toMatch(/overflow:\s*visible/);
  });
});
