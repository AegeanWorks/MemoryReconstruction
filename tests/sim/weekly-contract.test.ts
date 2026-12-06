import { describe, expect, it } from 'vitest';
import { defaultMeta, weeklyKey } from '../../src/save/SaveStore';
import { claimWeeklyBounty, weeklyBounty } from '../../src/sim/quests';

const monday = new Date(2026, 10, 16, 12);
const wednesday = new Date(2026, 10, 18, 12);
const nextMonday = new Date(2026, 10, 23, 12);

describe('weekly contracts', () => {
  it('keys a whole ISO week the same and the next week differently', () => {
    expect(weeklyKey(monday)).toMatch(/^\d{4}-W\d{2}$/);
    expect(weeklyKey(monday)).toBe(weeklyKey(wednesday));
    expect(weeklyKey(monday)).not.toBe(weeklyKey(nextMonday));
  });

  it('matches ISO-8601 across year boundaries, including 53-week years', () => {
    // ISO weeks belong to the year that owns their Thursday, so the last days of
    // December can key into the next year and the first days of January into the
    // previous one. 2026 starts on a Thursday, so it has 53 weeks.
    const local = (y: number, m: number, d: number): string => weeklyKey(new Date(y, m - 1, d, 12));
    const cases: Array<[number, number, number, string]> = [
      [2024, 12, 29, '2024-W52'],
      [2024, 12, 30, '2025-W01'],
      [2020, 12, 31, '2020-W53'],
      [2021, 1, 1, '2020-W53'],
      [2019, 12, 30, '2020-W01'],
      [2025, 12, 28, '2025-W52'],
      [2025, 12, 29, '2026-W01'],
      [2026, 1, 1, '2026-W01'],
      [2026, 1, 4, '2026-W01'],
      [2026, 1, 5, '2026-W02'],
      [2026, 12, 31, '2026-W53'],
      [2027, 1, 1, '2026-W53'],
      [2027, 1, 4, '2027-W01'],
    ];
    const wrong = cases
      .map(([y, m, d, want]) => ({ day: `${y}-${m}-${d}`, want, got: local(y, m, d) }))
      .filter(({ want, got }) => got !== want)
      .map(({ day, want, got }) => `${day}: want ${want}, got ${got}`);
    expect(wrong).toEqual([]);
  });

  it('is deterministic for a key and offers forty kills for eight hundred echoes', () => {
    const a = weeklyBounty('2026-W47');
    const b = weeklyBounty('2026-W47');
    expect(a).toEqual(b);
    expect(a.target).toBe(40);
    expect(a.reward).toBe(800);
    expect(a.defId.length).toBeGreaterThan(0);
  });

  it('rotates its mark across weeks', () => {
    const picks = new Set(
      ['2026-W45', '2026-W46', '2026-W47', '2026-W48', '2026-W49', '2026-W50'].map(
        (key) => weeklyBounty(key).defId
      )
    );
    expect(picks.size).toBeGreaterThan(1);
  });

  it('resets progress when the week turns', () => {
    expect(defaultMeta().weeklyBounty).toEqual({ key: '', kills: 0, claimed: false, choice: 0 });
    const progress = { key: '2026-W46', kills: 39, claimed: false, choice: 0 };
    expect(weeklyBounty('2026-W47').target).toBe(40);
    expect(
      claimWeeklyBounty({ echoes: 0, weeklyBounty: progress }, '2026-W47')
    ).toBeUndefined();
  });

  it('pays once when the target is reached', () => {
    const meta = {
      echoes: 10,
      weeklyBounty: { key: '2026-W47', kills: 40, claimed: false, choice: 0 },
    };
    const settled = claimWeeklyBounty(meta, '2026-W47')!;
    expect(settled.reward).toBe(800);
    expect(settled.echoes).toBe(810);
    expect(settled.weeklyBounty.claimed).toBe(true);
    expect(claimWeeklyBounty(settled, '2026-W47')).toBeUndefined();
  });
});
