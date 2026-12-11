/**
 * Run state: everything that carries from one floor to the next. It is plain
 * data, so saving a run is JSON.stringify and loading is JSON.parse plus
 * `restoreRun` (which recomputes derived stats).
 */
import { FEAT_PERMANENT_BONUSES } from './bonuses';
import { FINAL_DEPTH, MEMORY_FRAGMENTS } from './content';
import type { Player } from './entities';
import {
  EQUIPMENT_SLOTS,
  clampReforgeRank,
  emptyEquipment,
  INVENTORY_SLOTS,
  equipmentDef,
  equipmentExists,
  type EquipmentItem,
} from './equipment';
import { createPlayer, refreshStats } from './player';
import { Rng } from './rng';
import { normalizeRage, rageDamageScale } from './rage';
import { normalizeStatus } from './status';
import { ENGAGEMENT_TUNING } from './tuning';
import { computeStats, UPGRADES, upgradeExists } from './upgrades';
import { isWeaponId, weaponDef } from './weapons';
import { isAspectId } from './aspects';

export type ChoiceSource = 'level' | 'chest' | 'shrine' | 'wayfarer';

export interface UpgradeChoice {
  source: ChoiceSource;
  options: string[];
  /** Rerolls spent on this choice; the reroll price doubles per reroll. */
  rerolls?: number;
}

export interface RunStats {
  kills: number;
  /** Seconds of simulated play. */
  elapsed: number;
  damageDealt: number;
  roomsCleared: number;
  /** Near misses rewarded during a dash. */
  grazes: number;
  /** Highest flow streak reached. */
  bestResonance: number;
  /** Variable-ratio loot surges seen. */
  surges: number;
  /** Floors restored to completion for the bonus. */
  floorsRestored: number;
  /** Drafts offered since an epic last appeared (epic pity counter). */
  draftsSinceEpic: number;
  /** Section guardians defeated. */
  bossKills: number;
  /** Elite enemies defeated, for the late NPC chapters. */
  eliteKills: number;
  /** Kills landed while the walker was under 25% health (comeback fuel). */
  clutchKills: number;
  /** Colosseum battles survived to the final wave. */
  colosseumsWon: number;
  /**
   * Field-manual checklist bits, set as the walker first does each thing:
   * 1 swung, 2 bolted, 4 dashed, 8 healed, 16 equipped, 32 cleared a room.
   */
  onboarding: number;
}

/**
 * Checklist steps in display order: [bit, pointer label, touch label]. A phone has no LMB or
 * keyboard, so its manual names the on-screen control instead.
 */
export const ONBOARDING_STEPS: ReadonlyArray<readonly [number, string, string]> = [
  [1, 'Strike with LMB', 'Strike with the right stick'],
  [2, 'Fire a bolt with RMB', 'Fire a bolt with the Bolt button'],
  [4, 'Dash through danger with Space', 'Dash through danger with the Dash button'],
  [8, 'Drink a flask with Q', 'Drink a flask with the Flask button'],
  [16, 'Equip a relic with I', 'Equip a relic from the Relics button'],
  [32, 'Clear a hostile room', 'Clear a hostile room'],
];

/** First unfinished checklist step, or undefined when the manual is done. */
export function nextOnboardingStep(done: number, touch = false): string | undefined {
  for (const [bit, pointerLabel, touchLabel] of ONBOARDING_STEPS)
    if ((done & bit) === 0) return touch ? touchLabel : pointerLabel;
  return undefined;
}

/** Expedition modifier (omen / daily twist) definition. */
export interface ModifierDef {
  id: string;
  name: string;
  text: string;
}

/**
 * The modifier table both daily twists and expedition omens roll from.
 * (SaveStore re-exports this as DAILY_MODIFIERS for the daily UI.)
 */
export const MODIFIER_DEFS: readonly ModifierDef[] = [
  { id: 'ember_tide', name: 'Ember Tide', text: '+25% shards from every drop.' },
  { id: 'heavy_air', name: 'Heavy Air', text: 'Enemies hit 15% harder.' },
  { id: 'restless_dead', name: 'Restless Dead', text: 'Every wave brings one extra enemy.' },
  { id: 'keen_edge', name: 'Keen Edge', text: 'The walker deals +15% damage.' },
];

