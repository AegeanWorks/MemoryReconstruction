import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Input } from '../src/input/Input';

function harness(screenOpen: () => boolean): {
  input: Input;
  key: (code: string) => void;
  menu: string[];
} {
  const listeners = new Map<string, (event: unknown) => void>();
  const target = {
    addEventListener: (kind: string, handler: (event: unknown) => void): void => {
      listeners.set(`target:${kind}`, handler);
    },
  } as unknown as HTMLElement;
  const fakeWindow = {
    addEventListener: (kind: string, handler: (event: unknown) => void): void => {
      listeners.set(kind, handler);
    },
  };
  const fakeDocument = {
    querySelector: (selector: string): Element | null =>
      screenOpen() && selector === '.screen' ? ({} as Element) : null,
  };
  vi.stubGlobal('window', fakeWindow);
  vi.stubGlobal('document', fakeDocument);
  vi.stubGlobal('navigator', { getGamepads: () => [] });
  const menu: string[] = [];
  const input = new Input(target, (action) => menu.push(action));
  return {
    input,
    key: (code) => listeners.get('keydown')?.({ code, repeat: false, preventDefault() {} }),
    menu,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the strike key never opens the journal', () => {
  it('strikes on J without routing a quests menu action during play', () => {
    const { input, key, menu } = harness(() => false);
    key('KeyJ');
    expect(input.frame(0, 0, () => ({ x: 0, y: 0 })).attack).toBe(true);
    expect(menu).not.toContain('quests');
    expect(menu).toEqual([]);
  });

  it('still lets J close the journal while a screen is open', () => {
    const { key, menu } = harness(() => true);
    key('KeyJ');
    expect(menu).toEqual(['quests']);
  });

  it('keeps the other menu keys routed during play', () => {
    const { key, menu } = harness(() => false);
    key('Escape');
    key('Tab');
    key('KeyI');
    expect(menu).toEqual(['pause', 'map', 'inventory']);
  });
});

describe('the controls screen documents the keys it omits from the game', () => {
  const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
  const rows = screens.slice(screens.indexOf('export function controlsScreen'));

  it('lists the rage stance on X', () => {
    expect(rows).toMatch(/\[\s*'X',[^\]]*Rage stance/);
  });

  it('points at the pause menu for the quest log', () => {
    expect(rows).toMatch(/\['Pause → Quests',[^\]]*quest log/);
  });

  it('leaves J documented as the strike key', () => {
    expect(rows).toMatch(/\[\s*'Left click \/ J',[\s\S]{0,240}?Strike/);
  });
});
