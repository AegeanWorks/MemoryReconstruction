import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { enemyHabitats } from '../src/sim/content';
import { homeStayNote, meditationNote } from '../src/ui/Screens';

const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');
const actor = read('src/view/ActorView.ts');
const effects = read('src/view/Effects.ts');
const events = read('src/sim/events.ts');
const world = read('src/sim/world.ts');
const grid = read('src/ui/InventoryGrid.ts');

describe('wave sixteen report fixes', () => {
  it('stills dash afterimages under reduced motion', () => {
    const dash = actor.slice(
      actor.indexOf("if (p.action === 'dash'"),
      actor.indexOf('this.afterimages.push')
    );
    expect(dash).toContain('prefersReducedMotion()');
  });

  it('stills the Sanctuary lantern glow under reduced motion', () => {
    const lights = actor.slice(
      actor.indexOf('private updateSanctuaryLights('),
      actor.indexOf('private updatePlayer(')
    );
    expect(lights).toContain('prefersReducedMotion()');
  });

  it('plumbs relic identity into the pickup burst', () => {
    expect(events).toMatch(/type: 'pickup'[\s\S]{0,120}defId/);
    expect(world).toMatch(/type: 'pickup'[\s\S]{0,160}defId/);
    const pickup = effects.slice(
      effects.indexOf("case 'pickup':"),
      effects.indexOf("case 'fragmentFound':")
    );
    expect(pickup).toContain('rarity');
  });

  it('hides the drag ghost from assistive tech', () => {
    expect(grid).toContain("ghost.setAttribute('aria-hidden', 'true')");
  });

  it('does not list an arena habitat in the finale section', () => {
    expect(enemyHabitats('thorn_matriarch')).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ section: 27 })])
    );
  });

  it('omits the zero stay-home clause and pluralises correctly', () => {
    expect(homeStayNote(0)).toBe('');
    expect(homeStayNote(1)).toContain('1 stays home');
    expect(homeStayNote(2)).toContain('2 stay home');
  });

  it('only promises a replacement when a boon is carried', () => {
    expect(meditationNote(20, null)).not.toMatch(/again|replaces/);
    expect(meditationNote(20, 'edge')).toMatch(/replaces/);
  });
});
