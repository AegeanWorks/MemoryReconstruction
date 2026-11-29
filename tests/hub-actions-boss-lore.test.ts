import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const screens = read('../src/ui/Screens.ts');
const start = screens.indexOf('export function sanctuaryScreen');
const hub = screens.slice(start, screens.indexOf('export function reliquaryScreen'));

describe('fresh-save hub actions and boss lore', () => {
  it('omits dead Continue and Rest actions from the Sanctuary hub', () => {
    expect(hub).toMatch(/opts\.canContinue\s*\?\s*button\('Continue Expedition'/);
    expect(hub).not.toContain('continueBtn.disabled =');
    expect(hub).not.toContain('restBtn.disabled =');
  });

  it('backs the Drowned Court ring promise with a ring attack', () => {
    const patterns = read('../src/sim/enemies.ts');
    expect(patterns).toMatch(/abyssal_revenant:\s*\[[^\]]*'ring'/);
  });
});
