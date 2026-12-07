/**
 * Upgrades offered on level-up, from chests and at shrines.
 *
 * A player's stats are always recomputed from the base values plus the count
 * of each upgrade taken, so a save only needs the counts.
 */
import type { Rng } from './rng';

export type Rarity = 'common' | 'rare' | 'epic';

export interface PlayerStats {
  maxHealth: number;
  maxMana: number;
  /** Mana per second. */
  manaRegen: number;
  /** Pixels per second. */
  moveSpeed: number;
  meleeDamage: number;
  /** Swing speed multiplier. */
  attackSpeed: number;
  critChance: number;
  critMultiplier: number;
  dashCharges: number;
  /** Seconds to recharge one dash. */
  dashRecharge: number;
  /** Multiplier on how far one dash carries the walker (1 = the base dash). */
  dashDistance: number;
  dashStrike: boolean;
  boltDamage: number;
  boltCost: number;
  boltCount: number;
  boltPierce: number;
  /** Fraction of melee damage healed. */
  lifesteal: number;
  /** Fraction of incoming damage ignored, capped below 1. */
  damageReduction: number;
  pickupRadius: number;
  maxPotions: number;
  /** Mana flasks the walker can carry at once. */
  maxManaFlask: number;
  /** Bombs the walker can carry at once. */
  maxBombs: number;
  /** Traps the walker can carry at once. */
  maxTraps: number;
  shockwave: boolean;
  manaOnKill: number;
}

export const BASE_STATS: Readonly<PlayerStats> = {
  maxHealth: 100,
  maxMana: 60,
  manaRegen: 5,
  moveSpeed: 190,
  meleeDamage: 16,
  attackSpeed: 1,
  critChance: 0.05,
  critMultiplier: 1.75,
  dashCharges: 2,
  dashRecharge: 1.1,
  dashDistance: 1,
  dashStrike: false,
  boltDamage: 14,
  boltCost: 18,
  boltCount: 1,
  boltPierce: 0,
  lifesteal: 0,
  damageReduction: 0,
  pickupRadius: 64,
  maxPotions: 3,
  maxManaFlask: 3,
  maxBombs: 4,
  maxTraps: 3,
  shockwave: false,
  manaOnKill: 0,
};

export interface UpgradeDef {
  id: string;
  name: string;
  description: string;
  rarity: Rarity;
  /** Times it can be taken; offers skip maxed upgrades. */
  maxStacks: number;
  /**
   * Feat-only micro bonuses: applied by computeStats like any upgrade, but
   * never offered as level-up cards (rollChoices skips them). Each earned
   * feat grants one stack of one micro upgrade — deliberately tiny.
   */
  featOnly?: boolean;
  apply(stats: PlayerStats): void;
}

