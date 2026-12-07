/**
 * The Sanctuary hub is a UI screen, but each resident still lives in a real
 * room you can walk around. This module owns the village's data: which
 * buildings exist, what art faces them, and the sealed interior floor each one
 * builds for the dungeon World. The village square itself is not a floor.
 */
import type { BiomeId } from './content';
import type { FloorMap, Room } from './dungeon';
import { Deco, Tile, TileGrid, TILE_SIZE } from './tiles';

/** Every interior shares one tile footprint so the camera framing is uniform. */
const GRID_W = 25;
const GRID_H = 17;
const ROOM_X = 2;
const ROOM_Y = 2;
const ROOM_W = 21;
const ROOM_H = 13;

/** Arrival tile, exit tile and resident tile, identical in every interior. */
export const INTERIOR_SPAWN = { tx: 12, ty: 11 };
export const INTERIOR_EXIT = { tx: 12, ty: 14 };
export const INTERIOR_RESIDENT = { tx: 12, ty: 5 };

export interface SanctuaryDecorSpot {
  prop: string;
  tx: number;
  ty: number;
  size: number;
  /** Rugs render on the floor layer, under actors. */
  layer?: 'ground';
}

/** A stop on a resident's route: a tile and the seconds spent working there. */
export interface ResidentStop {
  tx: number;
  ty: number;
  work: number;
}

export interface SanctuaryBuilding {
  /** Resident id; also the building id used by the UI and events. */
  id: string;
  /** Shown on the hub card and the room title. */
  name: string;
  /** One line of role copy for the hub card. */
  role: string;
  /** Prop key of the facade art on the hub card. */
  facade: string;
  /** One line describing the room, for the hub card. */
  blurb: string;
  /** Biome art the room borrows, so every interior has its own material palette. */
  theme: BiomeId;
  /** Small prop shown on the hub card so residents are distinguishable by silhouette. */
  cardProp: string;
  /** Furniture inside the room, in this interior's tile coordinates. */
  decor: readonly SanctuaryDecorSpot[];
  /**
   * The room's floor plan, 13 rows of 21 tiles from the top-left floor tile: '#' is wall (a pillar,
   * a partition, a rounded corner), '.' is floor. The outer walls are always added around it.
   */
  plan: readonly string[];
  /** Prop key of the resident's own sprite. */
  residentSprite: string;
  /** Where the resident works, in order and looping; the first stop is the post at INTERIOR_RESIDENT. */
  route: readonly ResidentStop[];
}

