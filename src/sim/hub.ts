/**
 * The Sanctuary between expeditions: the meta-progression domain.
 *
 * Everything here is pure data and deterministic helpers. The hub UI reads
 * restoration definitions and prices; the App spends echoes into the meta and
 * builds a fresh RunState at a checkpoint. Gains are banked as echoes at the
 * end of an expedition, and echoes rebuild the Sanctuary, whose restorations
 * are permanent starting bonuses.
 */
import { FLOOR_PLANS } from './content';
import { isWeaponId, type WeaponId } from './weapons';
import {
  EQUIPMENT_SLOTS,
  RELIC_SETS,
  equipmentDef,
  setForRelic,
  INVENTORY_SLOTS,
  weaponAllows,
  type EquipmentDef,
  type EquipmentRarity,
  type EquipmentSlot,
} from './equipment';
import { refreshStats } from './player';
import { Rng } from './rng';
import { createRun, RESONANCE_MAX, rollOmen, type Difficulty, type RunState } from './run';
import { applyAspect, isAspectId, type AspectId } from './aspects';
import {
  BOON_SPILL,
  FAVOUR_SPILL,
  HEART_MAX_BONUSES,
  PERMANENT_STACK_CAP,
  permanentBonusStacks,
} from './bonuses';
import { difficultyMultiplier } from './feats';
import { UPGRADES, computeStats, rollChoices } from './upgrades';
import { applyEquipment, clampReforgeRank, type EquipmentSlots } from './equipment';

export {
  ASPECTS,
  aspectDef,
  applyAspect,
  isAspectId,
  type AspectDef,
  type AspectId,
} from './aspects';

/**
 * A structure the player can rebuild; each level grants starting upgrades.
 * Prices are deliberately steep (hundreds of echoes a level): a rebuilt
 * Sanctuary is a long-term home project, not a first-evening purchase, and
 * every level also repairs its resident's room (see sanctuary.ts).
 */
export interface RestorationDef {
  id: string;
  name: string;
  cost: number;
  maxLevel: number;
  description: string;
  lore: string;
  /** Upgrade id granted per level, applied as free starting stacks. */
  upgrade: string;
  perLevel: number;
}

export const RESTORATIONS: readonly RestorationDef[] = [
  {
    id: 'hearth',
    name: 'The Hearth',
    cost: 100,
    maxLevel: 2,
    description: '+20 max health per level',
    lore: 'Stones that remembered warmth. The first thing rebuilt is the fire.',
    upgrade: 'vitality',
    perLevel: 1,
  },
  {
    id: 'armory',
    name: 'The Armory',
    cost: 125,
    maxLevel: 2,
    description: '+18% melee damage per level',
    lore: 'Racks for the blades walkers carried home and never spoke about.',
    upgrade: 'edge',
    perLevel: 1,
  },
  {
    id: 'infirmary',
    name: 'The Infirmary',
    cost: 100,
    maxLevel: 2,
    description: '+1 potion capacity per level',
    lore: 'Where the wounds of remembering are dressed and sent back out.',
    upgrade: 'flask',
    perLevel: 1,
  },
  {
    id: 'wellspring',
    name: 'The Wellspring',
    cost: 100,
    maxLevel: 2,
    description: '+15 max mana and faster regeneration per level',
    lore: 'The old water still holds the shape of a sky nobody remembers.',
    upgrade: 'flow',
    perLevel: 1,
  },
  {
    id: 'watchtower',
    name: 'The Watchtower',
    cost: 150,
    maxLevel: 1,
    description: '+8% critical chance',
    lore: 'From the top, walkers can see which memory is missing before it is gone.',
    upgrade: 'precision',
    perLevel: 1,
  },
  {
    id: 'bulwark',
    name: 'The Bulwark',
    cost: 175,
    maxLevel: 2,
    description: 'Take 10% less damage per level',
    lore: 'The wall that keeps the void out while the sanctuary sleeps.',
    upgrade: 'guard',
    perLevel: 1,
  },
  {
    id: 'vault',
    name: 'The Vault',
    cost: 125,
    maxLevel: 1,
    description: '+60% pickup radius, dashes recharge 15% faster',
    lore: 'What the walkers bring back is kept here until the sanctuary can use it.',
    upgrade: 'magnet',
    perLevel: 1,
  },
];

export const TOTAL_RESTORATION_LEVELS = RESTORATIONS.reduce((sum, r) => sum + r.maxLevel, 0);

/** Everything the Sanctuary persists between expeditions. */
export interface SanctuaryProgress {
  echoes: number;
  restorations: Readonly<Record<string, number>>;
  /** Deepest section checkpoint unlocked, as a floor depth. */
  checkpoint: number;
  /** Permanent starting relics earned from NPC quests. */
  vault?: readonly string[];
  /** Relic attuned at the Reliquary; equipped first when an expedition starts. */
  attunedRelic?: string | null;
  /** Shard offerings banked at the Cairn, consumed by the next expedition. */
  offerings?: number;
  /** Weapon chosen at the Training Yard. */
  startingWeapon?: 'sword' | 'spear' | 'greatsword';
  /** Legacy dash tiers from the old Training Yard; stored only so old saves parse. */
  dashReach?: number;
  /** One-shot meditation boon bought before an expedition. */
  boon?: 'vitality' | 'edge' | 'flow' | null;
  /** Playstyle aspect chosen at the Shrine. */
  aspect?: AspectId;
  /** Permanent reforge ranks per vault relic id, 0..5. */
  relicRanks?: Readonly<Record<string, number>>;
  /** Claimed resident chapters; each pays a permanent starting bonus. */
  quests?: { claimed: readonly string[] };
  /** Hearts of trust per resident; three full hearts pay a permanent bonus. */
  trust?: Readonly<Record<string, number>>;
  /** Masterwork tier per structure id (0 or 1), bought after max restoration. */
  masterwork?: Readonly<Record<string, number>>;
  /** Resident whose favour is called in for the next expedition only. */
  favour?: string | null;
  /** Earned feats; each pays a small permanent bonus on every expedition. */
  feats?: readonly string[];
}

