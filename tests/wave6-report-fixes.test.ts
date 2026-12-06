import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { equipmentDef } from '../src/sim/equipment';
import { claimDailyBounty, dailyBounty, questSnapshot, requestForNpc } from '../src/sim/quests';

const actor = readFileSync(join(__dirname, '../src/view/ActorView.ts'), 'utf8');
const css = readFileSync(join(__dirname, '../src/ui/ui.css'), 'utf8');
const screens = readFileSync(join(__dirname, '../src/ui/Screens.ts'), 'utf8');
const world = readFileSync(join(__dirname, '../src/sim/world.ts'), 'utf8');
const app = readFileSync(join(__dirname, '../src/app/App.ts'), 'utf8');
const between = (start: string, end: string): string =>
  actor.slice(actor.indexOf(start), actor.indexOf(end));

describe('wave six report fixes', () => {
  it('freezes the boss aura under reduced motion', () => {
    expect(between('private drawBossAura(', 'private drawEliteAura(')).toContain(
      'prefersReducedMotion()'
    );
  });

  it('freezes the elite aura under reduced motion', () => {
    expect(between('private drawEliteAura(', 'Iron gates of a room')).toContain(
      'prefersReducedMotion()'
    );
  });

  it('stills the enemy windup and stagger tremble under reduced motion', () => {
    const body = actor.slice(actor.indexOf('const tremble ='), actor.indexOf('const grow ='));
    expect(body).toContain('prefersReducedMotion()');
  });

  it('sources the hurt flash from the visible recoloured gear layer', () => {
    const flash = actor.slice(actor.indexOf('const flashSource ='), actor.indexOf('// Hurt flash'));
    expect(flash).toContain('this.armorLayer.visible');
  });

  it('orbits the doll trinket in the same flat ellipse as the world', () => {
    const keyframes = css.slice(css.indexOf('@keyframes doll-orb'), css.indexOf('.relic-icon'));
    expect(keyframes).not.toContain('translateX(40px)');
    expect(keyframes).toMatch(/translate\(40px,\s*0px\)/);
    expect(keyframes).toContain('translate(0px, 14px)');
  });

  it('confirms before the daily discards a saved expedition', () => {
    const panel = screens.slice(screens.indexOf('Daily Descent'), screens.indexOf('Vault relics'));
    expect(panel).toContain("confirmButton('Begin the daily'");
    expect(panel).toContain('opts.saved');
    expect(panel).toContain("'Discard saved run?'");
  });

  it('counts only real vault relics in the reliquary caption', () => {
    expect(screens).toContain('reliquaryCaption(shownAttuned, rows.length)');
    expect(screens).not.toContain('reliquaryCaption(attuned, opts.meta.vault.length)');
  });

  it('ignores phantom fragment ids in quest progress', () => {
    const snap = questSnapshot(['fake1', 'fake2', 'fake3', 'fake4'], 0, {
      echoes: 0,
      restorations: {},
      checkpoint: 0,
    });
    expect(snap.fragments).toBe(0);
  });

  it('keeps the elite ambush self-contained', () => {
    const ambush = world.slice(
      world.indexOf('private clearRoom('),
      world.indexOf('Surprise: a late room')
    );
    expect(ambush).toContain('state.wavesLeft = 0');
    expect(ambush).toContain('state.spawnDelay = 0');
    expect(ambush).not.toContain('state.wavesLeft = 1');
  });

  it('points the hearthkeeper request at a relic matching its story', () => {
    const def = equipmentDef(requestForNpc('hearthkeeper')!.defId);
    expect(def.name).toMatch(/ember|hearth|coal/i);
    expect(def.slot).not.toBe('weapon');
  });

  it('never stores a bounty count beyond its contract', () => {
    expect(app).toContain('Math.min(contract.target, daily.kills + 1)');
    expect(app).toContain('Math.min(weekly.target, weeklyProgress.kills + 1)');
    const key = '2026-11-29';
    const claimed = claimDailyBounty(
      { echoes: 0, dailyBounty: { key, kills: dailyBounty(key).target + 1, claimed: false, choice: 0 } },
      key
    );
    expect(claimed!.dailyBounty.kills).toBe(dailyBounty(key).target);
  });
});
