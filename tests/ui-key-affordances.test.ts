import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
const app = readFileSync(join(__dirname, '../src/app/App.ts'), 'utf8');
const choice = screens.slice(screens.indexOf('export function choiceScreen'), screens.indexOf('export function ', screens.indexOf('export function choiceScreen') + 10));
const controls = screens.slice(screens.indexOf('export function controlsScreen'), screens.indexOf('export function ', screens.indexOf('export function controlsScreen') + 10));
const map = screens.slice(screens.indexOf('export function mapScreen'), screens.indexOf('export function ', screens.indexOf('export function mapScreen') + 10));

describe('keyboard and gamepad affordances', () => {
  it('lets a synthetic keyboard/gamepad click take an upgrade card immediately', () => {
    expect(choice).toContain('event.detail === 0');
    expect(choice).toContain('deliberate ||');
  });

  it('returns from the first-descent prologue to the Sanctuary', () => {
    const show = app.slice(app.indexOf('private showPrologue('), app.indexOf('private startRun('));
    expect(show).toContain('onBack');
    expect(app).toContain('() => this.showHub()');
  });

  it('names the map canvas for screen readers', () => {
    expect(map).toContain("role: 'img'");
    expect(map).toContain("'aria-label'");
  });

  it('teaches every README gamepad binding in Controls', () => {
    for (const token of ['RB', 'D-pad', 'L3 / R3', 'LB', 'B'])
      expect(controls, token).toContain(token);
  });
});
