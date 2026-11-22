import { describe, expect, it } from 'vitest';
import { objectiveSummary } from '../src/ui/Screens';
import type { FloorObjectives } from '../src/sim/world';

function goal(over: Partial<FloorObjectives> = {}): FloorObjectives {
  return {
    roomsCleared: 3,
    roomsTotal: 3,
    chestFound: true,
    chestUsed: true,
    wellFound: true,
    wellUsed: false,
    archiveFound: true,
    archiveUsed: false,
    complete: true,
    claimed: false,
    ...over,
  };
}

describe('the map and pause objective line', () => {
  it('never prints an unused optional stop as if it gated the bonus', () => {
    // The line used to read "Chest opened · Well unused · Archive unread ·
    // bonus ready": two stops presented as outstanding beside a ready bonus,
    // though floorObjectives() only requires the rooms and the chest.
    const line = objectiveSummary(goal());
    expect(line).toContain('bonus ready');
    expect(line).toContain('optional: Well unused · Archive unread');
    const optionalAt = line.indexOf('optional:');
    expect(optionalAt).toBeGreaterThan(line.indexOf('bonus ready'));
  });

  it('drops an optional stop once it has been used', () => {
    const line = objectiveSummary(goal({ wellUsed: true }));
    expect(line).not.toContain('Well');
    expect(line).toContain('optional: Archive unread');
    expect(objectiveSummary(goal({ wellUsed: true, archiveUsed: true }))).not.toContain(
      'optional:'
    );
  });

  it('keeps the rooms and the chest as the stated requirement', () => {
    expect(objectiveSummary(goal({ complete: false, roomsCleared: 2 }))).toContain(
      'full clear for a bonus'
    );
    expect(objectiveSummary(goal({ chestUsed: false }))).toContain('Chest unopened');
  });

  it('says so once the bonus is paid, with no requirements listed', () => {
    expect(objectiveSummary(goal({ claimed: true }))).toBe('Floor restored · bonus claimed');
  });

  it('omits a chest line when the floor has no chest', () => {
    const line = objectiveSummary(goal({ chestFound: false, chestUsed: false }));
    expect(line).not.toContain('Chest');
    expect(line).toContain('bonus ready');
  });
});
