import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const effects = read('../src/view/Effects.ts');
const renderer = read('../src/view/Renderer.ts');
const app = read('../src/app/App.ts');

describe('the screen shake setting governs view shake', () => {
  it('gives Effects a switch and one funnel for every shake source', () => {
    expect(effects).toContain('shakeEnabled = true');
    expect(effects).toContain('setShakeEnabled(');
    expect(effects).toContain('private addShake(');
    // The only direct assignment lives inside addShake; all five sites call it.
    expect(effects.match(/this\.shake\s*=\s*Math\.min/g)?.length).toBe(1);
    const helper = effects.slice(
      effects.indexOf('private addShake('),
      effects.indexOf('handle(events:')
    );
    expect(helper).toContain('this.shake = Math.min(');
    expect(effects.match(/this\.addShake\(/g)?.length).toBe(5);
  });

  it('returns a still offset while shake is disabled', () => {
    const start = effects.indexOf('shakeOffset()');
    const body = effects.slice(start, start + 280);
    expect(body).toContain('!this.shakeEnabled');
    expect(body).toContain('x: 0, y: 0');
  });

  it('is applied from settings through the renderer, including a new scene', () => {
    expect(renderer).toContain('private screenShakeEnabled = true');
    expect(renderer).toContain('effects.setShakeEnabled(this.screenShakeEnabled)');
    expect(renderer).toContain('setScreenShake(enabled: boolean): void');
    expect(app).toContain('this.renderer.setScreenShake(settings.screenShake)');
  });
});
