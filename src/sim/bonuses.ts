/**
 * Permanent bonuses the Sanctuary remembers: every claimed resident chapter
 * and every resident carried to three full hearts pays one free starting
 * upgrade stack on every later expedition. Pure data plus one stacking
 * function, kept apart from quests.ts and hub.ts so neither imports the
 * other in a circle; createExpedition applies the stacks.
 */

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

/** The bonus one claimed chapter pays, for the dialogue that turns it in. */
export function questPermanentBonus(questId: string): PermanentBonus | undefined {
  return QUEST_PERMANENT_BONUSES[questId];
}

/**
 * The small permanent bonus every earned feat pays: one free starting
 * upgrade stack, spread thin across the upgrade pool (no upgrade gains
 * more than three stacks from the whole ladder). Earned feats only —
 * unknown ids pay nothing, exactly like claimed chapters.
 */
export const FEAT_PERMANENT_BONUSES: Readonly<Record<string, PermanentBonus>> = {
  first_steps: { upgrade: 'swift', text: '+8% move speed every expedition' },
  delver: { upgrade: 'vitality', text: '+20 max health every expedition' },
  abyss_walker: { upgrade: 'precision', text: '+8% critical chance every expedition' },
  slayer: { upgrade: 'edge', text: '+18% melee damage every expedition' },
  executioner: { upgrade: 'haste', text: '+12% attack speed every expedition' },
  restorer: { upgrade: 'flow', text: '+15 max mana and faster regeneration every expedition' },
  champion: { upgrade: 'guard', text: 'Take 10% less damage every expedition' },
  flow_master: { upgrade: 'surge', text: 'Kills restore 6 mana every expedition' },
  grazer: { upgrade: 'swift', text: '+8% move speed every expedition' },
  surge_rider: {
    upgrade: 'magnet',
    text: '+60% pickup radius, faster dash recharge every expedition',
  },
  comeback: { upgrade: 'leech', text: 'Heal 4% of melee damage dealt every expedition' },
  victor: { upgrade: 'vitality', text: '+20 max health every expedition' },
  deeper: { upgrade: 'flow', text: '+15 max mana and faster regeneration every expedition' },
  threshold: { upgrade: 'precision', text: '+8% critical chance every expedition' },
  blooded: { upgrade: 'edge', text: '+18% melee damage every expedition' },
  reaper: { upgrade: 'brutal', text: '+40% critical damage every expedition' },
  seasoned: { upgrade: 'guard', text: 'Take 10% less damage every expedition' },
  collector: {
    upgrade: 'magnet',
    text: '+60% pickup radius, faster dash recharge every expedition',
  },
  vaultkeeper: { upgrade: 'flask', text: '+1 potion capacity every expedition' },
  remembered: { upgrade: 'bolt_power', text: '+35% bolt damage every expedition' },
  guardianbane: { upgrade: 'edge', text: '+18% melee damage every expedition' },
  untouchable: { upgrade: 'swift', text: '+8% move speed every expedition' },
  elite_hunter: { upgrade: 'brutal', text: '+40% critical damage every expedition' },
  phoenix: { upgrade: 'leech', text: 'Heal 4% of melee damage dealt every expedition' },
};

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
  feats: readonly string[] = []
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
    if (heartMaxBonus(npcId, trust?.[npcId] ?? 0)) add(bonus.upgrade);
  }
  for (const featId of new Set(feats)) {
    const bonus = FEAT_PERMANENT_BONUSES[featId];
    if (bonus) add(bonus.upgrade);
  }
  return stacks;
}
