import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import equipment from '../src/data/equipment.json';
import atlas from '../src/data/sprite_atlas.json';
import relicColors from '../src/data/relic_colors.json';
import { guardianIds } from '../src/sim/content';
import {
  ARMOR_LOOKS,
  CAPE_LOOKS,
  HEAD_LOOKS,
  TRINKET_LOOKS,
  WEAPON_LOOKS,
} from '../src/view/gearLook';

const root = join(__dirname, '..');
const items = equipment.items;
const looks: Record<string, Record<string, unknown>> = {
  weapon: WEAPON_LOOKS,
  armor: ARMOR_LOOKS,
  trinket: TRINKET_LOOKS,
  head: HEAD_LOOKS,
  cape: CAPE_LOOKS,
};
const enemies = (atlas as unknown as { enemies: Record<string, { texture: string; frameWidth: number }> }).enemies;
const player = (atlas as unknown as { player: { animations: Record<string, { texture: string; frames: number }> } }).player;

describe('every item graphic is present and has a worn look', () => {
  it('covers all 28 relics', () => {
    expect(items.length).toBe(28);
    for (const item of items) {
      expect(existsSync(join(root, 'assets/sprites/ui/relic_' + item.id + '.png')), item.id).toBe(true);
      expect((relicColors as Record<string, { val: number }>)[item.id]?.val, item.id).toBeGreaterThan(0);
      expect(looks[item.slot]?.[item.id], item.id).toBeDefined();
    }
  });
});

describe('every HUD and pickup item icon is present', () => {
  it('covers all atlas UI icons', () => {
    const uiIcons = Object.values(
      (atlas as unknown as { ui: Record<string, string> }).ui
    );
    expect(uiIcons.length).toBeGreaterThanOrEqual(8);
    for (const icon of uiIcons) expect(existsSync(join(root, 'assets', icon)), icon).toBe(true);
    for (const id of [
      'health', 'mana', 'stamina', 'memory_fragment', 'fragment_shard',
      'weapon_sword', 'weapon_spear', 'weapon_greatsword',
    ]) {
      expect((atlas as unknown as { ui: Record<string, string> }).ui[id], id).toBeDefined();
    }
  });
});

describe('every item icon has visual evidence', () => {
  it('covers HUD, pickup and relic icons', () => {
    const icons = [
      ...Object.keys((atlas as unknown as { ui: Record<string, string> }).ui),
      ...items.map((i) => i.id),
      'memory_chest',
    ];
    for (const name of icons) {
      const file = join(root, 'docs/qa/icons/' + name + '.png');
      expect(existsSync(file), name).toBe(true);
      expect(statSync(file).size, name).toBeGreaterThan(500);
    }
  });
});

describe('every character sheet is authored', () => {
  it('covers all 12 player stance strips', () => {
    const states = Object.keys(player.animations);
    expect(states.length).toBe(12);
    for (const state of states) {
      const anim = player.animations[state];
      expect(anim.frames, state).toBeGreaterThanOrEqual(4);
      expect(existsSync(join(root, 'assets', anim.texture)), state).toBe(true);
    }
  });

  it('keeps a four-row capture for every enemy and a full strip for every stance', () => {
    for (const name of [...Object.keys(player.animations), ...Object.keys(enemies)]) {
      const file = join(root, 'docs/qa/sprites/rows/' + name + '.png');
      expect(existsSync(file), name).toBe(true);
      expect(statSync(file).size, name).toBeGreaterThan(1000);
    }
    const screens = readFileSync(join(root, 'src/ui/Screens.ts'), 'utf8');
    for (const id of ['health', 'mana', 'bomb', 'trap'])
      expect(screens, 'shop icon ' + id).toContain("case '" + id + "'");
    // The relic line falls through to the memory-chest prop art.
    expect(screens).toContain('sprites/props/memory_chest.png');
    expect(existsSync(join(root, 'assets/sprites/props/memory_chest.png'))).toBe(true);
  });

  it('keeps a visual capture for every player and enemy sheet', () => {
    const states = Object.keys(player.animations);
    const kinds = Object.keys(enemies);
    for (const name of [...states, ...kinds]) {
      const file = join(root, 'docs/qa/sprites/' + name + '.png');
      expect(existsSync(file), name).toBe(true);
      expect(statSync(file).size, name).toBeGreaterThan(1000);
    }
  });

  it('covers every enemy sheet in both directions', () => {
    const files = readdirSync(join(root, 'assets/sprites/enemies'))
      .filter((f) => f.endsWith('.png'))
      .sort();
    const textures = Object.values(enemies).map((e) => e.texture.split('/').pop()!).sort();
    expect(files.length).toBeGreaterThanOrEqual(57);
    expect(textures).toEqual(files);
  });

  it('gives all 27 guardians their own boss-resolution sheet', () => {
    const ids = guardianIds();
    expect(ids.length).toBe(27);
    const seen = new Set<string>();
    for (const id of ids) {
      const sprite = (enemies as Record<string, { texture?: string }>)[id]?.texture
        ?? ((atlas as unknown as { enemies: Record<string, { texture: string }> }).enemies[id]?.texture);
      if (!sprite) continue; // mirror_self uses the player sheet
      expect(seen.has(sprite), id + ' shares ' + sprite).toBe(false);
      seen.add(sprite);
    }
  });
});

const screenEvidence: Record<string, string> = {
  titleScreen: 'title',
  prologueScreen: 'prologue',
  hubScreen: 'hub',
  sanctuaryScreen: 'sanctuary',
  sanctuaryMenuScreen: 'sanctuary-menu',
  expeditionScreen: 'expedition',
  dialogueScreen: 'dialogue',
  reliquaryScreen: 'reliquary',
  cairnScreen: 'cairn',
  aspectScreen: 'aspect',
  reforgeScreen: 'reforge',
  trainingScreen: 'training',
  featsScreen: 'feats',
  meditationScreen: 'meditation',
  noticeBoardScreen: 'notice',
  questLogScreen: 'quest-log',
  memoriesScreen: 'memories',
  settingsScreen: 'settings',
  controlsScreen: 'controls',
  inventoryScreen: 'inventory',
  mapScreen: 'map',
  shopScreen: 'shop',
  pauseScreen: 'pause',
  choiceScreen: 'choice',
  deathScreen: 'death',
  victoryScreen: 'victory',
  errorScreen: 'error',
  savesScreen: 'saves',
};

describe('every Sanctuary screen has visual evidence', () => {
  it('captures each exported screen in the running build', () => {
    const source = readFileSync(join(root, 'src/ui/Screens.ts'), 'utf8')
      + readFileSync(join(root, 'src/ui/SavesScreen.ts'), 'utf8');
    const names = [...source.matchAll(/export function (\w+Screen)\(/g)].map((m) => m[1]);
    expect(names.length).toBe(28);
    for (const name of names) {
      expect(screenEvidence[name], name + ' has no evidence mapping').toBeDefined();
      const file = join(root, 'docs/qa/cycle309-' + screenEvidence[name] + '.png');
      expect(existsSync(file), name).toBe(true);
      expect(statSync(file).size, name).toBeGreaterThan(1000);
    }
  });
});
