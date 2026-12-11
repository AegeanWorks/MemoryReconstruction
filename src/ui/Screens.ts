/**
 * Full-screen menus. Each builder returns an element; `Screens` shows one at
 * a time on top of the HUD.
 */
import { WEAPON_ART_COOLDOWN } from '../sim/player';
import spriteAtlas from '@data/sprite_atlas.json';
import {
  CORE_MEMORIES,
  FLOOR_PLANS,
  MEMORY_FRAGMENTS,
  bestiaryDetail,
  bestiaryEntries,
  bestiaryProgress,
  biomeInfo,
  enemyDef,
  filterBestiary,
  fragmentHabitat,
  memoriesProgress,
  type BestiaryFilter,
} from '../sim/content';
import { applyAspect } from '../sim/aspects';
import { displayHealth } from './Hud';
import {
  FEATS,
  difficultyMultiplier,
  earnedFeatCount,
  featProgress,
  type FeatDef,
} from '../sim/feats';
import { featPermanentBonus, heartMaxBonus, questPermanentBonus } from '../sim/bonuses';
import {
  EQUIPMENT_SLOTS,
  INVENTORY_SLOTS,
  REFORGE_STEP,
  activeSets,
  applyEquipment,
  equipmentDef,
  isJunkCommon,
  reforgeScale,
  scaledModValue,
  weaponAllows,
  isStatGain,
  isStrictUpgrade,
  relicSellShards,
  setForRelic,
  wornSetCount,
  type EquipmentItem,
  type EquipmentRarity,
  type EquipmentSlot,
  type EquipmentSlots,
} from '../sim/equipment';
import {
  NPCS,
  QUESTS,
  claimedChapterCount,
  nextQuestForNpc,
  questBoardEntries,
  firstSectionForSpecies,
  questBonus,
  questChapterLabel,
  questProgress,
  questRawProgress,
  questRewardNote,
  questsForNpcList,
  relicRequestStatus,
  trustHearts,
  currentRelicRequest,
  type DailyBounty,
  type QuestDef,
  type QuestSnapshot,
} from '../sim/quests';
import {
  ASPECTS,
  CAIRN_COST,
  CAIRN_MAX,
  cairnGrantPerOffering,
  REFORGE_RANKS,
  RESTORATIONS,
  TOTAL_RESTORATION_LEVELS,
  cairnCost,
  cairnOfferings,
  checkpointDepths,
  dashTrainingCost,
  echoRuleNote,
  masterworkCost,
  masterworkLevel,
  nextRestorationCost,
  reforgeCost,
  relicRank,
  relicSellEchoes,
  restorationLevel,
  attuneBreaksSet,
  attunePieceCounts,
  attunedIsLive,
  restoredLevels,
  sectionNumber,
  startingKitPlan,
  type AspectId,
  favourGrantPreview,
  boonGrantPreview,
  type GrantPreview,
  type SanctuaryProgress,
  normalizeWeaponId,
} from '../sim/hub';
import { bankSummary, resonanceMultiplier, type RunState, type UpgradeChoice } from '../sim/run';
import { choiceArmed, deliberateClick } from './choiceGuard';
import {
  BUILDING_RESTORATIONS,
  SANCTUARY_BUILDINGS,
  SANCTUARY_STATIONS,
  portraitForNpc,
  type HubStationId,
} from '../sim/sanctuary';
import { computeStats, upgradeDef, type PlayerStats } from '../sim/upgrades';
import { WEAPONS, weaponDef } from '../sim/weapons';
import type { FloorObjectives, ShopItem, ShopItemId, World } from '../sim/world';
import { dailyModifier, type Meta, type Settings } from '../save/SaveStore';
import { assetUrl, button, h, relicIconUrl } from './dom';
import { drawMap, knownRooms, mapLegend } from './Minimap';
import { inventoryGrid, markSelected } from './InventoryGrid';
import { stanceArtId } from '../view/gearLook';
import { reliquaryCaption } from './reliquary';

/** Multiply a donor sheet by the species tint so codex art matches the live creature. */
const tintedSheetCache = new Map<string, Promise<string>>();
function tintedSheetUrl(url: string, tint: number): Promise<string> {
  if (tint === 0xffffff) return Promise.resolve(url);
  const key = `${url}|${tint.toString(16)}`;
  let pending = tintedSheetCache.get(key);
  if (!pending) {
    pending = new Promise<string>((resolve) => {
      const image = new Image();
      image.onload = () => {
        const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(url);
          return;
        }
        ctx.canvas.width = image.naturalWidth;
        ctx.canvas.height = image.naturalHeight;
        ctx.drawImage(image, 0, 0);
        const data = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
        const red = (tint >> 16) & 255;
        const green = (tint >> 8) & 255;
        const blue = tint & 255;
        for (let i = 0; i < data.data.length; i += 4) {
          data.data[i] = (data.data[i] * red) / 255;
          data.data[i + 1] = (data.data[i + 1] * green) / 255;
          data.data[i + 2] = (data.data[i + 2] * blue) / 255;
        }
        ctx.putImageData(data, 0, 0);
        resolve(ctx.canvas.toDataURL('image/png'));
      };
      image.onerror = () => resolve(url);
      image.src = url;
    });
    tintedSheetCache.set(key, pending);
  }
  return pending;
}

/**
 * A bestiary card's thumbnail: the first idle frame of the species' own sheet. Every sheet is a
 * 4x4 grid, so the card crops it by scaling the image to 400% inside a clipped box.
 */
function beastArt(id: string, seen: boolean): HTMLElement | null {
  const sprite = enemyDef(id).sprite;
  // The Mirror trials use the player's own sheet, which is not an atlas enemy.
  const sheet =
    sprite === 'mirror'
      ? {
          texture: (spriteAtlas.player.animations as Record<string, { texture: string }>).idle
            .texture,
        }
      : (spriteAtlas.enemies as Record<string, { texture: string } | undefined>)[sprite];
  if (!sheet) return null;
  const img = h('img', {
    src: assetUrl(sheet.texture),
    alt: '',
    draggable: 'false',
    loading: 'lazy',
  });
  const tint = enemyDef(id).tint ?? 0xffffff;
  if (tint !== 0xffffff)
    void tintedSheetUrl(assetUrl(sheet.texture), tint).then((src) => {
      img.src = src;
    });
  return h('span', { class: `beast-art${seen ? '' : ' sealed'}`, 'aria-hidden': 'true' }, img);
}

/** A tiny inline SVG as an image URL, for the two stall items that have no sprite on disk. */
function inlineIcon(body: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${body}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** Bombs are a dark sphere with a lit fuse; traps are a spiked plate. */
const BOMB_ICON = inlineIcon(
  '<defs><linearGradient id="bombShade" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#5a566e"/><stop offset="1" stop-color="#211f2b"/>' +
    '</linearGradient></defs>' +
    '<circle cx="15" cy="19" r="9" fill="url(#bombShade)" stroke="#8a86a0" stroke-width="1.5"/>' +
    '<ellipse cx="12" cy="15.5" rx="3" ry="2" fill="#8a86a0" opacity="0.75"/>' +
    '<path d="M8 16 Q10 12 13 12" fill="none" stroke="#cbd5e1" stroke-width="1" opacity="0.7"/>' +
    '<path d="M19 11 Q22 7 25 8" fill="none" stroke="#b88a4a" stroke-width="2" stroke-linecap="round"/>' +
    '<circle cx="26" cy="7.5" r="2.4" fill="#ffb347"/><circle cx="26" cy="7.5" r="1.1" fill="#fff3c4"/>'
);
const TRAP_ICON = inlineIcon(
  '<defs><linearGradient id="trapShade" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#6a667c"/><stop offset="1" stop-color="#2b2a36"/>' +
    '</linearGradient></defs>' +
    '<rect x="3" y="21" width="26" height="6" rx="1.5" fill="url(#trapShade)" stroke="#8a86a0" stroke-width="1.3"/>' +
    '<path d="M6 21 L8.5 9 L11 21 M13.5 21 L16 7 L18.5 21 M21 21 L23.5 9 L26 21" fill="url(#trapShade)" stroke="#cbd5e1" stroke-width="1"/>' +
    '<path d="M8.5 9 L8 12 H9 Z M16 7 L15.4 11 H16.6 Z M23.5 9 L23 12 H24 Z" fill="#e0523f"/>' +
    '<path d="M4 22 H28" stroke="#cbd5e1" stroke-width="0.8" opacity="0.6"/>'
);

/** The icon beside each stall item: the flask sprites, the memory chest, and the two drawn above. */
function shopIconUrl(id: ShopItemId): string {
  switch (id) {
    case 'health':
      return assetUrl('sprites/ui/health.png');
    case 'mana':
      return assetUrl('sprites/ui/mana.png');
    case 'bomb':
      return BOMB_ICON;
    case 'trap':
      return TRAP_ICON;
    default:
      return assetUrl('sprites/props/memory_chest.png');
  }
}

/** The Restore station reports how far the rebuilding has come; every other station keeps its line. */
function stationHint(id: string, hint: string, restored: number): string {
  if (id !== 'restoration') return hint;
  if (restored >= TOTAL_RESTORATION_LEVELS) return 'Every structure stands again.';
  return `${restored}/${TOTAL_RESTORATION_LEVELS} restored. ${hint}`;
}

/** The existing station sprite each Sanctuary place wears on its hub button. */
const STATION_ART: Readonly<Record<HubStationId, string>> = {
  restoration: 'hearth',
  training: 'training',
  meditation: 'meditation',
  noticeboard: 'notice',
  reliquary: 'vault',
  cairn: 'wellspring',
  aspect: 'bulwark',
  reforge: 'armory',
};

/** How long a destructive button stays armed before it resets. */
const CONFIRM_WINDOW_MS = 2600;

/**
 * A destructive action that arms on the first press and fires on the second, so one stray click
 * cannot sell a relic or end a run. It disarms itself after a short window, and if the screen is
 * closed before then the timer simply finds a detached element.
 */
export function confirmButton(
  label: string,
  confirmLabel: string,
  onConfirm: () => void,
  cls = 'btn'
): HTMLElement {
  let armed = false;
  const el = button(
    label,
    () => {
      if (!armed) {
        armed = true;
        // Capture here: callers may set aria-label after the button is built.
        const originalLabel = el.getAttribute('aria-label');
        el.textContent = confirmLabel;
        el.setAttribute('aria-label', confirmLabel);
        el.classList.add('danger');
        window.setTimeout(() => {
          if (!el.isConnected) return;
          armed = false;
          el.textContent = label;
          if (originalLabel === null) el.removeAttribute('aria-label');
          else el.setAttribute('aria-label', originalLabel);
          el.classList.remove('danger');
        }, CONFIRM_WINDOW_MS);
        return;
      }
      onConfirm();
    },
    cls
  );
  return el;
}

export class Screens {
  private current: HTMLElement | undefined;
  private keyHandler: ((e: KeyboardEvent) => void) | undefined;
  private noticeNode: HTMLElement | undefined;
  private pendingNotice: string | undefined;
  private noticeTimer: number | undefined;

  constructor(private readonly host: HTMLElement) {}

  get open(): boolean {
    return this.current !== undefined;
  }

  show(el: HTMLElement, onKey?: (e: KeyboardEvent) => void): void {
    this.close();
    // Sanctuary backdrops come from assetUrl so a subpath deployment still
    // finds them; CSS keeps only the variable reference.
    el.style.setProperty(
      '--sanctuary-bg',
      `url("${assetUrl('sprites/backgrounds/sanctuary.png')}")`
    );
    this.current = el;
    this.announce(el);
    this.renderNotice();
    // The confirmation belongs to this screen only; a later screen must not inherit it.
    this.pendingNotice = undefined;
    this.host.append(el);
    if (onKey) {
      this.keyHandler = onKey;
      window.addEventListener('keydown', onKey);
    }
    // Focus the first control so keyboard and gamepad-as-keyboard users can act at once. Inputs count:
    // Settings opens on the volume sliders, and Tab then runs through them in DOM order instead of
    // starting at the difficulty buttons and leaving the sliders behind.
    const isRegionPanel = (node: HTMLElement): boolean => node.getAttribute('role') === 'region';
    const focusables = [...el.querySelectorAll<HTMLElement>('button, .card, input, [tabindex]')];
    const first =
      focusables.find((node) => !node.matches(':disabled') && !isRegionPanel(node)) ??
      focusables.find((node) => !node.matches(':disabled'));
    if (first) {
      first.focus({ preventScroll: true });
      const r = first.getBoundingClientRect();
      const sr = el.getBoundingClientRect();
      if (r.top < sr.top || r.bottom > sr.bottom || r.left < sr.left || r.right > sr.right)
        first.scrollIntoView({ block: 'nearest' });
    }
  }

  /** Every screen replaces the canvas, so expose it as one named modal dialog. */
  private announce(el: HTMLElement): void {
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    const label =
      el.getAttribute('aria-label') ??
      [el.querySelector('.heading'), el.querySelector('.title')]
        .map((node) => node?.textContent?.trim())
        .find((text): text is string => !!text) ??
      'Memory Reconstruction';
    el.setAttribute('aria-label', label);
  }

  /** Show a short confirmation inside the open screen, where it is actually visible. */
  notice(text: string): void {
    this.pendingNotice = text;
    this.renderNotice();
    // Notices expire: a permanent overlay ends up covering footers and
    // leaking onto later screens.
    if (this.noticeTimer !== undefined) window.clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => {
      this.pendingNotice = undefined;
      this.noticeTimer = undefined;
      if (this.noticeNode) this.noticeNode.textContent = '';
    }, 2600);
  }

  private renderNotice(): void {
    if (!this.current || !this.pendingNotice) return;
    if (!this.noticeNode || this.noticeNode.parentElement !== this.current) {
      this.noticeNode = h('div', {
        class: 'screen-notice',
        role: 'status',
        'aria-live': 'polite',
      });
      this.current.append(this.noticeNode);
    }
    this.noticeNode.textContent = this.pendingNotice;
  }

  close(): void {
    this.current?.remove();
    this.noticeNode = undefined;
    this.current = undefined;
    if (this.keyHandler) window.removeEventListener('keydown', this.keyHandler);
    this.keyHandler = undefined;
  }
}

