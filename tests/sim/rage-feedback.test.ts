import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NO_INPUT } from '../../src/sim/entities';
import type { SimEvent } from '../../src/sim/events';
import { createRun } from '../../src/sim/run';
import { World } from '../../src/sim/world';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');

function rageEvents(events: readonly SimEvent[]): Extract<SimEvent, { type: 'rage' }>[] {
  return events.filter(
    (event): event is Extract<SimEvent, { type: 'rage' }> => event.type === 'rage'
  );
}

describe('rage has an audible and visible cue', () => {
  it('emits the new stance when the key is pressed', () => {
    const world = new World(createRun(99, []));
    const events = world.step({ ...NO_INPUT, rage: true }, 1 / 60);
    expect(rageEvents(events)).toEqual([expect.objectContaining({ type: 'rage', mode: 'frenzy' })]);
    expect(world.player.rage).toBe('frenzy');
  });

  it('emits a stance change on every step of the cycle', () => {
    const world = new World(createRun(99, []));
    const modes: string[] = [];
    for (let i = 0; i < 3; i++) {
      const events = world.step({ ...NO_INPUT, rage: true }, 1 / 60);
      modes.push(...rageEvents(events).map((event) => event.mode));
    }
    expect(modes).toEqual(['frenzy', 'berserker', 'none']);
  });

  it('emits the break cue when frenzy is interrupted', () => {
    const world = new World(createRun(7, []));
    world.player.rage = 'frenzy';
    world.damagePlayer(5, world.player.x + 30, world.player.y, 0);
    expect(world.player.rage).toBe('none');
    const events = world.step(NO_INPUT, 1 / 60);
    expect(rageEvents(events).map((event) => event.mode)).toContain('none');
  });

  it('is answered by both view and audio', () => {
    const effects = read('../../src/view/Effects.ts');
    const sound = read('../../src/audio/Sound.ts');
    expect(effects).toContain("case 'rage':");
    expect(sound).toContain("case 'rage':");
  });
});
