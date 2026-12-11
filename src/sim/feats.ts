import type { RunState } from './run';
import { FLOOR_PLANS } from './content';

/**
 * Feats: a permanent mastery ladder evaluated once per settled run.
 *
 * CyberPulse's literature review (ADR-002/028) shows variable rewards pull
 * players in, but settlement-evaluated achievements are what stay visible
 * after the run ends. Feats are idempotent (a set union at settlement), so
 * re-settling can never farm them, and the catalog lives in one module.
 */

export interface FeatDef {
  id: string;
  name: string;
  text: string;
}

/** Ladder tiers added in wave 39, shared by the catalog, evaluation and progress. */
const NEW_SECTION_TIERS = [
  3, 4, 6, 7, 9, 10, 11, 12, 13, 14, 16, 17, 18, 19, 20, 21, 23, 24, 25, 26, 27,
] as const;
const LIFETIME_KILL_TIERS: ReadonlyArray<readonly [number, string, string]> = [
  [250, 'kills_250', 'Relentless'],
  [750, 'kills_750', 'Brawler'],
  [1000, 'kills_1000', 'Thousandfold'],
  [1500, 'kills_1500', 'Butcher'],
  [3000, 'kills_3000', 'Reaver'],
  [5000, 'kills_5000', 'Scourge'],
  [7500, 'kills_7500', 'Annihilator'],
  [10000, 'kills_10000', 'Memory Reaper'],
];
const LIFETIME_WIN_TIERS: ReadonlyArray<readonly [number, string, string]> = [
  [2, 'wins_2', 'Double Crown'],
  [3, 'wins_3', 'Triple Crown'],
  [10, 'wins_10', 'Tenfold Victor'],
  [15, 'wins_15', 'Dynasty'],
  [25, 'wins_25', 'Eternal Champion'],
];
const LIFETIME_FRAGMENT_TIERS: ReadonlyArray<readonly [number, string, string]> = [
  [1, 'frag_1', 'First Fragment'],
  [5, 'frag_5', 'Shards'],
  [20, 'frag_20', 'Well Remembered'],
  [25, 'frag_25', 'Quarter Index'],
  [30, 'frag_30', 'Deep Index'],
  [40, 'frag_40', 'Complete Memory'],
];
const VAULT_TIERS: ReadonlyArray<readonly [number, string, string]> = [
  [1, 'vault_1', 'First Keepsake'],
  [3, 'vault_3', 'Trinity'],
  [8, 'vault_8', 'Armed'],
  [15, 'vault_15', 'Hoarder'],
  [20, 'vault_20', 'Vault Lord'],
  [28, 'vault_28', 'Complete Vault'],
];
const LIFETIME_BOSS_TIERS: ReadonlyArray<readonly [number, string, string]> = [
  [1, 'bosslife_1', 'First Guardian'],
  [10, 'bosslife_10', 'Guardian Slayer'],
  [25, 'bosslife_25', 'Giant Hunter'],
  [50, 'bosslife_50', 'Giantbane'],
  [75, 'bosslife_75', 'Doom of Giants'],
  [100, 'bosslife_100', "Guardian's End"],
];
const LIFETIME_ELITE_TIERS: ReadonlyArray<readonly [number, string, string]> = [
  [10, 'elitelife_10', 'Tested'],
  [50, 'elitelife_50', 'Elite Slayer'],
  [100, 'elitelife_100', 'Apex Predator'],
  [250, 'elitelife_250', 'Nemesis'],
];
const RUN_KILL_TIERS: ReadonlyArray<readonly [number, string, string]> = [
  [100, 'runkills_100', 'Rampage'],
  [250, 'runkills_250', 'Massacre'],
  [500, 'runkills_500', 'Hecatomb'],
  [750, 'runkills_750', 'Extermination'],
];
const DAMAGE_TIERS: ReadonlyArray<readonly [number, string, string]> = [
  [5000, 'dmg_5000', 'Heavy Hitter'],
  [15000, 'dmg_15000', 'Devastator'],
  [30000, 'dmg_30000', 'Ruination'],
];
const ROOM_TIERS: ReadonlyArray<readonly [number, string, string]> = [
  [15, 'rooms_15', 'Room Sweeper'],
  [30, 'rooms_30', 'Housekeeper'],
  [50, 'rooms_50', 'Purifier'],
];
const GRAZE_TIERS: ReadonlyArray<readonly [number, string, string]> = [
  [50, 'grazes_50', 'Brush With Death'],
  [100, 'grazes_100', "Hair's Breadth"],
  [150, 'grazes_150', 'Phantom Step'],
];
const FLOOR_TIERS: ReadonlyArray<readonly [number, string, string]> = [
  [2, 'floors_2', 'Twice Restored'],
  [4, 'floors_4', 'House Builder'],
  [6, 'floors_6', 'Rebuilder'],
];
const RUN_ELITE_TIERS: ReadonlyArray<readonly [number, string, string]> = [
  [5, 'elites_5', 'Ambush Survivor'],
  [20, 'elites_20', 'Apex Hunter'],
];

