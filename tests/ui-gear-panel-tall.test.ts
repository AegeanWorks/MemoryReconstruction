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

describe('relic bag panel', () => {
  it('keeps its capped height instead of being flex-shrunk into a slit', () => {
    expect(ruleBody('.gear-panel')).toMatch(/flex:\s*none/);
  });

  it('still owns a bounded scroll box for its long contents', () => {
    const body = ruleBody('.gear-panel');
    expect(body).toMatch(/max-height:\s*min\(74vh,\s*600px\)/);
    expect(body).toMatch(/overflow-y:\s*auto/);
  });

  it('matches the short-screen treatment of the other capped panels', () => {
    expect(ruleBody('.panel.pause-panel')).toMatch(/max-height:\s*none/);
    expect(ruleBody('.panel.stats-panel')).toMatch(/flex:\s*none/);
  });
});