/** Sets the aspect; unknown ids are refused rather than silently stored. */
export function chooseAspect(
  progress: SanctuaryProgress,
  id: string
): SanctuaryProgress | undefined {
  if (!isAspectId(id)) return undefined;
  return { ...progress, aspect: id };
}

export const CHECKPOINT_STEP = 3;
/** Echoes to fully heal the saved expedition at a given depth. */
export function restCost(depth: number): number {
  const d = Number.isFinite(depth) ? Math.max(0, Math.floor(depth)) : 0;
  return 10 + d * 2;
}

/**
 * Rest heals the expedition already in progress. It must not reset the run's
 * depth, seed, fragments or upgrades; the App resumes this same object.
 */
export function healRunForRest(run: RunState): RunState {
  const p = run.player;
  p.health = p.stats.maxHealth;
  p.mana = p.stats.maxMana;
  p.potions = p.stats.maxPotions;
  return run;
}
/** Echoes per shard offering at the Cairn. */
export const CAIRN_COST = 35;
/** Offerings that can be banked before setting out. */
export const CAIRN_MAX = 3;
/** Starting shards each offering grants. */
export const CAIRN_SHARDS = 45;

/** Shards one Cairn offering grants, sqrt-scaled by difficulty (40/45/50). */
export function cairnGrantPerOffering(difficulty: Difficulty): number {
  return Math.round(CAIRN_SHARDS * Math.sqrt(difficultyMultiplier(difficulty)));
}
/** Echoes per reforge step by rarity, indexed by current rank. Epics keep a premium ceiling; commons are cheap collection sinks. */
export const REFORGE_COSTS: Readonly<Record<EquipmentRarity, readonly number[]>> = {
  common: [10, 20, 35, 50, 75],
  rare: [25, 50, 80, 115, 165],
  epic: [40, 80, 120, 175, 255],
};
export const REFORGE_RANKS = 5;

/** Offerings currently banked, clamped to the allowed range. */
export function cairnOfferings(progress: SanctuaryProgress): number {
  return finiteClamp(progress.offerings ?? 0, 0, CAIRN_MAX);
}

/** Echoes to leave the next offering, or undefined when the cairn is full. */
export function cairnCost(progress: SanctuaryProgress): number | undefined {
  return cairnOfferings(progress) >= CAIRN_MAX ? undefined : CAIRN_COST;
}

/** Banks one offering; returns the new progress, or undefined when unaffordable/full. */
export function purchaseOffering(progress: SanctuaryProgress): SanctuaryProgress | undefined {
  const cost = cairnCost(progress);
  if (cost === undefined || echoesOf(progress) < cost) return undefined;
  return {
    ...progress,
    echoes: echoesOf(progress) - cost,
    offerings: cairnOfferings(progress) + 1,
  };
}

/** Consumes every banked offering, as the expedition that took them has begun. */
export function clearOfferings(progress: SanctuaryProgress): SanctuaryProgress {
  if (cairnOfferings(progress) === 0) return progress;
  return { ...progress, offerings: 0 };
}

/**
 * Spends the one-shot starting resources: the Cairn's banked offerings and the
 * meditation boon. Both are bought once and apply to exactly one expedition, so
 * every path that sets out - normal, daily, replay - clears them here. Returns
 * the same object when there is nothing to spend.
 */
export function spendStarters<T extends SanctuaryProgress>(progress: T): T {
  let cleared: T = clearOfferings(progress) as T;
  if (cleared.boon) cleared = { ...cleared, boon: null };
  if (cleared.favour) cleared = { ...cleared, favour: null };
  return cleared;
}

/** Finite-or-minimum floor clamp shared by the hub meta readers, so a NaN
 * in stored meta degrades to the load-time default instead of poisoning currency. */
function finiteClamp(value: number, min: number, max: number): number {
  return Number.isFinite(value) ? Math.max(min, Math.min(max, Math.floor(value))) : min;
}

/** A stance id the kit planner can read; anything else plays as sword. */
export function normalizeWeaponId(id: unknown): WeaponId {
  return isWeaponId(id) ? id : 'sword';
}

/** Spendable echoes: non-finite wallet reads as empty, never as affordable. */
function echoesOf(progress: SanctuaryProgress): number {
  return Number.isFinite(progress.echoes) ? Math.max(0, progress.echoes) : 0;
}

/** Reforge rank of a vault relic, clamped to the legal range. */
export function relicRank(progress: SanctuaryProgress, defId: string): number {
  return clampReforgeRank(progress.relicRanks?.[defId]);
}

/** Secondary a saturated masterwork spills into (the matching resident's favour spill). */
export const MASTERWORK_SPILL: Readonly<Partial<Record<string, string>>> = {
  infirmary: 'vigor',
  bulwark: 'aegis',
};

/** Echoes for the one masterwork tier past max restoration, per structure. */
export const MASTERWORK_COSTS: Readonly<Record<string, number>> = {
  hearth: 500,
  armory: 600,
  infirmary: 500,
  wellspring: 500,
  watchtower: 700,
  bulwark: 800,
  vault: 600,
};

/** Masterwork tier of a structure, clamped to the legal 0..1. */
export function masterworkLevel(progress: SanctuaryProgress, id: string): number {
  return finiteClamp(progress.masterwork?.[id] ?? 0, 0, 1);
}

/** Echoes for the masterwork tier, or undefined until the structure is maxed or once bought. */
export function masterworkCost(progress: SanctuaryProgress, id: string): number | undefined {
  const def = RESTORATIONS.find((r) => r.id === id);
  if (!def || restorationLevel(progress, id) < def.maxLevel) return undefined;
  if (masterworkLevel(progress, id) >= 1) return undefined;
  return MASTERWORK_COSTS[id];
}

