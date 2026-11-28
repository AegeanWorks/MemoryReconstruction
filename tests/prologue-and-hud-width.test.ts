import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const screens = read('../src/ui/Screens.ts');
const app = read('../src/app/App.ts');
const css = read('../src/ui/ui.css');

describe('prologue destination and HUD pill width', () => {
  it('names the actual destination when replaying from the title', () => {
    expect(screens).toContain("confirmLabel = 'Begin the descent'");
    expect(screens).toContain('button(confirmLabel, onBegin');
    expect(app).toContain("'Continue to the Sanctuary'");
  });

  it('caps top pills clear of the minimap in the mid-width band', () => {
    const start = css.indexOf('@media (max-width: 1120px)');
    const block = css.slice(start, start + 1600);
    expect(block).toContain('.hud-floor');
    expect(block).toContain('.hud-objectives');
    expect(block).toContain('max-width: calc(100vw - 200px)');
    expect(block).toContain('text-overflow: ellipsis');
  });
});
