import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const PATHS = ['../../src/data/enemies.json', '../../assets/data/enemies.json'] as const;
const DEAD_STAT_KEYS = ['armor', 'resistance', 'knockbackResistance'] as const;

describe('authored enemy data', () => {
  it('has no stats the sim never reads', () => {
    for (const path of PATHS) {
      const data = JSON.parse(readFileSync(join(__dirname, path), 'utf8')) as {
        enemies: Array<{ id: string; stats: Record<string, unknown> }>;
      };
      expect(data.enemies.length).toBeGreaterThan(0);
      // Top-level allowlist: inert side blocks (the retired eliteModifiers)
      // must not regrow silently.
      expect(Object.keys(data), path).toEqual(['enemies']);
      for (const enemy of data.enemies) {
        for (const key of DEAD_STAT_KEYS) {
          expect(enemy.stats, `${path}: ${enemy.id} still authors ${key}`).not.toHaveProperty(key);
        }
      }
    }
  });

  it('has no aggro range the sim never reads', () => {
    for (const path of PATHS) {
      const data = JSON.parse(readFileSync(join(__dirname, path), 'utf8')) as {
        enemies: Array<{ id: string; ai: Record<string, unknown> }>;
      };
      for (const enemy of data.enemies) {
        expect(enemy.ai, `${path}: ${enemy.id} still authors aggroRange`).not.toHaveProperty(
          'aggroRange'
        );
      }
    }
  });
});
