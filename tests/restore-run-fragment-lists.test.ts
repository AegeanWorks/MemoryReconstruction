import { describe, expect, it } from 'vitest';
import { createRun, restoreRun } from '../src/sim/run';
import { MEMORY_FRAGMENTS } from '../src/sim/content';

const FIRST = MEMORY_FRAGMENTS[0].id;
const SECOND = MEMORY_FRAGMENTS[1].id;

function restoredWith(mutate: (run: Record<string, any>) => void) {
  const run = createRun(1, []) as unknown as Record<string, any>;
  mutate(run);
  return restoreRun(JSON.parse(JSON.stringify(run)))!;
}

describe('restoreRun keeps the fragment lists a set of real memories', () => {
  it('counts a repeated pickup once in fragmentsFound', () => {
    // The in-run HUD prints fragmentsFound.length as "N memories this run",
    // and the death screen prints the same number, so a repeated id read as
    // two memories recovered when only one was.
    const restored = restoredWith((run) => {
      run.fragmentsFound = [FIRST, FIRST, SECOND];
    });
    expect(restored.fragmentsFound).toEqual([FIRST, SECOND]);
  });

  it('drops entries that are not fragment ids at all', () => {
    const restored = restoredWith((run) => {
      run.fragmentsFound = [FIRST, 7, null, 'invented_fragment'];
    });
    expect(restored.fragmentsFound).toEqual([FIRST]);
  });

  it('cleans knownFragments the same way', () => {
    const restored = restoredWith((run) => {
      run.knownFragments = [SECOND, SECOND, 'invented_fragment'];
    });
    expect(restored.knownFragments).toEqual([SECOND]);
  });

  it('leaves a healthy run untouched', () => {
    const restored = restoredWith((run) => {
      run.fragmentsFound = [SECOND, FIRST];
      run.knownFragments = [FIRST];
    });
    expect(restored.fragmentsFound).toEqual([SECOND, FIRST]);
    expect(restored.knownFragments).toEqual([FIRST]);
  });
});