export const UPGRADES: readonly UpgradeDef[] = [
  {
    id: 'vitality',
    name: 'Vitality',
    description: '+20 max health',
    rarity: 'common',
    maxStacks: 8,
    apply: (s) => void (s.maxHealth += 20),
  },
  {
    id: 'edge',
    name: 'Keen Edge',
    description: '+18% melee damage',
    rarity: 'common',
    maxStacks: 8,
    apply: (s) => void (s.meleeDamage *= 1.18),
  },
  {
    id: 'haste',
    name: 'Quickened Arm',
    description: '+12% attack speed',
    rarity: 'common',
    maxStacks: 5,
    apply: (s) => void (s.attackSpeed *= 1.12),
  },
  {
    id: 'swift',
    name: 'Fleet Step',
    description: '+8% move speed',
    rarity: 'common',
    maxStacks: 4,
    apply: (s) => void (s.moveSpeed *= 1.08),
  },
  {
    id: 'precision',
    name: 'Precision',
    description: '+8% critical chance',
    rarity: 'common',
    maxStacks: 5,
    apply: (s) => void (s.critChance += 0.08),
  },
  {
    id: 'brutal',
    name: 'Brutality',
    description: '+40% critical damage',
    rarity: 'rare',
    maxStacks: 3,
    apply: (s) => void (s.critMultiplier += 0.4),
  },
  {
    id: 'flow',
    name: 'Mana Flow',
    description: '+15 max mana, +40% mana regen',
    rarity: 'common',
    maxStacks: 5,
    apply: (s) => {
      s.maxMana += 15;
      s.manaRegen *= 1.4;
    },
  },
  {
    id: 'bolt_power',
    name: 'Focused Bolt',
    description: '+35% bolt damage',
    rarity: 'common',
    maxStacks: 5,
    apply: (s) => void (s.boltDamage *= 1.35),
  },
  {
    id: 'bolt_split',
    name: 'Split Bolt',
    description: 'Bolts fire one extra projectile',
    rarity: 'rare',
    maxStacks: 2,
    apply: (s) => void (s.boltCount += 1),
  },
  {
    id: 'bolt_pierce',
    name: 'Piercing Bolt',
    description: 'Bolts pass through one more enemy',
    rarity: 'rare',
    maxStacks: 3,
    apply: (s) => void (s.boltPierce += 1),
  },
  {
    id: 'guard',
    name: 'Stone Skin',
    description: 'Take 10% less damage',
    rarity: 'rare',
    maxStacks: 5,
    apply: (s) => void (s.damageReduction = Math.min(0.6, s.damageReduction + 0.1)),
  },
  {
    id: 'leech',
    name: 'Memory Leech',
    description: 'Heal 4% of melee damage dealt',
    rarity: 'rare',
    maxStacks: 3,
    apply: (s) => void (s.lifesteal += 0.04),
  },
  {
    id: 'dash_charge',
    name: 'Second Step',
    description: '+1 dash charge',
    rarity: 'rare',
    maxStacks: 2,
    apply: (s) => void (s.dashCharges += 1),
  },
  {
    id: 'dash_reach',
    name: 'Long Stride',
    description: '+1x dash distance, up to 3x the base dash',
    rarity: 'rare',
    maxStacks: 2,
    // Two ranks take the dash from its base reach to twice it and then three
    // times it. Dashes work in the maze and in the Sanctuary's rooms alike.
    apply: (s) => void (s.dashDistance = Math.min(3, s.dashDistance + 1)),
  },
  {
    id: 'magnet',
    name: 'Attunement',
    description: '+60% pickup radius, dashes recharge 15% faster',
    rarity: 'common',
    maxStacks: 3,
    apply: (s) => {
      s.pickupRadius *= 1.6;
      s.dashRecharge *= 0.85;
    },
  },
  {
    id: 'flask',
    name: 'Deep Flask',
    description: '+1 potion now, +1 capacity',
    rarity: 'common',
    maxStacks: 5,
    apply: (s) => void (s.maxPotions += 1),
  },
  {
    id: 'mana_rack',
    name: 'Mana Rack',
    description: '+1 mana flask now, +1 capacity',
    rarity: 'common',
    maxStacks: 3,
    apply: (s) => void (s.maxManaFlask += 1),
  },
  {
    id: 'bomb_rig',
    name: 'Bomb Rig',
    description: '+2 bombs now, +2 capacity',
    rarity: 'common',
    maxStacks: 3,
    apply: (s) => void (s.maxBombs += 2),
  },
  {
    id: 'trap_kit',
    name: 'Trap Kit',
    description: '+2 traps now, +2 capacity',
    rarity: 'common',
    maxStacks: 3,
    apply: (s) => void (s.maxTraps += 2),
  },
  {
    id: 'surge',
    name: 'Soul Surge',
    description: 'Kills restore 6 mana',
    rarity: 'common',
    maxStacks: 3,
    apply: (s) => void (s.manaOnKill += 6),
  },
  {
    id: 'dash_strike',
    name: 'Phantom Rush',
    description: 'Dashing through enemies damages them',
    rarity: 'epic',
    maxStacks: 1,
    apply: (s) => void (s.dashStrike = true),
  },
  {
    id: 'shockwave',
    name: 'Echo Strike',
    description: 'A landed combo finisher releases a shockwave',
    rarity: 'epic',
    maxStacks: 1,
    apply: (s) => void (s.shockwave = true),
  },
  {
    id: 'vigor',
    name: 'Deep Breath',
    description: '+35 max health',
    rarity: 'rare',
    maxStacks: 3,
    apply: (s) => void (s.maxHealth += 35),
  },
  {
    id: 'frenzy',
    name: 'Frenzy',
    description: '+20% attack speed',
    rarity: 'rare',
    maxStacks: 3,
    apply: (s) => void (s.attackSpeed *= 1.2),
  },
  {
    id: 'deadeye',
    name: 'Deadeye',
    description: '+12% critical chance, +25% critical damage',
    rarity: 'epic',
    maxStacks: 2,
    apply: (s) => {
      s.critChance += 0.12;
      s.critMultiplier += 0.25;
    },
  },
  {
    id: 'aegis',
    name: 'Aegis',
    description: '+8% damage reduction, +10 max health',
    rarity: 'rare',
    maxStacks: 3,
    apply: (s) => {
      s.damageReduction = Math.min(0.6, s.damageReduction + 0.08);
      s.maxHealth += 10;
    },
  },
  {
    id: 'channel',
    name: 'Channel',
    description: '+25% bolt damage, -15% bolt cost',
    rarity: 'rare',
    maxStacks: 3,
    apply: (s) => {
      s.boltDamage *= 1.25;
      s.boltCost *= 0.85;
    },
  },
  {
    id: 'siphon',
    name: 'Siphon',
    description: '+3% lifesteal, kills restore 4 mana',
    rarity: 'rare',
    maxStacks: 3,
    apply: (s) => {
      s.lifesteal += 0.03;
      s.manaOnKill += 4;
    },
  },
  // Feat micro bonuses (wave 39): one stack per earned feat, rotating over
  // these six. Even all 100 feats total only +34 health, +17 mana, about
  // +9% melee and move speed, +3.2% crit and +3.2% damage reduction.
  {
    id: 'feat_vigor',
    name: 'Deep Vigor',
    description: '+2 max health (feat bonus)',
    rarity: 'common',
    maxStacks: 999,
    featOnly: true,
    apply: (s) => void (s.maxHealth += 2),
  },
  {
    id: 'feat_flow',
    name: 'Deep Flow',
    description: '+1 max mana (feat bonus)',
    rarity: 'common',
    maxStacks: 999,
    featOnly: true,
    apply: (s) => void (s.maxMana += 1),
  },
  {
    id: 'feat_edge',
    name: 'Deep Edge',
    description: '+0.5% melee damage (feat bonus)',
    rarity: 'common',
    maxStacks: 999,
    featOnly: true,
    apply: (s) => void (s.meleeDamage *= 1.005),
  },
  {
    id: 'feat_swift',
    name: 'Deep Fleet',
    description: '+0.5% move speed (feat bonus)',
    rarity: 'common',
    maxStacks: 999,
    featOnly: true,
    apply: (s) => void (s.moveSpeed *= 1.005),
  },
  {
    id: 'feat_precise',
    name: 'Deep Eye',
    description: '+0.2% critical chance (feat bonus)',
    rarity: 'common',
    maxStacks: 999,
    featOnly: true,
    apply: (s) => void (s.critChance += 0.002),
  },
  {
    id: 'feat_guard',
    name: 'Deep Guard',
    description: '+0.2% damage reduction (feat bonus)',
    rarity: 'common',
    maxStacks: 999,
    featOnly: true,
    apply: (s) => void (s.damageReduction = Math.min(0.6, s.damageReduction + 0.002)),
  },
];

