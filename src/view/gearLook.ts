/**
 * How worn relics change the wanderer's look. Armor re-colours the blue robe of the player sprite,
 * a cape re-colours its cyan cloak (a separate hue band, so the two never fight); a trinket adds
 * an orbiting glow. Pure data and pixel maths, so it runs in tests without a canvas.
 */
import equipmentData from '@data/equipment.json';
import relicColors from '@data/relic_colors.json';
import {
  equipmentExists,
  liveEquipment,
  reforgeSparkle,
  type EquipmentSlots,
  type SparkleLookData,
} from '../sim/equipment';

export type { SparkleLookData };

/** Sparkle a worn reforge rank earns the wanderer: grows with the highest rank worn. */
export function sparkleForRank(rank: number): SparkleLookData {
  return reforgeSparkle(rank);
}

export interface ArmorLook {
  /** Target hue of the robe, in degrees. */
  hue: number;
  /** Multiplies the robe saturation. */
  sat: number;
  /** Multiplies the robe brightness. */
  val: number;
}

export interface TrinketLook {
  /** Colour of the orbiting glow. */
  color: number;
  /** Size of the glow relative to the base orb. */
  scale: number;
}

/**
 * Hue comes from the relic's own icon (src/data/relic_colors.json, written by
 * scripts/generate_relic_icons.py), and these tables only tune saturation and
 * brightness so the robe reads as the metal or cloth the icon draws.
 */
const ARMOR_TUNING: Readonly<Record<string, { sat: number; val: number }>> = {
  scavenger_vest: { sat: 1.5, val: 1.25 },
  crystal_mail: { sat: 1.2, val: 1.25 },
  void_shroud: { sat: 1.15, val: 0.75 },
  mire_talisman: { sat: 1.6, val: 1.35 },
  colossus_plate: { sat: 0.15, val: 1.45 },
  duelist_mantle: { sat: 1.5, val: 1.15 },
};

interface RelicColor {
  hue: number;
  sat: number;
  val: number;
}
const ICON_COLORS = relicColors as Record<string, RelicColor>;

/** One look per tuned relic, taking its hue from the icon's dominant colour. */
function iconLooks(
  tuning: Readonly<Record<string, { sat: number; val: number }>>
): Readonly<Record<string, ArmorLook>> {
  const looks: Record<string, ArmorLook> = {};
  for (const [id, tune] of Object.entries(tuning)) {
    looks[id] = { hue: ICON_COLORS[id]?.hue ?? 0, sat: tune.sat, val: tune.val };
  }
  return looks;
}

/** Armor palettes, keyed by relic id. A test checks that every armor has one. */
export const ARMOR_LOOKS: Readonly<Record<string, ArmorLook>> = iconLooks(ARMOR_TUNING);

/** Trinket glows, keyed by relic id. Common relics glow small, rare normal, epic large. */
export const TRINKET_LOOKS: Readonly<Record<string, TrinketLook>> = {
  ember_charm: { color: 0xff7a3a, scale: 0.8 },
  tide_lens: { color: 0x4fb8ff, scale: 1 },
  thorn_ring: { color: 0x7ee07a, scale: 1 },
  clockwork_gear: { color: 0xd9b45a, scale: 1.25 },
  sun_core: { color: 0xffd84a, scale: 1.25 },
  bog_crown: { color: 0x8fbf3a, scale: 1 },
  soul_anchor: { color: 0xb9a6ff, scale: 1 },
  storm_dial: { color: 0x69afff, scale: 1 },
  ember_ward: { color: 0xff5a5a, scale: 1 },
};

/** Retint a hand-tuned colour to its own icon's hue, keeping saturation and value. */
function withIconHue(color: number, hue: number): number {
  const r = ((color >> 16) & 255) / 255;
  const g = ((color >> 8) & 255) / 255;
  const b = (color & 255) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return color;
  const c = d;
  const h = hue / 60;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const m = max - c;
  const rgb = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ][Math.floor(h) % 6];
  return (
    (Math.round((rgb[0] + m) * 255) << 16) |
    (Math.round((rgb[1] + m) * 255) << 8) |
    Math.round((rgb[2] + m) * 255)
  );
}
/** A worn weapon relic lights the held blade in its own palette. */
export interface WeaponLook {
  /** Metal or haft colour, as 0xRRGGBB. */
  color: number;
  /** Colour of the blade's held glow. */
  glow: number;
}

/** One look per weapon relic in equipment.json, from its icon's dominant hue. */
export const WEAPON_LOOKS: Readonly<Record<string, WeaponLook>> = {
  rusted_edge: { color: 0x907058, glow: 0xc4a078 },
  echo_dagger: { color: 0xa8ecff, glow: 0x6fe7ff },
  choir_staff: { color: 0xd6d0ff, glow: 0xb8a4ff },
  void_cleaver: { color: 0x4a2c70, glow: 0x9630ff },
  ember_core: { color: 0xd64c1e, glow: 0xff7a3a },
};

/**
 * Display-space blade highlight for each stance, so a worn weapon lights the
 * shape the stance sheet actually draws instead of always tracing a sword.
 */
