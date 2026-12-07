/**
 * Procedural dungeon floors.
 *
 * A floor is a set of rectangular rooms on a coarse cell grid, joined by
 * straight 3-tile corridors. Every room contains its cell's central 5x5 band,
 * so two neighbouring rooms always overlap on the cell centre line and the
 * corridor between them can run straight without touching any other room.
 * Obstacles never sit on a room's centre lines, which keeps every doorway
 * reachable from every other.
 */
import { Rng } from './rng';
import { Deco, Tile, TileGrid, TILE_SIZE } from './tiles';

export const CELL_W = 24;
export const CELL_H = 18;
// The spine layout uses columns 1..6, so the grid needs seven cell columns.
const GRID_W = 7;
const GRID_H = 6;
/** Tiles kept free between a room and its cell edge, so corridors have room to run. */
const CELL_MARGIN = 3;
/** Half-size of the centre band every room must contain. */
const CORE_HALF = 2;

export type RoomKind =
  | 'start'
  | 'combat'
  | 'treasure'
  | 'shrine'
  | 'boss'
  | 'arena'
  | 'library'
  | 'colosseum'
  /** A sealed reward room opened by a lever elsewhere on the floor. */
  | 'vault';
export type RoomShape = 'rect' | 'rounded' | 'octagon' | 'cave';
export type Direction = 'north' | 'south' | 'east' | 'west';

export interface Doorway {
  /** Tiles that close while the room is locked. */
  tiles: Array<{ x: number; y: number }>;
  direction: Direction;
  /** Room on the other side. */
  leadsTo: number;
}

export interface EnemyGate {
  /** Perimeter wall tiles converted into an iron portcullis. */
  tiles: Array<{ x: number; y: number }>;
  direction: Direction;
  spawnX: number;
  spawnY: number;
}

export interface Room {
  id: number;
  cellX: number;
  cellY: number;
  /** Interior rectangle in tiles; walls sit one tile outside it. */
  x: number;
  y: number;
  w: number;
  h: number;
  kind: RoomKind;
  shape: RoomShape;
  doors: Doorway[];
  /** Iron enemy spawn gates along perimeter walls. */
  gates?: EnemyGate[];
  /** Steps from the start room through doorways. */
  distance: number;
  /** A vault starts with its doorway walled shut until a lever is pulled. */
  sealed?: boolean;
  /** Original furnished tiles hidden while a vault is sealed. */
  secretTiles?: Array<{ x: number; y: number; tile: Tile }>;
}

export interface FloorMap {
  seed: number;
  depth: number;
  grid: TileGrid;
  rooms: Room[];
  startRoom: number;
  bossRoom: number;
}

/** Structural feel of a floor: branching maze, ring, spine or dense grid. */
export type MapLayout =
  | 'branch'
  | 'ring'
  | 'spine'
  | 'grid'
  | 'diamond'
  | 'cross'
  | 'clover'
  | 'terrace'
  | 'atoll'
  | 'spire';

export interface FloorOptions {
  /** Rooms including start and boss; clamped to what the grid can hold. */
  roomCount: number;
  /** Final floor: a single long approach to a large arena. */
  finale?: boolean;
  /** Cell pattern; defaults to the branching maze. */
  layout?: MapLayout;
  /** A single arena holding one boss, used for echo-trial episodes. */
  bossOnly?: boolean;
}

interface Cell {
  x: number;
  y: number;
}

const OFFSETS: Record<Direction, Cell> = {
  north: { x: 0, y: -1 },
  south: { x: 0, y: 1 },
  east: { x: 1, y: 0 },
  west: { x: -1, y: 0 },
};

const cellKey = (c: Cell): number => c.y * GRID_W + c.x;

export function generateFloor(seed: number, depth: number, options: FloorOptions): FloorMap {
  const rng = new Rng(seed);
  const layout = options.layout ?? 'branch';
  const baseCells = options.bossOnly
    ? [{ x: 3, y: 3 }]
    : options.finale
      ? finaleCells()
      : layoutCells(rng, layout, options.roomCount);
  let cells = baseCells;
  let links = options.bossOnly ? [] : linkCells(rng, cells, layout !== 'spine');
  let spurIndex = -1;
  if (!options.bossOnly && !options.finale && depth >= 1) {
    // Every floor keeps four spare dead ends (wave 52 owner call): the first
    // floor's three left its colosseum expanded on fewer than half of seeds.
    const ensured = ensureSpur(cells, links, 4);
    cells = ensured.cells;
    links = ensured.links;
    spurIndex = ensured.spurIndex;
  }

  const distances = cellDistances(cells.length, links);
  const kinds = options.bossOnly
    ? (['boss'] as RoomKind[])
    : assignKinds(rng, cells, distances, links, !!options.finale, depth, spurIndex);
  const rooms = cells.map((cell, id) => placeRoom(rng, cell, id, kinds[id], distances[id]));
  if (!options.bossOnly && !options.finale) expandColosseum(rng, cells, links, rooms);

  const grid = new TileGrid(GRID_W * CELL_W + 2, GRID_H * CELL_H + 2);
  for (const room of rooms) {
    carveRect(grid, room.x, room.y, room.w, room.h, Tile.Floor);
    carveRoomShape(grid, room, rng);
  }
  for (const [a, b] of links) carveCorridor(grid, rooms[a], rooms[b]);
  addWalls(grid);
  placeEnemyGates(rng, grid, rooms);
  for (const room of rooms) furnish(rng, grid, room);
  // Pick the vault after the layout is generated, so choosing a secret room
  // never shifts the RNG stream that carved the rest of the floor.
  if (!options.bossOnly && !options.finale && depth >= 1) {
    const degree = rooms.map(() => 0);
    for (const [a, b] of links) {
      degree[a]++;
      degree[b]++;
    }
    // Only a true dead end is safe: sealing a cut vertex would strand the
    // chambers beyond it. Prefer a combat dead end; a spare treasure/library
    // dead end can become the vault so most floors keep a secret.
    const deadEnds = rooms.filter(
      (r) =>
        degree[r.id] === 1 &&
        r.kind !== 'start' &&
        r.kind !== 'boss' &&
        r.kind !== 'arena' &&
        r.kind !== 'colosseum'
    );
    const treasureEnds = deadEnds.filter((r) => r.kind === 'treasure');
    // Only ever seal a dead end: sealing a through-room would strand every
    // room beyond it. The floor's only treasure room is never converted
    // (the sealed cache lives there); a shrine dead end may become the
    // vault instead, and floors with no spare dead end simply have none.
    // The farthest combat dead end hosts the vault: the secret sits deep,
    // never beside spawn on whichever layout order puts it first.
    const farthestOf = (list: typeof deadEnds): (typeof deadEnds)[number] | undefined =>
      list.reduce<(typeof deadEnds)[number] | undefined>(
        (best, r) =>
          !best || r.distance > best.distance || (r.distance === best.distance && r.id > best.id)
            ? r
            : best,
        undefined
      );
    const vault =
      farthestOf(deadEnds.filter((r) => r.kind === 'combat')) ??
      farthestOf(deadEnds.filter((r) => r.kind === 'library')) ??
      farthestOf(deadEnds.filter((r) => r.kind === 'shrine')) ??
      (treasureEnds.length > 1 ? treasureEnds[0] : undefined);
    if (vault) {
      vault.kind = 'vault';
      // A vault has no enemy gates: its interior is hidden, so the gate art
      // and spawn point must go back to plain wall.
      for (const gate of vault.gates ?? [])
        for (const t of gate.tiles) grid.set(t.x, t.y, Tile.Wall);
      vault.gates = [];
    }
  }
  // A vault is a solid wall block until its lever opens it. Capture the
  // furnished room first so opening restores the floor and obstacles exactly.
  for (const room of rooms) {
    if (room.kind !== 'vault') continue;
    room.sealed = true;
    room.secretTiles = [];
    for (let ty = room.y; ty < room.y + room.h; ty++)
      for (let tx = room.x; tx < room.x + room.w; tx++)
        room.secretTiles.push({ x: tx, y: ty, tile: grid.get(tx, ty) });
    for (const t of room.secretTiles) grid.set(t.x, t.y, Tile.Wall);
    for (const door of room.doors) for (const t of door.tiles) grid.set(t.x, t.y, Tile.Wall);
  }

  const startRoom = 0;
  const bossRoom = options.bossOnly ? 0 : kinds.indexOf('boss');
  decorate(rng, grid, rooms);

  return { seed, depth, grid, rooms, startRoom, bossRoom };
}