export const FEATS: readonly FeatDef[] = [
  { id: 'first_steps', name: 'First Steps', text: 'Reach Section 2.' },
  { id: 'delver', name: 'Delver', text: 'Reach Section 8.' },
  { id: 'abyss_walker', name: 'Abyss Walker', text: 'Reach Section 15.' },
  { id: 'slayer', name: 'Slayer', text: 'Put down 500 memories across all runs.' },
  { id: 'executioner', name: 'Executioner', text: 'Defeat 4 guardians in one expedition.' },
  { id: 'restorer', name: 'Restorer', text: 'Restore a floor to its full-clear bonus.' },
  { id: 'champion', name: 'Colosseum Champion', text: 'Survive a colosseum to the final wave.' },
  { id: 'flow_master', name: 'Flow Master', text: 'Reach a 10-kill flow streak.' },
  { id: 'grazer', name: 'Ghost', text: 'Graze 25 attacks in one expedition.' },
  { id: 'surge_rider', name: 'Surge Rider', text: 'Ride 3 loot surges in one expedition.' },
  { id: 'comeback', name: 'Comeback', text: 'Land 3 clutch kills while near death.' },
  { id: 'victor', name: 'Victor', text: 'Finish the expedition. The world remembers.' },
  { id: 'deeper', name: 'Deeper', text: 'Reach Section 5.' },
  { id: 'threshold', name: 'Threshold', text: 'Reach Section 22.' },
  { id: 'blooded', name: 'Blooded', text: 'Put down 100 memories across all runs.' },
  { id: 'reaper', name: 'Reaper', text: 'Put down 2000 memories across all runs.' },
  { id: 'seasoned', name: 'Seasoned', text: 'Win 5 expeditions.' },
  { id: 'collector', name: 'Collector', text: 'Keep 5 relics in the vault at once.' },
  { id: 'vaultkeeper', name: 'Vaultkeeper', text: 'Keep 11 relics in the vault at once.' },
  { id: 'remembered', name: 'Remembered', text: 'Recover 10 memory fragments across all runs.' },
  { id: 'guardianbane', name: 'Guardianbane', text: 'Defeat 8 guardians in one expedition.' },
  { id: 'untouchable', name: 'Untouchable', text: 'Graze 75 attacks in one expedition.' },
  { id: 'elite_hunter', name: 'Elite Hunter', text: 'Defeat 10 elites in one expedition.' },
  {
    id: 'phoenix',
    name: 'Phoenix',
    text: 'Land 8 clutch kills while near death in one expedition.',
  },
  ...NEW_SECTION_TIERS.map((n) => ({
    id: `sec_${n}`,
    name: `Section ${n}`,
    text: `Reach Section ${n}.`,
  })),
  ...LIFETIME_KILL_TIERS.map(([n, id, name]) => ({
    id,
    name,
    text: `Put down ${n} memories across all runs.`,
  })),
  ...LIFETIME_WIN_TIERS.map(([n, id, name]) => ({
    id,
    name,
    text: `Win ${n} expeditions across all runs.`,
  })),
  ...LIFETIME_FRAGMENT_TIERS.map(([n, id, name]) => ({
    id,
    name,
    text: `Recover ${n} memory fragments across all runs.`,
  })),
  ...VAULT_TIERS.map(([n, id, name]) => ({
    id,
    name,
    text: `Keep ${n} relics in the vault at once.`,
  })),
  ...LIFETIME_BOSS_TIERS.map(([n, id, name]) => ({
    id,
    name,
    text: `Defeat ${n} guardians across all runs.`,
  })),
  ...LIFETIME_ELITE_TIERS.map(([n, id, name]) => ({
    id,
    name,
    text: `Defeat ${n} elites across all runs.`,
  })),
  ...RUN_KILL_TIERS.map(([n, id, name]) => ({
    id,
    name,
    text: `Put down ${n} memories in one expedition.`,
  })),
  ...DAMAGE_TIERS.map(([n, id, name]) => ({
    id,
    name,
    text: `Deal ${n} damage in one expedition.`,
  })),
  ...ROOM_TIERS.map(([n, id, name]) => ({
    id,
    name,
    text: `Clear ${n} rooms in one expedition.`,
  })),
  ...GRAZE_TIERS.map(([n, id, name]) => ({
    id,
    name,
    text: `Graze ${n} attacks in one expedition.`,
  })),
  ...FLOOR_TIERS.map(([n, id, name]) => ({
    id,
    name,
    text: `Restore ${n} floors in one expedition.`,
  })),
  ...RUN_ELITE_TIERS.map(([n, id, name]) => ({
    id,
    name,
    text: `Defeat ${n} elites in one expedition.`,
  })),
  { id: 'first_bolt', name: 'First Bolt', text: 'Fire a bolt.' },
  { id: 'first_relic', name: 'First Relic', text: 'Equip a relic.' },
];

