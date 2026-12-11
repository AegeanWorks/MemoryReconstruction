/**
 * Equipment: run-scoped relics with one slot each. Instances are plain
 * `{ uid, defId }` records so they survive a JSON save; their stats come from
 * the data file, which keeps balance in one place.
 */
import equipmentJson from '../data/equipment.json';
import type { Rng } from './rng';
import type { PlayerStats } from './upgrades';

export type EquipmentSlot = 'weapon' | 'armor' | 'trinket' | 'head' | 'cape';
export type EquipmentRarity = 'common' | 'rare' | 'epic';

export interface EquipmentDef {
  id: string;
  name: string;
  slot: EquipmentSlot;
  rarity: EquipmentRarity;
  description: string;
  mods: Partial<PlayerStats>;
  /** Weapon stances this relic works with; omitted means any stance. */
  restrictTo?: readonly string[];
}

export interface EquipmentItem {
  uid: number;
  defId: string;
  /** Permanent reforge ranks from the Sanctuary, 0..5. */
  rank?: number;
}

export type EquipmentSlots = Record<EquipmentSlot, EquipmentItem | null>;

export const EQUIPMENT_SLOTS: readonly EquipmentSlot[] = [
  'weapon',
  'armor',
  'trinket',
  'head',
  'cape',
];
/** Carried (unequipped) relics the bag holds before pickups start selling. */
export const INVENTORY_SLOTS = 20;
/** Each reforge rank multiplies a relic's numeric mods by this fraction. */
export const REFORGE_STEP = 0.25;
export const REFORGE_MAX = 5;

/** One finite clamp for reforge ranks everywhere: non-finite reads as rank 0. */
export function clampReforgeRank(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(REFORGE_MAX, Math.floor(value)))
    : 0;
}

/** How much sparkle a reforge rank puts on a relic: more stars, larger, per rank. */
export interface SparkleLookData {
  stars: number;
  size: number;
}

/** Sparkle for a reforge rank (0..5): no sparkle unranked, then ever brighter. */
export function reforgeSparkle(rank: number): SparkleLookData {
  const level = clampReforgeRank(rank);
  return { stars: level * 2, size: 6 + level * 2 };
}

/** The multiplier a relic's numeric mods get at a rank, clamped to the ranks the sim can hold. */
export function reforgeScale(rank: number): number {
  return 1 + REFORGE_STEP * clampReforgeRank(rank);
}

export const EQUIPMENT: readonly EquipmentDef[] = (equipmentJson as { items: EquipmentDef[] })
  .items;

const BY_ID = new Map(EQUIPMENT.map((def) => [def.id, def]));

export function equipmentDef(id: string): EquipmentDef {
  const def = BY_ID.get(id);
  if (!def) throw new Error(`Unknown equipment '${id}' (not in equipment.json)`);
  return def;
}

/**
 * Trust boundary for save data: every `equipmentDef` call site throws on an
 * unknown id, so snapshots are filtered through this at load and the twenty
 * render/sell/equip callers never see a phantom defId.
 */
export function equipmentExists(defId: string): boolean {
  return BY_ID.has(defId);
}

/** True when a relic may be worn with the given weapon stance. */
export function weaponAllows(def: EquipmentDef, weapon: string): boolean {
  if (!def.restrictTo || def.restrictTo.length === 0) return true;
  return def.restrictTo.includes(weapon);
}

/** Slots whose relics are live for this weapon; restricted relics fall dark. */
export function liveEquipment(
  equipped: EquipmentSlots | undefined,
  weapon: string
): EquipmentSlots | undefined {
  if (!equipped) return undefined;
  const out = emptyEquipment();
  for (const slot of EQUIPMENT_SLOTS) {
    const item = equipped[slot];
    if (item && weaponAllows(equipmentDef(item.defId), weapon)) out[slot] = item;
  }
  return out;
}

export function emptyEquipment(): EquipmentSlots {
  return { weapon: null, armor: null, trinket: null, head: null, cape: null };
}

/** Percentage stats multiply; everything else is a flat add. */
const MULTIPLICATIVE = new Set<keyof PlayerStats>(['moveSpeed', 'attackSpeed']);
const INTEGER = new Set<keyof PlayerStats>([
  'maxHealth',
  'maxMana',
  'meleeDamage',
  'boltDamage',
  'boltCost',
  'boltCount',
  'boltPierce',
  'dashCharges',
  'maxPotions',
  'pickupRadius',
  'manaOnKill',
]);