/** Buys the masterwork tier; returns the new progress, or undefined when locked, bought or unaffordable. */
export function purchaseMasterwork(
  progress: SanctuaryProgress,
  id: string
): SanctuaryProgress | undefined {
  const cost = masterworkCost(progress, id);
  if (cost === undefined || echoesOf(progress) < cost) return undefined;
  // Never sell a tier that would land void: primary and spill both saturated.
  const spillDef = RESTORATIONS.find((r) => r.id === id);
  const spill = spillDef ? MASTERWORK_SPILL[id] : undefined;
  if (spillDef && spill) {
    const stacks = preGrantStacks(progress);
    const hasRoom = (u: string): boolean =>
      (stacks[u] ?? 0) < (UPGRADES.find((x) => x.id === u)?.maxStacks ?? 0);
    if (!hasRoom(spillDef.upgrade) && !hasRoom(spill)) return undefined;
  }
  return {
    ...progress,
    echoes: echoesOf(progress) - cost,
    masterwork: { ...(progress.masterwork ?? {}), [id]: 1 },
  };
}

/** Echo price of each permanent dash-reach tier, paid in order. */
export const DASH_TRAINING_COSTS: readonly number[] = [150, 300];

/** Permanent dash-reach tiers bought at the Training Yard, clamped to legal range. */
export function dashTrainingTier(progress: SanctuaryProgress): number {
  return finiteClamp(progress.dashReach ?? 0, 0, DASH_TRAINING_COSTS.length);
}

/** Echoes for the next dash-reach tier, or undefined once fully trained. */
export function dashTrainingCost(progress: SanctuaryProgress): number | undefined {
  const tier = dashTrainingTier(progress);
  return tier >= DASH_TRAINING_COSTS.length ? undefined : DASH_TRAINING_COSTS[tier];
}

/**
 * Buys one permanent dash-reach tier. Training is what makes the new reach
 * apply outside a fight too: sanctuary rooms start from the same progress and
 * therefore begin with the trained reach instead of the base one.
 */
export function buyDashTraining<T extends SanctuaryProgress>(progress: T): T | undefined {
  const cost = dashTrainingCost(progress);
  if (cost === undefined || echoesOf(progress) < cost) return undefined;
  const next = {
    ...progress,
    echoes: echoesOf(progress) - cost,
    dashReach: dashTrainingTier(progress) + 1,
  } as T;
  return next;
}

/** Echoes to reinforce one relic, or undefined when maxed or not owned. */
export function reforgeCost(progress: SanctuaryProgress, defId: string): number | undefined {
  if (!(progress.vault ?? []).includes(defId)) return undefined;
  const rank = relicRank(progress, defId);
  if (rank >= REFORGE_RANKS) return undefined;
  return REFORGE_COSTS[equipmentDef(defId).rarity][rank];
}

/**
 * Permanently reinforces one vault relic. Ranks multiply its numeric mods, so
 * the Forge turns a long echo surplus into a stronger starting relic.
 */
export function reforgeRelic(
  progress: SanctuaryProgress,
  defId: string
): SanctuaryProgress | undefined {
  const cost = reforgeCost(progress, defId);
  if (cost === undefined || echoesOf(progress) < cost) return undefined;
  const rank = relicRank(progress, defId) + 1;
  return {
    ...progress,
    echoes: echoesOf(progress) - cost,
    relicRanks: { ...(progress.relicRanks ?? {}), [defId]: rank },
  };
}

/**
 * Attunes one owned relic as the guaranteed first pick. The relic must already
 * be in the vault, so the Reliquary cannot mint gear.
 */
export function attuneRelic(
  progress: SanctuaryProgress,
  defId: string | null
): SanctuaryProgress | undefined {
  if (defId === null) return { ...progress, attunedRelic: null };
  if (!(progress.vault ?? []).includes(defId)) return undefined;
  try {
    // A stance-dark attunement promises a worn relic that can never wear.
    if (!weaponAllows(equipmentDef(defId), normalizeWeaponId(progress.startingWeapon)))
      return undefined;
  } catch {
    return undefined;
  }
  return { ...progress, attunedRelic: defId };
}

/** Echoes a vault relic fetches at the Set Out screen, by rarity plus reforge. */
export const RELIC_SELL_ECHOES: Readonly<Record<EquipmentDef['rarity'], number>> = {
  common: 10,
  rare: 20,
  epic: 35,
};

/** Echoes a vault relic would fetch, or undefined when it is not in the vault. */
/** The full echoes spent reforging this relic, from a raw ranks record. */
export function reforgeSpendEchoes(
  progress: { relicRanks?: Readonly<Record<string, number>> },
  defId: string
): number {
  let def: EquipmentDef;
  try {
    def = equipmentDef(defId);
  } catch {
    return 0;
  }
  const rank = clampReforgeRank(progress.relicRanks?.[defId]);
  return REFORGE_COSTS[def.rarity].slice(0, rank).reduce((sum, c) => sum + c, 0);
}

/** Half the echoes spent reforging this relic, refunded when it leaves the vault for good. */
export function reforgeRefundEchoes(
  progress: { relicRanks?: Readonly<Record<string, number>> },
  defId: string
): number {
  let def: EquipmentDef;
  try {
    def = equipmentDef(defId);
  } catch {
    return 0;
  }
  const rank = clampReforgeRank(progress.relicRanks?.[defId]);
  const spent = REFORGE_COSTS[def.rarity].slice(0, rank).reduce((sum, c) => sum + c, 0);
  return Math.floor(spent / 2);
}

export function relicSellEchoes(progress: SanctuaryProgress, defId: string): number | undefined {
  if (!(progress.vault ?? []).includes(defId)) return undefined;
  let def: EquipmentDef;
  try {
    def = equipmentDef(defId);
  } catch {
    return undefined;
  }
  return RELIC_SELL_ECHOES[def.rarity] + Math.floor(reforgeSpendEchoes(progress, defId) / 2);
}

/**
 * Sells one vault relic for echoes before an expedition. The relic leaves the
 * vault, its reforge rank is refunded as part of the price, and attunement is
 * cleared so the Reliquary never points at a relic the player no longer owns.
 */
