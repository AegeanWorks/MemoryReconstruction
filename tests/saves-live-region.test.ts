import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const screen = read('../src/ui/SavesScreen.ts');
const app = read('../src/app/App.ts');

describe('saves status live region from the swarm audit', () => {
  it('accepts a persistent status node instead of rebuilding the announcement', () => {
    expect(screen).toContain('statusNode?: HTMLElement');
    expect(screen).toContain('opts.statusNode ??');
  });

  it('keeps one polite live region mounted across re-renders', () => {
    expect(app).toContain('private readonly saveStatus = h(');
    expect(app).toContain("'aria-live': 'polite'");
    expect(app).toContain('statusNode: this.saveStatus');
    expect(app).toContain('this.saveStatus.textContent = status');
  });
});
