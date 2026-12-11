/** NPCs and their quests. Progress is derived from the save, never stored twice. */
import { FLOOR_PLANS, MEMORY_FRAGMENTS } from './content';
import { EQUIPMENT } from './equipment';
import {
  reforgeSpendEchoes,
  restorationLevel,
  restoredLevels,
  type SanctuaryProgress,
} from './hub';

export type QuestKind =
  'fragments' | 'kills' | 'restored' | 'depth' | 'bosses' | 'elites' | 'relics' | 'trust';

export interface QuestDef {
  id: string;
  npcId: string;
  name: string;
  text: string;
  kind: QuestKind;
  target: number;
  rewardEchoes: number;
  /** Equipment def id added to the permanent starting kit. */
  rewardItem?: string;
}

export const NPCS: Record<string, { name: string; role: string; greeting: string }> = {
  archivist: {
    name: 'The Archivist',
    role: 'Keeper of names',
    greeting:
      'The Keeper brings me what the world forgets. I sort it, stamp it, and give it a shelf in the index. Bring me a name, Walker.',
  },
  smith: {
    name: 'The Smith',
    role: 'Keeper of edges',
    greeting:
      'Everything here was broken once. I do not mind broken. I mind when nothing comes back to be mended.',
  },
  gardener: {
    name: 'The Gardener',
    role: 'Keeper of the growing',
    greeting:
      'The sanctuary is not a building. It is a habit. Every stone you set back makes the next one easier.',
  },
  warden: {
    name: 'The Warden',
    role: 'Keeper of the gate',
    greeting:
      'I do not stop walkers leaving. I only count how far they got, so the next one knows the way.',
  },
  lamplighter: {
    name: 'The Lamplighter',
    role: 'Keeper of the dark',
    greeting:
      'Every guardian you put down is one less shadow on my rounds. I keep the lamps; you keep the road.',
  },
  hearthkeeper: {
    name: 'The Hearthkeeper',
    role: 'Keeper of the table',
    greeting:
      'Sit, Walker, sit. Soup first, stories after. Tell me how far the road went this time — the stew tastes better with a long tale in it.',
  },
};

/** The in-run Wayfarer trades one generous choice for a scrap of road-story. */
export const WAYFARER_LINES: readonly string[] = [
  'Every road is a memory walked twice. Take a choice and leave a name.',
  'I have been to the room you are looking for. It is not there yet.',
  'The sealed places remember the hands that built them. Pull the lever gently.',
  'A waystone is only a promise that the road goes both ways.',
];

/** The Ferryman sells the shortest road to the guardian, for shards. */
export const FERRYMAN_LINES: readonly string[] = [
  'The dark water remembers every crossing. It does not remember the fare.',
  'I do not ask why you are in a hurry. I only ask how many shards.',
  'The guardian is already waiting. It has been waiting longer than you.',
  'Step in. Keep your hands inside the memory.',
];

export const QUESTS: readonly QuestDef[] = [
  {
    id: 'names',
    npcId: 'archivist',
    name: 'Names in the Index',
    text: 'Recover 4 memory fragments so the index has something to remember.',
    kind: 'fragments',
    target: 4,
    rewardEchoes: 60,
  },
  {
    id: 'edges',
    npcId: 'smith',
    name: 'Edges for the Wall',
    text: 'Defeat 120 enemies across your expeditions. The wall remembers every blow struck for it.',
    kind: 'kills',
    target: 120,
    rewardEchoes: 50,
    rewardItem: 'echo_dagger',
  },
  {
    id: 'stones',
    npcId: 'gardener',
    name: 'Stones and Seeds',
    text: 'Restore 4 levels of the Sanctuary. A place grows by being used, not by being admired.',
    kind: 'restored',
    target: 4,
    rewardEchoes: 80,
  },
  {
    id: 'the_way',
    npcId: 'warden',
    name: 'The Way Down',
    text: 'Reach the eighth section. I will mark the route on every gate after that.',
    kind: 'depth',
    target: 8,
    rewardEchoes: 90,
  },
  {
    id: 'lights_out',
    npcId: 'lamplighter',
    name: 'Lights Out',
    text: 'Put down five guardians. The lamps burn steadier when the road is quiet.',
    kind: 'bosses',
    target: 5,
    rewardEchoes: 70,
    rewardItem: 'sun_core',
  },
  {
    id: 'long_tales',
    npcId: 'hearthkeeper',
    name: 'Long Tales',
    text: 'Reach section 12 and come back to tell of it. The stew needs a long story.',
    kind: 'depth',
    target: 12,
    rewardEchoes: 120,
    rewardItem: 'ember_charm',
  },
  {
    id: 'index_of_echoes',
    npcId: 'archivist',
    name: 'An Index of Echoes',
    text: 'Recover 12 memory fragments. The index wants the whole shape of the story, not four pages of it.',
    kind: 'fragments',
    target: 12,
    rewardEchoes: 180,
    rewardItem: 'oracle_circlet',
  },
  {
    id: 'the_long_forge',
    npcId: 'smith',
    name: 'The Long Forge',
    text: 'Defeat 400 enemies. The wall does not care how long the road is, only that the edge holds.',
    kind: 'kills',
    target: 400,
    rewardEchoes: 200,
    rewardItem: 'duelist_mantle',
  },
  {
    id: 'roots_deep',
    npcId: 'gardener',
    name: 'Roots Deep',
    text: 'Restore 8 levels of the Sanctuary. Let something here outlive the next expedition.',
    kind: 'restored',
    target: 8,
    rewardEchoes: 220,
    rewardItem: 'rusted_edge',
  },
  {
    id: 'the_far_gate',
    npcId: 'warden',
    name: 'The Far Armoury',
    text: 'Keep 12 different relics in the vault at once. A gatekeeper should know what the road can carry.',
    kind: 'relics',
    target: 12,
    rewardEchoes: 240,
    rewardItem: 'iron_helm',
  },
  {
    id: 'every_light',
    npcId: 'lamplighter',
    name: 'Every Light',
    text: 'Put down twelve guardians. Every lamp on the coast should know your name.',
    kind: 'bosses',
    target: 12,
    rewardEchoes: 230,
    rewardItem: 'storm_dial',
  },
  {
    id: 'the_last_tale',
    npcId: 'hearthkeeper',
    name: 'The Last Tale',
    text: 'Reach the twentieth section and come back. The stew will be waiting, and so will I.',
    kind: 'depth',
    target: 20,
    rewardEchoes: 260,
    rewardItem: 'void_mantle',
  },
  {
    id: 'index_complete',
    npcId: 'archivist',
    name: 'The Complete Index',
    text: 'Recover 24 memory fragments. The index is no longer a pile of pages; it is becoming a life.',
    kind: 'fragments',
    target: 24,
    rewardEchoes: 300,
    rewardItem: 'tidecloak',
  },
  {
    id: 'elite_edges',
    npcId: 'smith',
    name: 'Edges Beyond the Wall',
    text: 'Defeat 30 elites. Only the ones the deep sends to test you count, and they send their best.',
    kind: 'elites',
    target: 30,
    rewardEchoes: 280,
    rewardItem: 'scout_hood',
  },
  {
    id: 'whole_garden',
    npcId: 'gardener',
    name: 'The Whole Garden',
    text: 'Restore 10 levels of the Sanctuary. I want to see every bed green before the next winter.',
    kind: 'restored',
    target: 10,
    rewardEchoes: 300,
    rewardItem: 'tattered_cloak',
  },
  {
    id: 'keepers_gate',
    npcId: 'warden',
    name: 'The Keeper’s Gate',
    text: 'Reach the twenty-fifth section. The gate there has no hinges; prove it still opens for you.',
    kind: 'depth',
    target: 25,
    rewardEchoes: 300,
    rewardItem: 'colossus_plate',
  },
  {
    id: 'sixteen_lights',
    npcId: 'lamplighter',
    name: 'Eighteen Lights',
    text: 'Put down 18 guardians. The coast would be dark without them; it would also be at peace.',
    kind: 'bosses',
    target: 18,
    rewardEchoes: 300,
    rewardItem: 'void_visor',
  },
  {
    id: 'full_table',
    npcId: 'hearthkeeper',
    name: 'A Full Table',
    text: 'Earn 6 hearts of trust across the Sanctuary. A full table is not built by one chair.',
    kind: 'trust',
    target: 6,
    rewardEchoes: 320,
    rewardItem: 'ember_ward',
  },
];

