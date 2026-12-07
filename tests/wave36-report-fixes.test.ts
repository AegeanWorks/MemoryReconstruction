import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultMeta } from '../src/save/SaveStore';
import {
  RESTORATIONS,
  createExpedition,
  nextRestorationCost,
  purchaseRestoration,
  type SanctuaryProgress,
} from '../src/sim/hub';
import {
  SANCTUARY_BUILDINGS,
  buildBuildingFloor,
  buildingRestorationLevel,
  restorationDecor,
} from '../src/sim/sanctuary';
import { World } from '../src/sim/world';
import { createRun } from '../src/sim/run';
import { BASE_STATS, UPGRADES } from '../src/sim/upgrades';
import {
  EQUIPMENT,
  REFORGE_STEP,
  emptyEquipment,
  reforgeSparkle,
  scaledModValue,
  type EquipmentSlots,
} from '../src/sim/equipment';
import { gearLooks, sparkleForRank } from '../src/view/gearLook';
import {
  HEART_DIALOGUES,
  NPCS,
  QUESTS,
  epilogueForNpc,
  heartDialogue,
  npcStories,
  type QuestSnapshot,
} from '../src/sim/quests';
import { permanentBonusStacks } from '../src/sim/bonuses';
import { MEDITATION_ART } from '../src/ui/Screens';

const read = (p: string): string => readFileSync(join(__dirname, p), 'utf8');
const screens = read('../src/ui/Screens.ts');
const css = read('../src/ui/ui.css');
const app = read('../src/app/App.ts');
const actorView = read('../src/view/ActorView.ts');
const inventoryGrid = read('../src/ui/InventoryGrid.ts');

function progress(patch: Partial<SanctuaryProgress> = {}): SanctuaryProgress {
  return { echoes: 0, restorations: {}, checkpoint: 0, ...patch };
}

const OLD_COSTS: Record<string, number> = {
  hearth: 20,
  armory: 25,
  infirmary: 20,
  wellspring: 20,
  watchtower: 30,
  bulwark: 35,
  vault: 25,
};

describe('wave36: sanctuary restorations cost ten times more', () => {
  it('prices the first rung cheap and escalates the second (wave 43)', () => {
    for (const def of RESTORATIONS) {
      expect(nextRestorationCost(progress(), def.id), def.id).toBe(def.cost);
      if (def.maxLevel > 1)
        expect(
          nextRestorationCost(progress({ restorations: { [def.id]: 1 } }), def.id),
          def.id + ' L2'
        ).toBe(def.cost * 2);
    }
  });

  it('refuses a restoration the purse cannot cover at the new price', () => {
    expect(purchaseRestoration(progress({ echoes: 99 }), 'hearth')).toBeUndefined();
    const bought = purchaseRestoration(progress({ echoes: 100 }), 'hearth');
    expect(bought?.restorations.hearth).toBe(1);
    expect(bought?.echoes).toBe(0);
  });
});

describe('wave36: restorations visibly change the interiors', () => {
  it('repairs more of every room as its restoration rises', () => {
    for (const building of SANCTUARY_BUILDINGS) {
      const walkable = (level: number): number => {
        const floor = buildBuildingFloor(building, level);
        let n = 0;
        for (let ty = 0; ty < floor.grid.height; ty++)
          for (let tx = 0; tx < floor.grid.width; tx++) if (floor.grid.isWalkable(tx, ty)) n++;
        return n;
      };
      expect(walkable(2), building.id).toBeGreaterThan(walkable(1));
      expect(walkable(1), building.id).toBeGreaterThan(walkable(0));
      expect(restorationDecor(building, 0)).toHaveLength(0);
      expect(restorationDecor(building, 1).length).toBeGreaterThan(0);
      expect(restorationDecor(building, 2).length).toBeGreaterThan(restorationDecor(building, 1).length);
    }
  });

  it('maps each room to its own restoration, not its neighbour\'s', () => {
    expect(buildingRestorationLevel('smith', { armory: 2 })).toBe(2);
    expect(buildingRestorationLevel('smith', { hearth: 2 })).toBe(0);
    expect(buildingRestorationLevel('hearthkeeper', { hearth: 1 })).toBe(1);
  });

  it('places the restored furniture in the walkable room', () => {
    const smith = SANCTUARY_BUILDINGS.find((b) => b.id === 'smith')!;
    const bare = new World(createRun(9, []), { sanctuary: true, building: 'smith' });
    const restored = new World(createRun(9, []), {
      sanctuary: true,
      building: 'smith',
      restorations: { armory: 2 },
    });
    expect(bare.decor.length).toBe(
      smith.decor.filter((d) => !d.prop.startsWith('station_')).length
    );
    expect(restored.decor.length).toBeGreaterThan(bare.decor.length);
    expect(app).toContain('restorations: this.meta.restorations');
  });
});