/** Applies every equipped item's mods to a stat block. */
export function applyEquipment(
  stats: PlayerStats,
  equipped: EquipmentSlots | undefined,
  weapon?: string
): PlayerStats {
  if (!equipped) return stats;
  // A relic locked to a stance only counts while that stance is held.
  const live = weapon === undefined ? equipped : (liveEquipment(equipped, weapon) ?? equipped);
  const out = { ...stats };
  for (const slot of EQUIPMENT_SLOTS) {
    const item = live[slot];
    if (!item) continue;
    const def = equipmentDef(item.defId);
    const scale = reforgeScale(item.rank ?? 0);
    applyMods(out, def.mods, scale);
  }
  for (const { set, count } of activeSets(live)) {
    applyMods(out, set.two, 1);
    if (count >= 3) applyMods(out, set.three, 1);
  }
  out.damageReduction = Math.max(0, Math.min(0.65, out.damageReduction));
  out.critChance = Math.max(0, Math.min(1, out.critChance));
  out.attackSpeed = Math.max(0.4, out.attackSpeed);
  out.moveSpeed = Math.max(60, out.moveSpeed);
  out.dashRecharge = Math.max(0.25, out.dashRecharge);
  // Long Stride promises at most three times the base dash; mods cannot pass it.
  out.dashDistance = Math.min(3, out.dashDistance);
  return out;
}

/** A named trio of relics; wearing two or three adds bonus mods on top of their own. */
export interface RelicSet {
  id: string;
  name: string;
  pieces: readonly string[];
  two: Partial<PlayerStats>;
  three: Partial<PlayerStats>;
}

export const RELIC_SETS: readonly RelicSet[] = [
  {
    id: 'ashforged',
    name: 'Ashforged',
    pieces: ['ember_core', 'ember_charm', 'ember_drape', 'sun_core', 'choir_staff'],
    two: { meleeDamage: 6 },
    three: { critMultiplier: 0.25 },
  },
  {
    id: 'tidebound',
    name: 'Tidebound',
    pieces: ['tide_lens', 'tidecloak', 'crystal_mail', 'oracle_circlet'],
    two: { maxMana: 12 },
    three: { manaRegen: 1.5, damageReduction: 0.05 },
  },
  {
    id: 'voidwrought',
    name: 'Voidwrought',
    pieces: ['void_cleaver', 'void_shroud', 'void_mantle', 'void_visor'],
    two: { critChance: 0.05 },
    three: { critMultiplier: 0.35, damageReduction: 0.05 },
  },
  {
    id: 'reliquary',
    name: 'Reliquary',
    pieces: ['colossus_plate', 'iron_helm', 'ember_ward', 'mire_talisman'],
    two: { maxHealth: 20 },
    three: { damageReduction: 0.08 },
  },
];

const SET_BY_PIECE = new Map<string, RelicSet>();
for (const set of RELIC_SETS) for (const piece of set.pieces) SET_BY_PIECE.set(piece, set);

export function setForRelic(defId: string): RelicSet | undefined {
  return SET_BY_PIECE.get(defId);
}

/**
 * How many pieces of this set are worn, even before the two-piece bonus starts.
 * Pass the held weapon to count only the pieces that are actually live: a
 * stance-locked relic is worn but dark, and the sheet must not promise a
 * three-piece bonus the simulation will not pay.
 */
export function wornSetCount(
  set: RelicSet,
  equipped: EquipmentSlots | undefined,
  weapon?: string
): number {
  if (!equipped) return 0;
  const live = weapon === undefined ? equipped : (liveEquipment(equipped, weapon) ?? equipped);
  const worn = new Set(
    EQUIPMENT_SLOTS.map((slot) => live[slot]?.defId).filter((id): id is string => !!id)
  );
  return set.pieces.filter((piece) => worn.has(piece)).length;
}

/**
 * Every set with at least two pieces live, and how many are live. Pass the
 * held weapon so a stance-dark piece is not counted: the bag chip and the relic
 * sheet must state the count the simulation will actually pay for.
 */
export function activeSets(
  equipped: EquipmentSlots | undefined,
  weapon?: string
): Array<{ set: RelicSet; count: number }> {
  const out: Array<{ set: RelicSet; count: number }> = [];
  for (const set of RELIC_SETS) {
    const count = wornSetCount(set, equipped, weapon);
    if (count >= 2) out.push({ set, count });
  }
  return out;
}