export function sellRelic(
  progress: SanctuaryProgress,
  defId: string
): SanctuaryProgress | undefined {
  const price = relicSellEchoes(progress, defId);
  const vault = progress.vault ?? [];
  const index = vault.indexOf(defId);
  if (price === undefined || index < 0) return undefined;
  // A relic def is owned once, so every copy leaves together; a duplicated
  // entry would otherwise survive the sale and be sold again for full price.
  const remaining = vault.filter((id) => id !== defId);
  const ranks = { ...(progress.relicRanks ?? {}) };
  delete ranks[defId];
  return {
    ...progress,
    echoes: echoesOf(progress) + price,
    vault: remaining,
    relicRanks: ranks,
    attunedRelic: progress.attunedRelic === defId ? null : (progress.attunedRelic ?? null),
  };
}

/**
 * Removes every copy of a relic def from a run: worn slots, bag and the
 * checkpoint bank. Used when the vault copy is sold or given away while an
 * expedition from that vault is still pending, so settlement cannot
 * re-bank a relic the player no longer owns.
 */
export function removeRelicFromRun(run: RunState, defId: string): void {
  const p = run.player;
  for (const slot of ['weapon', 'armor', 'trinket', 'head', 'cape'] as const) {
    if (p.equipment[slot]?.defId === defId) p.equipment[slot] = null;
  }
  p.inventory = p.inventory.filter((item) => item.defId !== defId);
  run.bankedRelics = run.bankedRelics.filter((id) => id !== defId);
}

/** Sections that can be started directly: every third one, plus the last. */
export function checkpointDepths(): number[] {
  const last = FLOOR_PLANS.length - 1;
  const depths: number[] = [];
  for (let depth = 0; depth <= last; depth += CHECKPOINT_STEP) depths.push(depth);
  if (depths[depths.length - 1] !== last) depths.push(last);
  return depths;
}

/** The deepest checkpoint at or before `depth`. */
export function checkpointForDepth(depth: number): number {
  const last = FLOOR_PLANS.length - 1;
  const clamped = Math.max(0, Math.min(depth, last));
  let best = 0;
  for (const checkpoint of checkpointDepths()) if (checkpoint <= clamped) best = checkpoint;
  return best;
}

/** One-based section number for a floor depth. */
export function sectionNumber(depth: number): number {
  return Number.isFinite(depth)
    ? Math.max(1, Math.min(Math.floor(depth), FLOOR_PLANS.length - 1) + 1)
    : 1;
}

export interface EchoBreakdown {
  total: number;
  parts: Array<{ label: string; value: number }>;
}

/** The one owner of the echo settlement factors, shared by the payout and the Set Out prose. */
export const ECHO_RULES = {
  shardFraction: 0.5,
  shardEchoCap: 300,
  perFloor: 10,
  perGraze: 1,
  grazeEchoCap: 100,
  flowStep: 5,
  perFlowStep: 10,
  victory: 100,
  depthPerSection: 2,
} as const;

/** The rule sentence shown before a run; its numbers are the ones echoBreakdown pays. */
export function echoRuleNote(): string {
  return (
    'An expedition banks half the shards you carry home (up to 600 carried — 300 echoes before the difficulty modifier, 375 on Nightmare, 240 on Story; the shard cap grows with floors restored and reaches full after ten), plus ' +
    `${ECHO_RULES.perFloor} for each floor restored, ${ECHO_RULES.depthPerSection} for each section advanced beyond where you set out, ${ECHO_RULES.perGraze} per graze (up to ${ECHO_RULES.grazeEchoCap} echoes from grazes), ` +
    '10 echoes for reaching flow 5 and 20 at flow 10 (best streak) and ' +
    `${ECHO_RULES.victory} for a victory. Nightmare expeditions bank 25% more echoes; story expeditions bank 20% less.`
  );
}

/**
 * The echo settlement, itemised. `echoesEarned` is the sum of these parts, so
 * the screens can show the player how the number was reached instead of only
 * the half-shards rule. A part that pays nothing is left out rather than shown
 * as a zero row.
 */
export function echoBreakdown(run: RunState, won: boolean): EchoBreakdown {
  const s = run.stats;
  // The shard cap is earned back by restoring floors: ten restored floors
  // unlock the full cap, so a final-floor-only checkpoint run cannot farm a
  // full bank home without playing the descent (wave 52 owner call).
  const shardCap = Math.round(ECHO_RULES.shardEchoCap * Math.min(1, (s.floorsRestored ?? 0) / 10));
  const parts = [
    {
      label: 'Shards',
      value: Math.min(Math.floor(run.player.shards * ECHO_RULES.shardFraction), shardCap),
    },
    {
      label: 'Floors',
      value: finiteClamp(s.floorsRestored ?? 0, 0, FLOOR_PLANS.length) * ECHO_RULES.perFloor,
    },
    {
      label: 'Depth',
      value:
        finiteClamp(run.depth - (run.startDepth ?? run.depth), 0, FLOOR_PLANS.length - 1) *
        ECHO_RULES.depthPerSection,
    },
    {
      label: 'Grazes',
      value: finiteClamp(s.grazes ?? 0, 0, ECHO_RULES.grazeEchoCap) * ECHO_RULES.perGraze,
    },
    {
      label: 'Flow peak',
      value:
        Math.floor(finiteClamp(s.bestResonance ?? 0, 0, RESONANCE_MAX) / ECHO_RULES.flowStep) *
        ECHO_RULES.perFlowStep,
    },
    { label: 'Victory', value: won ? ECHO_RULES.victory : 0 },
  ].filter((part) => part.value > 0);
  const raw = parts.reduce((sum, part) => sum + part.value, 0);
  const mult = difficultyMultiplier(run.difficulty);
  const total = Math.round(raw * mult);
  if (mult !== 1 && raw > 0) {
    // Same largest-remainder apportionment as scoreRun, so the printed
    // parts still reconstruct the banked total exactly.
    const exact = parts.map((part) => (part.value * total) / raw);
    const whole = exact.map(Math.floor);
    const remainder = total - whole.reduce((sum, value) => sum + value, 0);
    const ranked = exact
      .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
      .sort((a, b) => b.fraction - a.fraction);
    for (const { index } of ranked.slice(0, remainder)) whole[index]++;
    parts.forEach((part, index) => (part.value = whole[index]));
  }
  return { total, parts };
}

