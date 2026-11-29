import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { frameAlpha, maskIoU } from './helpers/png-alpha';

const root = join(__dirname, '..');
const generator = readFileSync(join(root, 'scripts/generate_art_assets.py'), 'utf8');
const slice = (start: string, end: string): string =>
  generator.slice(generator.indexOf(start), generator.indexOf(end));
const wisp = slice('def _wisp(', 'def _beast(');
const archer = slice('def _archer(', 'def _wisp(');
const witch = slice('def _witch(', 'def _tyrant(');
const scavenger = slice('def _scavenger(', 'def _bombardier(');
const duelist = slice('def _duelist(', 'def _keeper(');

const sheet = (id: string): Uint8Array =>
  frameAlpha(join(root, 'assets/sprites/enemies', `${id}.png`), 96, 0, 0);
const apart = (a: string, b: string): void => {
  const iou = maskIoU(sheet(a), sheet(b));
  expect(iou, `${a}/${b} IoU ${iou.toFixed(3)}`).toBeLessThan(0.9);
};

describe('every dedicated mob sheet has its own silhouette', () => {
  it('draws distinct wisp signatures', () => {
    expect(wisp).toContain('style.get("prism")');
    expect(wisp).toContain('style.get("waxWings")');
    apart('echo', 'prismWisp');
    apart('echo', 'hiveDrone');
  });

  it('draws the gunner with a rifle instead of the archer bow', () => {
    expect(archer).toContain('style.get("rifle")');
    apart('catacombArcher', 'harborGunner');
  });

  it('draws the siren with a lightning signature', () => {
    expect(witch).toContain('style.get("siren")');
    apart('petalWitch', 'sirenCaller');
  });
  it('draws distinct scavenger signatures', () => {
    expect(scavenger).toContain('style.get("storm")');
    expect(scavenger).toContain('style.get("runner")');
    expect(scavenger).toContain('style.get("stalker")');
    apart('scavenger', 'stormSquire');
    apart('scavenger', 'gutterRunner');
    apart('scavenger', 'gloomStalker');
  });

  it('draws a wind signature for the gale archer', () => {
    expect(archer).toContain('style.get("gale")');
    apart('catacombArcher', 'galeArcher');
  });
  it('draws a drowned cutlass silhouette for the tide reaver', () => {
    expect(duelist).toContain('style.get("drowned")');
    apart('boneKnight', 'tideReaver');
  });

  it('separates the magma hound from the cinder hound', () => {
    apart('magmaHound', 'cinderHound');
  });

  it('draws a flame tail for the solder wisp', () => {
    expect(wisp).toContain('style.get("solder")');
    apart('echo', 'solderWisp');
  });

});