/**
 * Picks a cell pattern for the section. Every variant is connected, starts at
 * the first cell and leaves a far corner for the boss.
 */
/**
 * Guarantees one degree-1 spur cell when a loop layout produced none, so
 * the secret vault (which needs a dead end) can exist on every floor.
 * Depth-gated by the caller; no RNG draws.
 */
function ensureSpur(
  cells: Cell[],
  links: Array<[number, number]>,
  targetDeadEnds: number
): { cells: Cell[]; links: Array<[number, number]>; spurIndex: number } {
  let curCells = [...cells];
  let curLinks = [...links];
  let added = -1;
  const degrees = (): number[] => {
    const deg = curCells.map(() => 0);
    for (const [a, b] of curLinks) {
      deg[a]++;
      deg[b]++;
    }
    return deg;
  };
  const nonStartDead = (): number => {
    const deg = degrees();
    return curCells.filter((_, i) => i !== 0 && deg[i] === 1).length;
  };
  // Grow spare dead ends until the floor has enough for boss + vault + a
  // detour pick. Hosts must be degree >= 2 so the spur nets a new dead end
  // instead of just moving the old one. No RNG draws: seeded streams after
  // generation are untouched.
  const usedHosts = new Set<number>();
  while (nonStartDead() < targetDeadEnds) {
    const deg = degrees();
    const distances = cellDistances(curCells.length, curLinks);
    const occupied = new Map(curCells.map((c, i) => [cellKey(c), i]));
    const candidates: Array<{ cell: Cell; host: number; score: number }> = [];
    const secondPass: Array<{ cell: Cell; host: number; score: number }> = [];
    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        if (occupied.has(cellKey({ x, y }))) continue;
        const hosts = (
          [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ] as const
        )
          // Bounds-guard: cellKey wraps negative coords to the previous row,
          // which would link a spur across the whole grid to a phantom host.
          .filter(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < GRID_W && y + dy < GRID_H)
          .map(([dx, dy]) => occupied.get(cellKey({ x: x + dx, y: y + dy })))
          .filter((i): i is number => i !== undefined);
        const eligible = hosts.filter((h) => (deg[h] ?? 0) >= 2);
        if (hosts.length === 1) {
          if (eligible.length === 1)
            candidates.push({ cell: { x, y }, host: hosts[0], score: distances[hosts[0]] ?? 0 });
        } else if (hosts.length >= 2 && eligible.length > 0) {
          // Second pass (stall floors only): a concavity cell touching two
          // or more rooms links to its farthest degree>=2 neighbour; the
          // other adjacencies stay unlinked, as grid loops already allow.
          const host = eligible.reduce((bestH, h) =>
            (distances[h] ?? 0) > (distances[bestH] ?? 0) ? h : bestH
          );
          secondPass.push({ cell: { x, y }, host, score: distances[host] ?? 0 });
        }
      }
    }
    // Spread spurs over distinct hosts first, so one hub does not collect
    // every detour; fall back to any host when none are unused. The
    // multi-host pool only opens when no single-host candidate exists.
    const fresh = candidates.filter((c) => !usedHosts.has(c.host));
    const freshSecond = secondPass.filter((c) => !usedHosts.has(c.host));
    const pool =
      fresh.length > 0
        ? fresh
        : candidates.length > 0
          ? candidates
          : freshSecond.length > 0
            ? freshSecond
            : secondPass;
    // Prefer-expandable tie-break (wave 49): at the maximum score, a spur
    // cell that would leave the colosseum pool an expandable member wins.
    const expandableSpur = (cell: Cell, host: number): boolean => {
      const occupiedKeys = new Set(curCells.map((c) => cellKey(c)));
      occupiedKeys.add(cellKey(cell));
      const corridor = new Set<number>();
      const addCorridor = (a: Cell, b: Cell): void => {
        if (a.y === b.y) {
          const [lo, hi] = a.x < b.x ? [a.x, b.x] : [b.x, a.x];
          for (let x = lo; x <= hi; x++) corridor.add(cellKey({ x, y: a.y }));
        } else {
          const [lo, hi] = a.y < b.y ? [a.y, b.y] : [b.y, a.y];
          for (let y = lo; y <= hi; y++) corridor.add(cellKey({ x: a.x, y }));
        }
      };
      for (const [a, b] of curLinks) addCorridor(curCells[a], curCells[b]);
      addCorridor(curCells[host], cell);
      const { x: cx, y: cy } = cell;
      for (const [dx, dy] of [
        [0, 0],
        [-1, 0],
        [0, -1],
        [-1, -1],
      ] as const) {
        const bx = cx + dx;
        const by = cy + dy;
        if (bx < 0 || by < 0 || bx + 1 >= GRID_W || by + 1 >= GRID_H) continue;
        const block = [
          { x: bx, y: by },
          { x: bx + 1, y: by },
          { x: bx, y: by + 1 },
          { x: bx + 1, y: by + 1 },
        ];
        if (
          !block.some(
            (c) =>
              (c.x !== cx || c.y !== cy) &&
              (occupiedKeys.has(cellKey(c)) || corridor.has(cellKey(c)))
          )
        )
          return true;
      }
      return false;
    };
    const maxScore = pool.reduce((m, c) => Math.max(m, c.score), -Infinity);
    const ties = pool.filter((c) => c.score === maxScore);
    const chosen = ties.find((c) => expandableSpur(c.cell, c.host)) ?? ties[0];
    if (!chosen) break;
    const best = chosen.cell;
    const bestHost = chosen.host;
    usedHosts.add(bestHost);
    if (added < 0) added = curCells.length;
    curLinks = [...curLinks, [bestHost, curCells.length] as [number, number]];
    curCells = [...curCells, best];
  }
  if (added >= 0) return { cells: curCells, links: curLinks, spurIndex: added };
  const deg = degrees();
  const existing = curCells.findIndex((_, i) => i !== 0 && deg[i] === 1);
  return { cells: curCells, links: curLinks, spurIndex: existing };
}