/** Echoes banked when an expedition ends: half the unspent shards plus clear, mastery and victory bonuses. */
export function echoesEarned(run: RunState, won: boolean): number {
  return echoBreakdown(run, won).total;
}

export function restorationLevel(progress: SanctuaryProgress, id: string): number {
  const def = RESTORATIONS.find((r) => r.id === id);
  if (!def) return 0;
  return finiteClamp(progress.restorations[id] ?? 0, 0, def.maxLevel);
}

/** Echoes needed for the next level of a structure, or undefined when maxed. */
export function nextRestorationCost(progress: SanctuaryProgress, id: string): number | undefined {
  const def = RESTORATIONS.find((r) => r.id === id);
  if (!def) return undefined;
  const level = restorationLevel(progress, id);
  return level >= def.maxLevel ? undefined : def.cost * (level + 1);
}

/** Buys one level; returns the new progress, or undefined when unaffordable or maxed. */
export function purchaseRestoration(
  progress: SanctuaryProgress,
  id: string
): SanctuaryProgress | undefined {
  const cost = nextRestorationCost(progress, id);
  if (cost === undefined || echoesOf(progress) < cost) return undefined;
  return {
    ...progress,
    echoes: echoesOf(progress) - cost,
    restorations: {
      ...progress.restorations,
      [id]: restorationLevel(progress, id) + 1,
    },
  };
}

/** How many levels of everything the player has rebuilt. */
export function restoredLevels(progress: SanctuaryProgress): number {
  return RESTORATIONS.reduce((sum, r) => sum + restorationLevel(progress, r.id), 0);
}

const RARITY_ORDER = { common: 0, rare: 1, epic: 2 } as const;

/** Clamped reforge rank from a raw ranks record. */
function clampRank(
  relicRanks: Readonly<Record<string, number>> | undefined,
  defId: string
): number {
  return clampReforgeRank(relicRanks?.[defId]);
}

/** True when the attuned relic exists in the vault and is live for the stance. */
export function attunedIsLive(
  vault: readonly string[],
  attunedRelic: string | null | undefined,
  weapon: string
): boolean {
  if (!attunedRelic || !vault.includes(attunedRelic)) return false;
  const stance = normalizeWeaponId(weapon);
  try {
    return weaponAllows(equipmentDef(attunedRelic), stance);
  } catch {
    return false;
  }
}

/** Set-threshold prefix (sets at 3, then at 2, then worn set pieces) of a board. */
function setPrefix(worn: Partial<Record<EquipmentSlot, string>>): [number, number, number] {
  const counts = RELIC_SETS.map(() => 0);
  for (const defId of Object.values(worn)) {
    if (!defId) continue;
    const idx = RELIC_SETS.findIndex((s) => s.pieces.includes(defId));
    if (idx >= 0) counts[idx]++;
  }
  return [
    counts.filter((c) => c >= 3).length,
    counts.filter((c) => c >= 2).length,
    counts.reduce((sum, c) => sum + c, 0),
  ];
}

/**
 * True when forcing this attunement would drop the starting board below its
 * current set thresholds (Reliquary warning chip; presentation only).
 */
export function attuneBreaksSet(
  vault: readonly string[],
  weapon: string,
  relicRanks: Readonly<Record<string, number>> | undefined,
  currentAttuned: string | null | undefined,
  candidate: string
): boolean {
  const withCandidate = setPrefix(
    startingKitPlan(vault, { weapon, relicRanks, attunedRelic: candidate }).worn
  );
  const current = setPrefix(
    startingKitPlan(vault, { weapon, relicRanks, attunedRelic: currentAttuned ?? null }).worn
  );
  // Thresholds only: a stray-piece loss with ge3/ge2 intact breaks nothing.
  return (
    withCandidate[0] < current[0] ||
    (withCandidate[0] === current[0] && withCandidate[1] < current[1])
  );
}

/** Worn set-piece counts [current, candidate] for an attunement choice. */
export function attunePieceCounts(
  vault: readonly string[],
  weapon: string,
  relicRanks: Readonly<Record<string, number>> | undefined,
  currentAttuned: string | null | undefined,
  candidate: string
): [number, number] {
  const withCandidate = setPrefix(
    startingKitPlan(vault, { weapon, relicRanks, attunedRelic: candidate }).worn
  );
  const current = setPrefix(
    startingKitPlan(vault, { weapon, relicRanks, attunedRelic: currentAttuned ?? null }).worn
  );
  return [current[2], withCandidate[2]];
}

/** Worn set-piece delta a candidate attunement would cause (negative = loss). */
export function attunePieceDelta(
  vault: readonly string[],
  weapon: string,
  relicRanks: Readonly<Record<string, number>> | undefined,
  currentAttuned: string | null | undefined,
  candidate: string
): number {
  const [from, to] = attunePieceCounts(vault, weapon, relicRanks, currentAttuned, candidate);
  return to - from;
}

export interface StartingKitPlan {
  worn: Partial<Record<EquipmentSlot, string>>;
  ordered: string[];
  attunedLive: boolean;
}

interface KitCandidate {
  defId: string | null;
  setIdx: number;
  rarity: number;
  rank: number;
  acq: number;
}

/**
 * The starting board: maximise set thresholds first (sets at 3, then at 2,
 * then worn set pieces, then worn slots), then rarity, rank and earliest
 * acquisition. A live attuned relic is forced; a dark one flows into the
 * bag order like any other relic for a free stance switch. One helper owns
 * and the carry preview alike.
 */
