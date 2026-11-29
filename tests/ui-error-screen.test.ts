import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
const css = readFileSync(join(__dirname, '../src/ui/ui.css'), 'utf8');
const errorBody = screens.slice(screens.indexOf('export function errorScreen'), screens.indexOf('export function ', screens.indexOf('export function errorScreen') + 10));

describe('error screen reads as an error, not a defeat', () => {
  it('uses its own heading instead of the game-over treatment', () => {
    expect(errorBody).toContain("class: 'heading error'");
    expect(errorBody).not.toContain("class: 'heading dead'");
    expect(css).toContain('.heading.error');
  });

  it('announces the Why/Fix panel as an alert', () => {
    expect(errorBody).toContain("'aria-live': 'assertive'");
  });
});
