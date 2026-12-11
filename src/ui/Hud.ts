/**
 * In-game heads-up display. Built once; each frame writes only the values
 * that changed, so the DOM stays cheap to update.
 */
import { biomeInfo, MEMORY_FRAGMENTS, type EnemyDef } from '../sim/content';
import { BOSS_PHASE_THRESHOLDS, bossPhaseFor, bossPhaseForDef } from '../sim/enemies';
import type { SimEvent } from '../sim/events';
import {
  nextOnboardingStep,
  resonanceMultiplier,
  RESONANCE_MAX,
  RESONANCE_WINDOW,
  xpForLevel,
} from '../sim/run';
import { rageDamageScale, rageLabel, normalizeRage } from '../sim/rage';
import { ENGAGEMENT_TUNING } from '../sim/tuning';

/** Displayed boss percent: ceil, but never 100% below full. */
export function displayPercent(health: number, max: number): number {
  if (max <= 0) return 0;
  if (health >= max) return 100;
  return Math.min(99, Math.ceil((health / max) * 100));
}

/** Displayed current health: ceil, but never a full bar below a full pool. */
export function displayHealth(health: number, max: number): number {
  if (max <= 1) return Math.ceil(health);
  return health >= max ? Math.round(max) : Math.min(Math.ceil(health), Math.round(max) - 1);
}
import { NO_STATUS, statusLabel } from '../sim/status';
import { weaponDef } from '../sim/weapons';
import type { World } from '../sim/world';
import { assetUrl, h } from './dom';
import { drawMap, minimapMarkerHint } from './Minimap';

interface Bar {
  root: HTMLElement;
  fill: HTMLElement;
  lag?: HTMLElement;
  text?: HTMLElement;
}

function bar(kind: string, withText: boolean, withLag = false): Bar {
  const fill = h('div', { class: 'bar-fill' });
  const lag = withLag ? h('div', { class: 'bar-lag' }) : undefined;
  const text = withText ? h('div', { class: 'bar-text' }) : undefined;
  const root = h('div', { class: `bar ${kind}` }, lag, fill, text);
  return { root, fill, lag, text };
}

/**
 * Whether the boss bar shows its enraged state. It reads the simulation's own
 * phase threshold rather than a second copy of the number, so a retune of the
 * fight can never leave the bar's red tell behind.
 */
export function bossBarEnraged(health: number, maxHealth: number, def?: EnemyDef): boolean {
  if (def?.phases?.length) return bossPhaseForDef(def, health, maxHealth) >= 1;
  return bossPhaseFor(health, maxHealth) === 2;
}