/**
 * Rolls an expedition omen from the run seed: ~20% no omen, otherwise one of
 * the four modifiers. Uses an independent stream (mixed seed) so existing
 * seeds generate identical floors with or without omens.
 */
export function rollOmen(seed: number): string | undefined {
  const rng = new Rng((seed ^ 0x6f6d656e) >>> 0);
  const roll = rng.int(0, 4);
  return roll === 0 ? undefined : MODIFIER_DEFS[roll - 1].id;
}

/** The modifier in force for a run: the daily twist wins over the omen. */
export function activeModifier(run: RunState): string | undefined {
  return run.dailyMod ?? run.omen;
}

/** Kills in one flow streak (tunable, see tuning.ts). */
export const RESONANCE_MAX = ENGAGEMENT_TUNING.resonanceMax;
/** Reward bonus per streak step, i.e. up to +50% XP and shards. */
export const RESONANCE_STEP = ENGAGEMENT_TUNING.resonanceStep;
/** Seconds after a kill before the streak lapses. */
export const RESONANCE_WINDOW = ENGAGEMENT_TUNING.resonanceWindow;

/** XP and shard multiplier for a flow streak count. */
export function resonanceMultiplier(count: number): number {
  return 1 + Math.max(0, Math.min(RESONANCE_MAX, count)) * RESONANCE_STEP;
}

/** Story hits softer and the walker hits harder; nightmare is the reverse. */
export type Difficulty = 'story' | 'normal' | 'nightmare';

/** Bumped when a saved run needs migrating; see `restoreRun`. */
export const RUN_VERSION = 2 as const;
/** The section number the Sanctuary sat at before the two vaults were added. */
const SANCTUARY_DEPTH_V1 = 23;
/** Floors added ahead of the Sanctuary in version 2. */
const LATER_FLOORS_ADDED = 2;

/** True for every save version `restoreRun` knows how to bring forward. */
function isSupportedVersion(version: unknown): boolean {
  return version === 1 || version === RUN_VERSION;
}

export interface RunState {
  /** Bumped when the shape changes, so old saves are migrated or rejected. */
  version: 1 | 2;
  seed: number;
  depth: number;
  /** Section the expedition set out from; echo Depth pays only advances past it. */
  startDepth: number;
  /** Difficulty chosen for this expedition; old saves default to normal. */
  difficulty: Difficulty;
  /** Daily-descent key (YYYY-MM-DD) when this run is the daily challenge. */
  dailyKey?: string;
  /** Date-selected twist for the daily run (see dailyModifier). */
  dailyMod?: string;
  /**
   * Expedition omen: a daily-style twist rolled for normal runs, so every
   * expedition plays a little differently. The daily run always uses
   * `dailyMod` instead (see activeModifier). Absent on older saves.
   */
  omen?: string;
  /** Where the run ended, for the death recap (set on the lethal blow). */
  deathRoom?: string;
  /** Section (1-based) the run ended on, for the death recap. */
  deathSection?: number;
  player: Player;
  stats: RunStats;
  /** Fragments found during this run. */
  fragmentsFound: string[];
  /** Fragments already owned (from earlier runs) when this run began. */
  knownFragments: string[];
  pendingChoices: UpgradeChoice[];
  /**
   * Relic def ids carried when a checkpoint (section entrance) was reached.
   * They are copied into the Sanctuary vault when the run settles, even in
   * death; relics found after the last checkpoint are lost with the run.
   */
  bankedRelics: string[];
  /** Unique per-expedition identity; settlement keys on it so a snapshot can never settle twice. */
  runId: string;
}

let runSerial = 0;

export function createRun(
  seed: number,
  knownFragments: readonly string[],
  difficulty: Difficulty = 'normal'
): RunState {
  return {
    version: RUN_VERSION,
    seed: seed >>> 0,
    depth: 0,
    startDepth: 0,
    difficulty,
    player: createPlayer(0, 0),
    stats: {
      kills: 0,
      elapsed: 0,
      damageDealt: 0,
      roomsCleared: 0,
      grazes: 0,
      bestResonance: 0,
      surges: 0,
      floorsRestored: 0,
      bossKills: 0,
      draftsSinceEpic: 0,
      eliteKills: 0,
      clutchKills: 0,
      colosseumsWon: 0,
      onboarding: 0,
    },
    fragmentsFound: [],
    knownFragments: [...knownFragments],
    pendingChoices: [],
    bankedRelics: [],
    runId: `${(seed >>> 0).toString(36)}.${Date.now().toString(36)}.${runSerial++}`,
  };
}

