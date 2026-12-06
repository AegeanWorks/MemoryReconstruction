import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CONTRACT_RUN_WINDOW,
  RUSH_FRACTION,
  TRUST_FRACTION_PER_HEART,
  questRewardNote,
  rushBonus,
  trustBonus,
} from '../src/sim/quests';

const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');

describe('the journal states the real quest payout', () => {
  it('names the next-run contract and the trust share', () => {
    expect(questRewardNote(100)).toBe(
      `100 echoes · +50% rush if tracked and crossed within ${CONTRACT_RUN_WINDOW} expeditions · +25% per trust heart`
    );
  });

  it('derives those percentages from the same constants the claim pays', () => {
    expect(rushBonus(100, Date.now())).toBe(Math.round(100 * RUSH_FRACTION));
    expect(trustBonus(100, 1)).toBe(Math.round(100 * TRUST_FRACTION_PER_HEART));
    expect(questRewardNote(100)).toContain(`+${Math.round(RUSH_FRACTION * 100)}%`);
    expect(questRewardNote(100)).toContain(`+${Math.round(TRUST_FRACTION_PER_HEART * 100)}%`);
  });

  it('is used by the journal card instead of a bare reward number', () => {
    expect(screens).toContain('questRewardNote(');
    const start = screens.indexOf("class: 'quest-giver'");
    const giver = screens.slice(start, start + 320);
    expect(giver).toContain('questRewardNote(');
    expect(giver).not.toContain('reward ${quest.rewardEchoes} echoes');
  });
});
