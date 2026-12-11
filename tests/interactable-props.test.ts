import { describe, expect, it } from 'vitest';
import atlasJson from '../src/data/sprite_atlas.json';
import { interactableLook } from '../src/view/ActorView';
import { SANCTUARY_BUILDINGS } from '../src/sim/sanctuary';
import { RESTORATIONS } from '../src/sim/hub';
import { createRun } from '../src/sim/run';
import { World } from '../src/sim/world';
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

  it('produces only dispatchable structure ids in sanctuary rooms', () => {
    // Wave55: placeBuilding gates structure ids on isStationId, so the only
    // ids the sim can produce are the dispatch set; restoration levels change
    // walls/decor only. (Was a fabricated-id pin over a dead art map.)
    const produced = new Set<string>();
    const allMaxed = Object.fromEntries(RESTORATIONS.map((d) => [d.id, d.maxLevel]));
    for (const building of SANCTUARY_BUILDINGS) {
      for (const restorations of [{}, allMaxed]) {
        const w = new World(createRun(9, []), {
          sanctuary: true,
          building: building.id,
          restorations,
        });
        for (const it of w.interactables)
          if (it.kind === 'structure' && it.structureId) produced.add(it.structureId);
      }
    }
    expect([...produced].sort()).toEqual(['armory', 'bulwark', 'hearth', 'training']);
    for (const id of produced) {
      const { prop } = interactableLook(fake('structure', { structureId: id as never }));
      expect(prop.startsWith('station_'), id).toBe(true);
      expect(prop in props, id).toBe(true);
    }
  });
});
