import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NO_INPUT } from '../../src/sim/entities';
import { createRun } from '../../src/sim/run';
import { World } from '../../src/sim/world';

const DT = 1 / 60;

function denied(events: unknown[], action: string): boolean {
  return (events as Array<Record<string, unknown>>).some(
    (event) => event.type === 'actionDenied' && event.action === action
  );
}

describe('denied actions emit a cue event', () => {
  it('reports a dash with no charges', () => {
    const world = new World(createRun(7, []));
    world.enemies.length = 0;
    world.player.dashCharges = 0;
    const events = world.step({ ...NO_INPUT, dash: true, moveX: 1 }, DT);
    expect(denied(events, 'dash')).toBe(true);
  });

  it('reports a bolt without mana', () => {
    const world = new World(createRun(7, []));
    world.enemies.length = 0;
    world.player.mana = 0;
    world.player.boltCooldown = 0;
    const events = world.step({ ...NO_INPUT, bolt: true }, DT);
    expect(denied(events, 'bolt')).toBe(true);
  });

  it('reports a bomb, trap, flask, mana flask and art that cannot fire', () => {
    const cases = [
      { input: { bomb: true }, action: 'bomb', setup: (w: World) => void (w.player.bombs = 0) },
      { input: { trap: true }, action: 'trap', setup: (w: World) => void (w.player.traps = 0) },
      {
        input: { potion: true },
        action: 'potion',
        setup: (w: World) => void (w.player.potions = 0),
      },
      {
        input: { manaPotion: true },
        action: 'manaPotion',
        setup: (w: World) => void (w.player.manaPotions = 0),
      },
      {
        input: { art: true },
        action: 'art',
        setup: (w: World) => void (w.player.artCooldown = 2),
      },
    ];
    for (const { input, action, setup } of cases) {
      const world = new World(createRun(7, []));
      world.enemies.length = 0;
      setup(world);
      const events = world.step({ ...NO_INPUT, ...input }, DT);
      expect(denied(events, action), `${action} should report a denied input`).toBe(true);
    }
  });

  it('has a Sound case for the denied event', () => {
    const sound = readFileSync(join(__dirname, '../../src/audio/Sound.ts'), 'utf8');
    expect(sound).toContain("case 'actionDenied'");
    expect(sound).toContain('DENIED_AUDIO[e.action]');
  });
});