export const SANCTUARY_BUILDINGS: readonly SanctuaryBuilding[] = [
  {
    id: 'archivist',
    name: 'The Archive',
    role: 'Lorekeeper',
    facade: 'building_archive',
    blurb: 'Shelves of salvaged pages, and a table kept clear for you.',
    theme: 'crystal',
    plan: [
      '##.................##',
      '#...................#',
      '.....................',
      '.....................',
      '.....................',
      '.....................',
      '.....................',
      '.....................',
      '###...............###',
      '.....................',
      '.....................',
      '#.....#.......#.....#',
      '##.................##',
    ],
    residentSprite: 'npc_archivist',
    route: [
      { tx: 12, ty: 5, work: 4 },
      { tx: 5, ty: 6, work: 5 },
      { tx: 12, ty: 5, work: 3 },
      { tx: 19, ty: 6, work: 5 },
    ],
    cardProp: 'furn_shelf',
    decor: [
      { prop: 'furn_lectern', tx: 15, ty: 11, size: 60 },
      { prop: 'furn_shelf', tx: 4, ty: 4, size: 66 },
      { prop: 'furn_shelf', tx: 6, ty: 4, size: 66 },
      { prop: 'furn_shelf', tx: 18, ty: 4, size: 66 },
      { prop: 'furn_shelf', tx: 20, ty: 4, size: 66 },
      { prop: 'furn_table', tx: 7, ty: 9, size: 66 },
      { prop: 'furn_chair', tx: 7, ty: 11, size: 42 },
      { prop: 'furn_chair', tx: 9, ty: 9, size: 42 },
      { prop: 'furn_bench', tx: 17, ty: 9, size: 62 },
      { prop: 'furn_lantern', tx: 4, ty: 12, size: 54 },
      { prop: 'furn_lantern', tx: 20, ty: 12, size: 54 },
      { prop: 'furn_books', tx: 4, ty: 8, size: 44 },
      { prop: 'furn_books', tx: 20, ty: 8, size: 42 },
      { prop: 'furn_candle', tx: 7, ty: 7, size: 40 },
      { prop: 'furn_candle', tx: 17, ty: 7, size: 40 },
      { prop: 'furn_shelf', tx: 3, ty: 8, size: 62 },
      { prop: 'furn_stool', tx: 19, ty: 11, size: 38 },
      { prop: 'furn_desk', tx: 12, ty: 3, size: 66 },
      { prop: 'furn_strings', tx: 8, ty: 3, size: 70 },
      { prop: 'furn_strings', tx: 16, ty: 3, size: 70 },
      { prop: 'furn_chandelier', tx: 12, ty: 2, size: 72 },
      { prop: 'furn_tapestry', tx: 3, ty: 5, size: 58 },
    ],
  },
  {
    id: 'smith',
    name: 'The Forge',
    role: 'Weaponsmith',
    facade: 'building_forge',
    blurb: 'Heat, hammer and a rack of half-finished blades.',
    theme: 'foundry',
    plan: [
      '##.................##',
      '#..................##',
      '...................##',
      '.....................',
      '.....................',
      '.....................',
      '.....................',
      '...................##',
      '.....................',
      '.....................',
      '.....................',
      '##....#.......#......',
      '###..................',
    ],
    residentSprite: 'npc_smith',
    route: [
      { tx: 12, ty: 5, work: 3 },
      { tx: 11, ty: 8, work: 5 },
      { tx: 12, ty: 5, work: 2 },
      { tx: 16, ty: 6, work: 4 },
      { tx: 12, ty: 5, work: 2 },
      { tx: 8, ty: 6, work: 4 },
    ],
    cardProp: 'furn_anvil',
    decor: [
      { prop: 'furn_bellows', tx: 18, ty: 6, size: 58 },
      { prop: 'station_armory', tx: 6, ty: 4, size: 84 },
      { prop: 'station_hearth', tx: 18, ty: 4, size: 80 },
      { prop: 'furn_crate', tx: 20, ty: 8, size: 46 },
      { prop: 'furn_crate', tx: 20, ty: 10, size: 40 },
      { prop: 'barrel', tx: 20, ty: 12, size: 40 },
      { prop: 'barrel', tx: 3, ty: 8, size: 40 },
      { prop: 'furn_bench', tx: 5, ty: 11, size: 60 },
      { prop: 'furn_lantern', tx: 3, ty: 5, size: 54 },
      { prop: 'furn_anvil', tx: 10, ty: 8, size: 56 },
      { prop: 'furn_weapon_rack', tx: 14, ty: 3, size: 66 },
      { prop: 'furn_brazier', tx: 15, ty: 10, size: 50 },
      { prop: 'furn_stool', tx: 8, ty: 10, size: 38 },
      { prop: 'furn_weapon_rack', tx: 3, ty: 12, size: 60 },
      { prop: 'furn_cauldron', tx: 14, ty: 12, size: 54 },
      { prop: 'furn_strings', tx: 12, ty: 3, size: 66 },
      { prop: 'furn_chandelier', tx: 12, ty: 2, size: 72 },
      { prop: 'furn_tapestry', tx: 20, ty: 5, size: 58 },
    ],
  },
  {
    id: 'gardener',
    name: 'The Garden House',
    role: 'Grower',
    facade: 'building_garden',
    blurb: 'Green things that survived the dark, and a bench to sit on.',
    theme: 'forest',
    plan: [
      '###...............###',
      '#...................#',
      '#...................#',
      '.....................',
      '.....................',
      '.....................',
      '.....................',
      '.....................',
      '.....................',
      '..................##.',
      '#...................#',
      '#...................#',
      '###...............###',
    ],
    residentSprite: 'npc_gardener',
    route: [
      { tx: 12, ty: 5, work: 3 },
      { tx: 9, ty: 6, work: 5 },
      { tx: 14, ty: 10, work: 4 },
      { tx: 17, ty: 10, work: 4 },
      { tx: 16, ty: 6, work: 5 },
    ],
    cardProp: 'ancient_tree',
    decor: [
      { prop: 'furn_seed_trays', tx: 6, ty: 10, size: 60 },
      { prop: 'ancient_tree', tx: 5, ty: 4, size: 96 },
      { prop: 'furn_planter', tx: 9, ty: 4, size: 50 },
      { prop: 'furn_planter', tx: 16, ty: 4, size: 50 },
      { prop: 'furn_planter', tx: 19, ty: 5, size: 46 },
      { prop: 'furn_bench', tx: 7, ty: 9, size: 66 },
      { prop: 'furn_planter', tx: 18, ty: 9, size: 46 },
      { prop: 'furn_planter', tx: 17, ty: 12, size: 42 },
      { prop: 'furn_lantern', tx: 4, ty: 12, size: 54 },
      { prop: 'furn_vines', tx: 5, ty: 3, size: 58 },
      { prop: 'furn_vines', tx: 19, ty: 3, size: 58 },
      { prop: 'furn_vines', tx: 3, ty: 8, size: 54 },
      { prop: 'furn_herbs', tx: 9, ty: 9, size: 46 },
      { prop: 'furn_herbs', tx: 15, ty: 9, size: 46 },
      { prop: 'furn_stool', tx: 9, ty: 11, size: 38 },
      { prop: 'furn_cauldron', tx: 12, ty: 3, size: 56 },
      { prop: 'furn_desk', tx: 6, ty: 12, size: 64 },
      { prop: 'furn_chandelier', tx: 12, ty: 2, size: 72 },
      { prop: 'furn_tapestry', tx: 20, ty: 8, size: 58 },
    ],
  },
  {
    id: 'warden',
    name: 'The Barracks',
    role: 'Warden',
    facade: 'building_barracks',
    blurb: 'A drill mat, a shield on the wall, and no dust anywhere.',
    theme: 'frost',
    plan: [
      '.....................',
      '.....................',
      '.....................',
      '.....................',
      '#...................#',
      '.....................',
      '.....................',
      '.....................',
      '....#...........#....',
      '.....................',
      '....#...........#....',
      '.....................',
      '.....................',
    ],
    residentSprite: 'npc_warden',
    route: [
      { tx: 12, ty: 5, work: 3 },
      { tx: 8, ty: 6, work: 5 },
      { tx: 12, ty: 5, work: 2 },
      { tx: 17, ty: 8, work: 5 },
    ],
    cardProp: 'station_bulwark',
    decor: [
      { prop: 'furn_dummy', tx: 19, ty: 6, size: 64 },
      { prop: 'station_bulwark', tx: 6, ty: 4, size: 84 },
      { prop: 'station_training', tx: 18, ty: 4, size: 84 },
      { prop: 'furn_bench', tx: 15, ty: 6, size: 66 },
      { prop: 'furn_bench', tx: 7, ty: 9, size: 62 },
      { prop: 'furn_crate', tx: 4, ty: 12, size: 46 },
      { prop: 'furn_crate', tx: 17, ty: 11, size: 44 },
      { prop: 'furn_lantern', tx: 20, ty: 12, size: 54 },
      { prop: 'furn_weapon_rack', tx: 5, ty: 3, size: 62 },
      { prop: 'furn_weapon_rack', tx: 19, ty: 3, size: 62 },
      { prop: 'furn_brazier', tx: 14, ty: 9, size: 48 },
      { prop: 'furn_stool', tx: 5, ty: 8, size: 38 },
      { prop: 'furn_stool', tx: 19, ty: 9, size: 38 },
      { prop: 'furn_desk', tx: 12, ty: 3, size: 66 },
      { prop: 'furn_strings', tx: 8, ty: 3, size: 70 },
      { prop: 'furn_strings', tx: 16, ty: 3, size: 70 },
      { prop: 'furn_chandelier', tx: 12, ty: 2, size: 72 },
      { prop: 'furn_tapestry', tx: 3, ty: 10, size: 58 },
    ],
  },
  {
    id: 'lamplighter',
    name: 'The Lamp House',
    role: 'Lamplighter',
    facade: 'building_lamphouse',
    blurb: 'Every lamp in the Sanctuary is trimmed from this one room.',
    theme: 'catacomb',
    plan: [
      '#...................#',
      '.....................',
      '.....................',
      '.....................',
      '.....................',
      '.....................',
      '.....................',
      '.....................',
      '.....................',
      '.....................',
      '.....................',
      '..#...#.......#...#..',
      '..#...#.......#...#..',
    ],
    residentSprite: 'npc_lamplighter',
    route: [
      { tx: 12, ty: 5, work: 2 },
      { tx: 7, ty: 5, work: 3 },
      { tx: 5, ty: 8, work: 1 },
      { tx: 5, ty: 10, work: 3 },
      { tx: 10, ty: 10, work: 2 },
      { tx: 12, ty: 5, work: 2 },
      { tx: 14, ty: 10, work: 2 },
      { tx: 19, ty: 10, work: 3 },
      { tx: 17, ty: 5, work: 3 },
    ],
    cardProp: 'furn_lantern',
    decor: [
      { prop: 'furn_ladder', tx: 7, ty: 4, size: 64 },
      { prop: 'furn_lantern', tx: 6, ty: 4, size: 58 },
      { prop: 'furn_lantern', tx: 18, ty: 4, size: 58 },
      { prop: 'furn_lantern', tx: 4, ty: 9, size: 54 },
      { prop: 'furn_lantern', tx: 20, ty: 9, size: 54 },
      { prop: 'furn_table', tx: 8, ty: 9, size: 66 },
      { prop: 'furn_chair', tx: 8, ty: 11, size: 42 },
      { prop: 'furn_chair', tx: 6, ty: 9, size: 42 },
      { prop: 'furn_shelf', tx: 20, ty: 6, size: 62 },
      { prop: 'furn_candle', tx: 10, ty: 7, size: 42 },
      { prop: 'furn_candle', tx: 14, ty: 7, size: 42 },
      { prop: 'furn_brazier', tx: 16, ty: 9, size: 52 },
      { prop: 'furn_books', tx: 3, ty: 7, size: 42 },
      { prop: 'furn_stool', tx: 19, ty: 8, size: 38 },
      { prop: 'furn_strings', tx: 6, ty: 3, size: 76 },
      { prop: 'furn_strings', tx: 12, ty: 3, size: 76 },
      { prop: 'furn_strings', tx: 18, ty: 3, size: 76 },
      { prop: 'furn_chandelier', tx: 12, ty: 2, size: 72 },
      { prop: 'furn_tapestry', tx: 20, ty: 12, size: 58 },
    ],
  },
  {
    id: 'hearthkeeper',
    name: 'The Hearth',
    role: 'Hearthkeeper',
    facade: 'building_hearth',
    blurb: 'Soup, stories and a chair by the fire for walkers between descents.',
    theme: 'bloom',
    plan: [
      '......###...###......',
      '.....................',
      '.....................',
      '.....................',
      '.....................',
      '.....................',
      '.....................',
      '.....................',
      '..#...............#..',
      '.....................',
      '.....................',
      '#...................#',
      '##.................##',
    ],
    residentSprite: 'npc_hearthkeeper',
    route: [
      { tx: 12, ty: 5, work: 4 },
      { tx: 10, ty: 8, work: 4 },
      { tx: 12, ty: 5, work: 3 },
      { tx: 14, ty: 8, work: 4 },
    ],
    cardProp: 'furn_brazier',
    decor: [
      { prop: 'furn_pantry', tx: 5, ty: 6, size: 66 },
      { prop: 'furn_cauldron', tx: 12, ty: 4, size: 60 },
      { prop: 'furn_brazier', tx: 6, ty: 4, size: 52 },
      { prop: 'furn_brazier', tx: 18, ty: 4, size: 52 },
      { prop: 'furn_table', tx: 8, ty: 8, size: 68 },
      { prop: 'furn_chair', tx: 8, ty: 10, size: 42 },
      { prop: 'furn_chair', tx: 6, ty: 8, size: 42 },
      { prop: 'furn_table', tx: 16, ty: 8, size: 68 },
      { prop: 'furn_chair', tx: 16, ty: 10, size: 42 },
      { prop: 'furn_chair', tx: 18, ty: 8, size: 42 },
      { prop: 'furn_bench', tx: 5, ty: 12, size: 62 },
      { prop: 'furn_rug', tx: 12, ty: 9, size: 76, layer: 'ground' },
      { prop: 'furn_candle', tx: 10, ty: 6, size: 40 },
      { prop: 'furn_candle', tx: 14, ty: 6, size: 40 },
      { prop: 'furn_shelf', tx: 20, ty: 6, size: 62 },
      { prop: 'furn_stool', tx: 19, ty: 11, size: 38 },
      { prop: 'furn_strings', tx: 6, ty: 3, size: 76 },
      { prop: 'furn_strings', tx: 18, ty: 3, size: 76 },
      { prop: 'furn_chandelier', tx: 12, ty: 2, size: 72 },
      { prop: 'furn_tapestry', tx: 3, ty: 8, size: 58 },
    ],
  },
];