describe('wave36: dash reach is an in-run skill card, not Training Yard training', () => {
  it('keeps Long Stride in the level-up upgrade pool', () => {
    const card = UPGRADES.find((u) => u.id === 'dash_reach');
    expect(card?.name).toContain('Long Stride');
  });

  it('no longer grants permanent dash reach from stored training tiers', () => {
    const run = createExpedition(7, [], 0, progress({ dashReach: 2, echoes: 9999 }));
    expect(run.player.upgrades.dash_reach ?? 0).toBe(0);
    expect(run.player.stats.dashDistance).toBe(1);
  });

  it('removes the dash purchase from the Training Yard screen', () => {
    const start = screens.indexOf('export function trainingScreen');
    const slice = screens.slice(start, screens.indexOf('MEDITATION_COST', start));
    expect(slice).not.toContain('onTrainDash');
    expect(slice).not.toContain('dash-training');
    expect(slice).toContain('Long Stride');
    expect(app).not.toContain('buyDashTraining');
  });
});

describe('wave36: station art reacts to what the walker did there', () => {
  it('gives the Meditation Stone a different image per boon', () => {
    const arts = [MEDITATION_ART.none, MEDITATION_ART.vitality, MEDITATION_ART.edge, MEDITATION_ART.flow];
    expect(new Set(arts).size).toBe(4);
    expect(screens).toContain('MEDITATION_ART');
  });

  it('shows the attuned relic on the Reliquary shrine art', () => {
    const start = screens.indexOf('export function reliquaryScreen');
    const slice = screens.slice(start, screens.indexOf('export function cairnScreen', start));
    expect(slice).toContain('reliquary-attuned-icon');
    expect(slice).toContain('station_vault');
  });

  it('grows the Cairn art with every banked offering', () => {
    const start = screens.indexOf('export function cairnScreen');
    const slice = screens.slice(start, screens.indexOf('function aspectChooseButton', start));
    expect(slice).toContain('cairn-stone');
    expect(slice).toContain('banked');
  });
});

describe('wave36: reforging strengthens stats and adds growing sparkle', () => {
  it('scales every numeric mod further at each of the three ranks', () => {
    expect(REFORGE_STEP).toBeGreaterThanOrEqual(0.2);
    for (const def of EQUIPMENT) {
      for (const [key, raw] of Object.entries(def.mods)) {
        if (typeof raw !== 'number' || raw === 0) continue;
        const mags = [0, 1, 2, 3].map((rank) => Math.abs(scaledModValue(key, raw, 1 + REFORGE_STEP * rank)));
        // Wave 40: negative move/attack-speed mods are penalties and stay flat
        // with rank by design. Wave 42: count-like mods cap at +1 extra total.
        const countLike = new Set(['maxPotions', 'maxManaFlask', 'boltPierce', 'boltCount', 'dashCharges']);
        const flatPenalty = raw < 0 && (key === 'moveSpeed' || key === 'attackSpeed');
        for (let i = 1; i < mags.length; i++) {
          if (flatPenalty) expect(mags[i], `${def.id} ${key} rank ${i}`).toBe(mags[i - 1]);
          else if (countLike.has(key) && raw > 0)
            expect(mags[i], `${def.id} ${key} rank ${i}`).toBeGreaterThanOrEqual(mags[i - 1]);
          else expect(mags[i], `${def.id} ${key} rank ${i}`).toBeGreaterThan(mags[i - 1]);
        }
        if (countLike.has(key) && raw > 0) expect(mags[3], `${def.id} ${key} cap`).toBe(raw + 1);
      }
    }
  });

  it('grows sparkle with reforge rank, in data and on the wanderer', () => {
    expect(reforgeSparkle(0).stars).toBe(0);
    expect(reforgeSparkle(1).stars).toBeGreaterThan(reforgeSparkle(0).stars);
    expect(reforgeSparkle(3).stars).toBeGreaterThan(reforgeSparkle(2).stars);
    expect(sparkleForRank(3).size).toBeGreaterThan(sparkleForRank(1).size);
    const worn = (rank: number): EquipmentSlots => ({
      ...emptyEquipment(),
      weapon: { uid: 1, defId: 'echo_dagger', rank },
    });
    expect(gearLooks(worn(0), 'sword').sparkle.stars).toBe(0);
    expect(gearLooks(worn(2), 'sword').maxRank).toBe(2);
    expect(gearLooks(worn(2), 'sword').sparkle.stars).toBeGreaterThan(gearLooks(worn(1), 'sword').sparkle.stars);
    expect(actorView).toContain('sparkle');
    expect(inventoryGrid).toContain('dataset.sparkle');
  });
});

