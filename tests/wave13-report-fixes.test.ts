import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = readFileSync(join(__dirname, '../src/view/Effects.ts'), 'utf8');
const actor = readFileSync(join(__dirname, '../src/view/ActorView.ts'), 'utf8');
const app = readFileSync(join(__dirname, '../src/app/App.ts'), 'utf8');
const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
import { SaveStore, defaultMeta, type KeyValueStore, type Meta } from '../src/save/SaveStore';

describe('wave thirteen report fixes', () => {
  it('scales the spear lance for the committed finisher', () => {
    const start = src.indexOf("if (s.weapon === 'spear')");
    const spear = src.slice(start, src.indexOf('continue;', start));
    expect(spear).toContain('finisher');
  });

  it('uses the shared spear-aware finisher predicate', () => {
    expect(src).toMatch(
      /const finisher = s\.combo === \(s\.weapon === 'greatsword' \|\| s\.weapon === 'spear'/
    );
  });

  it('holds item pickup motion under reduced motion', () => {
    const pickups = actor.slice(
      actor.indexOf('private syncPickups('),
      actor.indexOf('private syncInteractables(')
    );
    expect(pickups).toContain('prefersReducedMotion()');
  });

  it('counts live fragments in the in-run quest snapshot', () => {
    const start = app.indexOf('private questSnapshotNow(');
    expect(app.slice(start, start + 900)).toContain('fragmentsFound');
  });

  it('repairs quest id lists entry by entry', () => {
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
    meta.quests = { accepted: ['names', null], claimed: ['names', 42, 'edges'], acceptedAt: {} };
    storage.setItem('memory-reconstruction.slot1.meta.v1', JSON.stringify(meta));
    const loaded: Meta = new SaveStore(storage).loadMeta();
    expect(loaded.quests.accepted).toEqual(['names']);
    expect(loaded.quests.claimed).toEqual(['names', 'edges']);
  });

  it('tells the truth about overflow vault relics', () => {
    const block = screens.slice(
      screens.indexOf('export function reliquaryScreen('),
      screens.indexOf('export function cairnScreen(')
    );
    expect(block).not.toContain('every other vault relic still travels with you');
    expect(block).toContain('homeStayNote(');
  });

  it('updates the accessible name when a destructive button is armed', () => {
    const block = screens.slice(
      screens.indexOf('export function confirmButton('),
      screens.indexOf('export function rowActionLabel(')
    );
    expect(block).toContain("setAttribute('aria-label', confirmLabel)");
  });
});
