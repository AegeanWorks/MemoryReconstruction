import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
const css = readFileSync(join(__dirname, '../src/ui/ui.css'), 'utf8');

describe('the sanctuary hub warms as it is restored', () => {
  it('hands the restored share to the hub as --restored', () => {
    expect(screens).toContain("class: 'screen sanctuary-hub'");
    expect(screens).toContain('--restored:${(restored / TOTAL_RESTORATION_LEVELS).toFixed(3)}');
  });

  const start = css.indexOf('hub-embers-lit 40s');
  const rule = css.slice(css.lastIndexOf('.screen.sanctuary-hub {', start), start);
  const frames = css.slice(css.indexOf('@keyframes hub-embers-lit'));

  it('scales a floor glow with --restored and keeps both ember layers under it', () => {
    expect(rule).toContain('var(--restored, 0)');
    expect(rule).toContain('190px 230px');
    expect(rule).toContain('140px 170px');
    expect(rule).toContain('var(--sanctuary-bg)');
    expect(screens).toContain("assetUrl('sprites/backgrounds/sanctuary.png')");
  });

  it('animates one position per layer, so no layer is dragged out of place', () => {
    const positions = frames.slice(frames.indexOf('background-position:'), frames.indexOf(';'));
    expect(positions.split(',').length).toBe(5);
  });

  it('lets the header hearth burn brighter with --restored, and rest under reduced motion', () => {
    const at = css.lastIndexOf('.screen.sanctuary-hub .hub-hearth {');
    expect(css.slice(at, at + 700)).toContain('var(--restored, 0)');
    const calm = css.indexOf('.screen.sanctuary-hub .hub-hearth');
    expect(css.slice(calm, calm + 60).replace(/\s+/g, ' ')).toContain('{ animation: none;');
  });

  it('gives the Restore screen the same --restored value and a floor glow that is a shadow', () => {
    expect(screens).toContain("class: 'screen clear hub',");
    const at = css.lastIndexOf(".screen.clear.hub[style*='--restored']");
    expect(at).toBeGreaterThan(-1);
    const rule = css.slice(at, at + 200);
    expect(rule).toContain('box-shadow: inset');
    expect(rule).not.toContain('background');
  });

  it('lets the restoration bar glow with --restored as an outer shadow, not a clipped fill', () => {
    const at = css.lastIndexOf('.rest-progress {');
    const rule = css.slice(at, css.indexOf('}', at));
    expect(rule).toContain('box-shadow: 0 0 calc(var(--restored, 0)');
  });

  it('lets the Restore station icon carry a halo scaled by --restored', () => {
    const at = css.lastIndexOf("[data-station='restoration'] .station-icon {");
    expect(at).toBeGreaterThan(-1);
    expect(css.slice(at, css.indexOf('}', at))).toContain('drop-shadow(0 0 calc(var(--restored, 0)');
  });
});
