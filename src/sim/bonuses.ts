/**
 * Permanent bonuses the Sanctuary remembers: every claimed resident chapter
 * and every resident carried to three full hearts pays one free starting
 * upgrade stack on every later expedition. Pure data plus one stacking
 * function, kept apart from quests.ts and hub.ts so neither imports the
 * other in a circle; createExpedition applies the stacks.
 */
import { FEATS } from './feats';

/** One permanent starting upgrade a claimed chapter leaves behind. */
export interface PermanentBonus {
  /** Upgrade id granted as a free starting stack. */
  upgrade: string;
  /** Player-facing words for the grant. */
  text: string;
}

/** Claiming a chapter pays this stack forever after, on top of its echoes and relic. */
export const QUEST_PERMANENT_BONUSES: Readonly<Record<string, PermanentBonus>> = {
  names: { upgrade: 'precision', text: '+8% critical chance every expedition' },
  edges: { upgrade: 'edge', text: '+18% melee damage every expedition' },
  stones: { upgrade: 'vitality', text: '+20 max health every expedition' },
  the_way: { upgrade: 'swift', text: '+8% move speed every expedition' },
  lights_out: { upgrade: 'flow', text: '+15 max mana and faster regeneration every expedition' },
  long_tales: { upgrade: 'flask', text: '+1 potion capacity every expedition' },
  index_of_echoes: { upgrade: 'haste', text: '+12% attack speed every expedition' },
  the_long_forge: { upgrade: 'edge', text: '+18% melee damage every expedition' },
  roots_deep: { upgrade: 'vitality', text: '+20 max health every expedition' },
  the_far_gate: { upgrade: 'guard', text: 'Take 10% less damage every expedition' },
  every_light: { upgrade: 'precision', text: '+8% critical chance every expedition' },
  the_last_tale: { upgrade: 'vitality', text: '+20 max health every expedition' },
  index_complete: { upgrade: 'bolt_power', text: '+35% bolt damage every expedition' },
  elite_edges: { upgrade: 'brutal', text: '+40% critical damage every expedition' },
  whole_garden: {
    upgrade: 'magnet',
    text: '+60% pickup radius, faster dash recharge every expedition',
  },
  keepers_gate: { upgrade: 'guard', text: 'Take 10% less damage every expedition' },
  sixteen_lights: { upgrade: 'bolt_power', text: '+35% bolt damage every expedition' },
  full_table: { upgrade: 'flask', text: '+1 potion capacity every expedition' },
};

/** Carrying a resident to three full hearts pays this stack forever after. */
/** Secondary upgrade a saturated favour stack spills into (per resident). */
export const FAVOUR_SPILL: Readonly<Record<string, string>> = {
  archivist: 'brutal',
  smith: 'haste',
  gardener: 'vigor',
  warden: 'aegis',
  lamplighter: 'channel',
  hearthkeeper: 'vigor',
};

/** Secondary upgrade a saturated meditation-boon stack spills into. */
export const BOON_SPILL: Readonly<Record<string, string>> = {
  vitality: 'vigor',
  edge: 'haste',
  flow: 'channel',
};

export const HEART_MAX_BONUSES: Readonly<Record<string, PermanentBonus>> = {
  archivist: { upgrade: 'precision', text: 'Full trust: +8% critical chance every expedition' },
  smith: { upgrade: 'edge', text: 'Full trust: +18% melee damage every expedition' },
  gardener: { upgrade: 'vitality', text: 'Full trust: +20 max health every expedition' },
  warden: { upgrade: 'guard', text: 'Full trust: take 10% less damage every expedition' },
  lamplighter: {
    upgrade: 'flow',
    text: 'Full trust: +15 max mana and faster regeneration every expedition',
  },
  hearthkeeper: { upgrade: 'flask', text: 'Full trust: +1 potion capacity every expedition' },
};

/** Most stacks meta progression may bank into any one upgrade at expedition
 * start, so every axis keeps a draftable stack and a favour never lands void. */
export const PERMANENT_STACK_CAP = 4;

/** The bonus one claimed chapter pays, for the dialogue that turns it in. */
export function questPermanentBonus(questId: string): PermanentBonus | undefined {
  return QUEST_PERMANENT_BONUSES[questId];
}

/**
 * The small permanent bonus every earned feat pays (wave 39): ONE stack of
 * a tiny feat-only micro upgrade, rotating over six micro bonuses by ladder
 * position. Full upgrade stacks per feat (the wave-38 sizing) ballooned at
 * one hundred feats; micro increments stay small even completed - all 100
 * feats total +34 health, +17 mana, about +9% melee and move speed, +3.2%
 * critical chance and +3.2% damage reduction.
 */
const FEAT_MICRO_ROTATION = [
  'feat_vigor',
  'feat_flow',
  'feat_edge',
  'feat_swift',
  'feat_precise',
  'feat_guard',
] as const;

const FEAT_MICRO_TEXT: Readonly<Record<string, string>> = {
  feat_vigor: '+2 max health every expedition',
  feat_flow: '+1 max mana every expedition',
  feat_edge: '+0.5% melee damage every expedition',
  feat_swift: '+0.5% move speed every expedition',
  feat_precise: '+0.2% critical chance every expedition',
  feat_guard: '+0.2% damage reduction every expedition',
};

export const FEAT_PERMANENT_BONUSES: Readonly<Record<string, PermanentBonus>> = Object.fromEntries(
  FEATS.map((feat, i) => {
    const upgrade = FEAT_MICRO_ROTATION[i % FEAT_MICRO_ROTATION.length];
    return [feat.id, { upgrade, text: FEAT_MICRO_TEXT[upgrade] }];
  })
);

/** The bonus one earned feat pays, for the Feats menu that lists it. */
export function featPermanentBonus(featId: string): PermanentBonus | undefined {
  return FEAT_PERMANENT_BONUSES[featId];
}

/** The bonus a resident at full trust pays; undefined below three hearts. */
export function heartMaxBonus(npcId: string, trust: number): PermanentBonus | undefined {
  const hearts = typeof trust === 'number' && Number.isFinite(trust) ? Math.floor(trust) : 0;
  return hearts >= 3 ? HEART_MAX_BONUSES[npcId] : undefined;
}

/**
 * Free starting upgrade stacks earned for good: one per claimed chapter,
 * one per resident at three hearts, and one per earned feat. Unknown ids
 * pay nothing, so a hand-edited save cannot mint stacks for feats or
 * quests that do not exist.
 */
export function permanentBonusStacks(
  claimed: readonly string[],
  trust: Readonly<Record<string, number>> | undefined,
  feats: readonly string[] = [],
  favour: string | null = null
): Record<string, number> {
  const stacks: Record<string, number> = {};
  const add = (upgrade: string): void => {
    stacks[upgrade] = (stacks[upgrade] ?? 0) + 1;
  };
  for (const questId of new Set(claimed)) {
    const bonus = QUEST_PERMANENT_BONUSES[questId];
    if (bonus) add(bonus.upgrade);
  }
  for (const [npcId, bonus] of Object.entries(HEART_MAX_BONUSES)) {
    // A held favour pauses this resident's permanent stack for the expedition.
    if (npcId === favour) continue;
    if (heartMaxBonus(npcId, trust?.[npcId] ?? 0)) add(bonus.upgrade);
  }
  for (const featId of new Set(feats)) {
    const bonus = FEAT_PERMANENT_BONUSES[featId];
    if (bonus) add(bonus.upgrade);
  }
  return stacks;
}
