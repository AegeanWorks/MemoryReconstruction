import { describe, expect, it } from 'vitest';
import {
  CORE_MEMORIES,
  MEMORY_FRAGMENTS,
  completedCoreFor,
  fragmentHabitat,
  fragmentsForFloor,
  memoriesProgress,
  type BiomeId,
} from '../../src/sim/content';

const fragmentIds = MEMORY_FRAGMENTS.map((f) => f.id);
const allFragments = new Set(fragmentIds);

describe('lore data integrity', () => {
  it('keeps fragment ids unique with real text', () => {
    expect(new Set(fragmentIds).size).toBe(fragmentIds.length);
    expect(fragmentIds.length).toBe(40);
    for (const fragment of MEMORY_FRAGMENTS) {
      expect(fragment.text.trim().length, `${fragment.id} text`).toBeGreaterThan(0);
    }
  });

  it('gives every fragment a habitat in a real biome', () => {
    const missing = fragmentIds.filter((id) => fragmentHabitat(id) === undefined);
    expect(missing).toEqual([]);
  });

  it('resolves every core reference and leaves no fragment orphaned', () => {
    const seen = new Map<string, string>();
    for (const core of CORE_MEMORIES) {
      expect(core.fragments.length, `${core.id} size`).toBeGreaterThan(0);
      for (const id of core.fragments) {
        expect(allFragments.has(id), `${core.id} references ${id}`).toBe(true);
        expect(seen.has(id), `${id} is claimed twice`).toBe(false);
        seen.set(id, core.id);
      }
    }
    const orphans = fragmentIds.filter((id) => !seen.has(id));
    expect(orphans).toEqual([]);
  });

  it('completes a core only on its final fragment', () => {
    for (const core of CORE_MEMORIES) {
      const before = new Set(core.fragments.slice(0, -1));
      const last = core.fragments[core.fragments.length - 1];
      expect(completedCoreFor(last, before), `${core.id} incomplete`).toBeUndefined();
      const complete = new Set(core.fragments);
      expect(completedCoreFor(last, complete)?.id, `${core.id} complete`).toBe(core.id);
    }
  });

  it('ignores a fragment from another memory', () => {
    const core = CORE_MEMORIES.find((c) => c.fragments.length > 1)!;
    const complete = new Set(core.fragments);
    const foreign = MEMORY_FRAGMENTS.find((f) => !core.fragments.includes(f.id))!;
    expect(completedCoreFor(foreign.id, complete)).toBeUndefined();
  });
});

describe('fragment awards', () => {
  it('awards every unowned fragment exactly once, local biome first', () => {
    const biome = MEMORY_FRAGMENTS[0].biome as BiomeId;
    const queue = fragmentsForFloor(biome, new Set());
    expect(new Set(queue).size).toBe(fragmentIds.length);
    const local = MEMORY_FRAGMENTS.filter((f) => f.biome === biome).map((f) => f.id);
    expect(local.length).toBeGreaterThan(0);
    expect(queue.slice(0, local.length)).toEqual(local);
  });

  it('never re-awards a fragment already recovered', () => {
    const owned = new Set(fragmentIds.slice(0, 7));
    const queue = fragmentsForFloor('ruins', owned);
    expect(queue).toHaveLength(fragmentIds.length - owned.size);
    for (const id of owned) expect(queue).not.toContain(id);
  });

  it('reports progress from the recovered set', () => {
    expect(memoriesProgress([]).complete).toBe(false);
    const all = memoriesProgress(fragmentIds);
    expect(all).toMatchObject({
      fragments: 40,
      totalFragments: 40,
      cores: CORE_MEMORIES.length,
      totalCores: 12,
      complete: true,
    });
  });

  it('marks a core complete only when all of its fragments are owned', () => {
    const core = CORE_MEMORIES.find((c) => c.fragments.length > 1)!;
    const partial = memoriesProgress(core.fragments.slice(0, -1));
    expect(partial.cores).toBe(0);
    const full = memoriesProgress(core.fragments);
    expect(full.cores).toBe(1);
  });
});