function layoutCells(rng: Rng, layout: MapLayout, target: number): Cell[] {
  if (layout === 'branch') return growCells(rng, target);
  const fixed =
    layout === 'ring'
      ? ringCells(target)
      : layout === 'grid'
        ? gridCells(target)
        : layout === 'diamond'
          ? diamondCells()
          : layout === 'cross'
            ? crossCells()
            : layout === 'clover'
              ? cloverCells()
              : layout === 'terrace'
                ? terraceCells(target)
                : layout === 'atoll'
                  ? atollCells(target)
                  : layout === 'spire'
                    ? spireCells(rng)
                    : spineCells(rng, target);
  // Seeded dihedral flips: fixed skeletons repeat identically across seeds
  // and depths, so each one is mirrored per seed. Orthogonal adjacency is
  // preserved exactly, so connectivity invariants are unchanged.
  const flipX = rng.chance(0.5);
  const flipY = rng.chance(0.5);
  if (!flipX && !flipY) return fixed;
  return fixed.map((c) => ({
    x: flipX ? GRID_W - 1 - c.x : c.x,
    y: flipY ? GRID_H - 1 - c.y : c.y,
  }));
}

/**
 * A drowned atoll: two arcs of islets around an open lagoon with a single
 * mouth to the east. Built for the Tideways, where the water took the middle.
 */
function atollCells(target = 13): Cell[] {
  const cells: Cell[] = [];
  for (let x = 1; x <= 5; x++) cells.push({ x, y: 1 });
  cells.push({ x: 1, y: 2 }, { x: 1, y: 3 }, { x: 5, y: 2 });
  for (let x = 1; x <= 5; x++) cells.push({ x, y: 4 });
  // Honour the plan target by trimming the bulge first (its only neighbour is
  // the north mouth end), then the two mouth ends — removing an end before
  // its leaf bulge would strand the bulge with no orthogonal neighbour.
  for (const mouth of [
    { x: 5, y: 2 },
    { x: 5, y: 1 },
    { x: 5, y: 4 },
  ]) {
    if (cells.length <= target) break;
    const at = cells.findIndex((c) => c.x === mouth.x && c.y === mouth.y);
    if (at >= 0) cells.splice(at, 1);
  }
  return cells;
}

/**
 * A militant spire: one long vertical ward with drill cells jutting off
 * alternating sides. Built for the Howling Spire's straight-up assault.
 */
function spireCells(rng: Rng): Cell[] {
  const cells: Cell[] = [];
  cells.push({ x: 3, y: 5 });
  for (let y = 4; y >= 0; y--) cells.push({ x: 3, y });
  cells.push({ x: 2, y: 1 }, { x: 4, y: 2 }, { x: 2, y: 3 }, { x: 4, y: 4 });
  // Top corners widen the spire crown into a T (wave 48).
  cells.push({ x: 2, y: 0 }, { x: 4, y: 0 });
  // Shuffle the non-start cells (the spine pattern): array order breaks
  // distance ties, so the boss and vault cells vary per seed.
  return [cells[0], ...rng.shuffle(cells.slice(1))];
}

/** A diamond of cells: a central hall with four tapering approaches. */
function diamondCells(): Cell[] {
  const cells: Cell[] = [];
  const widths = [1, 3, 5, 3, 1];
  for (let row = 0; row < widths.length; row++) {
    const w = widths[row];
    const startX = 3 - Math.floor(w / 2);
    for (let i = 0; i < w; i++) cells.push({ x: startX + i, y: row + 1 });
  }
  return cells;
}

/** A two-tile-wide cross: four long wings around one intersection. */
function crossCells(): Cell[] {
  const cells: Cell[] = [];
  for (let y = 2; y <= 3; y++) for (let x = 1; x <= 4; x++) cells.push({ x, y });
  for (let x = 2; x <= 3; x++)
    for (let y = 1; y <= 4; y++) if (!(y >= 2 && y <= 3)) cells.push({ x, y });
  return cells;
}

/** Four lobes around a shared heart: open rooms with short flanking routes. */
function cloverCells(): Cell[] {
  const cells: Cell[] = [];
  for (let y = 1; y <= 3; y++) for (let x = 1; x <= 3; x++) cells.push({ x, y });
  cells.push({ x: 2, y: 0 }, { x: 2, y: 4 }, { x: 0, y: 2 }, { x: 4, y: 2 });
  return cells;
}

/** A back-and-forth terrace: long runs joined at alternating ends. */
function terraceCells(target = 14): Cell[] {
  const cells: Cell[] = [];
  const seen = new Set<number>();
  const push = (x: number, y: number): void => {
    const key = cellKey({ x, y });
    if (seen.has(key)) return;
    seen.add(key);
    cells.push({ x, y });
  };
  for (let x = 1; x <= 5; x++) push(x, 1);
  push(5, 2);
  push(5, 3);
  for (let x = 5; x >= 1; x--) push(x, 3);
  push(1, 4);
  for (let x = 1; x <= 3; x++) push(x, 4);
  // Honour the plan target: the tail drops first (builder order is path order).
  return cells.slice(0, Math.max(10, Math.min(14, target)));
}

/** Hollow rectangle: a loop the player can circle, with a far opposite corner. */
function ringCells(target: number): Cell[] {
  const size = target <= 8 ? [3, 3] : target <= 10 ? [4, 3] : target <= 12 ? [4, 4] : [5, 4];
  const [w, h] = size;
  const cells: Cell[] = [];
  for (let y = 1; y <= h; y++)
    for (let x = 1; x <= w; x++) {
      const border = x === 1 || y === 1 || x === w || y === h;
      if (border) cells.push({ x, y });
    }
  return cells;
}

/** Dense blocks with many loops: short sightlines and flanking routes. */
function gridCells(target: number): Cell[] {
  const [w, h] = target <= 9 ? [3, 3] : target <= 12 ? [4, 3] : [4, 4];
  const cells: Cell[] = [];
  for (let y = 1; y <= h; y++) for (let x = 1; x <= w; x++) cells.push({ x, y });
  return cells.slice(0, Math.max(6, Math.min(target, cells.length)));
}

/** One long central run with alternating side rooms: a march, not a maze. */
function spineCells(rng: Rng, target: number): Cell[] {
  const cells: Cell[] = [{ x: 2, y: 2 }];
  for (let x = 3; x <= 6; x++) cells.push({ x, y: 2 });
  // Shuffle only branches adjacent to the central run; the two diagonal
  // tail cells stay last so every sliced spine keeps orthogonal links.
  const firstSeven = rng.shuffle([
    { x: 1, y: 2 },
    { x: 2, y: 1 },
    { x: 3, y: 3 },
    { x: 4, y: 1 },
    { x: 5, y: 3 },
    { x: 6, y: 1 },
    { x: 6, y: 3 },
  ]);
  const branches: Cell[] = [...firstSeven, { x: 1, y: 1 }, { x: 1, y: 3 }];
  return [...cells, ...branches].slice(0, Math.max(5, Math.min(target, 15)));
}

