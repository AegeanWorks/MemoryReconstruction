import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bossBarEnraged } from '../src/ui/Hud';

const css = readFileSync(join(__dirname, '../src/ui/ui.css'), 'utf8');
const hud = readFileSync(join(__dirname, '../src/ui/Hud.ts'), 'utf8');

describe('boss bar monumental styling and enrage cue', () => {
  it('toggles the enraged class from the simulation phase, not a copied threshold', () => {
    // The bar used to compare ratio <= 0.3 inline; it now asks the shared rule,
    // and tests/ui-boss-tell.test.ts holds it to the sim's own threshold.
    expect(hud).toMatch(/bossBar\.classList\.toggle\(\s*['"]enraged['"]\s*,\s*bossBarEnraged\(/);
    expect(bossBarEnraged(30, 100)).toBe(true);
    expect(bossBarEnraged(31, 100)).toBe(false);
  });

  it('defines an enraged pulse animation in CSS for the final phase', () => {
    expect(css).toContain('.boss-bar.enraged');
    expect(css).toContain('@keyframes bossEnragePulse');
  });

  it('keeps a boss toast from covering the lore line on a short screen', () => {
    // A 28vh cap collapsed to 109px at 390px tall and put status toasts on the
    // guardian's description; the offset is now a fixed floor.
    expect(css).toContain('top: max(16%, 172px);');
    expect(css).not.toContain('min(172px, 28vh)');
  });
});