export function buildingById(id: string): SanctuaryBuilding | undefined {
  return SANCTUARY_BUILDINGS.find((b) => b.id === id);
}

/**
 * Which Sanctuary restorations rebuild each resident's room. Restoring a
 * structure repairs its room: broken plan walls come down and the missing
 * furniture goes back (see buildBuildingFloor and restorationDecor). The
 * gardener's beds drink from both the Wellspring and the Infirmary herbs.
 */
export const BUILDING_RESTORATIONS: Readonly<Record<string, readonly string[]>> = {
  archivist: ['watchtower', 'vault'],
  smith: ['armory'],
  gardener: ['wellspring', 'infirmary'],
  warden: ['bulwark'],
  lamplighter: ['vault', 'watchtower'],
  hearthkeeper: ['hearth'],
};

/** Restoration stage of one room (0..2): its restorations' levels, summed and capped. */
export function buildingRestorationLevel(
  buildingId: string,
  restorations: Readonly<Record<string, number>>
): number {
  const ids = BUILDING_RESTORATIONS[buildingId] ?? [];
  const sum = ids.reduce((total, id) => total + Math.max(0, Math.floor(restorations[id] ?? 0)), 0);
  return Math.max(0, Math.min(2, sum));
}

/**
 * Plan-wall tiles a restoration level repairs, row-major (four per level),
 * never the spawn, door or resident tiles. Shared by the floor builder and
 * the restoration furniture filter so a prop never lands inside a wall
 * that is still standing.
 */
