import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyRelicRequest } from '../src/sim/quests';

const actor = readFileSync(join(__dirname, '../src/view/ActorView.ts'), 'utf8');
const css = readFileSync(join(__dirname, '../src/ui/ui.css'), 'utf8');
const minimap = readFileSync(join(__dirname, '../src/ui/Minimap.ts'), 'utf8');
const look = readFileSync(join(__dirname, '../src/view/gearLook.ts'), 'utf8');

describe('wave nine art report fixes', () => {
  it('stills the chasing walk bob under reduced motion', () => {
    const start = actor.indexOf('const bob =');
    expect(actor.slice(start, start + 160)).toContain('prefersReducedMotion()');
  });

  it('stills the stagger daze stars under reduced motion', () => {
    const stars = actor.slice(actor.indexOf('if (staggered) {'), actor.indexOf('if (e.isBoss'));
    expect(stars).toContain('prefersReducedMotion()');
  });

  it('aligns the elite daze ring with its enlarged head', () => {
    expect(actor).toContain('displayHeight * (e.elite ? 1.15 : 1) * 0.92');
  });

  it('stills the Sanctuary header walker under reduced motion', () => {
    const idx = css.indexOf('.screen.sanctuary-hub .hub-hearth');
    const block = css.slice(
      css.lastIndexOf('@media (prefers-reduced-motion: reduce)', idx),
      idx + 400
    );
    expect(block).toContain('.hub-walker');
    expect(css).toContain('animation: hub-walker-idle');
  });

  it('paints the blue start-room marker promised by the map legend', () => {
    expect(minimap).not.toContain("&& room.kind !== 'start'");
    expect(minimap).toContain('KIND_COLOR.start');
  });

  it('never dereferences a missing head icon colour', () => {
    expect(look).not.toMatch(/ICON_COLORS\.(scout_hood|iron_helm|oracle_circlet|void_visor)\.hue/);
    const items = JSON.parse(readFileSync(join(__dirname, '../src/data/equipment.json'), 'utf8'))
      .items as Array<{ id: string; slot: string }>;
    const colors = JSON.parse(
      readFileSync(join(__dirname, '../src/data/relic_colors.json'), 'utf8')
    ) as Record<string, unknown>;
    for (const item of items.filter((i) => i.slot === 'head'))
      expect(colors[item.id], `no colour for ${item.id}`).toBeDefined();
  });

  it('derives cape looks from every cape in equipment.json', () => {
    expect(look).toContain("item.slot === 'cape'");
  });

  it('does not gift back the relic just surrendered at full trust', () => {
    const settled = applyRelicRequest(
      {
        echoes: 0,
        vault: ['rusted_edge', 'echo_dagger', 'choir_staff'],
        trust: { archivist: 2 },
        trustGifted: [],
        quests: { claimed: [] },
        relicRequests: [],
      },
      'archivist'
    )!;
    expect(settled.trust.archivist).toBe(3);
    expect(settled.gift).toBeDefined();
    expect(settled.gift).not.toBe('choir_staff');
    expect(settled.vault).not.toContain('choir_staff');
  });
});