/** Every quest a resident offers, in chapter order. */
export function questsForNpcList(npcId: string): QuestDef[] {
  return QUESTS.filter((q) => q.npcId === npcId);
}

/** The first quest this resident still has open; undefined once all are claimed. */
export function nextQuestForNpc(npcId: string, claimed: readonly string[]): QuestDef | undefined {
  return questsForNpcList(npcId).find((quest) => !claimed.includes(quest.id));
}

/** The most recent claimed chapter, for the resident's after-task line. */
/** Whether this resident has any claimed chapter (dialogue story gating). */
export function hasClaimedChapterForNpc(npcId: string, claimed: readonly string[]): boolean {
  return latestClaimedQuestForNpc(npcId, claimed) !== undefined;
}

export function latestClaimedQuestForNpc(
  npcId: string,
  claimed: readonly string[]
): QuestDef | undefined {
  const chapters = questsForNpcList(npcId);
  for (let i = chapters.length - 1; i >= 0; i--) {
    if (claimed.includes(chapters[i].id)) return chapters[i];
  }
  return undefined;
}

/**
 * Chapters the game actually defines and the save has claimed. The Notice
 * Board prints this as "N chapters kept" beside the quest log, which lists
 * only real chapters, so a repeated or invented id must not inflate it.
 */
export function claimedChapterCount(claimed: readonly string[]): number {
  const have = new Set(claimed);
  return QUESTS.filter((quest) => have.has(quest.id)).length;
}

/** One closing line per chapter, shown once that chapter is turned in. */
export const QUEST_EPILOGUES: Record<string, string> = {
  names:
    'The first four names are filed. The index has a shape again, and it is beginning to look like you.',
  edges:
    'The wall holds your edge now. I hung it above the door so the recruits know what a long road looks like.',
  stones:
    'Four gardens breathing. I will plant the fifth in your name and argue with nobody about it.',
  the_way:
    'The route is marked past the eighth gate. Come back and I will walk the next one with you.',
  lights_out:
    'Five guardian lights out. The coast is darker, but the lamps in here burn cleaner for it.',
  long_tales:
    'A long road and a longer story. Sit. There is enough stew for the both of us and the tale is not finished.',
  index_of_echoes:
    'Twelve fragments, and the shape of the story finally holds still. You are written into the index now.',
  the_long_forge: 'Four hundred edges. The wall is part of you now, whether you carry it or not.',
  roots_deep:
    'Eight levels green. The Sanctuary is not a shelter any more; it is a place that will remember you.',
  the_far_gate:
    'Twelve relics on the rack and the far gate looks small beside them. I have never seen it do that for anyone else.',
  every_light:
    'Twelve guardians down. The lamps have run out of names to give you, so they just burn.',
  the_last_tale:
    'The last tale is not about the road. It is about the chair by the fire and the person who keeps coming back to it.',
  index_complete:
    'The index is whole enough to be read. You are not a name in it any more; you are the hand that keeps writing.',
  elite_edges:
    'Thirty of the deep’s best. I have stopped counting the wall as a wall; it is the edge of everything you survived.',
  whole_garden:
    'Ten beds green. There is no part of this Sanctuary that has not felt your hands in it now.',
  keepers_gate:
    'The gate opened because you remembered it. I have never seen the Keeper’s door do that, and I have watched it a long time.',
  sixteen_lights:
    'Eighteen guardians quiet. The last lamp is lit from the flame you carried out of the first dark; it will not need lighting again.',
  full_table:
    'Six hearts at one table. Sit down. This is not a tale any more; it is the reason the house has a roof.',
};

export function epilogueForNpc(npcId: string, claimed: readonly string[]): string | undefined {
  const chapter = latestClaimedQuestForNpc(npcId, claimed);
  return chapter ? QUEST_EPILOGUES[chapter.id] : undefined;
}

/** One posted note per resident: the next chapter they still have to offer. */
export interface QuestBoardEntry {
  npcId: string;
  quest: QuestDef;
  accepted: boolean;
  ready: boolean;
  progress: number;
  bonusReached: boolean;
}

export function questBoardEntries(
  meta: {
    quests: { accepted: readonly string[]; claimed: readonly string[] };
    trackedQuest?: string | null;
  },
  snapshot: QuestSnapshot
): QuestBoardEntry[] {
  const entries: QuestBoardEntry[] = [];
  for (const npcId of Object.keys(NPCS)) {
    const quest = nextQuestForNpc(npcId, meta.quests.claimed);
    if (!quest) continue;
    const accepted = meta.quests.accepted.includes(quest.id);
    const progress = questProgress(quest, snapshot);
    entries.push({
      npcId,
      quest,
      accepted,
      ready: accepted && progress >= quest.target,
      progress,
      bonusReached: questBonusReached(quest, snapshot),
    });
  }
  // Ready notes float first, then closest to done, then the tracked quest;
  // equal entries keep resident order (stable sort).
  const ratio = (e: QuestBoardEntry): number =>
    e.quest.target > 0 ? e.progress / e.quest.target : 0;
  entries.sort((a, b) => {
    if (a.ready !== b.ready) return a.ready ? -1 : 1;
    const byRatio = ratio(b) - ratio(a);
    if (byRatio !== 0) return byRatio;
    const aTracked = meta.trackedQuest === a.quest.id ? 0 : 1;
    const bTracked = meta.trackedQuest === b.quest.id ? 0 : 1;
    return aTracked - bTracked;
  });
  return entries;
}

export function questDef(id: string): QuestDef | undefined {
  return QUESTS.find((q) => q.id === id);
}

export function questsForNpc(npcId: string): QuestDef | undefined {
  return QUESTS.find((q) => q.npcId === npcId);
}

export interface QuestSnapshot {
  fragments: number;
  kills: number;
  restored: number;
  depth: number;
  bosses: number;
  elites: number;
  /** Distinct relics kept in the vault. */
  relics: number;
  /** Hearts of trust earned across every resident. */
  trust: number;
}

/** A story beat an NPC shares once the walker has earned the context. */
export interface NpcStory {
  text: string;
  /** Shown once the walker has reached this section. */
  minDepth?: number;
  /** Shown once the walker has put down this many guardians. */
  minBosses?: number;
  /** Shown once the walker has won this many expeditions. */
  minVictories?: number;
  /** Shown while the resident's own task is in this state. */
  questState?: 'available' | 'accepted' | 'ready' | 'done';
}