/** Grows a branching set of cells outward from the grid centre. */
function growCells(rng: Rng, target: number): Cell[] {
  const count = Math.max(3, Math.min(target, GRID_W * GRID_H - 4));
  const cells: Cell[] = [{ x: 2, y: 2 }];
  const taken = new Set([cellKey(cells[0])]);
  const neighbourCount = (c: Cell): number =>
    Object.values(OFFSETS).filter((o) => {
      const nx = c.x + o.x;
      const ny = c.y + o.y;
      // Edge cells must not wrap-count the far side as neighbours.
      return (
        nx >= 0 && ny >= 0 && nx < GRID_W && ny < GRID_H && taken.has(cellKey({ x: nx, y: ny }))
      );
    }).length;

  // First pass keeps corridors branchy (each new cell touches one existing
  // cell); the relaxed pass guarantees the target count is reached.
  for (const maxNeighbours of [1, 4]) {
    for (let attempt = 0; attempt < 400 && cells.length < count; attempt++) {
      const from = rng.pick(cells);
      const dir = rng.pick(Object.values(OFFSETS));
      const next = { x: from.x + dir.x, y: from.y + dir.y };
      if (next.x < 0 || next.y < 0 || next.x >= GRID_W || next.y >= GRID_H) continue;
      if (taken.has(cellKey(next)) || neighbourCount(next) > maxNeighbours) continue;
      cells.push(next);
      taken.add(cellKey(next));
    }
  }
  return cells;
}

/** Final floor: start, a corridor of three rooms, then the arena. */
function finaleCells(): Cell[] {
  return [
    { x: 2, y: 5 },
    { x: 2, y: 4 },
    { x: 2, y: 3 },
    { x: 2, y: 2 },
    { x: 2, y: 1 },
  ];
}

/** A spanning tree over adjacent cells, plus an occasional loop. */
function linkCells(rng: Rng, cells: Cell[], allowLoops: boolean): Array<[number, number]> {
  const index = new Map(cells.map((c, i) => [cellKey(c), i]));
  const links: Array<[number, number]> = [];
  const linked = new Set<string>();
  const connected = new Set([0]);
  const key = (a: number, b: number): string => (a < b ? `${a}:${b}` : `${b}:${a}`);
  const adjacent = (i: number): number[] =>
    Object.values(OFFSETS)
      .filter((o) => {
        const nx = cells[i].x + o.x;
        const ny = cells[i].y + o.y;
        return nx >= 0 && ny >= 0 && nx < GRID_W && ny < GRID_H;
      })
      .map((o) => index.get(cellKey({ x: cells[i].x + o.x, y: cells[i].y + o.y })))
      .filter((j): j is number => j !== undefined);

  // Grow outward from cell 0. Cell order is layout-specific (a diamond starts
  // with a diagonal neighbour), so connect each remaining cell to its nearest
  // already-connected cell rather than assuming array order is a path.
  const remaining = new Set<number>();
  for (let i = 1; i < cells.length; i++) remaining.add(i);
  const manhattan = (a: number, b: number): number =>
    Math.abs(cells[a].x - cells[b].x) + Math.abs(cells[a].y - cells[b].y);
  while (remaining.size > 0) {
    const options: Array<{ i: number; j: number; d: number }> = [];
    for (const i of remaining)
      for (const j of connected) options.push({ i, j, d: manhattan(i, j) });
    const nearest = Math.min(...options.map((o) => o.d));
    // Prefer orthogonal links: carveCorridor cannot carve a diagonal pair
    // (wave 40 F8). Fall back to nearest when the set is disconnected.
    const orthogonal = options.filter((o) => o.d === 1);
    const pick = rng.pick(
      orthogonal.length > 0 ? orthogonal : options.filter((o) => o.d === nearest)
    );
    links.push([pick.j, pick.i]);
    linked.add(key(pick.i, pick.j));
    connected.add(pick.i);
    remaining.delete(pick.i);
  }
  if (allowLoops) {
    for (let i = 0; i < cells.length; i++) {
      for (const j of adjacent(i)) {
        if (j > i && !linked.has(key(i, j)) && rng.chance(0.2)) {
          links.push([i, j]);
          linked.add(key(i, j));
        }
      }
    }
  }
  return links;
}

function cellCentre(cell: Cell): Cell {
  return {
    x: 1 + cell.x * CELL_W + Math.floor(CELL_W / 2),
    y: 1 + cell.y * CELL_H + Math.floor(CELL_H / 2),
  };
}

/**
 * Span [start, start+size) inside the cell that still covers the centre band.
 * A full span takes the whole cell minus its margins (boss arenas and grand halls).
 * Regular rooms are given generous bounds so chambers feel open and expansive.
 */
function span(
  rng: Rng,
  origin: number,
  cellSize: number,
  centre: number,
  grand: boolean
): [number, number] {
  const lo = origin + CELL_MARGIN;
  const hi = origin + cellSize - CELL_MARGIN; // exclusive
  if (grand) return [lo, hi - lo];
  const maxStart = Math.min(lo + 3, centre - CORE_HALF - 1);
  const minEnd = Math.max(hi - 3, centre + CORE_HALF + 2);
  const start = rng.int(lo, maxStart);
  const end = rng.int(minEnd, hi);
  return [start, end - start];
}

/**
 * Grows each colosseum room into a neighbouring 2x2 cell block, producing a
 * single chamber of roughly 42x30 tiles — about six times a grand hall.
 * Only blocks whose other three cells are free of rooms AND corridor paths
 * qualify, so no doorway, gate or corridor is ever swallowed. Rooms that
 * find no valid block keep their grand single-cell span and still run
 * colosseum waves.
 */
function expandColosseum(
  rng: Rng,
  cells: Cell[],
  links: Array<[number, number]>,
  rooms: Room[]
): void {
  const occupied = new Set(cells.map(cellKey));
  // Cells a straight corridor passes through (endpoints have rooms anyway).
  const corridorCells = new Set<number>();
  for (const [a, b] of links) {
    const ca = cells[a];
    const cb = cells[b];
    // Mirror carveCorridor's ordering exactly so the marked cells cover the
    // tiles the corridor will actually carve, including diagonal links.
    const [f, s] = ca.x < cb.x || ca.y < cb.y ? [ca, cb] : [cb, ca];
    if (f.y === s.y) {
      const [lo, hi] = f.x < s.x ? [f.x, s.x] : [s.x, f.x];
      for (let x = lo; x <= hi; x++) corridorCells.add(cellKey({ x, y: f.y }));
    } else {
      const [lo, hi] = f.y < s.y ? [f.y, s.y] : [s.y, f.y];
      for (let y = lo; y <= hi; y++) corridorCells.add(cellKey({ x: f.x, y }));
    }
  }
  const rectsOverlap = (a: Room, bx: number, by: number, bw: number, bh: number): boolean =>
    a.x < bx + bw + 1 && bx < a.x + a.w + 1 && a.y < by + bh + 1 && by < a.y + a.h + 1;

  for (const room of rooms) {
    if (room.kind !== 'colosseum') continue;
    const { cellX: cx, cellY: cy } = room;
    // Candidate 2x2 blocks containing the room's cell: [dx, dy] of the block origin.
    const blocks = rng.shuffle([
      [0, 0],
      [-1, 0],
      [0, -1],
      [-1, -1],
    ] as Array<[number, number]>);
    for (const [dx, dy] of blocks) {
      const bx = cx + dx;
      const by = cy + dy;
      if (bx < 0 || by < 0 || bx + 1 >= GRID_W || by + 1 >= GRID_H) continue;
      const blockCells = [
        { x: bx, y: by },
        { x: bx + 1, y: by },
        { x: bx, y: by + 1 },
        { x: bx + 1, y: by + 1 },
      ];
      // The room's own cell must be in the block; the other three must be
      // completely free (no room, no corridor path).
      if (!blockCells.some((c) => c.x === cx && c.y === cy)) continue;
      if (
        blockCells.some(
          (c) =>
            (c.x !== cx || c.y !== cy) &&
            (occupied.has(cellKey(c)) || corridorCells.has(cellKey(c)))
        )
      )
        continue;
      // World-pixel origin of the block in tiles: grid has a 1-tile border.
      const ox = 1 + bx * CELL_W;
      const oy = 1 + by * CELL_H;
      const nx = ox + CELL_MARGIN;
      const ny = oy + CELL_MARGIN;
      const nw = CELL_W * 2 - CELL_MARGIN * 2;
      const nh = CELL_H * 2 - CELL_MARGIN * 2;
      // Keep a 1-tile void buffer from every other room so chambers never merge.
      if (rooms.some((other) => other !== room && rectsOverlap(other, nx, ny, nw, nh))) continue;
      // The room's own centre band must survive inside the new rect (it does:
      // the rect covers the whole original cell), and corridors attach after.
      room.x = nx;
      room.y = ny;
      room.w = nw;
      room.h = nh;
      break;
    }
  }
}

