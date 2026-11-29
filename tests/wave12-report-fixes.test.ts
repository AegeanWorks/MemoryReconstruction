import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SaveStore, defaultMeta, type KeyValueStore, type Meta } from '../src/save/SaveStore';

const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');
const screens = read('src/ui/Screens.ts');
const app = read('src/app/App.ts');
const actor = read('src/view/ActorView.ts');
const css = read('src/ui/ui.css');

class MemoryStore implements KeyValueStore {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

function loadDamaged(mutate: (meta: Record<string, any>) => void): Meta {
  const storage = new MemoryStore();
  const meta: Record<string, any> = { ...defaultMeta() };
  mutate(meta);
  storage.setItem('memory-reconstruction.slot1.meta.v1', JSON.stringify(meta));
  return new SaveStore(storage).loadMeta();
}

describe('wave twelve report fixes', () => {
  it('consumes a notice after showing it once', () => {
    expect(screens).toContain('this.pendingNotice = undefined;');
  });

  it('sends one combined notice per full-trust handler', () => {
    const slice = app.slice(
      app.indexOf('private showNpc('),
      app.indexOf('private showSanctuaryMenu(')
    );
    expect((slice.match(/this\.screens\.notice\(/g) ?? []).length).toBe(3);
  });

  it('holds the invulnerability blink under reduced motion', () => {
    const blink = actor.slice(
      actor.indexOf('const blinking ='),
      actor.indexOf('this.drawPlayerAura(')
    );
    expect(blink).toContain('prefersReducedMotion()');
    expect(blink).toContain('0.45');
  });

  it('fades the death alpha by elapsed time, not frame count', () => {
    const start = actor.indexOf('a.body.alpha =');
    const fade = actor.slice(start, actor.indexOf(': 1;', start));
    expect(fade).toMatch(/a\.body\.alpha\s*-\s*dt\s*\*/);
    expect(fade).not.toMatch(/-\s*0\.02/);
  });

  it('keeps earned relics and ranks when one vault entry is damaged', () => {
    const meta = loadDamaged((m) => {
      m.vault = ['ember_ward', 7, 'sun_core'];
      m.relicRanks = { ember_ward: 2, sun_core: 1 };
    });
    expect(meta.vault).toEqual(['ember_ward', 'sun_core']);
    expect(meta.relicRanks).toEqual({ ember_ward: 2, sun_core: 1 });
  });

  it('writes each doll orbit keyframe offset exactly once', () => {
    const block = css.slice(css.indexOf('@keyframes doll-orb'), css.indexOf('.relic-icon'));
    for (const offset of ['62.5%', '87.5%'])
      expect((block.match(new RegExp(offset.replace('.', '\\.'), 'g')) ?? []).length, offset).toBe(1);
  });
});
