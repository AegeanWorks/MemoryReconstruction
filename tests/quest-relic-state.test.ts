import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { QUESTS, questBonus } from '../src/sim/quests';
import { questBonusNote } from '../src/ui/Screens';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const screens = read('../src/ui/Screens.ts');
const board = screens.slice(screens.indexOf('export function noticeBoardScreen'), screens.indexOf('export function questLogScreen'));
const dialogue = screens.slice(screens.indexOf('export function dialogueScreen'), screens.indexOf('export function ', screens.indexOf('export function dialogueScreen') + 10));

describe('quest and relic state', () => {
  it('feeds the notice board raw progress so the bonus counter keeps moving', () => {
    expect(board).toContain('questBonusNote(quest, questRawProgress(quest, snapshot))');
    const quest = QUESTS.find((q) => questBonus(q));
    expect(quest, 'a quest with a bonus tier').toBeDefined();
    const bonus = questBonus(quest!);
    const note = questBonusNote(quest!, bonus!.target - 1);
    expect(note).toContain(`${bonus!.target - 1}/${bonus!.target}`);
  });

  it('confirms before permanently giving away a vault relic', () => {
    expect(dialogue).toMatch(/confirmButton\(\s*`Give \$\{opts\.wantedRelic\.name\}`/);
    expect(dialogue).not.toMatch(/:\s*button\(\s*`Give \$\{opts\.wantedRelic\.name\}`/);
  });
});