export class Hud {
  readonly root = h('div', { class: 'hud hidden' });
  private readonly level = h('span');
  private readonly levelNote = h('small');
  private readonly hp = bar('hp', true, true);
  private readonly mana = bar('mana', true);
  private readonly xp = bar('thin xp', false);
  private readonly flowFill = h('div', { class: 'flow-fill' });
  private readonly flowLabel = h('span', { class: 'flow-label' });
  private readonly flow = h('div', { class: 'hud-flow idle' }, this.flowFill, this.flowLabel);
  private readonly pips = h('div', { class: 'pips' });
  private readonly kit = h('div', { class: 'hud-kit' });
  private readonly potions = h('span');
  private readonly manaPotions = h('span');
  private readonly floorName = h('div', { class: 'hud-floor' });
  private readonly objectives = h('div', { class: 'hud-objectives' });
  /** Pinned quest line under the floor objective, hidden when nothing is tracked. */
  private readonly tracker = h('div', { class: 'hud-tracker hidden' });
  private readonly bossName = h('div', { class: 'boss-name' });
  private readonly bossLore = h('div', { class: 'boss-lore' });
  private readonly boss = bar('boss', true, true);
  private readonly phaseTick = h('div', { class: 'phase-tick' });
  private readonly bossBar = h(
    'div',
    { class: 'boss-bar hidden' },
    this.bossName,
    this.bossLore,
    this.boss.root
  );
  /** True while a guardian is on screen, so the quest tracker yields the top band. */
  private bossActive = false;
  /** Last tracker text, kept so a boss hiding it does not drop it. */
  private trackerText: string | null = null;
  private readonly minimap = h('canvas', { class: 'minimap', width: '190', height: '140' });
  private readonly mapKey = h('div', { class: 'hud-map-key hidden' });
  private readonly shards = h('span');
  private readonly prompt = h('div', { class: 'prompt hidden' });
  private readonly toasts = h('div', {
    class: 'toasts',
    role: 'status',
    'aria-live': 'polite',
  });
  /** Rage stance badge, hidden while calm. */
  private readonly rage = h('span', { class: 'chip rage hidden' });
  /** Elemental status badge, hidden while clear. */
  private readonly status = h('span', { class: 'chip status hidden' });
  /** Red edge tint shown while a rage stance is active. */
  private readonly rageTint = h('div', { class: 'rage-tint hidden' });
  /** Hunter radar: visible while a stalker is armed on the walker. */
  private readonly stalked = h('span', { class: 'chip stalked hidden' }, '👁 stalked');
  private readonly hint = h(
    'div',
    { class: 'hint' },
    h(
      'div',
      {},
      h('span', { class: 'key' }, 'WASD'),
      ' move  ',
      h('span', { class: 'key' }, 'LMB'),
      ' strike  ',
      h('span', { class: 'key' }, 'RMB'),
      ' bolt'
    ),
    h(
      'div',
      {},
      h('span', { class: 'key' }, 'Space'),
      ' dash  ',
      h('span', { class: 'key' }, 'Q'),
      ' potion  ',
      h('span', { class: 'key' }, 'R'),
      ' mana  ',
      h('span', { class: 'key' }, 'E'),
      ' interact  ',
      h('span', { class: 'key' }, 'X'),
      ' rage  ',
      h('span', { class: 'key' }, 'Tab'),
      ' map'
    )
  );
  private readonly written = new Map<HTMLElement | CSSStyleDeclaration, string>();
  /** Field-manual checklist, visible on the first section until complete. */
  private readonly checklist = h('div', { class: 'hint checklist hidden' });
  /** True on touch-first screens, where the manual must name the on-screen controls. */
  private readonly touch =
    typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  private time = 0;
  private mapTimer = 0;
  private objectiveTimer = 0;
  private objectiveText = '';
  /** Suppresses the duplicate floor/objective lines while the cinematic banner is up. */
  private bannerTimer = 0;

  constructor() {
    // The bar's phase ticks are CSS pseudo-elements; feed them the sim's thresholds so a
    // fight retune moves the marks and the announcer together.
    this.boss.root.append(this.phaseTick);
    this.phaseTick.style.display = 'none';
    this.bossBar.style.setProperty('--phase-1', `${BOSS_PHASE_THRESHOLDS.phase1 * 100}%`);
    this.bossBar.style.setProperty('--phase-2', `${BOSS_PHASE_THRESHOLDS.phase2 * 100}%`);
    const shardIcon = h('img', { src: assetUrl('sprites/ui/fragment_shard.png'), alt: '' });
    const potionIcon = h('img', { src: assetUrl('sprites/ui/health.png'), alt: '' });
    const manaIcon = h('img', { src: assetUrl('sprites/ui/mana.png'), alt: '' });
    const vitals = h(
      'div',
      { class: 'hud-vitals' },
      h('div', { class: 'hud-level' }, this.level, this.levelNote),
      this.hp.root,
      this.mana.root,
      this.xp.root,
      this.flow,
      h(
        'div',
        { class: 'hud-row' },
        h('span', { class: 'chip' }, 'Dash', this.pips),
        h('span', { class: 'chip' }, potionIcon, this.potions, h('span', { class: 'key' }, 'Q')),
        h('span', { class: 'chip' }, manaIcon, this.manaPotions, h('span', { class: 'key' }, 'R')),
        this.stalked,
        this.rage,
        this.status
      ),
      this.kit
    );
    const map = h(
      'div',
      { class: 'hud-map' },
      this.minimap,
      this.mapKey,
      h('div', { class: 'hud-shards chip' }, shardIcon, this.shards)
    );
    this.root.append(
      vitals,
      this.floorName,
      this.objectives,
      this.tracker,
      this.bossBar,
      map,
      this.prompt,
      this.toasts,
      this.hint,
      this.checklist,
      this.rageTint
    );
  }

  setVisible(visible: boolean): void {
    this.root.classList.toggle('hidden', !visible);
  }

  /** Fades the HUD while a full-screen menu is open, so nothing collides with it. */
  setDimmed(dimmed: boolean): void {
    this.root.classList.toggle('dim', dimmed);
  }

