import { describe, expect, it } from 'vitest';
import { objectiveLine } from '../src/ui/Hud';
import type { World } from '../src/sim/world';

/** The objective line only reads `floorObjectives`, so a stub is enough. */
function worldWith(goal: Record<string, boolean | number>): World {
  return { floorObjectives: () => goal } as unknown as World;
}

const base = {
  roomsCleared: 2,
  roomsTotal: 4,
  chestFound: true,
  chestUsed: false,
  wellFound: true,
  wellUsed: false,
  archiveFound: true,
  archiveUsed: false,
  complete: false,
  claimed: false,
};

describe('the floor objective line', () => {
  it('names only rooms and the chest as gating the bonus', () => {
    const line = objectiveLine(worldWith(base));
    expect(line).toContain('Rooms 2/4');
    expect(line).toContain('Chest ○');
    expect(line).toContain('Full clear for bonus');
  });

  it('marks the well and archive as optional, not part of the clear', () => {
    const line = objectiveLine(worldWith(base));
    expect(line).toContain('optional: Well ○ Archive ○');
    // The gating phrase must not sit after the optional extras.
    expect(line.indexOf('Full clear for bonus')).toBeLessThan(line.indexOf('optional:'));
  });

  it('drops each extra once it is used', () => {
    expect(objectiveLine(worldWith({ ...base, wellUsed: true }))).toContain('optional: Archive ○');
    expect(objectiveLine(worldWith({ ...base, wellUsed: true, archiveUsed: true }))).not.toContain(
      'optional:'
    );
  });

  it('reports the bonus as ready only when the world says so', () => {
    const ready = objectiveLine(worldWith({ ...base, complete: true }));
    expect(ready).toContain('Bonus ready');
    expect(ready).not.toContain('Full clear for bonus');
  });

  it('replaces the line entirely once claimed', () => {
    expect(objectiveLine(worldWith({ ...base, claimed: true }))).toBe('Floor restored · bonus claimed');
  });
});
