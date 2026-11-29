import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SaveStore, defaultMeta, type KeyValueStore, type Meta } from '../src/save/SaveStore';

const css = readFileSync(join(__dirname, '../src/ui/ui.css'), 'utf8');
const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
const hud = readFileSync(join(__dirname, '../src/ui/Hud.ts'), 'utf8');
const world = readFileSync(join(__dirname, '../src/sim/world.ts'), 'utf8');
const actorView = readFileSync(join(__dirname, '../src/view/ActorView.ts'), 'utf8');
const generator = readFileSync(join(__dirname, '../scripts/generate_art_assets.py'), 'utf8');

describe('wave fourteen report fixes', () => {
  it('rests the doll orb on its orbit when motion is disabled', () => {
    const blocks = [...css.matchAll(/\.doll-orb\s*\{([^}]*)\}/g)].map((m) => m[1]);
    expect(blocks.some((block) => /transform:\s*translate\(38px,\s*9px\)/.test(block))).toBe(true);
  });

  it('announces every revealed room in the map label', () => {
    const block = screens.slice(
      screens.indexOf('export function mapScreen('),
      screens.indexOf('export function mapScreen(') + 700
    );
    expect(block).toContain('knownRooms(world).size');
    expect(block).toContain("knownCount === 1 ? 'room' : 'rooms'");
  });

  it('pluralises a single recovered memory in the HUD', () => {
    expect(hud).toContain("memor${found === 1 ? 'y' : 'ies'} this run");
  });

  it('does not flag an arena boss as an elite', () => {
    const block = world.slice(
      world.indexOf('private spawnWave('),
      world.indexOf('private spawnStalker(')
    );
    expect(block).not.toContain('enemy.elite = true');
  });

  it('keeps sound history entries when one is corrupt', () => {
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
    const storage = new MemoryStore();
    const meta: Record<string, any> = { ...defaultMeta() };
    meta.runHistory = [
      { depth: 2, score: 100, won: true, date: '2026-11-01' },
      { depth: 2, score: -3, won: false, date: '2026-11-02' },
    ];
    meta.lastRun = { depth: 2, score: 'x', won: false, feats: [] };
    storage.setItem('memory-reconstruction.slot1.meta.v1', JSON.stringify(meta));
    const loaded: Meta = new SaveStore(storage).loadMeta();
    expect(loaded.runHistory.map((entry) => entry.score)).toEqual([100]);
    expect(loaded.lastRun?.depth).toBe(2);
  });

  it('honours the authored archer eye motif', () => {
    const archer = generator.slice(
      generator.indexOf('def _archer('),
      generator.indexOf('def _wisp(')
    );
    expect(archer).not.toContain("eyes='hollow'");
    expect(archer).toContain('style.get("eyes"');
  });

  it('holds projectile tails, mine rings and fuse sparks under reduced motion', () => {
    for (const [start, end] of [
      ['private syncProjectiles(', 'private syncPickups('],
      ['private drawBlasts(', 'private drawBombs('],
      ['private drawBombs(', 'private drawSpawnRune('],
    ]) {
      const slice = actorView.slice(actorView.indexOf(start), actorView.indexOf(end));
      expect(slice, start).toContain('prefersReducedMotion()');
    }
  });
});