  /** Hides the persistent floor line while the same text plays as a banner. */
  showBanner(seconds = 3.0): void {
    this.bannerTimer = seconds;
    this.root.classList.add('banner-open');
    // A toast from the previous floor must not survive into the new one's banner.
    this.toasts.replaceChildren();
  }

  /** Hides the controls hint after the first floor. */
  setHintVisible(visible: boolean): void {
    this.hint.classList.toggle('hidden', !visible);
  }

  /** Pins a quest line under the floor objective; null hides the tracker. */
  setTracker(text: string | null): void {
    this.trackerText = text;
    this.syncTracker();
  }

  /** A guardian's bar and lore own the top band; the tracker waits behind it. */
  private syncTracker(): void {
    const show = !!this.trackerText && !this.bossActive;
    this.tracker.classList.toggle('hidden', !show);
    if (this.trackerText) this.setText(this.tracker, this.trackerText);
  }

  private setText(el: HTMLElement, value: string): void {
    if (this.written.get(el) === value) return;
    this.written.set(el, value);
    el.textContent = value;
  }

  private setWidth(el: HTMLElement, fraction: number): void {
    const value = `${Math.max(0, Math.min(1, fraction)) * 100}%`;
    if (this.written.get(el.style) === value) return;
    this.written.set(el.style, value);
    el.style.width = value;
  }

  toast(text: string, warn = false): void {
    const el = h('div', { class: warn ? 'toast warn' : 'toast' }, text);
    this.toasts.append(el);
    window.setTimeout(() => el.remove(), 2500);
    while (this.toasts.children.length > 3) this.toasts.firstElementChild?.remove();
  }

  /** Floating lore card for a recovered memory fragment. */
  showFragment(fragmentId: string): void {
    const fragment = MEMORY_FRAGMENTS.find((f) => f.id === fragmentId);
    if (!fragment) return;
    const el = h(
      'div',
      { class: 'lore' },
      h('h4', {}, 'Memory recovered'),
      h('p', {}, `"${fragment.text}"`)
    );
    this.root.append(el);
    window.setTimeout(() => el.remove(), 7000);
  }

  handle(events: readonly SimEvent[], world: World): void {
    for (const e of events) {
      if (e.type === 'roomLocked' && world.floor.rooms[e.roomId].kind !== 'boss')
        this.toast('The doors seal shut', true);
      if (e.type === 'roomCleared')
        this.toast(
          world.floor.rooms[e.roomId].kind === 'boss' ? 'The guardian falls' : 'Room cleared'
        );
      if (e.type === 'bossPhase')
        this.toast(e.dialogue ?? (e.phase === 2 ? 'It grows desperate' : 'It grows angry'), true);
      if (e.type === 'notice') this.toast(e.text, true);
      if (e.type === 'fragmentFound') this.showFragment(e.fragmentId);
      if (e.type === 'levelUp') this.toast(`Level ${e.level}`);
      // Streak milestones are announced once by App.flowMilestone; the live multiplier already
      // lives in the flow label, so a second toast here would only contradict it.
      if (e.type === 'resonanceBreak' && e.count >= 3) this.toast('Flow lost', true);
      if (e.type === 'lootSurge')
        this.toast(
          `${e.kind === 'jackpot' ? 'Memory surge!' : 'A rich vein'} +${e.amount} shards`,
          e.kind === 'jackpot'
        );
      if (e.type === 'objectiveComplete') this.toast(`Floor restored · +${e.shards} shards`);
      if (e.type === 'flawlessRoom') this.toast(`Flawless · +${e.shards} shards`);
      if (e.type === 'equipment')
        this.toast(
          e.sold !== undefined
            ? e.duplicate
              ? `Duplicate · ${e.name} sold · +${e.sold} shards`
              : `Bag full · ${e.name} sold · +${e.sold} shards`
            : `${e.rarity} ${e.slot} · ${e.name}${e.auto ? ' equipped' : ''}`,
          e.sold !== undefined && !e.duplicate
        );
    }
  }

