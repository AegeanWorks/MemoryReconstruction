import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
const css = readFileSync(join(__dirname, '../src/ui/ui.css'), 'utf8');

/** Every `h('div', { class: 'panel feats-panel' ... }` block in the hub. */
function featsPanelBlocks(): string[] {
  const blocks: string[] = [];
  let index = screens.indexOf("class: 'panel feats-panel'");
  while (index >= 0) {
    const open = screens.lastIndexOf('{', index);
    const close = screens.indexOf('}', index);
    blocks.push(screens.slice(open, close));
    index = screens.indexOf("class: 'panel feats-panel'", index + 1);
  }
  return blocks;
}

describe('hub scroll regions', () => {
  it('renders a focusable feats strip and a focusable history strip', () => {
    const blocks = featsPanelBlocks();
    expect(blocks.length).toBeGreaterThanOrEqual(2);
    for (const block of blocks) {
      expect(block, block.slice(0, 60)).toMatch(/tabindex:\s*'0'/);
      expect(block, block.slice(0, 60)).toMatch(/role:\s*'region'/);
    }
    const labels = blocks.map((block) => /'aria-label':\s*'([^']+)'/.exec(block)?.[1]);
    expect(labels).toContain('Feats');
    expect(labels).toContain('Past expeditions');
  });

  it('draws a focus ring on a focused strip', () => {
    expect(css).toMatch(/\.panel\.feats-panel:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--cyan\)/);
  });

  it('makes the codex and bestiary panels focusable so their lists can be scrolled', () => {
    const codex = screens.match(/class: 'panel codex-panel[^']*',[\s\S]{0,160}?\},/g) ?? [];
    expect(codex.length).toBeGreaterThanOrEqual(2);
    for (const block of codex) {
      expect(block).toMatch(/tabindex:\s*'0'/);
      expect(block).toMatch(/role:\s*'region'/);
    }
    expect(screens).toContain("'aria-label': 'Memory fragments'");
    expect(screens).toContain("'aria-label': 'Bestiary'");
    expect(css).toMatch(/\.panel\.codex-panel:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--cyan\)/);
  });

  it('makes the relic bag panel focusable for its below-fold sections', () => {
    const gear = screens.match(/class: 'panel gear-panel',[\s\S]{0,160}?\},/);
    expect(gear, 'missing the relic bag panel').not.toBeNull();
    expect(gear![0]).toMatch(/tabindex:\s*'0'/);
    expect(gear![0]).toMatch(/role:\s*'region'/);
    expect(screens).toContain("'aria-label': 'Relics and supplies'");
    expect(css).toMatch(/\.panel\.gear-panel:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--cyan\)/);
  });
});
