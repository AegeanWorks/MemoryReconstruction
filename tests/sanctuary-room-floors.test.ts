import { describe, expect, it } from 'vitest';
import { SANCTUARY_BUILDINGS, buildBuildingFloor } from '../src/sim/sanctuary';
import { Deco } from '../src/sim/tiles';

describe('Sanctuary interiors', () => {
  it('paints a themed floor in every resident room', () => {
    for (const building of SANCTUARY_BUILDINGS) {
      const floor = buildBuildingFloor(building);
      const decorated = [...floor.grid.deco].filter((value) => value !== Deco.None).length;
      expect(decorated, `${building.id} (${building.theme}) has no themed decor`).toBeGreaterThan(0);
    }
  });
});
