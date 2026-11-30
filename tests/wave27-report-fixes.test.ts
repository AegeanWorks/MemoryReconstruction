import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ARMOR_LOOKS, recolorPixels } from '../src/view/gearLook';
import { echoCount } from '../src/ui/Screens';
import { SaveStore, defaultMeta, type KeyValueStore } from '../src/save/SaveStore';
const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');

describe('wave twenty seven report fixes', () => {
  it('dyes robe-band pixels in rows 26-29', () => {
    for (const look of Object.values(ARMOR_LOOKS)) {
      const data = new Uint8ClampedArray(64 * 64 * 4);
      for (let row = 26; row <= 29; row++) data.set([52, 62, 108, 255], (row * 64 + 30) * 4);
      for (let row = 7; row <= 17; row++) data.set([52, 62, 108, 255], (row * 64 + 30) * 4);
      recolorPixels(data, look, 64);
      expect([...data.slice((28 * 64 + 30) * 4, (28 * 64 + 30) * 4 + 3)]).not.toEqual([
        52, 62, 108,
      ]);
      expect([...data.slice((10 * 64 + 30) * 4, (10 * 64 + 30) * 4 + 3)]).toEqual([52, 62, 108]);
    }
  });

  it('tints the dash burst with the held stance palette', () => {
    const fx = read('src/view/Effects.ts');
    const start = fx.indexOf("case 'dash':");
    const block = fx.slice(start, fx.indexOf("case 'bolt':"));
    expect(block).toContain("e.weapon === 'spear'");
    expect(block).toContain('0xa8f6ff');
    expect(block).toContain("e.weapon === 'greatsword'");
    expect(read('src/sim/events.ts')).toMatch(/type: 'dash'[\s\S]{0,80}weapon/);
  });

  it('holds hazard FX under reduced motion', () => {
    const actor = read('src/view/ActorView.ts');
    const block = actor.slice(
      actor.indexOf('private drawHazards('),
      actor.indexOf('private drawBarrel(')
    );
    expect(block).toContain('prefersReducedMotion()');
    expect(block).toContain('const still = prefersReducedMotion()');
  });

  it('floors fractional section and score values in recovery', () => {
    const storage = {
      data: new Map<string, string>(),
      getItem(k: string) {
        return this.data.get(k) ?? null;
      },
      setItem(k: string, v: string) {
        this.data.set(k, v);
      },
      removeItem(k: string) {
        this.data.delete(k);
      },
    };
    const meta: any = { ...defaultMeta(), fragments: [1] };
    meta.runHistory = [{ depth: 2.7, score: 10.9, won: true, date: '2026-11-01' }];
    meta.lastRun = { depth: 3.8, score: 9.2, won: false, feats: [] };
    storage.setItem('memory-reconstruction.slot1.meta.v1', JSON.stringify(meta));
    const loaded = new SaveStore(storage as KeyValueStore).loadMeta();
    expect(loaded.runHistory[0].depth).toBe(2);
    expect(loaded.runHistory[0].score).toBe(10);
    expect(loaded.lastRun!.depth).toBe(3);
    expect(loaded.lastRun!.score).toBe(9);
  });

  it('teaches the authored stance names in Controls', () => {
    const screens = read('src/ui/Screens.ts');
    expect(screens).toContain('WEAPONS.map((w) => w.name.toLowerCase())');
    expect(screens).not.toContain('Switch weapon: sword, spear, greatsword (D-pad)');
  });

  it('pluralises live echo totals', () => {
    expect(echoCount(1)).toBe('1 echo');
    expect(echoCount(2)).toBe('2 echoes');
    const screens = read('src/ui/Screens.ts');
    expect((screens.match(/echoCount\(/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });
});