  update(world: World, dt: number): void {
    this.time += dt;
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.root.classList.remove('banner-open');
    }
    const p = world.player;
    const s = p.stats;
    this.setText(this.level, `Level ${p.level}`);
    const found = world.run.fragmentsFound.length;
    this.setText(this.levelNote, `${found} memor${found === 1 ? 'y' : 'ies'} this run`);
    this.setWidth(this.hp.fill, displayHealth(p.health, s.maxHealth) / s.maxHealth);
    if (this.hp.lag) this.setWidth(this.hp.lag, displayHealth(p.health, s.maxHealth) / s.maxHealth);
    this.setText(this.hp.text!, `${displayHealth(p.health, s.maxHealth)} / ${s.maxHealth}`);
    this.setText(this.mana.text!, `${Math.floor(p.mana)} / ${s.maxMana}`);
    this.setWidth(this.mana.fill, Math.floor(p.mana) / s.maxMana);
    this.setWidth(this.xp.fill, p.xp / xpForLevel(p.level));
    this.setText(this.potions, `${p.potions}/${s.maxPotions}`);
    this.setText(this.manaPotions, `${p.manaPotions}/${s.maxManaFlask}`);
    this.setText(this.shards, `${p.shards}`);
    this.updatePips(p.dashCharges, s.dashCharges);
    this.setText(
      this.kit,
      `${weaponDef(p.weapon).name}${this.touch ? '' : ' [1-3]'}  ·  Art ${p.artCooldown <= 0 ? `ready${this.touch ? '' : ' [V]'}` : `${p.artCooldown.toFixed(1)}s`}  ·  Bomb x${p.bombs}/${s.maxBombs}${this.touch ? '' : ' [G]'}  ·  Trap x${p.traps}/${s.maxTraps}${this.touch ? '' : ' [T]'}`
    );

    // The meter keeps its row when idle, so the vitals never jump between states.
    const flowActive = p.resonance > 0;
    this.flow.classList.toggle('idle', !flowActive);
    this.setWidth(this.flowFill, flowActive ? p.resonanceTime / RESONANCE_WINDOW : 0);
    this.setText(
      this.flowLabel,
      flowActive
        ? `FLOW ${Math.min(p.resonance, RESONANCE_MAX)} · x${resonanceMultiplier(p.resonance).toFixed(2)}`
        : 'FLOW · IDLE'
    );

    const biome = biomeInfo(world.plan.biome);
    this.setText(
      this.floorName,
      `Section ${world.run.depth + 1} · ${world.plan.trialName ?? biome.name}`
    );
    // Objectives only change on events, so recompute a few times a second.
    this.objectiveTimer -= dt;
    if (this.objectiveTimer <= 0) {
      this.objectiveTimer = 0.2;
      this.objectiveText = objectiveLine(world);
    }
    this.setText(this.objectives, this.objectiveText);

    const boss = world.activeBoss();
    this.bossActive = !!boss;
    this.bossBar.classList.toggle('hidden', !boss);
    if (boss) {
      this.setText(this.bossName, boss.def.name);
      this.setText(this.bossLore, boss.def.description);
      // Authored phases move the bar's ticks; generic bosses keep the shared ones.
      const beats = boss.def.phases;
      this.bossBar.style.setProperty(
        '--phase-1',
        `${((beats?.[0]?.healthThreshold ?? BOSS_PHASE_THRESHOLDS.phase1) * 100).toFixed(1)}%`
      );
      this.bossBar.style.setProperty(
        '--phase-2',
        `${((beats?.[1]?.healthThreshold ?? BOSS_PHASE_THRESHOLDS.phase2) * 100).toFixed(1)}%`
      );
      this.bossBar.style.setProperty(
        '--phase-3',
        `${((beats?.[2]?.healthThreshold ?? 0.15) * 100).toFixed(1)}%`
      );
      this.phaseTick.style.display = beats?.[2] ? '' : 'none';
      this.bossLore.classList.toggle('hidden', boss.def.description.length === 0);
      const shownRatio = displayPercent(boss.health, boss.maxHealth) / 100;
      this.setWidth(this.boss.fill, shownRatio);
      this.setWidth(this.boss.lag!, shownRatio);
      this.setText(this.boss.text!, `${displayPercent(boss.health, boss.maxHealth)}%`);
      this.bossBar.classList.toggle(
        'enraged',
        bossBarEnraged(boss.health, boss.maxHealth, boss.def)
      );
    }
    this.syncTracker();

