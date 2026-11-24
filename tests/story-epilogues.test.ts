import { describe, expect, it } from 'vitest';
import { NPCS, QUEST_EPILOGUES, questsForNpcList } from '../src/sim/quests';

describe('resident epilogues', () => {
  it('gives every chapter its own closing line', () => {
    for (const npcId of Object.keys(NPCS)) {
      const lines = questsForNpcList(npcId).map((quest) => QUEST_EPILOGUES[quest.id]);
      expect(lines.every(Boolean), `${npcId} has a missing epilogue`).toBe(true);
      expect(new Set(lines).size, `${npcId} repeats an epilogue`).toBe(lines.length);
    }
  });

  it('escalates the Lamplighter finale instead of restating the second chapter', () => {
    const previous = QUEST_EPILOGUES['every_light'];
    const final = QUEST_EPILOGUES['sixteen_lights'];
    expect(previous).toContain('just burn');
    expect(final).not.toContain('just burn');
    expect(final.toLowerCase()).toMatch(/flame|light|carried/);
  });
});