const WEAPON_GLOW_LINES: Readonly<Record<string, readonly [number, number, number, number]>> = {
  sword: [11, -19, 20, -33],
  // The spear's glaive angles up-right, matching its authored ~-1.05 rad pose.
  spear: [11, -19, 21, -42],
  // The greatsword's wide diagonal follows its authored ~-0.78 rad blade.
  greatsword: [11, -19, 24, -36],
};

/** Canonical stance id for art URLs; a legacy or unknown id falls back to sword. */
export function stanceArtId(id: string): string {
  return id === 'spear' || id === 'greatsword' ? id : 'sword';
}
/** Blade glow endpoints (x1, y1, x2, y2) for a stance; unknown stances use the sword. */
export function weaponGlowLine(stance: string): readonly [number, number, number, number] {
  return WEAPON_GLOW_LINES[stance] ?? WEAPON_GLOW_LINES.sword;
}

export type HeadShape = 'hood' | 'helm' | 'circlet' | 'visor';

export interface HeadLook {
  shape: HeadShape;
  /** Fill colour of the headwear, as 0xRRGGBB. */
  color: number;
  /** Optional trim colour for the band, brim or gem. */
  trim: number;
}

/**
 * Headwear looks, keyed by relic id. Every head item in equipment.json must have
 * one, so a new hat cannot ship without its silhouette.
 */
export const HEAD_LOOKS: Readonly<Record<string, HeadLook>> = {
  scout_hood: {
    shape: 'hood',
    color: withIconHue(0x4a6a3a, ICON_COLORS.scout_hood?.hue ?? 0),
    trim: 0x2c3f22,
  },
  iron_helm: {
    shape: 'helm',
    color: withIconHue(0x8d949c, ICON_COLORS.iron_helm?.hue ?? 0),
    trim: 0x5a6169,
  },
  oracle_circlet: {
    shape: 'circlet',
    color: withIconHue(0xd9b45a, ICON_COLORS.oracle_circlet?.hue ?? 0),
    trim: 0x7ee6ff,
  },
  void_visor: {
    shape: 'visor',
    color: withIconHue(0x4a3a6a, ICON_COLORS.void_visor?.hue ?? 0),
    trim: 0xb9a6ff,
  },
};

const CAPE_TUNING: Readonly<Record<string, { sat: number; val: number }>> = {
  tattered_cloak: { sat: 1.6, val: 1.25 },
  tidecloak: { sat: 1.25, val: 1.3 },
  ember_drape: { sat: 1.6, val: 1.2 },
  void_mantle: { sat: 1.1, val: 0.8 },
};

/** A newly shipped cape gets a usable tint even before its tuning entry lands. */
const ALL_CAPE_TUNING: Record<string, { sat: number; val: number }> = {};
for (const item of equipmentData.items)
  if (item.slot === 'cape')
    ALL_CAPE_TUNING[item.id] = CAPE_TUNING[item.id] ?? { sat: 1.3, val: 1.2 };

/** Cape palettes, keyed by relic id. Every cape in equipment.json has one. */
export const CAPE_LOOKS: Readonly<Record<string, ArmorLook>> = iconLooks(ALL_CAPE_TUNING);

/** The robe blue sits here in the player sheets; nothing else in the sprite does. */
const ROBE_HUE_MIN = 205;
const ROBE_HUE_MAX = 255;
const ROBE_HUE_CENTRE = 230;
/** The cloak's cyan sits well below the robe band, so cape and armor can both recolour safely. */
const CAPE_HUE_MIN = 175;
const CAPE_HUE_MAX = 202;
const CAPE_HUE_CENTRE = 190;
const ROBE_MIN_SAT = 0.25;
/** Below this the pixel is the outline or deep shadow; leaving it keeps the silhouette crisp. */
const ROBE_MIN_VAL = 0.14;
/**
 * The wanderer's own hood is drawn in rows 7-17 of a 64 px frame and the
 * robe starts at row 26. Armor re-colours cloth, never the head, so the robe
 * pass begins below the hood; headwear is drawn as its own layer on top.
 */
const HOOD_BOTTOM = 26 / 64;
/** The cloak's upper edge starts above the hood cut; only the eye rows stay protected. */
const CAPE_TOP = 23 / 64;
/** How much of the robe's own hue variation survives, so shading keeps a little colour shift. */
const HUE_KEEP = 0.3;

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = v - c;
  const sector = Math.floor(hue / 60);
  const [r, g, b] = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ][sector % 6];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

/** Re-colours pixels inside one hue band; alpha is never touched. */
function recolorBand(
  data: Uint8ClampedArray,
  look: ArmorLook,
  hueMin: number,
  hueMax: number,
  hueCentre: number,
  width = Math.max(1, data.length / 4),
  minRow = 0,
  source: Uint8ClampedArray = data,
  minSat = ROBE_MIN_SAT
): void {
  for (let i = 0; i + 3 < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    if (minRow > 0 && Math.floor(i / 4 / width) < minRow) continue;
    // Classify from the original buffer: a robe recoloured into the cape
    // band must not be picked up by the cape pass that runs afterwards.
    const r = source[i] / 255;
    const g = source[i + 1] / 255;
    const b = source[i + 2] / 255;
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    if (d === 0 || max < ROBE_MIN_VAL || d / max < minSat) continue;
    const sector = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    const hue = (sector * 60 + 360) % 360;
    if (hue < hueMin || hue > hueMax) continue;
    const [nr, ng, nb] = hsvToRgb(
      look.hue + (hue - hueCentre) * HUE_KEEP,
      Math.min(1, (d / max) * look.sat),
      Math.min(1, max * look.val)
    );
    data[i] = nr;
    data[i + 1] = ng;
    data[i + 2] = nb;
  }
}

