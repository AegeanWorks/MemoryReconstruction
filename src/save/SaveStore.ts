/**
 * Persistent state in localStorage.
 *
 * - Meta progress survives every run: memory fragments recovered, records
 *   and settings. Fragments are kept even when a run ends in death; that is
 *   the game's long-term progression.
 * - The run snapshot is written at the start of each floor, so "Continue"
 *   resumes at that floor's entrance.
 *
 * Storage can be missing (private mode) or full; every access is guarded and
 * the game keeps working without persistence.
 */
import { z } from 'zod';
import { REFORGE_MAX, equipmentExists } from '../sim/equipment';
import {
  CAIRN_MAX,
  DASH_TRAINING_COSTS,
  RESTORATIONS,
  checkpointForDepth,
  echoesEarned,
} from '../sim/hub';
import { allEnemyIds, MEMORY_FRAGMENTS, memoriesProgress } from '../sim/content';
import { evaluateFeats, scoreRun } from '../sim/feats';
import { MAX_TRUST, QUESTS, bountyChoiceIndex, trustRecord } from '../sim/quests';
import { MODIFIER_DEFS, carriedRelicIds, restoreRun, type RunState } from '../sim/run';

const META_KEY = 'memory-reconstruction.meta.v1'; // aikit:allow-secret
const RUN_KEY = 'memory-reconstruction.run.v1';

const DEFAULT_SETTINGS = {
  masterVolume: 0.8,
  musicVolume: 0.5,
  sfxVolume: 0.8,
  screenShake: true,
  difficulty: 'normal' as const,
  damageNumbers: true,
  autoPause: true,
  screenFlash: true,
};

/** True when the player asked their operating system to reduce motion. */
function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * First-run settings. A player who asked their OS to reduce motion starts with the camera
 * shake and hurt flash already off, and can turn either back on in Settings. A stored save
 * always wins, so nobody's existing choice changes.
 */
export function defaultSettings(): Settings {
  const calm = prefersReducedMotion();
  return { ...DEFAULT_SETTINGS, screenShake: !calm, screenFlash: !calm };
}

const SettingsSchema = z.object({
  masterVolume: z.number().min(0).max(1).default(DEFAULT_SETTINGS.masterVolume),
  musicVolume: z.number().min(0).max(1).default(DEFAULT_SETTINGS.musicVolume),
  sfxVolume: z.number().min(0).max(1).default(DEFAULT_SETTINGS.sfxVolume),
  // Lazy defaults, so a save that predates these fields still picks up the OS motion preference.
  screenShake: z.boolean().default(() => defaultSettings().screenShake),
  difficulty: z.enum(['story', 'normal', 'nightmare']).default('normal'),
  damageNumbers: z.boolean().default(true),
  autoPause: z.boolean().default(true),
  screenFlash: z.boolean().default(() => defaultSettings().screenFlash),
});

const QuestSchema = z.object({
  accepted: z.array(z.string()).default([]),
  claimed: z.array(z.string()).default([]),
  acceptedAt: z.record(z.string(), z.number().int().min(0)).default({}),
});

const BountySchema = z.object({
  key: z.string().default(''),
  kills: z.number().int().min(0).default(0),
  claimed: z.boolean().default(false),
  choice: z.number().int().min(0).max(2).default(0),
});

const DailySchema = z.object({
  best: z.record(z.string(), z.number().int().min(0)).default({}),
  streak: z.number().int().min(0).default(0),
  bestStreak: z.number().int().min(0).default(0),
  lastKey: z.string().default(''),
});

/** The meta version this build can read and write. */
export const META_VERSION = 1;