export function startingKitPlan(
  vaultInput: readonly string[],
  opts: {
    weapon: string;
    relicRanks?: Readonly<Record<string, number>>;
    attunedRelic?: string | null;
  }
): StartingKitPlan {
  const vault = [...new Set(vaultInput)];
  const stance = normalizeWeaponId(opts.weapon);
  const live = attunedIsLive(vault, opts.attunedRelic, stance);
  const attuned = live ? opts.attunedRelic! : null;
  const rankOf = (defId: string): number => clampRank(opts.relicRanks, defId);
  const bySlot: KitCandidate[][] = EQUIPMENT_SLOTS.map((slot) => {
    if (attuned) {
      try {
        if (equipmentDef(attuned).slot === slot)
          return [
            {
              defId: attuned,
              setIdx: RELIC_SETS.findIndex((s) => s.pieces.includes(attuned)),
              rarity: RARITY_ORDER[equipmentDef(attuned).rarity],
              rank: rankOf(attuned),
              acq: vault.indexOf(attuned),
            },
          ];
      } catch {
        /* fall through to open candidates */
      }
    }
    const seen = new Set<string>();
    const cands: KitCandidate[] = [];
    vault.forEach((defId, idx) => {
      if (seen.has(defId)) return;
      seen.add(defId);
      let def: EquipmentDef;
      try {
        def = equipmentDef(defId);
      } catch {
        return;
      }
      if (def.slot !== slot || !weaponAllows(def, stance)) return;
      if (attuned && defId === attuned) return;
      cands.push({
        defId,
        setIdx: RELIC_SETS.findIndex((s) => s.pieces.includes(defId)),
        rarity: RARITY_ORDER[def.rarity],
        rank: rankOf(defId),
        acq: idx,
      });
    });
    cands.push({ defId: null, setIdx: -1, rarity: 0, rank: 0, acq: 0 });
    return cands;
  });
  const lexicographicallyBetter = (a: number[], b: number[] | null): boolean => {
    if (!b) return true;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return a[i] > b[i];
    }
    return false;
  };
  let bestScore: number[] | null = null;
  let bestPicks: Array<string | null> = [];
  const picks: Array<string | null> = [];
  const setCounts = RELIC_SETS.map(() => 0);
  const walk = (
    slotIdx: number,
    wornCount: number,
    raritySum: number,
    rankSum: number,
    acqSum: number
  ): void => {
    if (slotIdx === bySlot.length) {
      let ge3 = 0;
      let ge2 = 0;
      let pieces = 0;
      for (const c of setCounts) {
        if (c >= 3) ge3++;
        if (c >= 2) ge2++;
        pieces += c;
      }
      const score = [ge3, ge2, pieces, wornCount, raritySum, rankSum, -acqSum];
      if (lexicographicallyBetter(score, bestScore)) {
        bestScore = score;
        bestPicks = [...picks];
      }
      return;
    }
    for (const cand of bySlot[slotIdx]) {
      picks.push(cand.defId);
      if (cand.setIdx >= 0) setCounts[cand.setIdx]++;
      walk(
        slotIdx + 1,
        wornCount + (cand.defId ? 1 : 0),
        raritySum + cand.rarity,
        rankSum + cand.rank,
        acqSum + cand.acq
      );
      if (cand.setIdx >= 0) setCounts[cand.setIdx]--;
      picks.pop();
    }
  };
  walk(0, 0, 0, 0, 0);
  const worn: Partial<Record<EquipmentSlot, string>> = {};
  EQUIPMENT_SLOTS.forEach((slot, i) => {
    const defId = bestPicks[i];
    if (defId) worn[slot] = defId;
  });
  const wornSet = new Set(Object.values(worn));
  const rest = byBestFirst(vault, opts.relicRanks).filter((id) => {
    if (wornSet.has(id) || id === attuned) return false;
    try {
      equipmentDef(id);
      return true;
    } catch {
      return false;
    }
  });
  const ordered = [
    ...(attuned ? [attuned] : []),
    ...EQUIPMENT_SLOTS.map((slot) => worn[slot]).filter(
      (id): id is string => !!id && id !== attuned
    ),
    ...rest,
  ];
  return { worn, ordered, attunedLive: live };
}

/** Vault ids best-first: rarity, reforge rank, set membership, acquisition order. */
function byBestFirst(
  vault: readonly string[],
  relicRanks: Readonly<Record<string, number>> | undefined
): string[] {
  return [...vault]
    .map((defId, index) => ({ defId, index }))
    .sort((a, b) => {
      let da: EquipmentDef | undefined;
      let db: EquipmentDef | undefined;
      try {
        da = equipmentDef(a.defId);
      } catch {
        /* unknown id keeps its place */
      }
      try {
        db = equipmentDef(b.defId);
      } catch {
        /* unknown id keeps its place */
      }
      if (!da || !db) return a.index - b.index;
      return (
        RARITY_ORDER[db.rarity] - RARITY_ORDER[da.rarity] ||
        clampRank(relicRanks, b.defId) - clampRank(relicRanks, a.defId) ||
        Number(!!setForRelic(db.id)) - Number(!!setForRelic(da.id)) ||
        a.index - b.index
      );
    })
    .map((x) => x.defId);
}

/**
 * Builds a fresh expedition. Restorations are free starting upgrades; starting
 * from a later checkpoint grants one vestige upgrade per section skipped and
 * raises the starting level by one per section, so a deep start is playable
 * rather than a trap while most of the build stays player-authored.
 */
/** Effective stacks a favour (2) or boon (1) will grant, honouring spill. */
export interface GrantPreview {
  primary: string;
  spill?: string;
  primaryCount: number;
  spillCount: number;
}

