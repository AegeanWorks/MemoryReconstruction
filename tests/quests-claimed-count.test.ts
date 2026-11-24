import { describe, expect, it } from 'vitest';
import { QUESTS, claimedChapterCount } from '../src/sim/quests';

const FIRST = QUESTS[0].id;
const SECOND = QUESTS[1].id;

describe('claimedChapterCount reports the chapters the log actually shows', () => {
  it('counts a repeated claimed id once', () => {
    expect(claimedChapterCount([FIRST, FIRST, SECOND])).toBe(2);
  });

  it('ignores an id the game does not define', () => {
    // The Notice Board prints this as "N chapters kept" beside the quest log,
    // which lists only real chapters; an invented id must not inflate it.
    expect(claimedChapterCount([FIRST, 'invented_chapter'])).toBe(1);
  });

  it('counts nothing for an empty or entirely invented list', () => {
    expect(claimedChapterCount([])).toBe(0);
    expect(claimedChapterCount(['invented_chapter', 'invented_chapter'])).toBe(0);
  });

  it('counts every real chapter regardless of order', () => {
    const all = QUESTS.map((quest) => quest.id);
    expect(claimedChapterCount([...all].reverse())).toBe(QUESTS.length);
  });
});
