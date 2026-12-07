import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FLOOR_PLANS, bestiaryDetail, enemyDef } from '../src/sim/content';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const screens = read('../src/ui/Screens.ts');
const app = read('../src/app/App.ts');

describe('codex and hub honesty from the swarm audit', () => {
  it('shows a guardian its real boss health', () => {
    const detail = bestiaryDetail('reliquary_warden', true);
    // Spawned numbers at the boss's home depth (wave 40 F12), not the base record.
    const depth = FLOOR_PLANS.findIndex((p) => p.boss === 'reliquary_warden');
    expect(detail?.stats?.health).toBe(
      Math.round(enemyDef('reliquary_warden', true).maxHealth * (1 + 0.22 * depth))
    );
  });

  it('gives the mirror guardians a picture instead of an empty card', () => {
    const start = screens.indexOf('function beastArt(');
    const art = screens.slice(start, start + 900);
    expect(art).toContain("'mirror'");
    expect(art).toContain('spriteAtlas.player.animations');
    expect(art).toContain('.idle');
    expect(art).toContain('.texture,');
  });

  it('replays a past expedition from its first section', () => {
    expect(screens).toContain("onReplay: (seed: number, difficulty?: 'story' | 'normal' | 'nightmare') => void");
    expect(screens).toContain('opts.onReplay(entry.seed!, entry.difficulty)');
    expect(app).toContain('this.startExpedition(0, seed, difficulty)');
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