const MetaSchema = z.object({
  version: z.literal(META_VERSION),
  fragments: z.array(z.string()),
  runs: z.number().int().min(0),
  victories: z.number().int().min(0),
  bestDepth: z.number().int().min(0),
  // Added with the Sanctuary hub; defaults keep pre-hub saves loading.
  echoes: z.number().int().min(0).default(0),
  restorations: z.record(z.string(), z.number().int().min(0)).default({}),
  checkpoint: z.number().int().min(0).default(0),
  /** The quest pinned to the HUD tracker, if any. */
  trackedQuest: z.string().nullable().default(null),
  /** Lifetime kills, used by NPC quests. */
  kills: z.number().int().min(0).default(0),
  bossKills: z.number().int().min(0).default(0),
  eliteKills: z.number().int().min(0).default(0),
  startingWeapon: z.enum(['sword', 'spear', 'greatsword']).default('sword'),
  /** Permanent dash-reach tiers bought at the Training Yard (0..2). */
  dashReach: z.number().int().min(0).max(DASH_TRAINING_COSTS.length).default(0),
  boon: z.enum(['vitality', 'edge', 'flow']).nullable().default(null),
  /** Next-run contract stamps per quest id (settled runs at commitment). */
  contractRuns: z.record(z.string(), z.number().int().min(0)).default({}),
  /** Raw quest progress baseline per quest id at contract commitment. */
  contractBaseline: z.record(z.string(), z.number().int().min(0)).default({}),
  /** Resident whose favour is held for the next expedition, if any. */
  favour: z.string().nullable().default(null),
  /** Playstyle aspect chosen at the Shrine. */
  aspect: z.enum(['none', 'ember', 'tide', 'stone']).default('none'),
  /** The prologue story has played; do not auto-show it again. */
  seenTutorial: z.boolean().default(false),
  /** Permanent starting relics earned from quests (equipment def ids). */
  vault: z.array(z.string()).default([]),
  /** Enemy def ids recorded in the Bestiary. */
  bestiary: z.array(z.string()).default([]),
  /** Lifetime defeats per enemy def id, shown in the Bestiary. */
  bestiaryKills: z.record(z.string(), z.number().int().min(0)).default({}),
  /** The one-time reward for recording every species in the Bestiary. */
  codexReward: z.boolean().default(false),
  /** Relic attuned at the Reliquary, equipped first when an expedition starts. */
  attunedRelic: z.string().nullable().default(null),
  /** Shard offerings banked at the Cairn, consumed by the next expedition. */
  offerings: z.number().int().min(0).max(CAIRN_MAX).default(0),
  /** Permanent reforge ranks per vault relic id. */
  relicRanks: z.record(z.string(), z.number().int().min(0).max(REFORGE_MAX)).default({}),
  quests: QuestSchema.default({ accepted: [], claimed: [], acceptedAt: {} }),
  /** Long-term NPC relationships, 0-3 hearts each (see trustLevel). */
  trust: z.record(z.string(), z.number().int().min(0).max(MAX_TRUST)).default({}),
  /** NPC ids whose full-trust parting gift has already been given. */
  trustGifted: z.array(z.string()).default([]),
  /** NPC ids whose specific-relic request has been answered. */
  relicRequests: z.array(z.string()).default([]),
  /** NPC ids whose second relic commission has been answered. */
  relicRequests2: z.array(z.string()).default([]),
  /** Masterwork tier per structure id (0 or 1), past max restoration. */
  masterwork: z.record(z.string(), z.number().int().min(0).max(1)).default({}),
  /** Daily bounty progress; keyed so a new day starts clean. */
  dailyBounty: BountySchema.default({ key: '', kills: 0, claimed: false, choice: 0 }),
  /** Weekly contract progress; keyed so a new ISO week starts clean. */
  weeklyBounty: BountySchema.default({ key: '', kills: 0, claimed: false, choice: 0 }),
  /** Settlement-evaluated mastery ladder; idempotent set union per run. */
  feats: z.array(z.string()).default([]),
  /** Run id of the last settled expedition; re-settling the same snapshot is a no-op. */
  lastSettledRunId: z.string().nullable().default(null),
  /** Best transparent run score across all settlements. */
  bestScore: z.number().int().min(0).default(0),
  /** Best score per difficulty; the pooled bestScore stays the cross-difficulty max. */
  bestScoreByDifficulty: z
    .object({
      story: z.number().int().min(0).default(0),
      normal: z.number().int().min(0).default(0),
      nightmare: z.number().int().min(0).default(0),
    })
    .default({ story: 0, normal: 0, nightmare: 0 }),
  /** Best flow streak ever held (career combo, cyberpulse ADR-012). */
  bestResonance: z.number().int().min(0).default(0),
  /** Last settled expedition, for the hub's unfinished-business reminder. */
  lastRun: z
    .object({
      depth: z.number().int().min(0),
      score: z.number().int().min(0),
      won: z.boolean(),
      feats: z.array(z.string()),
      difficulty: z.enum(['story', 'normal', 'nightmare']).optional(),
    })
    .nullable()
    .default(null),
  /**
   * Past expeditions, newest last, capped (cyberpunk ADR-012/030/035):
   * a hall-of-fame ledger and the groundwork for replaying past seeds.
   */
  runHistory: z
    .array(
      z.object({
        depth: z.number().int().min(0),
        score: z.number().int().min(0),
        won: z.boolean(),
        date: z.string(),
        seed: z.number().int().min(0).optional(),
        difficulty: z.enum(['story', 'normal', 'nightmare']).optional(),
      })
    )
    .default([]),
  /** Daily-descent retention: best score per day plus streak tracking. */
  daily: DailySchema.default({ best: {}, streak: 0, bestStreak: 0, lastKey: '' }),
  settings: SettingsSchema.default(() => defaultSettings()),
});

export type Settings = z.infer<typeof SettingsSchema>;
export type Meta = z.infer<typeof MetaSchema>;

export function defaultMeta(): Meta {
  return {
    version: 1,
    fragments: [],
    runs: 0,
    victories: 0,
    bestDepth: 0,
    echoes: 0,
    restorations: {},
    checkpoint: 0,
    trackedQuest: null,
    kills: 0,
    bossKills: 0,
    eliteKills: 0,
    startingWeapon: 'sword',
    dashReach: 0,
    boon: null,
    contractRuns: {},
    contractBaseline: {},
    favour: null,
    aspect: 'none',
    seenTutorial: false,
    feats: [],
    lastSettledRunId: null,
    bestScore: 0,
    bestScoreByDifficulty: { story: 0, normal: 0, nightmare: 0 },
    bestResonance: 0,
    lastRun: null,
    runHistory: [],
    daily: { best: {}, streak: 0, bestStreak: 0, lastKey: '' },
    trust: {},
    trustGifted: [],
    relicRequests: [],
    relicRequests2: [],
    masterwork: {},
    dailyBounty: { key: '', kills: 0, claimed: false, choice: 0 },
    weeklyBounty: { key: '', kills: 0, claimed: false, choice: 0 },
    vault: [],
    bestiary: [],
    bestiaryKills: {},
    codexReward: false,
    attunedRelic: null,
    offerings: 0,
    relicRanks: {},
    quests: { accepted: [], claimed: [], acceptedAt: {} },
    settings: defaultSettings(),
  };
}

/** The subset of Storage the store needs; tests pass an in-memory map. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function browserStorage(): KeyValueStore | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}

/** Save slots a browser keeps; each holds its own progress and its own expedition. */
export const SLOT_COUNT = 3;
/** Marks an exported save file; import refuses anything without it. */
export const SAVE_FORMAT = 'memory-reconstruction-save';
const SAVE_FILE_VERSION = 1;
const INDEX_KEY = 'memory-reconstruction.slots.v1'; // aikit:allow-secret -- localStorage key name, not a credential
/** Settings belong to the player and the device, not to a playthrough, so every slot shares them. */
const SETTINGS_KEY = 'memory-reconstruction.settings.v1'; // aikit:allow-secret -- localStorage key name, not a credential
const slotMetaKey = (slot: number): string => `memory-reconstruction.slot${slot}.meta.v1`;
const slotRunKey = (slot: number): string => `memory-reconstruction.slot${slot}.run.v1`;