export type QuestState = 'available' | 'accepted' | 'ready' | 'done';

/**
 * NPC trust, 0-3 hearts (cyberpunk contact-trust analog, ADR-020/022):
 * claimed tasks build it, and old friends pay better. Stored per NPC id.
 */
/** Highest trust heart a resident can reach; also the save schema's cap. */
export const MAX_TRUST = 3;

/** Hearts are a legal whole count 0..MAX_TRUST: a fractional or non-finite value reads as a legal one. */
export function trustLevel(meta: { trust: Record<string, number> }, npcId: string): number {
  const raw = meta.trust[npcId] ?? 0;
  return typeof raw === 'number' && Number.isFinite(raw)
    ? Math.max(0, Math.min(MAX_TRUST, Math.floor(raw)))
    : 0;
}

/**
 * Hearts earned across every resident the game defines. Phantom keys are
 * ignored: the trust quests count hearts, so an invented resident would push a
 * quest toward a completion nobody earned.
 */
export function trustHearts(trust: Record<string, number> | undefined): number {
  let total = 0;
  for (const npcId of Object.keys(NPCS)) total += trustLevel({ trust: trust ?? {} }, npcId);
  return total;
}

/**
 * A legal trust record from untrusted data: only real residents, each a whole
 * number of hearts in 0..MAX_TRUST. Applied at the save boundary so one bad
 * entry repairs itself instead of resetting every resident's hearts (the meta
 * schema validates the record whole) and a phantom resident cannot linger.
 * Returns the same object when nothing needed changing.
 */
export function trustRecord(trust: unknown): Record<string, number> {
  const source = trust && typeof trust === 'object' && !Array.isArray(trust) ? trust : {};
  const out: Record<string, number> = {};
  let changed = false;
  for (const npcId of Object.keys(NPCS)) {
    const raw = (source as Record<string, unknown>)[npcId];
    if (raw === undefined) continue;
    const hearts =
      typeof raw === 'number' && Number.isFinite(raw)
        ? Math.max(0, Math.min(MAX_TRUST, Math.floor(raw)))
        : 0;
    out[npcId] = hearts;
    if (hearts !== raw) changed = true;
  }
  const keys = Object.keys(source).length;
  if (!changed && keys === Object.keys(out).length) return source as Record<string, number>;
  return out;
}

/** Claim bonus echoes from trust: a fraction of the base reward per heart. */
export const TRUST_FRACTION_PER_HEART = 0.25;

export function trustBonus(rewardEchoes: number, trust: number): number {
  return Math.round(rewardEchoes * TRUST_FRACTION_PER_HEART * trust);
}

/**
 * Rush window (cyberpunk ADR-020 contracts with terms): claiming within
 * 30 minutes of accepting pays +50%. The clock is visible on the quest,
 * so the bonus is a term, not a surprise.
 */
export const RUSH_WINDOW_MS = 30 * 60 * 1000;
/** The extra fraction paid when a task is claimed inside the rush window. */
export const RUSH_FRACTION = 0.5;
/** Settled expeditions a tracked-quest contract stays open after commitment. */
export const CONTRACT_RUN_WINDOW = 2;

export function rushBonus(
  rewardEchoes: number,
  acceptedAt: number | undefined,
  now = Date.now()
): number {
  if (acceptedAt === undefined) return 0;
  const elapsed = now - acceptedAt;
  // A future timestamp is not an acceptance: it must not buy the rush bonus.
  if (elapsed < 0 || elapsed > RUSH_WINDOW_MS) return 0;
  return Math.round(rewardEchoes * RUSH_FRACTION);
}

/** The payout terms a journal card shows, derived from the same constants the claim pays. */
export function questRewardNote(rewardEchoes: number): string {
  return `${rewardEchoes} echoes · +${Math.round(RUSH_FRACTION * 100)}% rush if tracked and crossed within ${CONTRACT_RUN_WINDOW} expeditions · +${Math.round(TRUST_FRACTION_PER_HEART * 100)}% per trust heart`;
}

export function rushRemaining(acceptedAt: number | undefined, now = Date.now()): number {
  if (acceptedAt === undefined || now < acceptedAt) return 0;
  // Cap the same way rushBonus guards: a future acceptance buys no bonus.
  return Math.min(RUSH_WINDOW_MS, Math.max(0, RUSH_WINDOW_MS - (now - acceptedAt)));
}

/** Whole minutes left in the rush window, for quest-panel copy. */
export function rushMinutesLeft(acceptedAt: number | undefined, now = Date.now()): number {
  return Math.ceil(rushRemaining(acceptedAt, now) / 60000);
}

/** Meta slice the next-run contract reads: run count, the tracked quest, and the stamps. */
export interface ContractMeta {
  runs: number;
  trackedQuest?: string | null;
  contractRuns?: Readonly<Record<string, number>>;
  contractBaseline?: Readonly<Record<string, number>>;
}

/**
 * Stamps a next-run contract for a quest: the settled-run count and the raw
 * progress baseline at commitment. Pure; returns meta with both records
 * updated. Callers stamp when a quest is accepted or tracked (whichever is
 * later), so the crossing must happen after commitment to pay rush.
 */
export function stampContract<T extends ContractMeta>(
  meta: T,
  questId: string,
  baseline: number
): T & { contractRuns: Record<string, number>; contractBaseline: Record<string, number> } {
  return {
    ...meta,
    contractRuns: { ...(meta.contractRuns ?? {}), [questId]: Math.max(0, Math.floor(meta.runs)) },
    contractBaseline: {
      ...(meta.contractBaseline ?? {}),
      [questId]: Math.max(0, Math.floor(baseline)),
    },
  };
}

/**
 * Rush echoes under a next-run contract: RUSH_FRACTION of base, paid only
 * when the stamped quest is still tracked, the target is crossed after the
 * baseline, and no more than CONTRACT_RUN_WINDOW settled runs have passed.
 */
export function contractRushEchoes(
  quest: QuestDef,
  meta: ContractMeta,
  snapshot: QuestSnapshot
): number {
  if (meta.trackedQuest !== quest.id) return 0;
  const stampedAt = meta.contractRuns?.[quest.id];
  const baseline = meta.contractBaseline?.[quest.id];
  if (stampedAt === undefined || baseline === undefined) return 0;
  const elapsed = meta.runs - stampedAt;
  if (elapsed < 0 || elapsed > CONTRACT_RUN_WINDOW) return 0;
  if (baseline >= quest.target) return 0;
  if (questRawProgress(quest, snapshot) < quest.target) return 0;
  return Math.round(quest.rewardEchoes * RUSH_FRACTION);
}

/**
 * Whether a stamped next-run contract is still open. Dialogues promise the
 * rush only inside this window; the payout itself stays owned by
 * contractRushEchoes above, which this mirrors minus the crossing check.
 */
export function contractOpen(meta: ContractMeta, quest: QuestDef): boolean {
  if (meta.trackedQuest !== quest.id) return false;
  const stampedAt = meta.contractRuns?.[quest.id];
  const baseline = meta.contractBaseline?.[quest.id];
  if (stampedAt === undefined || baseline === undefined) return false;
  const elapsed = meta.runs - stampedAt;
  if (elapsed < 0 || elapsed > CONTRACT_RUN_WINDOW) return false;
  return baseline < quest.target;
}