export interface FeatContext {
  fragments: number;
  kills: number;
  victories: number;
  vaultSize: number;
  /** Lifetime guardians defeated; falls back to this run's count when absent. */
  bossKills?: number;
  /** Lifetime elites defeated; falls back to this run's count when absent. */
  eliteKills?: number;
}

/** Pure predicate pass: returns every feat id earned by this settlement. */
export function evaluateFeats(context: FeatContext, run: RunState, won: boolean): string[] {
  const earned: string[] = [];
  const s = run.stats;
  const section = run.depth + 1;
  if (section >= 2) earned.push('first_steps');
  if (section >= 8) earned.push('delver');
  if (section >= 15) earned.push('abyss_walker');
  if (context.kills >= 500) earned.push('slayer');
  if (s.bossKills >= 4) earned.push('executioner');
  if (s.floorsRestored >= 1) earned.push('restorer');
  if (s.colosseumsWon >= 1) earned.push('champion');
  if (s.bestResonance >= 10) earned.push('flow_master');
  if (s.grazes >= 25) earned.push('grazer');
  if (s.surges >= 3) earned.push('surge_rider');
  if (s.clutchKills >= 3) earned.push('comeback');
  if (won) earned.push('victor');
  if (section >= 5) earned.push('deeper');
  if (section >= 22) earned.push('threshold');
  if (context.kills >= 100) earned.push('blooded');
  if (context.kills >= 2000) earned.push('reaper');
  if (context.victories >= 5) earned.push('seasoned');
  if (context.vaultSize >= 5) earned.push('collector');
  if (context.vaultSize >= 11) earned.push('vaultkeeper');
  if (context.fragments >= 10) earned.push('remembered');
  if (s.bossKills >= 8) earned.push('guardianbane');
  if (s.grazes >= 75) earned.push('untouchable');
  if (s.eliteKills >= 10) earned.push('elite_hunter');
  if (s.clutchKills >= 8) earned.push('phoenix');
  for (const n of NEW_SECTION_TIERS) if (section >= n) earned.push(`sec_${n}`);
  for (const [n, id] of LIFETIME_KILL_TIERS) if (context.kills >= n) earned.push(id);
  for (const [n, id] of LIFETIME_WIN_TIERS) if (context.victories >= n) earned.push(id);
  for (const [n, id] of LIFETIME_FRAGMENT_TIERS) if (context.fragments >= n) earned.push(id);
  for (const [n, id] of VAULT_TIERS) if (context.vaultSize >= n) earned.push(id);
  const lifetimeBosses = context.bossKills ?? s.bossKills;
  for (const [n, id] of LIFETIME_BOSS_TIERS) if (lifetimeBosses >= n) earned.push(id);
  const lifetimeElites = context.eliteKills ?? s.eliteKills;
  for (const [n, id] of LIFETIME_ELITE_TIERS) if (lifetimeElites >= n) earned.push(id);
  for (const [n, id] of RUN_KILL_TIERS) if (s.kills >= n) earned.push(id);
  for (const [n, id] of DAMAGE_TIERS) if (s.damageDealt >= n) earned.push(id);
  for (const [n, id] of ROOM_TIERS) if (s.roomsCleared >= n) earned.push(id);
  for (const [n, id] of GRAZE_TIERS) if (s.grazes >= n) earned.push(id);
  for (const [n, id] of FLOOR_TIERS) if (s.floorsRestored >= n) earned.push(id);
  for (const [n, id] of RUN_ELITE_TIERS) if (s.eliteKills >= n) earned.push(id);
  if ((s.onboarding & 2) !== 0) earned.push('first_bolt');
  if ((s.onboarding & 16) !== 0) earned.push('first_relic');
  return earned;
}