/** The aggregate bonus a set contributes at its current worn count. */
export function setMods(
  equipped: EquipmentSlots | undefined,
  weapon?: string
): Partial<PlayerStats> {
  const out: Record<string, number> = {};
  for (const { set, count } of activeSets(equipped, weapon)) {
    const mods = count >= 3 ? [set.two, set.three] : [set.two];
    for (const block of mods) {
      for (const [key, raw] of Object.entries(block)) {
        if (typeof raw === 'number') out[key] = (out[key] ?? 0) + raw;
      }
    }
  }
  return out as Partial<PlayerStats>;
}

/**
 * One scaling rule for reforge display and the sim that actually applies it.
 * Integer mods must visibly move at every rank: +12% of +4 rounds back to
 * +4 on the sheet, so a paid rank looked like a no-op. A forged integer mod
 * therefore always grows by at least one per rank (and by the full scaled
 * amount whenever that is more), in the mod's own direction.
 */
/** Count-like mods gain at most one extra from reforging, never +1 per rank. */
const COUNT_LIKE = new Set([
  'maxPotions',
  'maxManaFlask',
  'boltPierce',
  'boltCount',
  'dashCharges',
]);

export function scaledModValue(key: string, raw: number, scale: number): number {
  if (raw > 0 && COUNT_LIKE.has(key)) return scale >= 1.5 ? raw + 1 : raw;
  // Penalties do not grow with rank: a forged relic must never pay for its
  // speed penalty twice over. Beneficial-direction negatives (dashRecharge
  // -0.22s) keep scaling as before.
  if (raw < 0 && (key === 'moveSpeed' || key === 'attackSpeed')) return raw;
  if (!INTEGER.has(key as keyof PlayerStats) || scale <= 1 || raw === 0) return raw * scale;
  const steps = Math.max(0, Math.min(REFORGE_MAX, Math.round((scale - 1) / REFORGE_STEP)));
  return raw > 0
    ? Math.max(raw + steps, Math.round(raw * scale))
    : Math.min(raw - steps, Math.round(raw * scale));
}

function applyMods(out: PlayerStats, mods: Partial<PlayerStats>, scale: number): void {
  for (const [key, raw] of Object.entries(mods)) {
    if (typeof raw !== 'number') continue;
    // Reforge must move every mod it promises, so scaledModValue grows integer
    // mods by at least one per rank instead of rounding the gain away.
    const value = scaledModValue(key, raw, scale);
    const stat = key as keyof PlayerStats;
    const current = out[stat];
    if (typeof current !== 'number') continue;
    const next = MULTIPLICATIVE.has(stat) ? current * (1 + value) : current + value;
    (out[stat] as number) = INTEGER.has(stat) ? Math.round(next) : next;
  }
}

/** Where a relic drop came from; guaranteed sources roll better than ambient loot. */
export type RollSource = 'field' | 'boss' | 'elite' | 'cache' | 'merchant';

/** Context that soft-weights rolls toward wearable, new, empty-slot relics. */
export interface RollContext {
  weapon?: string;
  carried?: ReadonlySet<string>;
  worn?: ReadonlySet<string>;
  emptySlots?: ReadonlySet<EquipmentSlot>;
  source?: RollSource;
  /** Defs the pool must not offer (merchant never sells an owned relic). */
  exclude?: ReadonlySet<string>;
}

/**
 * Weighted equipment roll. Deeper sections find better relics along a curve
 * that keeps rising to the final depth; boss/arena/merchant sources roll at
 * guaranteed floors; stance-dark, duplicate and filled-slot defs weigh less
 * but never zero (they still bank). One rng draw for rarity, one for the pick.
 */