/**
 * Re-colours the robe pixels of an RGBA buffer in place. Pass the frame width
 * so the hood (and the head under it) is left alone; without a width the whole
 * buffer is treated as one column, which keeps single-pixel tests working.
 */
export function recolorPixels(
  data: Uint8ClampedArray,
  look: ArmorLook,
  width = Math.max(1, data.length / 4),
  source: Uint8ClampedArray = data
): void {
  const height = data.length / 4 / width;
  const minRow = height > 1 ? Math.round(height * HOOD_BOTTOM) : 0;
  recolorBand(data, look, ROBE_HUE_MIN, ROBE_HUE_MAX, ROBE_HUE_CENTRE, width, minRow, source);
}

/** Re-colours the cloak pixels of an RGBA buffer in place; run after the robe pass. */
export function recolorCapePixels(
  data: Uint8ClampedArray,
  look: ArmorLook,
  width = Math.max(1, data.length / 4),
  source: Uint8ClampedArray = data
): void {
  // The cloak's top rows sit just above the hood cut; start there so the
  // upper cloth is dyed too, while the eye rows above stay untouched.
  const height = data.length / 4 / width;
  const minRow = height > 1 ? Math.round(height * CAPE_TOP) : 0;
  // Cape highlights are paler than robe cloth; keep them in the cloak band.
  recolorBand(data, look, CAPE_HUE_MIN, CAPE_HUE_MAX, CAPE_HUE_CENTRE, width, minRow, source, 0.12);
}

/**
 * Recolour robe and cloak from one untouched snapshot of the frame. Both
 * bands are classified against the original pixels, so a robe dyed into the
 * cyan band (crystal_mail) cannot be repainted by the cape that runs after it.
 */
export function recolorArmorAndCape(
  data: Uint8ClampedArray,
  armor: ArmorLook | null,
  cape: ArmorLook | null,
  width = Math.max(1, data.length / 4)
): void {
  if (!armor && !cape) return;
  const source = new Uint8ClampedArray(data);
  if (armor) recolorPixels(data, armor, width, source);
  if (cape) recolorCapePixels(data, cape, width, source);
}

export interface GearLooks {
  weaponId: string | null;
  weapon: WeaponLook | null;
  armorId: string | null;
  armor: ArmorLook | null;
  trinketId: string | null;
  trinket: TrinketLook | null;
  capeId: string | null;
  cape: ArmorLook | null;
  headId: string | null;
  head: HeadLook | null;
  /** Highest reforge rank among live worn relics. */
  maxRank: number;
  /** Sparkle that rank earns on the wanderer and the doll. */
  sparkle: SparkleLookData;
}

/** The looks for what is worn; an id with no look is treated as nothing worn, never an error. */
export function gearLooks(equipment: EquipmentSlots, stance = ''): GearLooks {
  // A stance-locked relic grants nothing while dark, so it must not recolour
  // the wanderer or the doll either.
  // Forward-version or hand-edited saves can carry a defId this build does not
  // know. Drop those entries before liveEquipment() resolves their definitions.
  const known = Object.fromEntries(
    Object.entries(equipment).filter(([, item]) => !item || equipmentExists(item.defId))
  ) as EquipmentSlots;
  const live = stance ? (liveEquipment(known, stance) ?? known) : known;
  const weaponId = live.weapon?.defId ?? null;
  const weapon = weaponId !== null ? (WEAPON_LOOKS[weaponId] ?? null) : null;
  const armorId = live.armor?.defId ?? null;
  const trinketId = live.trinket?.defId ?? null;
  const capeId = live.cape?.defId ?? null;
  const armor = armorId !== null ? (ARMOR_LOOKS[armorId] ?? null) : null;
  const trinket = trinketId !== null ? (TRINKET_LOOKS[trinketId] ?? null) : null;
  const cape = capeId !== null ? (CAPE_LOOKS[capeId] ?? null) : null;
  const headId = live.head?.defId ?? null;
  const head = headId !== null ? (HEAD_LOOKS[headId] ?? null) : null;
  const maxRank = Math.max(0, ...Object.values(live).map((item) => item?.rank ?? 0));
  return {
    weaponId: weapon ? weaponId : null,
    weapon,
    armorId: armor ? armorId : null,
    armor,
    trinketId: trinket ? trinketId : null,
    trinket,
    capeId: cape ? capeId : null,
    cape,
    headId: head ? headId : null,
    head,
    maxRank,
    sparkle: sparkleForRank(maxRank),
  };
}
