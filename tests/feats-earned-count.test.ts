import { describe, expect, it } from 'vitest';
import { FEATS, earnedFeatCount } from '../src/sim/feats';

const FIRST = FEATS[0].id;
const SECOND = FEATS[1].id;

describe('earnedFeatCount reports the feats the ladder can show', () => {
  it('counts a repeated earned feat once', () => {
    expect(earnedFeatCount([FIRST, FIRST, SECOND])).toBe(2);
  });

  it('ignores an id the game does not define', () => {
    // The hub header prints this beside the feat chips, which list only real
    // feats, so an invented id must not push the count past the total.
    expect(earnedFeatCount([FIRST, 'invented_feat'])).toBe(1);
  });

  it('counts nothing for an empty or entirely invented list', () => {
    expect(earnedFeatCount([])).toBe(0);
    expect(earnedFeatCount(['invented_feat', 'invented_feat'])).toBe(0);
  });

  it('counts every real feat regardless of order', () => {
    const all = FEATS.map((feat) => feat.id);
    expect(earnedFeatCount([...all].reverse())).toBe(FEATS.length);
  });
});
