import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '../src/ui/ui.css'), 'utf8');

/** Returns the declaration body of the first exact `selector {` rule. */
function ruleBody(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  expect(start, `missing ${selector}`).toBeGreaterThanOrEqual(0);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

describe('Sanctuary resident cards share one control baseline', () => {
  it('lets the copy column absorb the slack so Enter sits at the card foot', () => {
    expect(ruleBody('.building-copy')).toMatch(/(^|\s)flex:\s*1;/);
  });

  it('pins the badge row to the bottom of the copy column', () => {
    expect(ruleBody('.building-badges')).toMatch(/margin-top:\s*auto/);
  });
});
