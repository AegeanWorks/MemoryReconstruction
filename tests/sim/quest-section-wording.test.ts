import { describe, expect, it } from 'vitest';
import { QUESTS, questBonus } from '../../src/sim/quests';

const ORDINALS: Record<string, number> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
  eleventh: 11,
  twelfth: 12,
  thirteenth: 13,
  fourteenth: 14,
  fifteenth: 15,
  sixteenth: 16,
  seventeenth: 17,
  eighteenth: 18,
  nineteenth: 19,
  twentieth: 20,
  'twenty-first': 21,
  'twenty-second': 22,
  'twenty-third': 23,
  'twenty-fourth': 24,
  'twenty-fifth': 25,
  'twenty-sixth': 26,
  'twenty-seventh': 27,
};

/** The section a depth quest names in its prose, written as a word or a digit. */
function namedSection(text: string): number | undefined {
  const word = text.match(/\bthe ([a-z-]+) section\b/i)?.[1]?.toLowerCase();
  if (word) return ORDINALS[word];
  const digit = text.match(/\bsection (\d+)\b/i)?.[1];
  return digit ? Number(digit) : undefined;
}

describe('depth quest section wording', () => {
  it('names a section for every depth quest', () => {
    const depthQuests = QUESTS.filter((quest) => quest.kind === 'depth');
    expect(depthQuests.length).toBeGreaterThan(0);
    for (const quest of depthQuests) {
      expect(namedSection(quest.text), quest.id).toBeDefined();
    }
  });

  it('names exactly the section the sim checks', () => {
    for (const quest of QUESTS.filter((q) => q.kind === 'depth')) {
      // questRawProgress reads bestDepth, which is the one-based section number.
      expect(namedSection(quest.text), quest.id).toBe(quest.target);
    }
  });

  it('keeps a reachable bonus tier on every depth quest', () => {
    for (const quest of QUESTS.filter((q) => q.kind === 'depth')) {
      expect(questBonus(quest), quest.id).toBeDefined();
    }
  });
});