function preGrantStacks(progress: SanctuaryProgress): Record<string, number> {
  const stacks: Record<string, number> = {};
  for (const [upgrade, count] of Object.entries(
    permanentBonusStacks(
      progress.quests?.claimed ?? [],
      progress.trust,
      progress.feats ?? [],
      progress.favour ?? null
    )
  ))
    stacks[upgrade] = (stacks[upgrade] ?? 0) + count;
  for (const u of UPGRADES) {
    if (u.featOnly) continue;
    if ((stacks[u.id] ?? 0) > PERMANENT_STACK_CAP) stacks[u.id] = PERMANENT_STACK_CAP;
  }
  for (const def of RESTORATIONS) {
    const level = restorationLevel(progress, def.id);
    if (level > 0) stacks[def.upgrade] = (stacks[def.upgrade] ?? 0) + level * def.perLevel;
  }
  for (const def of RESTORATIONS) {
    if (masterworkLevel(progress, def.id) < 1) continue;
    const room = (id: string): boolean =>
      (stacks[id] ?? 0) < (UPGRADES.find((u) => u.id === id)?.maxStacks ?? 0);
    if (room(def.upgrade)) stacks[def.upgrade] = (stacks[def.upgrade] ?? 0) + def.perLevel;
    else {
      const spill = MASTERWORK_SPILL[def.id];
      if (spill && room(spill)) stacks[spill] = (stacks[spill] ?? 0) + 1;
    }
  }
  return stacks;
}

function previewGrant(
  progress: SanctuaryProgress,
  primary: string,
  spill: string | undefined,
  count: number
): GrantPreview {
  const stacks = preGrantStacks(progress);
  const room = (id: string): boolean =>
    (stacks[id] ?? 0) < (UPGRADES.find((u) => u.id === id)?.maxStacks ?? 0);
  let primaryCount = 0;
  let spillCount = 0;
  for (let i = 0; i < count; i++) {
    if (room(primary)) {
      stacks[primary] = (stacks[primary] ?? 0) + 1;
      primaryCount++;
    } else if (spill && room(spill)) {
      stacks[spill] = (stacks[spill] ?? 0) + 1;
      spillCount++;
    }
  }
  return { primary, spill, primaryCount, spillCount };
}

/** What a held favour will actually grant next expedition (spill-aware). */
export function favourGrantPreview(progress: SanctuaryProgress): GrantPreview {
  const bonus = progress.favour ? HEART_MAX_BONUSES[progress.favour] : undefined;
  if (!bonus) return { primary: '', primaryCount: 0, spillCount: 0 };
  return previewGrant(progress, bonus.upgrade, FAVOUR_SPILL[progress.favour ?? ''], 2);
}

/** What a held favour will grant if called in now (pre-call shape). */
export function favourGrantPreviewFor(progress: SanctuaryProgress, npcId: string): GrantPreview {
  const settled: SanctuaryProgress = {
    ...progress,
    trust: {
      ...(progress.trust ?? {}),
      [npcId]: Math.max(0, (progress.trust?.[npcId] ?? 0) - 1),
    },
    favour: npcId,
  };
  return favourGrantPreview(settled);
}

/** What a meditation boon will actually grant next expedition (spill-aware). */
export function boonGrantPreview(progress: SanctuaryProgress): GrantPreview {
  const boon = progress.boon ?? undefined;
  if (!boon) return { primary: '', primaryCount: 0, spillCount: 0 };
  // Expedition order is favour first, boon second: simulate the held
  // favour's two stacks before judging the boon's room.
  const favourBonus = progress.favour ? HEART_MAX_BONUSES[progress.favour] : undefined;
  if (!favourBonus) return previewGrant(progress, boon, BOON_SPILL[boon], 1);
  const stacks = preGrantStacks(progress);
  const room = (id: string): boolean =>
    (stacks[id] ?? 0) < (UPGRADES.find((u) => u.id === id)?.maxStacks ?? 0);
  const grantOne = (primary: string, spill?: string): void => {
    if (room(primary)) stacks[primary] = (stacks[primary] ?? 0) + 1;
    else if (spill && room(spill)) stacks[spill] = (stacks[spill] ?? 0) + 1;
  };
  const favourSpill = FAVOUR_SPILL[progress.favour ?? ''];
  grantOne(favourBonus.upgrade, favourSpill);
  grantOne(favourBonus.upgrade, favourSpill);
  const spill = BOON_SPILL[boon];
  if (room(boon)) return { primary: boon, spill, primaryCount: 1, spillCount: 0 };
  if (spill && room(spill)) return { primary: boon, spill, primaryCount: 0, spillCount: 1 };
  return { primary: boon, spill, primaryCount: 0, spillCount: 0 };
}