function repairedWallTiles(building: SanctuaryBuilding, level: number): Set<string> {
  const repairs = Math.max(0, Math.min(2, Math.floor(level))) * 4;
  const out = new Set<string>();
  let repaired = 0;
  building.plan.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== '#') continue;
      const tx = ROOM_X + x;
      const ty = ROOM_Y + y;
      const kept =
        (tx === INTERIOR_SPAWN.tx && ty === INTERIOR_SPAWN.ty) ||
        (tx === INTERIOR_EXIT.tx && ty === INTERIOR_EXIT.ty) ||
        (tx === INTERIOR_RESIDENT.tx && ty === INTERIOR_RESIDENT.ty);
      if (!kept && repaired < repairs) {
        out.add(tx + ',' + ty);
        repaired++;
      }
    }
  });
  return out;
}

/**
 * Furniture a restoration puts back, on top of the room's authored decor:
 * lanterns and a banner at the first level, a great rug and candles at the
 * second. Spots sit in the room's spare corners and centre lane, clear of
 * the spawn mat, the door and the resident's post.
 */
export function restorationDecor(
  building: SanctuaryBuilding,
  restorationLevel: number
): SanctuaryDecorSpot[] {
  const level = Math.max(0, Math.min(2, Math.floor(restorationLevel)));
  if (level === 0) return [];
  const extras: SanctuaryDecorSpot[] = [
    { prop: 'furn_lantern', tx: 3, ty: 3, size: 54 },
    { prop: 'furn_banner', tx: 21, ty: 3, size: 58 },
  ];
  if (level >= 2) {
    extras.push(
      { prop: 'furn_rug', tx: 12, ty: 9, size: 84, layer: 'ground' },
      { prop: 'furn_candle', tx: 3, ty: 13, size: 42 },
      { prop: 'furn_candle', tx: 21, ty: 13, size: 42 }
    );
  }
  const repaired = repairedWallTiles(building, level);
  return extras.filter((spot) => {
    if (building.decor.some((d) => d.prop === spot.prop && d.tx === spot.tx && d.ty === spot.ty))
      return false;
    const planChar = building.plan[spot.ty - ROOM_Y]?.[spot.tx - ROOM_X];
    return planChar !== '#' || repaired.has(spot.tx + ',' + spot.ty);
  });
}