/** Meta slice the trust favour reads: hearts per resident and any favour held. */
export interface TrustMeta {
  trust: Readonly<Record<string, number>>;
  favour?: string | null;
}

/**
 * Calls in a favour: spends one heart (3 -> 2) and holds that resident's
 * favour for the next expedition. Refused below three hearts or while a
 * favour is already held. Pure; the permanent full-trust stack pauses on
 * its own because trust now reads below three.
 */
export function applyTrustFavour<T extends TrustMeta>(
  meta: T,
  npcId: string
): (T & { trust: Record<string, number>; favour: string }) | undefined {
  if (meta.favour) return undefined;
  const hearts = trustLevel({ trust: { ...meta.trust } }, npcId);
  if (hearts < MAX_TRUST) return undefined;
  return { ...meta, trust: { ...meta.trust, [npcId]: hearts - 1 }, favour: npcId };
}

/**
 * The daily mark (cyberpunk contract board, ADR-020, lite): one named
 * enemy, twelve kills, one reward, same for everyone each day. Deterministic
 * from the date key, so the board needs no server and no schedule.
 */
export interface DailyBounty {
  defId: string;
  name: string;
  target: number;
  reward: number;
  /** Which road this contract is; builders always set it, legacy literals may omit it. */
  road?: 'standard' | 'short' | 'long';
}

const DAILY_BOUNTY_POOL: ReadonlyArray<{ defId: string; name: string }> = [
  { defId: 'scavenger', name: 'Scavengers' },
  { defId: 'wildling', name: 'Wildlings' },
  { defId: 'cave_dweller', name: 'Cave Dwellers' },
  { defId: 'cinder_hound', name: 'Cinder Hounds' },
  { defId: 'tide_reaver', name: 'Tide Reavers' },
  { defId: 'storm_squire', name: 'Storm Squires' },
  { defId: 'grave_warden', name: 'Grave Wardens' },
  { defId: 'bloom_sentinel', name: 'Bloom Sentinels' },
];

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
export function dailyBounty(key: string): DailyBounty {
  const day = dayOrdinal(key);
  const idx =
    ((day % DAILY_BOUNTY_POOL.length) + DAILY_BOUNTY_POOL.length) % DAILY_BOUNTY_POOL.length;
  const pick = DAILY_BOUNTY_POOL[idx];
  return { defId: pick.defId, name: pick.name, target: 12, reward: 250, road: 'standard' };
}

/** The three daily roads: legacy mark, a shallow short road, and a long road. */
export function dailyBountyChoices(key: string): DailyBounty[] {
  const day = dayOrdinal(key);
  const idx = ((day % 8) + 8) % 8;
  const short = DAILY_BOUNTY_POOL[((day % 4) + 4) % 4];
  const long = DAILY_BOUNTY_POOL[(idx + 3) % 8];
  return [
    dailyBounty(key),
    { defId: short.defId, name: short.name, target: 8, reward: 150, road: 'short' },
    { defId: long.defId, name: long.name, target: 18, reward: 400, road: 'long' },
  ];
}

export interface BountyProgress {
  key: string;
  kills: number;
  claimed: boolean;
  /** Chosen road index (0 standard, 1 short, 2 long daily only). */
  choice: number;
}

/** Resolves a stored choice to a valid index; anything invalid reads as standard. */
export function bountyChoiceIndex(choice: number | undefined, options: number): number {
  return choice !== undefined && Number.isInteger(choice) && choice >= 0 && choice < options
    ? choice
    : 0;
}

/** Fresh progress for a new day; stale days reset instead of carrying over. */
export function bountyForDay(bounty: BountyProgress, key: string): BountyProgress {
  if (bounty.key !== key) return { key, kills: 0, claimed: false, choice: 0 };
  // Same-key progress is normalized so degenerate values (NaN, negative,
  // fractional kills from a hand-edited save) can never desync surfaces or pay out.
  const kills =
    typeof bounty.kills === 'number' && Number.isFinite(bounty.kills)
      ? Math.max(0, Math.floor(bounty.kills))
      : 0;
  return kills === bounty.kills ? bounty : { ...bounty, kills };
}

/** Sets the daily road; only before the first counted kill, invalid choices refuse. */
export function chooseDailyBountyChoice(
  meta: { dailyBounty: BountyProgress },
  key: string,
  choice: number
): BountyProgress | undefined {
  const progress = bountyForDay(meta.dailyBounty, key);
  if (progress.claimed || progress.kills !== 0) return undefined;
  if (!Number.isInteger(choice) || choice < 0 || choice >= 3) return undefined;
  return { ...progress, choice };
}

/** Sets the weekly road; only before the first counted kill, invalid choices refuse. */
export function chooseWeeklyBountyChoice(
  meta: { weeklyBounty: BountyProgress },
  key: string,
  choice: number
): BountyProgress | undefined {
  const progress = bountyForDay(meta.weeklyBounty, key);
  if (progress.claimed || progress.kills !== 0) return undefined;
  if (!Number.isInteger(choice) || choice < 0 || choice >= 2) return undefined;
  return { ...progress, choice };
}

export function claimDailyBounty(
  meta: { echoes: number; dailyBounty: BountyProgress },
  key: string
): { echoes: number; dailyBounty: BountyProgress; reward: number } | undefined {
  const progress = bountyForDay(meta.dailyBounty, key);
  const contract = dailyBountyChoices(key)[bountyChoiceIndex(progress.choice, 3)];
  if (progress.claimed || progress.kills < contract.target) return undefined;
  return {
    echoes: meta.echoes + contract.reward,
    dailyBounty: {
      ...progress,
      choice: bountyChoiceIndex(progress.choice, 3),
      kills: Math.min(progress.kills, contract.target),
      claimed: true,
    },
    reward: contract.reward,
  };
}

/**
 * The weekly contract: a bigger, slower mark than the daily one, deterministic
 * from the ISO week key so the whole Sanctuary hunts the same thing for seven
 * days. Forty kills for eight hundred echoes; reset rather than carry over.
 */
const WEEKLY_BOUNTY_POOL: ReadonlyArray<{ defId: string; name: string }> = [
  { defId: 'bone_picker', name: 'Bone Pickers' },
  { defId: 'lantern_wraith', name: 'Lantern Wraiths' },
  { defId: 'cinder_stalker', name: 'Cinder Stalkers' },
  { defId: 'spire_marksman', name: 'Spire Marksmen' },
  { defId: 'rime_duelist', name: 'Rime Duelists' },
  { defId: 'ossuary_chanter', name: 'Ossuary Chanters' },
];

function weekOrdinal(key: string): number {
  const match = /^(\d{4})-W(\d{2})$/.exec(key);
  return match ? Number(match[1]) * 53 + Number(match[2]) : dayOrdinal(key);
}

export function weeklyBounty(key: string): DailyBounty {
  const weeks = weekOrdinal(key);
  const idx =
    ((weeks % WEEKLY_BOUNTY_POOL.length) + WEEKLY_BOUNTY_POOL.length) % WEEKLY_BOUNTY_POOL.length;
  const pick = WEEKLY_BOUNTY_POOL[idx];
  return { defId: pick.defId, name: pick.name, target: 40, reward: 800, road: 'standard' };
}

