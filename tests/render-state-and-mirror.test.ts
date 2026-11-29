import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const app = read('../src/app/App.ts');
const generator = read('../scripts/generate_art_assets.py');
const generated = JSON.parse(read('../assets/data/graphics.assets.json')) as unknown;
const mirrored = JSON.parse(read('../src/data/graphics.assets.json')) as unknown;

describe('Sanctuary re-renders keep their place', () => {
  it('captures and restores screen scroll as well as panel scroll', () => {
    const capture = app.slice(app.indexOf('private captureListState'), app.indexOf('private restoreListState'));
    const restore = app.slice(app.indexOf('private restoreListState'), app.indexOf('private renderWithState'));
    expect(capture).toContain('.screen');
    expect(capture).toContain('scrollTop');
    expect(restore).toContain('screen.scrollTop = state.screenTop');
    expect(capture).toContain('label:');
    expect(capture).toContain('buttonIndex:');
  });

  it('uses renderWithState for quests, board, dialogue and restoration', () => {
    expect(app).toContain('private renderWithState(');
    const methods = ['showQuestLog', 'showNoticeBoard', 'showNpc', 'buyRestoration'];
    for (const name of methods) {
      const start = app.indexOf('private ' + name + '(');
      const body = app.slice(start, start + 3200);
      expect(body, name).toContain('renderWithState(');
    }
  });
});

describe('generated graphics mirror', () => {
  it('keeps src/data/graphics.assets.json in step with the generated copy', () => {
    expect(generator).toContain('SRC_DATA / "graphics.assets.json"');
    expect(mirrored).toEqual(generated);
  });
});