const IndexSchema = z.object({
  version: z.literal(1),
  active: z.number().int().min(1).max(SLOT_COUNT),
  savedAt: z.record(z.string(), z.string()).default({}),
});
type SlotIndex = z.infer<typeof IndexSchema>;

/** What the Saves screen shows for one slot. */
export interface SlotSummary {
  slot: number;
  empty: boolean;
  active: boolean;
  /** ISO time of the last write, or '' when unknown (a save moved in from before slots). */
  savedAt: string;
  echoes: number;
  runs: number;
  bestDepth: number;
  /** Sum of restoration levels across the Sanctuary. */
  restorations: number;
  fragments: number;
  hasRun: boolean;
  /** Written by a newer build: play/export are refused for this slot. */
  newerVersion?: boolean;
}

export type ImportResult = { ok: true } | { ok: false; reason: string };

const isSlot = (slot: number): boolean => Number.isInteger(slot) && slot >= 1 && slot <= SLOT_COUNT;

export class SaveStore {
  /** Told about every save write: true when it was stored, false when storage refused it. */
  onWrite: ((ok: boolean) => void) | undefined;
  private opened: SlotIndex | undefined;
  /** Slots whose meta was written by a newer build: never recover or overwrite them. */
  private readonly newerMetaSlots = new Set<number>();

  constructor(
    private readonly storage: KeyValueStore | undefined = browserStorage(),
    private readonly now: () => Date = () => new Date()
  ) {}

  /** Opened on first use, not at construction, so whatever storage holds by then is migrated. */
  private get index(): SlotIndex {
    this.opened ??= this.openIndex();
    return this.opened;
  }

  get activeSlot(): number {
    return this.index.active;
  }

  private readRaw(key: string): string | undefined {
    try {
      return this.storage?.getItem(key) ?? undefined;
    } catch {
      return undefined;
    }
  }