/** Portrait sprite for an NPC id, following the same authored art as their room body. */
export function portraitForNpc(id: string): string {
  return buildingById(id)?.residentSprite ?? `npc_${id}`;
}

/** Stations that live in the hub UI rather than in a walkable room. */
/** The eight hub places, exhaustive at compile time. */
export type HubStationId =
  | 'restoration'
  | 'training'
  | 'meditation'
  | 'noticeboard'
  | 'reliquary'
  | 'cairn'
  | 'aspect'
  | 'reforge';

export interface SanctuaryStation {
  id: HubStationId;
  name: string;
  /** Short line shown under the station name in the hub. */
  hint: string;
}

export const SANCTUARY_STATIONS: readonly SanctuaryStation[] = [
  {
    id: 'restoration',
    name: 'Restore the Sanctuary',
    hint: 'Spend echoes to rebuild what was lost.',
  },
  { id: 'training', name: 'Training Yard', hint: 'Practise with the weapons you have found.' },
  { id: 'meditation', name: 'Meditation Stone', hint: 'Steady your mind between expeditions.' },
  {
    id: 'noticeboard',
    name: 'Notice Board',
    hint: 'Read the tasks the residents still need done.',
  },
  {
    id: 'reliquary',
    name: 'The Reliquary',
    hint: 'Attune one relic to start every expedition.',
  },
  {
    id: 'cairn',
    name: 'The Cairn',
    hint: 'Press echoes into shards for the road ahead.',
  },
  {
    id: 'aspect',
    name: 'The Aspect Shrine',
    hint: 'Mark your walker with an element.',
  },
  {
    id: 'reforge',
    name: 'The Reforge',
    hint: 'Reinforce a vault relic for every expedition.',
  },
];