/** Every relic the walker is wearing or carrying right now, as def ids. */
export function carriedRelicIds(run: RunState): string[] {
  const worn = EQUIPMENT_SLOTS.map((slot) => run.player.equipment[slot]?.defId).filter(
    (id): id is string => !!id
  );
  return [...worn, ...run.player.inventory.map((item) => item.defId)];
}

/**
 * Reaching a checkpoint stores the carried relics in the Sanctuary: their
 * def ids join the run's bank, which survives death. Returns how many were
 * newly banked, so callers can tell the walker what was kept.
 */
export function bankCarriedRelics(run: RunState): number {
  const banked = new Set(run.bankedRelics);
  let fresh = 0;
  for (const defId of carriedRelicIds(run)) {
    if (!equipmentExists(defId) || banked.has(defId)) continue;
    banked.add(defId);
    fresh++;
  }
  run.bankedRelics = [...banked];
  return fresh;
}

/**
 * How many distinct relics the checkpoint bank holds, and how many different
 * relics the walker carries that a death would lose (found since the bank).
 */
export function bankSummary(run: RunState): { kept: number; atRisk: number } {
  const banked = new Set(run.bankedRelics);
  const carried = new Set(carriedRelicIds(run));
  let atRisk = 0;
  for (const defId of carried) {
    if (!banked.has(defId)) atRisk++;
  }
  return { kept: banked.size, atRisk };
}

/** XP needed to go from `level` to `level + 1`; deliberately steep: 42, 67, 108, 172, 275, ... */
export function xpForLevel(level: number): number {
  // Early curve unchanged; past level 8 the exponential would need ~1.7
  // trillion XP by level 53 and level-up drafts would simply stop.
  if (level <= 8) return Math.round(42 * Math.pow(1.6, level - 1));
  return 1127 + (level - 8) * 160;
}

/** Adds XP, queues one level-up choice per level gained, and returns levels gained. */
export function grantXp(run: RunState, amount: number, rollOptions: () => string[]): number {
  const p = run.player;
  // A non-finite grant or balance must never spin the level loop forever.
  if (!Number.isFinite(p.xp)) p.xp = 0;
  p.xp += Number.isFinite(amount) ? amount : 0;
  let gained = 0;
  // Later rolls in the same grant must count picks already queued by this
  // batch, or a second level-up can offer an upgrade the first queued pick
  // is about to max out (and then be consumed for nothing).
  const queuedCounts: Record<string, number> = {};
  while (p.xp >= xpForLevel(p.level)) {
    p.xp -= xpForLevel(p.level);
    p.level++;
    gained++;
    const bumped: string[] = [];
    for (const [id, count] of Object.entries(queuedCounts)) {
      p.upgrades[id] = (p.upgrades[id] ?? 0) + count;
      bumped.push(id);
    }
    const options = rollOptions();
    for (const id of bumped) {
      const left = (p.upgrades[id] ?? 0) - (queuedCounts[id] ?? 0);
      if (left > 0) p.upgrades[id] = left;
      else delete p.upgrades[id];
    }
    for (const id of options) queuedCounts[id] = (queuedCounts[id] ?? 0) + 1;
    run.pendingChoices.push({ source: 'level', options, rerolls: 0 });
  }
  return gained;
}

/** Applies the first pending choice. Throws on an option that wasn't offered. */
export function applyChoice(run: RunState, upgradeId: string): void {
  const choice = run.pendingChoices[0];
  if (!choice) throw new Error('No upgrade choice is pending');
  // Everything maxed: the choice offered nothing, so dismissing it is the only option.
  if (choice.options.length === 0) {
    run.pendingChoices.shift();
    return;
  }
  if (!choice.options.includes(upgradeId)) throw new Error(`'${upgradeId}' was not offered`);
  run.pendingChoices.shift();
  const p = run.player;
  p.upgrades[upgradeId] = (p.upgrades[upgradeId] ?? 0) + 1;
  refreshStats(p);
  if (upgradeId === 'flask') p.potions = Math.min(p.stats.maxPotions, p.potions + 1);
  if (upgradeId === 'mana_rack') p.manaPotions = Math.min(p.stats.maxManaFlask, p.manaPotions + 1);
  if (upgradeId === 'bomb_rig') p.bombs = Math.min(p.stats.maxBombs, p.bombs + 2);
  if (upgradeId === 'trap_kit') p.traps = Math.min(p.stats.maxTraps, p.traps + 2);
}

