/**
 * Regenerates the combat-load soak baseline:
 *   npx vite-node scripts/soak.ts --write
 * Without --write it prints the current table as JSON.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runTable } from '../tests/support/soak';

const table = runTable();
const json = JSON.stringify({ generated: 'wave-53 soak v1', cells: table }, null, 2);
if (process.argv.includes('--write')) {
  const dir = join(__dirname, '..', 'tests', 'fixtures');
  mkdirSync(dir, { recursive: true });
  const target = join(dir, 'soak-baseline.json');
  writeFileSync(target, json + '\n', 'utf8');
  console.log(`wrote ${target}`);
} else {
  console.log(json);
}