function placeRoom(rng: Rng, cell: Cell, id: number, kind: RoomKind, distance: number): Room {
  const centre = cellCentre(cell);
  // Boss, arena and colosseum rooms are always grand; ~45% of combat rooms
  // and ~40% of library rooms are also crafted as grand chambers.
  const isGrand =
    kind === 'boss' ||
    kind === 'arena' ||
    kind === 'colosseum' ||
    (kind === 'combat' && rng.chance(0.45)) ||
    (kind === 'library' && rng.chance(0.4));
  const [x, w] = span(rng, 1 + cell.x * CELL_W, CELL_W, centre.x, isGrand);
  const [y, h] = span(rng, 1 + cell.y * CELL_H, CELL_H, centre.y, isGrand);
  const shape: RoomShape = isGrand
    ? rng.pick(['octagon', 'rounded', 'rect'] as const)
    : rng.pick(['rect', 'rect', 'rounded', 'octagon', 'cave'] as const);
  return { id, cellX: cell.x, cellY: cell.y, x, y, w, h, kind, shape, doors: [], distance };
}

/**
 * Cuts the rectangle into a more interesting footprint. Corners are removed
 * first, so the centre bands (where doors attach) always stay open.
 */
function carveRoomShape(grid: TileGrid, room: Room, rng: Rng): void {
  const cx = room.x + room.w / 2;
  const cy = room.y + room.h / 2;
  const bite = (tx: number, ty: number): void => {
    // Outer walls are rebuilt later by addWalls, so boundary corners may be
    // removed. Only the central cross (where corridors attach) must stay open.
    if (tx < room.x || ty < room.y || tx >= room.x + room.w || ty >= room.y + room.h) return;
    if (Math.abs(tx - cx) < 2.5 || Math.abs(ty - cy) < 2.5) return;
    grid.set(tx, ty, Tile.Void);
  };
  const corners: Array<[number, number, number, number]> = [
    [room.x, room.y, 1, 1],
    [room.x + room.w - 1, room.y, -1, 1],
    [room.x, room.y + room.h - 1, 1, -1],
    [room.x + room.w - 1, room.y + room.h - 1, -1, -1],
  ];
  if (room.shape === 'rounded') {
    for (const [cx, cy, sx, sy] of corners) {
      bite(cx, cy);
      bite(cx + sx, cy);
      bite(cx, cy + sy);
    }
  } else if (room.shape === 'octagon') {
    for (const [cx, cy, sx, sy] of corners) {
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - i; j++) bite(cx + sx * i, cy + sy * j);
    }
  } else if (room.shape === 'cave') {
    for (let i = 0; i < 10; i++) {
      const edge = rng.int(0, 3);
      const along = rng.int(2, Math.max(3, (edge % 2 === 0 ? room.w : room.h) - 3));
      const tx = edge < 2 ? room.x + along : edge === 2 ? room.x : room.x + room.w - 1;
      const ty = edge < 2 ? (edge === 0 ? room.y : room.y + room.h - 1) : room.y + along;
      bite(tx, ty);
      if (rng.chance(0.5))
        bite(
          tx + (edge === 2 ? 1 : edge === 3 ? -1 : 0),
          ty + (edge === 0 ? 1 : edge === 1 ? -1 : 0)
        );
    }
  }

  // Corner/edge bites can leave a small floor island. Keep only the floor that
  // is reachable from the room centre; addWalls turns the rest into wall.
  const startX = Math.floor(cx);
  const startY = Math.floor(cy);
  if (!grid.isWalkable(startX, startY)) return;
  const seen = new Set<number>([grid.index(startX, startY)]);
  const stack: Array<[number, number]> = [[startX, startY]];
  while (stack.length > 0) {
    const [x, y] = stack.pop()!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < room.x || ny < room.y || nx >= room.x + room.w || ny >= room.y + room.h) continue;
      const index = grid.index(nx, ny);
      if (!grid.isWalkable(nx, ny) || seen.has(index)) continue;
      seen.add(index);
      stack.push([nx, ny]);
    }
  }
  for (let y = room.y; y < room.y + room.h; y++)
    for (let x = room.x; x < room.x + room.w; x++) {
      if (!grid.isWalkable(x, y)) continue;
      if (!seen.has(grid.index(x, y))) grid.set(x, y, Tile.Void);
    }
}

function carveRect(grid: TileGrid, x: number, y: number, w: number, h: number, tile: Tile): void {
  for (let ty = y; ty < y + h; ty++) for (let tx = x; tx < x + w; tx++) grid.set(tx, ty, tile);
}

function carveCorridor(grid: TileGrid, a: Room, b: Room): void {
  const [first, second] = a.cellX < b.cellX || a.cellY < b.cellY ? [a, b] : [b, a];
  const horizontal = first.cellY === second.cellY;
  const centre = cellCentre({ x: first.cellX, y: first.cellY });

  if (horizontal) {
    const startX = first.x + first.w; // first's east wall column
    const endX = second.x - 1; // second's west wall column
    carveRect(grid, startX, centre.y - 1, endX - startX + 1, 3, Tile.Floor);
    first.doors.push(doorway(grid, startX, centre.y, 'east', second.id, true));
    second.doors.push(doorway(grid, endX, centre.y, 'west', first.id, true));
  } else {
    const startY = first.y + first.h;
    const endY = second.y - 1;
    carveRect(grid, centre.x - 1, startY, 3, endY - startY + 1, Tile.Floor);
    first.doors.push(doorway(grid, centre.x, startY, 'south', second.id, false));
    second.doors.push(doorway(grid, centre.x, endY, 'north', first.id, false));
  }
}

function doorway(
  grid: TileGrid,
  x: number,
  y: number,
  direction: Direction,
  leadsTo: number,
  vertical: boolean
): Doorway {
  const tiles = [-1, 0, 1].map((d) => (vertical ? { x, y: y + d } : { x: x + d, y }));
  for (const t of tiles) grid.set(t.x, t.y, Tile.Door);
  // The tile just inside each doorway must stay open: shape pruning can
  // leave it wall, narrowing the doorway to two tiles (wave 40 F7).
  const inside: Record<Direction, [number, number]> = {
    east: [-1, 0],
    west: [1, 0],
    south: [0, -1],
    north: [0, 1],
  };
  const [dx, dy] = inside[direction];
  for (const t of tiles) {
    const ix = t.x + dx;
    const iy = t.y + dy;
    const cur = grid.get(ix, iy);
    if (cur === Tile.Wall || cur === Tile.Void) grid.set(ix, iy, Tile.Floor);
  }
  return { tiles, direction, leadsTo };
}