const WEEKLY_SHORT_POOL = [WEEKLY_BOUNTY_POOL[2], WEEKLY_BOUNTY_POOL[4], WEEKLY_BOUNTY_POOL[1]];

/** The two weekly roads: the legacy mark and a shallower short road. */
export function weeklyBountyChoices(key: string): DailyBounty[] {
  const weeks = weekOrdinal(key);
  const pick = WEEKLY_SHORT_POOL[((weeks % 3) + 3) % 3];
  return [
    weeklyBounty(key),
    { defId: pick.defId, name: pick.name, target: 24, reward: 450, road: 'short' },
  ];
}

export function claimWeeklyBounty(
  meta: { echoes: number; weeklyBounty: BountyProgress },
  key: string
): { echoes: number; weeklyBounty: BountyProgress; reward: number } | undefined {
  const progress = bountyForDay(meta.weeklyBounty, key);
  const contract = weeklyBountyChoices(key)[bountyChoiceIndex(progress.choice, 2)];
  if (progress.claimed || progress.kills < contract.target) return undefined;
  return {
    echoes: meta.echoes + contract.reward,
    weeklyBounty: {
      ...progress,
      choice: bountyChoiceIndex(progress.choice, 2),
      kills: Math.min(progress.kills, contract.target),
      claimed: true,
    },
    reward: contract.reward,
  };
}

/** First section (1-based) whose roster includes the species, if any does. */
export function firstSectionForSpecies(defId: string): number | undefined {
  let best: number | undefined;
  for (const plan of FLOOR_PLANS) {
    if (!plan.roster.includes(defId)) continue;
    const section = plan.depth + 1;
    if (best === undefined || section < best) best = section;
  }
  return best;
}

export interface QuestClaimMeta {
  echoes: number;
  vault: string[];
  trust: Record<string, number>;
  quests: { accepted: string[]; claimed: string[]; acceptedAt: Record<string, number> };
  trustGifted: string[];
  /** Settled-run count and tracked quest, for next-run contract rush. */
  runs?: number;
  trackedQuest?: string | null;
  contractRuns?: Readonly<Record<string, number>>;
  contractBaseline?: Readonly<Record<string, number>>;
}

/**
 * Settles a quest claim: base reward plus the friends' share, the relic if
 * it is new, the claim recorded, and trust in the giver deepened by one.
 * Reaching full trust earns a one-time parting gift: a relic from the back
 * room the walker does not own yet. Pure, so hub and tests share settlement.
 */
/** Echoes a tribute costs at a given trust level. */
export function tributeCost(trust: number): number {
  return 100 * (trust + 1);
}

/** Trust-giftable relic ids: every def except the twelve commission relics. */
export function giftPoolIds(): string[] {
  const commissionIds = new Set([
    ...Object.values(RELIC_REQUESTS).map((r) => r.defId),
    ...Object.values(RELIC_REQUESTS_2).map((r) => r.defId),
  ]);
  return EQUIPMENT.map((def) => def.id).filter((id) => !commissionIds.has(id));
}

/** True when the vault already holds every giftable relic. */
export function giftPoolExhausted(vault: readonly string[]): boolean {
  const held = new Set(vault);
  return giftPoolIds().every((id) => held.has(id));
}

/** Reward items of every unclaimed quest, any resident (reserved from gifts). */
export function giftReserveIds(claimed: readonly string[]): string[] {
  return QUESTS.filter((q) => !claimed.includes(q.id) && q.rewardItem).map((q) => q.rewardItem!);
}

function maybeTrustGift(
  vault: Set<string>,
  gifted: Set<string>,
  npcId: string,
  newTrust: number,
  excludeIds: ReadonlySet<string> = new Set()
): string | undefined {
  if (newTrust < 3 || gifted.has(npcId)) return undefined;
  // A parting gift must never be a relic a resident is still waiting on as a
  // quest reward (or just handed over), and never a commission relic. The
  // scan rotates by a stable per-resident offset so gifts vary by resident.
  const pool = giftPoolIds();
  const residentIndex = Math.max(0, Object.keys(NPCS).indexOf(npcId));
  const start = pool.length > 0 ? (residentIndex * 5) % pool.length : 0;
  const gift = [...pool.slice(start), ...pool.slice(0, start)].find(
    (id) => !excludeIds.has(id) && !vault.has(id)
  );
  if (gift) {
    vault.add(gift);
    gifted.add(npcId);
  }
  return gift;
}

export function applyQuestClaim(
  meta: QuestClaimMeta,
  npcId: string,
  quest: QuestDef,
  now = Date.now(),
  bonusEchoes = 0,
  snapshot?: QuestSnapshot
): QuestClaimMeta & { gift?: string; rush: number; bonus: number } {
  if (meta.quests.claimed.includes(quest.id))
    throw new Error(`Quest '${quest.id}' has already been claimed`);
  const trust = trustLevel({ trust: meta.trust }, npcId);
  const vault = new Set(meta.vault);
  if (quest.rewardItem) vault.add(quest.rewardItem);
  const gifted = new Set(meta.trustGifted);
  const newTrust = Math.min(3, trust + 1);
  const gift = maybeTrustGift(
    vault,
    gifted,
    npcId,
    newTrust,
    new Set(giftReserveIds([...meta.quests.claimed, quest.id]))
  );
  // A stamped next-run contract replaces the wall-clock rush when the
  // caller supplies the claim snapshot; unstamped claims keep legacy rush.
  const rush =
    snapshot && meta.contractRuns?.[quest.id] !== undefined
      ? contractRushEchoes(
          quest,
          {
            runs: meta.runs ?? 0,
            trackedQuest: meta.trackedQuest,
            contractRuns: meta.contractRuns,
            contractBaseline: meta.contractBaseline,
          },
          snapshot
        )
      : rushBonus(quest.rewardEchoes, meta.quests.acceptedAt[quest.id], now);
  return {
    echoes:
      meta.echoes + quest.rewardEchoes + trustBonus(quest.rewardEchoes, trust) + rush + bonusEchoes,
    vault: [...vault],
    trust: { ...meta.trust, [npcId]: newTrust },
    quests: {
      accepted: meta.quests.accepted,
      claimed: [...meta.quests.claimed, quest.id],
      acceptedAt: meta.quests.acceptedAt,
    },
    trustGifted: [...gifted],
    gift,
    rush,
    bonus: bonusEchoes,
  };
}

export interface TributeMeta {
  echoes: number;
  vault: string[];
  trust: Record<string, number>;
  trustGifted: string[];
  /** NPC ids whose specific-relic request has already been answered. */
  relicRequests?: string[];
  /** NPC ids whose second relic commission has already been answered. */
  relicRequests2?: string[];
  /** Permanent reforge ranks; a relic handed over leaves its rank behind with it. */
  relicRanks?: Record<string, number>;
  /** The relic the Reliquary starts every expedition with, if any. */
  attunedRelic?: string | null;
  /** Resident whose favour is held; their heart cannot be tribute-bought back. */
  favour?: string | null;
  /** Claimed chapters; unclaimed quest rewards are reserved from gifts. */
  quests: { claimed: readonly string[] };
}

/** A resident's specific-relic request: one relic from the vault, handed over for good. */
export interface RelicRequestDef {
  defId: string;
  echoes: number;
  line: string;
}

