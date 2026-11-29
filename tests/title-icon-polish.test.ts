import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');
const screens = readFileSync(join(root, 'src/ui/Screens.ts'), 'utf8');
const audit = JSON.parse(readFileSync(join(root, 'docs/qa/art-pass-audit.json'), 'utf8')) as Record<string, number>;
const title = screens.slice(screens.indexOf('export function titleScreen'), screens.indexOf('function hubProgress'));
const svg = screens.slice(screens.indexOf('const BOMB_ICON'), screens.indexOf('/** The icon beside each stall item'));

describe('title and item icon polish', () => {
  it('does not offer a dead Continue button on a fresh save', () => {
    expect(title).toContain("const continueBtn = opts.canContinue ? button('Continue', opts.onContinue) : null;");
    expect(title).not.toContain('continueBtn.disabled = true');
  });
  it('gives the inline bomb and trap icons the same lit bevel as sprites', () => {
    expect(svg).toContain('linearGradient');
    expect(svg.match(/linearGradient/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
  });
  it('bevels the memory chest pickup and shop icon', () => {
    expect(audit['sprites/props/memory_chest.png']).toBeGreaterThan(0);
  });
});
