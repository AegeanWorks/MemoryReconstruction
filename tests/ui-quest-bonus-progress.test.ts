import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { questBonus } from '../src/sim/quests';
import type { QuestDef } from '../src/sim/quests';
import { questBonusNote } from '../src/ui/Screens';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const screens = read('../src/ui/Screens.ts');
const app = read('../src/app/App.ts');

const killQuest: QuestDef = {
  id: 'audit_kills',
  npcId: 'smith',
  name: 'Audit task',
  text: 'A task with a stretch goal.',
  kind: 'kills',
  target: 10,
  rewardEchoes: 100,
};

/** A quest whose 20% stretch is clamped away by the kind's cap. */
const cappedQuest: QuestDef = { ...killQuest, id: 'audit_fragments', kind: 'fragments', target: 40 };

describe('the NPC dialogue states progress toward the quest bonus', () => {
  it('has a bonus to show in the first place', () => {
    expect(questBonus(killQuest)).toEqual({ target: 12, echoes: 40 });
    expect(questBonus(cappedQuest)).toBeUndefined();
  });

  it('is silent for a quest with no bonus tier', () => {
    expect(questBonusNote(cappedQuest, 99)).toBeNull();
  });

  it('shows the live count climbing toward the bonus target', () => {
    expect(questBonusNote(killQuest, 4)).toBe(' · bonus 4/12 (+40 echoes)');
    expect(questBonusNote(killQuest, 10)).toBe(' · bonus 10/12 (+40 echoes)');
    expect(questBonusNote(killQuest, 11)).toBe(' · bonus 11/12 (+40 echoes)');
  });

  it('clamps the count at the bonus target instead of overshooting', () => {
    expect(questBonusNote(killQuest, 20)).toBe(' · bonus 12/12 (+40 echoes)');
  });

  it('no longer prints a bare, static bonus target', () => {
    const note = questBonusNote(killQuest, 11)!;
    expect(note).not.toContain('bonus +40 at 12');
    expect(note).toContain('11/12');
  });

  it('is wired into the dialogue line and fed unclamped progress by the app', () => {
    expect(screens).toContain('questBonusNote(');
    const dialogue = screens.slice(screens.indexOf('export function dialogueScreen('));
    const cpNote = dialogue.slice(0, dialogue.indexOf("class: 'cp-note'") + 500);
    expect(cpNote).toContain('questBonusNote(');
    const showNpc = app.slice(app.indexOf('private showNpc('), app.indexOf('private showNpc(') + 2000);
    expect(showNpc).toContain('questRawProgress(quest, snapshot)');
    expect(showNpc).not.toContain('questProgress(quest, snapshot)');
  });
});
