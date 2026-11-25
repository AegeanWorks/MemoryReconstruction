import { describe, expect, it } from 'vitest';
import { createRun, restoreRun } from '../src/sim/run';

function restoredWith(mutate: (player: Record<string, any>) => void) {
  const run = createRun(1, []) as unknown as Record<string, any>;
  mutate(run.player);
  return restoreRun(JSON.parse(JSON.stringify(run)))!;
}

describe('restoreRun keeps the walker alive and its wallet sane', () => {
  it('refills health a corrupt save left negative instead of loading a dead walker', () => {
    // health was only clamped from above, so -40 survived the load; the HUD
    // then read a negative bar and the first frame ended the expedition.
    const restored = restoredWith((p) => {
      p.health = -40;
    });
    expect(restored.player.health).toBe(restored.player.stats.maxHealth);
  });

  it('refills mana and dash charges the same way', () => {
    const restored = restoredWith((p) => {
      p.mana = -12;
      p.dashCharges = -2;
    });
    expect(restored.player.mana).toBe(restored.player.stats.maxMana);
    expect(restored.player.dashCharges).toBe(restored.player.stats.dashCharges);
  });

  it('floors a negative shard count at zero', () => {
    // The shop and the HUD both print shards, so "-90" was a visible lie and
    // it also blocked every purchase.
    expect(restoredWith((p) => (p.shards = -90)).player.shards).toBe(0);
  });

  it('floors xp at zero and never loads a level below one', () => {
    const restored = restoredWith((p) => {
      p.xp = -5;
      p.level = -3;
    });
    expect(restored.player.xp).toBe(0);
    expect(restored.player.level).toBe(1);
  });

  it('replaces non-numeric shards instead of loading NaN', () => {
    expect(restoredWith((p) => (p.shards = 'lots')).player.shards).toBe(0);
  });

  it('leaves a healthy walker untouched', () => {
    const restored = restoredWith((p) => {
      p.health = 50;
      p.mana = 20;
      p.dashCharges = 1;
      p.shards = 120;
      p.level = 4;
      p.xp = 30;
    });
    expect(restored.player.health).toBe(50);
    expect(restored.player.mana).toBe(20);
    expect(restored.player.dashCharges).toBe(1);
    expect(restored.player.shards).toBe(120);
    expect(restored.player.level).toBe(4);
    expect(restored.player.xp).toBe(30);
  });
});
