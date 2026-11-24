import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const screens = read('../src/ui/Screens.ts');
const app = read('../src/app/App.ts');

describe('death screen retry action', () => {
  it('offers a retry only when a checkpoint actually exists', () => {
    const start = screens.indexOf('export function deathScreen(');
    const menu = screens.slice(start, start + 3200);
    const retry = menu.indexOf('Retry from Section');
    expect(retry).toBeGreaterThanOrEqual(0);
    const around = menu.slice(Math.max(0, retry - 120), retry + 120);
    expect(around).toContain('opts.hasCheckpoint');
  });

  it('derives that flag from the checkpoint depth', () => {
    expect(app).toContain('hasCheckpoint: checkpoint > 0');
  });

  it('keeps the sanctuary and start-over actions unconditional', () => {
    expect(screens).toContain("button('Return to Sanctuary', opts.onSanctuary");
    expect(screens).toContain("button('Start from the Beginning', opts.onBeginning");
  });
});
