import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
const actor = readFileSync(join(__dirname, '../src/view/ActorView.ts'), 'utf8');
import { weaponGlowLine } from '../src/view/gearLook';
import { QUESTS } from '../src/sim/quests';

describe('wave nineteen report fixes', () => {
  it('restores the caller-set accessible name when a confirmation times out', () => {
    const block = screens.slice(
      screens.indexOf('export function confirmButton('),
      screens.indexOf('export class Screens')
    );
    expect(block).toMatch(
      /if \(!armed\) \{[\s\S]{0,260}const originalLabel = el\.getAttribute\('aria-label'\)/
    );
  });

  it('counts only revealed cleared rooms in the map label', () => {
    const block = screens.slice(
      screens.indexOf('export function mapScreen('),
      screens.indexOf('export function mapScreen(') + 700
    );
    expect(block).toMatch(/known\.has\(r\.id\)[\s\S]{0,90}phase === 'cleared'/);
  });

  it('lights the authored blade pose for each stance', () => {
    const generator = readFileSync(join(__dirname, '../scripts/generate_art_assets.py'), 'utf8');
    const row =
      /resting = \{"sword": ([-\d.]+), "spear": ([-\d.]+), "greatsword": ([-\d.]+)\}/.exec(
        generator
      )!;
    const authored: Record<string, number> = {
      sword: parseFloat(row[1]),
      spear: parseFloat(row[2]),
      greatsword: parseFloat(row[3]),
    };
    for (const stance of ['sword', 'spear', 'greatsword']) {
      const [x1, y1, x2, y2] = weaponGlowLine(stance);
      const angle = Math.atan2(y2 - y1, x2 - x1);
      expect(Math.abs(angle - authored[stance]), stance).toBeLessThan(0.15);
    }
  });

  it('describes the weekly contract without elite kills', () => {
    const readme = readFileSync(join(__dirname, '../README.md'), 'utf8');
    expect(readme).not.toContain('weekly contract of forty elite kills');
    expect(readme).toContain('forty kills of the marked species');
  });

  it('lists vault relics as exactly one quest objective (the Far Armoury)', () => {
    const readme = readFileSync(join(__dirname, '../README.md'), 'utf8');
    expect(QUESTS.filter((q) => q.kind === 'relics').map((q) => q.id)).toEqual(['the_far_gate']);
    expect(readme).not.toContain('vault relics or trust');
  });

  it('holds the reinforcement gate telegraph under reduced motion', () => {
    const block = actor.slice(
      actor.indexOf('private drawGateWarnings('),
      actor.indexOf('private drawHazards(')
    );
    expect(block).toContain('prefersReducedMotion()');
  });

  it('holds portal and interactable FX under reduced motion', () => {
    const block = actor.slice(
      actor.indexOf('private syncInteractables('),
      actor.indexOf('/** Creates, updates and removes')
    );
    expect(block).toContain('prefersReducedMotion()');
  });
});