export interface FeatProgressContext {
  kills: number;
  bestDepth: number;
  bestResonance: number;
  victories: number;
  /** Relics currently kept in the vault; defaults to none for older callers. */
  vaultSize?: number;
  /** Memory fragments recovered across all runs; defaults to none. */
  fragments?: number;
  /** Lifetime guardians defeated; defaults to none. */
  bossKills?: number;
  /** Lifetime elites defeated; defaults to none. */
  eliteKills?: number;
}

/**
 * Endowed-progress preview (a Zeigarnik nudge): how close the unfinished
 * countable feats are. Per-run feats (executioner, restorer, ...) have no
 * standing progress and return undefined.
 */
export function featProgress(
  id: string,
  context: FeatProgressContext
): { current: number; target: number } | undefined {
  // Wave-39 ladders encode their target in the id (sec_13, kills_1000, ...).
  const ladder = (
    prefix: string,
    value: number
  ): { current: number; target: number } | undefined => {
    if (!id.startsWith(prefix)) return undefined;
    const target = Number(id.slice(prefix.length));
    if (!Number.isFinite(target) || target <= 0) return undefined;
    return { current: Math.min(value, target), target };
  };
  const tier =
    ladder('sec_', context.bestDepth) ??
    ladder('kills_', context.kills) ??
    ladder('wins_', context.victories) ??
    ladder('frag_', context.fragments ?? 0) ??
    ladder('vault_', context.vaultSize ?? 0) ??
    ladder('bosslife_', context.bossKills ?? 0) ??
    ladder('elitelife_', context.eliteKills ?? 0);
  if (tier) return tier;
  switch (id) {
    case 'first_steps':
      return { current: Math.min(context.bestDepth, 2), target: 2 };
    case 'delver':
      return { current: Math.min(context.bestDepth, 8), target: 8 };
    case 'abyss_walker':
      return { current: Math.min(context.bestDepth, 15), target: 15 };
    case 'slayer':
      return { current: Math.min(context.kills, 500), target: 500 };
    case 'flow_master':
      return { current: Math.min(context.bestResonance, 10), target: 10 };
    case 'victor':
      return { current: Math.min(context.victories, 1), target: 1 };
    case 'deeper':
      return { current: Math.min(context.bestDepth, 5), target: 5 };
    case 'threshold':
      return { current: Math.min(context.bestDepth, 22), target: 22 };
    case 'blooded':
      return { current: Math.min(context.kills, 100), target: 100 };
    case 'reaper':
      return { current: Math.min(context.kills, 2000), target: 2000 };
    case 'seasoned':
      return { current: Math.min(context.victories, 5), target: 5 };
    case 'collector':
      return { current: Math.min(context.vaultSize ?? 0, 5), target: 5 };
    case 'vaultkeeper':
      return { current: Math.min(context.vaultSize ?? 0, 11), target: 11 };
    case 'remembered':
      return { current: Math.min(context.fragments ?? 0, 10), target: 10 };
    default:
      return undefined;
  }
}