/**
 * Every resident wants one particular relic for their own work. Handing it
 * over removes it from the vault, deepens trust by one heart and pays echoes,
 * so a player's collection becomes a set of errands rather than a trophy shelf.
 */
export const RELIC_REQUESTS: Record<string, RelicRequestDef> = {
  archivist: {
    defId: 'choir_staff',
    echoes: 140,
    line: 'A staff that still holds a voice in it. The index can quote what it hears.',
  },
  smith: {
    defId: 'void_cleaver',
    echoes: 150,
    line: 'A blade that cuts memory cleanly. I want to learn how it keeps an edge.',
  },
  gardener: {
    defId: 'bog_crown',
    echoes: 130,
    line: 'Something that grew in the mire and refused to stop. I have a bed for it.',
  },
  warden: {
    defId: 'colossus_plate',
    echoes: 160,
    line: 'A wall that learned to walk. My recruits should study the seams.',
  },
  lamplighter: {
    defId: 'tide_lens',
    echoes: 140,
    line: 'A lens from the drowned harbor. One lamp on the coast has been dark too long.',
  },
  hearthkeeper: {
    defId: 'ember_ward',
    echoes: 150,
    line: 'A ward that keeps an ember alive. The kitchen fire could use that coal.',
  },
};

export function requestForNpc(npcId: string): RelicRequestDef | undefined {
  return RELIC_REQUESTS[npcId];
}

/** Second commissions, offered once the first errand is delivered. */
export const RELIC_REQUESTS_2: Record<string, RelicRequestDef> = {
  archivist: {
    defId: 'crystal_mail',
    echoes: 250,
    line: 'Mail that catches the light without keeping it. The index needs something to hold the overflow.',
  },
  smith: {
    defId: 'ember_core',
    echoes: 350,
    line: 'A core that holds a forge-fire steady. I could keep a whole winter lit on that, if I had it.',
  },
  gardener: {
    defId: 'mire_talisman',
    echoes: 250,
    line: 'A ward from the wet dark. The tomatoes practically beg for it.',
  },
  warden: {
    defId: 'void_shroud',
    echoes: 350,
    line: 'A shroud that swallows light. My wall could learn a thing or two.',
  },
  lamplighter: {
    defId: 'clockwork_gear',
    echoes: 350,
    line: 'A gear that never tires. The harbor clock has been asking for one for years.',
  },
  hearthkeeper: {
    defId: 'soul_anchor',
    echoes: 250,
    line: 'Something that refuses to let go. The fire should have that stubbornness too.',
  },
};

/** The commission a resident is currently waiting on, stage 1 then stage 2. */
export function currentRelicRequest(
  meta: { relicRequests?: readonly string[]; relicRequests2?: readonly string[] },
  npcId: string
): (RelicRequestDef & { stage: 1 | 2 }) | undefined {
  if (!(meta.relicRequests ?? []).includes(npcId)) {
    const first = RELIC_REQUESTS[npcId];
    return first ? { ...first, stage: 1 } : undefined;
  }
  if (!(meta.relicRequests2 ?? []).includes(npcId)) {
    const second = RELIC_REQUESTS_2[npcId];
    return second ? { ...second, stage: 2 } : undefined;
  }
  return undefined;
}

/** Where a resident's relic request stands, for the hub card badge. */
export type RelicRequestStatus = 'none' | 'wanted' | 'ready' | 'done';

/** The last delivered commission once both stages are answered. */
export function completedRelicRequest(
  meta: { relicRequests?: readonly string[]; relicRequests2?: readonly string[] },
  npcId: string
): (RelicRequestDef & { stage: 2 }) | undefined {
  if (!(meta.relicRequests ?? []).includes(npcId)) return undefined;
  if (!(meta.relicRequests2 ?? []).includes(npcId)) return undefined;
  const second = RELIC_REQUESTS_2[npcId];
  return second ? { ...second, stage: 2 } : undefined;
}

export function relicRequestStatus(
  meta: { vault: string[]; relicRequests?: string[]; relicRequests2?: string[] },
  npcId: string
): RelicRequestStatus {
  const request = currentRelicRequest(meta, npcId);
  if (!request) return (meta.relicRequests ?? []).includes(npcId) ? 'done' : 'none';
  return meta.vault.includes(request.defId) ? 'ready' : 'wanted';
}

/** Whether delivering this defId keeps the vault copy (it is the resident's own quest reward). */
export function deliveryKeepsCopy(npcId: string, defId: string): boolean {
  return questsForNpcList(npcId).some((q) => q.rewardItem === defId);
}

/**
 * Settles a relic request: the wanted relic leaves the vault, echoes and one
 * heart of trust arrive, and the request is recorded so it cannot be farmed.
 * Returns undefined when the resident wants nothing, the vault lacks the relic
 * or the request is already answered.
 */
export function applyRelicRequest(
  meta: TributeMeta,
  npcId: string
): (TributeMeta & { gift?: string }) | undefined {
  const request = currentRelicRequest(meta, npcId);
  if (!request) return undefined;
  if (!meta.vault.includes(request.defId)) return undefined;
  const vault = new Set(meta.vault);
  // Converge delivery/claim ordering (wave 51): when the wanted relic is
  // this resident's own quest reward, delivery does not delete the only
  // copy — claim-then-deliver ends with the def vaulted, like deliver-then-claim.
  const isQuestReward = questsForNpcList(npcId).some((q) => q.rewardItem === request.defId);
  if (!isQuestReward) vault.delete(request.defId);
  const gifted = new Set(meta.trustGifted);
  const trust = trustLevel({ trust: meta.trust }, npcId);
  const newTrust = Math.min(3, trust + 1);
  const gift = maybeTrustGift(
    vault,
    gifted,
    npcId,
    newTrust,
    new Set([...giftReserveIds(meta.quests?.claimed ?? []), request.defId])
  );
  // The relic leaves for good, so its reforge rank and any attunement to it go
  // with it, exactly as selling it at Set Out does. Otherwise a later copy of
  // the same kind would come back already forged, and the Reliquary would keep
  // pointing at a relic the player no longer owns.
  const relicRanks = { ...(meta.relicRanks ?? {}) };
  delete relicRanks[request.defId];
  // Delivery refunds the FULL reforge spend (selling refunds half):
  // handing a forged relic over must not silently burn its ranks.
  const refund = reforgeSpendEchoes(meta, request.defId);
  return {
    echoes: meta.echoes + request.echoes + refund,
    vault: [...vault],
    trust: { ...meta.trust, [npcId]: newTrust },
    trustGifted: [...gifted],
    relicRequests:
      request.stage === 1 ? [...(meta.relicRequests ?? []), npcId] : (meta.relicRequests ?? []),
    relicRequests2:
      request.stage === 2 ? [...(meta.relicRequests2 ?? []), npcId] : (meta.relicRequests2 ?? []),
    relicRanks,
    attunedRelic: meta.attunedRelic === request.defId ? null : (meta.attunedRelic ?? null),
    quests: meta.quests,
    gift,
  };
}

/**
 * One practical line per resident about the road ahead, offered on their page
 * beside the task and the relic request.
 */
