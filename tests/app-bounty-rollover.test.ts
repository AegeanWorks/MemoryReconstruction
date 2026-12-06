import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultMeta } from '../src/save/SaveStore';
import { bountyForDay, claimDailyBounty, claimWeeklyBounty } from '../src/sim/quests';

const app = readFileSync(join(__dirname, '../src/app/App.ts'), 'utf8');

function guardBlock(marker: string): string {
  const start = app.indexOf(marker);
  expect(start).toBeGreaterThanOrEqual(0);
  return app.slice(start, start + 520);
}

describe('recurring bounty rollover', () => {
  it('daily: claiming yesterday leaves a stale true flag that would block today', () => {
    const d1 = '2026-11-23';
    const d2 = '2026-11-24';
    let meta = defaultMeta();
    meta = { ...meta, dailyBounty: { key: d1, kills: 12, claimed: false, choice: 0 } };
    const settled = claimDailyBounty(meta, d1);
    expect(settled).toBeDefined();
    meta = { ...meta, ...settled };

    // The stored flag is still true from yesterday; the day-scoped reset is false.
    expect(meta.dailyBounty.claimed).toBe(true);
    expect(bountyForDay(meta.dailyBounty, d2)).toEqual({ key: d2, kills: 0, claimed: false, choice: 0 });
  });

  it('weekly: claiming last week leaves a stale true flag that would block this week', () => {
    const w1 = '2026-W47';
    const w2 = '2026-W48';
    let meta = defaultMeta();
    meta = { ...meta, weeklyBounty: { key: w1, kills: 40, claimed: false, choice: 0 } };
    const settled = claimWeeklyBounty(meta, w1);
    expect(settled).toBeDefined();
    meta = { ...meta, ...settled };

    expect(meta.weeklyBounty.claimed).toBe(true);
    expect(bountyForDay(meta.weeklyBounty, w2)).toEqual({ key: w2, kills: 0, claimed: false, choice: 0 });
  });

  it('scopes the daily kill guard to the current day', () => {
    const block = guardBlock('const key = dailyKey();');
    expect(block).toContain('bountyForDay(this.meta.dailyBounty, key)');
    expect(block).not.toContain('!this.meta.dailyBounty.claimed');
  });

  it('scopes the weekly kill guard to the current week', () => {
    const block = guardBlock('const week = weeklyKey();');
    expect(block).toContain('bountyForDay(this.meta.weeklyBounty, week)');
    expect(block).not.toContain('!this.meta.weeklyBounty.claimed');
  });
});
