import { describe, expect, it } from 'vitest';
import atlasJson from '../src/data/sprite_atlas.json';
import { interactableLook } from '../src/view/ActorView';
import { SANCTUARY_BUILDINGS } from '../src/sim/sanctuary';
import { RESTORATIONS } from '../src/sim/hub';
import type { Interactable } from '../src/sim/entities';

const props = (atlasJson as { props: Record<string, string> }).props;

/** Every interactable kind the simulation creates (world.ts addInteractable calls). */
const KINDS = [
  'archive',
  'cache',
  'chest',
  'door',
  'ferryman',
  'fountain',
  'gate',
  'lever',
  'merchant',
  'npc',
  'shrine',
  'structure',
  'wayfarer',
  'waystone',
] as const;

function fake(kind: string, extra: Partial<Interactable> = {}): Interactable {
  return { id: 1, kind, x: 0, y: 0, radius: 0, roomId: 0, used: false, ...extra } as Interactable;
}

describe('every interactable draws a prop the atlas holds', () => {
  it('maps each simulated kind to an existing prop sheet', () => {
    // ActorView only adds the sprite `if (texture)`, so a kind whose prop key is
    // missing from the atlas renders as a bare glow - an invisible merchant,
    // chest or waystone - with every existing test still green.
    const missing: string[] = [];
    for (const kind of KINDS) {
      const { prop } = interactableLook(fake(kind));
      if (!(prop in props)) missing.push(`${kind} -> ${prop}`);
    }
    expect(missing).toEqual([]);
  });

  it('maps every Sanctuary resident to a real sprite', () => {
    const missing = SANCTUARY_BUILDINGS.map((b) => b.residentSprite).filter((p) => !(p in props));
    expect(missing).toEqual([]);
  });

  it('gives every restorable structure its own station silhouette', () => {
    // The hub's `structure` interactables carry a restoration id, and the map's
    // own comment promises "every restored station has its own silhouette".
    const missing: string[] = [];
    for (const def of RESTORATIONS) {
      const { prop } = interactableLook(fake('structure', { structureId: def.id as never }));
      if (!(prop in props)) missing.push(`${def.id} -> ${prop}`);
      expect(prop.startsWith('station_'), `${def.id} fell back to shared art`).toBe(true);
    }
    expect(missing).toEqual([]);
  });
});