export function rollEquipment(rng: Rng, depth: number, ctx: RollContext = {}): EquipmentDef {
  const source = ctx.source ?? 'field';
  const effDepth = source === 'merchant' ? depth + 3 : depth;
  let epic = Math.min(0.42, 0.03 + effDepth * 0.025 + Math.max(0, effDepth - 10) * 0.008);
  let rare = Math.min(0.58, 0.18 + effDepth * 0.03 + Math.max(0, effDepth - 12) * 0.004);
  if (source === 'boss') {
    epic = Math.min(0.5, Math.max(epic, Math.min(0.5, 0.25 + 0.01 * depth)));
    rare = 1 - epic;
  } else if (source === 'cache') {
    rare = 1 - epic;
  } else if (source === 'elite') {
    epic = Math.min(0.4, epic + 0.08);
    rare = Math.min(0.58, rare + 0.08);
    if (epic + rare > 1) rare = 1 - epic;
  }
  const roll = rng.next();
  const rarity: EquipmentRarity = roll < epic ? 'epic' : roll < epic + rare ? 'rare' : 'common';
  const rarityPool = EQUIPMENT.filter((def) => def.rarity === rarity);
  const excludedPool = ctx.exclude
    ? rarityPool.filter((def) => !ctx.exclude?.has(def.id))
    : rarityPool;
  const pool =
    excludedPool.length > 0 ? excludedPool : EQUIPMENT.filter((def) => !ctx.exclude?.has(def.id));
  // Slot-uniform picks: each worn slot earns an equal share of its rarity
  // pool, so rare trinkets cannot crowd out head/cape by pool composition.
  const slotCounts = new Map<EquipmentSlot, number>();
  for (const d of pool) slotCounts.set(d.slot, (slotCounts.get(d.slot) ?? 0) + 1);
  const weightOf = (def: EquipmentDef): number => {
    let w = 1 / (slotCounts.get(def.slot) ?? 1);
    if (ctx.weapon && !weaponAllows(def, ctx.weapon)) w *= 0.3;
    if (ctx.emptySlots && !ctx.emptySlots.has(def.slot)) w *= 0.6;
    if (ctx.worn?.has(def.id)) w *= 0.15;
    else if (ctx.carried?.has(def.id)) w *= 0.35;
    // Set-aware: a live piece that nears completion weighs more, so set
    // bonuses can actually assemble from run loot (duplicate worn pieces
    // get no boost and keep the 0.15 above).
    const set = setForRelic(def.id);
    if (set && ctx.worn && !ctx.worn.has(def.id) && !ctx.carried?.has(def.id)) {
      let live = 0;
      for (const piece of set.pieces) {
        if (piece === def.id || !ctx.worn.has(piece)) continue;
        if (ctx.weapon && !weaponAllows(equipmentDef(piece), ctx.weapon)) continue;
        live++;
      }
      if (live === 1) w *= 1.6;
      else if (live >= 2) w *= 3.0;
    }
    return w;
  };
  const weightedPick = (defs: readonly EquipmentDef[]): EquipmentDef => {
    const total = defs.reduce((sum, d) => sum + weightOf(d), 0);
    let r = rng.next() * total;
    for (const d of defs) {
      r -= weightOf(d);
      if (r < 0) return d;
    }
    return defs[defs.length - 1];
  };
  return pool.length > 0 ? weightedPick(pool) : weightedPick(EQUIPMENT);
}

/** A plain rank-0 common with no set: bulk-sell junk that never outranks a new def. */
export function isJunkCommon(item: EquipmentItem): boolean {
  try {
    const def = equipmentDef(item.defId);
    return def.rarity === 'common' && clampReforgeRank(item.rank) === 0 && !setForRelic(item.defId);
  } catch {
    return false;
  }
}

/** True when every relic def is owned or carried, so the merchant has nothing new to sell. */
export function relicsExhaustedFor(vault: readonly string[], carried: readonly string[]): boolean {
  const owned = new Set([...vault, ...carried]);
  return EQUIPMENT.every((d) => owned.has(d.id));
}

export function slotFor(defId: string): EquipmentSlot {
  return equipmentDef(defId).slot;
}

/** Stats where a smaller number is the better outcome. */
const LOWER_IS_BETTER = new Set<keyof PlayerStats>(['boltCost', 'dashRecharge']);

/** True when moving this stat from before to after helps the player. */
export function isStatGain(key: keyof PlayerStats, before: number, after: number): boolean {
  return LOWER_IS_BETTER.has(key) ? after < before : after > before;
}

/**
 * True when `after` improves at least one stat and worsens none. The relic bag
 * calls a swap an Upgrade only when every changed stat agrees, so the button
 * cannot contradict the delta chips beside it.
 */
export function isStrictUpgrade(before: PlayerStats, after: PlayerStats): boolean {
  let improved = false;
  for (const key of Object.keys(before) as Array<keyof PlayerStats>) {
    const from = before[key];
    const to = after[key];
    if (typeof from !== 'number' || typeof to !== 'number') continue;
    if (Math.abs(to - from) < 1e-9) continue;
    if (!isStatGain(key, from, to)) return false;
    improved = true;
  }
  return improved;
}

/**
 * Shards a carried relic fetches when sold mid-expedition. Rank pays the
 * same +5 per rank the vault seller grants in echoes, so forged work is
 * never sold for a rank-0 price.
 */
export function relicSellShards(def: EquipmentDef, rank = 0, mult = 1): number {
  const base = def.rarity === 'epic' ? 24 : def.rarity === 'rare' ? 14 : 8;
  return Math.round((base + clampReforgeRank(rank) * 5) * mult);
}