/**
 * A persisted counter must be a finite, non-negative number. `??=` only covers
 * null and undefined, so an array or object left the field as-is and `elapsed
 * += dt` then concatenated strings, growing without bound every frame.
 */
function capped(value: unknown, max: number): number {
  return Math.min(counter(value), max);
}

function counter(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;
}

/**
 * A relic instance's reforge rank, clamped to the ranks the sim can hold.
 * reforgeScale() floors with Math.floor, so a hand-edited string or NaN rank
 * turned every numeric mod NaN and the HUD then read NaN vitals.
 */
function reforgeRank(value: unknown): number {
  return clampReforgeRank(value);
}

/** Repairs one relic instance's rank; an item that never had one keeps its shape. */
function cleanRelic<T extends EquipmentItem>(item: T): T {
  if (item.rank === undefined) return item;
  return { ...item, rank: reforgeRank(item.rank) };
}

/** Run counters that must load as whole, non-negative numbers.
 * Kept as a list so the restore rule and its test cannot drift apart. */
const RUN_COUNTERS = [
  'kills',
  'roomsCleared',
  'grazes',
  'bestResonance',
  'surges',
  'floorsRestored',
  'bossKills',
  'eliteKills',
  'colosseumsWon',
  'clutchKills',
  'draftsSinceEpic',
  'onboarding',
] as const satisfies ReadonlyArray<keyof RunStats>;

/** A whole, non-negative count: a fractional, negative or non-numeric value loads as a legal integer. */
function count(value: unknown): number {
  return Math.min(Math.floor(counter(value)), Number.MAX_SAFE_INTEGER);
}

/** A non-negative measurement: fractional values pass, anything else loads as 0. */
function measure(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;
}

/** A carried supply is a whole, non-negative count no higher than its capacity. */
function supply(value: unknown, cap: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(Math.floor(value), cap))
    : 0;
}

/**
 * A live vital: the stored value capped from above. A value at or below zero
 * cannot be a real walker (the sim ends the run at zero), so it is corrupt and
 * refills to the current capacity instead of loading a dead, negative bar.
 */
function vital(value: unknown, cap: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.min(value, cap)
    : cap;
}

/** A persisted id list: only finite numbers survive a hand-edited save. */
function idList(value: unknown): number[] {
  return Array.isArray(value)
    ? value.filter((id): id is number => typeof id === 'number' && Number.isFinite(id))
    : [];
}

/** Rebuilds derived fields after JSON.parse; returns undefined for unusable data. */
/** Legit feat-stack maxima per upgrade (the FEATS rotation counts). */
const FEAT_STACK_CAPS: Record<string, number> = {};
for (const bonus of Object.values(FEAT_PERMANENT_BONUSES))
  FEAT_STACK_CAPS[bonus.upgrade] = (FEAT_STACK_CAPS[bonus.upgrade] ?? 0) + 1;