export const ROAD_HINTS: Record<string, string> = {
  archivist:
    'Fragments cluster near sealed doors. If a room looks empty, look up — the index always does.',
  smith: 'Every guardian flinches after its third swing. Learn the rhythm before you answer it.',
  gardener:
    'Clear a whole floor and the Sanctuary grows back stronger. The bonus is worth the extra room.',
  warden: 'Checkpoints bank what you carry. Descend a section before you gamble on a new relic.',
  lamplighter:
    'A graze is a near miss that feeds your flow. Step close, then step out — do not run away.',
  hearthkeeper:
    'Rest before a long descent. Elders say the stew remembers the section you survived.',
};

/**
 * Gift-giving: echoes for trust, one tribute per heart. Pure; the hub
 * checks the wallet before calling.
 */
export function applyTribute(
  meta: TributeMeta,
  npcId: string
): (TributeMeta & { gift?: string }) | undefined {
  const trust = trustLevel({ trust: meta.trust }, npcId);
  if (trust >= 3) return undefined;
  // A held favour pauses this resident's permanent stack; tribute cannot
  // buy the heart back until the favour expedition has been spent.
  if (meta.favour === npcId) return undefined;
  const cost = tributeCost(trust);
  if (meta.echoes < cost) return undefined;
  const vault = new Set(meta.vault);
  const gifted = new Set(meta.trustGifted);
  const newTrust = trust + 1;
  const gift = maybeTrustGift(
    vault,
    gifted,
    npcId,
    newTrust,
    new Set(giftReserveIds(meta.quests?.claimed ?? []))
  );
  return {
    echoes: meta.echoes - cost,
    vault: [...vault],
    trust: { ...meta.trust, [npcId]: newTrust },
    trustGifted: [...gifted],
    quests: meta.quests,
    gift,
  };
}

export function questStateFor(
  quest: QuestDef | undefined,
  accepted: boolean,
  claimed: boolean,
  progress: number
): QuestState {
  if (!quest || claimed) return 'done';
  if (accepted && progress >= quest.target) return 'ready';
  if (accepted) return 'accepted';
  return 'available';
}

export function npcStories(
  npcId: string,
  snapshot: QuestSnapshot,
  victories: number,
  questState: QuestState,
  trust = 0,
  hasClaimedChapter = false
): string[] {
  const heart = heartDialogue(npcId, trust);
  // Chapter-bound beats key off the chapter they describe, not the next
  // offer's state: once any chapter is claimed the first chapter's "done"
  // line shows and its "available" intro retires for good (wave 40 F3).
  const statePasses = (story: NpcStory): boolean => {
    if (story.questState === undefined) return true;
    if (story.questState === 'done') return hasClaimedChapter || questState === 'done';
    if (story.questState === 'available') return !hasClaimedChapter && questState === 'available';
    return story.questState === questState;
  };
  const authored = (NPC_STORIES[npcId] ?? [])
    .filter(
      (story) =>
        (story.minDepth === undefined || snapshot.depth >= story.minDepth) &&
        (story.minBosses === undefined || snapshot.bosses >= story.minBosses) &&
        (story.minVictories === undefined || victories >= story.minVictories) &&
        statePasses(story)
    )
    .map((story) => story.text);
  // The newest heart speaks first: earning a heart must audibly change the
  // conversation, not just add a line to the bottom of it.
  return heart ? [heart, ...authored] : authored;
}

/**
 * What a resident says once the walker has earned that many hearts with
 * them: one new line per heart level, so trust always sounds different
 * after it grows. Index 1 is the first heart, 3 the full three.
 */
export const HEART_DIALOGUES: Record<string, Readonly<Record<number, string>>> = {
  archivist: {
    1: 'One name filed under yours. The index is learning to spell Walker.',
    2: 'Two hearts in, and I have started a second shelf. It is all you, whichever way the pages fall.',
    3: 'Three hearts. You are not a borrower of names any more; you are family in the index, and family stays filed.',
  },
  smith: {
    1: 'You come back less broken than you left. That is worth a hammer-blow of respect.',
    2: 'I have your rhythm memorised now. My anvil rings different when you are the one who will swing next.',
    3: 'Three hearts, Walker. Anything on my rack is yours to borrow — and I do not lend the good edges lightly.',
  },
  gardener: {
    1: 'A cutting from the first bed, for your bag. Green things know a friend when one returns.',
    2: 'The bed you looked at twice has sprouted. Coincidence, the seeds insist. I know better.',
    3: 'Three hearts and every bed in the garden answers to your name now. Stay for the shade; you have earned it.',
  },
  warden: {
    1: 'One heart logged. The gate log has started underlining your visits — once.',
    2: 'Two hearts. I have moved your name above the line where the notices stop being warnings.',
    3: 'Three hearts, Walker. The gate holds open a breath longer for you than for anyone on record. Come back through it.',
  },
  lamplighter: {
    1: 'Your road-lamp burns a little steadier since you started coming back. I notice these things.',
    2: 'Two hearts in, and I trim one lamp with your name chalked on the glass. It has not gone out since.',
    3: 'Three hearts. Every lamp on my round knows your step now — they brighten before you reach them.',
  },
  hearthkeeper: {
    1: 'One heart, and I have saved you the chair that does not wobble. Mostly it does not wobble.',
    2: 'Two hearts. Your bowl is washed and waiting by the pot, and the pot knows it.',
    3: 'Three hearts at this table, love. Sit. Whatever the road did to you, it stops at this door.',
  },
};

/** The line a resident has newly earned at exactly this many hearts of trust. */
export function heartDialogue(npcId: string, trust: number): string | undefined {
  const level =
    typeof trust === 'number' && Number.isFinite(trust)
      ? Math.max(0, Math.min(MAX_TRUST, Math.floor(trust)))
      : 0;
  return level > 0 ? HEART_DIALOGUES[npcId]?.[level] : undefined;
}

/** Short lines residents call out while the walker lingers nearby. */
export const NPC_AMBIENT: Record<string, readonly string[]> = {
  archivist: ['Another name for the index, Walker.', 'The shelves remember what you forget.'],
  smith: ['Mind the edge. It minds you.', 'Bring me back something broken.'],
  gardener: ['Water the cuttings if you pass.', 'Green things first. Always.'],
  warden: ['Drill forms before you go.', 'The gate holds. See that you do.'],
  lamplighter: ['Keep to the lit road.', 'A trimmed lamp is a kept promise.'],
  hearthkeeper: ['Soup is on. Sit when you can.', 'Save me a story for supper.'],
};

/** Ambient line reacting to sanctuary state, or undefined when nothing speaks. */
export function stateAmbientLine(
  npcId: string,
  ctx: { restored: number; favourForNpc: boolean; relicReady: boolean }
): string | undefined {
  const relicLines: Record<string, string> = {
    archivist: 'That relic is still turning over in the light, you know.',
    smith: 'Still thinking about that piece. It would sit well on the wall rack.',
    gardener: 'I keep looking at the empty bed where that belongs.',
    warden: 'The gate remembers what it is owed. So do I.',
    lamplighter: 'There is a dark corner that keeps asking about it.',
    hearthkeeper: 'The fire keeps glancing at the door. It knows.',
  };
  if (ctx.relicReady) return relicLines[npcId];
  if (ctx.favourForNpc) return 'Call in that favour when you are ready. I have not forgotten.';
  if (ctx.restored >= 12) return 'Look at this place. We did this, you and I.';
  return undefined;
}
/**
 * Stories residents tell as the walker earns them: task-bound beats plus
 * recollections that unlock with depth, guardians and victories.
 */
