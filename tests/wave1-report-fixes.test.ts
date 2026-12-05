import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { enemyHabitats } from '../src/sim/content';
import { reforgeScale } from '../src/sim/equipment';
import { QUESTS } from '../src/sim/quests';
import { modSummary } from '../src/ui/Screens';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');

describe('wave one report fixes', () => {
  it('does not list guardians in boss-only arena sections', () => {
    for (const [id, section] of [
      ['clockwork_regent', 6],
      ['thorn_matriarch', 12],
      ['bone_tyrant', 18],
      ['hollow_behemoth', 21],
    ] as const)
      expect(enemyHabitats(id).some((h) => h.section === section), `${id} section ${section}`).toBe(false);
  });

  it('names the eighteen-guardian quest consistently', () => {
    expect(QUESTS.find((q) => q.id === 'sixteen_lights')!.name).toBe('Eighteen Lights');
  });

  it('shows the same reforge payoff the sim grants for +1 mods', () => {
    // Wave 36: a +1 integer mod grows by one per rank, so rank 3 shows +4.
    expect(modSummary({ maxPotions: 1 }, reforgeScale(3))).toBe('+4 potion capacity');
    expect(modSummary({ boltPierce: 1 }, reforgeScale(1))).toBe('+2 bolt pierce');
  });

  it('stills the trinket orb under reduced motion', () => {
    const actor = read('../src/view/ActorView.ts');
    const start = actor.indexOf('const orb = this.trinketOrb;');
    expect(actor.slice(start, start + 700)).toContain('prefersReducedMotion()');
  });
});
