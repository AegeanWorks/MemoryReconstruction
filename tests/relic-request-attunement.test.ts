import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const screens = read('../src/ui/Screens.ts');
const app = read('../src/app/App.ts');
const slice = (from: string, to: string): string => screens.slice(screens.indexOf(from), screens.indexOf(to));
const reliquary = slice('export function reliquaryScreen', '/** Choose which long-term aspect');
const dialogue = slice('export function dialogueScreen', 'export function sanctuaryMenuScreen');

describe('relic request and attunement state', () => {
  it('offers a way to clear an attunement', () => {
    expect(reliquary).toContain('onAttune: (defId: string | null) => void');
    expect(reliquary).toContain('opts.onAttune(null)');
    expect(app).toContain('attuneRelic(this.meta, defId)');
  });

  it('does not promise a trust heart at full trust', () => {
    expect(dialogue).toContain('trustFull');
    expect(dialogue).toContain('trust already full');
    expect(app).toContain('trustFull: trust >= 3');
  });
});