export const NPC_STORIES: Record<string, readonly NpcStory[]> = {
  archivist: [
    {
      text: 'The index began as one shelf and a stubborn refusal to forget.',
      questState: 'available',
    },
    {
      text: 'Four names. You brought four names back. The shelf feels heavier already.',
      questState: 'done',
    },
    {
      text: 'Past the foundry the records go strange — pages fused to slag. Bring me what survives.',
      minDepth: 7,
    },
    {
      text: 'The tide took whole streets of names. If you walk the harbor, listen for them.',
      minDepth: 8,
    },
    { text: 'Guardians fall and the index grows teeth. Keep count for me.', minBosses: 5 },
    {
      text: 'A walker who wins comes home heavier. The shelf knows your step now.',
      minVictories: 1,
    },
    {
      text: 'The Gilded Reliquary keeps a ledger of every relic that passes through it. Bring back one line.',
      minDepth: 22,
    },
    {
      text: 'The first name is not in the index. It is the index. Bring it back carefully.',
      minDepth: 27,
    },
  ],
  smith: [
    {
      text: 'First hammer I ever held was my mother’s. Still rings true.',
      questState: 'available',
    },
    { text: 'Cinder work for cinder hands. You earned that edge.', questState: 'done' },
    {
      text: 'Storm steel is brittle until you fold the lightning out of it. The warlord never learned that.',
      minDepth: 15,
    },
    {
      text: 'Bring me a blademaster’s sword if you best one. I want to study the drowning in it.',
      minBosses: 3,
    },
    {
      text: 'Reliquary steel rings like a bell with no tongue. Bring me a shard and I will forge the answer.',
      minDepth: 22,
    },
  ],
  gardener: [
    {
      text: 'The first cutting I planted here died. The second one refused to.',
      questState: 'available',
    },
    {
      text: 'Four gardens green again. The sanctuary breathes easier, and so do I.',
      questState: 'done',
    },
    {
      text: 'Bloom petals close at night and dream of the mire. Do not ask how I know.',
      minDepth: 14,
    },
    { text: 'Frost moss only roots where something brave stood still. Like you.', minDepth: 11 },
    {
      text: 'The Salt Orchard grows fruit that tastes of the road home. I have never managed to keep one alive here.',
      minDepth: 23,
    },
  ],
  warden: [
    {
      text: 'Eight sections. That is the furthest any walker got before you. Beat it.',
      questState: 'available',
    },
    {
      text: 'Eight sections, reached and returned from. The gate log has your name underlined twice.',
      questState: 'done',
    },
    {
      text: 'The spire drills day and night. Match their forms and their warlord falls like any recruit.',
      minDepth: 15,
    },
    { text: 'Five guardians down. The road behind you is quiet. Good.', minBosses: 5 },
    {
      text: 'The reliquary gate does not open for strength. It opens for a walker who has kept a promise.',
      minDepth: 22,
    },
    {
      text: 'Past the Keeper there is no gate. That is what worries me. Come back through the one you left.',
      minDepth: 26,
    },
  ],
  lamplighter: [
    {
      text: 'Every lamp here was lit from one flame, carried out of the first dark.',
      questState: 'available',
    },
    { text: 'Five guardians quiet. My rounds are a walk in the park now.', questState: 'done' },
    {
      text: 'The harbor lamps burn green ever since the tide came. Still counts as lit.',
      minDepth: 8,
    },
    { text: 'A victor’s lamp burns a shade brighter. I can always tell.', minVictories: 1 },
    {
      text: 'Salt-white lamps burn without oil. I have stopped asking the orchard why.',
      minDepth: 23,
    },
  ],
  hearthkeeper: [
    {
      text: 'The stew recipe is older than the forgetting. The forgetting never got the recipe.',
      questState: 'available',
    },
    { text: 'Twelve sections of stories. You have fed this house for a year.', questState: 'done' },
    {
      text: 'Blademasters ate here once, before the harbor drowned. Terrible tippers, wonderful swordsmen.',
      minDepth: 8,
    },
    {
      text: 'Storm knights drink their soup cold and standing up. I allow it. Barely.',
      minDepth: 15,
    },
    {
      text: 'The reliquary road is long enough to make a stew of its own. Bring me the story that goes with it.',
      minDepth: 22,
    },
  ],
};

/** The meta-shaped subset the snapshot can read when the caller has it. */
export interface QuestSource extends SanctuaryProgress {
  vault?: readonly string[];
  trust?: Readonly<Record<string, number>>;
  eliteKills?: number;
}

export function questSnapshot(
  fragments: readonly string[],
  kills: number,
  progress: QuestSource,
  depth = 0,
  bosses = 0
): QuestSnapshot {
  const realFragments = new Set(MEMORY_FRAGMENTS.map((fragment) => fragment.id));
  return {
    fragments: new Set(fragments.filter((id) => realFragments.has(id))).size,
    kills,
    restored: restoredLevels(progress),
    depth,
    bosses,
    elites: Math.max(0, progress.eliteKills ?? 0),
    relics: new Set(progress.vault ?? []).size,
    trust: trustHearts(progress.trust),
  };
}

/** Uncapped objective value, so bonus tiers can read past the base target. */
export function questRawProgress(def: QuestDef, snapshot: QuestSnapshot): number {
  const raw =
    def.kind === 'fragments'
      ? snapshot.fragments
      : def.kind === 'kills'
        ? snapshot.kills
        : def.kind === 'restored'
          ? snapshot.restored
          : def.kind === 'depth'
            ? snapshot.depth
            : def.kind === 'bosses'
              ? snapshot.bosses
              : def.kind === 'elites'
                ? snapshot.elites
                : def.kind === 'relics'
                  ? snapshot.relics
                  : snapshot.trust;
  return Math.max(0, Math.floor(raw));
}

export function questProgress(def: QuestDef, snapshot: QuestSnapshot): number {
  return Math.min(def.target, questRawProgress(def, snapshot));
}

/**
 * Optional bonus tier: 20% past the base target (clamped to what the game can
 * actually deliver) pays 40% of the base echoes on top. It gives every quest a
 * reason to be pushed a little further instead of claimed at the first tick.
 */
const QUEST_BONUS_CAPS: Record<QuestKind, number> = {
  fragments: 40,
  kills: 9999,
  restored: 12,
  depth: 26,
  bosses: 99,
  elites: 999,
  relics: 28,
  trust: 18,
};

export function questBonus(def: QuestDef): { target: number; echoes: number } | undefined {
  const target = Math.min(QUEST_BONUS_CAPS[def.kind], Math.ceil(def.target * 1.2));
  if (target <= def.target) return undefined;
  return { target, echoes: Math.round(def.rewardEchoes * 0.4) };
}

export function questBonusReached(def: QuestDef, snapshot: QuestSnapshot): boolean {
  const bonus = questBonus(def);
  return !!bonus && questRawProgress(def, snapshot) >= bonus.target;
}

/** "Chapter 2 of 3" for a resident's task, used by the journal and board. */
export function questChapterLabel(def: QuestDef): string {
  const chapters = questsForNpcList(def.npcId);
  const index = chapters.findIndex((chapter) => chapter.id === def.id);
  return `Chapter ${Math.max(1, index + 1)} of ${chapters.length}`;
}

/** Kept for callers that only need one structure's level. */
export function structureLevel(progress: SanctuaryProgress, id: string): number {
  return restorationLevel(progress, id);
}