describe('wave36: feats are a readable section; past expeditions stay trimmed', () => {
  it('keeps the hub strip compact and puts each feat\'s words in its own menu', () => {
    // Wave 38 split the section: the hub shows names + progress only, and
    // the dedicated Feats menu prints each feat's text and permanent bonus.
    const start = screens.indexOf('export function sanctuaryScreen');
    const hubSlice = screens.slice(start, screens.indexOf('export function featsScreen', start));
    expect(hubSlice).not.toContain('feat-text');
    expect(hubSlice).toContain('slice(-5)');
    expect(hubSlice).toContain('last five');
    const menuStart = screens.indexOf('export function featsScreen');
    const menu = screens.slice(menuStart, screens.indexOf('export function reliquaryScreen', menuStart));
    expect(menu).toContain('feat-card-text');
    expect(menu).toContain('feat.text');
  });
});

describe('wave36: resident missions and maxed hearts pay permanent bonuses', () => {
  const claimedEdges = { quests: { claimed: ['edges'] } } as const;

  it('stacks a permanent upgrade for every claimed chapter', () => {
    const all = permanentBonusStacks(QUESTS.map((q) => q.id), {});
    expect(Object.values(all).reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(QUESTS.length);
    const run = createExpedition(7, [], 0, progress({ ...claimedEdges }));
    expect(run.player.upgrades.edge ?? 0).toBeGreaterThanOrEqual(1);
    const bare = createExpedition(7, [], 0, progress());
    expect(bare.player.upgrades.edge ?? 0).toBe(0);
  });

  it('pays a further permanent bonus only at three full hearts', () => {
    const two = createExpedition(7, [], 0, progress({ trust: { smith: 2 } }));
    const three = createExpedition(7, [], 0, progress({ trust: { smith: 3 } }));
    expect(three.player.upgrades.edge ?? 0).toBe((two.player.upgrades.edge ?? 0) + 1);
    expect(permanentBonusStacks([], { warden: 3 }).guard).toBeGreaterThanOrEqual(1);
    expect(permanentBonusStacks([], { warden: 2 }).guard ?? 0).toBe(0);
  });
});

describe('wave36: new dialogue after every heart and every completed chapter', () => {
  const snapshot: QuestSnapshot = {
    fragments: 0, kills: 0, restored: 0, depth: 0, bosses: 0, elites: 0, relics: 0, trust: 0,
  };

  it('authors a distinct line for each heart level of each resident', () => {
    for (const npcId of Object.keys(NPCS)) {
      const lines = [1, 2, 3].map((level) => heartDialogue(npcId, level));
      for (const line of lines) expect(line, npcId).toBeTruthy();
      expect(new Set(lines).size).toBe(3);
      expect(HEART_DIALOGUES[npcId][3]).toBe(lines[2]);
    }
  });

  it('surfaces the current heart line in the resident\'s stories', () => {
    const at2 = npcStories('smith', snapshot, 0, 'available', 2);
    expect(at2).toContain(heartDialogue('smith', 2));
    expect(at2).not.toContain(heartDialogue('smith', 1));
    expect(app).toContain('hasClaimedChapterForNpc');
  });

  it('gives every chapter its own closing dialogue, replaced as chapters complete', () => {
    for (const quest of QUESTS) {
      expect(epilogueForNpc(quest.npcId, [quest.id]), quest.id).toBeTruthy();
    }
    expect(epilogueForNpc('archivist', ['names'])).not.toBe(
      epilogueForNpc('archivist', ['names', 'index_of_echoes'])
    );
  });
});

describe('wave36: the walker moves a little faster', () => {
  it('raises the base move speed above the old 175', () => {
    expect(BASE_STATS.moveSpeed).toBeGreaterThan(175);
    expect(BASE_STATS.moveSpeed).toBeLessThanOrEqual(200);
  });
});

describe('wave36: every worn item shows on the wanderer, and stats read cleanly', () => {
  it('gives every relic in the game a visible look in its slot', () => {
    for (const def of EQUIPMENT) {
      const equipment: EquipmentSlots = {
        ...emptyEquipment(),
        [def.slot]: { uid: 1, defId: def.id, rank: 1 },
      };
      const looks = gearLooks(equipment, def.restrictTo?.[0] ?? 'sword');
      const shown =
        def.slot === 'weapon' ? looks.weapon :
        def.slot === 'armor' ? looks.armor :
        def.slot === 'trinket' ? looks.trinket :
        def.slot === 'head' ? looks.head : looks.cape;
      expect(shown, `${def.id} (${def.slot}) not shown on the player`).not.toBeNull();
    }
  });

  it('rounds the bag stat chips instead of printing float noise', () => {
    expect(screens).toContain('Math.round(s.meleeDamage)');
    expect(screens).toContain('Math.round(s.boltDamage)');
    expect(screens).toContain('Math.round(s.maxMana)');
  });

  it('draws the doll hood as a cap over the crown, not a block over the face', () => {
    const hood = css.slice(css.indexOf('.doll-headwear[data-shape="hood"]'));
    const block = hood.slice(0, hood.indexOf('}'));
    const height = Number(/height:\s*(\d+)px/.exec(block)?.[1] ?? 99);
    expect(height).toBeLessThan(26);
    expect(css).toContain(':not(.vault-sell)');
  });
});