export function createExpedition(
  seed: number,
  knownFragments: readonly string[],
  startDepth: number,
  progress: SanctuaryProgress,
  difficulty: Difficulty = 'normal'
): RunState {
  const run = createRun(seed, knownFragments, difficulty);
  run.depth = Number.isFinite(startDepth)
    ? Math.max(0, Math.min(Math.floor(startDepth), FLOOR_PLANS.length - 1))
    : 0;
  run.startDepth = run.depth;
  const p = run.player;

  // Resident chapters and full trust pay permanent starting stacks (bonuses.ts).
  // They clip to the meta cap BEFORE paid restorations land, so a bought
  // level is never the stack that gets clipped away.
  // Dash reach is earned inside the expedition now: the Long Stride skill
  // card (the dash_reach upgrade) is the only way to widen a dash, so stored
  // legacy dashReach tiers no longer apply here.
  for (const [upgrade, stacks] of Object.entries(
    permanentBonusStacks(
      progress.quests?.claimed ?? [],
      progress.trust,
      progress.feats ?? [],
      progress.favour ?? null
    )
  )) {
    p.upgrades[upgrade] = (p.upgrades[upgrade] ?? 0) + stacks;
  }

  // Meta progression banks at most PERMANENT_STACK_CAP stacks into any
  // upgrade; the rest stays draftable and favour/boon stacks always land.
  for (const u of UPGRADES) {
    if (u.featOnly) continue;
    const cur = p.upgrades[u.id] ?? 0;
    if (cur > PERMANENT_STACK_CAP) p.upgrades[u.id] = PERMANENT_STACK_CAP;
  }

  for (const def of RESTORATIONS) {
    const level = restorationLevel(progress, def.id);
    if (level > 0) p.upgrades[def.upgrade] = (p.upgrades[def.upgrade] ?? 0) + level * def.perLevel;
  }

  // Masterwork stacks land with the favour group, past the cap clip above,
  // so a completionist's paid tier always arrives (never clipped away).
  // One spill-aware stack: the primary if it has room, else its secondary,
  // so a paid stack never lands void on a saturated primary (wave54).
  const grantStack = (primary: string, spill?: string): void => {
    const room = (id: string): boolean =>
      (p.upgrades[id] ?? 0) < (UPGRADES.find((u) => u.id === id)?.maxStacks ?? 0);
    if (room(primary)) p.upgrades[primary] = (p.upgrades[primary] ?? 0) + 1;
    else if (spill && room(spill)) p.upgrades[spill] = (p.upgrades[spill] ?? 0) + 1;
  };
  for (const def of RESTORATIONS) {
    if (masterworkLevel(progress, def.id) >= 1) grantStack(def.upgrade, MASTERWORK_SPILL[def.id]);
  }

  // A called-in favour pays two stacks of that resident's full-trust upgrade
  // for this expedition only; the permanent heart stack already paused when
  // the heart was spent (trust now reads below three). A saturated primary
  // spills each stack to its secondary so the paid favour never lands void.
  if (progress.favour) {
    const bonus = HEART_MAX_BONUSES[progress.favour];
    if (bonus) {
      grantStack(bonus.upgrade, FAVOUR_SPILL[progress.favour]);
      grantStack(bonus.upgrade, FAVOUR_SPILL[progress.favour]);
    }
  }

  // The meditation boon lands before vestige rolls so the rolls see (and
  // respect) the stacks it grants instead of spending the last cap slot.
  if (progress.boon) grantStack(progress.boon, BOON_SPILL[progress.boon]);

  // No record may exceed its draft cap before vestige rolls respect it.
  for (const u of UPGRADES) {
    const cur = p.upgrades[u.id] ?? 0;
    if (cur > u.maxStacks) p.upgrades[u.id] = u.maxStacks;
  }

  // The starting stance is set before vestige rolls so stance-filtered
  // cards (Echo Strike) are never granted dead, and pity cadence mirrors
  // the in-run twelve-offer guarantee positionally.
  p.weapon = normalizeWeaponId(progress.startingWeapon);
  const vestige = run.depth;
  const rng = new Rng((seed ^ 0x9e3779b9) >>> 0);
  // Planned-kit live DR for the draft gate: the worn board startingKitPlan
  // would choose, so vestige guard/aegis picks are never live-zero.
  const plannedSlots: EquipmentSlots = {
    weapon: null,
    armor: null,
    trinket: null,
    head: null,
    cape: null,
  };
  const plannedKit = startingKitPlan(progress.vault ?? [], {
    weapon: p.weapon,
    relicRanks: progress.relicRanks,
    attunedRelic: progress.attunedRelic,
  });
  for (const [slot, defId] of Object.entries(plannedKit.worn))
    if (defId)
      plannedSlots[slot as keyof EquipmentSlots] = {
        uid: 0,
        defId,
        rank: relicRank(progress, defId),
      };
  for (let i = 0; i < vestige; i++) {
    // Capacity cards pay their items in applyChoice, which this loop
    // bypasses — an unchosen vestige pick granting them would still be a
    // dead stack, so the vestige pool excludes the capacity ids.
    const vestigeTaken = { ...p.upgrades };
    for (const capId of ['mana_rack', 'bomb_rig', 'trap_kit'])
      vestigeTaken[capId] = UPGRADES.find((u) => u.id === capId)?.maxStacks ?? 99;
    const liveDr = applyAspect(
      applyEquipment(computeStats(vestigeTaken), plannedSlots, p.weapon),
      progress.aspect ?? 'none'
    ).damageReduction;
    const [id] = rollChoices(rng, vestigeTaken, 1, 'normal', p.weapon, (i + 1) % 12 === 0, liveDr);
    if (!id) break;
    p.upgrades[id] = (p.upgrades[id] ?? 0) + 1;
  }

  // Quest rewards live in a permanent vault; each expedition takes as many as
  // the worn slots and bag hold, with the attuned relic equipped before the
  // rest so its slot is reserved. Overflow relics wait at home in the vault.
  // The starting stance was set before the vestige loop above, so a
  // stance-locked relic cannot occupy a slot it would be dark in.
  // Best per slot wins: rarity, then reforge rank, then set membership,
  // then acquisition order. A stance-dark attuned relic rides in the bag
  // (it cannot reserve a worn slot) rather than staying home.
  const ordered = plannedKit.ordered;
  for (const defId of ordered) {
    try {
      const def = equipmentDef(defId);
      const canWear = !p.equipment[def.slot] && weaponAllows(def, p.weapon);
      // A relic that cannot be worn still needs a free bag cell, or it stays home.
      if (!canWear && p.inventory.length >= INVENTORY_SLOTS) continue;
      const item = { uid: p.nextEquipmentId++, defId, rank: relicRank(progress, defId) };
      if (canWear) p.equipment[def.slot] = item;
      else p.inventory.push(item);
    } catch {
      // Unknown id in an old save: ignore rather than break the expedition.
    }
  }

  // Starting kit counts as equipping a relic for the field manual.
  if (Object.values(p.equipment).some(Boolean)) run.stats.onboarding |= 16;

  p.level = 1 + run.depth;
  p.xp = 0;
  p.aspect = progress.aspect && isAspectId(progress.aspect) ? progress.aspect : 'none';
  refreshStats(p);
  p.health = p.stats.maxHealth;
  p.mana = p.stats.maxMana;
  p.potions = p.stats.maxPotions;
  // The Cairn's banked offerings are spent shards, not saved echoes.
  // Sqrt-scaled by difficulty (40/45/50): faucets scale linearly, but an
  // unspent Cairn bank rebates echoes at settlement, so linear scaling
  // would refund the full offering cost on Nightmare.
  p.shards = cairnOfferings(progress) * cairnGrantPerOffering(difficulty);
  p.resonance = 0;
  p.resonanceTime = 0;
  run.pendingChoices = [];
  // Expedition omen: a daily-style twist rolled from the seed, so normal runs
  // vary too. Daily runs override it with the date twist (see activeModifier).
  run.omen = rollOmen(seed);
  return run;
}