const BY_ID = new Map(UPGRADES.map((u) => [u.id, u]));

export function upgradeDef(id: string): UpgradeDef {
  const def = BY_ID.get(id);
  if (!def) throw new Error(`Unknown upgrade '${id}'`);
  return def;
}

/** Trust boundary for save data: the choice screen always calls `upgradeDef`. */
export function upgradeExists(id: string): boolean {
  return BY_ID.has(id);
}

export function computeStats(taken: Readonly<Record<string, number>>): PlayerStats {
  const stats: PlayerStats = { ...BASE_STATS };
  for (const def of UPGRADES) {
    const count = Math.min(taken[def.id] ?? 0, def.maxStacks);
    for (let i = 0; i < count; i++) def.apply(stats);
  }
  return stats;
}

const RARITY_WEIGHTS: Record<'normal' | 'generous', Record<Rarity, number>> = {
  normal: { common: 64, rare: 28, epic: 8 },
  generous: { common: 30, rare: 50, epic: 20 },
};

/** Build families: drafting into a leaning doubles that family's weight. */
const UPGRADE_FAMILIES: ReadonlyArray<readonly string[]> = [
  ['bolt_power', 'bolt_split', 'bolt_pierce', 'channel'],
  ['dash_charge', 'dash_reach', 'dash_strike'],
  ['precision', 'brutal', 'deadeye'],
  ['guard', 'aegis', 'leech', 'siphon', 'vitality', 'vigor'],
  ['edge', 'haste', 'frenzy'],
];

