import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
const start = screens.indexOf('export function expeditionScreen');
const expedition = screens.slice(start, screens.indexOf('export function ', start + 10));

describe('Set Out never silently discards a run', () => {
  it('confirms checkpoint starts when an expedition is already saved', () => {
    expect(expedition).toContain("'Discard saved run?'");
    expect(expedition).toMatch(/opts\.saved\s*\?\s*confirmButton/);
  });

  it('pins the confirmButton call sites', () => {
    const calls = screens.match(/confirmButton\(/g) ?? [];
    expect(calls.length).toBe(10);
  });
});
