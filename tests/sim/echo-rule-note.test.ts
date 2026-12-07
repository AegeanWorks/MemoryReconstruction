import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ECHO_RULES, echoBreakdown, echoRuleNote } from '../../src/sim/hub';
import { createRun } from '../../src/sim/run';

const screens = readFileSync(join(__dirname, '../../src/ui/Screens.ts'), 'utf8');

function fullRun() {
  const run = createRun(7, []);
  run.player.shards = 100;
  run.stats.floorsRestored = 2;
  run.stats.grazes = 3;
  run.stats.bestResonance = 15;
  return run;
}

describe('the Set Out echo rules', () => {
  it('uses one descriptor for the settlement factors', () => {
    expect(ECHO_RULES.perFloor).toBe(10);
    expect(ECHO_RULES.perGraze).toBe(1);
    expect(ECHO_RULES.perFlowStep).toBe(10);
    expect(ECHO_RULES.flowStep).toBe(5);
    expect(ECHO_RULES.victory).toBe(100);
    expect(ECHO_RULES.depthPerSection).toBe(2);
  });

  it('states every factor the breakdown actually pays', () => {
    const note = echoRuleNote();
    const { parts } = echoBreakdown(fullRun(), true);
    expect(parts.map((part) => part.label)).toEqual([
      'Shards',
      'Floors',
      'Grazes',
      'Flow peak',
      'Victory',
    ]);
    expect(note).toContain(`${ECHO_RULES.perFloor} for each floor restored`);
    expect(note).toContain(`${ECHO_RULES.perGraze} per graze`);
    expect(note).toContain(
      `${ECHO_RULES.perFlowStep} echoes for reaching flow ${ECHO_RULES.flowStep} and ${ECHO_RULES.perFlowStep * 2} at flow ${ECHO_RULES.flowStep * 2} (best streak)`
    );
    expect(note).toContain(`${ECHO_RULES.victory} for a victory`);
  });

  it('drives the breakdown factors from the same descriptor', () => {
    const { parts } = echoBreakdown(fullRun(), true);
    expect(parts.find((part) => part.label === 'Floors')?.value).toBe(2 * ECHO_RULES.perFloor);
    expect(parts.find((part) => part.label === 'Victory')?.value).toBe(ECHO_RULES.victory);
  });

  it('is rendered on Set Out instead of a hardcoded sentence', () => {
    expect(screens).toContain('echoRuleNote()');
    expect(screens).not.toContain('2 per five-flow peak and 60 for a victory');
  });
});
