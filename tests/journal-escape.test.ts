import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const app = readFileSync(join(__dirname, '../src/app/App.ts'), 'utf8');

function pauseBranch(): string {
  const start = app.indexOf("if (action === 'pause')");
  expect(start).toBeGreaterThanOrEqual(0);
  // The pause branch ends at the next `} else if (action ===` clause.
  const end = app.indexOf("} else if (action === 'map')", start);
  expect(end).toBeGreaterThan(start);
  return app.slice(start, end);
}

describe('Escape closes the in-run quest journal', () => {
  it('keeps Escape routed to the pause action while playing', () => {
    const input = readFileSync(join(__dirname, '../src/input/Input.ts'), 'utf8');
    expect(input).toContain("onMenu('pause')");
  });

  it('closes the quests overlay from the pause branch', () => {
    const branch = pauseBranch();
    expect(branch).toContain("this.state === 'quests'");
    expect(branch).toContain('closeOverlay()');
  });

  it('still closes the other overlays', () => {
    const branch = pauseBranch();
    for (const state of ['paused', 'map', 'inventory']) {
      expect(branch).toContain(`this.state === '${state}'`);
    }
  });
});
