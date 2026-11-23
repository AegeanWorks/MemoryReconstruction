import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { flowMilestone } from '../src/sim/feats';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const hud = read('../src/ui/Hud.ts');
const app = read('../src/app/App.ts');

describe('one flow announcer', () => {
  it('announces only the reachable milestones', () => {
    expect(flowMilestone(3)).toBeUndefined();
    expect(flowMilestone(6)).toBeUndefined();
    expect(flowMilestone(5)).toBe('Flow quickens — x5');
    expect(flowMilestone(10)).toBe('The deep notices — flow x10');
  });

  it('leaves the streak announcement to the app', () => {
    expect(app).toContain('flowMilestone(e.count)');
    expect(app).toContain('if (call) this.hud.toast(call)');
  });

  it('does not give the HUD a second, contradictory milestone table', () => {
    expect(hud).not.toContain('e.count === 3');
    expect(hud).not.toContain('e.count === 6');
    expect(hud).not.toContain('Flow x${e.multiplier.toFixed(2)}');
    // The live multiplier is still readable in the HUD flow label.
    expect(hud).toContain('FLOW ${Math.min(p.resonance, RESONANCE_MAX)}');
  });

  it('keeps the separate flow-break warning', () => {
    expect(hud).toContain("e.type === 'resonanceBreak'");
    expect(hud).toContain("'Flow lost'");
  });
});