export function spotToPixels(spot: { tx: number; ty: number }): { x: number; y: number } {
  return { x: (spot.tx + 0.5) * TILE_SIZE, y: (spot.ty + 0.5) * TILE_SIZE };
}

/**
 * Each room paints its own floor: a ward ring for the Archive, soot cracks for
 * the Forge, moss for the Garden, drill lines for the Barracks and pools of
 * lamplight for the Lamp House. The centre lane stays plain so the walk from
 * the door to the resident never runs over decoration.
 */
function interiorDeco(building: SanctuaryBuilding, tx: number, ty: number): Deco | undefined {
  const cx = INTERIOR_RESIDENT.tx;
  const cy = ROOM_Y + 7;
  const lane = Math.abs(tx - INTERIOR_EXIT.tx) <= 2;
  if (lane) return undefined;
  switch (building.theme) {
    case 'crystal': {
      const dist = Math.hypot(tx - cx, ty - cy);
      return dist > 3.6 && dist < 4.6 && Math.round(dist) === 4 ? Deco.Glyph : undefined;
    }
    case 'foundry': {
      const spread = Math.abs(tx - cx) + Math.abs(ty - cy);
      return (tx + ty) % 7 === 0 && spread > 4
        ? Deco.Crack
        : (tx * ty) % 29 === 0
          ? Deco.Rubble
          : undefined;
    }
    case 'forest': {
      const clump = Math.sin(tx * 1.7) + Math.cos(ty * 1.3);
      return clump > 0.7 ? Deco.Moss : undefined;
    }
    case 'frost': {
      // Straight drill lines: two verticals and one crossbar.
      const vertical =
        (tx === cx - 5 || tx === cx + 5) && ty > ROOM_Y + 2 && ty < ROOM_Y + ROOM_H - 2;
      const bar = ty === cy && Math.abs(tx - cx) <= 6 && tx !== cx;
      return vertical || bar ? Deco.Glyph : undefined;
    }
    case 'catacomb': {
      const pool = Math.hypot(tx - cx, ty - cy) < 2.2 || (ty === ROOM_Y + 2 && (tx - cx) % 5 === 0);
      return pool ? Deco.Glyph : undefined;
    }
    case 'bloom': {
      // The Hearth: a warm ring around the keeper and scattered ember moss.
      const ring = Math.hypot(tx - cx, ty - cy);
      const glyph = ring > 2.6 && ring < 3.6 && Math.round(ring) === 3;
      const embers = ring > 4 && (tx * 3 + ty * 5) % 17 === 0;
      return glyph ? Deco.Glyph : embers ? Deco.Moss : undefined;
    }
    default:
      return undefined;
  }
}

