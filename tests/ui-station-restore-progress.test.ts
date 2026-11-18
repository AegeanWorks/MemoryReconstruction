import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');

describe('the Restore station reports its progress', () => {
  const start = src.indexOf('function stationHint(');
  const body = src.slice(start, src.indexOf('\n}\n', start));

  it('leaves every other station its own hint', () => {
    expect(start).toBeGreaterThan(-1);
    expect(body).toContain("if (id !== 'restoration') return hint;");
  });

  it('shows restored/total until everything stands, then says so', () => {
    expect(body).toContain('`${restored}/${TOTAL_RESTORATION_LEVELS} restored. ${hint}`');
    expect(body).toContain('restored >= TOTAL_RESTORATION_LEVELS');
  });

  it('feeds the hub station buttons through it', () => {
    expect(src).toContain('stationHint(station.id, station.hint, restored)');
  });
});