/**
 * Feats the ladder can actually show: ids FEATS defines, once each. The hub
 * header prints this beside chips that list only real feats, so a repeated or
 * invented id must not push the count past the total.
 */
export function earnedFeatCount(earned: readonly string[]): number {
  const have = new Set(earned);
  return FEATS.filter((feat) => have.has(feat.id)).length;
}

/**
 * Streak-announcer copy: names the flow streak at each milestone the fight can
 * actually reach. Resonance is clamped to `RESONANCE_MAX`, so the table stops
 * there; copy for longer streaks would be unreachable. Pure, so the App and the
 * tests share the wording.
 */
export function flowMilestone(count: number): string | undefined {
  if (count === 5) return 'Flow quickens — x5';
  if (count === 10) return 'The deep notices — flow x10';
  return undefined;
}

export interface ScoreBreakdown {
  total: number;
  parts: Array<{ label: string; value: number }>;
}

/**
 * Transparent run scoring (cyberpulse ADR-035): one comparable number per
 * settled run. Nightmare pays a premium, story pays a discount.
 */
/** The shared difficulty premium/discount for score and echo settlement. */
export function difficultyMultiplier(difficulty: RunState['difficulty']): number {
  return difficulty === 'nightmare' ? 1.25 : difficulty === 'story' ? 0.8 : 1;
}

export function scoreRun(run: RunState, won: boolean): ScoreBreakdown {
  const s = run.stats;
  // Finite-or-zero whole counts: a NaN or overflowed counter must never
  // poison the banked best score (wave55, echo-parity with wave54 caps).
  const cnt = (v: number): number => (Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  const parts = [
    { label: 'Depth', value: (cnt(run.depth) + 1) * 100 },
    { label: 'Kills', value: cnt(s.kills) * 5 },
    { label: 'Guardians', value: cnt(s.bossKills) * 150 },
    { label: 'Elites', value: cnt(s.eliteKills) * 25 },
    { label: 'Restored', value: Math.min(cnt(s.floorsRestored), FLOOR_PLANS.length) * 200 },
    { label: 'Colosseum', value: cnt(s.colosseumsWon) * 250 },
    { label: 'Clutch', value: cnt(s.clutchKills) * 75 },
    { label: 'Grazes', value: cnt(s.grazes) * 2 },
    { label: 'Surges', value: cnt(s.surges) * 50 },
  ];
  if (won) parts.push({ label: 'Victory', value: 1000 });
  // The Depth part is a yardstick, not earnings: it stays unmultiplied so
  // scores compare across difficulties. Only performance parts scale.
  const depthPart = parts[0].value;
  const perfRaw = parts.slice(1).reduce((sum, part) => sum + part.value, 0);
  const mult = difficultyMultiplier(run.difficulty);
  const total = depthPart + Math.round(perfRaw * mult);
  if (mult !== 1 && perfRaw > 0) {
    // The end screens print these parts, so they must reconstruct the total
    // exactly (ADR-035). Largest-remainder apportionment keeps every
    // non-Depth value non-negative while absorbing the rounding difference.
    const perfTotal = total - depthPart;
    const exact = parts.slice(1).map((part) => (part.value * perfTotal) / perfRaw);
    const whole = exact.map(Math.floor);
    const remainder = perfTotal - whole.reduce((sum, value) => sum + value, 0);
    const ranked = exact
      .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
      .sort((a, b) => b.fraction - a.fraction);
    for (const { index } of ranked.slice(0, remainder)) whole[index]++;
    parts.forEach((part, index) => {
      if (index > 0) part.value = whole[index - 1];
    });
  }
  return { total, parts };
}