function carveRoom(grid: TileGrid, decoAt: (tx: number, ty: number) => Deco | undefined): void {
  for (let ty = ROOM_Y; ty < ROOM_Y + ROOM_H; ty++)
    for (let tx = ROOM_X; tx < ROOM_X + ROOM_W; tx++) {
      grid.set(tx, ty, Tile.Floor);
      const deco = decoAt(tx, ty);
      grid.deco[grid.index(tx, ty)] = deco ?? Deco.None;
    }
  for (let ty = ROOM_Y - 1; ty <= ROOM_Y + ROOM_H; ty++)
    for (let tx = ROOM_X - 1; tx <= ROOM_X + ROOM_W; tx++) {
      if (tx >= ROOM_X && tx < ROOM_X + ROOM_W && ty >= ROOM_Y && ty < ROOM_Y + ROOM_H) continue;
      grid.set(tx, ty, Tile.Wall);
    }
}

/**
 * A single sealed room: walls all round, a lit ward ring, and a clear mat at
 * the entrance so the walker never spawns inside furniture.
 */
export function buildBuildingFloor(building: SanctuaryBuilding, restorationLevel = 0): FloorMap {
  const grid = new TileGrid(GRID_W, GRID_H);
  carveRoom(grid, (tx, ty) => interiorDeco(building, tx, ty));
  // Restoring the room takes its broken walls down (repairedWallTiles).
  const repaired = repairedWallTiles(building, restorationLevel);
  building.plan.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== '#') continue;
      const tx = ROOM_X + x;
      const ty = ROOM_Y + y;
      grid.set(tx, ty, repaired.has(tx + ',' + ty) ? Tile.Floor : Tile.Wall);
    }
  });
  // Keep the door approach and the spot in front of the resident plain.
  for (let tx = INTERIOR_EXIT.tx - 2; tx <= INTERIOR_EXIT.tx + 2; tx++) {
    for (let ty = INTERIOR_EXIT.ty - 2; ty < ROOM_Y + ROOM_H; ty++)
      grid.deco[grid.index(tx, ty)] = Deco.None;
  }
  for (let tx = INTERIOR_RESIDENT.tx - 2; tx <= INTERIOR_RESIDENT.tx + 2; tx++)
    grid.deco[grid.index(tx, INTERIOR_RESIDENT.ty + 1)] = Deco.None;
  // A prop stands on its tile, so no floor glyph should be drawn under it.
  for (const item of building.decor) {
    if (
      item.tx >= ROOM_X &&
      item.tx < ROOM_X + ROOM_W &&
      item.ty >= ROOM_Y &&
      item.ty < ROOM_Y + ROOM_H
    )
      grid.deco[grid.index(item.tx, item.ty)] = Deco.None;
  }

  const room: Room = {
    id: 0,
    cellX: 0,
    cellY: 0,
    x: ROOM_X,
    y: ROOM_Y,
    w: ROOM_W,
    h: ROOM_H,
    kind: 'start',
    shape: 'rect',
    doors: [],
    distance: 0,
  };
  return {
    seed: 0x5a17 + building.id.length,
    depth: 0,
    grid,
    rooms: [room],
    startRoom: 0,
    bossRoom: 0,
  };
}