  private read(key: string): unknown {
    const raw = this.readRaw(key);
    if (!raw) return undefined;
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      return undefined;
    }
  }

  private writeRaw(key: string, value: string): boolean {
    if (!this.storage) return false;
    try {
      this.storage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  private remove(key: string): void {
    try {
      this.storage?.removeItem(key);
    } catch {
      // Nothing to remove when storage is unavailable.
    }
  }

  /**
   * Reads the slot index, or builds it. Before slots there was one save under the legacy keys; it is
   * copied into slot 1 byte for byte (so field-wise recovery still applies) and never deleted, which
   * keeps it as a backup. The index is written last: a crash before that just repeats the copy.
   */
  private openIndex(): SlotIndex {
    const parsed = IndexSchema.safeParse(this.read(INDEX_KEY));
    if (parsed.success) return parsed.data;
    // Salvage individually-valid fields instead of silently switching slots.
    const index: SlotIndex = { version: 1, active: 1, savedAt: {} };
    try {
      const rawObj = JSON.parse(this.readRaw(INDEX_KEY) ?? 'null') as Record<
        string,
        unknown
      > | null;
      if (rawObj && typeof rawObj === 'object') {
        if (isSlot(rawObj.active as number)) index.active = rawObj.active as number;
        const savedAt = rawObj.savedAt;
        if (savedAt && typeof savedAt === 'object' && !Array.isArray(savedAt)) {
          for (const [slot, when] of Object.entries(savedAt as Record<string, unknown>)) {
            if (isSlot(Number(slot)) && typeof when === 'string') index.savedAt[slot] = when;
          }
        }
      }
    } catch {
      /* unreadable index: defaults above stand */
    }
    // Copy each legacy half independently; the index is written only after
    // every needed copy succeeded, so a crash cannot strand half a career.
    let copiesOk = true;
    const legacyMeta = this.readRaw(META_KEY);
    if (legacyMeta !== undefined && this.readRaw(slotMetaKey(1)) === undefined)
      copiesOk = this.writeRaw(slotMetaKey(1), legacyMeta) && copiesOk;
    const legacyRun = this.readRaw(RUN_KEY);
    if (legacyRun !== undefined && this.readRaw(slotRunKey(1)) === undefined)
      copiesOk = this.writeRaw(slotRunKey(1), legacyRun) && copiesOk;
    if (legacyMeta !== undefined || legacyRun !== undefined) index.savedAt['1'] = '';
    if (copiesOk) this.writeRaw(INDEX_KEY, JSON.stringify(index));
    return index;
  }

  private stamp(slot: number, ok: boolean): boolean {
    if (ok) {
      this.index.savedAt[String(slot)] = this.now().toISOString();
      this.writeRaw(INDEX_KEY, JSON.stringify(this.index));
    }
    this.onWrite?.(ok);
    return ok;
  }

  private sharedSettings(): Settings | undefined {
    const parsed = SettingsSchema.safeParse(this.read(SETTINGS_KEY));
    return parsed.success ? parsed.data : undefined;
  }

  private parseMeta(raw: unknown, slot: number): Meta {
    // Import and run restore already refuse a newer version. The meta path used to field-wise
    // recover it into v1, so the next write silently downgraded the marker and lost unknown fields.
    if (raw && typeof raw === 'object') {
      const version = (raw as { version?: unknown }).version;
      if (typeof version === 'number' && version > META_VERSION) {
        this.newerMetaSlots.add(slot);
        return defaultMeta();
      }
    }
    const parsed = MetaSchema.safeParse(raw);
    // Records are validated whole, so one bad value would otherwise reset all
    // of it; repair each entry on every path instead.
    return parsed.success
      ? dropPhantomRelics({
          ...parsed.data,
          fragments: fragmentList(parsed.data.fragments),
          bestiary: stringList(parsed.data.bestiary),
          feats: stringList(parsed.data.feats),
          trustGifted: stringList(parsed.data.trustGifted),
          relicRequests: stringList(parsed.data.relicRequests),
          relicRequests2: stringList(parsed.data.relicRequests2),
          // Weekly choice 2 is out of range for two roads: normalize to standard.
          weeklyBounty: {
            ...parsed.data.weeklyBounty,
            choice: bountyChoiceIndex(parsed.data.weeklyBounty.choice, 2),
          },
          masterwork: masterworkRecord(parsed.data.masterwork),
          trust: trustRecord(parsed.data.trust),
          restorations: restorationRecord(parsed.data.restorations),
          bestiaryKills: bestiaryKillRecord(parsed.data.bestiaryKills),
          quests: {
            ...parsed.data.quests,
            acceptedAt: questTimeRecord(parsed.data.quests.acceptedAt),
          },
          daily: {
            ...parsed.data.daily,
            best: repairRecord(parsed.data.daily.best, () => true, whole),
          },
        })
      : recoverMeta(raw);
  }

  loadMeta(slot = this.activeSlot): Meta {
    const meta = this.parseMeta(this.read(slotMetaKey(slot)), slot);
    const settings = this.sharedSettings();
    return settings ? { ...meta, settings } : meta;
  }

  saveMeta(meta: Meta): boolean {
    const slot = this.activeSlot;
    if (this.newerMetaSlots.has(slot)) return false;
    const ok =
      this.writeRaw(slotMetaKey(slot), JSON.stringify(meta)) &&
      this.writeRaw(SETTINGS_KEY, JSON.stringify(meta.settings));
    return this.stamp(slot, ok);
  }

  loadRun(slot = this.activeSlot): RunState | undefined {
    return restoreRun(this.read(slotRunKey(slot)));
  }

  hasRun(slot = this.activeSlot): boolean {
    return this.loadRun(slot) !== undefined;
  }

  saveRun(run: RunState): boolean {
    const slot = this.activeSlot;
    if (this.isNewerSlot(slot)) return false;
    return this.stamp(slot, this.writeRaw(slotRunKey(slot), JSON.stringify(run)));
  }

  /** True when the slot's stored meta was written by a newer build. */
  isNewerSlot(slot: number): boolean {
    if (this.newerMetaSlots.has(slot)) return true;
    const raw = this.readRaw(slotMetaKey(slot));
    if (raw === undefined) return false;
    try {
      const version = (JSON.parse(raw) as { version?: unknown }).version;
      return typeof version === 'number' && version > META_VERSION;
    } catch {
      return false;
    }
  }

  clearRun(): void {
    this.remove(slotRunKey(this.activeSlot));
  }

  /** Makes `slot` the one every load and save uses; out-of-range numbers are ignored. */
  selectSlot(slot: number): void {
    if (!isSlot(slot)) return;
    if (this.isNewerSlot(slot)) return;
    this.index.active = slot;
    this.writeRaw(INDEX_KEY, JSON.stringify(this.index));
  }

  listSlots(): SlotSummary[] {
    return Array.from({ length: SLOT_COUNT }, (_, i) => {
      const slot = i + 1;
      const empty = this.readRaw(slotMetaKey(slot)) === undefined;
      const meta = empty ? defaultMeta() : this.loadMeta(slot);
      return {
        slot,
        empty,
        active: slot === this.activeSlot,
        savedAt: this.index.savedAt[String(slot)] ?? '',
        echoes: meta.echoes,
        runs: meta.runs,
        bestDepth: meta.bestDepth,
        restorations: Object.values(meta.restorations).reduce((sum, level) => sum + level, 0),
        fragments: memoriesProgress(meta.fragments).fragments,
        // The run key is read directly by loadRun(), so report it even when the
        // career is gone: an orphaned expedition is still playable from the
        // title screen and must not be described as an empty slot.
        hasRun: this.hasRun(slot),
        newerVersion: this.isNewerSlot(slot),
      };
    });
  }

  /** Empties a slot; the shared settings and the legacy backup stay. */
  deleteSlot(slot: number): boolean {
    if (!isSlot(slot) || this.isNewerSlot(slot)) return false;
    this.remove(slotMetaKey(slot));
    this.remove(slotRunKey(slot));
    delete this.index.savedAt[String(slot)];
    this.writeRaw(INDEX_KEY, JSON.stringify(this.index));
    return true;
  }

  /** The slot as a save file, or undefined for an empty slot. */
  exportSlot(slot: number): string | undefined {
    if (!isSlot(slot)) return undefined;
    // Never fabricate a fresh v1 career over a newer build's slot.
    if (this.isNewerSlot(slot)) return undefined;
    // A run key that fails to restore must refuse the export, not silently
    // omit the expedition from the backup.
    if (this.readRaw(slotRunKey(slot)) !== undefined && this.loadRun(slot) === undefined)
      return undefined;
    // A slot whose career vanished can still hold a playable expedition;
    // that run must be exportable instead of being trapped in this browser.
    if (
      this.readRaw(slotMetaKey(slot)) === undefined &&
      this.readRaw(slotRunKey(slot)) === undefined
    )
      return undefined;
    const file = {
      format: SAVE_FORMAT,
      version: SAVE_FILE_VERSION,
      exportedAt: this.now().toISOString(),
      meta: this.loadMeta(slot),
      run: this.loadRun(slot) ?? null,
    };
    return JSON.stringify(file, null, 2);
  }

  /**
   * Replaces a slot with a save file. Unlike loading, import is strict: a file that is not a save,
   * is from a newer version, or has any damaged field is refused with a reason and the slot is left
   * as it was. The device's shared settings are kept. Both halves are written as one unit: a
   * browser that refuses the expedition half (or cannot drop the slot's old one) gets the slot
   * rolled back instead of a fresh career paired with the previous run.
   */
  importSlot(slot: number, text: string): ImportResult {
    if (!isSlot(slot)) return { ok: false, reason: `There is no slot ${slot}.` };
    if (this.newerMetaSlots.has(slot))
      return {
        ok: false,
        reason: 'This slot was written by a newer build and cannot be replaced.',
      };
    let file: unknown;
    try {
      file = JSON.parse(text);
    } catch {
      return { ok: false, reason: 'This is not a save file: it is not readable JSON.' };
    }
    const head = file as {
      format?: unknown;
      version?: unknown;
      meta?: unknown;
      run?: unknown;
    } | null;
    if (!head || typeof head !== 'object' || head.format !== SAVE_FORMAT) {
      return { ok: false, reason: 'This file is not a Memory Reconstruction save.' };
    }
    const targetRaw = this.readRaw(slotMetaKey(slot));
    if (targetRaw) {
      try {
        const targetVersion = (JSON.parse(targetRaw) as { version?: unknown }).version;
        if (typeof targetVersion === 'number' && targetVersion > META_VERSION)
          return {
            ok: false,
            reason: 'This slot was written by a newer build and cannot be replaced.',
          };
      } catch {
        // An unreadable target is repaired by the normal migration path below.
      }
    }
    if (
      typeof head.version !== 'number' ||
      !Number.isInteger(head.version) ||
      head.version !== SAVE_FILE_VERSION
    ) {
      return {
        ok: false,
        reason:
          typeof head.version === 'number' && head.version > SAVE_FILE_VERSION
            ? 'This save comes from a newer version of the game.'
            : 'This save is damaged (version).',
      };
    }
    const meta = MetaSchema.safeParse(head.meta);
    if (!meta.success) {
      const where = meta.error.issues[0]?.path.join('.') || 'meta';
      return { ok: false, reason: `This save is damaged (${where}).` };
    }
    const run = head.run === null || head.run === undefined ? undefined : restoreRun(head.run);
    if (head.run !== null && head.run !== undefined && !run) {
      return { ok: false, reason: 'This save is damaged (expedition).' };
    }
    const full = 'The browser refused to store the save; it may be full.';
    const metaKey = slotMetaKey(slot);
    const runKey = slotRunKey(slot);
    const previousMeta = this.readRaw(metaKey);
    const previousRun = this.readRaw(runKey);
    const rollback = (): void => {
      if (previousMeta === undefined) this.remove(metaKey);
      else this.writeRaw(metaKey, previousMeta);
      if (previousRun === undefined) this.remove(runKey);
      else this.writeRaw(runKey, previousRun);
    };
    if (!this.writeRaw(metaKey, JSON.stringify(dropPhantomRelics(meta.data))))
      return { ok: false, reason: full };
    if (run) {
      if (!this.writeRaw(runKey, JSON.stringify(run))) {
        rollback();
        return { ok: false, reason: full };
      }
    } else {
      this.remove(runKey);
      if (this.readRaw(runKey) !== undefined) {
        rollback();
        return { ok: false, reason: full };
      }
    }
    this.stamp(slot, true);
    return { ok: true };
  }
}

/**
 * Field-wise recovery for a meta save with one bad field. A single corrupt
 * setting or history entry must not discard valid fragments, echoes, kills or
 * achievements; parse every top-level field independently, then salvage the
 * settings subfields. Unknown/absent fields keep their defaults.
 */
function recoverFields<T extends Record<string, unknown>>(
  raw: unknown,
  shape: Record<string, z.ZodTypeAny>,
  fallback: T
): T {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const obj = raw as Record<string, unknown>;
  const result: Record<string, unknown> = { ...fallback };
  for (const [key, schema] of Object.entries(shape)) {
    // An absent field keeps the fallback rather than the schema default: the fallback is
    // defaultSettings(), which already folds in the OS reduced-motion preference.
    if (obj[key] === undefined) continue;
    const parsed = schema.safeParse(obj[key]);
    if (parsed.success) result[key] = parsed.data;
  }
  return result as T;
}

function recoverMeta(raw: unknown): Meta {
  const base = defaultMeta();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const obj = raw as Record<string, unknown>;
  const out: Record<string, unknown> = { ...base };
  for (const key of Object.keys(MetaSchema.shape)) {
    if (key === 'version') continue;
    const schema = MetaSchema.shape[key as keyof typeof MetaSchema.shape];
    const parsed = schema.safeParse(obj[key]);
    if (parsed.success) out[key] = parsed.data;
  }
  // Scalars the schema rejects as a unit (fractional/out-of-range) are
  // floored and clamped instead of zeroed: one damaged number must not
  // erase the currency or checkpoint beside it.
  const repairCount = (
    value: unknown,
    fallback: number,
    min: number,
    max = Number.MAX_SAFE_INTEGER
  ): number =>
    typeof value === 'number' && Number.isFinite(value)
      ? Math.max(min, Math.min(max, Math.floor(value)))
      : fallback;
  for (const key of [
    'echoes',
    'runs',
    'victories',
    'bestDepth',
    'kills',
    'bossKills',
    'eliteKills',
    'bestScore',
    'bestResonance',
  ] as const) {
    out[key] = repairCount(obj[key], base[key], 0);
  }
  out.checkpoint = repairCount(obj.checkpoint, base.checkpoint, 0, 26);
  out.offerings = repairCount(obj.offerings, base.offerings, 0, CAIRN_MAX);
  out.dashReach = repairCount(obj.dashReach, base.dashReach, 0, DASH_TRAINING_COSTS.length);
  out.settings = recoverFields(obj.settings, SettingsSchema.shape, base.settings);
  out.quests = recoverFields(obj.quests, QuestSchema.shape, base.quests);
  out.dailyBounty = recoverFields(obj.dailyBounty, BountySchema.shape, base.dailyBounty);
  out.weeklyBounty = recoverFields(obj.weeklyBounty, BountySchema.shape, base.weeklyBounty);
  out.daily = recoverFields(obj.daily, DailySchema.shape, base.daily);
  out.bestScoreByDifficulty = recoverFields(
    obj.bestScoreByDifficulty,
    z.object({
      story: z.number().int().min(0).default(0),
      normal: z.number().int().min(0).default(0),
      nightmare: z.number().int().min(0).default(0),
    }).shape,
    base.bestScoreByDifficulty
  );
  // A list fails as a unit in the schema above, so one bad entry must not cost
  // the rest of it.
  out.fragments = fragmentList(obj.fragments);
  out.bestiary = stringList(obj.bestiary);
  out.feats = stringList(obj.feats);
  out.trustGifted = stringList(obj.trustGifted);
  out.relicRequests = stringList(obj.relicRequests);
  out.relicRequests2 = stringList(obj.relicRequests2);
  out.masterwork = masterworkRecord(obj.masterwork);
  // One damaged vault entry must not wipe the whole collection and its ranks.
  out.vault = stringList(obj.vault);
  // Recover each record entry by entry: a single bad value fails the whole
  // record above and must not cost the player everything it held.
  out.trust = trustRecord(obj.trust);
  out.restorations = restorationRecord(obj.restorations);
  out.bestiaryKills = bestiaryKillRecord(obj.bestiaryKills);
  // Reforge ranks are bought with echoes and the schema caps them, so one
  // out-of-range rank must not cost every forged relic its rank.
  const ownedNow = new Set(Array.isArray(out.vault) ? (out.vault as string[]) : []);
  out.relicRanks = repairRecord(
    obj.relicRanks,
    (key) => ownedNow.has(key),
    (value) => Math.max(0, Math.min(REFORGE_MAX, value))
  );
  const questsRaw = (obj.quests ?? {}) as Record<string, unknown>;
  out.quests = {
    ...(out.quests as Meta['quests']),
    accepted: stringList(questsRaw.accepted),
    claimed: stringList(questsRaw.claimed),
    acceptedAt: questTimeRecord(questsRaw.acceptedAt),
  };
  // One damaged history entry or last-run field must not erase the whole ledger.
  const historyRaw = Array.isArray(obj.runHistory) ? obj.runHistory : [];
  out.runHistory = historyRaw
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const e = entry as Record<string, unknown>;
      if (typeof e.won !== 'boolean' || typeof e.date !== 'string') return null;
      if (
        typeof e.depth !== 'number' ||
        !Number.isFinite(e.depth) ||
        e.depth < 0 ||
        typeof e.score !== 'number' ||
        !Number.isFinite(e.score) ||
        e.score < 0
      )
        return null;
      const depth = Math.floor(whole(e.depth));
      const score = Math.floor(whole(e.score));
      const seed =
        typeof e.seed === 'number' && Number.isFinite(e.seed) && e.seed >= 0
          ? Math.floor(e.seed)
          : undefined;
      const difficulty =
        e.difficulty === 'story' || e.difficulty === 'normal' || e.difficulty === 'nightmare'
          ? e.difficulty
          : undefined;
      return {
        depth,
        score,
        won: e.won,
        date: e.date,
        ...(seed === undefined ? {} : { seed }),
        ...(difficulty === undefined ? {} : { difficulty }),
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  const lastRaw =
    obj.lastRun && typeof obj.lastRun === 'object'
      ? (obj.lastRun as Record<string, unknown>)
      : null;
  out.lastRun = lastRaw
    ? {
        depth: Math.floor(whole(typeof lastRaw.depth === 'number' ? lastRaw.depth : 0)),
        score: Math.floor(whole(typeof lastRaw.score === 'number' ? lastRaw.score : 0)),
        won: lastRaw.won === true,
        feats: stringList(lastRaw.feats),
        ...(lastRaw.difficulty === 'story' ||
        lastRaw.difficulty === 'normal' ||
        lastRaw.difficulty === 'nightmare'
          ? { difficulty: lastRaw.difficulty }
          : {}),
      }
    : null;
  const dailyRaw = (obj.daily ?? {}) as Record<string, unknown>;
  out.daily = {
    ...(out.daily as Meta['daily']),
    best: repairRecord(dailyRaw.best, () => true, whole),
  };
  const bountyFix = (b: Meta['dailyBounty'], options: number): Meta['dailyBounty'] => ({
    ...b,
    kills: repairCount(b.kills, 0, 0),
    choice: bountyChoiceIndex(repairCount(b.choice, 0, 0, 2), options),
  });
  out.dailyBounty = bountyFix(out.dailyBounty as Meta['dailyBounty'], 3);
  out.weeklyBounty = bountyFix(out.weeklyBounty as Meta['weeklyBounty'], 2);
  out.daily = {
    ...(out.daily as Meta['daily']),
    streak: repairCount((out.daily as Meta['daily']).streak, 0, 0),
    bestStreak: repairCount((out.daily as Meta['daily']).bestStreak, 0, 0),
  };
  const settingsFix = out.settings as Record<string, unknown>;
  for (const key of ['volume', 'musicVolume', 'sfxVolume']) {
    const v = settingsFix[key];
    if (typeof v === 'number' && Number.isFinite(v)) settingsFix[key] = Math.max(0, Math.min(1, v));
  }
  return dropPhantomRelics(out as Meta);
}

/**
 * A progress record repaired entry by entry. The meta schema validates each
 * record whole, so one fractional or out-of-range value failed the whole field
 * and field-wise recovery reset all of it: every restoration the player bought
 * with echoes, every lifetime bestiary defeat, every reforge rank and every
 * daily best score vanished together. Keys the game does not define are
 * dropped; each value is floored and clamped by the caller. Returns the same
 * object when nothing needed changing, so a clean save is untouched.
 */
function repairRecord(
  source: unknown,
  allows: (key: string) => boolean,
  clamp: (value: number) => number
): Record<string, number> {
  if (!source || typeof source !== 'object' || Array.isArray(source)) return {};
  const input = source as Record<string, unknown>;
  const out: Record<string, number> = {};
  let changed = false;
  let kept = 0;
  for (const [key, raw] of Object.entries(input)) {
    if (!allows(key)) {
      changed = true;
      continue;
    }
    kept++;
    const value =
      typeof raw === 'number' && Number.isFinite(raw) ? clamp(Math.floor(raw)) : clamp(0);
    out[key] = value;
    if (value !== raw) changed = true;
  }
  return !changed && kept === Object.keys(input).length ? (input as Record<string, number>) : out;
}

/**
 * A list of ids repaired entry by entry. z.array(z.string()) fails as a unit,
 * so one stray null or number reset the whole list: every recovered memory, the
 * whole Bestiary record, every earned feat and both NPC tallies vanished
 * together. Entries that are not strings are dropped; order and repeats are
 * preserved (the stored memory list is kept verbatim, see ADR-202). Returns the
 * same array when nothing needed changing.
 */
/** Real, distinct fragment ids; a hand-edited save cannot mint progress. */
function fragmentList(value: unknown): string[] {
  const real = new Set(MEMORY_FRAGMENTS.map((fragment) => fragment.id));
  return [...new Set(stringList(value).filter((id) => real.has(id)))];
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out = value.filter((entry): entry is string => typeof entry === 'string');
  return out.length === value.length ? (value as string[]) : out;
}

const whole = (value: number): number => Math.max(0, value);

/** Restorations: real structures only, each level inside its own maximum. */
function restorationRecord(source: unknown): Record<string, number> {
  if (!source || typeof source !== 'object' || Array.isArray(source)) return {};
  const input = source as Record<string, unknown>;
  const out: Record<string, number> = {};
  let changed = false;
  let kept = 0;
  for (const def of RESTORATIONS) {
    if (!(def.id in input)) continue;
    kept++;
    const raw = input[def.id];
    const level =
      typeof raw === 'number' && Number.isFinite(raw)
        ? Math.max(0, Math.min(def.maxLevel, Math.floor(raw)))
        : 0;
    out[def.id] = level;
    if (level !== raw) changed = true;
  }
  return !changed && kept === Object.keys(input).length ? (input as Record<string, number>) : out;
}

/** Masterwork tiers: real structures only, each clamped to 0..1. */
function masterworkRecord(source: unknown): Record<string, number> {
  if (!source || typeof source !== 'object' || Array.isArray(source)) return {};
  const input = source as Record<string, unknown>;
  const out: Record<string, number> = {};
  for (const def of RESTORATIONS) {
    const raw = input[def.id];
    if (typeof raw !== 'number' || !Number.isFinite(raw)) continue;
    const level = Math.max(0, Math.min(1, Math.floor(raw)));
    if (level > 0) out[def.id] = level;
  }
  return out;
}

/** Bestiary defeats: real species only, each a whole non-negative count. */
function bestiaryKillRecord(source: unknown): Record<string, number> {
  const real = new Set(allEnemyIds());
  return repairRecord(source, (key) => real.has(key), whole);
}

/** Quest accept times: real quests only, each a whole non-negative timestamp. */
function questTimeRecord(source: unknown): Record<string, number> {
  const ids = new Set(QUESTS.map((quest) => quest.id));
  return repairRecord(source, (key) => ids.has(key), whole);
}

/**
 * Trust boundary for hand-edited saves: vault, attuned relic and reforge
 * ranks reference equipment defs, and every render/kit call site throws on
 * an unknown id — so the load boundary drops phantoms instead of crashing
 * the Reliquary, the Reforge, or expedition start.
 */
export function dropPhantomRelics(meta: Meta): Meta {
  // A vault is a set of relic defs: the Reliquary lists it, the Set Out
  // screen sells from it and feats count its length, so a repeated id would
  // read as two owned relics and could be sold twice.
  const vault = Array.from(new Set(meta.vault.filter((defId) => equipmentExists(defId))));
  const attunedRelic =
    meta.attunedRelic && equipmentExists(meta.attunedRelic) && vault.includes(meta.attunedRelic)
      ? meta.attunedRelic
      : null;
  // A phantom favour id would invisibly lock the favour slot until the next
  // expedition; only real residents may hold it.
  const NPC_IDS = new Set(QUESTS.map((q) => q.npcId));
  const favour = meta.favour && NPC_IDS.has(meta.favour) ? meta.favour : null;
  // A rank belongs to a relic the vault still holds: selling or handing one
  // over deletes its rank, and an older save could keep the rank of a relic it
  // no longer owns, which would hand the next copy back already forged.
  const owned = new Set(vault);
  const relicRanks: Record<string, number> = {};
  for (const [defId, rank] of Object.entries(meta.relicRanks)) {
    if (!owned.has(defId)) continue;
    // A rank is bought with echoes and the schema caps it, so an out-of-range
    // value would otherwise fail the whole record and reset every rank.
    relicRanks[defId] =
      typeof rank === 'number' && Number.isFinite(rank)
        ? Math.max(0, Math.min(REFORGE_MAX, Math.floor(rank)))
        : 0;
  }
  const unchanged =
    vault.length === meta.vault.length &&
    attunedRelic === meta.attunedRelic &&
    favour === meta.favour &&
    Object.keys(relicRanks).length === Object.keys(meta.relicRanks).length &&
    Object.entries(relicRanks).every(([id, rank]) => meta.relicRanks[id] === rank);
  const base = unchanged ? meta : { ...meta, vault, attunedRelic, favour, relicRanks };
  // Legacy fixups, applied on every load (idempotent because the tier/
  // checkpoint they read are zeroed/raised in the returned object):
  // paid dash tiers from the old Training Yard are refunded, and a v1
  // finale checkpoint (24) migrates to the current finale depth (26) for
  // veterans who already reached section 25.
  const tier = Math.max(0, Math.min(DASH_TRAINING_COSTS.length, Math.floor(base.dashReach ?? 0)));
  const refund = DASH_TRAINING_COSTS.slice(0, tier).reduce((sum, cost) => sum + cost, 0);
  const checkpoint = base.checkpoint === 24 && base.bestDepth >= 25 ? 26 : base.checkpoint;
  if (tier === 0 && checkpoint === base.checkpoint) return base;
  return { ...base, echoes: base.echoes + refund, dashReach: 0, checkpoint };
}

/**
 * Adds a run's fragments, echoes and checkpoint into the meta progress (pure).
 * Half of the shards still in hand become echoes, so spending at a well is a
 * real trade against what the Sanctuary keeps.
 */
export function recordRun(meta: Meta, run: RunState, won: boolean): Meta {
  if (run.runId && meta.lastSettledRunId === run.runId) return meta;
  const fragments = fragmentList([...meta.fragments, ...run.fragmentsFound]);
  // Checkpoints bank the carried relics; a victor brings home everything still
  // carried, while a death keeps only what the last checkpoint stored.
  const carried = won ? carriedRelicIds(run) : run.bankedRelics;
  const vault = Array.from(
    new Set([...meta.vault, ...carried.filter((defId) => equipmentExists(defId))])
  );
  const next: Meta = {
    ...meta,
    fragments,
    runs: meta.runs + 1,
    victories: meta.victories + (won ? 1 : 0),
    bestDepth: Math.max(meta.bestDepth, run.depth + 1),
    echoes: meta.echoes + echoesEarned(run, won),
    checkpoint: Math.max(meta.checkpoint, checkpointForDepth(run.depth)),
    kills: meta.kills + run.stats.kills,
    bossKills: meta.bossKills + run.stats.bossKills,
    eliteKills: meta.eliteKills + run.stats.eliteKills,
    vault,
    lastSettledRunId: run.runId ?? meta.lastSettledRunId,
  };
  // Feats evaluate after counters update, as a set union: re-settling the
  // same run can never farm unlocks (cyberpulse ADR-028).
  const fresh = evaluateFeats(
    {
      fragments: fragments.length,
      kills: next.kills,
      victories: next.victories,
      vaultSize: next.vault.length,
      bossKills: next.bossKills,
      eliteKills: next.eliteKills,
    },
    run,
    won
  );
  next.feats = Array.from(new Set([...next.feats, ...fresh]));
  const score = scoreRun(run, won).total;
  // A zero-play abandon banks no best score: only runs that killed,
  // restored, or won count toward the persistent record.
  if (won || run.stats.kills > 0 || run.stats.floorsRestored > 0) {
    next.bestScore = Math.max(next.bestScore, score);
    const prevBest = next.bestScoreByDifficulty ?? { story: 0, normal: 0, nightmare: 0 };
    next.bestScoreByDifficulty = {
      ...prevBest,
      [run.difficulty]: Math.max(prevBest[run.difficulty] ?? 0, score),
    };
  }
  next.bestResonance = Math.max(next.bestResonance, run.stats.bestResonance);
  next.lastRun = { depth: run.depth, score, won, feats: fresh, difficulty: run.difficulty };
  next.runHistory = [
    ...next.runHistory,
    {
      depth: run.depth,
      score,
      won,
      date: run.dailyKey ?? dailyKey(),
      seed: run.seed >>> 0,
      difficulty: run.difficulty,
    },
  ].slice(-12);
  next.daily = settleDaily(next.daily, run.dailyKey, score);
  return next;
}

/** ISO date of today in local time: the daily-descent key. */
export function dailyKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** ISO-8601 week key (YYYY-Www, UTC) so a weekly contract is the same for everyone. */
export function weeklyKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const year = d.getUTCFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** Date-derived seed (YYYYMMDD): the same descent for everyone, all day. */
export function dailySeed(key: string): number {
  return Number(key.replaceAll('-', '')) >>> 0;
}

/** True when `key` is exactly the calendar day after `prev` (UTC dates). */
export function isNextDay(prev: string, key: string): boolean {
  const day = 24 * 60 * 60 * 1000;
  return Date.parse(`${key}T00:00:00Z`) - Date.parse(`${prev}T00:00:00Z`) === day;
}

/**
 * Daily retention (cyberpulse ADR-029/032): per-day best score plus a streak
 * that survives same-day repeats (idempotent) and resets on a missed day.
 */
/** A date-selected twist for daily runs (cyberpulse ADR-038). */
export interface DailyModifier {
  id: string;
  name: string;
  text: string;
}

/**
 * The daily twist table. Single source of truth lives in sim/run as
 * MODIFIER_DEFS (shared with expedition omens); this alias keeps the
 * daily-UI imports stable.
 */
export const DAILY_MODIFIERS: readonly DailyModifier[] = MODIFIER_DEFS;

/** Deterministic by calendar ordinal: the same twist for everyone, all day. */
/** Stable ordinal for a date key; legacy or blank keys hash instead of throwing. */
function dayOrdinal(key: string): number {
  if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
    const parsed = Date.parse(`${key}T00:00:00Z`);
    if (!Number.isNaN(parsed)) return Math.floor(parsed / 86400000);
  }
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
  return hash >>> 0;
}
export function dailyModifier(key: string): DailyModifier {
  const day = dayOrdinal(key);
  const idx = ((day % DAILY_MODIFIERS.length) + DAILY_MODIFIERS.length) % DAILY_MODIFIERS.length;
  return DAILY_MODIFIERS[idx];
}

export function settleDaily(
  daily: Meta['daily'],
  key: string | undefined,
  score: number
): Meta['daily'] {
  if (!key) return daily;
  const dated = Object.fromEntries(
    Object.entries(daily.best).filter(([day]) => /^\d{4}-\d{2}-\d{2}$/.test(day))
  );
  const best = { ...dated, [key]: Math.max(dated[key] ?? 0, score) };
  // Pin the just-settled day: it must not be trimmed away by 30 later keys,
  // or the streak would advance on a day with no recorded best.
  const kept = Object.entries(best)
    .filter(([day]) => day !== key)
    .sort()
    .slice(-29);
  kept.push([key, best[key]]);
  const recent = Object.fromEntries(kept.sort());
  // A settlement dated before the streak's last day (clock moved back, or
  // an imported run) records its score but must not rewind the streak.
  if (daily.lastKey && key < daily.lastKey)
    return {
      best: recent,
      streak: daily.streak,
      bestStreak: daily.bestStreak,
      lastKey: daily.lastKey,
    };
  let streak = daily.streak;
  if (daily.lastKey === key) streak = Math.max(streak, 1);
  else if (daily.lastKey && isNextDay(daily.lastKey, key)) streak += 1;
  else streak = 1;
  return {
    best: recent,
    streak,
    bestStreak: Math.max(daily.bestStreak, streak),
    lastKey: key,
  };
}