function familyWeight(id: string, taken: Readonly<Record<string, number>>): number {
  const family = UPGRADE_FAMILIES.find((f) => f.includes(id));
  if (!family) return 1;
  return family.some((other) => other !== id && (taken[other] ?? 0) > 0) ? 2 : 1;
}

/**
 * Up to `count` distinct, non-maxed upgrade ids, weighted by rarity.
 * A 3-card draft always opens with a rare-or-better card (no all-common
 * drafts), and cards from a family already taken weigh double.
 */
/** Capacity cards pay their items on draft (wave 47) but stay at quarter
 * weight deliberately: measured EV still trails the flask per slot. */
const CAPACITY_WEIGHT: Readonly<Record<string, number>> = {
  mana_rack: 0.25,
  bomb_rig: 0.25,
  trap_kit: 0.25,
};

export function rollChoices(
  rng: Rng,
  taken: Readonly<Record<string, number>>,
  count = 3,
  luck: 'normal' | 'generous' = 'normal',
  weapon?: string,
  epicPity = false,
  liveDr?: number
): string[] {
  // Echo Strike only fires shockwaves the greatsword already has, so it is
  // a dead epic for that stance and never offered to it. Damage reduction
  // caps at 0.65 after equipment and aspects, so the gate blocks a pick when
  // either the computed stacks or the live total has little room left.
  const drCapped =
    computeStats(taken).damageReduction >= 0.55 || (liveDr !== undefined && liveDr >= 0.6);
  const pool = UPGRADES.filter(
    (u) =>
      !u.featOnly &&
      (taken[u.id] ?? 0) < u.maxStacks &&
      !(weapon === 'greatsword' && u.id === 'shockwave') &&
      !(drCapped && (u.id === 'guard' || u.id === 'aegis'))
  );
  const weights = RARITY_WEIGHTS[luck];
  const picked: string[] = [];
  while (picked.length < count && pool.length > 0) {
    const rarePlusFirst = picked.length === 0 && count >= 3;
    const rarePlus = pool.filter((u) => u.rarity !== 'common');
    // Epic pity: on the twelfth straight epic-less offer the first card is
    // drawn from epics only, so the drought always ends there.
    const epics = epicPity && picked.length === 0 ? pool.filter((u) => u.rarity === 'epic') : [];
    const candidates =
      epics.length > 0 ? epics : rarePlusFirst && rarePlus.length > 0 ? rarePlus : pool;
    const cardWeight = (id: string, rarity: (typeof UPGRADES)[number]['rarity']): number =>
      weights[rarity] * familyWeight(id, taken) * (CAPACITY_WEIGHT[id] ?? 1);
    const total = candidates.reduce((sum, u) => sum + cardWeight(u.id, u.rarity), 0);
    let roll = rng.next() * total;
    let index = 0;
    for (; index < candidates.length - 1; index++) {
      roll -= cardWeight(candidates[index].id, candidates[index].rarity);
      if (roll < 0) break;
    }
    const chosen = candidates[index];
    picked.push(chosen.id);
    pool.splice(pool.indexOf(chosen), 1);
  }
  return picked;
}
