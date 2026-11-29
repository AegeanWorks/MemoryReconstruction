import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const screens = read('../src/ui/Screens.ts');
const app = read('../src/app/App.ts');
const start = screens.indexOf('export function memoriesScreen');
const codex = screens.slice(start, screens.indexOf('export function difficultyButtonClass'));

describe('codex remembers its view and filter', () => {
  it('seeds the tab and bestiary filter from persisted state', () => {
    expect(codex).toContain('CodexViewState');
    expect(codex).toContain("initial?.view ?? 'memories'");
    expect(codex).toContain('initial?.filter');
    expect(codex).toContain("?? 'all'");
    expect(codex).toContain('onState?.(');
  });

  it('persists codex state in App across all call sites', () => {
    expect(app).toContain('private codexView: CodexViewState');
    expect(app).toMatch(/this\.codexView,\s*\(state\) =>/);
    expect(app).toContain('this.codexView = state');
    expect((app.match(/openCodex\(/g) ?? []).length).toBeGreaterThanOrEqual(4);
  });
});