function minutes(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/**
 * The accessible name for a row button whose visible label repeats down a list
 * ("Enter", "Choose", "Track"). A screen reader announces the label, so it has
 * to name the row it acts on; the visible text stays short.
 */
export function rowActionLabel(verb: string, subject: string, detail?: string): string {
  return detail ? `${verb} ${subject} · ${detail}` : `${verb} ${subject}`;
}

/**
 * The line the relic sheet shows after Equip. Only a real equip may claim one:
 * a weapon-locked relic is refused by the sim (which also toasts the stance it
 * needs), and the sheet used to answer "Equipped X" beside that refusal.
 */
export function equipNote(
  outcome: 'equipped' | 'swapped' | 'locked' | 'missing',
  name: string,
  previousName?: string
): string {
  switch (outcome) {
    case 'missing':
      return 'That relic is no longer carried.';
    case 'locked':
      return `${name} stays in the bag until you switch to its stance.`;
    case 'swapped':
      return `Equipped ${name}; ${previousName} returned to the bag.`;
    case 'equipped':
      return `Equipped ${name}.`;
  }
}

/** Counts echoes in captions, singular only when exactly one is held. */
export function echoCount(n: number): string {
  return `${n} echo${n === 1 ? '' : 'es'}`;
}
/**
 * The checkpoint bank stores relic kinds, not items, so two copies of one relic
 * bank once. Every count the player reads has to say "kind" or a walker holding
 * two copies is told one relic is at risk while two would be lost.
 */
export function relicKinds(count: number): string {
  return `${count} relic kind${count === 1 ? '' : 's'}`;
}

/** The bag's checkpoint-bank line: what the Sanctuary knows, and what a fall would lose. */
export function bankNote(kept: number, atRisk: number): string {
  const keptPart = kept > 0 ? `${relicKinds(kept)} banked` : 'nothing banked yet';
  const riskPart =
    atRisk > 0
      ? `${atRisk} kind${atRisk === 1 ? '' : 's'} at risk until the next checkpoint`
      : 'every kind carried is banked';
  return `Checkpoint bank · ${keptPart} · ${riskPart}.`;
}

/**
 * The toast shown when a section entrance banks the carried relics. `fresh` is
 * how many kinds were new at this checkpoint, which is not the size of the bank.
 */
export function checkpointToast(section: number, fresh = 0): string {
  return fresh > 0
    ? `Checkpoint · Section ${section} · ${relicKinds(fresh)} banked`
    : `Checkpoint · Section ${section}`;
}

/**
 * The toast for a mid-section entrance that banked relics without unlocking a
 * checkpoint. Null when nothing new joined the bank, so no empty toast fires.
 * Names the fresh kinds and the bank's new total, because "1 relic kept" read
 * like the whole bank.
 */
export function bankToast(fresh: number, total: number): string | null {
  if (fresh <= 0) return null;
  return `Sanctuary bank · ${relicKinds(fresh)} kept · ${total} in the bank`;
}

/** Display names for the meditation boons, shared by the stone and the Set Out summary. */
export const BOON_NAMES: Record<'vitality' | 'edge' | 'flow', string> = {
  vitality: 'Steady Breath',
  edge: 'Sharper Intent',
  flow: 'Open Channel',
};

/**
 * The Set Out line for the one-shot starters this expedition will consume: the
 * Cairn's banked shards and the meditation boon. Null when neither is waiting,
 * so a player who never bought one sees no extra line.
 */
/** Difficulty enum as players see it everywhere ('Nightmare', not 'nightmare'). */
export function titleCaseDifficulty(d: string): string {
  return d.length > 0 ? d[0].toUpperCase() + d.slice(1) : d;
}

/** Hub best line: pooled best plus each played difficulty bucket. */
export function bestLineText(meta: {
  bestScore: number;
  bestScoreByDifficulty?: { story: number; normal: number; nightmare: number };
}): string {
  const finite = (v: number): number => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  const b = meta.bestScoreByDifficulty;
  const parts: string[] = [];
  let maxBucket = 0;
  if (b) {
    const story = finite(b.story);
    const normal = finite(b.normal);
    const nightmare = finite(b.nightmare);
    if (story > 0) parts.push(`Story ${story}`);
    if (normal > 0) parts.push(`Normal ${normal}`);
    if (nightmare > 0) parts.push(`Nightmare ${nightmare}`);
    maxBucket = Math.max(story, normal, nightmare);
  }
  const pooled = Math.max(finite(meta.bestScore), maxBucket);
  if (pooled > maxBucket) parts.push(`Best ever ${pooled}`);
  return parts.length > 0 ? parts.join(' · ') : '—';
}

/** Human text for a spill-aware grant, e.g. '+2 Aegis stacks' or '+1 Guard, +1 Aegis'. */
export function grantText(preview: GrantPreview): string {
  const name = (id: string): string => {
    try {
      return upgradeDef(id).name;
    } catch {
      return id;
    }
  };
  const parts: string[] = [];
  if (preview.primaryCount > 0)
    parts.push(`+${preview.primaryCount} ${name(preview.primary)} stacks`);
  if (preview.spill && preview.spillCount > 0)
    parts.push(`+${preview.spillCount} ${name(preview.spill)} stacks`);
  return parts.length > 0 ? parts.join(', ') : preview.primary ? 'no stacks (maxed)' : '+2 stacks';
}

export function starterNote(
  offerings: number,
  boon: 'vitality' | 'edge' | 'flow' | null | undefined,
  favour?: string | null,
  favourPreview?: GrantPreview,
  boonPreview?: GrantPreview,
  difficulty?: 'story' | 'normal' | 'nightmare'
): string | null {
  const parts: string[] = [];
  if (offerings > 0) {
    if (difficulty) {
      const shards = offerings * cairnGrantPerOffering(difficulty);
      parts.push(
        `${shards} starting shards (${offerings} Cairn offering${offerings === 1 ? '' : 's'})`
      );
    } else {
      parts.push(
        `${offerings * cairnGrantPerOffering('story')}/${offerings * cairnGrantPerOffering('normal')}/${offerings * cairnGrantPerOffering('nightmare')} starting shards (Story/Normal/Nightmare, ${offerings} Cairn offering${offerings === 1 ? '' : 's'})`
      );
    }
  }
  if (boon)
    parts.push(`the ${BOON_NAMES[boon]} boon${boonPreview ? ` (${grantText(boonPreview)})` : ''}`);
  if (favour)
    parts.push(
      `${NPCS[favour]?.name ?? 'A resident'}'s favour (${favourPreview ? grantText(favourPreview) : '+2 stacks'})`
    );
  if (parts.length === 0) return null;
  const what =
    parts.length <= 2
      ? parts.join(' and ')
      : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return `Setting out with ${what}; ${parts.length === 1 ? 'it is' : parts.length === 2 ? 'both are' : 'they are'} spent by this expedition.`;
}

export function titleScreen(opts: {
  meta: Meta;
  canContinue: boolean;
  onNew: () => void;
  onContinue: () => void;
  onMemories: () => void;
  onSaves: () => void;
  /** The save slot in play, shown on the Saves button. */
  slot: number;
  onSettings: () => void;
  onControls: () => void;
  onPrologue: () => void;
}): HTMLElement {
  const { meta } = opts;
  const recovered = memoriesProgress(meta.fragments).fragments;
  const continueBtn = opts.canContinue ? button('Continue', opts.onContinue) : null;
  return h(
    'div',
    { class: 'screen clear' },
    h('div', { class: 'subtitle' }, 'An action roguelike'),
    h('div', { class: 'title' }, 'Memory Reconstruction'),
    h('div', { class: 'subtitle' }, 'Walk the shattered world. Remember it whole.'),
    h(
      'div',
      { class: 'title-menu' },
      h(
        'div',
        { class: 'menu' },
        button('Enter the Sanctuary', opts.onNew, 'btn primary'),
        continueBtn ?? null,
        button(`Memories  ${recovered}/${MEMORY_FRAGMENTS.length}`, opts.onMemories),
        button('Prologue', opts.onPrologue),
        button(`Saves · Slot ${opts.slot}`, opts.onSaves),
        button('Settings', opts.onSettings),
        button('Controls', opts.onControls)
      )
    ),
    !opts.canContinue
      ? h('div', { class: 'meta-line' }, 'No expedition in progress. Enter the Sanctuary to begin.')
      : null,
    meta.runs > 0
      ? h(
          'div',
          { class: 'meta-line' },
          'Runs ',
          h('b', {}, `${meta.runs}`),
          '  ·  Deepest section ',
          h('b', {}, `${Math.min(meta.bestDepth, FLOOR_PLANS.length)}/${FLOOR_PLANS.length}`),
          '  ·  Victories ',
          h('b', {}, `${meta.victories}`)
        )
      : null
  );
}

function hubProgress(meta: Meta): SanctuaryProgress {
  return {
    echoes: meta.echoes,
    restorations: meta.restorations,
    checkpoint: meta.checkpoint,
    masterwork: meta.masterwork,
  };
}

/**
 * The opening story, told by the Keeper before the first descent. Walkers
 * learn why the world broke, what they carry back, and how to survive the
 * first rooms — then begin with the controls fresh in mind.
 */
export function prologueScreen(
  onBegin: () => void,
  onBack: () => void,
  confirmLabel = 'Begin the descent',
  touch = false
): HTMLElement {
  const beats: Array<[string, string]> = [
    [
      'The Breaking',
      'The world did not end in fire. It ended in forgetting. One by one the names went out of the index — ' +
        'a street, a harbour, a mountain order — until whole sections of the world simply stopped being remembered, and stopped being.',
    ],
    [
      'The Keeper',
      '“I keep what the world drops,” the Keeper says, pressing a lantern into your hands. “Walk down. Find what was lost. ' +
        'Bring me names, and I will write them back into the index. Bring me echoes, and the Sanctuary grows.”',
    ],
    [
      'The Walker',
      'You are a memory walker: the only kind of soul that can enter a forgotten section and come back. Strike with your blade, ' +
        'spend mana on bolts, dash through what would kill you, and drink from the flask when the red closes in.',
    ],
    [
      'The Road',
      'Rooms wake when you step deep inside — doors seal, waves come, crystals shatter for shards. Clear every hostile room, ' +
        'open the chest, and take the gate down. Die, and the run ends — but the Sanctuary, and everything you rebuilt, remains.',
    ],
  ];
  return h(
    'div',
    { class: 'screen' },
    h('div', { class: 'heading' }, 'Prologue'),
    h(
      'div',
      { class: 'subtitle' },
      'What the Keeper tells every walker, before the first descent.'
    ),
    h(
      'div',
      { class: 'panel', tabindex: '0', role: 'region', 'aria-label': 'Prologue' },
      ...beats.map(([title, text]) =>
        h('div', { class: 'memory' }, h('h5', {}, title), h('p', {}, text))
      ),
      h(
        'div',
        { class: 'gear-note' },
        touch
          ? 'Move with the left stick · Strike with the right stick · Bolt, Dash, Flask and Use buttons on the rail · Full list in Controls'
          : 'Move WASD · Strike LMB · Bolt RMB · Dash Space · Potion Q · Mana flask R · Interact E · Weapons 1/2/3 · Relics I · Map Tab · Pause Esc · Full list in Controls'
      )
    ),
    h(
      'div',
      { class: 'menu' },
      button(confirmLabel, onBegin, 'btn primary'),
      button('Back', onBack)
    )
  );
}

/** The rest place between expeditions: rebuild it with echoes, then set out. */
export function hubScreen(opts: {
  meta: Meta;
  canContinue: boolean;
  saved?: { depth: number; health: number; maxHealth: number };
  restCost: number;
  onRest: () => void;
  onExpedition: () => void;
  onContinue: () => void;
  onRebuild: (id: string) => void;
  onMasterwork?: (id: string) => void;
  onMemories: () => void;
  onSettings: () => void;
  onControls: () => void;
  onBack?: () => void;
}): HTMLElement {
  const { meta } = opts;
  const progress = hubProgress(meta);
  const restored = restoredLevels(progress);
  const rows = RESTORATIONS.map((def) => {
    const level = restorationLevel(progress, def.id);
    const cost = nextRestorationCost(progress, def.id);
    const mwCost = masterworkCost(progress, def.id);
    const mwLevel = masterworkLevel(progress, def.id);
    const canBuy = cost !== undefined && meta.echoes >= cost;
    const rebuild =
      cost !== undefined
        ? button(`Restore · ${cost} echoes`, () => opts.onRebuild(def.id), 'btn rebuild')
        : mwCost !== undefined
          ? button(
              `Masterwork · ${mwCost} echoes`,
              () => opts.onMasterwork?.(def.id),
              'btn rebuild'
            )
          : button(
              mwLevel >= 1 ? 'Masterwork done' : 'Fully restored',
              () => undefined,
              'btn rebuild'
            );
    rebuild.disabled =
      cost !== undefined ? !canBuy : mwCost !== undefined ? meta.echoes < mwCost : true;
    rebuild.setAttribute(
      'aria-label',
      cost !== undefined
        ? rowActionLabel('Restore', def.name, `${cost} echoes`)
        : mwCost !== undefined
          ? rowActionLabel('Masterwork', def.name, `${mwCost} echoes`)
          : rowActionLabel('Restore', def.name, mwLevel >= 1 ? 'masterwork done' : 'fully restored')
    );
    return h(
      'div',
      { class: `restoration${level > 0 ? ' lit' : ''}` },
      h(
        'div',
        { class: 'rest-head' },
        // Each structure's id is also its station sprite's name; unbuilt ones show dimmed.
        h('img', {
          class: 'rest-art',
          src: assetUrl(`sprites/props/station_${def.id}.png`),
          alt: '',
          draggable: 'false',
        }),
        h('span', { class: 'rest-name' }, def.name),
        h(
          'span',
          { class: 'rest-level' },
          `${level}/${def.maxLevel}${mwLevel >= 1 ? ' · masterwork' : ''}`
        )
      ),
      h('p', { class: 'rest-desc' }, def.description),
      h(
        'p',
        { class: 'rest-desc rest-room' },
        `Repairs ${
          Object.entries(BUILDING_RESTORATIONS)
            .filter(([, ids]) => ids.includes(def.id))
            .map(
              ([buildingId]) =>
                SANCTUARY_BUILDINGS.find((b) => b.id === buildingId)?.name ?? buildingId
            )
            .join(' and ') || 'the Sanctuary rooms'
        } inside: broken walls come down (four per room level; a room caps at level 2, so a second restoration feeding the same room may repair nothing new), then a lantern and banner at room level 1, then a rug and candles at room level 2 join the furniture.`
      ),
      mwCost !== undefined
        ? h(
            'p',
            { class: 'rest-desc' },
            'Masterwork: one more level of the effect above. When this upgrade is full, the extra stack spills to a second upgrade.'
          )
        : null,
      h('p', { class: 'rest-lore' }, def.lore),
      rebuild
    );
  });
  const continueBtn = opts.canContinue ? button('Continue Expedition', opts.onContinue) : null;
  const saved = opts.saved;
  const restBtn =
    saved && opts.canContinue
      ? button(`Rest · ${opts.restCost} echoes`, opts.onRest, 'btn rest')
      : null;
  if (restBtn)
    restBtn.disabled =
      !saved || opts.meta.echoes < opts.restCost || saved.health >= saved.maxHealth;
  return h(
    'div',
    {
      class: 'screen clear hub',
      style: `--restored:${(restored / TOTAL_RESTORATION_LEVELS).toFixed(3)}`,
    },
    h('div', { class: 'subtitle' }, 'Between Expeditions'),
    h('div', { class: 'title small' }, 'The Sanctuary'),
    h('div', { class: 'subtitle' }, 'Rest here. What you carry back rebuilds this place.'),
    h(
      'div',
      { class: 'hub-ledger' },
      h('span', {}, 'Echoes ', h('b', {}, `${meta.echoes}`)),
      h('span', {}, 'Restored ', h('b', {}, `${restored}/${TOTAL_RESTORATION_LEVELS}`)),
      h(
        'span',
        {},
        'Memories ',
        h('b', {}, `${memoriesProgress(meta.fragments).fragments}/${MEMORY_FRAGMENTS.length}`)
      ),
      h('span', {}, 'Checkpoint ', h('b', {}, `Section ${sectionNumber(meta.checkpoint)}`))
    ),
    h(
      'div',
      { class: 'rest-progress' },
      h('div', {
        class: 'rest-progress-fill',
        style: `width:${(restored / TOTAL_RESTORATION_LEVELS) * 100}%`,
      })
    ),
    h('div', { class: 'hub-grid' }, ...rows),
    saved && opts.canContinue
      ? h(
          'div',
          { class: 'hub-saved' },
          `Expedition waiting · Section ${saved.depth + 1} · ${displayHealth(saved.health, saved.maxHealth)}/${Math.round(saved.maxHealth)} HP`
        )
      : null,
    h(
      'div',
      { class: 'menu' },
      button('Set Out', opts.onExpedition, 'btn primary'),
      continueBtn,
      restBtn,
      button(
        `Memories  ${memoriesProgress(meta.fragments).fragments}/${MEMORY_FRAGMENTS.length}`,
        opts.onMemories
      ),
      button('Settings', opts.onSettings),
      button('Controls', opts.onControls),
      opts.onBack ? button('Back to the Sanctuary', opts.onBack) : null
    )
  );
}

/** The hub: a clean front door to the residents, stations and the gate. */
export function sanctuaryScreen(opts: {
  meta: Meta;
  canContinue: boolean;
  saved?: { depth: number; health: number; maxHealth: number };
  restCost: number;
  onEnter: (buildingId: string) => void;
  onRestoration: () => void;
  onTraining: () => void;
  onMeditation: () => void;
  onQuests: () => void;
  onReliquary: () => void;
  onCairn: () => void;
  onAspect: () => void;
  onReforge: () => void;
  onExpedition: () => void;
  onContinue: () => void;
  onRest: () => void;
  onMemories: () => void;
  onSettings: () => void;
  onControls: () => void;
  onTitle: () => void;
  onReplay: (seed: number, difficulty?: 'story' | 'normal' | 'nightmare') => void;
  /** Opens the dedicated Feats menu; omitted by older callers/tests. */
  onFeats?: () => void;
}): HTMLElement {
  const { meta } = opts;
  const progress = hubProgress(meta);
  const restored = restoredLevels(progress);

  const snapshot: QuestSnapshot = {
    fragments: memoriesProgress(meta.fragments).fragments,
    kills: meta.kills,
    restored: restoredLevels(hubProgress(meta)),
    depth: meta.bestDepth,
    bosses: meta.bossKills,
    elites: meta.eliteKills,
    relics: new Set(meta.vault).size,
    trust: trustHearts(meta.trust),
  };
  const cards = SANCTUARY_BUILDINGS.map((building) => {
    const npc = NPCS[building.id];
    const quest = nextQuestForNpc(building.id, meta.quests.claimed);
    const accepted = !!quest && meta.quests.accepted.includes(quest.id);
    const claimed = !!quest && meta.quests.claimed.includes(quest.id);
    const progress = quest ? questProgress(quest, snapshot) : 0;
    const badge = !quest
      ? questsForNpcList(building.id).length > 0 &&
        questsForNpcList(building.id).every((q) => meta.quests.claimed.includes(q.id))
        ? h('span', { class: 'quest-badge done' }, 'Completed')
        : null
      : claimed
        ? h('span', { class: 'quest-badge done' }, 'Completed')
        : accepted && progress >= quest.target
          ? h('span', { class: 'quest-badge ready' }, 'Ready to claim')
          : accepted
            ? h('span', { class: 'quest-badge active' }, `${progress}/${quest.target}`)
            : h('span', { class: 'quest-badge new' }, 'New task');
    const request = currentRelicRequest(meta, building.id);
    const requestState = relicRequestStatus(meta, building.id);
    const requestBadge =
      requestState === 'done'
        ? h('span', { class: 'quest-badge done' }, 'Relic given')
        : !request || requestState === 'none'
          ? null
          : requestState === 'ready'
            ? h('span', { class: 'quest-badge ready' }, `Give ${equipmentDef(request.defId).name}`)
            : h(
                'span',
                { class: 'quest-badge relic' },
                `Wants ${equipmentDef(request.defId).name}`
              );
    const enter = button(
      'Enter',
      () => opts.onEnter(building.id),
      'btn small primary building-enter'
    );
    enter.setAttribute('aria-label', rowActionLabel('Enter', building.name));
    return h(
      'div',
      { class: 'building-card', 'data-building': building.id },
      h(
        'div',
        { class: 'building-art' },
        h('img', {
          src: assetUrl(`sprites/props/${building.facade}.png`),
          alt: '',
          loading: 'lazy',
          draggable: 'false',
        }),
        h('img', {
          class: 'building-badge',
          src: assetUrl(`sprites/props/${building.cardProp}.png`),
          alt: '',
          loading: 'lazy',
          draggable: 'false',
        }),
        npc
          ? h('img', {
              class: 'building-portrait',
              src: assetUrl(`sprites/props/${portraitForNpc(building.id)}.png`),
              alt: npc.name,
              loading: 'lazy',
              draggable: 'false',
            })
          : null
      ),
      h(
        'div',
        { class: 'building-copy' },
        h('div', { class: 'building-name' }, building.name),
        h('div', { class: 'building-role' }, building.role),
        h('div', { class: 'building-blurb' }, building.blurb),
        h('div', { class: 'building-badges' }, badge, requestBadge)
      ),
      enter
    );
  });

  const stationActions: Record<HubStationId, () => void> = {
    restoration: opts.onRestoration,
    training: opts.onTraining,
    meditation: opts.onMeditation,
    noticeboard: opts.onQuests,
    reliquary: opts.onReliquary,
    cairn: opts.onCairn,
    aspect: opts.onAspect,
    reforge: opts.onReforge,
  };

  const stations = SANCTUARY_STATIONS.map((station) => {
    const el = button('', () => stationActions[station.id](), 'btn station-button');
    el.dataset.station = station.id;
    el.setAttribute(
      'aria-label',
      `${station.name} · ${stationHint(station.id, station.hint, restored)}`
    );
    const art = STATION_ART[station.id];
    if (art) {
      el.append(
        h('img', {
          class: 'station-icon',
          src: assetUrl(`sprites/props/station_${art}.png`),
          alt: '',
          draggable: 'false',
        })
      );
    }
    el.append(
      h(
        'span',
        { class: 'station-text' },
        h('span', { class: 'station-name' }, station.name),
        h('span', { class: 'station-hint' }, stationHint(station.id, station.hint, restored))
      )
    );
    return el;
  });

  // A fresh save has no run to continue or rest; do not show dead actions.
  const continueBtn = opts.canContinue
    ? button('Continue Expedition', opts.onContinue, 'btn')
    : null;
  const restBtn =
    opts.saved &&
    opts.canContinue &&
    opts.meta.echoes >= opts.restCost &&
    opts.saved.health < opts.saved.maxHealth
      ? button(`Rest · ${opts.restCost} echoes`, opts.onRest, 'btn')
      : null;

  return h(
    'div',
    {
      class: 'screen sanctuary-hub',
      style: `--restored:${(restored / TOTAL_RESTORATION_LEVELS).toFixed(3)}`,
    },
    h(
      'div',
      { class: 'hub-head' },
      // Scenery either side of the title: the walker idling, and the hearth they rest beside.
      h('span', {
        class: 'hub-walker',
        'aria-hidden': 'true',
        style: `background-image:url(${assetUrl('sprites/player/idle.png')})`,
      }),
      h('img', {
        class: 'hub-hearth',
        src: assetUrl('sprites/props/station_hearth.png'),
        alt: '',
        draggable: 'false',
      }),
      h('div', { class: 'subtitle' }, 'Between Expeditions'),
      h('div', { class: 'title small' }, 'The Sanctuary'),
      h(
        'div',
        { class: 'hub-ledger' },
        h('span', {}, 'Echoes ', h('b', {}, `${meta.echoes}`)),
        h('span', {}, 'Restored ', h('b', {}, `${restored}/${TOTAL_RESTORATION_LEVELS}`)),
        h(
          'span',
          {},
          'Memories ',
          h('b', {}, `${memoriesProgress(meta.fragments).fragments}/${MEMORY_FRAGMENTS.length}`)
        ),
        h('span', {}, 'Checkpoint ', h('b', {}, `Section ${sectionNumber(meta.checkpoint)}`)),
        h(
          'span',
          {},
          h(
            'b',
            {},
            bestLineText(meta).includes('Best ever')
              ? bestLineText(meta)
              : `Best ${bestLineText(meta)}`
          )
        ),
        h('span', {}, 'Best flow ', h('b', {}, flowLabel(meta.bestResonance))),
        h(
          'span',
          {},
          'Daily streak ',
          h(
            'b',
            {},
            `${meta.daily.streak}${meta.daily.bestStreak > meta.daily.streak ? ` (best ${meta.daily.bestStreak})` : ''}`
          )
        )
      ),
      h(
        'div',
        { class: 'rest-progress' },
        h('div', {
          class: 'rest-progress-fill',
          style: `width:${(restored / TOTAL_RESTORATION_LEVELS) * 100}%`,
        })
      )
    ),
    h('div', { class: 'section-label' }, 'Residents'),
    h('div', { class: 'building-grid' }, ...cards),
    h('div', { class: 'section-label' }, `Feats · ${earnedFeatCount(meta.feats)}/${FEATS.length}`),
    h(
      'div',
      {
        class: 'panel feats-panel',
        tabindex: '0',
        role: 'region',
        'aria-label': 'Feats',
      },
      // At one hundred feats the hub strip lists only what is earned; the
      // Feats menu carries the whole ladder.
      ...(meta.feats.length === 0
        ? [h('span', { class: 'feat locked' }, 'No feats yet — open the Feats menu')]
        : []),
      ...FEATS.filter((feat) => meta.feats.includes(feat.id)).map((feat) => {
        const unlocked = meta.feats.includes(feat.id);
        const progress = unlocked
          ? null
          : featProgress(feat.id, {
              kills: meta.kills,
              bestDepth: meta.bestDepth,
              bestResonance: meta.bestResonance,
              victories: meta.victories,
              vaultSize: new Set(meta.vault).size,
              fragments: memoriesProgress(meta.fragments).fragments,
              bossKills: meta.bossKills,
              eliteKills: meta.eliteKills,
            });
        // The hub strip stays compact (names + progress); the words and the
        // permanent bonus live in the Feats menu (featsScreen below).
        return h(
          'span',
          { class: unlocked ? 'feat unlocked' : 'feat locked', title: feat.text },
          unlocked
            ? feat.name
            : progress
              ? `${feat.name} · ${progress.current}/${progress.target}`
              : feat.name
        );
      })
    ),
    meta.lastRun
      ? h(
          'div',
          { class: 'meta-line' },
          `Last expedition · Section ${meta.lastRun.depth + 1} · score ${meta.lastRun.score}${
            meta.lastRun.difficulty ? ` · ${titleCaseDifficulty(meta.lastRun.difficulty)}` : ''
          } · ${meta.lastRun.won ? 'the world remembers' : 'forgotten — the deep keeps the rest'}`
        )
      : null,
    meta.runHistory.length > 0
      ? h(
          'div',
          {
            class: 'panel feats-panel',
            tabindex: '0',
            role: 'region',
            'aria-label': 'Past expeditions',
          },
          h('div', { class: 'gear-name' }, 'Past expeditions · last five kept'),
          ...[...meta.runHistory]
            .slice(-5)
            .reverse()
            .map((entry) =>
              h(
                'span',
                { class: 'history-entry' },
                h(
                  'span',
                  { class: entry.won ? 'feat unlocked' : 'feat locked', title: entry.date },
                  `S${entry.depth + 1} · ${entry.score} ${entry.won ? '✓' : ''}${entry.difficulty ? ` · ${titleCaseDifficulty(entry.difficulty)}` : ''}`
                ),
                entry.seed !== undefined
                  ? (() => {
                      const replay = button(
                        'Replay',
                        () => opts.onReplay(entry.seed!, entry.difficulty),
                        'btn small'
                      );
                      const spendNote = starterNote(
                        meta.offerings ?? 0,
                        meta.boon,
                        meta.favour,
                        favourGrantPreview(meta),
                        boonGrantPreview(meta),
                        entry.difficulty ?? meta.settings.difficulty
                      );
                      replay.title = `${
                        entry.difficulty
                          ? `Run it back on ${titleCaseDifficulty(entry.difficulty)} on the same seed`
                          : 'Run it back on the same seed at current settings'
                      }${spendNote ? ` · ${spendNote}` : ''}`;
                      replay.setAttribute(
                        'aria-label',
                        rowActionLabel(
                          'Replay',
                          `Section ${entry.depth + 1}, score ${entry.score}`,
                          `${
                            entry.difficulty
                              ? `seed ${entry.seed} on ${titleCaseDifficulty(entry.difficulty)}`
                              : `seed ${entry.seed} at current settings`
                          }${spendNote ? `, spends ${spendNote}` : ''}`
                        )
                      );
                      return replay;
                    })()
                  : null
              )
            )
        )
      : null,
    h(
      'div',
      { class: 'hub-lower' },
      h(
        'div',
        { class: 'hub-places' },
        h('div', { class: 'section-label' }, 'Places'),
        h('div', { class: 'station-row' }, ...stations)
      ),
      h(
        'div',
        { class: 'hub-expedition' },
        h('div', { class: 'section-label' }, 'Expedition'),
        h(
          'div',
          { class: 'hub-actions' },
          opts.saved && opts.canContinue
            ? h(
                'div',
                { class: 'hub-saved' },
                `Expedition waiting · Section ${opts.saved.depth + 1} · ${displayHealth(opts.saved.health, opts.saved.maxHealth)}/${Math.round(opts.saved.maxHealth)} HP`
              )
            : h('div', { class: 'hub-saved quiet' }, 'No expedition in progress.'),
          button('Set Out', opts.onExpedition, 'btn primary'),
          continueBtn,
          restBtn
        )
      )
    ),
    h(
      'div',
      { class: 'hub-footer' },
      button('Memories', opts.onMemories, 'btn small'),
      opts.onFeats ? button('Feats menu', opts.onFeats, 'btn small') : null,
      button('Settings', opts.onSettings, 'btn small'),
      button('Controls', opts.onControls, 'btn small'),
      button('Title Screen', opts.onTitle, 'btn small')
    )
  );
}

/** The Feats menu: the whole mastery ladder, each feat's words, progress and permanent bonus. */
export function featsScreen(opts: { meta: Meta; onBack: () => void }): HTMLElement {
  const { meta } = opts;
  const earned = new Set(meta.feats);
  const cards = FEATS.map((feat) => {
    const done = earned.has(feat.id);
    const progress = done
      ? undefined
      : featProgress(feat.id, {
          kills: meta.kills,
          bestDepth: meta.bestDepth,
          bestResonance: meta.bestResonance,
          victories: meta.victories,
          vaultSize: new Set(meta.vault).size,
          fragments: memoriesProgress(meta.fragments).fragments,
          bossKills: meta.bossKills,
          eliteKills: meta.eliteKills,
        });
    const bonus = featPermanentBonus(feat.id);
    return h(
      'div',
      { class: `feat-card${done ? ' earned' : ''}` },
      h(
        'div',
        { class: 'feat-card-head' },
        h('span', { class: 'feat-card-name' }, feat.name),
        h(
          'span',
          { class: done ? 'feat-earned' : 'feat-locked-label' },
          done ? '◆ Earned' : 'Locked'
        )
      ),
      h('p', { class: 'feat-card-text' }, feat.text),
      progress
        ? h(
            'div',
            { class: 'feat-card-progress' },
            h('div', {
              class: 'feat-card-progress-fill',
              style: `width:${Math.round((progress.current / progress.target) * 100)}%`,
            }),
            h(
              'span',
              { class: 'feat-card-progress-count' },
              `${progress.current}/${progress.target}`
            )
          )
        : null,
      bonus ? h('div', { class: 'feat-card-bonus' }, `Permanent: ${bonus.text}`) : null
    );
  });
  return h(
    'div',
    { class: 'screen hub feats-screen' },
    h('div', { class: 'heading' }, 'Feats'),
    h(
      'div',
      { class: 'subtitle' },
      `${earnedFeatCount(meta.feats)} of ${FEATS.length} earned · every feat pays a permanent bonus`
    ),
    h('div', { class: 'feats-menu-grid' }, ...cards),
    h('div', { class: 'menu' }, button('Back', opts.onBack, 'btn primary'))
  );
}

/** Choose which vault relic is guaranteed to start every expedition. */
export function reliquaryScreen(opts: {
  meta: Meta;
  onAttune: (defId: string | null) => void;
  onBack: () => void;
}): HTMLElement {
  // Imported metas can carry removed relic ids; only shelf entries count.
  const realIds = opts.meta.vault.filter((defId) => {
    try {
      equipmentDef(defId);
      return true;
    } catch {
      return false;
    }
  });
  const attuned =
    opts.meta.attunedRelic && realIds.includes(opts.meta.attunedRelic)
      ? opts.meta.attunedRelic
      : null;
  const attunedLive = attunedIsLive(realIds, attuned, normalizeWeaponId(opts.meta.startingWeapon));
  const shownAttuned = attunedLive ? attuned : null;
  const rows = realIds
    .map((defId) => {
      try {
        return { defId, def: equipmentDef(defId) };
      } catch {
        return null;
      }
    })
    .filter((row): row is { defId: string; def: ReturnType<typeof equipmentDef> } => row !== null)
    .map(({ defId, def }) => {
      const isAttuned = attuned === defId;
      const live = weaponAllows(def, normalizeWeaponId(opts.meta.startingWeapon));
      const breaksSet =
        live &&
        !isAttuned &&
        attuneBreaksSet(
          realIds,
          normalizeWeaponId(opts.meta.startingWeapon),
          opts.meta.relicRanks,
          opts.meta.attunedRelic,
          defId
        );
      const [piecesFrom, piecesTo] = live
        ? attunePieceCounts(
            realIds,
            normalizeWeaponId(opts.meta.startingWeapon),
            opts.meta.relicRanks,
            opts.meta.attunedRelic,
            defId
          )
        : [0, 0];
      const piecesSpan =
        piecesTo !== piecesFrom
          ? h('span', { class: 'attuned-chip neutral' }, `Set pieces ${piecesFrom} → ${piecesTo}`)
          : null;
      const stanceName = normalizeWeaponId(opts.meta.startingWeapon);
      const attune = live
        ? button('Attune', () => opts.onAttune(defId), 'btn small')
        : button(
            `Needs ${stanceName[0].toUpperCase() + stanceName.slice(1)}`,
            () => undefined,
            'btn small'
          );
      attune.disabled = !live;
      attune.setAttribute(
        'aria-label',
        live
          ? rowActionLabel('Attune', def.name)
          : rowActionLabel('Attune', def.name, `needs ${stanceName}`)
      );
      return h(
        'div',
        { class: `gear-row ${def.rarity}${isAttuned ? ' attuned' : ' not-attuned'}` },
        h('span', { class: 'gear-slot' }, relicIcon(defId), def.slot),
        h(
          'div',
          { class: 'gear-copy' },
          h(
            'div',
            { class: 'gear-name' },
            `${def.name}${relicRank(opts.meta, defId) > 0 ? ` +${relicRank(opts.meta, defId)}` : ''}`,
            rarityTag(def.rarity)
          ),
          h(
            'div',
            { class: 'gear-desc' },
            modSummary(def.mods, reforgeScale(relicRank(opts.meta, defId)))
          )
        ),
        h(
          'div',
          { class: 'gear-actions' },
          isAttuned
            ? h(
                'span',
                {},
                h('span', { class: 'attuned-chip' }, 'Attuned'),
                button('Clear', () => opts.onAttune(null), 'btn small')
              )
            : breaksSet
              ? h(
                  'span',
                  {},
                  h('span', { class: 'attuned-chip' }, 'Breaks a set bonus'),
                  piecesSpan,
                  attune
                )
              : piecesSpan
                ? h('span', {}, piecesSpan, attune)
                : attune
        )
      );
    });

  const homeNote = homeStayNote(
    [...vaultCarryPlan(opts.meta).values()].filter((state) => state === 'home').length
  );

  return h(
    'div',
    { class: 'screen place-screen' },
    h('div', { class: 'heading' }, 'The Reliquary'),
    h(
      'div',
      { class: 'subtitle' },
      'One relic can be attuned to answer your call the moment an expedition begins.'
    ),
    h(
      'div',
      { class: 'place-body' },
      h(
        'div',
        { class: 'place-art reliquary-art', 'data-attuned': shownAttuned ?? '' },
        // Attuning swaps the empty rack for the vault shrine with the chosen
        // relic itself resting on it, so the choice is visible at a glance.
        h('img', {
          src: assetUrl(
            shownAttuned ? 'sprites/props/station_vault.png' : 'sprites/props/furn_weapon_rack.png'
          ),
          alt: '',
        }),
        shownAttuned
          ? h('img', {
              class: 'reliquary-attuned-icon',
              src: relicIconUrl(shownAttuned),
              alt: equipmentDef(shownAttuned).name,
              draggable: 'false',
            })
          : null,
        h('div', { class: 'place-art-caption' }, reliquaryCaption(shownAttuned, rows.length))
      ),
      h(
        'div',
        { class: 'place-content' },
        rows.length > 0
          ? h(
              'div',
              { class: 'panel relic-list' },
              ...rows,
              h(
                'div',
                { class: 'place-note' },
                shownAttuned
                  ? `The attuned relic is equipped first; worn slots and bag fill first.${homeNote}`
                  : attuned
                    ? vaultCarryPlan(opts.meta).get(attuned) === 'bag'
                      ? `The attuned relic is dark for your starting stance, so it rides in your bag — switch stance in the expedition to wear it.${homeNote}`
                      : `The attuned relic is dark for your starting stance, so it stays home. Switch stance or attune a live relic.${homeNote}`
                    : `No relic is attuned. Your best relics fill the worn slots first.${homeNote}`
              )
            )
          : h(
              'div',
              { class: 'panel place-empty' },
              h('div', { class: 'gear-name' }, 'The shelves are empty.'),
              h(
                'div',
                { class: 'gear-desc' },
                'Residents reward relics for their tasks. Once one is in the vault it can be attuned here.'
              )
            ),
        h('div', { class: 'menu' }, button('Back', opts.onBack))
      )
    )
  );
}

/** Bank echoes as starting shards for the next expedition. */
export function cairnScreen(opts: {
  meta: Meta;
  onOffer: () => void;
  onBack: () => void;
}): HTMLElement {
  const banked = cairnOfferings(opts.meta);
  const perOffering = cairnGrantPerOffering(opts.meta.settings.difficulty);
  const cost = cairnCost(opts.meta);
  const offer =
    cost === undefined
      ? h('div', { class: 'cairn-full-chip' }, `${CAIRN_MAX}/${CAIRN_MAX} · The cairn is full`)
      : button(`Leave an offering · ${CAIRN_COST} echoes`, opts.onOffer, 'btn primary');
  if (offer instanceof HTMLButtonElement) {
    offer.disabled = opts.meta.echoes < CAIRN_COST;
    offer.dataset.action = 'cairn:offer';
  }
  const pips = Array.from({ length: CAIRN_MAX }, (_, i) =>
    h('span', { class: `cairn-pip${i < banked ? ' filled' : ''}` })
  );
  return h(
    'div',
    { class: 'screen place-screen' },
    h('div', { class: 'heading' }, 'The Cairn'),
    h(
      'div',
      { class: 'subtitle' },
      'A stack of warm stones. Echoes pressed here come back as shards in your hand.'
    ),
    h(
      'div',
      { class: 'place-body' },
      h(
        'div',
        { class: 'place-art cairn-art', 'data-offerings': String(banked) },
        h('img', { src: assetUrl('sprites/props/cairn_stack.png'), alt: '' }),
        // Each banked offering visibly raises the stack, stone on stone.
        ...Array.from({ length: banked }, () =>
          h('img', {
            class: 'cairn-stone',
            src: assetUrl('sprites/props/cairn_stack.png'),
            alt: '',
            draggable: 'false',
          })
        ),
        h(
          'div',
          { class: 'place-art-caption' },
          banked > 0
            ? `${banked} offering${banked === 1 ? '' : 's'} stacked here, ${banked * perOffering} shards strong.`
            : 'Offerings rest here until the road calls.'
        )
      ),
      h(
        'div',
        { class: 'place-content' },
        h(
          'div',
          { class: 'panel place-panel' },
          h('div', { class: 'cairn-pips' }, ...pips),
          h(
            'div',
            { class: 'cairn-total' },
            `${banked * perOffering} starting shards`,
            h('span', { class: 'cairn-sub' }, ` · ${banked}/${CAIRN_MAX} offerings banked`)
          ),
          offer,
          h(
            'div',
            { class: 'place-note' },
            `Each offering costs ${CAIRN_COST} echoes and carries ${perOffering} shards into the next expedition only (${cairnGrantPerOffering('story')}/${cairnGrantPerOffering('normal')}/${cairnGrantPerOffering('nightmare')} on Story/Normal/Nightmare). Offerings are spent when you set out.`
          )
        ),
        h('div', { class: 'menu' }, button('Back', opts.onBack))
      )
    )
  );
}

/** A "Choose" button for one aspect, keyed so a re-render can keep focus on it. */
function aspectChooseButton(
  id: AspectId,
  name: string,
  onChoose: (id: AspectId) => void
): HTMLButtonElement {
  const btn = button('Choose', () => onChoose(id), 'btn small');
  btn.dataset.action = `aspect:${id}`;
  btn.setAttribute('aria-label', rowActionLabel('Choose', name));
  return btn;
}

/** Choose the long-term element that colours every expedition. */
export function aspectScreen(opts: {
  current: string;
  onChoose: (id: AspectId) => void;
  onBack: () => void;
}): HTMLElement {
  const cards = ASPECTS.map((aspect) => {
    const selected = opts.current === aspect.id;
    return h(
      'div',
      { class: `aspect-card${selected ? ' selected' : ''}`, 'data-aspect': aspect.id },
      h('div', { class: `aspect-sigil aspect-${aspect.id}` }),
      h(
        'div',
        { class: 'aspect-copy' },
        h('div', { class: 'aspect-name' }, aspect.name),
        h('div', { class: 'aspect-desc' }, aspect.description)
      ),
      selected
        ? h('span', { class: 'attuned-chip' }, 'Active')
        : aspectChooseButton(aspect.id, aspect.name, opts.onChoose)
    );
  });
  return h(
    'div',
    { class: 'screen place-screen aspect-screen' },
    h('div', { class: 'heading' }, 'The Aspect Shrine'),
    h(
      'div',
      { class: 'subtitle' },
      'Mark the walker with one element. The mark is permanent until changed here.'
    ),
    h('div', { class: 'aspect-grid' }, ...cards),
    h('div', { class: 'menu' }, button('Back', opts.onBack))
  );
}

/** Compact, human-readable relic mods, scaled by the Reforge rank. */
const MOD_LABELS: Record<string, string> = {
  maxHealth: 'health',
  maxMana: 'mana',
  manaRegen: 'mana regen',
  moveSpeed: 'move speed',
  meleeDamage: 'melee damage',
  attackSpeed: 'attack speed',
  critChance: 'crit chance',
  critMultiplier: 'crit damage',
  dashCharges: 'dash charge',
  dashRecharge: 'dash recharge',
  boltDamage: 'bolt damage',
  boltCost: 'bolt cost',
  boltCount: 'bolt',
  boltPierce: 'bolt pierce',
  lifesteal: 'lifesteal',
  damageReduction: 'damage reduction',
  pickupRadius: 'pickup radius',
  maxPotions: 'potion capacity',
  maxManaFlask: 'mana flask capacity',
  dashDistance: 'dash distance',
  manaOnKill: 'mana on kill',
};

const MOD_PERCENT = new Set([
  'attackSpeed',
  'critChance',
  'critMultiplier',
  'lifesteal',
  'damageReduction',
  'moveSpeed',
  'dashDistance',
  // dashRecharge is seconds shaved off the dash cooldown, not a fraction.
  // manaRegen is flat mana per second, not a fraction: Tide Lens grants +1/s.
]);

export function modSummary(mods: Record<string, unknown>, scale = 1): string {
  const parts: string[] = [];
  for (const [key, raw] of Object.entries(mods)) {
    if (typeof raw !== 'number') continue;
    const label = MOD_LABELS[key];
    if (!label) continue;
    const value = scaledModValue(key, raw, scale);
    // Trimmed decimals: whole percents read "+25%", fractional forged gains
    // read "+2.5%" instead of rounding back to the rank below.
    const fmt = (v: number, digits: number): string => {
      const t = v.toFixed(digits).replace(/\.?0+$/, '');
      return t === '-0' ? '0' : t;
    };
    const text =
      key === 'dashRecharge'
        ? `${fmt(Math.abs(value), 2)}s ${value < 0 ? 'faster' : 'slower'}`
        : MOD_PERCENT.has(key)
          ? `${value > 0 ? '+' : ''}${fmt(value * 100, 1)}%`
          : `${value > 0 ? '+' : ''}${Number.isInteger(value) ? value : fmt(value, 2)}`;
    parts.push(`${text} ${label}`);
  }
  return parts.join(' · ');
}
/** Reinforce vault relics permanently with echoes. */
export function reforgeScreen(opts: {
  meta: Meta;
  onReforge: (defId: string) => void;
  onBack: () => void;
}): HTMLElement {
  const rows = opts.meta.vault
    .map((defId) => {
      try {
        return { defId, def: equipmentDef(defId) };
      } catch {
        return null;
      }
    })
    .filter((row): row is { defId: string; def: ReturnType<typeof equipmentDef> } => row !== null)
    .map(({ defId, def }) => {
      const rank = relicRank(opts.meta, defId);
      const cost = reforgeCost(opts.meta, defId);
      const pips = h(
        'div',
        { class: 'reforge-pips' },
        ...Array.from({ length: REFORGE_RANKS }, (_, i) =>
          h('span', { class: `reforge-pip${i < rank ? ' filled' : ''}` })
        )
      );
      const action =
        cost === undefined
          ? h('span', { class: 'attuned-chip' }, 'Masterwork')
          : (() => {
              const reforge = button(
                `Reforge · ${cost} echoes`,
                () => opts.onReforge(defId),
                'btn small'
              );
              reforge.dataset.action = `reforge:${defId}`;
              reforge.setAttribute(
                'aria-label',
                rowActionLabel('Reforge', def.name, `${cost} echoes`)
              );
              reforge.disabled = opts.meta.echoes < cost;
              return reforge;
            })();
      return h(
        'div',
        {
          class: `gear-row ${def.rarity}${rank > 0 ? ' attuned' : ''}${rank > 0 ? ` sparkle-${rank}` : ''}`,
          'data-sparkle': String(rank),
        },
        h('span', { class: 'gear-slot' }, relicIcon(defId), def.slot),
        h(
          'div',
          { class: 'gear-copy' },
          h(
            'div',
            { class: 'gear-name' },
            `${def.name}${rank > 0 ? ` +${rank}` : ''}`,
            rarityTag(def.rarity)
          ),
          h('div', { class: 'gear-desc' }, modSummary(def.mods, reforgeScale(rank))),
          pips
        ),
        h('div', { class: 'gear-actions' }, action)
      );
    });

  return h(
    'div',
    { class: 'screen place-screen' },
    h('div', { class: 'heading' }, 'The Reforge'),
    h(
      'div',
      { class: 'subtitle' },
      'Each rank strengthens the beneficial mods on a relic — speed penalties stay flat, and count mods gain one extra at rank two. The work is permanent and follows it into every expedition.'
    ),
    h(
      'div',
      { class: 'place-body' },
      h(
        'div',
        { class: 'place-art' },
        h('img', { src: assetUrl('sprites/props/station_armory.png'), alt: '' }),
        h('div', { class: 'place-art-caption' }, `${echoCount(opts.meta.echoes)} to spend`)
      ),
      h(
        'div',
        { class: 'place-content' },
        rows.length > 0
          ? h(
              'div',
              { class: 'panel relic-list' },
              ...rows,
              h(
                'div',
                { class: 'place-note' },
                `Ranks add +${Math.round(REFORGE_STEP * 100)}% to the relic’s numeric mods, up to 5 ranks; count mods (pierce, potion capacity, flasks, bolts, dash charges) gain one extra at rank two, and speed penalties stay flat.`
              )
            )
          : h(
              'div',
              { class: 'panel place-empty' },
              h('div', { class: 'gear-name' }, 'Nothing to reforge yet.'),
              h(
                'div',
                { class: 'gear-desc' },
                'Relics earned from residents wait in the Reliquary. Bring one here to strengthen it.'
              )
            ),
        h('div', { class: 'menu' }, button('Back', opts.onBack))
      )
    )
  );
}

/** Where a vault relic ends up when the next expedition builds its kit. */
type CarryState = 'worn' | 'bag' | 'home';
const CARRY_LABELS: Readonly<Record<CarryState, string>> = {
  worn: 'Worn',
  bag: 'In bag',
  home: 'Stays home',
};

/** Mirrors createExpedition: worn slots first, then bag space, then the rest. */
export function vaultCarryPlan(meta: Meta): Map<string, CarryState> {
  const vault = meta.vault ?? [];
  // Every vault id pre-seeds as home, so dark attunements and unknowns the
  // kit plan excludes still report a state; the shared startingKitPlan owns
  // the ordering rule for both preview and expedition.
  const plan = new Map<string, CarryState>();
  for (const defId of vault) plan.set(defId, 'home');
  const ordered = startingKitPlan(vault, {
    weapon: normalizeWeaponId(meta.startingWeapon),
    relicRanks: meta.relicRanks,
    attunedRelic: meta.attunedRelic,
  }).ordered;
  const worn = new Set<EquipmentSlot>();
  let bagged = 0;
  for (const defId of ordered) {
    try {
      const def = equipmentDef(defId);
      if (!worn.has(def.slot) && weaponAllows(def, normalizeWeaponId(meta.startingWeapon))) {
        worn.add(def.slot);
        plan.set(defId, 'worn');
      } else if (bagged < INVENTORY_SLOTS) {
        bagged++;
        plan.set(defId, 'bag');
      } else {
        plan.set(defId, 'home');
      }
    } catch {
      plan.set(defId, 'home');
    }
  }
  return plan;
}

/** Status line after selling spare common relics; the count decides the noun. */
export function commonSaleNote(sold: number, gained: number): string {
  return sold > 0
    ? `Sold ${sold} common relic${sold === 1 ? '' : 's'} for ${gained} shards.`
    : 'Nothing left to sell.';
}
/** Explains how many vault relics stay at home, omitting the clause when none do. */
export function homeStayNote(count: number): string {
  if (count <= 0) return '';
  return count === 1 ? ` ${count} stays home.` : ` ${count} stay home.`;
}
/** First-time meditators are not told they will replace a boon they never took. */
export function meditationNote(echoes: number, boon: string | null): string {
  if (echoes < MEDITATION_COST && !boon) {
    const short = MEDITATION_COST - echoes;
    return `You need ${short} more ${short === 1 ? 'echo' : 'echoes'} to meditate.`;
  }
  if (boon && echoes < MEDITATION_COST)
    return `Meditating again replaces ${BOON_NAMES[boon as keyof typeof BOON_NAMES] ?? boon} — switching the boon you hold is free.`;
  return boon
    ? `Meditating again replaces ${BOON_NAMES[boon as keyof typeof BOON_NAMES] ?? boon}.`
    : 'This boon lasts one expedition.';
}
/** A full bag still has room on an empty worn slot; only promise selling when nowhere fits. */
export function bagFullNote(
  bagFull: boolean,
  emptyWornSlots: number,
  hasJunk = false
): string | null {
  if (!bagFull) return null;
  if (emptyWornSlots > 0) return 'The bag is full — new relics fill an empty worn slot.';
  return hasJunk
    ? 'The bag is full — new relics swap out a plain common relic.'
    : 'The bag is full — relics found now are sold for shards.';
}
/** Pick a checkpoint to start a new expedition from, and sell off spare relics. */
export function expeditionScreen(opts: {
  meta: Meta;
  saved?: { depth: number; health: number; maxHealth: number };
  restCost: number;
  dailyKey: string;
  onContinue?: () => void;
  onRest?: () => void;
  onStart: (depth: number) => void;
  onDaily: () => void;
  onDifficulty: () => void;
  onSellRelic: (defId: string) => void;
  onBack: () => void;
}): HTMLElement {
  const rows = checkpointDepths().map((depth) => {
    const unlocked = depth <= opts.meta.checkpoint;
    const name = `Section ${depth + 1} \u00b7 ${FLOOR_PLANS[depth].trialName ?? biomeInfo(FLOOR_PLANS[depth].biome).name}`;
    const label = unlocked
      ? `Begin at Section ${depth + 1}`
      : `Reach Section ${depth + 1} to unlock`;
    // Starting overwrites the slot's live expedition; never do it on one click.
    const start = opts.saved
      ? confirmButton(
          label,
          'Discard saved run?',
          () => opts.onStart(depth),
          'btn checkpoint-start'
        )
      : button(label, () => opts.onStart(depth), 'btn checkpoint-start');
    if (start instanceof HTMLButtonElement) start.disabled = !unlocked;
    return h(
      'div',
      { class: `checkpoint${unlocked ? '' : ' locked'}` },
      h('div', { class: 'cp-head' }, h('span', { class: 'cp-name', title: name }, name)),
      h(
        'div',
        { class: 'cp-note' },
        h('span', { class: 'cp-tag' }, depth === 0 ? 'Beginning' : 'Checkpoint'),
        depth === 0
          ? 'Start from the first memory.'
          : `Skip ahead: +${depth} vestige upgrades and level ${1 + depth}.`
      ),
      start
    );
  });
  const saved = opts.saved;
  const resting = !!saved && opts.meta.echoes >= opts.restCost;
  const carry = vaultCarryPlan(opts.meta);
  const relicRows = opts.meta.vault
    .map((defId) => {
      try {
        return { defId, def: equipmentDef(defId) };
      } catch {
        return null;
      }
    })
    .filter((row): row is { defId: string; def: ReturnType<typeof equipmentDef> } => row !== null)
    .map(({ defId, def }) => {
      const state = carry.get(defId) ?? 'home';
      const price = relicSellEchoes(opts.meta, defId);
      const sell = confirmButton(
        `Sell · ${price ?? 0} echoes`,
        'Confirm sale',
        () => {
          if (price === undefined) return;
          opts.onSellRelic(defId);
        },
        'btn small'
      );
      sell.dataset.action = `market:${defId}`;
      sell.setAttribute('aria-label', rowActionLabel('Sell', def.name, `${price ?? 0} echoes`));
      return h(
        'div',
        { class: `gear-row ${def.rarity}${state === 'home' ? ' not-attuned' : ''}` },
        h('span', { class: 'gear-slot' }, relicIcon(defId), def.slot),
        h(
          'div',
          { class: 'gear-copy' },
          h(
            'div',
            { class: 'gear-name' },
            `${def.name}${relicRank(opts.meta, defId) > 0 ? ` +${relicRank(opts.meta, defId)}` : ''}`,
            rarityTag(def.rarity)
          ),
          h(
            'div',
            { class: 'gear-desc' },
            modSummary(def.mods, reforgeScale(relicRank(opts.meta, defId)))
          )
        ),
        h(
          'div',
          { class: 'gear-actions' },
          h('span', { class: `carry-chip ${state}` }, CARRY_LABELS[state]),
          opts.meta.attunedRelic === defId
            ? h('span', { class: 'attuned-chip' }, 'Attuned — selling clears attunement.')
            : null,
          price !== undefined ? sell : null
        )
      );
    });
  const dailyBest = opts.meta.daily.best[opts.dailyKey];
  const mod = dailyModifier(opts.dailyKey);
  const starters = starterNote(
    opts.meta.offerings ?? 0,
    opts.meta.boon,
    opts.meta.favour,
    favourGrantPreview(opts.meta),
    boonGrantPreview(opts.meta),
    opts.meta.settings.difficulty
  );
  return h(
    'div',
    { class: 'screen hub set-out' },
    h('div', { class: 'heading' }, 'Set Out'),
    h(
      'div',
      { class: 'subtitle' },
      'Every checkpoint reached is kept. Choose where this expedition begins.'
    ),
    saved
      ? h(
          'div',
          { class: 'panel pending-run' },
          h(
            'div',
            { class: 'cp-name' },
            `Expedition waiting · Section ${saved.depth + 1} · ${displayHealth(saved.health, saved.maxHealth)}/${Math.round(saved.maxHealth)} HP`
          ),
          h(
            'div',
            { class: 'gear-actions' },
            opts.onContinue ? button('Continue', opts.onContinue, 'btn small primary') : null,
            opts.onRest
              ? Object.assign(button(`Rest · ${opts.restCost} echoes`, opts.onRest, 'btn small'), {
                  disabled: !resting || saved.health >= saved.maxHealth,
                })
              : null
          )
        )
      : null,
    h('div', { class: 'panel checkpoint-list' }, ...rows),
    h(
      'div',
      { class: 'panel daily-panel' },
      h(
        'div',
        { class: 'daily-copy' },
        h(
          'div',
          { class: 'gear-name' },
          `Difficulty · ${opts.meta.settings.difficulty[0].toUpperCase()}${opts.meta.settings.difficulty.slice(1)}`
        ),
        h(
          'div',
          { class: 'gear-desc' },
          opts.meta.settings.difficulty === 'story'
            ? 'The walker hits harder. For the tale.'
            : opts.meta.settings.difficulty === 'nightmare'
              ? '+35% incoming, tougher hides, more elites.'
              : 'The deep as remembered.'
        )
      ),
      button('Change', opts.onDifficulty, 'btn small')
    ),
    h(
      'div',
      { class: 'panel daily-panel' },
      h(
        'div',
        { class: 'daily-copy' },
        h('div', { class: 'gear-name' }, `Daily Descent · ${opts.dailyKey}`),
        h(
          'div',
          { class: 'gear-desc' },
          `One shared seed for everyone, today only. Streak ${opts.meta.daily.streak}${
            dailyBest !== undefined ? ` best ${dailyBest}` : ''
          }. Twist: ${mod.name} — ${mod.text}`
        )
      ),
      opts.saved
        ? confirmButton('Begin the daily', 'Discard saved run?', opts.onDaily, 'btn small primary')
        : button('Begin the daily', opts.onDaily, 'btn small primary')
    ),
    relicRows.length > 0
      ? h(
          'div',
          { class: 'panel vault-sell' },
          h('div', { class: 'gear-title' }, `Vault relics · ${relicRows.length}`),
          ...relicRows,
          h(
            'div',
            { class: 'place-note' },
            `Worn relics travel first, then up to ${INVENTORY_SLOTS} bag slots. The rest stay home — sell spares for echoes.`
          )
        )
      : null,
    h('div', { class: 'meta-line' }, `Echoes in hand · ${opts.meta.echoes}. ${echoRuleNote()}`),
    starters ? h('div', { class: 'meta-line starter-note' }, starters) : null,
    h('div', { class: 'menu' }, button('Back', opts.onBack))
  );
}

function supplyRow(
  name: string,
  count: string,
  hint: string,
  itemId: 'health' | 'mana' | 'bomb' | 'trap'
): HTMLElement {
  return h(
    'div',
    { class: 'gear-row' },
    h('img', { class: 'gear-icon', src: shopIconUrl(itemId), alt: '' }),
    h(
      'div',
      { class: 'gear-copy' },
      h('div', { class: 'gear-name' }, `${name} · ${count}`),
      h('div', { class: 'gear-desc' }, hint)
    )
  );
}

/**
 * The dialogue's stretch-goal segment. The journal already draws a second bar for the bonus,
 * so the page where the walker claims the task must show the same live count instead of a bare
 * "bonus +N at M" that never moves. `progress` is the raw count: the base number beside it is
 * clamped separately, so reaching the base target no longer freezes this line.
 */
export function questBonusNote(quest: QuestDef, progress: number): string | null {
  const bonus = questBonus(quest);
  if (!bonus) return null;
  return ` · bonus ${Math.min(progress, bonus.target)}/${bonus.target} (+${bonus.echoes} echoes)`;
}

/** Talking to a Sanctuary NPC, with accept/claim, a relic request and a road hint. */
export function dialogueScreen(opts: {
  npcId: string;
  progress: number;
  accepted: boolean;
  claimed: boolean;
  trust: number;
  trustBonus: number;
  tributeCost: number | undefined;
  rushMinutes: number | undefined;
  /** A stamped tracked contract is open on this quest. */
  contractActive?: boolean;
  /** A favour is already held for the next expedition. */
  favourHeld?: boolean;
  /** This resident's favour is the one held. */
  favourForThisNpc?: boolean;
  /** Spill-aware preview of what calling in the favour grants. */
  favourPreview?: GrantPreview;
  /** The once-only parting gift was already given by this resident. */
  trustGiftedForThisNpc?: boolean;
  /** The vault already holds every giftable relic, so no gift can follow. */
  giftPoolExhausted?: boolean;
  stories: readonly string[];
  /** The chapter currently on offer; undefined once every chapter is claimed. */
  quest?: QuestDef;
  /** The closing line of the most recently claimed chapter. */
  epilogue?: string;
  /** The relic this resident wants, with whether the vault holds it. */
  wantedRelic?: {
    name: string;
    echoes: number;
    line: string;
    owned: boolean;
    done: boolean;
    /** No heart is paid once the resident is at three. */
    trustFull?: boolean;
    /** Echoes refunded for the relic's reforge spend on delivery. */
    rankSpend?: number;
    keepsCopy?: boolean;
    attuned?: boolean;
    rank?: number;
    stage?: number;
  };
  /** One practical line about the road ahead, revealed on request. */
  hint: string;
  onAccept: () => void;
  onClaim: () => void;
  onTribute: () => void;
  onFavour?: () => void;
  onGiveRelic: () => void;
  onClose: () => void;
}): HTMLElement {
  const npc = NPCS[opts.npcId] ?? { name: 'A quiet resident', role: '', greeting: '...' };
  const quest = opts.quest;
  const ready = quest ? opts.progress >= quest.target : false;
  const portraitUrl = assetUrl(`sprites/props/${portraitForNpc(opts.npcId)}.png`);
  const hintPanel = h(
    'div',
    { class: 'dialogue-hint hidden' },
    h('p', { class: 'dialogue-line' }, opts.hint)
  );
  const hintButton = button('Ask about the road', () => {
    const open = hintPanel.classList.toggle('hidden') === false;
    hintButton.setAttribute('aria-expanded', String(open));
  });
  hintPanel.id = 'road-hint';
  hintButton.setAttribute('aria-controls', 'road-hint');
  hintButton.setAttribute('aria-expanded', 'false');

  const header = h(
    'div',
    { class: 'dialogue-header' },
    h(
      'div',
      { class: 'dialogue-avatar' },
      h('img', {
        src: portraitUrl,
        alt: npc.name,
        class: 'dialogue-portrait',
        draggable: 'false',
      })
    ),
    h(
      'div',
      { class: 'dialogue-titles' },
      h('div', { class: 'dialogue-role' }, npc.role),
      h('div', { class: 'dialogue-name' }, npc.name),
      h(
        'div',
        { class: 'trust-line', 'aria-label': `Trust ${opts.trust} of 3 hearts` },
        `Trust ${'♥'.repeat(opts.trust)}${'♡'.repeat(3 - opts.trust)}`,
        opts.trustBonus > 0
          ? h('span', {}, ` · +${opts.trustBonus} echo friends' share on claims`)
          : null,
        !opts.favourForThisNpc && heartMaxBonus(opts.npcId, opts.trust)
          ? h(
              'span',
              { class: 'heart-bonus' },
              ` · ${heartMaxBonus(opts.npcId, opts.trust)!.text} for good`
            )
          : null
      )
    )
  );

  const speech = h(
    'div',
    { class: 'dialogue-speech' },
    h('p', { class: 'dialogue-line' }, npc.greeting)
  );

  const epilogue = opts.epilogue
    ? h(
        'div',
        { class: 'dialogue-epilogue' },
        h('div', { class: 'dialogue-section-label' }, 'After the task'),
        h('p', { class: 'dialogue-line' }, `“${opts.epilogue}”`)
      )
    : null;

  const bonus = quest ? questBonus(quest) : undefined;
  const shown = quest ? Math.min(Math.max(0, opts.progress), quest.target) : 0;
  const pct = quest && quest.target > 0 ? Math.round((shown / quest.target) * 100) : 0;
  const remaining = quest ? Math.max(0, quest.target - opts.progress) : 0;
  const stateLabel = !quest
    ? ''
    : opts.claimed
      ? 'Completed'
      : ready && opts.accepted
        ? 'Ready to claim'
        : opts.accepted
          ? 'In progress'
          : ready
            ? 'Ready — accept first'
            : 'New task';
  const stateClass = opts.claimed
    ? 'done'
    : ready && opts.accepted
      ? 'ready'
      : opts.accepted
        ? 'active'
        : 'new';
  const rushActive =
    quest &&
    opts.accepted &&
    !opts.claimed &&
    opts.rushMinutes !== undefined &&
    opts.rushMinutes > 0;
  const claimButton =
    opts.accepted && !opts.claimed && quest
      ? Object.assign(button('Claim the reward', opts.onClaim, 'btn primary dialogue-claim'), {
          disabled: !ready,
          title: ready
            ? 'Turn the task in and collect the reward'
            : `Claim at ${quest.target} — ${remaining} to go`,
        })
      : null;
  const questSection = quest
    ? h(
        'section',
        { class: 'dialogue-quest', 'aria-label': quest.name },
        h(
          'div',
          { class: 'dialogue-quest-head' },
          h('div', { class: 'gear-name' }, quest.name),
          h('span', { class: `quest-state ${stateClass}` }, stateLabel)
        ),
        h('p', { class: 'dialogue-line dialogue-quest-text' }, quest.text),
        h(
          'div',
          {
            class: 'dialogue-progress',
            role: 'progressbar',
            'aria-valuemin': '0',
            'aria-valuemax': String(quest.target),
            'aria-valuenow': String(shown),
            'aria-label': `${shown} of ${quest.target}`,
          },
          h('div', { class: 'dialogue-progress-fill', style: `width:${pct}%` }),
          bonus && bonus.target > quest.target
            ? h('span', {
                class: 'dialogue-progress-bonus',
                style: `left:${Math.min(100, Math.round((bonus.target / quest.target) * 100))}%`,
                title: `Bonus at ${bonus.target}`,
              })
            : null
        ),
        h(
          'div',
          { class: 'cp-note' },
          `${shown} / ${quest.target} · reward ${quest.rewardEchoes} echoes${quest.rewardItem ? ' + a relic' : ''}${questBonusNote(quest, opts.progress) ?? ''}${questPermanentBonus(quest.id) ? ` · permanent: ${questPermanentBonus(quest.id)!.text}` : ''}`
        ),
        opts.contractActive
          ? h(
              'div',
              { class: 'dialogue-rush' },
              'Next-run contract: +50% if this crosses its target within your next two expeditions'
            )
          : rushActive
            ? h(
                'div',
                { class: 'dialogue-rush' },
                `Rush: claim within ${opts.rushMinutes}m for +50%`
              )
            : null,
        h(
          'div',
          { class: 'dialogue-quest-actions' },
          !opts.accepted
            ? button('Accept the task', opts.onAccept, 'btn primary dialogue-claim')
            : null,
          claimButton,
          opts.accepted && !opts.claimed && !ready
            ? h('span', { class: 'dialogue-remaining' }, `${remaining} to go`)
            : null,
          opts.claimed ? h('span', { class: 'echo-chip' }, 'Completed') : null
        )
      )
    : null;

  const tributeRow =
    opts.tributeCost !== undefined
      ? h(
          'div',
          { class: 'dialogue-tribute' },
          h(
            'div',
            { class: 'dialogue-tribute-copy' },
            h('div', { class: 'dialogue-tribute-title' }, 'Offer tribute'),
            h(
              'div',
              { class: 'dialogue-tribute-note' },
              opts.trustGiftedForThisNpc || opts.giftPoolExhausted
                ? `A gift of ${opts.tributeCost} echoes earns a heart.`
                : `A gift of ${opts.tributeCost} echoes earns a heart. Full trust earns a parting gift.`
            )
          ),
          (() => {
            const tribute = button(
              `Offer tribute · ${opts.tributeCost} echoes`,
              opts.onTribute,
              'btn small'
            );
            tribute.title =
              opts.trustGiftedForThisNpc || opts.giftPoolExhausted
                ? 'A gift of echoes deepens trust.'
                : 'A gift of echoes deepens trust. Full trust earns a parting gift.';
            return tribute;
          })()
        )
      : null;

  const favourNote = opts.favourForThisNpc
    ? h(
        'div',
        { class: 'dialogue-tribute-note' },
        `Favour called in — ${opts.favourPreview ? grantText(opts.favourPreview) : '+2 stacks'} next expedition; while the favour is held your permanent full-trust stack pauses; after it is spent it pays again only at three hearts.`
      )
    : null;

  const favourRow =
    opts.onFavour && opts.trust >= 3 && !opts.favourHeld
      ? h(
          'div',
          { class: 'dialogue-tribute' },
          h(
            'div',
            { class: 'dialogue-tribute-copy' },
            h('div', { class: 'dialogue-tribute-title' }, 'Call in a favour'),
            h(
              'div',
              { class: 'dialogue-tribute-note' },
              `Spend a heart (3 to 2). Next expedition only: ${opts.favourPreview ? grantText(opts.favourPreview) : "+2 stacks of this resident's full-trust upgrade"}. While the favour is held your permanent full-trust stack pauses; after it is spent it pays again only at three hearts.`
            )
          ),
          confirmButton('Call in a favour', 'Spend a heart?', opts.onFavour, 'btn small')
        )
      : null;

  const requestSection = opts.wantedRelic
    ? h(
        'section',
        {
          class: 'dialogue-request',
          'aria-label': opts.wantedRelic.done
            ? `Delivered: ${opts.wantedRelic.name}`
            : `Wanted: ${opts.wantedRelic.name}`,
        },
        h(
          'div',
          { class: 'gear-name' },
          opts.wantedRelic.done
            ? `Delivered: ${opts.wantedRelic.name}`
            : opts.wantedRelic.stage === 2
              ? `Wanted · commission 2 of 2: ${opts.wantedRelic.name}`
              : `Wanted: ${opts.wantedRelic.name}`
        ),
        h('p', { class: 'dialogue-line' }, `“${opts.wantedRelic.line}”`),
        h(
          'div',
          { class: 'cp-note' },
          opts.wantedRelic.done
            ? 'Delivered. The Sanctuary remembers.'
            : `Reward ${opts.wantedRelic.echoes} echoes · ${opts.wantedRelic.trustFull ? 'trust already full' : 'one heart of trust'}${(opts.wantedRelic.rankSpend ?? 0) > 0 ? ` · includes +${opts.wantedRelic.rankSpend} echoes for its rank-${opts.wantedRelic.rank} forging back` : ''}${opts.wantedRelic.keepsCopy ? ' · you keep yours — a copy is made for the resident' : ''}${opts.wantedRelic.attuned ? ' · attunement to it is cleared' : ''}${opts.wantedRelic.owned ? '' : ' · not in the vault yet'}`
        ),
        opts.wantedRelic.done || !opts.wantedRelic.owned
          ? null
          : confirmButton(
              `Give ${opts.wantedRelic.name}`,
              opts.wantedRelic.keepsCopy ? 'Make a copy for them?' : 'Give it for good?',
              opts.onGiveRelic,
              'btn small primary'
            )
      )
    : null;

  const storiesSection =
    opts.stories.length > 0
      ? h(
          'section',
          { class: 'dialogue-stories', 'aria-label': 'Stories and remarks' },
          h('div', { class: 'dialogue-section-label' }, 'Stories & remarks'),
          ...opts.stories.map((line) =>
            h('p', { class: 'dialogue-line dialogue-story' }, `“${line}”`)
          )
        )
      : null;

  const footer = h(
    'div',
    { class: 'dialogue-footer' },
    hintButton,
    button('Step away', opts.onClose, 'btn primary')
  );

  return h(
    'div',
    { class: 'screen hub dialogue-screen' },
    h(
      'div',
      { class: 'dialogue-card' },
      header,
      speech,
      epilogue,
      questSection,
      tributeRow,
      favourNote,
      favourRow,
      requestSection,
      storiesSection,
      hintPanel,
      footer
    )
  );
}
/** Esc menu inside the walkable Sanctuary. */
export function sanctuaryMenuScreen(opts: {
  buildingName: string;
  onResume: () => void;
  onLeave: () => void;
  onSettings: () => void;
  onControls: () => void;
  onTitle: () => void;
}): HTMLElement {
  return h(
    'div',
    { class: 'screen' },
    h('div', { class: 'heading' }, opts.buildingName),
    h(
      'div',
      { class: 'subtitle' },
      SANCTUARY_BUILDINGS.find((b) => b.name === opts.buildingName)?.blurb ??
        'A quiet room in the Sanctuary.'
    ),
    h(
      'div',
      { class: 'menu' },
      button('Stay', opts.onResume, 'btn primary'),
      button('Back to the Sanctuary', opts.onLeave),
      button('Settings', opts.onSettings),
      button('Controls', opts.onControls),
      button('Title Screen', opts.onTitle)
    )
  );
}

/** The picked relic box (`worn:<slot>`, `bag:<uid>` or `empty:<i>`); module scope so it survives each re-render. */
let selectedRelic: string | null = null;
/** Longer than the gap between the two clicks of a typical double click. */
const DETAIL_SCROLL_DELAY_MS = 400;

/** Short labels for stats an item can modify, used in comparison chips. */
const STAT_LABEL: Partial<Record<keyof PlayerStats, string>> = {
  maxHealth: 'HP',
  maxMana: 'Mana',
  manaRegen: 'Regen',
  moveSpeed: 'Move',
  meleeDamage: 'Melee',
  attackSpeed: 'AtkSpd',
  critChance: 'Crit',
  critMultiplier: 'CritDmg',
  dashCharges: 'Dash',
  dashRecharge: 'DashRec',
  boltDamage: 'Bolt',
  boltCost: 'BoltCost',
  boltCount: 'Bolts',
  boltPierce: 'Pierce',
  lifesteal: 'Lifesteal',
  damageReduction: 'Armor',
  pickupRadius: 'Pickup',
  maxPotions: 'Flasks',
  maxManaFlask: 'ManaFlask',
  dashDistance: 'DashDist',
  manaOnKill: 'ManaKill',
};
/**
 * How a stat delta reads: flat points, percentage points (fraction stats
 * like 0.03 = 3%), or relative percent for the multiplicative speed stats.
 */
const DELTA_FORMAT: Partial<Record<keyof PlayerStats, 'flat' | 'pp' | 'rel' | 'sec'>> = {
  damageReduction: 'pp',
  critChance: 'pp',
  critMultiplier: 'pp',
  lifesteal: 'pp',
  moveSpeed: 'flat',
  attackSpeed: 'rel',
  dashDistance: 'rel',
  dashRecharge: 'sec',
};

/** A green/red chip for one stat's worn → candidate delta, or null when tied. */
function deltaChip(key: string, before: number, after: number): HTMLElement | null {
  const format = DELTA_FORMAT[key as keyof PlayerStats] ?? 'flat';
  const d = after - before;
  // A falling dash recharge or bolt cost is a gain, so tone follows the
  // stat's direction rather than the sign of the number.
  const good = isStatGain(key as keyof PlayerStats, before, after);
  if (format === 'rel') {
    const pct = before !== 0 ? (d / Math.abs(before)) * 100 : 0;
    if (Math.abs(pct) < 0.05) return null;
    const text = `${STAT_LABEL[key as keyof PlayerStats] ?? key} ${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
    return h('span', { class: good ? 'delta-up' : 'delta-down' }, text);
  }
  const mag = format === 'pp' ? d * 100 : d;
  if (Math.abs(mag) < (format === 'pp' ? 0.05 : 0.005)) return null;
  const flat =
    format === 'sec'
      ? mag.toFixed(2)
      : Number.isInteger(before) && Number.isInteger(after)
        ? `${Math.round(mag)}`
        : mag.toFixed(1);
  const text = `${STAT_LABEL[key as keyof PlayerStats] ?? key} ${mag >= 0 ? '+' : ''}${format === 'pp' ? `${mag.toFixed(1)}pp` : flat}`;
  return h('span', { class: good ? 'delta-up' : 'delta-down' }, text);
}

function itemName(item: EquipmentItem): string {
  return `${equipmentDef(item.defId).name}${item.rank ? ` +${item.rank}` : ''}`;
}

/** A relic's small icon for list rows; decorative, the row already names the relic. */
function relicIcon(defId: string): HTMLElement {
  return h('img', { class: 'gear-icon', src: relicIconUrl(defId), alt: '', draggable: 'false' });
}

/** Rarity as text as well as colour: the row's coloured edge alone excludes colour-blind readers. */
function rarityTag(rarity: EquipmentRarity): HTMLElement {
  // The separator is in the DOM, not only in CSS, so the accessible name reads
  // "Rusted Edge · common" instead of "Rusted Edgecommon".
  return h('span', { class: 'rarity-tag' }, `\u00a0\u00b7 ${rarity}`);
}

/** Relics carried and worn, with click-to-equip rows, live stats and safe selling. */
export function inventoryScreen(
  world: World,
  onClose: () => void,
  onChanged: (message?: string) => void,
  status = 'Pick a relic to see it. Drag it onto its slot or your wanderer to wear it; arrow keys move, Enter picks.',
  touch = false
): HTMLElement {
  const p = world.player;
  const s = p.stats;
  const bank = bankSummary(world.run);
  const wornSets = activeSets(p.equipment, p.weapon);
  const statChip = (label: string, value: string): HTMLElement =>
    h('span', { class: 'gear-stat' }, h('b', {}, value), ` ${label}`);
  // One path for the grid, its double click and the detail pane, so the messages cannot drift apart.
  const equipFromBag = (uid: number): void => {
    const item = p.inventory.find((i) => i.uid === uid);
    if (!item) {
      onChanged(equipNote('missing', ''));
      return;
    }
    const def = equipmentDef(item.defId);
    const worn = p.equipment[def.slot];
    // The sim refuses a weapon-locked relic (and toasts the stance it needs),
    // so the sheet must not answer "Equipped" beside that refusal.
    if (!world.equipItem(uid)) {
      onChanged(equipNote('locked', def.name));
      return;
    }
    selectedRelic = `worn:${def.slot}`;
    onChanged(
      worn
        ? equipNote('swapped', def.name, equipmentDef(worn.defId).name)
        : equipNote('equipped', def.name)
    );
  };
  const unequipSlot = (slot: EquipmentSlot): void => {
    const worn = p.equipment[slot];
    if (!worn) return;
    const name = equipmentDef(worn.defId).name;
    const returned = world.unequip(slot);
    if (returned) selectedRelic = `bag:${worn.uid}`;
    onChanged(
      returned
        ? `${name} returned to the bag.`
        : 'The bag is full. Sell or equip a carried relic first.'
    );
  };
  const sellRelic = (uid: number): void => {
    const item = p.inventory.find((i) => i.uid === uid);
    const gained = world.sellItem(uid);
    selectedRelic = null;
    onChanged(
      gained === undefined || !item
        ? 'That relic is no longer carried.'
        : `Sold ${equipmentDef(item.defId).name} for ${gained} shards.`
    );
  };
  const discardRelic = (uid: number): void => {
    const item = p.inventory.find((i) => i.uid === uid);
    const ok = world.discardItem(uid);
    selectedRelic = null;
    onChanged(
      ok && item
        ? `Discarded ${equipmentDef(item.defId).name}.`
        : 'That relic is no longer carried.'
    );
  };
  const detailActions = {
    equip: equipFromBag,
    unequip: unequipSlot,
    sell: sellRelic,
    discard: discardRelic,
  };
  let detail = relicDetail(
    p,
    selectedRelic,
    detailActions,
    difficultyMultiplier(world.run.difficulty)
  );
  // A pick updates the grid and the pane in place; rebuilding would break a double click on the box.
  const select = (key: string): void => {
    selectedRelic = key;
    markSelected(grid, key);
    const next = relicDetail(p, key, detailActions, difficultyMultiplier(world.run.difficulty));
    detail.replaceWith(next);
    detail = next;
    // The pane sits under the grid; on a short screen it starts below the panel's fold. Scrolling at
    // once moved the box under the pointer between the two clicks of a double click, so it waits out
    // the double-click gap and gives up if that pane was replaced in the meantime.
    window.setTimeout(() => {
      if (detail === next && next.isConnected) next.scrollIntoView({ block: 'nearest' });
    }, DETAIL_SCROLL_DELAY_MS);
  };
  const grid = inventoryGrid(
    p,
    { equip: equipFromBag, unequip: unequipSlot, reject: (m) => onChanged(m), select },
    selectedRelic
  );
  const bagFull = p.inventory.length >= INVENTORY_SLOTS;
  const commons = p.inventory.filter(isJunkCommon);
  const fullBagNote = bagFullNote(
    bagFull,
    EQUIPMENT_SLOTS.filter((slot) => !p.equipment[slot]).length,
    commons.length > 0
  );
  const junkButton =
    commons.length > 0
      ? (() => {
          const total = commons.reduce(
            (sum, item) =>
              sum +
              relicSellShards(
                equipmentDef(item.defId),
                0,
                difficultyMultiplier(world.run.difficulty)
              ),
            0
          );
          const btn = confirmButton(
            `Sell ${commons.length} common${commons.length === 1 ? '' : 's'} · ${total} shards`,
            'Confirm sale',
            () => {
              let gained = 0;
              let sold = 0;
              for (const item of [...p.inventory]) {
                if (!isJunkCommon(item)) continue;
                const price = world.sellItem(item.uid);
                if (price !== undefined) {
                  gained += price;
                  sold++;
                }
              }
              selectedRelic = null;
              onChanged(commonSaleNote(sold, gained));
            }
          );
          btn.title = 'Sell every plain common relic in the bag (forged and set pieces are kept)';
          return h('div', { class: 'gear-filters' }, btn);
        })()
      : null;
  const panel = h(
    'div',
    {
      class: 'panel gear-panel',
      tabindex: '0',
      role: 'region',
      'aria-label': 'Relics and supplies',
    },
    h(
      'div',
      { class: 'gear-stats' },
      statChip('Melee', `${Math.round(s.meleeDamage)}`),
      statChip('Bolt', `${Math.round(s.boltDamage)}`),
      statChip('Armor', `${Math.round(s.damageReduction * 100)}%`),
      statChip('Crit', `${Math.round(s.critChance * 100)}%`),
      statChip('Lifesteal', `${Math.round(s.lifesteal * 100)}%`),
      statChip('Move', `${Math.round(s.moveSpeed)}`),
      statChip('AtkSpd', `${s.attackSpeed.toFixed(2)}x`),
      statChip('Mana', `${Math.round(s.maxMana)}`)
    ),
    grid,
    detail,
    h('div', { class: 'gear-title' }, `Carried · ${p.inventory.length}/${INVENTORY_SLOTS}`),
    h('div', { class: 'gear-note bank-note' }, bankNote(bank.kept, bank.atRisk)),
    wornSets.length > 0
      ? h(
          'div',
          { class: 'set-chips' },
          ...wornSets.map(({ set, count }) =>
            h(
              'span',
              {
                class: 'set-chip',
                title: `2 pieces: ${modSummary(set.two)} · 3 pieces: ${modSummary(set.three)}`,
              },
              `${set.name} ${Math.min(count, 3)}/3`
            )
          )
        )
      : null,
    junkButton,
    fullBagNote ? h('div', { class: 'gear-note' }, fullBagNote) : null,
    h('div', { class: 'gear-title' }, 'Active Weapon & Stance'),
    h(
      'div',
      { class: 'gear-row weapon-stance-row' },
      h('img', {
        class: 'gear-weapon-icon',
        src: assetUrl(`sprites/ui/weapon_${stanceArtId(p.weapon)}.png`),
        alt: weaponDef(p.weapon).name,
      }),
      h(
        'div',
        { class: 'gear-copy' },
        h(
          'div',
          { class: 'gear-name' },
          `${weaponDef(p.weapon).name} `,
          h(
            'span',
            { class: 'gear-slot' },
            touch ? '' : `[${p.weapon === 'sword' ? '1' : p.weapon === 'spear' ? '2' : '3'}]`
          )
        ),
        h('div', { class: 'gear-desc' }, weaponDef(p.weapon).blurb)
      ),
      h(
        'div',
        { class: 'gear-weapon-stats' },
        h(
          'span',
          { class: 'gear-stat' },
          h('b', {}, `${weaponDef(p.weapon).steps.length}-hit`),
          ' combo'
        )
      )
    ),
    h('div', { class: 'gear-title' }, 'Supplies'),
    h(
      'div',
      { class: 'supplies-grid' },
      supplyRow(
        'Memory Flasks',
        `${p.potions}/${s.maxPotions}`,
        touch ? '' : 'Q — drink',
        'health'
      ),
      supplyRow(
        'Mana Flasks',
        `${p.manaPotions}/${s.maxManaFlask}`,
        touch ? '' : 'R — drink',
        'mana'
      ),
      supplyRow('Bombs', `${p.bombs}/${s.maxBombs}`, touch ? '' : 'G — throw', 'bomb'),
      supplyRow('Traps', `${p.traps}/${s.maxTraps}`, touch ? '' : 'T — place', 'trap')
    )
  );
  return h(
    'div',
    { class: 'screen' },
    h('div', { class: 'heading' }, 'Relics'),
    h(
      'div',
      { class: 'subtitle' },
      'Worn relics shape this expedition; kinds banked at a checkpoint survive a fall.'
    ),
    panel,
    h('div', { class: 'gear-status' }, status),
    h('div', { class: 'menu' }, button('Close', onClose, 'btn primary'))
  );
}

interface DetailActions {
  equip: (uid: number) => void;
  unequip: (slot: EquipmentSlot) => void;
  sell: (uid: number) => void;
  discard: (uid: number) => void;
}

function weaponName(id: string): string {
  return WEAPONS.find((w) => w.id === id)?.name ?? id;
}

/**
 * What the picked box holds, with its actions. A carried relic shows its stat changes against what
 * is worn in its slot and offers Equip (Upgrade or Swap), Sell and Discard; a worn one offers
 * Unequip. Every action button carries a key so the re-render can keep focus on it.
 */
function relicDetail(
  p: World['player'],
  key: string | null,
  act: DetailActions,
  sellMult = 1
): HTMLElement {
  const empty = (title: string, text: string): HTMLElement =>
    h(
      'div',
      { class: 'relic-detail empty' },
      h('div', { class: 'gear-name' }, title),
      h('div', { class: 'gear-desc' }, text)
    );
  const [kind, id] = (key ?? '').split(':');
  if (kind === 'worn') {
    const slot = id as EquipmentSlot;
    const item = p.equipment[slot];
    if (!item) {
      return empty(
        `Nothing worn as ${slot}`,
        `Drag a ${slot} relic here or onto your wanderer, or pick one in the bag.`
      );
    }
    const equipDef = equipmentDef(item.defId);
    const wornLocked = !weaponAllows(equipDef, p.weapon);
    const unequip = button('Unequip', () => act.unequip(slot), 'btn small');
    unequip.dataset.action = `unequip:${slot}`;
    const wornNote = wornLocked
      ? `Worn · ${slot} · inactive without the ${(equipDef.restrictTo ?? [])
          .map((wid) => weaponName(wid))
          .join(' or ')} stance`
      : `Worn · ${slot}`;
    return detailCard(item, wornNote, [], p.equipment, true, p.weapon, unequip);
  }
  const item = kind === 'bag' ? p.inventory.find((i) => `${i.uid}` === id) : undefined;
  if (!item) {
    return empty(
      'No relic picked',
      'Pick a relic in the bag or on your wanderer to compare it, wear it, sell it or discard it.'
    );
  }
  const def = equipmentDef(item.defId);
  const worn = p.equipment[def.slot];
  const lockedTo = (def.restrictTo ?? []).map((id) => weaponName(id));
  const locked = lockedTo.length > 0 && !weaponAllows(def, p.weapon);
  const hypo = locked
    ? p.stats
    : applyAspect(
        applyEquipment(computeStats(p.upgrades), { ...p.equipment, [def.slot]: item }, p.weapon),
        p.aspect
      );
  // Every stat the swap can move, including the worn relic's mods and set
  // bonuses, so a loss can never hide behind the candidate's own mod list.
  // An empty slot is compared too: the chips then show exactly what the relic
  // would add, which is the only stat preview the sheet has for a first piece.
  const deltas = (Object.keys(p.stats) as Array<keyof PlayerStats>)
    .filter((stat) => typeof p.stats[stat] === 'number' && typeof hypo[stat] === 'number')
    .map((stat) => deltaChip(stat, p.stats[stat] as number, hypo[stat] as number))
    .filter((chip): chip is HTMLElement => chip !== null);
  const better = !worn || isStrictUpgrade(p.stats, hypo);
  const equipBtn = button(
    worn ? (better ? 'Upgrade' : 'Swap') : 'Equip',
    () => act.equip(item.uid),
    'btn small primary'
  );
  equipBtn.dataset.action = `equip:${item.uid}`;
  if (locked) {
    equipBtn.disabled = true;
    equipBtn.title = `${def.name} only works with the ${lockedTo.join(' or ')} stance`;
  }
  const price = relicSellShards(def, item.rank ?? 0, sellMult);
  const sell = confirmButton(
    `Sell · ${price}`,
    'Confirm sale',
    () => act.sell(item.uid),
    'btn small'
  );
  sell.title = `Sell for ${price} shards`;
  sell.dataset.action = `sell:${item.uid}`;
  const discard = confirmButton('Discard', 'Confirm', () => act.discard(item.uid), 'btn small');
  discard.title = 'Destroy this relic for nothing (frees a bag slot)';
  discard.dataset.action = `discard:${item.uid}`;
  const noteParts: string[] = [];
  noteParts.push(
    worn ? `Carried · swaps with ${itemName(worn)}` : `Carried · fills the empty ${def.slot} slot`
  );
  if (lockedTo.length > 0)
    noteParts.push(
      locked
        ? `Needs the ${lockedTo.join(' or ')} stance`
        : `Active with the ${lockedTo.join(' or ')} stance`
    );
  // A locked relic cannot be worn, so the set line must not promise its count.
  const hypothetical = locked ? p.equipment : { ...p.equipment, [def.slot]: item };
  return detailCard(
    item,
    noteParts.join(' · '),
    deltas,
    hypothetical,
    false,
    p.weapon,
    equipBtn,
    sell,
    discard
  );
}

/**
 * The best-flow figure as a multiplier, never the raw streak count. The hub
 * used to print `x${bestResonance}`, so a full streak read "Best flow x10"
 * (implying a 10x multiplier) while the death screen printed "x1.50" for the
 * same achievement and the live HUD read "FLOW 10 - x1.50". Both screens now
 * share this one formatter so they cannot drift apart again.
 */
export function flowLabel(count: number): string {
  return `x${resonanceMultiplier(count).toFixed(2)}`;
}

/**
 * The set line on a relic sheet. `withThis` is the count the set reaches if the
 * viewed relic is worn, so a bag piece that completes a set says so instead of
 * quoting the count without it.
 */
export function relicSetLine(
  name: string,
  total: number,
  wornNow: number,
  withThis: number
): string {
  const shown = Math.min(wornNow, total);
  const shownWith = Math.min(withThis, total);
  if (shownWith === shown) return `${name} · ${shown}/${total} worn`;
  return `${name} · ${shown}/${total} worn now · ${shownWith}/${total} with this`;
}

/** The same slots with one cleared, so the sheet can count the set without its own piece. */
function omitSlot(slots: EquipmentSlots, slot: EquipmentSlot): EquipmentSlots {
  return { ...slots, [slot]: null };
}

function detailCard(
  item: EquipmentItem,
  note: string,
  deltas: HTMLElement[],
  equipped: EquipmentSlots,
  worn: boolean,
  weapon: string,
  ...actions: HTMLElement[]
): HTMLElement {
  const def = equipmentDef(item.defId);
  const set = setForRelic(def.id);
  // Count only the pieces the stance keeps live, so the line matches the
  // bonuses applyEquipment actually pays.
  const setCount = set ? wornSetCount(set, equipped, weapon) : 0;
  const flavorClause = def.description
    .split('. ')
    .filter((s) => !/\d/.test(s))
    .map((s) => s.trim())
    .filter(Boolean)
    .join('. ');
  // A worn piece is already counted; a bag piece is compared against the same
  // block with its own slot cleared, so the line can name both counts.
  const setNow = !set
    ? 0
    : worn
      ? setCount
      : wornSetCount(set, omitSlot(equipped, def.slot), weapon);
  const setLine = set
    ? h(
        'div',
        { class: 'gear-set' },
        // Sets pay at 2 and 3 pieces; most now list a fourth alternate, so
        // the denominator is the completion threshold, not the piece list.
        relicSetLine(set.name, 3, setNow, setCount),
        h('div', { class: 'gear-set-bonus' }, `2 pieces: ${modSummary(set.two)}`),
        h('div', { class: 'gear-set-bonus' }, `3 pieces: ${modSummary(set.three)}`)
      )
    : null;
  return h(
    'div',
    { class: `relic-detail ${def.rarity}`, 'aria-live': 'polite' },
    h('img', {
      class: 'relic-detail-icon',
      src: relicIconUrl(item.defId),
      alt: '',
      draggable: 'false',
    }),
    h(
      'div',
      { class: 'gear-copy' },
      h('div', { class: 'gear-name' }, itemName(item), rarityTag(def.rarity)),
      h('div', { class: 'gear-slot' }, note),
      h(
        'div',
        { class: 'gear-desc gear-ranked' },
        (item.rank ?? 0) > 0
          ? `Forged +${item.rank}: ${modSummary(def.mods, reforgeScale(item.rank ?? 0))}`
          : modSummary(def.mods, reforgeScale(item.rank ?? 0))
      ),
      (item.rank ?? 0) === 0
        ? h('div', { class: 'gear-desc' }, def.description)
        : flavorClause
          ? h('div', { class: 'gear-desc' }, flavorClause)
          : null,
      setLine,
      deltas.length > 0 ? h('div', { class: 'gear-deltas' }, ...deltas) : null
    ),
    h('div', { class: 'gear-actions' }, ...actions)
  );
}

export function trainingScreen(
  meta: Meta,
  onPick: (id: 'sword' | 'spear' | 'greatsword') => void,
  onBack: () => void
): HTMLElement {
  // Dash reach is no longer sold here: it is earned inside an expedition as
  // the Long Stride skill card on level-up (up to three times the base dash).
  const dashNoteRow = h(
    'div',
    { class: 'panel' },
    h(
      'div',
      { class: 'gear-row' },
      h('span', { class: 'gear-slot' }, 'dash'),
      h(
        'div',
        { class: 'gear-copy' },
        h('div', { class: 'gear-name' }, 'Dash reach · Long Stride skill card'),
        h(
          'div',
          { class: 'gear-desc' },
          'Widen your dash in the maze by taking Long Stride when the walker levels up; two cards take it to three times the base reach. The Training Yard no longer sells dash training.'
        )
      )
    )
  );
  const cards = WEAPONS.map((weapon) => {
    const active = meta.startingWeapon === weapon.id;
    const pick = button(
      active ? 'Equipped' : 'Train with this',
      () => onPick(weapon.id),
      'btn small'
    );
    pick.disabled = active;
    pick.dataset.action = `train:${weapon.id}`;
    pick.setAttribute(
      'aria-label',
      active ? rowActionLabel('Equipped', weapon.name) : rowActionLabel('Train', weapon.name)
    );
    const artName =
      weapon.id === 'spear'
        ? 'Piercing Spiral'
        : weapon.id === 'greatsword'
          ? 'Ground Fissure'
          : 'Whirlwind Crescent';
    return h(
      'div',
      { class: `restoration weapon-card${active ? ' lit' : ''}` },
      h(
        'div',
        { class: 'weapon-card-header' },
        h('img', {
          class: 'weapon-preview-icon',
          src: assetUrl(`sprites/ui/weapon_${weapon.id}.png`),
          alt: weapon.name,
        }),
        h(
          'div',
          { class: 'weapon-card-title' },
          h('div', { class: 'rest-name' }, weapon.name),
          h('span', { class: 'rest-level' }, active ? 'current' : 'stance')
        )
      ),
      h('p', { class: 'rest-desc' }, weapon.blurb),
      h(
        'div',
        { class: 'weapon-card-pills' },
        h('span', { class: 'weapon-pill' }, h('b', {}, `${weapon.steps.length}-hit`), ' combo'),
        h('span', { class: 'weapon-pill' }, h('b', {}, `${weapon.style}`), ' swing'),
        h('span', { class: 'weapon-pill' }, h('b', {}, `Art:`), ` ${artName}`)
      ),
      pick
    );
  });
  return h(
    'div',
    { class: 'screen place-screen' },
    h('div', { class: 'heading' }, 'The Training Yard'),
    h(
      'div',
      { class: 'subtitle' },
      'Choose the stance every expedition begins with. Dash reach comes from Long Stride skill cards in the maze. Switch stance mid-run with 1 / 2 / 3.'
    ),
    h('div', { class: 'hub-grid' }, ...cards),
    dashNoteRow,
    h('div', { class: 'menu' }, button('Back', onBack, 'btn primary'))
  );
}

/** Echoes one meditation costs; the purchase in App checks the same number. */
export const MEDITATION_COST = 20;

/**
 * The stone's image per state: silent rock with no boon, then the shrine of
 * the boon resting in the walker. Meditating visibly changes the stone.
 */
export const MEDITATION_ART: Readonly<Record<string, string>> = {
  none: 'sprites/props/station_meditation.png',
  vitality: 'sprites/props/station_hearth.png',
  edge: 'sprites/props/station_armory.png',
  flow: 'sprites/props/station_wellspring.png',
};

export function meditationScreen(
  meta: Meta,
  onBuy: (boon: 'vitality' | 'edge' | 'flow') => void,
  onBack: () => void
): HTMLElement {
  const options: Array<{ id: 'vitality' | 'edge' | 'flow'; name: string; text: string }> = [
    { id: 'vitality', name: BOON_NAMES.vitality, text: '+20 max health next expedition' },
    { id: 'edge', name: BOON_NAMES.edge, text: '+18% melee damage next expedition' },
    {
      id: 'flow',
      name: BOON_NAMES.flow,
      text: '+15 max mana and faster regeneration next expedition',
    },
  ];
  const rows = options.map((option) => {
    const preview = boonGrantPreview({ ...meta, boon: option.id });
    if (preview.spillCount > 0 && preview.spill) {
      try {
        option.text = `+1 ${upgradeDef(preview.spill).name} stack next expedition (${BOON_NAMES[option.id]} is full)`;
      } catch {
        /* keep the primary text */
      }
    }
    const active = meta.boon === option.id;
    const switching = !!meta.boon && !active;
    const buy = button(
      active ? 'Meditating' : switching ? 'Switch · free' : `Meditate · ${MEDITATION_COST} echoes`,
      () => onBuy(option.id),
      'btn small'
    );
    buy.disabled = active || (!switching && meta.echoes < MEDITATION_COST);
    buy.dataset.action = `boon:${option.id}`;
    buy.setAttribute(
      'aria-label',
      active
        ? rowActionLabel('Meditating', option.name)
        : switching
          ? rowActionLabel('Switch', option.name, 'free')
          : rowActionLabel('Meditate', option.name, `${MEDITATION_COST} echoes`)
    );
    return h(
      'div',
      { class: `restoration${active ? ' lit' : ''}` },
      h('div', { class: 'rest-head' }, h('span', { class: 'rest-name' }, option.name)),
      h('p', { class: 'rest-desc' }, option.text),
      buy
    );
  });
  const chosen = options.find((option) => option.id === meta.boon);
  const note = meditationNote(meta.echoes, meta.boon);
  return h(
    'div',
    { class: 'screen place-screen' },
    h('div', { class: 'heading' }, 'The Meditation Stone'),
    h('div', { class: 'subtitle' }, 'One boon carries into your next expedition.'),
    h(
      'div',
      { class: 'place-body' },
      h(
        'div',
        { class: `place-art${chosen ? ' meditating' : ''}`, 'data-boon': meta.boon ?? '' },
        h('img', { src: assetUrl(MEDITATION_ART[meta.boon ?? 'none']), alt: '' }),
        h(
          'div',
          { class: 'place-art-caption' },
          chosen ? `${chosen.name} rests in you.` : 'The stone waits in silence.'
        )
      ),
      h(
        'div',
        { class: 'place-content' },
        h(
          'div',
          { class: 'panel place-panel' },
          h('div', { class: 'cairn-total' }, echoCount(meta.echoes)),
          h('div', { class: 'meditation-list' }, ...rows),
          h('div', { class: 'place-note' }, note)
        ),
        h('div', { class: 'menu' }, button('Back', onBack))
      )
    )
  );
}

/** The Sanctuary Notice Board: one posted note per resident's next chapter. */
export function noticeBoardScreen(
  meta: Meta,
  snapshot: QuestSnapshot,
  opts: {
    trackedQuest: string | null;
    onAccept: (id: string) => void;
    onTrack: (id: string | null) => void;
    onVisit: (npcId: string) => void;
    onOpenLog: () => void;
    onBack: () => void;
    daily?: {
      contract: DailyBounty;
      progress: { kills: number; claimed: boolean };
      onClaim: () => void;
    };
    weekly?: {
      contract: DailyBounty;
      progress: { kills: number; claimed: boolean };
      onClaim: () => void;
    };
    relicReady?: Array<{
      npcId: string;
      relicName: string;
      stage: number;
      echoes: number;
      rankSpend?: number;
    }>;
  }
): HTMLElement {
  const entries = questBoardEntries(meta, snapshot);
  const available = entries.filter((entry) => !entry.accepted);
  const active = entries.filter((entry) => entry.accepted);

  const note = (entry: (typeof entries)[number]): HTMLElement => {
    const { quest } = entry;
    const name = NPCS[quest.npcId]?.name ?? quest.npcId;
    const pct = Math.min(100, Math.round((entry.progress / quest.target) * 100));
    const tracked = opts.trackedQuest === quest.id;
    return h(
      'article',
      { class: `notice-note${entry.accepted ? ' active' : ''}${tracked ? ' tracked' : ''}` },
      h('div', { class: 'notice-pin' }),
      h(
        'div',
        { class: 'notice-head' },
        h('img', {
          src: assetUrl(`sprites/props/${portraitForNpc(quest.npcId)}.png`),
          alt: name,
          draggable: 'false',
        }),
        h(
          'div',
          { class: 'notice-copy' },
          h('div', { class: 'quest-name' }, quest.name),
          h('div', { class: 'notice-giver' }, `${name} · ${questChapterLabel(quest)}`)
        ),
        entry.ready ? h('span', { class: 'quest-state ready' }, 'Ready to claim') : null
      ),
      h('p', { class: 'quest-text' }, quest.text),
      h(
        'div',
        { class: 'notice-reward' },
        `${quest.rewardEchoes} echoes${quest.rewardItem ? ' + a relic' : ''}${
          questBonusNote(quest, questRawProgress(quest, snapshot)) ?? ''
        }`
      ),
      entry.progress > 0
        ? h(
            'div',
            { class: 'quest-progress' },
            h('span', { class: 'quest-bar' }, h('span', { style: `width:${pct}%` })),
            h(
              'span',
              { class: 'quest-numbers' },
              `${Math.min(entry.progress, quest.target)}/${quest.target}`
            )
          )
        : null,
      h(
        'div',
        { class: 'notice-actions' },
        entry.accepted
          ? null
          : (() => {
              const accept = button('Accept', () => opts.onAccept(quest.id), 'btn small primary');
              accept.setAttribute('aria-label', rowActionLabel('Accept', quest.name));
              return accept;
            })(),
        (() => {
          const verb = tracked ? 'Untrack' : 'Track';
          const trackBtn = button(verb, () => opts.onTrack(tracked ? null : quest.id), 'btn small');
          trackBtn.setAttribute('aria-label', rowActionLabel(verb, quest.name));
          return trackBtn;
        })(),
        button(
          entry.ready ? 'Claim with the giver' : `Visit ${name}`,
          () => opts.onVisit(quest.npcId),
          'btn small'
        )
      )
    );
  };

  return h(
    'div',
    { class: 'screen hub notice-board' },
    h('div', { class: 'heading' }, 'The Notice Board'),
    h('div', { class: 'subtitle' }, 'Tasks the residents still need done.'),
    h('div', { class: 'title small' }, 'Work for the willing'),
    h(
      'div',
      { class: 'meta-line' },
      `${available.length} open notice${available.length === 1 ? '' : 's'} · ${active.length} in progress${(() => {
        const readyContracts =
          (opts.daily &&
          !opts.daily.progress.claimed &&
          opts.daily.progress.kills >= opts.daily.contract.target
            ? 1
            : 0) +
          (opts.weekly &&
          !opts.weekly.progress.claimed &&
          opts.weekly.progress.kills >= opts.weekly.contract.target
            ? 1
            : 0);
        return readyContracts > 0
          ? ` · ${readyContracts} contract${readyContracts === 1 ? '' : 's'} ready to claim`
          : '';
      })()} · ${(() => {
        const kept = claimedChapterCount(meta.quests.claimed);
        return `${kept} chapter${kept === 1 ? '' : 's'} kept`;
      })()}`
    ),
    opts.daily || opts.weekly || (opts.relicReady && opts.relicReady.length > 0)
      ? h(
          'section',
          { class: 'notice-section' },
          h(
            'div',
            { class: 'quest-section-head' },
            h('span', {}, 'Contracts & commissions'),
            h(
              'span',
              { class: 'quest-count' },
              `${(opts.daily ? 1 : 0) + (opts.weekly ? 1 : 0) + (opts.relicReady?.length ?? 0)}`
            )
          ),
          ...(opts.daily
            ? [
                h(
                  'div',
                  { class: 'notice-reward' },
                  `Daily mark · ${opts.daily.contract.road === 'short' ? 'short road · ' : opts.daily.contract.road === 'long' ? 'long road · ' : ''}${opts.daily.contract.name} ${Math.min(opts.daily.progress.kills, opts.daily.contract.target)}/${opts.daily.contract.target} · ${opts.daily.contract.reward} echoes${opts.daily.progress.claimed ? ' · claimed' : opts.daily.progress.kills >= opts.daily.contract.target ? ' · ready to claim' : opts.daily.progress.kills === 0 ? ' · choose a road in the quest log' : ''}`,
                  !opts.daily.progress.claimed &&
                    opts.daily.progress.kills >= opts.daily.contract.target
                    ? button('Claim the mark', opts.daily.onClaim, 'btn small primary')
                    : null
                ),
              ]
            : []),
          ...(opts.weekly
            ? [
                h(
                  'div',
                  { class: 'notice-reward' },
                  `Weekly contract · ${opts.weekly.contract.road === 'short' ? 'short road · ' : ''}${opts.weekly.contract.name} ${Math.min(opts.weekly.progress.kills, opts.weekly.contract.target)}/${opts.weekly.contract.target} · ${opts.weekly.contract.reward} echoes${opts.weekly.progress.claimed ? ' · claimed' : opts.weekly.progress.kills >= opts.weekly.contract.target ? ' · ready to claim' : opts.weekly.progress.kills === 0 ? ' · choose a road in the quest log' : ''}`,
                  !opts.weekly.progress.claimed &&
                    opts.weekly.progress.kills >= opts.weekly.contract.target
                    ? button('Claim the contract', opts.weekly.onClaim, 'btn small primary')
                    : null
                ),
              ]
            : []),
          ...(opts.relicReady ?? []).map((row) =>
            h(
              'div',
              { class: 'notice-reward' },
              `${NPCS[row.npcId]?.name ?? row.npcId} wants the ${row.relicName} — commission ${row.stage} of 2 · ${row.echoes} echoes${(row.rankSpend ?? 0) > 0 ? ` · +${row.rankSpend} forging back` : ''} — you hold it · `,
              button('Visit', () => opts.onVisit(row.npcId), 'btn small')
            )
          )
        )
      : null,
    active.length > 0
      ? h(
          'section',
          { class: 'notice-section' },
          h(
            'div',
            { class: 'quest-section-head' },
            h('span', {}, 'In progress'),
            h('span', { class: 'quest-count' }, `${active.length}`)
          ),
          ...active.map(note)
        )
      : null,
    h(
      'section',
      { class: 'notice-section' },
      h(
        'div',
        { class: 'quest-section-head' },
        h('span', {}, 'Posted notices'),
        h('span', { class: 'quest-count' }, `${available.length}`)
      ),
      ...(available.length > 0
        ? available.map(note)
        : [
            h(
              'div',
              { class: 'quest-empty' },
              opts.daily
                ? 'Every chapter notice has been taken down. Contracts & commissions are above — and in the quest log.'
                : 'Every notice has been taken down. Talk to a resident.'
            ),
          ])
    ),
    h(
      'div',
      { class: 'menu' },
      button('Open the quest log', opts.onOpenLog, 'btn'),
      button('Back', opts.onBack, 'btn primary')
    )
  );
}

/** The quest section: every task, its giver, and where it stands. */
export function questLogScreen(
  meta: Meta,
  snapshot: QuestSnapshot,
  daily: {
    contract: DailyBounty;
    progress: { kills: number; claimed: boolean };
    choices?: DailyBounty[];
    choiceIndex?: number;
    onClaimDaily?: () => void;
    onChooseDaily?: (choice: number) => void;
  },
  opts: {
    onClaimDaily: () => void;
    onChooseDaily?: (choice: number) => void;
    weekly: {
      contract: DailyBounty;
      progress: { kills: number; claimed: boolean };
      choices?: DailyBounty[];
      choiceIndex?: number;
      onClaim: () => void;
      onChooseWeekly?: (choice: number) => void;
    };
    trackedQuest: string | null;
    onTrack: (id: string | null) => void;
    /** Remembers the selected tab across the App's claim/track re-renders. */
    initialTab?: string;
    onTab?: (key: string) => void;
  },
  onBack: () => void
): HTMLElement {
  interface View {
    quest: (typeof QUESTS)[number];
    accepted: boolean;
    claimed: boolean;
    ready: boolean;
    offered: boolean;
    progress: number;
  }
  const views: View[] = QUESTS.map((quest) => {
    const accepted = meta.quests.accepted.includes(quest.id);
    const claimed = meta.quests.claimed.includes(quest.id);
    const progress = questProgress(quest, snapshot);
    return {
      quest,
      accepted,
      claimed,
      ready: accepted && !claimed && progress >= quest.target,
      // Only the resident's next chapter can be accepted; later chapters are locked.
      offered: nextQuestForNpc(quest.npcId, meta.quests.claimed)?.id === quest.id,
      progress,
    };
  });
  const active = views.filter((view) => view.accepted && !view.claimed && !view.ready);
  const ready = views.filter((view) => view.ready);
  const done = views.filter((view) => view.claimed);
  const available = views.filter((view) => view.offered && !view.accepted && !view.claimed);
  const locked = views.filter((view) => !view.offered && !view.accepted && !view.claimed);

  const card = (view: View): HTMLElement => {
    const { quest } = view;
    const name = NPCS[quest.npcId]?.name ?? quest.npcId;
    const state = view.claimed
      ? { label: 'Completed', tone: 'done' }
      : view.ready
        ? { label: 'Ready to claim', tone: 'ready' }
        : view.accepted
          ? { label: 'In progress', tone: 'active' }
          : view.offered
            ? { label: 'Available', tone: 'new' }
            : { label: 'Locked', tone: 'locked' };
    const pct = Math.min(
      100,
      Math.round((Math.min(view.progress, quest.target) / quest.target) * 100)
    );
    const bonus = questBonus(quest);
    const raw = questRawProgress(quest, snapshot);
    const bonusPct = bonus
      ? Math.min(100, Math.round((Math.min(raw, bonus.target) / bonus.target) * 100))
      : 0;
    return h(
      'article',
      {
        class: `quest-card${view.claimed ? ' done' : view.ready ? ' lit' : ''}${opts.trackedQuest === quest.id ? ' tracked' : ''}`,
      },
      h(
        'div',
        { class: 'quest-avatar' },
        h('img', {
          src: assetUrl(`sprites/props/${portraitForNpc(quest.npcId)}.png`),
          alt: name,
          draggable: 'false',
        })
      ),
      h(
        'div',
        { class: 'quest-body' },
        h(
          'div',
          { class: 'quest-top' },
          h('span', { class: 'quest-name' }, quest.name),
          h('span', { class: `quest-state ${state.tone}` }, state.label)
        ),
        h('p', { class: 'quest-text' }, quest.text),
        h(
          'div',
          { class: 'quest-giver' },
          `${name} · ${questChapterLabel(quest)} · ${questRewardNote(quest.rewardEchoes)}${quest.rewardItem ? ' · + a relic' : ''}`
        ),
        h(
          'div',
          { class: 'quest-progress' },
          h('span', { class: 'quest-bar' }, h('span', { style: `width:${pct}%` })),
          h(
            'span',
            { class: 'quest-numbers' },
            `${Math.min(view.progress, quest.target)}/${quest.target}`
          )
        ),
        bonus
          ? h(
              'div',
              { class: 'quest-bonus' },
              h('span', { class: 'quest-bonus-label' }, `Bonus +${bonus.echoes} echoes`),
              h('span', { class: 'quest-bar bonus' }, h('span', { style: `width:${bonusPct}%` })),
              h(
                'span',
                { class: 'quest-numbers' },
                `${Math.min(raw, bonus.target)}/${bonus.target}`
              )
            )
          : null,
        view.claimed || (!view.offered && !view.accepted)
          ? null
          : h(
              'div',
              { class: 'quest-actions' },
              (() => {
                const verb = opts.trackedQuest === quest.id ? 'Untrack' : 'Track';
                const trackBtn = button(
                  verb,
                  () => opts.onTrack(opts.trackedQuest === quest.id ? null : quest.id),
                  'btn small'
                );
                trackBtn.setAttribute('aria-label', rowActionLabel(verb, quest.name));
                return trackBtn;
              })()
            )
      )
    );
  };

  const section = (key: string, label: string, items: View[]): HTMLElement =>
    h(
      'section',
      { class: 'quest-section', 'data-section': key },
      h(
        'div',
        { class: 'quest-section-head' },
        h('span', {}, label),
        h('span', { class: 'quest-count' }, `${items.length}`)
      ),
      ...(items.length > 0
        ? items.map((view) => card(view))
        : [h('div', { class: 'quest-empty' }, 'Nothing here yet.')])
    );

  const roadName = (c: DailyBounty): string =>
    c.road === 'short' ? 'Short road' : c.road === 'long' ? 'Long road' : 'Standard road';
  const choiceRow = (
    choices: DailyBounty[] | undefined,
    choiceIndex: number | undefined,
    onChoose: ((choice: number) => void) | undefined
  ): HTMLElement | null =>
    choices && choices.length > 1 && onChoose
      ? h(
          'div',
          { class: 'quest-actions' },
          ...choices.map((c, i) => {
            const b = button(
              `${roadName(c)} · ${c.target} ${c.name} · ${c.reward} echoes`,
              () => onChoose(i),
              `btn small${i === (choiceIndex ?? 0) ? ' primary' : ''}`
            );
            b.setAttribute('aria-label', rowActionLabel('Choose', `${roadName(c)} ${c.name}`));
            return b;
          })
        )
      : null;

  const dailyReady = !daily.progress.claimed && daily.progress.kills >= daily.contract.target;
  const dailyPct = Math.min(
    100,
    Math.round(
      (Math.min(daily.progress.kills, daily.contract.target) / daily.contract.target) * 100
    )
  );
  const dailyCard = h(
    'article',
    {
      class: `quest-card daily${dailyReady || daily.progress.claimed ? ' lit' : ''}`,
      'data-bounty': 'daily',
    },
    h(
      'div',
      { class: 'quest-body' },
      h(
        'div',
        { class: 'quest-top' },
        h('span', { class: 'quest-name' }, `Daily mark · ${daily.contract.name}`),
        h(
          'span',
          {
            class: `quest-state ${daily.progress.claimed ? 'done' : dailyReady ? 'ready' : 'active'}`,
          },
          daily.progress.claimed ? 'Claimed' : dailyReady ? 'Ready to claim' : 'Hunting'
        )
      ),
      h(
        'p',
        { class: 'quest-text' },
        `Put down ${daily.contract.target} ${daily.contract.name.toLowerCase()} before the day turns.`
      ),
      daily.progress.kills === 0 && !daily.progress.claimed
        ? choiceRow(daily.choices, daily.choiceIndex, opts.onChooseDaily)
        : null,
      h(
        'div',
        { class: 'quest-giver' },
        `Reward ${daily.contract.reward} echoes${firstSectionForSpecies(daily.contract.defId) ? ` · first met in section ${firstSectionForSpecies(daily.contract.defId)}` : ''} · resets with the day`
      ),
      h(
        'div',
        { class: 'quest-progress' },
        h('span', { class: 'quest-bar' }, h('span', { style: `width:${dailyPct}%` })),
        h(
          'span',
          { class: 'quest-numbers' },
          `${Math.min(daily.progress.kills, daily.contract.target)}/${daily.contract.target}`
        )
      ),
      dailyReady
        ? h(
            'div',
            { class: 'gear-actions' },
            button('Claim the mark', opts.onClaimDaily, 'btn small primary')
          )
        : null
    )
  );

  const weeklyReady =
    !opts.weekly.progress.claimed && opts.weekly.progress.kills >= opts.weekly.contract.target;
  const weeklyPct = Math.min(
    100,
    Math.round(
      (Math.min(opts.weekly.progress.kills, opts.weekly.contract.target) /
        opts.weekly.contract.target) *
        100
    )
  );
  const weeklyCard = h(
    'article',
    {
      class: `quest-card weekly${weeklyReady || opts.weekly.progress.claimed ? ' lit' : ''}`,
      'data-bounty': 'weekly',
    },
    h(
      'div',
      { class: 'quest-body' },
      h(
        'div',
        { class: 'quest-top' },
        h('span', { class: 'quest-name' }, `Weekly contract · ${opts.weekly.contract.name}`),
        h(
          'span',
          {
            class: `quest-state ${opts.weekly.progress.claimed ? 'done' : weeklyReady ? 'ready' : 'active'}`,
          },
          opts.weekly.progress.claimed ? 'Claimed' : weeklyReady ? 'Ready to claim' : 'Hunting'
        )
      ),
      h(
        'p',
        { class: 'quest-text' },
        `Hunt ${opts.weekly.contract.target} ${opts.weekly.contract.name.toLowerCase()} before the week turns.`
      ),
      h(
        'div',
        { class: 'quest-giver' },
        `Reward ${opts.weekly.contract.reward} echoes${firstSectionForSpecies(opts.weekly.contract.defId) ? ` · first met in section ${firstSectionForSpecies(opts.weekly.contract.defId)}` : ''} · resets with the ISO week`
      ),
      h(
        'div',
        { class: 'quest-progress' },
        h('span', { class: 'quest-bar' }, h('span', { style: `width:${weeklyPct}%` })),
        h(
          'span',
          { class: 'quest-numbers' },
          `${Math.min(opts.weekly.progress.kills, opts.weekly.contract.target)}/${opts.weekly.contract.target}`
        )
      ),
      !opts.weekly.progress.claimed && opts.weekly.progress.kills === 0
        ? choiceRow(opts.weekly.choices, opts.weekly.choiceIndex, opts.weekly.onChooseWeekly)
        : null,
      weeklyReady
        ? h(
            'div',
            { class: 'gear-actions' },
            button('Claim the contract', opts.weekly.onClaim, 'btn small primary')
          )
        : null
    )
  );

  const tabs: Array<{ key: string; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'active', label: 'Active' },
    { key: 'ready', label: 'Ready' },
    { key: 'available', label: 'Available' },
    { key: 'done', label: 'Completed' },
  ];
  const tabButtons: HTMLButtonElement[] = [];
  const el = h(
    'div',
    { class: 'screen clear hub quest-log' },
    h('div', { class: 'heading' }, 'Quest Log'),
    h(
      'div',
      { class: 'subtitle' },
      `${active.length + (daily.progress.claimed || dailyReady ? 0 : 1) + (opts.weekly.progress.claimed || weeklyReady ? 0 : 1)} active · ${ready.length + (dailyReady ? 1 : 0) + (weeklyReady ? 1 : 0)} ready · ${done.length + (daily.progress.claimed ? 1 : 0) + (opts.weekly.progress.claimed ? 1 : 0)} completed · ${available.length} available`
    ),
    h(
      'div',
      { class: 'quest-tabs' },
      ...tabs.map((tab) => {
        const b = button(
          tab.label,
          () => {
            show(tab.key);
            opts.onTab?.(tab.key);
          },
          'btn small quest-tab'
        );
        tabButtons.push(b);
        return b;
      })
    ),
    dailyCard,
    weeklyCard,
    section('active', 'In progress', active),
    section('ready', 'Ready to claim', ready),
    section('available', 'Available from residents', available),
    section('locked', 'Locked — finish earlier chapters', locked),
    section('done', 'Completed', done),
    h('div', { class: 'menu' }, button('Back', onBack, 'btn primary'))
  );
  function show(view: string): void {
    el.querySelectorAll<HTMLElement>('.quest-section').forEach((node) => {
      const sectionKey = node.getAttribute('data-section');
      node.classList.toggle('hidden', view !== 'all' && sectionKey !== view);
    });
    el.querySelectorAll<HTMLElement>('[data-bounty]').forEach((node) => {
      const isDaily = node.getAttribute('data-bounty') === 'daily';
      const bounty = isDaily ? daily : opts.weekly;
      const bountyReady =
        !bounty.progress.claimed && bounty.progress.kills >= bounty.contract.target;
      const visible =
        view === 'all' ||
        (view === 'active' && !bounty.progress.claimed && !bountyReady) ||
        (view === 'ready' && bountyReady) ||
        (view === 'done' && bounty.progress.claimed);
      node.classList.toggle('hidden', !visible);
    });
    tabButtons.forEach((b, index) => {
      const active = tabs[index].key === view;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
  }
  show(opts.initialTab ?? 'all');
  return el;
}

/** The purse and the four consumable racks a stall line has to fit into. */
export interface ShopRacks {
  shards: number;
  healthFlasks: number;
  maxHealthFlasks: number;
  manaFlasks: number;
  maxManaFlasks: number;
  bombs: number;
  maxBombs: number;
  traps: number;
  maxTraps: number;
  /** Relics carried, and how many the bag holds. */
  bagSlots: number;
  maxBagSlots: number;
  /** Worn relics, and how many slots there are to wear. */
  wornSlots: number;
  maxWornSlots: number;
  /** Every relic def is already banked; the merchant has nothing new to sell. */
  relicsExhausted?: boolean;
  /** The bag holds a plain common the collect path would swap-sell. */
  bagHasJunk?: boolean;
  /** The deterministic merchant preview fits a worn slot (bag-full gate). */
  relicFits?: boolean;
}

/**
 * True when a bought relic is certain to be converted to shards on the floor:
 * the bag is full with no junk to swap-sell and every worn slot is taken, so
 * the pickup has nowhere to go but the sell-on-the-spot path.
 */
export function relicSureToBeSold(racks: ShopRacks): boolean {
  return (
    racks.bagSlots >= racks.maxBagSlots &&
    racks.wornSlots >= racks.maxWornSlots &&
    !racks.bagHasJunk
  );
}

/** How many of a line the walker can still carry, and what a full purchase costs them. */
function shopRoom(
  item: ShopItem,
  racks: ShopRacks
): { room: number; amount: number; fullLabel: string } | null {
  switch (item.id) {
    case 'health':
      return {
        room: racks.maxHealthFlasks - racks.healthFlasks,
        amount: 1,
        fullLabel: 'Flasks full',
      };
    case 'mana':
      return {
        room: racks.maxManaFlasks - racks.manaFlasks,
        amount: 1,
        fullLabel: 'Flasks full',
      };
    case 'bomb':
      return { room: racks.maxBombs - racks.bombs, amount: 2, fullLabel: 'Bombs full' };
    case 'trap':
      return { room: racks.maxTraps - racks.traps, amount: 2, fullLabel: 'Traps full' };
    default:
      return null;
  }
}

/**
 * What a shop line's button says, and whether the line can be bought right now.
 * A bundle has to fit whole: the stall charges the full price, so a rack with
 * room for one of two bombs is reported rather than half-filled. A relic is
 * refused when it is certain to be sold on the spot, because a merchant relic
 * converts to a handful of shards the moment it lands with nowhere to go.
 */
export function shopLineState(
  item: ShopItem,
  racks: ShopRacks
): { label: string; disabled: boolean } {
  if (item.sold) return { label: 'Sold', disabled: true };
  if (item.id === 'relic' && racks.relicsExhausted) {
    return { label: 'All relics owned', disabled: true };
  }
  if (
    item.id === 'relic' &&
    racks.bagSlots >= racks.maxBagSlots &&
    !racks.bagHasJunk &&
    !racks.relicFits
  ) {
    return { label: 'Bag full', disabled: true };
  }
  if (item.id === 'relic' && relicSureToBeSold(racks)) {
    return { label: 'Bag full', disabled: true };
  }
  const fit = shopRoom(item, racks);
  if (fit) {
    if (fit.room <= 0) return { label: fit.fullLabel, disabled: true };
    if (fit.room < fit.amount) {
      return {
        label: `Only ${fit.room} fits`,
        disabled: true,
      };
    }
  }
  return { label: `${item.cost} shards`, disabled: racks.shards < item.cost };
}

/** A maze merchant's stall: consumables and one relic, priced in shards. */
export function shopScreen(opts: {
  stock: readonly ShopItem[];
  racks: ShopRacks;
  onBuy: (id: ShopItemId) => void;
  onClose: () => void;
}): HTMLElement {
  const rows = opts.stock.map((item) => {
    const line = shopLineState(item, opts.racks);
    const buy = button(line.label, () => opts.onBuy(item.id), 'btn small primary');
    buy.disabled = line.disabled;
    buy.setAttribute(
      'aria-label',
      rowActionLabel(item.sold ? 'Sold' : 'Buy', item.name, line.label)
    );
    return h(
      'div',
      { class: `shop-row${item.sold ? ' sold' : ''}` },
      h('img', { class: 'shop-icon', src: shopIconUrl(item.id), alt: '', draggable: 'false' }),
      h(
        'div',
        { class: 'shop-copy' },
        h('div', { class: 'gear-name' }, item.name),
        h('div', { class: 'gear-note' }, item.detail)
      ),
      buy
    );
  });
  return h(
    'div',
    { class: 'screen hub' },
    h('div', { class: 'heading' }, 'The Merchant'),
    h('div', { class: 'subtitle' }, 'A merchant at the edge of the maze'),
    h('div', { class: 'title small' }, 'Wares for shards'),
    h(
      'div',
      { class: 'meta-line' },
      `You carry ${opts.racks.shards} shard${opts.racks.shards === 1 ? '' : 's'}.`
    ),
    opts.stock.length > 0
      ? h('div', { class: 'shop-grid' }, ...rows)
      : h('div', { class: 'panel' }, 'The stall is bare.'),
    h('div', { class: 'menu' }, button('Leave the stall', opts.onClose, 'btn primary'))
  );
}

export function pauseScreen(opts: {
  onResume: () => void;
  onSettings: () => void;
  onControls: () => void;
  onQuests: () => void;
  onAbandon: () => void;
  world?: World;
}): HTMLElement {
  return h(
    'div',
    { class: 'screen' },
    h('div', { class: 'heading' }, 'Paused'),
    opts.world ? pauseSummary(opts.world) : null,
    h(
      'div',
      { class: 'menu' },
      button('Resume', opts.onResume, 'btn primary'),
      button('Quests', opts.onQuests),
      button('Settings', opts.onSettings),
      button('Controls', opts.onControls),
      confirmButton('Abandon Run', 'Confirm abandon', opts.onAbandon)
    )
  );
}

/** Where the player stands this run, shown while paused. */
function pauseSummary(world: World): HTMLElement {
  const run = world.run;
  const owned = Object.entries(run.player.upgrades).filter(([, n]) => n > 0);
  return h(
    'div',
    { class: 'panel pause-panel' },
    h('div', { class: 'pause-objective' }, objectiveSummary(world.floorObjectives())),
    runStats(run),
    owned.length > 0
      ? h(
          'div',
          { class: 'echoes' },
          ...owned.map(([id, count]) => {
            // Old saves may name an upgrade that no longer exists; never let
            // the pause screen fail because of one unknown chip.
            let name = id.replace(/_/g, ' ');
            try {
              name = upgradeDef(id).name;
            } catch {
              /* keep the readable fallback */
            }
            return h('span', { class: 'echo-chip' }, `${name}${count > 1 ? ` x${count}` : ''}`);
          })
        )
      : h('div', { class: 'meta-line' }, 'No echoes gathered yet')
  );
}

/**
 * The short-purse hint under the dash row, mirroring the Meditation Stone's
 * wording. Null when the next tier can be paid for or both tiers are learned,
 * so the row never nags a player who is ready to buy.
 */
export function dashTrainingNote(meta: Meta): string | null {
  const cost = dashTrainingCost(meta);
  if (cost === undefined || meta.echoes >= cost) return null;
  const short = cost - meta.echoes;
  return `You need ${short} more ${short === 1 ? 'echo' : 'echoes'} to train the next tier.`;
}

/**
 * One line of optional-objective progress for the map and pause panels. Only
 * the rooms and the chest gate the floor bonus; the well and archive are
 * optional stops, so they trail the status under an explicit "optional:"
 * label instead of reading like outstanding requirements beside "bonus ready".
 */
export function objectiveSummary(goal: FloorObjectives): string {
  if (goal.claimed) return 'Floor restored · bonus claimed';
  const parts = [`Rooms ${goal.roomsCleared}/${goal.roomsTotal}`];
  if (goal.chestFound) parts.push(`Chest ${goal.chestUsed ? 'opened' : 'unopened'}`);
  parts.push(goal.complete ? 'bonus ready' : 'full clear for a bonus');
  const extras: string[] = [];
  if (goal.wellFound && !goal.wellUsed) extras.push('Well unused');
  if (goal.archiveFound && !goal.archiveUsed) extras.push('Archive unread');
  if (extras.length > 0) parts.push(`optional: ${extras.join(' · ')}`);
  return parts.join('  ·  ');
}

const SOURCE_TITLES: Record<UpgradeChoice['source'], string> = {
  level: 'Choose an Echo',
  chest: 'The Chest Remembers',
  shrine: 'The Well Answers',
  wayfarer: 'The Wayfarer Remembers',
};

/** The emblem shown on an upgrade card, keyed by the real ids in upgrades.ts. */
export function upgradeEmblem(id: string): string {
  // Exact techniques first: broad bolt/dash rules would shadow these two.
  if (id === 'bolt_pierce' || id === 'dash_strike') return 'sprites/ui/weapon_spear.png';
  if (['health', 'vitality', 'guard', 'aegis', 'vigor', 'leech', 'siphon', 'flask'].includes(id))
    return 'sprites/ui/health.png';
  if (['mana', 'bolt_power', 'bolt_split', 'channel', 'flow', 'mana_rack'].includes(id))
    return 'sprites/ui/mana.png';
  if (['dash', 'dash_charge', 'dash_reach', 'swift'].includes(id)) return 'sprites/ui/stamina.png';
  if (['shockwave', 'surge', 'brutal', 'frenzy'].includes(id))
    return 'sprites/ui/weapon_greatsword.png';
  if (['magnet', 'bomb_rig', 'trap_kit'].includes(id)) return 'sprites/ui/fragment_shard.png';
  if (['edge', 'haste', 'precision', 'deadeye'].includes(id)) return 'sprites/ui/weapon_sword.png';
  return 'sprites/ui/memory_fragment.png';
}

/**
 * The hint under the cards. A choice with no options still renders - the sim
 * dismisses it from its Continue button - so the hint must not name cards or
 * digits that are not on screen.
 */
export function choiceHint(optionCount: number, hasReroll: boolean): string {
  if (optionCount === 0) return 'Every echo is already mastered.';
  // The keyboard handler only knows Digit1..Digit3, and rollChoices can run dry before it fills
  // three slots, so name exactly as many digits as there are cards to pick.
  const keys = Array.from({ length: Math.min(optionCount, 3) }, (_, i) => String(i + 1)).join(
    ' / '
  );
  return hasReroll ? `Click a card · ${keys} · R rerolls` : `Click a card · ${keys}`;
}

export function choiceScreen(
  choice: UpgradeChoice,
  taken: Record<string, number>,
  onPick: (id: string) => void,
  reroll?: { cost: number; shards: number; onReroll: () => void }
): { el: HTMLElement; onKey: (e: KeyboardEvent) => void } {
  const cards = choice.options.map((id, i) => {
    const def = upgradeDef(id);
    const count = taken[id] ?? 0;
    const emblem = upgradeEmblem(id);
    return h(
      'button',
      { class: `card ${def.rarity}`, type: 'button' },
      h('div', { class: 'num' }, `${i + 1}`),
      h('div', { class: 'rarity' }, def.rarity),
      h(
        'div',
        { class: 'card-emblem' },
        h('img', { src: assetUrl(emblem), alt: def.name, class: 'card-emblem-icon' })
      ),
      h('div', { class: 'name' }, def.name),
      h('div', { class: 'desc' }, def.description),
      h(
        'div',
        { class: 'stacks' },
        def.maxStacks > 1 ? `${count} / ${def.maxStacks}` : count > 0 ? 'Owned' : 'Unique'
      )
    );
  });
  // A level-up lands on top of a fight, so its cards must not be taken by the
  // click that was already swinging. One deliberate click takes a card: the
  // screen arms after a grace, ignores double-clicks, and a mouse click only
  // counts once the pointer has travelled toward a card (or after a long,
  // stationary pause). Keyboard digits and gamepad confirm bypass the guard.
  const openedAt = performance.now();
  let pointerTravel = 0;
  let entry: { x: number; y: number } | null = null;
  let lastPointer = 'mouse';
  const pick = (id: string): void => {
    onPick(id);
  };
  cards.forEach((card, index) =>
    card.addEventListener('click', (event) => {
      if (event.button !== 0) return;
      if (!deliberateClick(event.detail)) return;
      const now = performance.now();
      const touch = lastPointer === 'touch';
      // A synthetic click (detail 0) comes from Enter, Space or the gamepad
      // confirm button, never from the swing that opened the level-up.
      const deliberate = event.detail === 0;
      const armed =
        deliberate || (touch ? now - openedAt >= 550 : choiceArmed(now, openedAt, pointerTravel));
      if (!armed) return;
      pick(choice.options[index]);
    })
  );
  const affordable = !!reroll && reroll.shards >= reroll.cost;
  const rerollButton =
    reroll && choice.options.length > 0
      ? button(`Reroll · ${reroll.cost} shards`, () => reroll.onReroll(), 'btn reroll')
      : null;
  if (rerollButton) rerollButton.disabled = !affordable;
  const el = h(
    'div',
    { class: 'screen' },
    h('div', { class: 'heading' }, SOURCE_TITLES[choice.source]),
    h('div', { class: 'cards' }, ...cards),
    rerollButton ? h('div', { class: 'menu reroll-menu' }, rerollButton) : null,
    h(
      'div',
      { class: 'meta-line' },
      choiceHint(choice.options.length, affordable && choice.options.length > 0)
    )
  );
  el.addEventListener('pointerdown', (event) => {
    lastPointer = event.pointerType;
  });
  el.addEventListener('pointermove', (event) => {
    if (!entry) entry = { x: event.clientX, y: event.clientY };
    pointerTravel = Math.max(
      pointerTravel,
      Math.hypot(event.clientX - entry.x, event.clientY - entry.y)
    );
  });
  // The canvas treats a right press as the bolt; inside the choice screen it
  // must never flash the browser context menu or re-trigger combat input.
  el.addEventListener('contextmenu', (event) => event.preventDefault());
  const onKey = (e: KeyboardEvent): void => {
    const index = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
    if (index >= 0 && choice.options[index]) pick(choice.options[index]);
    // Ignore auto-repeat so holding R cannot spend several rerolls at once.
    if (e.code === 'KeyR' && !e.repeat && reroll && affordable && choice.options.length > 0)
      reroll.onReroll();
    if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
      const focused = cards.indexOf(document.activeElement as HTMLButtonElement);
      const next =
        focused < 0
          ? e.code === 'ArrowRight'
            ? 0
            : cards.length - 1
          : (focused + (e.code === 'ArrowRight' ? 1 : cards.length - 1)) % cards.length;
      cards[next]?.focus();
    }
  };
  if (choice.options.length === 0) el.append(button('Continue', () => onPick('')));
  return { el, onKey };
}

function runStats(run: RunState): HTMLElement {
  const rows: Array<[string, string]> = [
    [
      'Section reached',
      `${run.depth + 1} · ${(() => {
        const plan = FLOOR_PLANS[Math.min(run.depth, FLOOR_PLANS.length - 1)];
        return plan.trialName ?? biomeInfo(plan.biome).name;
      })()}`,
    ],
    ['Level', `${run.player.level}`],
    ['Enemies defeated', `${run.stats.kills}`],
    ['Rooms cleared', `${run.stats.roomsCleared}`],
    ['Best flow', flowLabel(run.stats.bestResonance)],
    ['Near misses', `${run.stats.grazes}`],
    ['Loot surges', `${run.stats.surges}`],
    ['Floors restored', `${run.stats.floorsRestored}`],
    ['Memories recovered', `${run.fragmentsFound.length}`],
    ['Time', minutes(run.stats.elapsed)],
  ];
  return h(
    'dl',
    { class: 'stats' },
    ...rows.flatMap(([k, v], i) => [
      h('dt', { style: `--i:${i}` }, k),
      h('dd', { style: `--i:${i}` }, v),
    ])
  );
}

/** One settled run's legacy: score, best and freshly earned feats. */
function legacyLines(
  score: number,
  best: number,
  newFeats: readonly FeatDef[],
  difficulty?: string
): HTMLElement[] {
  const rows: HTMLElement[] = [
    h(
      'div',
      { class: 'legacy-score' },
      `Score ${score}`,
      h(
        'span',
        {},
        difficulty
          ? best > 0
            ? ` · best (${titleCaseDifficulty(difficulty)}) ${best}`
            : ` · best (${titleCaseDifficulty(difficulty)}) unplayed`
          : ` · best ${best}`
      )
    ),
  ];
  if (newFeats.length > 0)
    rows.push(
      h(
        'div',
        { class: 'legacy-feats' },
        h('span', { class: 'gear-name' }, 'Feats earned: '),
        ...newFeats.flatMap((feat, i) => [
          ...(i > 0 ? [h('span', {}, ' · ')] : []),
          h('span', { class: 'feat unlocked', title: feat.text }, feat.name),
        ])
      )
    );
  return rows;
}

/**
 * One line naming every part of an echo settlement, so a player who carried
 * shards home can see the bonuses on top of the half-shard rule instead of
 * taking the total on trust.
 */
function partsLine(parts: ReadonlyArray<{ label: string; value: number }>, empty: string): string {
  if (parts.length === 0) return empty;
  return parts.map((part) => `${part.label} +${part.value}`).join(' · ');
}

export function echoPartsLine(parts: ReadonlyArray<{ label: string; value: number }>): string {
  return partsLine(parts, 'no echoes banked');
}

/** The itemised audit trail behind the run score printed on the end screens. */
export function scorePartsLine(parts: ReadonlyArray<{ label: string; value: number }>): string {
  return partsLine(parts, 'no score earned');
}

export function deathScreen(
  run: RunState,
  opts: {
    echoes: number;
    echoParts?: ReadonlyArray<{ label: string; value: number }>;
    scoreParts?: ReadonlyArray<{ label: string; value: number }>;
    score: number;
    best: number;
    difficulty?: string;
    newFeats: readonly FeatDef[];
    checkpoint: number;
    /** False before the first checkpoint, when Retry would be a second Start from the Beginning. */
    hasCheckpoint: boolean;
    onRetry: () => void;
    onBeginning: () => void;
    onSanctuary: () => void;
  }
): HTMLElement {
  return h(
    'div',
    { class: 'screen' },
    h('div', { class: 'heading dead' }, 'You Were Forgotten'),
    h(
      'div',
      { class: 'subtitle' },
      run.fragmentsFound.length > 0
        ? 'But what you recovered stays with you.'
        : 'The world fades. Try again.'
    ),
    h(
      'div',
      {
        class: 'panel stats-panel',
        tabindex: '0',
        role: 'region',
        'aria-label': 'Run summary',
      },
      runStats(run),
      ...legacyLines(opts.score, opts.best, opts.newFeats, opts.difficulty),
      opts.scoreParts && opts.scoreParts.length > 0
        ? h('div', { class: 'score-parts' }, scorePartsLine(opts.scoreParts))
        : null
    ),
    run.deathRoom !== undefined || run.deathSection !== undefined
      ? h(
          'div',
          { class: 'meta-line' },
          `Fell${run.deathRoom ? ` in the ${run.deathRoom} room` : ''}${
            run.deathSection !== undefined ? ` · Section ${run.deathSection}` : ''
          }. ${
            run.bankedRelics.length > 0
              ? `The Sanctuary keeps the ${relicKinds(
                  run.bankedRelics.length
                )} you banked at the last checkpoint; every copy you found after it is lost.`
              : 'Nothing was banked since the last checkpoint, so the relics you carried are lost.'
          }`
        )
      : null,
    h('div', { class: 'echo-earned' }, `Echoes banked · +${opts.echoes}`),
    opts.echoParts && opts.echoParts.length > 0
      ? h('div', { class: 'echo-parts' }, echoPartsLine(opts.echoParts))
      : null,
    h(
      'div',
      { class: 'menu' },
      button('Return to Sanctuary', opts.onSanctuary, 'btn primary'),
      opts.hasCheckpoint ? button(`Retry from Section ${opts.checkpoint}`, opts.onRetry) : null,
      button('Start from the Beginning', opts.onBeginning)
    )
  );
}

export function victoryScreen(
  run: RunState,
  opts: {
    echoes: number;
    echoParts?: ReadonlyArray<{ label: string; value: number }>;
    scoreParts?: ReadonlyArray<{ label: string; value: number }>;
    score: number;
    best: number;
    difficulty?: string;
    victories: number;
    newFeats: readonly FeatDef[];
    onSanctuary: () => void;
  }
): HTMLElement {
  // Run epilogue (cyberpulse ADR-012): the ending reads back how many dawns
  // the walker has already brought home.
  const epilogue =
    opts.victories <= 1
      ? 'The first dawn. The First Memory writes it down twice, in case.'
      : opts.victories <= 4
        ? `Dawn number ${opts.victories}. The Sanctuary lights a lamp for each one now.`
        : `Dawn number ${opts.victories}. Walkers tell the story of the one who kept winning.`;
  return h(
    'div',
    { class: 'screen' },
    h('div', { class: 'title' }, 'The World Remembers'),
    h('div', { class: 'subtitle' }, 'The First Memory is remembered. The world begins again.'),
    h('div', { class: 'meta-line' }, epilogue),
    h(
      'div',
      {
        class: 'panel stats-panel',
        tabindex: '0',
        role: 'region',
        'aria-label': 'Run summary',
      },
      runStats(run),
      ...legacyLines(opts.score, opts.best, opts.newFeats, opts.difficulty),
      opts.scoreParts && opts.scoreParts.length > 0
        ? h('div', { class: 'score-parts' }, scorePartsLine(opts.scoreParts))
        : null
    ),
    h('div', { class: 'echo-earned' }, `Echoes banked · +${opts.echoes}`),
    opts.echoParts && opts.echoParts.length > 0
      ? h('div', { class: 'echo-parts' }, echoPartsLine(opts.echoParts))
      : null,
    h('div', { class: 'menu' }, button('Return to Sanctuary', opts.onSanctuary, 'btn primary'))
  );
}

/**
 * A sealed fragment's location lead-in. Five biome names already begin with "The", so adding a
 * second article produced "Not yet found · the The Void Between"; keep the name's own article.
 */
export function fragLocationHint(where: string): string {
  return where.toLowerCase().startsWith('the ') ? where : `the ${where}`;
}

/** The first sentence of a core's text: a thread for partially recovered memories. */
export function coreTeaser(text: string): string {
  return text.match(/^[^.!?]+[.!?]?/)?.[0]?.trim() ?? text;
}

/** The codex remembers which tab and bestiary filter the player last chose. */
export interface CodexViewState {
  view: 'memories' | 'bestiary';
  filter: string;
}

export function memoriesScreen(
  owned: readonly string[],
  bestiary: readonly string[],
  bestiaryKills: Readonly<Record<string, number>>,
  onBack: () => void,
  initial?: CodexViewState,
  onState?: (state: CodexViewState) => void
): HTMLElement {
  let view: CodexViewState['view'] = initial?.view ?? 'memories';
  let filter: (typeof bestiaryFilters)[number][0] =
    (initial?.filter as (typeof bestiaryFilters)[number][0]) ?? 'all';
  const report = (): void => onState?.({ view, filter });
  const have = new Set(owned);
  const loreProgress = memoriesProgress(owned);
  const cores = CORE_MEMORIES.map((core) => {
    const found = core.fragments.filter((f) => have.has(f));
    const complete = found.length === core.fragments.length;
    const fragments = core.fragments.flatMap((id) => {
      const fragment = MEMORY_FRAGMENTS.find((f) => f.id === id);
      if (have.has(id) && fragment)
        return [h('div', { class: 'frag found' }, `"${fragment.text}"`)];
      const where = fragmentHabitat(id);
      // The final Sanctuary fragment can be awarded by the fallback queue on
      // any floor, so promising "Sanctuary" here would be a false location.
      const hint =
        where === 'Sanctuary of Reconstruction'
          ? 'Not yet found · still adrift in the deep'
          : where
            ? `Not yet found · ${fragLocationHint(where)}`
            : null;
      return [
        h('div', { class: 'frag sealed' }, '· · ·'),
        hint ? h('div', { class: 'frag-location' }, hint) : null,
      ];
    });
    return h(
      'div',
      { class: complete ? 'memory complete' : 'memory' },
      h(
        'div',
        { class: 'memory-head' },
        h(
          'h5',
          { class: complete ? '' : 'locked' },
          complete ? core.title : `${core.title}  (${found.length}/${core.fragments.length})`
        ),
        h(
          'span',
          {
            class: 'memory-pips',
            role: 'img',
            'aria-label': `${found.length} of ${core.fragments.length} recovered`,
          },
          ...core.fragments.map((id) => h('i', { class: have.has(id) ? 'pip on' : 'pip' }))
        )
      ),
      complete
        ? h('p', {}, core.text)
        : found.length > 0
          ? h('p', { class: 'memory-thread' }, coreTeaser(core.text))
          : null,
      ...fragments
    );
  });
  const entries = bestiaryEntries(bestiary, bestiaryKills);
  const progress = bestiaryProgress(bestiary);
  const memoriesPanel = h(
    'div',
    {
      class: 'panel codex-panel',
      tabindex: '0',
      role: 'region',
      'aria-label': 'Memory fragments',
    },
    h(
      'div',
      { class: 'meta-line' },
      loreProgress.complete
        ? `Every fragment recovered · ${loreProgress.totalFragments} / ${loreProgress.totalFragments} · all ${loreProgress.totalCores} memories are whole.`
        : `${loreProgress.fragments} / ${loreProgress.totalFragments} fragments · ${loreProgress.cores} / ${loreProgress.totalCores} memories restored`
    ),
    ...cores
  );
  const cards = entries.map((entry) => {
    const detail = bestiaryDetail(entry.id, entry.seen, entry.kills);
    const detailBox = h('div', { class: 'beast-detail hidden' });
    const card = h(
      'div',
      {
        class: `beast${entry.seen ? '' : ' locked'}${entry.isBoss ? ' guardian' : ''}`,
        role: 'button',
        tabindex: '0',
        'aria-expanded': 'false',
      },
      beastArt(entry.id, entry.seen),
      h(
        'div',
        { class: 'beast-head' },
        h(
          'span',
          { class: 'beast-name' },
          entry.seen ? entry.name : entry.isBoss ? 'Unknown guardian' : 'Unknown enemy'
        ),
        h('span', { class: 'beast-kind' }, entry.isBoss ? 'Guardian' : 'Enemy')
      ),
      entry.seen ? h('div', { class: 'beast-kills' }, `Defeated \u00d7${entry.kills}`) : null,
      h(
        'div',
        { class: 'beast-desc' },
        entry.seen ? entry.description : 'Not yet encountered. The deep keeps its own records.'
      ),
      h('div', { class: 'beast-more' }, 'Where it waits ▾'),
      detailBox
    );
    let opened = false;
    const toggle = (): void => {
      opened = !opened;
      if (opened && detail && detailBox.childElementCount === 0) {
        detailBox.append(
          h(
            'div',
            { class: 'beast-stats' },
            detail.stats
              ? `Health ${detail.stats.health} · Damage ${detail.stats.damage} · XP ${detail.stats.xp}`
              : 'Sealed · record it to read its numbers.'
          ),
          h(
            'div',
            { class: 'beast-habitat' },
            `Found in ${detail.habitats
              .map(
                (habitat) =>
                  `Section ${habitat.section} (${habitat.title}${habitat.guardian ? ' · guardian' : ''})`
              )
              .join(', ')}`
          )
        );
      }
      card.classList.toggle('open', opened);
      card.setAttribute('aria-expanded', String(opened));
      detailBox.classList.toggle('hidden', !opened);
    };
    card.addEventListener('click', toggle);
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggle();
      }
    });
    return card;
  });
  const bestiaryFilters: Array<[BestiaryFilter, string]> = [
    ['all', 'All'],
    ['seen', 'Recorded'],
    ['sealed', 'Sealed'],
    ['guardians', 'Guardians'],
  ];
  const list = h('div', { class: 'beast-grid' }, ...cards);
  const filterButtons = bestiaryFilters.map(([id, label]) =>
    button(label, () => applyFilter(id), 'btn small')
  );
  function applyFilter(id: (typeof bestiaryFilters)[number][0]): void {
    filter = id;
    const shown = new Set(filterBestiary(entries, id).map((entry) => entry.id));
    cards.forEach((card, index) => card.classList.toggle('hidden', !shown.has(entries[index].id)));
    filterButtons.forEach((btn, at) => {
      const active = bestiaryFilters[at][0] === id;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    report();
  }
  const bestiaryPanel = h(
    'div',
    {
      class: 'panel codex-panel bestiary-panel hidden',
      tabindex: '0',
      role: 'region',
      'aria-label': 'Bestiary',
    },
    h(
      'div',
      { class: 'meta-line' },
      progress.complete
        ? `Every species recorded · ${progress.total} / ${progress.total} · the codex is whole.`
        : `${progress.recorded} / ${progress.total} recorded · defeat an enemy to reveal its field notes.`
    ),
    progress.complete
      ? h(
          'div',
          { class: 'codex-complete' },
          'Codex complete · the deep has no more names to hide.'
        )
      : null,
    h('div', { class: 'bestiary-filters' }, ...filterButtons),
    list
  );
  const memoriesTab = button('Memories', () => show('memories'), 'btn small');
  const bestiaryTab = button('Bestiary', () => show('bestiary'), 'btn small');
  const heading = h('div', { class: 'heading' }, 'Recovered Memories');
  const subtitle = h(
    'div',
    { class: 'meta-line' },
    'Fragments are kept between runs. Gather a memory’s fragments to restore it.'
  );
  const el = h(
    'div',
    { class: 'screen' },
    heading,
    subtitle,
    h('div', { class: 'codex-tabs' }, memoriesTab, bestiaryTab),
    memoriesPanel,
    bestiaryPanel,
    h('div', { class: 'menu' }, button('Back', onBack))
  );
  function show(next: CodexViewState['view']): void {
    view = next;
    const inBestiary = view === 'bestiary';
    heading.textContent = inBestiary ? 'Bestiary' : 'Recovered Memories';
    el.setAttribute('aria-label', heading.textContent);
    subtitle.textContent = inBestiary
      ? 'Bestiary field notes: every species, its habitat and the wounds it leaves behind.'
      : 'Fragments are kept between runs. Gather a memory’s fragments to restore it.';
    memoriesPanel.classList.toggle('hidden', inBestiary);
    bestiaryPanel.classList.toggle('hidden', !inBestiary);
    memoriesTab.classList.toggle('active', !inBestiary);
    memoriesTab.setAttribute('aria-pressed', String(!inBestiary));
    bestiaryTab.classList.toggle('active', inBestiary);
    bestiaryTab.setAttribute('aria-pressed', String(inBestiary));
    report();
  }
  show(initial?.view ?? 'memories');
  applyFilter((initial?.filter as (typeof bestiaryFilters)[number][0]) ?? 'all');
  return el;
}

/** Class list for a difficulty option: only the selected one is the primary button. */
export function difficultyButtonClass(
  selected: Settings['difficulty'],
  value: Settings['difficulty']
): string {
  return selected === value ? 'btn small primary' : 'btn small';
}

export function settingsScreen(
  settings: Settings,
  onChange: (s: Settings) => void,
  onBack: () => void
): HTMLElement {
  const current = { ...settings };
  const slider = (
    label: string,
    key: 'masterVolume' | 'musicVolume' | 'sfxVolume'
  ): HTMLElement => {
    const value = h('span', {}, `${Math.round(current[key] * 100)}%`);
    const input = h('input', {
      type: 'range',
      min: '0',
      max: '100',
      value: `${Math.round(current[key] * 100)}`,
    });
    input.addEventListener('input', () => {
      current[key] = Number(input.value) / 100;
      value.textContent = `${input.value}%`;
      onChange({ ...current });
    });
    return h('label', { class: 'setting' }, label, input, value);
  };
  const checkbox = (
    label: string,
    hint: string,
    key: 'screenShake' | 'damageNumbers' | 'autoPause' | 'screenFlash'
  ): HTMLElement => {
    const box = h('input', { type: 'checkbox' });
    box.checked = current[key];
    box.addEventListener('change', () => {
      current[key] = box.checked;
      onChange({ ...current });
    });
    return h('label', { class: 'setting' }, label, box, h('span', { class: 'setting-hint' }, hint));
  };
  const difficulties: Array<Settings['difficulty']> = ['story', 'normal', 'nightmare'];
  const difficultyHints: Record<Settings['difficulty'], string> = {
    story: 'The walker hits harder.',
    normal: 'The deep as remembered.',
    nightmare: '+35% incoming, tougher hides, more elites.',
  };
  const difficultyButtons: Array<[Settings['difficulty'], HTMLButtonElement]> = [];
  const difficultyHint = h('div', { class: 'setting-hint' }, difficultyHints[current.difficulty]);
  /** The screen is built once and never re-rendered, so the highlight must move in place. */
  const syncDifficulty = (): void => {
    for (const [value, btn] of difficultyButtons) {
      const chosen = current.difficulty === value;
      btn.className = difficultyButtonClass(current.difficulty, value);
      btn.setAttribute('aria-pressed', chosen ? 'true' : 'false');
      btn.title = difficultyHints[value];
    }
    difficultyHint.textContent = difficultyHints[current.difficulty];
  };
  return h(
    'div',
    { class: 'screen' },
    h('div', { class: 'heading' }, 'Settings'),
    h('div', { class: 'subtitle' }, 'Difficulty applies to the next expedition you set out on.'),
    h(
      'div',
      { class: 'panel' },
      slider('Master volume', 'masterVolume'),
      slider('Music', 'musicVolume'),
      slider('Effects', 'sfxVolume'),
      h(
        'div',
        { class: 'setting' },
        h('span', {}, 'Difficulty'),
        h(
          'div',
          { class: 'setting-options' },
          ...difficulties.map((d) => {
            const b = button(
              d[0].toUpperCase() + d.slice(1),
              () => {
                current.difficulty = d;
                syncDifficulty();
                onChange({ ...current });
              },
              difficultyButtonClass(current.difficulty, d)
            );
            b.setAttribute('aria-pressed', current.difficulty === d ? 'true' : 'false');
            b.title = difficultyHints[d];
            difficultyButtons.push([d, b]);
            return b;
          })
        ),
        difficultyHint
      ),
      checkbox('Screen shake', 'Camera kick on hits and blasts.', 'screenShake'),
      checkbox('Damage numbers', 'Floating hit amounts in combat.', 'damageNumbers'),
      checkbox('Hurt flash', 'Red screen edge when wounded.', 'screenFlash'),
      checkbox('Auto-pause', 'Pause when the tab hides or loses focus.', 'autoPause')
    ),
    h('div', { class: 'menu' }, button('Back', onBack))
  );
}

/** Field notes under the key list, grouped so they can be scanned instead of read as one block. */
const CONTROL_TIPS: ReadonlyArray<readonly [string, readonly string[]]> = [
  [
    'In a fight',
    [
      'Red shapes warn of an attack; dash through the edge for a Graze.',
      'Three stances trade reach, width and speed; guardians leave memories, the echo trials leave relics.',
      'Hollow selves and rime duellists fight like you: three-swing combos, closing dashes and thin bolts.',
      'The Mirror of Self waits at the end of the road, wearing your stance.',
    ],
  ],
  [
    'In the world',
    [
      'Floor traps warn before they spring; pull the lever to disarm a room.',
      'Barrels and bombs explode when struck, crates and urns spill shards, and a shattered memory crystal sears nearby echoes.',
      'A blast lights nearby breakables, so clusters cook off in a chain.',
      'Your own trap does not care whose feet find it.',
    ],
  ],
  [
    'At home and on choices',
    [
      'In the Sanctuary, structures rebuild with echoes, NPCs give tasks, the Training Yard sets your stance, the Meditation Stone grants a boon, and the Notice Board lists quests.',
      'Upgrade cards ignore the swing click and double-clicks; a deliberate click, 1 / 2 / 3 or B takes a card, and R rerolls.',
    ],
  ],
];

export function controlsScreen(onBack: () => void): HTMLElement {
  const rows: Array<[string, string]> = [
    ['WASD / Arrows', 'Move (left stick)'],
    ['Mouse', 'Aim (right stick)'],
    ['Right click / K', 'Memory bolt, costs mana (LT)'],
    [
      'Left click / J',
      `Strike: hold for a ${[...new Set(WEAPONS.map((weapon) => weapon.steps.length))]
        .sort()
        .join('-')}-hit combo by stance (RT)`,
    ],
    ['Space / Shift', 'Dash through attacks; brief invulnerability (A / RB)'],
    ['Q', 'Drink a potion (X)'],
    ['R', 'Drink a mana flask (touch: Mana)'],
    ['E / F', 'Interact: chests, wells, levers, fountains, NPCs, merchants, the gate (Y)'],
    ['1 / 2 / 3', `Switch weapon: ${WEAPONS.map((w) => w.name.toLowerCase()).join(', ')} (D-pad)`],
    ['I', 'Relics and supplies: equip, swap, discard'],
    ['G / T', 'Throw a bomb / place a trap (L3 / R3, hurts everyone)'],
    [
      'V',
      `Stance weapon art (LB): ${WEAPONS.map((w) => `${w.name.toLowerCase()} ${WEAPON_ART_COOLDOWN[w.id]}s`).join(' · ')}`,
    ],
    [
      'X',
      'Rage stance: frenzy +35% damage and faster swings, but breaks when struck; berserker +35% damage, holds, takes +15% damage (touch: Rage)',
    ],
    ['Pause → Quests', 'Open the quest log (also the Notice Board)'],
    ['Tab / M', 'Map (Back)'],
    ['Esc / P', 'Pause (Start)'],
  ];
  return h(
    'div',
    { class: 'screen' },
    h('div', { class: 'heading' }, 'Controls'),
    h(
      'div',
      { class: 'panel', tabindex: '0', role: 'region', 'aria-label': 'Keyboard and controls' },
      h(
        'div',
        { class: 'controls' },
        ...rows.flatMap(([k, v]) => [h('span', { class: 'key' }, k), h('span', {}, v)])
      )
    ),
    h(
      'div',
      { class: 'tips' },
      ...CONTROL_TIPS.map(([title, lines]) =>
        h(
          'div',
          { class: 'tip-group' },
          h('div', { class: 'tip-title' }, title),
          h('ul', {}, ...lines.map((line) => h('li', {}, line)))
        )
      )
    ),
    h('div', { class: 'menu' }, button('Back', onBack))
  );
}

export function mapScreen(world: World, onClose: () => void): HTMLElement {
  const known = knownRooms(world);
  const knownCount = known.size;
  const clearedCount = world.floor.rooms.filter(
    (r) => known.has(r.id) && world.rooms[r.id]?.phase === 'cleared'
  ).length;
  const canvas = h('canvas', {
    class: 'big-map',
    width: '640',
    height: '480',
    role: 'img',
    'aria-label': `Floor map: ${knownCount} ${
      knownCount === 1 ? 'room' : 'rooms'
    } known, ${clearedCount} cleared`,
  });
  drawMap(canvas, world, 0);
  return h(
    'div',
    { class: 'screen' },
    h(
      'div',
      { class: 'heading' },
      `Section ${world.run.depth + 1} · ${world.plan.trialName ?? biomeInfo(world.plan.biome).name}`
    ),
    canvas,
    h('div', { class: 'meta-line' }, objectiveSummary(world.floorObjectives())),
    h('div', { class: 'meta-line map-legend' }, mapLegend()),
    h('div', { class: 'menu' }, button('Close', onClose))
  );
}

export function floorBanner(depth: number, name: string): HTMLElement {
  // A fast restart must not stack two cinematic banners on top of each other.
  document.querySelectorAll('.banner').forEach((old) => old.remove());
  const el = h(
    'div',
    { class: 'banner' },
    h('div', { class: 'depth' }, `SECTION ${depth + 1}`),
    h('div', { class: 'name' }, name)
  );
  window.setTimeout(() => el.remove(), 3000);
  return el;
}

export function errorScreen(why: string, fix: string): HTMLElement {
  return h(
    'div',
    { class: 'screen' },
    h('div', { class: 'heading error' }, 'Something went wrong'),
    h(
      'div',
      { class: 'panel error', role: 'alert', 'aria-live': 'assertive' },
      h('p', {}, h('b', {}, 'Why: '), why),
      h('p', {}, h('b', {}, 'Fix: '), fix)
    )
  );
}
