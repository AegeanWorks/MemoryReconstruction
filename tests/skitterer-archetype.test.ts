import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { enemyDef } from '../src/sim/content';

const content = readFileSync(join(__dirname, '../src/sim/content.ts'), 'utf8');

describe('skitterer behavior maps to its skirmisher archetype', () => {
  it('maps the declared behavior in the archetype table', () => {
    expect(content).toContain("skitterer: 'skirmisher'");
  });

  it('gives both skittering mobs the circling, lunging AI', () => {
    for (const id of ['gutter_runner', 'bone_picker']) {
      expect(enemyDef(id).behavior, id).toBe('skitterer');
      expect(enemyDef(id).archetype, id).toBe('skirmisher');
    }
  });
});