/** Every void tile touching a walkable tile (8-neighbourhood) becomes wall. */
function addWalls(grid: TileGrid): void {
  for (let ty = 0; ty < grid.height; ty++) {
    for (let tx = 0; tx < grid.width; tx++) {
      if (grid.get(tx, ty) !== Tile.Void) continue;
      outer: for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (grid.isWalkable(tx + dx, ty + dy)) {
            grid.set(tx, ty, Tile.Wall);
            break outer;
          }
        }
      }
    }
  }
}

/**
 * Places iron enemy spawn gates along perimeter walls of combat rooms and arenas.
 * Enemies may emerge through the gate into the room, but the player cannot cross through.
 */
function placeEnemyGates(rng: Rng, grid: TileGrid, rooms: Room[]): void {
  for (const room of rooms) {
    if (room.kind !== 'combat' && room.kind !== 'arena' && room.kind !== 'colosseum') continue;
    if (room.w < 12 || room.h < 9) continue;
    if (!rng.chance(0.65)) continue;

    const usedDirs = new Set(room.doors.map((d) => d.direction));
    const directions = (['north', 'south', 'east', 'west'] as const).filter(
      (d) => !usedDirs.has(d)
    );
    if (directions.length === 0) continue;

    const validDirs: Array<{
      dir: Direction;
      gateTiles: Array<{ x: number; y: number }>;
      spawnX: number;
      spawnY: number;
    }> = [];

    for (const dir of directions) {
      if (dir === 'north' || dir === 'south') {
        const ty = dir === 'north' ? room.y - 1 : room.y + room.h;
        const inY = dir === 'north' ? room.y : room.y + room.h - 1;
        const outY = dir === 'north' ? room.y - 2 : room.y + room.h + 1;
        const midX = Math.floor(room.x + room.w / 2);
        const span = [midX - 1, midX, midX + 1];

        const valid = span.every(
          (tx) =>
            grid.inBounds(tx, ty) &&
            grid.get(tx, ty) === Tile.Wall &&
            grid.get(tx, inY) === Tile.Floor &&
            (!grid.inBounds(tx, outY) ||
              grid.get(tx, outY) === Tile.Void ||
              grid.get(tx, outY) === Tile.Wall)
        );
        if (valid) {
          validDirs.push({
            dir,
            gateTiles: span.map((tx) => ({ x: tx, y: ty })),
            // Spawn one tile inside the gate: an enemy never materialises
            // inside the portcullis itself, where its own shots would die.
            spawnX: (midX + 0.5) * TILE_SIZE,
            spawnY: (inY + 0.5) * TILE_SIZE,
          });
        }
      } else {
        const tx = dir === 'west' ? room.x - 1 : room.x + room.w;
        const inX = dir === 'west' ? room.x : room.x + room.w - 1;
        const outX = dir === 'west' ? room.x - 2 : room.x + room.w + 1;
        const midY = Math.floor(room.y + room.h / 2);
        const span = [midY - 1, midY, midY + 1];

        const valid = span.every(
          (ty) =>
            grid.inBounds(tx, ty) &&
            grid.get(tx, ty) === Tile.Wall &&
            grid.get(inX, ty) === Tile.Floor &&
            (!grid.inBounds(outX, ty) ||
              grid.get(outX, ty) === Tile.Void ||
              grid.get(outX, ty) === Tile.Wall)
        );
        if (valid) {
          validDirs.push({
            dir,
            gateTiles: span.map((ty) => ({ x: tx, y: ty })),
            // Spawn one tile inside the gate, off the portcullis itself.
            spawnX: (inX + 0.5) * TILE_SIZE,
            spawnY: (midY + 0.5) * TILE_SIZE,
          });
        }
      }
    }

    if (validDirs.length === 0) continue;
    const choice = rng.pick(validDirs);
    for (const tile of choice.gateTiles) {
      grid.set(tile.x, tile.y, Tile.Gate);
    }
    room.gates = room.gates ?? [];
    room.gates.push({
      tiles: choice.gateTiles,
      direction: choice.dir,
      spawnX: choice.spawnX,
      spawnY: choice.spawnY,
    });
  }
}

/** Breadth-first steps from cell 0 through the links. */
function cellDistances(count: number, links: Array<[number, number]>): number[] {
  const adjacency = Array.from({ length: count }, () => [] as number[]);
  for (const [a, b] of links) {
    adjacency[a].push(b);
    adjacency[b].push(a);
  }
  const distance = new Array<number>(count).fill(-1);
  distance[0] = 0;
  const queue = [0];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const next of adjacency[current]) {
      if (distance[next] !== -1) continue;
      distance[next] = distance[current] + 1;
      queue.push(next);
    }
  }
  return distance;
}

/**
 * Room 0 is the start; the boss takes the farthest room (a dead end when one
 * exists); treasure prefers another dead end; one other room becomes a shrine.
 */