    this.stalked.classList.toggle('hidden', !world.isStalked);
    const rage = rageLabel(normalizeRage(p.rage));
    this.rage.classList.toggle('hidden', rage === undefined);
    if (rage)
      this.setText(
        this.rage,
        `${rage} · x${rageDamageScale(p.rage ?? 'none').toFixed(2)}${p.rage === 'berserker' ? ' · +15% taken' : ''}`
      );
    this.rageTint.classList.toggle('hidden', rage === undefined);
    this.rageTint.classList.toggle('berserker', p.rage === 'berserker');
    const effects = statusLabel(p.status ?? NO_STATUS);
    this.status.classList.toggle('hidden', effects === undefined);
    if (effects) this.setText(this.status, effects);
    // Field manual (cyberpulse ADR-037): the next unlearned basic, shown on
    // the first section until the checklist is complete. Touch screens name
    // their on-screen buttons instead of keys they do not have.
    const nextStep =
      world.run.depth === 0
        ? nextOnboardingStep(world.run.stats.onboarding, this.touch)
        : undefined;
    this.checklist.classList.toggle('hidden', nextStep === undefined);
    if (nextStep !== undefined) this.setText(this.checklist, `Field manual — next: ${nextStep}`);

    const near = world.nearbyInteractable();
    this.prompt.classList.toggle('hidden', !near);
    if (near) {
      let label: string;
      switch (near.kind) {
        case 'portal':
          label = 'Step through the rift';
          break;
        case 'chest':
          label = 'Open the memory chest';
          break;
        case 'cache':
          label = near.armed
            ? `Break the seal: double loot, -${Math.max(1, Math.round(p.stats.maxHealth * ENGAGEMENT_TUNING.cacheHealthCost))} HP and collectors`
            : this.touch
              ? 'Strain the sealed cache (tap again to break it)'
              : 'Strain the sealed cache (E again breaks it)';
          break;
        case 'archive':
          label = 'Read the memory archive';
          break;
        case 'fountain':
          label = 'Drink from the fountain';
          break;
        case 'lever':
          label = near.label === 'Sealed vault' ? 'Pull the sealed-vault lever' : 'Pull the lever';
          break;
        case 'wayfarer':
          label = 'Trade a memory with the Wayfarer';
          break;
        case 'waystone':
          label = 'Step through the waystone';
          break;
        case 'ferryman':
          label = `Pay ${near.cost} shards to cross to the guardian`;
          break;
        case 'merchant':
          label = 'Browse the merchant’s wares';
          break;
        case 'shrine':
          label = `Offer ${near.cost} shards to the Memory Well (heal + upgrade)`;
          break;
        default:
          // Never silently label a new interactable as the Memory Well.
          label = near.label ? `Use ${near.label}` : 'Interact';
      }
      this.setText(this.prompt, `${this.touch ? '' : '[E]  '}${label}`);
    }

    this.mapTimer -= dt;
    if (this.mapTimer <= 0) {
      this.mapTimer = 0.1;
      drawMap(this.minimap, world, this.time);
      const hint = minimapMarkerHint(world);
      if (this.mapKey.textContent !== hint) this.mapKey.textContent = hint ?? '';
      this.mapKey.classList.toggle('hidden', !hint);
    }
  }

  private updatePips(charges: number, max: number): void {
    if (this.pips.children.length !== max) {
      this.pips.replaceChildren(
        ...Array.from({ length: max }, () => h('div', { class: 'pip' }, h('span')))
      );
    }
    Array.from(this.pips.children).forEach((pip, i) => {
      const fill = Math.max(0, Math.min(1, charges - i));
      const span = pip.firstElementChild as HTMLElement;
      this.setWidth(span, 1);
      const height = `${fill * 100}%`;
      if (span.style.height !== height) span.style.height = height;
    });
  }
}

/**
 * One line of optional-objective progress for the HUD. Only rooms and the chest
 * gate the floor bonus; the well and archive are optional stops, so they are
 * listed as extras rather than as part of the clear requirement the trailing
 * label names.
 */
export function objectiveLine(world: World): string {
  const goal = world.floorObjectives();
  if (goal.claimed) return 'Floor restored · bonus claimed';
  const parts = [`Rooms ${goal.roomsCleared}/${goal.roomsTotal}`];
  if (goal.chestFound) parts.push(`Chest ${goal.chestUsed ? '✓' : '○'}`);
  const extras: string[] = [];
  if (goal.wellFound && !goal.wellUsed) extras.push('Well ○');
  if (goal.archiveFound && !goal.archiveUsed) extras.push('Archive ○');
  parts.push(goal.complete ? 'Bonus ready' : 'Full clear for bonus');
  if (extras.length > 0) parts.push(`optional: ${extras.join(' ')}`);
  return parts.join('  ·  ');
}