export function restoreRun(data: unknown): RunState | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const run = data as RunState;
  if (
    !isSupportedVersion(run.version) ||
    typeof run.seed !== 'number' ||
    !Number.isFinite(run.seed) ||
    !run.player ||
    typeof run.player !== 'object'
  )
    return undefined;
  // Salvage what other fields can carry: missing upgrades/health default
  // instead of discarding a whole expedition over one absent block.
  if (
    !run.player.upgrades ||
    typeof run.player.upgrades !== 'object' ||
    Array.isArray(run.player.upgrades)
  )
    run.player.upgrades = {};
  if (typeof run.player.health !== 'number' || !Number.isFinite(run.player.health))
    run.player.health = 100;
  // Depth drives the floor plan, the section label and the score. A hand-edited or truncated
  // save can carry a fractional, negative or absurd number, and 1e300 loaded fine but rendered
  // "Section 1e+300" in the HUD, so keep it to a real section.
  // Two vaults were added ahead of the Sanctuary in version 2, which moved
  // every later floor down two places. A version-1 save past the old layout
  // keeps the floor it was standing on instead of landing two sections early.
  if (run.version === 1 && Number.isFinite(run.depth) && run.depth >= SANCTUARY_DEPTH_V1)
    run.depth += LATER_FLOORS_ADDED;
  run.version = RUN_VERSION;
  if (typeof run.runId !== 'string' || !run.runId)
    run.runId = 'legacy-' + (run.seed >>> 0).toString(36) + '-' + run.depth;
  run.depth = Number.isFinite(run.depth)
    ? Math.max(0, Math.min(Math.floor(run.depth), FINAL_DEPTH))
    : 0;
  // Sections before an old save carries startDepth pay no Depth echoes once.
  run.startDepth = Number.isFinite(run.startDepth)
    ? Math.max(0, Math.min(Math.floor(run.startDepth), FINAL_DEPTH))
    : run.depth;
  // A snapshot without a stats block is unusable, not just old: the sim
  // increments counters on it every frame, so reject instead of crashing.
  if (!run.stats || typeof run.stats !== 'object') run.stats = createRun(0, []).stats;
  // Every counter here settles into the strict meta schema (kills, boss and
  // elite kills), feeds the echo and score formulas (grazes, restores, surges,
  // best resonance) or the HUD. saveMeta writes without validating, so a
  // crafted or imported run carrying a negative, fractional or null counter
  // made that career total reset to 0 - or the banked echoes vanish - the next
  // time the slot was read. Whole, non-negative is the only legal shape.
  for (const key of RUN_COUNTERS) run.stats[key] = count(run.stats[key]);
  // Echo-feeding counters have hard legit maxima (27 floors, resonance 10):
  // a crafted save must not settle beyond what honest play can bank.
  run.stats.floorsRestored = Math.min(run.stats.floorsRestored, FINAL_DEPTH + 1);
  run.stats.bestResonance = Math.min(run.stats.bestResonance, RESONANCE_MAX);
  run.stats.elapsed = measure(run.stats.elapsed);
  run.stats.damageDealt = measure(run.stats.damageDealt);
  // Phantom relic ids (hand-edited or forward-incompatible saves) would crash
  // every equipmentDef call site — refreshStats here, then bag render, sell,
  // equip — so the load boundary drops them once instead of guarding callers.
  run.player.inventory = Array.isArray(run.player.inventory)
    ? run.player.inventory.filter((i) => i && equipmentExists(i.defId)).map(cleanRelic)
    : [];
  if (!run.player.equipment || typeof run.player.equipment !== 'object')
    run.player.equipment = emptyEquipment();
  const rescued: EquipmentItem[] = [];
  for (const slot of EQUIPMENT_SLOTS) {
    const worn = run.player.equipment[slot];
    if (worn && !equipmentExists(worn.defId)) run.player.equipment[slot] = null;
    // A save written before the head slot existed has no key for it.
    else if (!worn) run.player.equipment[slot] = null;
    else if (equipmentDef(worn.defId).slot !== slot) {
      // Stored under the wrong slot (hand-edited or a def that moved slots):
      // keep the relic, but in the bag where equip logic expects it.
      run.player.equipment[slot] = null;
      rescued.push(cleanRelic(worn));
    } else run.player.equipment[slot] = cleanRelic(worn);
  }
  // Every live writer caps the bag at INVENTORY_SLOTS; the load boundary
  // keeps rescued wearables first and drops only the crafted tail beyond it.
  run.player.inventory = [...rescued, ...run.player.inventory].slice(0, INVENTORY_SLOTS);
  // uid is the identity of a relic instance: equip, sell, discard and drag all
  // resolve by it, so a repeated or fractional uid made an action hit the wrong
  // relic, and a nextEquipmentId at or below a stored uid minted a duplicate on
  // the next pickup. Give every instance a whole, unique id and park the
  // counter past all of them.
  const usedUids = new Set<number>();
  const savedNext = run.player.nextEquipmentId;
  let minted =
    typeof savedNext === 'number' && Number.isInteger(savedNext) && savedNext > 0 ? savedNext : 1;
  const claimUid = (value: unknown): number => {
    if (typeof value === 'number' && Number.isInteger(value) && value > 0 && !usedUids.has(value)) {
      usedUids.add(value);
      return value;
    }
    while (usedUids.has(minted)) minted++;
    usedUids.add(minted);
    return minted++;
  };
  const withUid = <T extends EquipmentItem>(item: T): T => {
    const uid = claimUid(item.uid);
    return uid === item.uid ? item : { ...item, uid };
  };
  // Worn relics claim their ids first, so a clash in the bag never renames
  // what the wanderer is actually wearing.
  for (const slot of EQUIPMENT_SLOTS) {
    const worn = run.player.equipment[slot];
    if (worn) run.player.equipment[slot] = withUid(worn);
  }
  run.player.inventory = run.player.inventory.map(withUid);
  const highestUid = usedUids.size > 0 ? Math.max(...usedUids) : 0;
  run.player.nextEquipmentId =
    typeof savedNext === 'number' && Number.isInteger(savedNext) && savedNext > highestUid
      ? savedNext
      : highestUid + 1;
  const health = run.player.health;
  const mana = run.player.mana;
  const dash = run.player.dashCharges;
  // Fields added after v1 shipped default safely on older snapshots.
  if (!isWeaponId(run.player.weapon)) run.player.weapon = 'sword';
  run.player.bombs ??= 0;
  run.player.traps ??= 0;
  run.player.artCooldown = capped(run.player.artCooldown, 9);
  run.player.boltCooldown = capped(run.player.boltCooldown, 0.3);
  run.player.equipment ??= emptyEquipment();
  run.player.inventory ??= [];
  run.player.nextEquipmentId ??= 1;
  if (typeof run.player.aspect !== 'string' || !isAspectId(run.player.aspect))
    run.player.aspect = 'none';
  // A phantom twist id matches no world effect and hides the Set Out notice.
  const knownMods = new Set(MODIFIER_DEFS.map((mod) => mod.id));
  if (typeof run.dailyMod !== 'string' || !knownMods.has(run.dailyMod)) run.dailyMod = undefined;
  if (typeof run.omen !== 'string' || !knownMods.has(run.omen)) run.omen = undefined;
  if (typeof run.dailyKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(run.dailyKey))
    run.dailyKey = undefined;
  // refreshStats reads the saved block for its delta, so a missing one would
  // throw before the vitals below could be repaired.
  // Upgrade stacks are whole, known counts; a fractional or string count from
  // a hand-edited save would otherwise become free stat stacks via computeStats.
  const stacks: Record<string, number> = {};
  for (const def of UPGRADES) {
    const value = (run.player.upgrades as Record<string, unknown>)[def.id];
    if (typeof value === 'number' && Number.isFinite(value) && value > 0)
      stacks[def.id] = Math.min(
        Math.floor(value),
        def.featOnly ? (FEAT_STACK_CAPS[def.id] ?? 0) : def.maxStacks
      );
  }
  run.player.upgrades = stacks;
  if (!run.player.stats || typeof run.player.stats !== 'object')
    run.player.stats = computeStats(run.player.upgrades);
  refreshStats(run.player);
  run.player.health = vital(health, run.player.stats.maxHealth);
  // Vitals missing or corrupt on an older snapshot refill to full instead
  // of loading as NaN, which would silently kill the dash and corrupt the HUD.
  // Zero mana is a legitimate spent bar, not corruption; only health treats 0 as death.
  run.player.mana =
    typeof mana === 'number' && Number.isFinite(mana) && mana >= 0
      ? Math.min(mana, run.player.stats.maxMana)
      : run.player.stats.maxMana;
  // Zero is a legal, fully-spent dash bar; only corrupt values refill.
  run.player.dashCharges =
    typeof dash === 'number' && Number.isFinite(dash) && dash >= 0
      ? Math.min(dash, run.player.stats.dashCharges)
      : run.player.stats.dashCharges;
  // The wallet and progression counters are printed raw by the HUD and the
  // shop, so a hand-edited negative or non-numeric value must not load.
  run.player.shards = counter(run.player.shards);
  run.player.level = Math.max(1, Math.floor(counter(run.player.level)));
  // Every legit writer keeps xp below the next level cost; a restored
  // remainder above it would queue thousands of phantom level-ups.
  run.player.xp = Math.min(counter(run.player.xp), xpForLevel(run.player.level) - 1);
  // ??= only covers null and undefined; a hand-edited string or NaN here would
  // poison the flow timer and dash tracking for the whole run.
  run.player.resonance = counter(run.player.resonance);
  run.player.resonanceTime = capped(run.player.resonanceTime, 3);
  run.player.attackBuffer = capped(run.player.attackBuffer, 0.18);
  run.player.guardTime = capped(run.player.guardTime, 0.24);
  run.player.soulTime = capped(run.player.soulTime, 2);
  run.player.artBuffer = capped(run.player.artBuffer, 0.18);
  run.player.potionBuffer = capped(run.player.potionBuffer, 0.18);
  run.player.manaPotionBuffer = capped(run.player.manaPotionBuffer, 0.18);
  run.player.boltDeniedCd = capped(run.player.boltDeniedCd, 0.25);
  run.player.pendingWeapon =
    typeof run.player.pendingWeapon === 'number' &&
    Number.isInteger(run.player.pendingWeapon) &&
    run.player.pendingWeapon >= 0 &&
    run.player.pendingWeapon < 3
      ? run.player.pendingWeapon
      : undefined;
  run.player.pendingBomb = run.player.pendingBomb === true ? true : undefined;
  run.player.pendingTrap = run.player.pendingTrap === true ? true : undefined;
  run.player.pendingRage = run.player.pendingRage === true ? true : undefined;
  run.player.boltBuffer = capped(run.player.boltBuffer, 0.18);
  run.player.dashBuffer = capped(run.player.dashBuffer, 0.18);
  run.player.stagger = capped(run.player.stagger, 0.45);
  // Combo state indexes weapon.steps on the first swing; a fractional or
  // string index from a hand-edited save would throw on that attack.
  const steps = weaponDef(run.player.weapon).steps.length;
  const combo = Math.floor(counter(run.player.combo));
  run.player.combo = Math.min(combo, Math.max(0, steps - 1));
  run.player.comboWindow = capped(run.player.comboWindow, 0.4);
  run.player.swingDuration = capped(run.player.swingDuration, 1.35);
  run.player.swingTime = Math.min(counter(run.player.swingTime), run.player.swingDuration);
  run.player.swingHitDone = run.player.swingHitDone === true;
  run.player.clutchUsed = run.player.clutchUsed === true;
  // A corrupt knockback would make moveAndCollide step NaN times and freeze
  // the walker in place; the remaining timers gate dashes and i-frames.
  const signed = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const clampSigned = (v: unknown, cap: number): number => Math.max(-cap, Math.min(cap, signed(v)));
  run.player.knockX = clampSigned(run.player.knockX, 1200);
  run.player.knockY = clampSigned(run.player.knockY, 1200);
  run.player.radius =
    typeof run.player.radius === 'number' &&
    Number.isFinite(run.player.radius) &&
    run.player.radius > 0
      ? Math.min(run.player.radius, 11)
      : 11;
  run.player.dashDirX = clampSigned(run.player.dashDirX, 1);
  run.player.dashDirY = clampSigned(run.player.dashDirY, 1);
  run.player.dashTime = capped(run.player.dashTime, 0.17);
  run.player.interactBuffer = capped(run.player.interactBuffer, 0.18);
  run.player.swingRage = Number.isFinite(run.player.swingRage)
    ? Math.max(0, Number(run.player.swingRage))
    : 1;
  run.player.dashRage = Number.isFinite(run.player.dashRage)
    ? Math.max(0, Number(run.player.dashRage))
    : 1;
  run.player.invulnerable = capped(run.player.invulnerable, 2);
  run.player.hurtFlash = capped(run.player.hurtFlash, 0.25);
  run.player.aim = signed(run.player.aim);
  run.player.swingAim = signed(run.player.swingAim);
  run.player.dashGrazes = idList(run.player.dashGrazes);
  run.player.dashHits = idList(run.player.dashHits);
  if (run.difficulty !== 'story' && run.difficulty !== 'nightmare') run.difficulty = 'normal';
  // Stat counters are normalised once, in the RUN_COUNTERS pass above. Do not
  // add a second pass here: `count` floors and `counter` does not, so the two
  // would disagree, and dropping the stricter pass would restore the career
  // corruption fixed by ADR-210.
  run.pendingChoices = Array.isArray(run.pendingChoices)
    ? run.pendingChoices
        .filter((choice): choice is UpgradeChoice => !!choice && Array.isArray(choice.options))
        .map((choice) => ({
          source: ['level', 'chest', 'shrine', 'wayfarer'].includes(choice.source)
            ? choice.source
            : 'level',
          options: choice.options.filter(
            (id) =>
              typeof id === 'string' &&
              upgradeExists(id) &&
              !UPGRADES.find((u) => u.id === id)?.featOnly
          ),
          rerolls: count(choice.rerolls),
        }))
    : [];
  // Fragment lists the world spreads into a set on entry and pushes to
  // during play; an older snapshot without them would crash on load. They are
  // sets of real fragment ids: a repeated pickup, an invented id or a stray
  // non-string entry would otherwise inflate the HUD's "memories this run",
  // the death screen's recovered count, and the merge into meta progress.
  const fragments = new Set(MEMORY_FRAGMENTS.map((fragment) => fragment.id));
  const fragmentIds = (value: unknown): string[] =>
    Array.isArray(value)
      ? Array.from(
          new Set(value.filter((id): id is string => typeof id === 'string' && fragments.has(id)))
        )
      : [];
  run.fragmentsFound = fragmentIds(run.fragmentsFound);
  run.knownFragments = fragmentIds(run.knownFragments);
  // A snapshot written before mana flasks existed starts with the default flask.
  run.player.manaPotions =
    typeof run.player.manaPotions === 'number' && Number.isFinite(run.player.manaPotions)
      ? Math.max(0, Math.floor(run.player.manaPotions))
      : 1;
  // Status counters arrived with the elemental pass; older snapshots are clear.
  // Carried supplies cannot exceed the current capacity skills allow.
  const caps = run.player.stats;
  if (caps) {
    // Every carried supply is capped like the others, and never loads a negative or non-finite
    // count that the HUD would render as "-2/3" or "NaN/3".
    run.player.potions = supply(run.player.potions, caps.maxPotions ?? 3);
    run.player.manaPotions = supply(run.player.manaPotions, caps.maxManaFlask ?? 3);
    run.player.bombs = supply(run.player.bombs, caps.maxBombs ?? 4);
    run.player.traps = supply(run.player.traps, caps.maxTraps ?? 3);
  }
  run.player.status = normalizeStatus(run.player.status);
  run.player.burnCarry = counter(run.player.burnCarry) % 1;
  run.player.rage = normalizeRage(run.player.rage);
  // Captured-at-commit combat fields load as data, not trust: clamp each to
  // the range its commit could have produced (wave55, completing wave54).
  const clampCapture = (v: number | undefined, max: number): number | undefined =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.max(0, v), max) : undefined;
  run.player.swingMelee = clampCapture(run.player.swingMelee, caps.meleeDamage);
  run.player.dashMelee = clampCapture(run.player.dashMelee, caps.meleeDamage);
  run.player.swingCritChance = clampCapture(run.player.swingCritChance, 1);
  run.player.dashCritChance = clampCapture(run.player.dashCritChance, 1);
  run.player.swingCritMultiplier = clampCapture(
    run.player.swingCritMultiplier,
    caps.critMultiplier
  );
  run.player.dashCritMultiplier = clampCapture(run.player.dashCritMultiplier, caps.critMultiplier);
  run.player.swingKnockScale = clampCapture(run.player.swingKnockScale, 1.5);
  run.player.dashKnockScale = clampCapture(run.player.dashKnockScale, 1.5);
  run.player.dashDistanceFactor = clampCapture(run.player.dashDistanceFactor, 3);
  run.player.swingLifesteal = clampCapture(run.player.swingLifesteal, 1);
  run.player.swingRage = rageDamageScale(run.player.rage);
  run.player.dashRage = rageDamageScale(run.player.rage);
  run.player.swingLanded =
    run.player.swingTime >= 0 ? Math.min(count(run.player.swingLanded), 64) : 0;
  // A snapshot written before checkpoint banking has no bank; treat it as empty.
  run.bankedRelics = Array.isArray(run.bankedRelics)
    ? run.bankedRelics.filter((id): id is string => typeof id === 'string' && equipmentExists(id))
    : [];
  // The death recap prints these raw; a hand-edited snapshot must not render
  // "Section NaN" or a numeric room label.
  run.deathRoom =
    typeof run.deathRoom === 'string' && run.deathRoom.length > 0 ? run.deathRoom : undefined;
  const section = run.deathSection;
  run.deathSection =
    typeof section === 'number' && Number.isFinite(section) && section >= 1
      ? Math.min(Math.floor(section), FINAL_DEPTH + 1)
      : undefined;
  return run;
}
