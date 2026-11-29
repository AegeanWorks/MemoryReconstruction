import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bestiaryDetail, enemyDef } from '../src/sim/content';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const screens = read('../src/ui/Screens.ts');
const app = read('../src/app/App.ts');

describe('codex and hub honesty from the swarm audit', () => {
  it('shows a guardian its real boss health', () => {
    const detail = bestiaryDetail('reliquary_warden', true);
    expect(detail?.stats?.health).toBe(enemyDef('reliquary_warden', true).maxHealth);
  });

  it('gives the mirror guardians a picture instead of an empty card', () => {
    const start = screens.indexOf('function beastArt(');
    const art = screens.slice(start, start + 900);
    expect(art).toContain("'mirror'");
    expect(art).toContain('spriteAtlas.player.animations');
    expect(art).toContain('.idle');
    expect(art).toContain('.texture,');
  });

  it('replays a past expedition at its recorded section', () => {
    expect(screens).toContain('onReplay: (seed: number, depth: number)');
    expect(screens).toContain('opts.onReplay(entry.seed!, entry.depth)');
    expect(app).toContain('this.startExpedition(depth, seed)');
  });

  it('shows live stretch-goal progress on the Notice Board', () => {
    const start = screens.indexOf("class: 'notice-reward'");
    const notice = screens.slice(start, start + 600);
    expect(notice).toContain('questBonusNote(quest, questRawProgress(quest, snapshot))');
    expect(notice).not.toContain('bonus +' + '${bonus.echoes} at');
  });

  it('names each station button for screen readers', () => {
    const start = screens.indexOf('const stations = SANCTUARY_STATIONS.map');
    const station = screens.slice(start, start + 800);
    expect(station).toContain('setAttribute(');
    expect(station).toContain("'aria-label'");
  });
});
