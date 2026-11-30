import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import relicColors from '../src/data/relic_colors.json';
import { modSummary } from '../src/ui/Screens';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const screens = read('../src/ui/Screens.ts');
const generator = read('../scripts/generate_relic_icons.py');
const colors = relicColors as Record<string, { hue: number; sat: number; val: number }>;

const modPercent = screens.slice(
  screens.indexOf('const MOD_PERCENT'),
  screens.indexOf('function modSummary')
);
const reforge = screens.slice(
  screens.indexOf('export function reforgeScreen'),
  screens.indexOf('type CarryState')
);

const hueDistance = (a: number, b: number): number => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

describe('item presentation from the agent audit', () => {
  it('treats flat mana regen as a flat number, not a percent', () => {
    expect(modPercent).not.toContain("'manaRegen'");
    expect(screens).toContain('export function modSummary');
    expect(modSummary({ manaRegen: 1 })).toBe('+1 mana regen');
    expect(modSummary({ critChance: 0.05 })).toBe('+5% crit chance');
  });

  it('records a real colour for the pale Soul Anchor icon', () => {
    expect(colors.soul_anchor.val, 'soul_anchor has the all-zero fallback').toBeGreaterThan(0);
    expect(generator).toContain('opaque_samples');
  });

  it('labels the cyan Echo Dagger cyan, not the gold of the Oracle Circlet', () => {
    expect(hueDistance(colors.echo_dagger.hue, 193)).toBeLessThan(30);
    expect(colors.echo_dagger.hue).not.toBe(colors.oracle_circlet.hue);
  });
});

describe('Sanctuary place screens from the agent audit', () => {
  it('frames the Reforge like the other place screens and shows the echo balance', () => {
    expect(reforge).toContain('place-body');
    expect(reforge).toContain('place-art');
    expect(reforge).toContain('station_armory.png');
    expect(reforge).toContain('echoCount(opts.meta.echoes)} to spend');
  });

  it('does not offer a dead Continue Expedition action', () => {
    expect(screens).toContain(
      "const continueBtn = opts.canContinue ? button('Continue Expedition', opts.onContinue) : null;"
    );
  });

  it('announces filter and tab state to screen readers', () => {
    const pressed = screens.split("setAttribute('aria-pressed'").length - 1;
    expect(pressed, 'aria-pressed updates').toBeGreaterThanOrEqual(4);
    expect(screens).toContain("'aria-controls', 'road-hint'");
  });

  it('prints volume readouts with a percent sign', () => {
    expect(screens).toContain('Math.round(current[key] * 100)}%');
    expect(screens).toContain('input.value}%');
  });
});
