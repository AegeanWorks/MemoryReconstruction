import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const json = (path: string): unknown => JSON.parse(read(path)) as unknown;
const screens = read('../src/ui/Screens.ts');
const app = read('../src/app/App.ts');
const log = screens.slice(screens.indexOf('export function questLogScreen'), screens.indexOf('export function ', screens.indexOf('export function questLogScreen') + 10));

describe('shipped data and remembered view state', () => {
  it('mirrors the full canonical equipment table into assets/data', () => {
    expect(json('../assets/data/equipment.json')).toEqual(json('../src/data/equipment.json'));
  });

  it('advertises the equipment mirror so regeneration keeps it in step', () => {
    const manifest = json('../assets/manifest.json') as { data: Record<string, string> };
    expect(manifest.data.equipment).toBe('data/equipment.json');
  });

  it('seeds and remembers the quest log tab across re-renders', () => {
    expect(log).toContain('initialTab?:');
    expect(log).toContain("show(opts.initialTab ?? 'all')");
    expect(log).toContain('opts.onTab?.(tab.key)');
    expect(app).toContain('initialTab: this.questLogTab');
    expect(app).toContain('this.questLogTab = key');
  });
});
