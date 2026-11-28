import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { enemyDef } from '../src/sim/content';

const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8');
const actor = read('../src/view/ActorView.ts');
const contentSrc = read('../src/sim/content.ts');
const playBody = actor.slice(actor.indexOf('function play('), actor.indexOf('/**', actor.indexOf('function play(')));
const gearBody = actor.slice(
  actor.indexOf('private syncGear('),
  actor.indexOf('/** Worn headwear', actor.indexOf('private syncGear('))
);
const tintBody = contentSrc.slice(
  contentSrc.indexOf('const ENEMY_TINTS'),
  contentSrc.indexOf('}).map(([id, color])', contentSrc.indexOf('const ENEMY_TINTS'))
);

const OWN_SHEET_BOSSES = [
  'ruin_warlord',
  'first_memory',
  'abyssal_revenant',
  'reliquary_warden',
  'chitin_sovereign',
  'storm_sovereign',
  'salt_orchard_hydra',
];

describe('actor presentation polish', () => {
  it('changes animation speed without restarting the frames on a windup-to-strike', () => {
    expect(playBody).toContain('const changed = actor.current !== anim');
    expect(playBody.indexOf('gotoAndPlay(0)')).toBeGreaterThan(playBody.indexOf('if (changed)'));
    expect(playBody.indexOf('animationSpeed')).toBeGreaterThan(playBody.indexOf('if (changed)'));
  });

  it('moves the worn hat with the body squash, lean and facing', () => {
    expect(gearBody).toContain('headwearG.scale');
    expect(gearBody).toContain('headwearG.rotation');
    expect(gearBody).toContain('body.scale');
  });

  it('does not wash dedicated boss palettes with a borrower tint', () => {
    for (const id of OWN_SHEET_BOSSES) {
      expect(tintBody, id).not.toContain(id + ':');
      expect(enemyDef(id, true).tint, id).toBeUndefined();
    }
  });
});