function assignKinds(
  rng: Rng,
  cells: Cell[],
  distances: number[],
  links: Array<[number, number]>,
  finale: boolean,
  depth: number,
  spurIndex = -1
): RoomKind[] {
  const kinds = distances.map((): RoomKind => 'combat');
  const degree = distances.map(() => 0);
  for (const [a, b] of links) {
    degree[a]++;
    degree[b]++;
  }
  kinds[0] = 'start';
  const farthest = Math.max(...distances);
  // The spur may host the boss at the farthest tier (wave 47): excluding it
  // cost boss distance and sometimes boss-room dead-endedness; the vault
  // reserve below recomputes over whatever dead ends remain.
  const bossCandidates = distances
    .map((d, i) => i)
    .filter((i) => i !== 0 && distances[i] === farthest);
  // Never leave a floor without a guardian: if distance ties produce nothing
  // (a one-cell or degenerate layout), fall back to the most remote room.
  // Accepted residual (wave 48): when no farthest-tier cell is a dead end, a
  // farthest-tier through-room hosts the boss (2/400 floors at d16, 0 elsewhere).
  let boss = bossCandidates.find((i) => degree[i] === 1) ?? bossCandidates[0];
  if (boss === undefined) {
    const pool = distances.map((_, i) => i).filter((i) => i !== 0 && i !== spurIndex);
    boss = (pool.length > 0 ? pool : distances.map((_, i) => i).filter((i) => i !== 0)).sort(
      (a, b) => (distances[b] ?? -1) - (distances[a] ?? -1) || degree[a] - degree[b] || b - a
    )[0];
  }
  if (boss !== undefined) kinds[boss] = 'boss';
  if (finale) return kinds;

  const free = (): number[] => kinds.map((k, i) => i).filter((i) => kinds[i] === 'combat');
  const deadEnds = (): number[] => free().filter((i) => degree[i] === 1);
  // Reserve the farthest spare dead end for the secret vault (depth >= 1)
  // BEFORE any other kind pick, so nothing can eat the vault's host room.
  // Expandability (2x2 growth) of each cell, shared by the vault reserve
  // tie-break below and the colosseum pick.
  const occupiedCells = new Set(cells.map(cellKey));
  const corridorCells = new Set<number>();
  for (const [a, b] of links) {
    const ca = cells[a];
    const cb = cells[b];
    const [f, s] = ca.x < cb.x || ca.y < cb.y ? [ca, cb] : [cb, ca];
    if (f.y === s.y) {
      const [lo, hi] = f.x < s.x ? [f.x, s.x] : [s.x, f.x];
      for (let x = lo; x <= hi; x++) corridorCells.add(cellKey({ x, y: f.y }));
    } else {
      const [lo, hi] = f.y < s.y ? [f.y, s.y] : [s.y, f.y];
      for (let y = lo; y <= hi; y++) corridorCells.add(cellKey({ x: f.x, y }));
    }
  }
  const canExpand = (idx: number): boolean => {
    const { x: cx, y: cy } = cells[idx];
    for (const [dx, dy] of [
      [0, 0],
      [-1, 0],
      [0, -1],
      [-1, -1],
    ] as const) {
      const bx = cx + dx;
      const by = cy + dy;
      if (bx < 0 || by < 0 || bx + 1 >= GRID_W || by + 1 >= GRID_H) continue;
      const block = [
        { x: bx, y: by },
        { x: bx + 1, y: by },
        { x: bx, y: by + 1 },
        { x: bx + 1, y: by + 1 },
      ];
      if (
        !block.some(
          (c) =>
            (c.x !== cx || c.y !== cy) &&
            (occupiedCells.has(cellKey(c)) || corridorCells.has(cellKey(c)))
        )
      )
        return true;
    }
    return false;
  };
  let reservedDead = -1;
  if (depth >= 1) {
    const rest = deadEnds();
    if (rest.length > 0) {
      // At equal distance, spare the expandable dead ends for the colosseum:
      // the vault takes a non-expandable cell first (wave 50).
      reservedDead = [...rest].sort(
        (a, b) =>
          (distances[b] ?? 0) - (distances[a] ?? 0) ||
          Number(canExpand(a)) - Number(canExpand(b)) ||
          Number(b === spurIndex) - Number(a === spurIndex) ||
          b - a
      )[0];
    }
  }
  const freeExcl = (): number[] => free().filter((i) => i !== reservedDead);
  const deadExcl = (): number[] => deadEnds().filter((i) => i !== reservedDead);

  // The colosseum picks FIRST among the optional kinds: it is a deliberate
  // detour fight, so it claims a spare dead end before treasure, shrine or
  // arena can consume the pool and leave it on the through-route. Cells
  // shared by two rooms are excluded as a guard: two rooms on one cell would
  // trigger two encounters at once. Like the arena, it is withheld from the
  // opening floor: six-plus waves before a new walker has learned a second
  // stance or met a boss turns the teaching floor into an endurance slog.
  if (depth >= 1 && free().length >= 3) {
    // A shared cell would trigger two encounters at once; keep this guard
    // even though the current layouts emit unique cells.
    const cellSeen = new Set<number>();
    const firstOccurrence = new Set<number>();
    cells.forEach((c, i) => {
      const key = cellKey(c);
      if (!cellSeen.has(key)) {
        cellSeen.add(key);
        firstOccurrence.add(i);
      }
    });
    const pool = (deadExcl().length > 0 ? deadExcl() : freeExcl()).filter((i) =>
      firstOccurrence.has(i)
    );
    const eligible = pool.filter(canExpand);
    // Dead-pool only by design: expansion-eligible through-rooms exist on
    // unexpanded floors but are deliberately not used — the colosseum stays
    // a detour (wave 48 lock-in; through == 0 measured).
    if (pool.length > 0) kinds[rng.pick(eligible.length > 0 ? eligible : pool)] = 'colosseum';
  }

  // Mid-floor boss episode: one big arena holding a single echo guardian.
  // Picked right after the colosseum so it can still claim a detour dead
  // end; it keeps at least one non-reserve combat room standing.
  if (depth >= 2 && freeExcl().length >= 2 && rng.chance(0.65)) {
    const pool = deadExcl().length > 0 ? deadExcl() : freeExcl();
    if (pool.length > 0) kinds[rng.pick(pool)] = 'arena';
  }

  const treasurePool = deadEnds().filter((i) => i !== reservedDead);
  const treasureFallback = free().filter((i) => i !== reservedDead);
  kinds[
    treasurePool.length > 0
      ? rng.pick(treasurePool)
      : treasureFallback.length > 0
        ? rng.pick(treasureFallback)
        : rng.pick(free())
  ] = 'treasure';

  if (free().length > 2) {
    const mid = freeExcl().filter((i) => distances[i] >= 2 && distances[i] <= farthest - 1);
    const pool = mid.length > 0 ? mid : freeExcl();
    if (pool.length > 0) kinds[rng.pick(pool)] = 'shrine';
  }

  // A safe memory archive: lore instead of a fight.
  if (freeExcl().length >= 2 && rng.chance(0.5)) {
    const pool = deadExcl().length > 0 ? deadExcl() : freeExcl();
    if (pool.length > 0) kinds[rng.pick(pool)] = 'library';
  }
  return kinds;
}

