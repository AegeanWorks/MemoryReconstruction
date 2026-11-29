import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
const start = screens.indexOf('export function inventoryScreen');
const inventory = screens.slice(start, screens.indexOf('export function ', start + 10));

describe('Relics subtitle reflects the checkpoint bank', () => {
  it('does not claim every relic is lost on death', () => {
    expect(inventory).not.toMatch(/lost on death/i);
    expect(inventory).toContain('kinds banked at a checkpoint survive a fall');
  });
});
