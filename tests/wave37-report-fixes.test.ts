import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (p: string): string => readFileSync(join(__dirname, p), 'utf8');
const screens = read('../src/ui/Screens.ts');
const css = read('../src/ui/ui.css');
const start = screens.indexOf('export function dialogueScreen(');
const dialogue = screens.slice(start, screens.indexOf('export function sanctuaryMenuScreen', start));

function ruleBody(selector: string): string {
  const at = css.indexOf(selector + ' {');
  expect(at, selector).toBeGreaterThanOrEqual(0);
  const open = css.indexOf('{', at);
  return css.slice(open + 1, css.indexOf('}', open));
}

const GIVE_HEAD = 'confirmButton(';
const GIVE_LABEL = 'Give ' + '$' + '{opts.wantedRelic.name}';

describe('wave37: the NPC talk menu is one readable conversation card', () => {
  it('builds a single card: header, speech, quest, tribute, request, stories, footer', () => {
    for (const marker of [
      'dialogue-card',
      'dialogue-speech',
      'dialogue-quest',
      'dialogue-progress-fill',
      'dialogue-tribute',
      'dialogue-stories',
      'dialogue-footer',
    ]) {
      expect(dialogue, marker).toContain(marker);
    }
    const speech = dialogue.indexOf('dialogue-speech');
    const tribute = dialogue.indexOf('dialogue-tribute');
    const footer = dialogue.indexOf('dialogue-footer');
    expect(tribute).toBeGreaterThan(speech);
    expect(footer).toBeGreaterThan(tribute);
    expect(dialogue.indexOf('After the task')).toBeGreaterThan(speech);
    expect(dialogue.indexOf('After the task')).toBeLessThan(dialogue.indexOf('dialogue-quest'));
  });

  it('reads in sentence case sans, not all-caps display serif', () => {
    const line = ruleBody('.dialogue-line');
    expect(line).toContain('var(--sans)');
    expect(line).not.toContain('var(--serif)');
    expect(line).toMatch(/text-transform:\s*none/);
  });

  it('draws the quest progress as a bar with the bonus tick, and says what is left', () => {
    expect(dialogue).toContain('dialogue-progress');
    expect(dialogue).toContain('width:' + '$' + '{');
    expect(dialogue).toContain('dialogue-progress-bonus');
    expect(dialogue).toContain('to go');
    expect(dialogue).toContain('dialogue-rush');
    expect(ruleBody('.dialogue-progress-fill')).toContain('width');
  });

  it('keeps the settlement contracts the older waves pinned', () => {
    const noteAt = dialogue.indexOf("class: 'cp-note'");
    expect(noteAt).toBeGreaterThanOrEqual(0);
    expect(dialogue.slice(noteAt, noteAt + 500)).toContain('questBonusNote(');
    expect(dialogue).toContain(GIVE_HEAD);
    expect(dialogue).toContain(GIVE_LABEL);
    expect(dialogue).toContain('trust already full');
    expect(dialogue).toContain('Ask about the road');
    expect(dialogue).toContain('dialogue-hint');
  });
});