/** Interior obstacles. They avoid the centre cross and the ring next to walls. */
function furnish(rng: Rng, grid: TileGrid, room: Room): void {
  const centre = cellCentre({ x: room.cellX, y: room.cellY });

  // Start rooms and arenas get real architecture: isolated pillars that frame
  // the space without touching doors, the centre line or each other.
  if (room.kind === 'start' || room.kind === 'boss' || room.kind === 'arena') {
    const inset = room.kind === 'start' ? 2 : 4;
    const spots: Array<[number, number]> = [
      [room.x + inset, room.y + inset],
      [room.x + room.w - inset - 1, room.y + inset],
      [room.x + inset, room.y + room.h - inset - 1],
      [room.x + room.w - inset - 1, room.y + room.h - inset - 1],
    ];
    const nearDoorOrGate = (tx: number, ty: number, clearance: number): boolean => {
      for (const door of room.doors)
        for (const tile of door.tiles)
          if (Math.abs(tx - tile.x) + Math.abs(ty - tile.y) < clearance) return true;
      for (const gate of room.gates ?? [])
        for (const tile of gate.tiles)
          if (Math.abs(tx - tile.x) + Math.abs(ty - tile.y) < clearance) return true;
      return false;
    };
    const isolated = (tx: number, ty: number): boolean => {
      if (grid.get(tx, ty) !== Tile.Floor) return false;
      if (Math.abs(tx - centre.x) <= 2 && Math.abs(ty - centre.y) <= 2) return false;
      if (nearDoorOrGate(tx, ty, 4)) return false;
      for (let oy = -1; oy <= 1; oy++)
        for (let ox = -1; ox <= 1; ox++)
          if ((ox !== 0 || oy !== 0) && grid.get(tx + ox, ty + oy) === Tile.Wall) return false;
      return true;
    };
    let placed = 0;
    const limit = room.kind === 'start' ? 2 : 4;
    for (const [tx, ty] of spots) {
      if (placed >= limit) break;
      if (!isolated(tx, ty)) continue;
      grid.set(tx, ty, Tile.Wall);
      placed++;
    }
    return;
  }
  if (room.w < 10 || room.h < 8) return;
  const nearDoorOrGate = (tx: number, ty: number): boolean => {
    for (const door of room.doors)
      for (const tile of door.tiles)
        if (Math.abs(tx - tile.x) + Math.abs(ty - tile.y) < 3) return true;
    for (const gate of room.gates ?? [])
      for (const tile of gate.tiles)
        if (Math.abs(tx - tile.x) + Math.abs(ty - tile.y) < 3) return true;
    return false;
  };
  const blocked = (tx: number, ty: number): boolean =>
    Math.abs(tx - centre.x) <= 1 ||
    Math.abs(ty - centre.y) <= 1 ||
    tx < room.x + 2 ||
    ty < room.y + 2 ||
    tx > room.x + room.w - 3 ||
    ty > room.y + room.h - 3 ||
    nearDoorOrGate(tx, ty);
  const pillar = (tx: number, ty: number, size: number): void => {
    for (let y = ty; y < ty + size; y++)
      for (let x = tx; x < tx + size; x++) if (blocked(x, y)) return;
    carveRect(grid, tx, ty, size, size, Tile.Wall);
  };

  const layout = rng.pick([
    'pillars',
    'scatter',
    'open',
    'colonnade',
    'alcoves',
    'chicane',
    'ring',
  ] as const);
  // Big multi-wave chambers (area >= 200, up to 4 waves) never roll open:
  // crossing that much bare floor under tracking volleys is exposure without
  // counterplay. Small boxing rings keep the open variety.
  const resolved = layout === 'open' && room.w * room.h >= 200 ? 'scatter' : layout;
  if (resolved === 'pillars') {
    const ox = Math.max(room.x + 2, centre.x - 5);
    const oy = Math.max(room.y + 2, centre.y - 4);
    pillar(ox, oy, 2);
    pillar(centre.x + 3, oy, 2);
    pillar(ox, centre.y + 2, 2);
    pillar(centre.x + 3, centre.y + 2, 2);
  } else if (resolved === 'colonnade') {
    // Two rows of columns flank the central aisle: a lane to kite along, cover to duck behind.
    for (const dx of [-4, -2, 2, 4])
      for (const dy of [-2, 2]) pillar(centre.x + dx, centre.y + dy, 1);
  } else if (resolved === 'chicane') {
    // Two offset walls on opposite sides force an S-shaped route; the centre lanes stay open.
    for (const dy of [2, 3]) {
      pillar(centre.x - 4, centre.y - dy, 1);
      pillar(centre.x + 4, centre.y + dy, 1);
    }
  } else if (resolved === 'scatter') {
    for (let i = 0; i < 5; i++) {
      pillar(rng.int(room.x + 2, room.x + room.w - 3), rng.int(room.y + 2, room.y + room.h - 3), 1);
    }
  } else if (resolved === 'alcoves') {
    // Two broad shoulders of stone: cover on the flanks, open in the middle.
    pillar(room.x + 2, centre.y - 4, 2);
    pillar(room.x + room.w - 4, centre.y + 2, 2);
  } else if (resolved === 'ring') {
    // A broken ring: four cardinal gaps keep the fight mobile.
    for (let i = 0; i < 8; i++) {
      if (i % 2 === 0) continue;
      const a = (i / 8) * Math.PI * 2;
      pillar(Math.round(centre.x + Math.cos(a) * 4), Math.round(centre.y + Math.sin(a) * 4), 1);
    }
  }

  // Backstop: fixed-offset layouts can all whiff their blocked() checks, so a
  // big chamber could still end up bare. Guarantee at least three stones,
  // counting what actually landed since pillar() silently skips blocked spots.
  if (room.w * room.h >= 200) {
    const countWalls = (): number => {
      let walls = 0;
      for (let y = room.y + 1; y < room.y + room.h - 1; y++)
        for (let x = room.x + 1; x < room.x + room.w - 1; x++)
          if (grid.get(x, y) === Tile.Wall) walls++;
      return walls;
    };
    if (countWalls() < 3) {
      for (let i = 0; i < 40 && countWalls() < 3; i++) {
        pillar(
          rng.int(room.x + 2, room.x + room.w - 3),
          rng.int(room.y + 2, room.y + room.h - 3),
          1
        );
      }
    }
  }

  // Colosseums are six times a grand hall: the fixed offsets above leave a
  // vast empty middle, so scatter extra cover scaled to the chamber area.
  if (room.w * room.h > 600) {
    const extra = Math.min(8, Math.floor((room.w * room.h) / 220));
    for (let i = 0; i < extra; i++) {
      pillar(
        rng.int(room.x + 3, room.x + room.w - 5),
        rng.int(room.y + 3, room.y + room.h - 5),
        rng.chance(0.35) ? 2 : 1
      );
    }
  }

  // Prune any floor tiles trapped by pillars that can no longer reach the room centre
  const startX = Math.floor(centre.x);
  const startY = Math.floor(centre.y);
  if (grid.isWalkable(startX, startY)) {
    const seen = new Set<number>([grid.index(startX, startY)]);
    const stack: Array<[number, number]> = [[startX, startY]];
    while (stack.length > 0) {
      const [x, y] = stack.pop()!;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < room.x || ny < room.y || nx >= room.x + room.w || ny >= room.y + room.h) continue;
        const index = grid.index(nx, ny);
        if (!grid.isWalkable(nx, ny) || seen.has(index)) continue;
        seen.add(index);
        stack.push([nx, ny]);
      }
    }
    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) {
        if (grid.get(x, y) === Tile.Floor && !seen.has(grid.index(x, y))) {
          grid.set(x, y, Tile.Wall);
        }
      }
    }
  }
}

function decorate(rng: Rng, grid: TileGrid, rooms: Room[]): void {
  for (let i = 0; i < grid.tiles.length; i++) {
    if ((grid.tiles[i] as Tile) !== Tile.Floor) continue;
    const roll = rng.next();
    if (roll < 0.05) grid.deco[i] = Deco.Crack;
    else if (roll < 0.08) grid.deco[i] = Deco.Rubble;
    else if (roll < 0.12) grid.deco[i] = Deco.Moss;
    else if (roll < 0.13) grid.deco[i] = Deco.Glyph;
  }
  // Grand chambers and arenas receive runic warding rings around their center
  for (const r of rooms) {
    if (r.w * r.h >= 180 || r.kind === 'boss' || r.kind === 'arena') {
      const centre = cellCentre({ x: r.cellX, y: r.cellY });
      const offsets = [
        [-2, 0],
        [2, 0],
        [0, -2],
        [0, 2],
        [-3, -2],
        [3, -2],
        [-3, 2],
        [3, 2],
      ];
      for (const [dx, dy] of offsets) {
        const tx = centre.x + dx;
        const ty = centre.y + dy;
        if (
          grid.inBounds(tx, ty) &&
          grid.get(tx, ty) === Tile.Floor &&
          (grid.deco[grid.index(tx, ty)] as Deco) === Deco.None
        ) {
          if (rng.chance(0.75)) grid.deco[grid.index(tx, ty)] = Deco.Glyph;
        }
      }
    }
  }
}

export function roomCentrePx(room: Room): { x: number; y: number } {
  const centre = cellCentre({ x: room.cellX, y: room.cellY });
  return { x: (centre.x + 0.5) * TILE_SIZE, y: (centre.y + 0.5) * TILE_SIZE };
}

/** The room whose interior contains the pixel, or undefined in corridors. */
export function roomAt(floor: FloorMap, px: number, py: number): Room | undefined {
  const tx = Math.floor(px / TILE_SIZE);
  const ty = Math.floor(py / TILE_SIZE);
  return floor.rooms.find((r) => tx >= r.x && ty >= r.y && tx < r.x + r.w && ty < r.y + r.h);
}
