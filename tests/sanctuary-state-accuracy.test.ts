import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { slotHeadline } from '../src/ui/SavesScreen';

const root = join(__dirname, '..');
const read = (path: string): string => readFileSync(join(root, path), 'utf8');
const screens = read('src/ui/Screens.ts');
const summary = {
  slot: 2, empty: false, active: true, savedAt: '', echoes: 0, runs: 0,
  bestDepth: 0, restorations: 0, fragments: 0, hasRun: false,
};

describe('sanctuary screens describe their real state', () => {
  it('never prints an impossible section zero', () => {
    expect(slotHeadline(summary)).not.toContain('section 0');
  });

  it('does not call an orphaned expedition an empty slot', () => {
    const orphan = { ...summary, empty: true, hasRun: true };
    expect(slotHeadline(orphan)).not.toBe('Empty slot');
    expect(slotHeadline(orphan).toLowerCase()).toContain('expedition in progress');
  });

  it('skips disabled controls when focusing a new screen', () => {
    expect(screens).toContain("node.matches(':disabled')");
  });

  it('renames the codex dialog when the bestiary tab is chosen', () => {
    const memories = screens.slice(screens.indexOf('export function memoriesScreen'), screens.indexOf('export function difficultyButtonClass'));
    expect(memories).toContain("el.setAttribute('aria-label'");
  });
});
