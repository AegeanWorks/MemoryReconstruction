/**
 * The game shell: a state machine over title, play, pause, upgrade choice,
 * map, floor transitions, death and victory. It runs the simulation at a
 * fixed 60 Hz and renders every animation frame.
 */
import { Sound } from '../audio/Sound';
import { Input, type MenuAction } from '../input/Input';
import { bestiaryProgress, biomeInfo, completedCoreFor, enemyDef } from '../sim/content';
import { NO_INPUT } from '../sim/entities';
import type { SimEvent } from '../sim/events';
import {
  attuneRelic,
  checkpointForDepth,
  chooseAspect,
  reforgeRelic,
  createExpedition,
  echoBreakdown,
  healRunForRest,
  restCost,
  purchaseOffering,
  purchaseMasterwork,
  purchaseRestoration,
  favourGrantPreview,
  favourGrantPreviewFor,
  reforgeSpendEchoes,
  relicRank,
  sectionNumber,
  sellRelic,
  spendStarters,
  removeRelicFromRun,
  restoredLevels,
} from '../sim/hub';
import {
  NPCS,
  NPC_AMBIENT,
  ROAD_HINTS,
  applyQuestClaim,
  applyTrustFavour,
  giftPoolExhausted,
  giftReserveIds,
  applyRelicRequest,
  applyTribute,
  bountyChoiceIndex,
  chooseDailyBountyChoice,
  chooseWeeklyBountyChoice,
  completedRelicRequest,
  contractOpen,
  deliveryKeepsCopy,
  hasClaimedChapterForNpc,
  bountyForDay,
  dailyBountyChoices,
  weeklyBountyChoices,
  claimDailyBounty,
  claimWeeklyBounty,
  epilogueForNpc,
  nextQuestForNpc,
  npcStories,
  questBonus,
  questBonusReached,
  questDef,
  questProgress,
  questRawProgress,
  questStateFor,
  questSnapshot,
  type QuestSource,
  currentRelicRequest,
  stateAmbientLine,
  rushMinutesLeft,
  stampContract,
  tributeCost,
  trustBonus,
  trustLevel,
} from '../sim/quests';
import { bankCarriedRelics, carriedRelicIds, createRun, type RunState } from '../sim/run';
import {
  EQUIPMENT_SLOTS,
  INVENTORY_SLOTS,
  equipmentDef,
  isJunkCommon,
  relicsExhaustedFor,
  weaponAllows,
} from '../sim/equipment';
import { FEATS, flowMilestone, scoreRun } from '../sim/feats';
import { buildingById } from '../sim/sanctuary';
import { WEAPONS } from '../sim/weapons';
import { isStationId, type STATION_DISPATCH } from '../sim/world';
import type { StationId } from '../sim/entities';
import { World } from '../sim/world';
import { refreshStats } from '../sim/player';
import {
  SaveStore,
  DAILY_MODIFIERS,
  dailyKey,
  dailyModifier,
  dailySeed,
  weeklyKey,
  recordRun,
  type Meta,
  type Settings,
} from '../save/SaveStore';
import { placeBalloon } from '../ui/balloon';
import { h } from '../ui/dom';
import { Hud } from '../ui/Hud';
import { createTouchControls } from '../ui/TouchControls';
import {
  Screens,
  type CodexViewState,
  aspectScreen,
  cairnScreen,
  choiceScreen,
  controlsScreen,
  deathScreen,
  dialogueScreen,
  expeditionScreen,
  featsScreen,
  floorBanner,
  hubScreen,
  prologueScreen,
  inventoryScreen,
  mapScreen,
  MEDITATION_COST,
  meditationScreen,
  memoriesScreen,
  noticeBoardScreen,
  pauseScreen,
  questLogScreen,
  reforgeScreen,
  reliquaryScreen,
  sanctuaryMenuScreen,
  sanctuaryScreen,
  trainingScreen,
  settingsScreen,
  shopScreen,
  bankToast,
  checkpointToast,
  titleScreen,
  victoryScreen,
  grantText,
} from '../ui/Screens';
import { exportFileName, savesScreen } from '../ui/SavesScreen';
import { createSaveIndicator } from '../ui/saveIndicator';
import type { Renderer } from '../view/Renderer';

export type AppState =
  | 'title'
  | 'hub'
  | 'sanctuary'
  | 'playing'
  | 'quests'
  | 'paused'
  | 'choice'
  | 'map'
  | 'inventory'
  | 'transition'
  | 'dead'
  | 'victory';

const STEP = 1 / 60;
const MAX_STEPS_PER_FRAME = 5;
/** Seconds the world keeps moving after the player falls, before the death screen. */
const DEATH_LINGER = 1.4;

export class App {
  state: AppState = 'title';
  world: World | undefined;
  private run: RunState | undefined;
  private meta: Meta;
  private readonly store = new SaveStore();
  private readonly sound = new Sound();
  private readonly input: Input;
  private readonly hud = new Hud();
  private readonly screens: Screens;
  /** Remembered Codex tab and bestiary filter, restored on every reopen. */
  private codexView: CodexViewState = { view: 'memories', filter: 'all' };
  private readonly fade = h('div', { class: 'fade' });
  private readonly prompt = h('div', { class: 'sanctuary-prompt hidden' });
  /** Overhead speech balloon shown above nearby residents. */
  private readonly balloon = h('div', { class: 'npc-balloon hidden' });
  /** One polite live region stays mounted while the Saves screen re-renders. */
  private readonly saveStatus = h('div', {
    class: 'save-status',
    role: 'status',
    'aria-live': 'polite',
    tabindex: '-1',
  });
  private balloonNpc = '';
  private readonly touchControlsEl: HTMLElement;
  private touchControlsVisible = false;
  private balloonKey = '';
  private balloonW = 0;
  private balloonH = 0;
  private readonly coarsePointer =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  /** Back action for screens opened over pause/title (Settings, Controls). */
  private screenBack: (() => void) | undefined;
  private balloonLine = 0;
  private balloonTimer = 0;
  /** First-expedition tutorial hints, each shown once per run. */
  private tipRoom = false;
  private tipHurt = false;
  private tipFlask = false;
  private readonly sanctuaryName = h('div', { class: 'st-title' }, 'The Sanctuary');
  private sanctuaryNameText = 'The Sanctuary';
  private readonly sanctuaryTitle = h(
    'div',
    { class: 'sanctuary-title hidden' },
    this.sanctuaryName,
    h(
      'div',
      { class: 'st-sub' },
      typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
        ? 'Use · Relics · Menu on the touch bar'
        : 'E interact  ·  I relics  ·  Esc menu'
    )
  );
  private accumulator = 0;
  private lastTime = 0;
  private deathTimer = -1;
  /** Guards the one-way run settlement transition (death, victory or abandon). */
  private runSettled = false;

  constructor(
    private readonly renderer: Renderer,
    private readonly ui: HTMLElement
  ) {
    this.meta = this.store.loadMeta();
    this.applySettings(this.meta.settings);
    this.screens = new Screens(ui);
    ui.append(this.hud.root, this.sanctuaryTitle, this.balloon, this.prompt, this.fade);
    this.store.onWrite = createSaveIndicator(ui);
    this.input = new Input(renderer.canvas, (action) => this.onMenu(action));
    // On-screen sticks and buttons for touch devices; CSS shows them only on coarse pointers.
    // Mounted on the UI root, NOT the HUD: the HUD hides in Sanctuary rooms,
    // which would strand touch players there with no move or Use button.
    this.touchControlsEl = createTouchControls(
      this.input.touch,
      () =>
        Math.max(
          0,
          WEAPONS.findIndex((weapon) => weapon.id === this.world?.player.weapon)
        ),
      (action) => this.onMenu(action)
    );
    ui.append(this.touchControlsEl);
    // Audio needs a user gesture; any first input unlocks it.
    const unlock = (): void => {
      this.sound.unlock();
      this.applySettings(this.meta.settings);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing' && this.meta.settings.autoPause) this.pause();
    });
    window.addEventListener('blur', () => {
      if (this.state === 'playing' && this.meta.settings.autoPause) this.pause();
    });
    // Landscape only (G-002): index.html covers a portrait phone with a rotate screen; the run is
    // paused behind it so nothing hits the player while the cover is up.
    window
      .matchMedia('(orientation: portrait) and (max-width: 820px)')
      .addEventListener('change', (e) => {
        if (e.matches && this.state === 'playing') this.pause();
      });
  }

  start(): void {
    this.showTitle();
    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ----- loop -----

  private frame(now: number): void {
    const dt = Math.min(0.1, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.input.pollGamepad();
    if (
      this.world &&
      (this.state === 'playing' || this.state === 'dead' || this.state === 'sanctuary')
    )
      this.simulate(dt);
    const mouse = this.input.mouse;
    this.renderer.setAimScreen(mouse.x, mouse.y);
    this.renderer.render(this.state === 'playing' ? this.accumulator / STEP : 1, dt);
    this.hud.setDimmed(
      this.world?.mode === 'dungeon' &&
        (this.state === 'paused' ||
          this.state === 'map' ||
          this.state === 'choice' ||
          this.state === 'inventory' ||
          // The journal opens over a live run from the pause menu or the touch
          // Quests button; without this the floor level bar shows through the
          // quest cards.
          this.state === 'quests')
    );
    this.updateTouchVisibility();
    // Sanctuary station labels must not bleed through full-screen menus.
    this.renderer.setLabelsVisible(
      this.state === 'sanctuary' ||
        this.state === 'playing' ||
        this.state === 'dead' ||
        this.state === 'victory'
    );
    if (this.world && this.world.mode === 'dungeon' && this.state !== 'title')
      this.hud.update(this.world, dt);
    this.hud.setTracker(this.questTrackerText());
    this.updatePrompt();
    this.updateBalloon();
    requestAnimationFrame((t) => this.frame(t));
  }

  private simulate(dt: number): void {
    const world = this.world!;
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= STEP && steps < MAX_STEPS_PER_FRAME) {
      this.renderer.beforeStep();
      const p = world.player;
      const frame =
        this.state === 'playing' || this.state === 'sanctuary'
          ? this.input.frame(p.x, p.y, (x, y) => this.renderer.screenToWorld(x, y))
          : NO_INPUT;
      this.dispatch(world.step(frame, STEP));
      this.accumulator -= STEP;
      steps++;
      if (this.state !== 'playing' && this.state !== 'dead' && this.state !== 'sanctuary') break;
    }
    // Falling far behind (a slow tab): drop the backlog instead of spiralling.
    if (
      steps === MAX_STEPS_PER_FRAME ||
      (this.state !== 'playing' && this.state !== 'dead' && this.state !== 'sanctuary')
    )
      this.accumulator = 0;

    if (this.state === 'dead' && this.deathTimer > 0) {
      this.deathTimer -= dt;
      if (this.deathTimer <= 0) this.endRun(false);
    }
  }

  private dispatch(events: SimEvent[]): void {
    const world = this.world!;
    const visible = this.meta.settings.screenShake
      ? events
      : events.filter((e) => e.type !== 'shake');
    this.renderer.handleEvents(visible);
    this.sound.handle(events);
    // On the first run, the first roomLocked triggers a detailed tutorial tip;
    // suppress the generic 'The doors seal shut' toast so they do not overlap.
    const hudEvents =
      !this.tipRoom && this.meta.runs === 0 && events.some((e) => e.type === 'roomLocked')
        ? events.filter((e) => e.type !== 'roomLocked')
        : events;
    this.hud.handle(hudEvents, world);
    for (const e of events) {
      switch (e.type) {
        case 'fragmentFound':
          // Saved at once: recovered memories are never lost, even to a crash.
          this.meta = {
            ...this.meta,
            fragments: Array.from(new Set([...this.meta.fragments, e.fragmentId])),
          };
          this.store.saveMeta(this.meta);
          {
            const restored = completedCoreFor(e.fragmentId, new Set(this.meta.fragments));
            if (restored) this.hud.toast(`Memory restored: ${restored.title}`, true);
          }
          break;
        case 'bossIntro':
          // The shared guardian theme takes over from the room's own track.
          this.sound.playMusic(world.plan.biome, 'battle', true);
          break;
        case 'bossPhase': {
          // Match the HUD's enrage rule so audio and the red bar agree.
          const authored = !!enemyDef(world.plan.boss).phases?.length;
          if (authored ? e.phase >= 1 : e.phase >= 2)
            this.sound.playMusic(world.plan.biome, 'battle', true, true);
          break;
        }
        case 'roomLocked': {
          // A sealed room is a fight: the biome's battle track drives it.
          const room = world.floor.rooms[e.roomId];
          if (room && room.kind !== 'boss') this.sound.playMusic(world.plan.biome, 'battle');
          break;
        }
        case 'secretOpened':
          // The vault doorway changes from wall to door; rebuild the static floor.
          this.renderer.showFloor(world);
          break;
        case 'roomCleared':
          // Clearing any room hands the floor back to the ambient track.
          this.sound.playMusic(world.plan.biome, 'ambient');
          break;
        case 'enemyDied': {
          // Daily mark: every matching kill anywhere counts toward the board.
          const key = dailyKey();
          const dailyNow = bountyForDay(this.meta.dailyBounty, key);
          const contract = dailyBountyChoices(key)[bountyChoiceIndex(dailyNow.choice, 3)];
          // Scope the guard to today: yesterday's claimed flag must not stop today's hunt.
          const daily = bountyForDay(this.meta.dailyBounty, key);
          if (!e.boss && e.defId === contract.defId && !daily.claimed) {
            const progress = Math.min(contract.target, daily.kills + 1);
            this.meta = {
              ...this.meta,
              dailyBounty: { ...dailyNow, kills: progress, claimed: false },
            };
            this.store.saveMeta(this.meta);
            if (progress === contract.target)
              this.hud.toast(
                `Daily mark complete: ${contract.name} ${progress}/${contract.target} — claim it in the quest log or at the Notice Board`
              );
          }
          // Weekly contract: same kill-count pattern, one week per mark.
          const week = weeklyKey();
          const weeklyNow = bountyForDay(this.meta.weeklyBounty, week);
          const weekly = weeklyBountyChoices(week)[bountyChoiceIndex(weeklyNow.choice, 2)];
          // Same rollover rule for the week: last week's claim cannot block this one.
          const weeklyProgress = bountyForDay(this.meta.weeklyBounty, week);
          if (!e.boss && e.defId === weekly.defId && !weeklyProgress.claimed) {
            const progress = Math.min(weekly.target, weeklyProgress.kills + 1);
            this.meta = {
              ...this.meta,
              weeklyBounty: { ...weeklyNow, kills: progress, claimed: false },
            };
            this.store.saveMeta(this.meta);
            if (progress === weekly.target)
              this.hud.toast(
                `Weekly contract complete: ${weekly.name} ${progress}/${weekly.target} — claim it in the quest log or at the Notice Board`
              );
          }
          // Bestiary: count every kill and record a species on first sight.
          const firstSight = !this.meta.bestiary.includes(e.defId);
          const seenIds = firstSight ? [...this.meta.bestiary, e.defId] : this.meta.bestiary;
          const bestiaryKills = {
            ...this.meta.bestiaryKills,
            [e.defId]: (this.meta.bestiaryKills[e.defId] ?? 0) + 1,
          };
          const codexDone = !this.meta.codexReward && bestiaryProgress(seenIds).complete;
          this.meta = {
            ...this.meta,
            bestiary: seenIds,
            bestiaryKills,
            ...(codexDone ? { codexReward: true, echoes: this.meta.echoes + 1000 } : {}),
          };
          this.store.saveMeta(this.meta);
          if (firstSight) this.hud.toast(`Bestiary · ${enemyDef(e.defId).name} recorded`);
          if (codexDone)
            this.hud.toast('Bestiary complete · every species recorded (+1000 echoes)');
          break;
        }
        case 'resonance': {
          // Streak announcer (arcade juice, cyberpunk overdrive's quieter
          // cousin): name the streak at milestones so long flows feel seen.
          const call = flowMilestone(e.count);
          if (call) this.hud.toast(call);
          break;
        }
        case 'playerDied':
          if (this.state !== 'playing') break;
          this.state = 'dead';
          this.deathTimer = DEATH_LINGER;
          break;
        case 'floorExit':
          if (this.state !== 'playing') break;
          this.nextFloor();
          return;
        case 'victory':
          if (this.state !== 'playing') break;
          this.endRun(true);
          return;
        case 'shop':
          if (this.world) this.openShop(e.targetId);
          return;
        case 'sanctuary':
          if (e.kind === 'npc') this.showNpc(e.id);
          else if (e.kind === 'structure' && isStationId(e.id)) this.showStationProp(e.id);
          return;
        case 'buildingExit':
          this.click(() => this.showHub());
          return;
        default:
          break;
      }
    }
    if (this.state === 'playing' && world.awaitingChoice) this.showChoice();
    this.tutorialTips(events, world);
  }

  /**
   * One-line combat lessons on the first expedition only: veterans already
   * know, and toasts during a boss would be noise.
   */
  private tutorialTips(events: SimEvent[], world: World): void {
    if (this.state !== 'playing' || this.meta.runs > 0) return;
    for (const e of events) {
      if (e.type === 'roomLocked' && !this.tipRoom) {
        this.tipRoom = true;
        this.hud.toast('Doors seal — clear every wave, then take the gate down.');
      } else if (e.type === 'playerHurt' && !this.tipHurt) {
        this.tipHurt = true;
        this.hud.toast(
          this.coarsePointer
            ? 'Struck! Dash through attacks with the Dash button — you cannot be hit mid-dash.'
            : 'Struck! Dash (Space) through attacks — you cannot be hit mid-dash.'
        );
      }
    }
    const p = world.player;
    if (!this.tipFlask && p.health > 0 && p.health < p.stats.maxHealth * 0.3) {
      this.tipFlask = true;
      this.hud.toast(
        this.coarsePointer
          ? 'Low health — tap the Flask button to drink.'
          : 'Low health — press Q to drink a flask.'
      );
    }
  }

  // ----- flow -----

  private showTitle(): void {
    this.screenBack = undefined;
    this.state = 'title';
    this.sound.setSuspended(false);
    this.hud.setVisible(false);
    document.querySelectorAll('.banner').forEach((el) => el.remove());
    // A quiet backdrop: the first floor of a random run, not simulated.
    const backdrop = new World(createRun(Math.floor(Math.random() * 2 ** 31), []));
    this.world = backdrop;
    this.renderer.showFloor(backdrop);
    this.sound.playAmbience('ruins');
    this.screens.show(
      titleScreen({
        meta: this.meta,
        canContinue: this.store.hasRun(),
        onNew: () => this.click(() => this.showHub()),
        onContinue: () =>
          this.click(() => {
            const run = this.store.loadRun();
            if (run) this.startRun(run);
          }),
        onMemories: () => this.click(() => this.openCodex(() => this.showTitle())),
        onPrologue: () =>
          this.click(() =>
            this.showPrologue(() => {
              this.markTutorialSeen();
              this.showHub();
            }, 'Continue to the Sanctuary')
          ),
        onSaves: () => this.click(() => this.showSaves()),
        slot: this.store.activeSlot,
        onSettings: () => this.click(() => this.showSettings(() => this.showTitle())),
        onControls: () => this.click(() => this.showControls(() => this.showTitle())),
      })
    );
  }

  /** Save slots: play, export, import or delete one. Reached from the title only, never mid-run. */
  private showSaves(status = ''): void {
    const wrapped = (): void => {
      this.screenBack = undefined;
      this.showTitle();
    };
    this.screenBack = wrapped;
    this.saveStatus.textContent = status;
    const reloadIfActive = (slot: number): void => {
      if (slot !== this.store.activeSlot) return;
      this.meta = this.store.loadMeta();
      this.applySettings(this.meta.settings);
    };
    this.screens.show(
      savesScreen({
        slots: this.store.listSlots(),
        status,
        statusNode: this.saveStatus,
        onPlay: (slot) =>
          this.click(() => {
            this.store.selectSlot(slot);
            this.meta = this.store.loadMeta();
            this.applySettings(this.meta.settings);
            this.showTitle();
          }),
        onExport: (slot) => {
          const text = this.store.exportSlot(slot);
          return text ? { name: exportFileName(slot, new Date()), text } : undefined;
        },
        onImport: (slot, text) => {
          const result = this.store.importSlot(slot, text);
          if (result.ok) reloadIfActive(slot);
          this.showSaves(result.ok ? `Imported into slot ${slot}.` : result.reason);
        },
        onDelete: (slot) =>
          this.click(() => {
            const deleted = this.store.deleteSlot(slot);
            if (deleted) reloadIfActive(slot);
            this.showSaves(
              deleted ? `Slot ${slot} deleted.` : `Slot ${slot} could not be deleted.`
            );
          }),
        onStatus: (message) => this.showSaves(message),
        onBack: () => this.click(wrapped),
      })
    );
    if (status) this.saveStatus.focus({ preventScroll: true });
  }

  /** The Sanctuary hub: a UI screen with the residents, places and the gate. */
  private showHub(): void {
    this.screenBack = undefined;
    this.state = 'hub';
    this.sound.setSuspended(false);
    this.screens.close();
    document.querySelectorAll('.banner').forEach((el) => el.remove());
    this.hud.setVisible(false);
    this.input.releaseAll();
    this.deathTimer = -1;
    this.world = undefined;
    this.renderer.clearFloor();
    // The menu and the Sanctuary keep their hand-tuned procedural ambience.
    this.sound.playAmbience('sanctuary');
    const saved = this.store.loadRun();
    const restPrice = saved ? restCost(saved.depth) : 0;
    this.screens.show(
      sanctuaryScreen({
        meta: this.meta,
        canContinue: !!saved,
        saved: saved
          ? {
              depth: saved.depth,
              health: saved.player.health,
              maxHealth: saved.player.stats.maxHealth,
            }
          : undefined,
        restCost: restPrice,
        onEnter: (id) => this.click(() => this.enterBuilding(id)),
        onRestoration: () => this.click(() => this.openHubPanel()),
        onTraining: () => this.click(() => this.showTraining()),
        onMeditation: () => this.click(() => this.showMeditation()),
        onQuests: () => this.click(() => this.showNoticeBoard()),
        onReliquary: () => this.click(() => this.showReliquary()),
        onCairn: () => this.click(() => this.showCairn()),
        onAspect: () => this.click(() => this.showAspects()),
        onReforge: () => this.click(() => this.showReforge()),
        onExpedition: () => this.click(() => this.showExpedition()),
        onContinue: () =>
          this.click(() => {
            const run = this.store.loadRun();
            if (run) this.startRun(run);
          }),
        onRest: () =>
          this.click(() => {
            // Rest is for the expedition in progress: heal it and go back in,
            // never drop the player into a fresh-run screen that discards it.
            const run = this.restSavedRun(restPrice);
            if (run) this.startRun(run);
          }),
        onMemories: () => this.click(() => this.openCodex(() => this.showHub())),
        onFeats: () => this.click(() => this.showFeats()),
        onSettings: () => this.click(() => this.showSettings(() => this.showHub())),
        onControls: () => this.click(() => this.showControls(() => this.showHub())),
        onTitle: () => this.click(() => this.showTitle()),
        onReplay: (seed: number, difficulty) =>
          this.click(() => this.startExpedition(0, seed, difficulty)),
      })
    );
  }

  /** Steps into a resident's room as a real walkable world. */
  private enterBuilding(id: string): void {
    this.screenBack = undefined;
    const run = createExpedition(
      Math.floor(Math.random() * 2 ** 31),
      this.meta.fragments,
      0,
      this.meta
    );
    this.screens.close();
    this.state = 'sanctuary';
    this.hud.setVisible(false);
    this.input.releaseAll();
    this.deathTimer = -1;
    this.world = new World(run, {
      sanctuary: true,
      building: id,
      restorations: this.meta.restorations,
      relicRanks: this.meta.relicRanks,
    });
    this.renderer.showFloor(this.world);
    // The menu and the Sanctuary keep their hand-tuned procedural ambience.
    this.sound.playAmbience('sanctuary');
  }

  /** The rebuild ledger, opened by walking up to any structure. */
  private openHubPanel(back?: () => void): void {
    this.state = 'hub';
    this.input.releaseAll();
    const saved = this.store.loadRun();
    const restPrice = saved ? restCost(saved.depth) : 0;
    const goBack = back ?? ((): void => this.closeHubPanel());
    const wrapped = (): void => {
      this.screenBack = undefined;
      goBack();
    };
    this.screenBack = wrapped;
    const reopen = (): void => this.openHubPanel(back);
    this.screens.show(
      hubScreen({
        meta: this.meta,
        canContinue: !!saved,
        saved: saved
          ? {
              depth: saved.depth,
              health: saved.player.health,
              maxHealth: saved.player.stats.maxHealth,
            }
          : undefined,
        restCost: restPrice,
        onRest: () =>
          this.click(() => {
            const run = this.restSavedRun(restPrice);
            if (run) this.startRun(run);
          }),
        onExpedition: () => this.click(() => this.showExpedition(back)),
        onContinue: () =>
          this.click(() => {
            const run = this.store.loadRun();
            if (run) this.startRun(run);
          }),
        onRebuild: (id) => this.buyRestoration(id, back),
        onMasterwork: (id) => this.buyMasterwork(id, back),
        onMemories: () => this.click(() => this.openCodex(reopen)),
        onSettings: () => this.click(() => this.showSettings(() => reopen())),
        onControls: () => this.click(() => this.showControls(() => reopen())),
        onBack: () => this.click(wrapped),
      })
    );
  }

  private closeHubPanel(): void {
    this.showHub();
  }

  /**
   * Long lists are rebuilt after every sale, which threw the reader back to the top of the bag and
   * put focus on the filter row. Capture the panel scroll and the focused action before the rebuild,
   * then restore both, clamping the action index when the sold row no longer exists.
   */
  private captureListState(): {
    scrollTop: number;
    screenTop: number;
    index: number;
    key?: string;
    label: string;
    buttonIndex: number;
  } {
    const active = document.activeElement as HTMLElement | null;
    const actions = [...document.querySelectorAll<HTMLElement>('.screen [data-action]')];
    const buttons = [...document.querySelectorAll<HTMLElement>('.screen button')];
    const panel =
      active?.closest<HTMLElement>('.panel') ??
      document.querySelector<HTMLElement>('.screen .panel');
    return {
      scrollTop: panel?.scrollTop ?? 0,
      // The quest log, board and dialogue scroll the screen itself, not a .panel.
      screenTop: document.querySelector<HTMLElement>('.screen')?.scrollTop ?? 0,
      index: active ? actions.indexOf(active) : -1,
      key: active?.dataset.action,
      label: (active?.getAttribute('aria-label') ?? active?.textContent ?? '').trim(),
      buttonIndex: active ? buttons.indexOf(active) : -1,
    };
  }

  private restoreListState(state: {
    scrollTop: number;
    screenTop: number;
    index: number;
    key?: string;
    label: string;
    buttonIndex: number;
  }): void {
    const panel = document.querySelector<HTMLElement>('.screen .panel');
    if (panel) panel.scrollTop = state.scrollTop;
    const screen = document.querySelector<HTMLElement>('.screen');
    if (screen) screen.scrollTop = state.screenTop;
    // Screens whose buttons have no data-action (quests, board, dialogue)
    // keep focus by label, then by position when a toggle relabels itself.
    if (!state.key && state.index < 0) {
      const buttons = [...document.querySelectorAll<HTMLElement>('.screen button')];
      const same = buttons.find(
        (el) => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim() === state.label
      );
      const at = same ?? buttons[Math.min(Math.max(state.buttonIndex, 0), buttons.length - 1)];
      if (at && !(at instanceof HTMLButtonElement && at.disabled))
        at.focus({ preventScroll: true });
      return;
    }
    if (state.index < 0) return;
    const actions = [...document.querySelectorAll<HTMLElement>('.screen [data-action]')];
    if (actions.length === 0) {
      // Screens without keyed actions keep focus on the same labelled button.
      const buttons = [...document.querySelectorAll<HTMLElement>('.screen button')];
      const same = buttons.find(
        (el) => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim() === state.label
      );
      if (same && !(same instanceof HTMLButtonElement && same.disabled)) {
        same.focus({ preventScroll: true });
        return;
      }
      // A toggle can relabel itself (Track -> Untrack); keep its position.
      const at = buttons[Math.min(Math.max(state.buttonIndex, 0), buttons.length - 1)];
      if (at && !(at instanceof HTMLButtonElement && at.disabled))
        at.focus({ preventScroll: true });
      return;
    }
    const usable = (el: HTMLElement | null | undefined): el is HTMLElement =>
      !!el && !(el instanceof HTMLButtonElement && el.disabled);
    // The same control, found by its key, survives a reorder (an equipped relic leaves the bag).
    const same = actions.find((el) => el.dataset.action === state.key);
    if (usable(same)) {
      same.focus({ preventScroll: true });
      return;
    }
    // A control that is gone (Upgrade, once used) hands focus to the picked box, if the screen has one.
    if (!same) {
      const picked = document.querySelector<HTMLElement>(
        '.screen [data-action][aria-pressed="true"]'
      );
      if (picked) {
        picked.focus({ preventScroll: true });
        return;
      }
    }
    // The action at this index may have become disabled (picking a weapon turns its button into
    // "Equipped", a boon into "Meditating"), and a disabled button cannot take focus. Prefer the
    // nearest usable action after it, then the nearest before it, rather than jumping to the top.
    const start = Math.min(state.index, actions.length - 1);
    const order = [
      actions[start],
      ...actions.slice(start + 1),
      ...actions.slice(0, start + 1).reverse(),
    ];
    for (const el of order) {
      if (el instanceof HTMLButtonElement && el.disabled) continue;
      el.focus({ preventScroll: true });
      return;
    }
  }

  /** Re-render a long Sanctuary screen without losing scroll or the focused action. */
  private renderWithState(build: () => void): void {
    const state = this.captureListState();
    build();
    this.restoreListState(state);
  }

  private showExpedition(back?: () => void): void {
    const wrapped = (): void => {
      this.screenBack = undefined;
      (back ?? ((): void => this.closeHubPanel()))();
    };
    this.screenBack = wrapped;
    this.state = 'hub';
    this.input.releaseAll();
    const render = (): void => {
      const saved = this.store.loadRun();
      const restPrice = saved ? restCost(saved.depth) : 0;
      this.screens.show(
        expeditionScreen({
          meta: this.meta,
          saved: saved
            ? {
                depth: saved.depth,
                health: saved.player.health,
                maxHealth: saved.player.stats.maxHealth,
              }
            : undefined,
          restCost: restPrice,
          onContinue: () =>
            this.click(() => {
              const run = this.store.loadRun();
              if (run) this.startRun(run);
            }),
          onRest: () =>
            this.click(() => {
              // Rest is for the expedition in progress: heal it and go back in,
              // never drop the player into a fresh-run screen that discards it.
              const run = this.restSavedRun(restPrice);
              if (run) this.startRun(run);
            }),
          onStart: (depth) => this.click(() => this.startExpedition(depth)),
          dailyKey: dailyKey(),
          onDaily: () => this.click(() => this.startDailyExpedition()),
          onDifficulty: () =>
            this.click(() => {
              const order = ['story', 'normal', 'nightmare'] as const;
              const next = order[(order.indexOf(this.meta.settings.difficulty) + 1) % order.length];
              this.meta = { ...this.meta, settings: { ...this.meta.settings, difficulty: next } };
              this.applySettings(this.meta.settings);
              this.store.saveMeta(this.meta);
              this.renderWithState(render);
            }),
          onSellRelic: (defId) => {
            const next = sellRelic(this.meta, defId);
            if (!next) return;
            const list = this.captureListState();
            this.sound.click();
            this.meta = {
              ...this.meta,
              echoes: next.echoes,
              vault: [...(next.vault ?? [])],
              relicRanks: next.relicRanks ?? {},
              attunedRelic: next.attunedRelic ?? null,
            };
            this.store.saveMeta(this.meta);
            this.scrubPendingRun(defId);
            render();
            this.restoreListState(list);
          },
          onBack: () => this.click(() => wrapped()),
        })
      );
    };
    render();
  }

  /** Pins a quest and stamps its next-run contract at the current baseline. */
  private trackQuest(id: string | null): void {
    if (id === null) {
      this.meta = { ...this.meta, trackedQuest: null };
      return;
    }
    const quest = questDef(id);
    const stamped = quest
      ? stampContract(this.meta, id, questRawProgress(quest, this.questSnapshotNow()))
      : this.meta;
    this.meta = { ...stamped, trackedQuest: id };
  }

  private questSnapshotNow() {
    // Meta counters settle only at run end; a tracked kill/elite/boss quest
    // must move while the expedition is still in progress.
    const run = this.world?.mode === 'dungeon' ? this.world.run : undefined;
    const stats = run?.stats;
    const source: QuestSource = stats
      ? {
          ...this.meta,
          eliteKills: this.meta.eliteKills + stats.eliteKills,
        }
      : this.meta;
    return questSnapshot(
      [...this.meta.fragments, ...(run?.fragmentsFound ?? [])],
      this.meta.kills + (stats?.kills ?? 0),
      source,
      Math.max(this.meta.bestDepth, run ? run.depth + 1 : 0),
      this.meta.bossKills + (stats?.bossKills ?? 0)
    );
  }

  /** The pinned quest line under the floor objective; null hides it. */
  private questTrackerText(): string | null {
    const id = this.meta.trackedQuest;
    if (!id) return null;
    const quest = questDef(id);
    if (!quest || this.meta.quests.claimed.includes(id)) return null;
    const isOffer = nextQuestForNpc(quest.npcId, this.meta.quests.claimed)?.id === id;
    if (!this.meta.quests.accepted.includes(id) && !isOffer) return null;
    const progress = questProgress(quest, this.questSnapshotNow());
    return `Tracking · ${quest.name} · ${Math.min(progress, quest.target)}/${quest.target}`;
  }

  /** Remembered tab so claiming or tracking keeps the journal's chosen view. */
  private questLogTab = 'all';

  /** The quest journal; `overlay` opens it in the middle of a run from the pause menu. */
  private claimDailyNow(rerender: () => void): void {
    const settled = claimDailyBounty(this.meta, dailyKey());
    if (!settled) {
      rerender();
      return;
    }
    this.sound.click();
    const prevMeta = this.meta;
    this.meta = { ...this.meta, ...settled };
    if (!this.store.saveMeta(this.meta)) {
      this.meta = prevMeta;
      this.screens.notice('The daily claim could not be saved — nothing was spent.');
      return;
    }
    this.screens.notice(`Daily mark claimed · +${settled.reward} echoes`);
    rerender();
  }

  private claimWeeklyNow(rerender: () => void): void {
    const settled = claimWeeklyBounty(this.meta, weeklyKey());
    if (!settled) {
      rerender();
      return;
    }
    this.sound.click();
    const prevMeta = this.meta;
    this.meta = { ...this.meta, ...settled };
    if (!this.store.saveMeta(this.meta)) {
      this.meta = prevMeta;
      this.screens.notice('The weekly claim could not be saved — nothing was spent.');
      return;
    }
    this.screens.notice(`Weekly contract claimed · +${settled.reward} echoes`);
    rerender();
  }

  private chooseDailyNow(choice: number, rerender: () => void): void {
    const next = chooseDailyBountyChoice(this.meta, dailyKey(), choice);
    if (!next) return;
    const prevMeta = this.meta;
    this.meta = { ...this.meta, dailyBounty: next };
    if (!this.store.saveMeta(this.meta)) {
      this.meta = prevMeta;
      this.screens.notice('The mark choice could not be saved — nothing changed.');
      return;
    }
    this.sound.click();
    rerender();
  }

  private chooseWeeklyNow(choice: number, rerender: () => void): void {
    const next = chooseWeeklyBountyChoice(this.meta, weeklyKey(), choice);
    if (!next) return;
    const prevMeta = this.meta;
    this.meta = { ...this.meta, weeklyBounty: next };
    if (!this.store.saveMeta(this.meta)) {
      this.meta = prevMeta;
      this.screens.notice('The contract choice could not be saved — nothing changed.');
      return;
    }
    this.sound.click();
    rerender();
  }

  private showQuestLog(back: () => void, overlay = false): void {
    const wrapped = (): void => {
      this.screenBack = undefined;
      back();
    };
    this.screenBack = wrapped;
    if (overlay) {
      this.state = 'quests';
      this.sound.setSuspended(true);
    } else if (this.world?.mode === 'sanctuary') this.state = 'hub';
    this.input.releaseAll();
    const render = (): void =>
      this.renderWithState(() => {
        const key = dailyKey();
        const week = weeklyKey();
        const dailyChoices = dailyBountyChoices(key);
        const dailyProgress = bountyForDay(this.meta.dailyBounty, key);
        const dailyIdx = bountyChoiceIndex(dailyProgress.choice, 3);
        const weeklyChoices = weeklyBountyChoices(week);
        const weeklyProgress = bountyForDay(this.meta.weeklyBounty, week);
        const weeklyIdx = bountyChoiceIndex(weeklyProgress.choice, 2);
        this.screens.show(
          questLogScreen(
            this.meta,
            this.questSnapshotNow(),
            {
              choices: dailyChoices,
              contract: dailyChoices[dailyIdx],
              progress: dailyProgress,
              choiceIndex: dailyIdx,
              onClaimDaily: () => this.claimDailyNow(render),
              onChooseDaily: (i) => this.chooseDailyNow(i, render),
            },
            {
              onClaimDaily: () => this.claimDailyNow(render),
              weekly: {
                choices: weeklyChoices,
                contract: weeklyChoices[weeklyIdx],
                progress: weeklyProgress,
                choiceIndex: weeklyIdx,
                onClaim: () => this.claimWeeklyNow(render),
                onChooseWeekly: (i) => this.chooseWeeklyNow(i, render),
              },
              initialTab: this.questLogTab,
              onTab: (key) => {
                this.questLogTab = key;
              },
              trackedQuest: this.meta.trackedQuest,
              onTrack: (id) => {
                this.trackQuest(id);
                this.store.saveMeta(this.meta);
                this.sound.click();
                render();
              },
            },
            () => this.click(wrapped)
          )
        );
      });
    render();
  }

  /** The in-game quest UI: the same journal the pause menu opens, without leaving the run. */
  private showQuestOverlay(): void {
    const inSanctuary = this.world?.mode === 'sanctuary';
    const close = (): void => {
      this.sound.setSuspended(false);
      if (inSanctuary) this.resumeRoom();
      else this.resume();
    };
    this.showQuestLog(close, true);
  }

  /** The Sanctuary Notice Board: accept, track and visit from the posted notes. */
  private showNoticeBoard(): void {
    this.state = 'hub';
    this.input.releaseAll();
    const wrapped = (): void => {
      this.screenBack = undefined;
      this.showHub();
    };
    this.screenBack = wrapped;
    const render = (): void =>
      this.renderWithState(() => {
        this.screens.show(
          noticeBoardScreen(this.meta, this.questSnapshotNow(), {
            trackedQuest: this.meta.trackedQuest,
            onAccept: (id) => {
              if (this.meta.quests.accepted.includes(id)) return;
              this.sound.click();
              const acceptedQuest = questDef(id);
              this.meta = {
                ...this.meta,
                quests: {
                  ...this.meta.quests,
                  accepted: [...this.meta.quests.accepted, id],
                  acceptedAt: { ...this.meta.quests.acceptedAt, [id]: Date.now() },
                },
              };
              if (acceptedQuest)
                this.meta = stampContract(
                  this.meta,
                  id,
                  questRawProgress(acceptedQuest, this.questSnapshotNow())
                );
              this.store.saveMeta(this.meta);
              render();
            },
            onTrack: (id) => {
              this.sound.click();
              this.trackQuest(id);
              this.store.saveMeta(this.meta);
              render();
            },
            onVisit: (npcId) => this.showNpc(npcId, () => this.showNoticeBoard()),
            daily: (() => {
              const key = dailyKey();
              const choices = dailyBountyChoices(key);
              const progress = bountyForDay(this.meta.dailyBounty, key);
              return {
                contract: choices[bountyChoiceIndex(progress.choice, 3)],
                progress,
                onClaim: () => this.claimDailyNow(render),
              };
            })(),
            weekly: (() => {
              const week = weeklyKey();
              const choices = weeklyBountyChoices(week);
              const progress = bountyForDay(this.meta.weeklyBounty, week);
              return {
                contract: choices[bountyChoiceIndex(progress.choice, 2)],
                progress,
                onClaim: () => this.claimWeeklyNow(render),
              };
            })(),
            relicReady: Object.keys(NPCS)
              .map((npcId) => {
                const current = currentRelicRequest(this.meta, npcId);
                return current && this.meta.vault.includes(current.defId)
                  ? {
                      npcId,
                      relicName: equipmentDef(current.defId).name,
                      stage: current.stage,
                      echoes: current.echoes,
                      rankSpend: reforgeSpendEchoes(this.meta, current.defId),
                    }
                  : undefined;
              })
              .filter(
                (
                  row
                ): row is {
                  npcId: string;
                  relicName: string;
                  stage: 1 | 2;
                  echoes: number;
                  rankSpend: number;
                } => !!row
              ),
            onOpenLog: () => this.showQuestLog(() => this.showNoticeBoard()),
            onBack: wrapped,
          })
        );
      });
    render();
  }

  /** Pick the weapon every expedition starts with. Dash reach is earned in-run. */
  private showTraining(back?: () => void): void {
    this.state = 'hub';
    this.input.releaseAll();
    const wrapped = (): void => {
      this.screenBack = undefined;
      if (back) back();
      else this.closeHubPanel();
    };
    this.screenBack = wrapped;
    const render = (): void => {
      this.screens.show(
        trainingScreen(
          this.meta,
          (id) => {
            const list = this.captureListState();
            this.sound.click();
            this.meta = { ...this.meta, startingWeapon: id };
            if (this.world) {
              this.world.player.weapon = id;
              refreshStats(this.world.player);
            }
            this.store.saveMeta(this.meta);
            render();
            this.restoreListState(list);
          },
          () => this.click(wrapped)
        )
      );
    };
    render();
  }

  /** Buy a one-expedition boon. */
  private showMeditation(): void {
    this.state = 'hub';
    this.input.releaseAll();
    const wrapped = (): void => {
      this.screenBack = undefined;
      this.closeHubPanel();
    };
    this.screenBack = wrapped;
    const render = (): void => {
      this.screens.show(
        meditationScreen(
          this.meta,
          (boon) => {
            // Switching an already-paid boon is free; only the first costs.
            const cost = this.meta.boon ? 0 : MEDITATION_COST;
            if (this.meta.echoes < cost) return;
            const list = this.captureListState();
            this.sound.click();
            this.meta = { ...this.meta, echoes: this.meta.echoes - cost, boon };
            this.store.saveMeta(this.meta);
            render();
            this.restoreListState(list);
          },
          () => this.click(wrapped)
        )
      );
    };
    render();
  }

  /** Talks to an NPC: accept, then claim, their task. */
  private showNpc(npcId: string, back?: () => void): void {
    this.state = 'hub';
    this.input.releaseAll();
    const wrapped = (): void => {
      this.screenBack = undefined;
      if (back) back();
      else if (this.world?.mode === 'sanctuary') this.resumeRoom();
      else this.closeHubPanel();
    };
    this.screenBack = wrapped;
    const render = (): void =>
      this.renderWithState(() => {
        const quest = nextQuestForNpc(npcId, this.meta.quests.claimed);
        const snapshot = this.questSnapshotNow();
        const accepted = !!quest && this.meta.quests.accepted.includes(quest.id);
        const claimed = !!quest && this.meta.quests.claimed.includes(quest.id);
        // Raw, not clamped: the base counter clamps itself in the dialogue, while the bonus line
        // must keep climbing past the base target so the stretch goal is visible where it is claimed.
        const progress = quest ? questRawProgress(quest, snapshot) : 0;
        const state = questStateFor(quest, accepted, claimed, progress);
        const trust = trustLevel(this.meta, npcId);
        const stories = npcStories(
          npcId,
          snapshot,
          this.meta.victories,
          state,
          trust,
          hasClaimedChapterForNpc(npcId, this.meta.quests.claimed)
        );
        const request = currentRelicRequest(this.meta, npcId);
        const completed = request ? undefined : completedRelicRequest(this.meta, npcId);
        const wantedRelic = request
          ? {
              name: equipmentDef(request.defId).name,
              echoes: request.echoes,
              line: request.line,
              owned: this.meta.vault.includes(request.defId),
              done: false,
              trustFull: trust >= 3,
              rankSpend: reforgeSpendEchoes(this.meta, request.defId),
              rank: relicRank(this.meta, request.defId),
              stage: request.stage,
              keepsCopy: deliveryKeepsCopy(npcId, request.defId),
              attuned: this.meta.attunedRelic === request.defId,
            }
          : completed
            ? {
                name: equipmentDef(completed.defId).name,
                echoes: completed.echoes,
                line: completed.line,
                owned: false,
                done: true,
                trustFull: true,
                rankSpend: 0,
                rank: 0,
                stage: 2,
              }
            : undefined;
        this.screens.show(
          dialogueScreen({
            npcId,
            progress,
            accepted,
            claimed,
            trust,
            trustBonus: quest ? trustBonus(quest.rewardEchoes, trust) : 0,
            rushMinutes:
              quest &&
              accepted &&
              !claimed &&
              (this.meta.contractRuns?.[quest.id] === undefined || contractOpen(this.meta, quest))
                ? rushMinutesLeft(this.meta.quests.acceptedAt[quest.id])
                : undefined,
            contractActive: !!(quest && accepted && !claimed && contractOpen(this.meta, quest)),
            favourHeld: !!this.meta.favour,
            favourPreview: favourGrantPreviewFor(this.meta, npcId),
            onFavour: () => {
              const settled = applyTrustFavour(this.meta, npcId);
              if (!settled) return;
              this.sound.click();
              this.meta = { ...this.meta, ...settled };
              this.screens.notice(
                `Favour called in · trust ${'♥'.repeat(trustLevel(this.meta, npcId))} · ${grantText(favourGrantPreview(this.meta))} next expedition only`
              );
              this.store.saveMeta(this.meta);
              render();
            },
            tributeCost:
              trust < 3 && this.meta.favour !== npcId && this.meta.echoes >= tributeCost(trust)
                ? tributeCost(trust)
                : undefined,
            favourForThisNpc: this.meta.favour === npcId,
            trustGiftedForThisNpc: this.meta.trustGifted.includes(npcId),
            giftPoolExhausted: giftPoolExhausted([
              ...this.meta.vault,
              ...giftReserveIds(this.meta.quests.claimed),
            ]),
            stories,
            quest,
            epilogue: epilogueForNpc(npcId, this.meta.quests.claimed),
            wantedRelic,
            hint: ROAD_HINTS[npcId] ?? '',
            onGiveRelic: () => {
              const echoesBefore = this.meta.echoes;
              const settled = applyRelicRequest(this.meta, npcId);
              if (!settled || !request) return;
              this.sound.click();
              this.meta = { ...this.meta, ...settled, quests: this.meta.quests };
              this.scrubPendingRun(request.defId);
              const lines = [
                `Relic delivered · +${settled.echoes - echoesBefore} echoes · trust ${'♥'.repeat(
                  trustLevel(this.meta, npcId)
                )}`,
              ];
              if (settled.gift) {
                let name = settled.gift;
                try {
                  name = equipmentDef(settled.gift).name;
                } catch {
                  /* keep the raw id */
                }
                lines.push(`A parting gift from ${NPCS[npcId]?.name ?? 'an old friend'}: ${name}`);
              }
              this.screens.notice(lines.join(' · '));
              this.store.saveMeta(this.meta);
              render();
            },
            onTribute: () => {
              const settled = applyTribute(this.meta, npcId);
              if (!settled) return;
              this.sound.click();
              this.meta = { ...this.meta, ...settled, quests: this.meta.quests };
              const lines = [
                `Tribute accepted · trust ${'♥'.repeat(trustLevel(this.meta, npcId))}`,
              ];
              if (settled.gift) {
                let name = settled.gift;
                try {
                  name = equipmentDef(settled.gift).name;
                } catch {
                  /* keep the raw id */
                }
                lines.push(`A parting gift from ${NPCS[npcId]?.name ?? 'an old friend'}: ${name}`);
              }
              this.screens.notice(lines.join(' · '));
              this.store.saveMeta(this.meta);
              render();
            },
            onAccept: () => {
              if (!quest || accepted) return;
              this.sound.click();
              this.meta = stampContract(
                {
                  ...this.meta,
                  quests: {
                    ...this.meta.quests,
                    accepted: [...this.meta.quests.accepted, quest.id],
                    acceptedAt: { ...this.meta.quests.acceptedAt, [quest.id]: Date.now() },
                  },
                },
                quest.id,
                questRawProgress(quest, snapshot)
              );
              this.store.saveMeta(this.meta);
              render();
            },
            onClaim: () => {
              if (!quest || claimed || progress < quest.target) return;
              this.sound.click();
              const trustBefore = trustLevel(this.meta, npcId);
              const bonusTier = questBonus(quest);
              const bonusEchoes =
                bonusTier && questBonusReached(quest, snapshot) ? bonusTier.echoes : 0;
              const settled = applyQuestClaim(
                this.meta,
                npcId,
                quest,
                Date.now(),
                bonusEchoes,
                snapshot
              );
              this.meta = { ...this.meta, ...settled };
              if (this.meta.trackedQuest === quest.id)
                this.meta = { ...this.meta, trackedQuest: null };
              const bonus = trustBonus(quest.rewardEchoes, trustBefore);
              const parts = [`+${quest.rewardEchoes} echoes`];
              if (bonus > 0) parts.push(`+${bonus} friends' share`);
              if (bonusEchoes > 0) parts.push(`+${bonusEchoes} bonus`);
              if (settled.rush > 0) parts.push(`+${settled.rush} rush bonus`);
              const lines = [`Task complete · ${parts.join(', ')}`];
              if (settled.gift) {
                const name = (() => {
                  try {
                    return equipmentDef(settled.gift).name;
                  } catch {
                    return settled.gift;
                  }
                })();
                lines.push(`A parting gift from ${NPCS[npcId]?.name ?? 'an old friend'}: ${name}`);
              }
              this.screens.notice(lines.join(' · '));
              this.store.saveMeta(this.meta);
              render();
            },
            onClose: () => this.click(wrapped),
          })
        );
      });
    render();
  }

  private showSanctuaryMenu(): void {
    this.state = 'paused';
    this.sound.setSuspended(true);
    this.input.releaseAll();
    const wrapped = (): void => {
      this.screenBack = undefined;
      this.resumeRoom();
    };
    this.screenBack = wrapped;
    const reopen = (): void => this.showSanctuaryMenu();
    this.screens.show(
      sanctuaryMenuScreen({
        buildingName: buildingById(this.world?.activeBuilding ?? '')?.name ?? 'The Sanctuary',
        onResume: () => this.click(() => this.resumeRoom()),
        onLeave: () => this.click(() => this.showHub()),
        onSettings: () => this.click(() => this.showSettings(() => reopen())),
        onControls: () => this.click(() => this.showControls(() => reopen())),
        onTitle: () => this.click(() => this.showTitle()),
      })
    );
  }

  /** Heals the saved expedition and returns it, so rest can resume it directly. */
  private restSavedRun(cost: number): RunState | undefined {
    const run = this.store.loadRun();
    if (!run || this.meta.echoes < cost) return undefined;
    const original = JSON.parse(JSON.stringify(run)) as RunState;
    healRunForRest(run);
    if (!this.store.saveRun(run)) return undefined;
    const echoes = this.meta.echoes;
    this.meta = { ...this.meta, echoes: echoes - cost };
    if (!this.store.saveMeta(this.meta)) {
      // A paid-but-unhealed rest is worse than no rest: roll both writes back.
      this.store.saveRun(original);
      this.meta = { ...this.meta, echoes };
      this.store.saveMeta(this.meta);
      return undefined;
    }
    return run;
  }

  /** Marks the prologue seen only once it completed, not when it was launched. */
  private markTutorialSeen(): void {
    if (this.meta.seenTutorial) return;
    this.meta = { ...this.meta, seenTutorial: true };
    this.store.saveMeta(this.meta);
  }

  private startExpedition(
    startDepth: number,
    replaySeed?: number,
    difficulty?: 'story' | 'normal' | 'nightmare'
  ): void {
    // First descent goes through the prologue: story first, controls fresh.
    // Backing out leaves it unseen so the next descent still shows it.
    if (!this.meta.seenTutorial) {
      this.showPrologue(
        () => {
          this.markTutorialSeen();
          this.startExpedition(startDepth, replaySeed, difficulty);
        },
        'Begin the descent',
        () => this.showHub()
      );
      return;
    }
    const seed = replaySeed ?? Math.floor(Math.random() * 2 ** 31);
    const run = createExpedition(
      seed,
      this.meta.fragments,
      startDepth,
      this.meta,
      difficulty ?? this.meta.settings.difficulty
    );
    // The meditation boon and the Cairn's offerings are spent by this run.
    // Spend + first snapshot are one transaction: snapshot first, then the
    // spent meta; either failure rolls back instead of duping or eating them.
    const spent = spendStarters(this.meta);
    if (!this.store.saveRun(run)) {
      this.screens.notice('The new expedition could not be saved — nothing was spent.');
      return;
    }
    if (spent !== this.meta) {
      const prevMeta = this.meta;
      this.meta = spent;
      if (!this.store.saveMeta(this.meta)) {
        this.meta = prevMeta;
        this.store.clearRun();
        this.screens.notice('The spend could not be saved — starters were not spent.');
        return;
      }
    }
    this.startRun(run);
  }

  /** Opens the Codex at the last chosen tab and bestiary filter. */
  private openCodex(back: () => void): void {
    const wrapped = (): void => {
      this.screenBack = undefined;
      back();
    };
    this.screenBack = wrapped;
    this.screens.show(
      memoriesScreen(
        this.meta.fragments,
        this.meta.bestiary,
        this.meta.bestiaryKills,
        () => this.click(wrapped),
        this.codexView,
        (state) => {
          this.codexView = state;
        }
      )
    );
  }

  /** Attune one owned relic to start every expedition. */
  private showReliquary(): void {
    this.state = 'hub';
    this.input.releaseAll();
    const wrapped = (): void => {
      this.screenBack = undefined;
      this.showHub();
    };
    this.screenBack = wrapped;
    const reopen = (): void => {
      const list = this.captureListState();
      this.showReliquary();
      this.restoreListState(list);
    };
    this.screens.show(
      reliquaryScreen({
        meta: this.meta,
        onAttune: (defId) => {
          const next = attuneRelic(this.meta, defId);
          if (!next) return;
          this.sound.attune();
          this.meta = { ...this.meta, attunedRelic: next.attunedRelic ?? null };
          this.store.saveMeta(this.meta);
          reopen();
        },
        onBack: () => this.click(wrapped),
      })
    );
  }

  /** Choose the long-term aspect applied to every expedition. */
  private showAspects(back?: () => void): void {
    this.state = 'hub';
    this.input.releaseAll();
    const wrapped = (): void => {
      this.screenBack = undefined;
      if (back) back();
      else this.showHub();
    };
    this.screenBack = wrapped;
    const reopen = (): void => {
      const list = this.captureListState();
      this.showAspects(back);
      this.restoreListState(list);
    };
    this.screens.show(
      aspectScreen({
        current: this.meta.aspect,
        onChoose: (id) => {
          const next = chooseAspect(this.meta, id);
          if (!next) return;
          this.sound.click();
          this.meta = { ...this.meta, aspect: id };
          this.store.saveMeta(this.meta);
          reopen();
        },
        onBack: () => this.click(wrapped),
      })
    );
  }

  /** Reinforce one vault relic permanently. */
  private showReforge(back?: () => void): void {
    this.state = 'hub';
    this.input.releaseAll();
    const wrapped = (): void => {
      this.screenBack = undefined;
      if (back) back();
      else this.showHub();
    };
    this.screenBack = wrapped;
    const reopen = (): void => {
      const list = this.captureListState();
      this.showReforge(back);
      this.restoreListState(list);
    };
    this.screens.show(
      reforgeScreen({
        meta: this.meta,
        onReforge: (defId) => {
          const next = reforgeRelic(this.meta, defId);
          if (!next) return;
          this.sound.click();
          this.meta = {
            ...this.meta,
            echoes: next.echoes,
            relicRanks: next.relicRanks ?? {},
          };
          this.store.saveMeta(this.meta);
          reopen();
        },
        onBack: () => this.click(wrapped),
      })
    );
  }

  /** The Feats menu: the whole mastery ladder and what each feat pays forever. */
  private showFeats(): void {
    this.state = 'hub';
    this.input.releaseAll();
    const wrapped = (): void => {
      this.screenBack = undefined;
      this.showHub();
    };
    this.screenBack = wrapped;
    this.screens.show(
      featsScreen({
        meta: this.meta,
        onBack: () => this.click(wrapped),
      })
    );
  }

  /** Bank echoes as starting shards for the next expedition. */
  private showCairn(): void {
    this.state = 'hub';
    this.input.releaseAll();
    const wrapped = (): void => {
      this.screenBack = undefined;
      this.showHub();
    };
    this.screenBack = wrapped;
    const reopen = (): void => {
      const list = this.captureListState();
      this.showCairn();
      this.restoreListState(list);
    };
    this.screens.show(
      cairnScreen({
        meta: this.meta,
        onOffer: () => {
          const next = purchaseOffering(this.meta);
          if (!next) return;
          this.sound.click();
          this.meta = {
            ...this.meta,
            echoes: next.echoes,
            offerings: next.offerings ?? 0,
          };
          this.store.saveMeta(this.meta);
          reopen();
        },
        onBack: () => this.click(wrapped),
      })
    );
  }

  private buyMasterwork(id: string, back?: () => void): void {
    const next = purchaseMasterwork(this.meta, id);
    if (!next) return;
    this.meta = { ...this.meta, echoes: next.echoes, masterwork: next.masterwork ?? {} };
    this.store.saveMeta(this.meta);
    this.sound.click();
    this.renderWithState(() => this.openHubPanel(back));
  }

  private buyRestoration(id: string, back?: () => void): void {
    const next = purchaseRestoration(this.meta, id);
    if (!next) return;
    this.meta = { ...this.meta, echoes: next.echoes, restorations: next.restorations };
    this.store.saveMeta(this.meta);
    this.sound.click();
    this.renderWithState(() => this.openHubPanel(back));
  }

  /** Opens the hub panel a station prop stands for, returning to the room. */
  private showStationProp(id: StationId): void {
    const back = (): void => {
      if (this.world?.mode === 'sanctuary') this.resumeRoom();
      else this.showHub();
    };
    const handlers: Record<keyof typeof STATION_DISPATCH, (back: () => void) => void> = {
      armory: (b) => this.showReforge(b),
      training: (b) => this.showTraining(b),
      hearth: (b) => this.openHubPanel(b),
      bulwark: (b) => this.showAspects(b),
    };
    const handler = handlers[id];
    if (handler) handler(back);
    else this.screens.notice('Nothing answers here… yet.');
  }

  /** Prompt for whatever the Walker is standing next to in the Sanctuary. */
  private updatePrompt(): void {
    this.sanctuaryTitle.classList.toggle('hidden', this.state !== 'sanctuary');
    const inside =
      this.world?.mode === 'sanctuary' ? buildingById(this.world.activeBuilding ?? '') : undefined;
    const title = inside?.name ?? 'The Sanctuary';
    if (title !== this.sanctuaryNameText) {
      this.sanctuaryNameText = title;
      this.sanctuaryName.textContent = title;
    }
    const target = this.state === 'sanctuary' ? this.world?.nearbyInteractable() : undefined;
    let label = '';
    if (target) {
      if (target.kind === 'npc') {
        label = `${NPCS[target.npcId ?? '']?.name ?? 'Resident'}${this.coarsePointer ? '' : '  ·  E'}`;
      } else if (target.kind === 'door') {
        label = `Return to the Sanctuary${this.coarsePointer ? '' : '  ·  E'}`;
      } else if (target.kind === 'structure') {
        label = `${target.label ?? 'Station'}${this.coarsePointer ? '' : '  ·  E'}`;
      }
    }
    this.prompt.textContent = label;
    this.prompt.classList.toggle('hidden', label === '');
  }

  private click(action: () => void): void {
    this.sound.unlock();
    this.sound.click();
    action();
  }

  /**
   * Overhead speech balloon above the nearest resident: greeting plus any
   * quest the walker can pick up or turn in. Follows the resident in world
   * space and hides past talking distance.
   */
  private updateBalloon(): void {
    const world = this.world;
    if (this.state !== 'sanctuary' || !world || world.mode !== 'sanctuary') {
      this.balloon.classList.add('hidden');
      this.balloonNpc = '';
      return;
    }
    const npc = world.interactables.find((i) => i.kind === 'npc' && !i.used);
    const player = world.player;
    if (!npc || Math.hypot(npc.x - player.x, npc.y - player.y) > 260) {
      this.balloon.classList.add('hidden');
      this.balloonNpc = '';
      return;
    }
    const npcId = npc.npcId ?? '';
    const data = NPCS[npcId];
    if (!data) {
      this.balloon.classList.add('hidden');
      return;
    }
    const stateLine = stateAmbientLine(npcId, {
      restored: restoredLevels(this.meta),
      favourForNpc: this.meta.favour === npcId,
      relicReady: (() => {
        const current = currentRelicRequest(this.meta, npcId);
        return !!current && this.meta.vault.includes(current.defId);
      })(),
    });
    const quest = nextQuestForNpc(npcId, this.meta.quests.claimed);
    let questLine = '';
    if (quest && !this.meta.quests.claimed.includes(quest.id)) {
      const accepted = this.meta.quests.accepted.includes(quest.id);
      const progress = questProgress(quest, this.questSnapshotNow());
      questLine = accepted
        ? progress >= quest.target
          ? `ready to claim: ${quest.name}`
          : `${quest.name} ${progress}/${quest.target}`
        : `new task: ${quest.name}`;
    }
    // Residents speak on their own while the walker lingers: greeting first,
    // then quest news, then ambient remarks on rotation.
    const ambient = NPC_AMBIENT[npcId] ?? [];
    const lines = [
      data.greeting,
      ...(questLine ? [questLine] : []),
      ...(stateLine ? [stateLine] : []),
      ...ambient,
    ];
    if (this.balloonNpc !== npcId) {
      this.balloonNpc = npcId;
      this.balloonLine = 0;
      this.balloonTimer = 0;
    } else {
      this.balloonTimer += 1 / 60;
      if (this.balloonTimer > 7 && lines.length > 1) {
        this.balloonTimer = 0;
        this.balloonLine = (this.balloonLine + 1) % lines.length;
      }
    }
    const text = lines[this.balloonLine % lines.length] ?? data.greeting;
    const balloonKey = npcId + '|' + (this.balloonLine % lines.length) + '|' + text;
    if (balloonKey !== this.balloonKey) {
      this.balloonKey = balloonKey;
      this.balloon.innerHTML = '';
      const name = document.createElement('span');
      name.className = 'npc-balloon-name';
      name.textContent = data.name;
      // The whole line is shown; clipping it to a fixed length cut residents off mid-sentence.
      const line = document.createElement('span');
      line.textContent = text;
      this.balloon.append(name, line);
      this.balloonW = this.balloon.offsetWidth || 240;
      this.balloonH = this.balloon.offsetHeight || 64;
    }
    // The message sits at the top of the screen, above the resident's
    // world-space name label rather than beneath their feet.
    this.balloon.classList.remove('hidden');
    const above = this.renderer.worldToScreen(npc.x, npc.y - 108);
    const below = this.renderer.worldToScreen(npc.x, npc.y + 54);
    const height = this.balloonH || 64;
    const placement = placeBalloon(
      above.y,
      below.y,
      height,
      this.ui.clientHeight,
      above.x,
      this.balloonW || 240,
      this.ui.clientWidth
    );
    this.balloon.style.left = `${placement.left}px`;
    this.balloon.style.top = `${placement.top}px`;
  }

  /** The opening story. First-time walkers must pass through it; veterans can replay it. */
  private showPrologue(
    onDone: () => void,
    confirmLabel = 'Begin the descent',
    onBack = () => this.showTitle()
  ): void {
    const wrapped = (): void => {
      this.screenBack = undefined;
      onBack();
    };
    this.screenBack = wrapped;
    this.state = 'hub';
    this.screens.show(
      prologueScreen(
        () => this.click(() => onDone()),
        () => this.click(wrapped),
        confirmLabel,
        typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
      )
    );
  }

  private startRun(run: RunState): void {
    this.screenBack = undefined;
    this.sound.setSuspended(false);
    this.run = run;
    this.runSettled = false;
    this.tipRoom = false;
    this.tipHurt = false;
    this.tipFlask = false;
    this.screens.close();
    this.input.releaseAll();
    this.enterFloor();
    if (run.dailyMod) {
      const mod = DAILY_MODIFIERS.find((m) => m.id === run.dailyMod);
      if (mod) this.hud.toast(`Today's twist: ${mod.name} — ${mod.text}`);
    } else if (run.omen) {
      const mod = DAILY_MODIFIERS.find((m) => m.id === run.omen);
      if (mod) this.hud.toast(`Omen: ${mod.name} — ${mod.text}`);
    }
  }

  /** Builds the world for the run's current depth and saves the run at its entrance. */
  private enterFloor(): void {
    const run = this.run!;
    this.world = new World(run, {
      relicRanks: this.meta.relicRanks,
      vaultRelics: this.meta.vault,
    });
    this.renderer.showFloor(this.world);
    this.accumulator = 0;
    this.deathTimer = -1;
    this.input.releaseAll();
    this.hud.setVisible(true);
    this.hud.setHintVisible(run.depth === 0);
    this.sound.playMusic(this.world.plan.biome, 'ambient');
    this.ui.append(
      floorBanner(run.depth, this.world.plan.trialName ?? biomeInfo(this.world.plan.biome).name)
    );
    this.hud.showBanner();
    // Every section entrance is a checkpoint: the Sanctuary keeps what the
    // walker carries. Relics found after this are at risk until the next one.
    const bankedNow = bankCarriedRelics(run);
    const reached = checkpointForDepth(run.depth);
    if (reached > this.meta.checkpoint) {
      this.meta = { ...this.meta, checkpoint: reached };
      this.store.saveMeta(this.meta);
      // Let the cinematic floor banner finish before the checkpoint toast,
      // but do not let a queued toast land on a later floor.
      const scheduledRun = this.run;
      const scheduledDepth = run.depth;
      const toast = checkpointToast(sectionNumber(reached), bankedNow);
      window.setTimeout(() => {
        if (
          this.state === 'playing' &&
          this.run === scheduledRun &&
          this.run?.depth === scheduledDepth
        )
          this.hud.toast(toast);
      }, 3650);
    } else {
      const kept = bankToast(bankedNow, run.bankedRelics.length);
      if (kept) this.hud.toast(kept);
    }
    // Persist only after banking: the snapshot must describe what survives death.
    this.store.saveRun(run);
    this.state = 'playing';
    if (this.world.awaitingChoice) this.showChoice();
  }

  private nextFloor(): void {
    this.state = 'transition';
    this.fade.classList.add('on');
    window.setTimeout(() => {
      // A death or settlement during the fade must not resurrect the run.
      if (this.state !== 'transition') return;
      this.run!.depth++;
      this.enterFloor();
      this.fade.classList.remove('on');
    }, 500);
  }

  /** Opens the relic bag; re-renders in place after every equip change. */
  private showInventory(): void {
    const world = this.world;
    if (!world) return;
    // An overlay opened from a run owns Esc until it closes.
    this.screenBack = undefined;
    const inSanctuary = world.mode === 'sanctuary';
    this.state = 'inventory';
    this.input.releaseAll();
    const close = (): void => {
      // Closing the bag returns to the room it was opened in, matching the
      // inventory hotkey; only an explicit Sanctuary action leaves the room.
      if (inSanctuary) this.resumeRoom();
      else this.resume();
    };
    let status =
      'Pick a relic to see it. Drag it onto its slot or your wanderer to wear it; ' +
      (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
        ? 'tap a relic to inspect it.'
        : 'arrow keys move, Enter picks.');
    const render = (list?: Parameters<App['restoreListState']>[0]): void => {
      this.screens.show(
        inventoryScreen(
          world,
          () => this.click(close),
          (message) => {
            const state = this.captureListState();
            if (message) status = message;
            render(state);
          },
          status,
          typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
        )
      );
      if (list) this.restoreListState(list);
    };
    render();
  }

  private showChoice(): void {
    const world = this.world!;
    const choice = world.run.pendingChoices[0];
    if (!choice) return;
    this.state = 'choice';
    this.input.releaseAll();
    const render = (): void => {
      const { el, onKey } = choiceScreen(
        choice,
        world.player.upgrades,
        (id) => {
          // A restored save or a second queued choice can replace the captured
          // card; re-render instead of throwing from the click handler.
          if (world.run.pendingChoices[0] !== choice) {
            if (world.awaitingChoice) this.showChoice();
            else this.resume();
            return;
          }
          this.sound.click();
          world.chooseUpgrade(id);
          this.screens.close();
          if (world.awaitingChoice) this.showChoice();
          else this.resume();
        },
        {
          cost: world.rerollCost(),
          shards: world.player.shards,
          onReroll: () => {
            this.sound.click();
            if (world.rerollChoices()) render();
            else if (world.player.shards < world.rerollCost())
              this.screens.notice(`Reroll needs ${world.rerollCost()} shards`);
            else this.screens.notice('Every echo is already mastered.');
          },
        }
      );
      this.screens.show(el, onKey);
    };
    render();
  }

  private startDailyExpedition(): void {
    const key = dailyKey();
    const seed = dailySeed(key);
    const run = createExpedition(
      seed,
      this.meta.fragments,
      0,
      this.meta,
      this.meta.settings.difficulty
    );
    run.dailyKey = key;
    run.dailyMod = dailyModifier(key).id;
    // A daily is an expedition too: the offering bank and the boon are spent
    // by it, or a daily could take them without ever paying for them.
    const spent = spendStarters(this.meta);
    if (!this.store.saveRun(run)) {
      this.screens.notice('The daily could not be saved — nothing was spent.');
      return;
    }
    if (spent !== this.meta) {
      const prevMeta = this.meta;
      this.meta = spent;
      if (!this.store.saveMeta(this.meta)) {
        this.meta = prevMeta;
        this.store.clearRun();
        this.screens.notice('The spend could not be saved — starters were not spent.');
        return;
      }
    }
    this.startRun(run);
  }

  private endRun(won: boolean): void {
    // Death, victory and abandon all funnel here; settle exactly once so a
    // late victory event cannot double-bank a run that already ended.
    if (this.runSettled) return;
    this.runSettled = true;
    const run = this.run!;
    const echoes = echoBreakdown(run, won);
    const earned = echoes.total;
    const oldFeats = new Set(this.meta.feats);
    const score = scoreRun(run, won);
    this.meta = recordRun(this.meta, run, won);
    const freshFeats = FEATS.filter((f) => this.meta.feats.includes(f.id) && !oldFeats.has(f.id));
    if (this.store.saveMeta(this.meta)) this.store.clearRun();
    else
      this.screens.notice(
        'This expedition could not be saved — it is still waiting to continue and settle again safely.'
      );
    this.state = won ? 'victory' : 'dead';
    this.deathTimer = -1;
    this.hud.setVisible(false);
    document.querySelectorAll('.banner').forEach((el) => el.remove());
    this.sound.stopMusic();
    const checkpoint = checkpointForDepth(run.depth);
    const sanctuary = (): void => this.click(() => this.showHub());
    this.screens.show(
      won
        ? victoryScreen(run, {
            echoes: earned,
            echoParts: echoes.parts,
            score: score.total,
            scoreParts: score.parts,
            best: this.meta.bestScoreByDifficulty?.[run.difficulty] ?? this.meta.bestScore,
            difficulty: run.difficulty,
            victories: this.meta.victories,
            newFeats: freshFeats,
            onSanctuary: sanctuary,
          })
        : deathScreen(run, {
            echoes: earned,
            echoParts: echoes.parts,
            score: score.total,
            scoreParts: score.parts,
            best: this.meta.bestScoreByDifficulty?.[run.difficulty] ?? this.meta.bestScore,
            difficulty: run.difficulty,
            newFeats: freshFeats,
            checkpoint: sectionNumber(checkpoint),
            hasCheckpoint: checkpoint > 0,
            onRetry: () => this.click(() => this.startExpedition(checkpoint)),
            onBeginning: () => this.click(() => this.startExpedition(0)),
            onSanctuary: sanctuary,
          })
    );
  }

  /** Opens a maze merchant's stall; the room holds while the player shops. */
  private openShop(targetId: number): void {
    const world = this.world;
    if (!world) return;
    this.state = 'paused';
    this.sound.setSuspended(true);
    this.input.releaseAll();
    const render = (): void =>
      this.renderWithState(() => {
        this.screens.show(
          shopScreen({
            stock: world.shopStock(targetId),
            racks: {
              shards: world.player.shards,
              healthFlasks: world.player.potions,
              maxHealthFlasks: world.player.stats.maxPotions,
              manaFlasks: world.player.manaPotions,
              maxManaFlasks: world.player.stats.maxManaFlask,
              bombs: world.player.bombs,
              maxBombs: world.player.stats.maxBombs,
              traps: world.player.traps,
              maxTraps: world.player.stats.maxTraps,
              bagSlots: world.player.inventory.length,
              maxBagSlots: INVENTORY_SLOTS,
              wornSlots: EQUIPMENT_SLOTS.filter((slot) => !!world.player.equipment[slot]).length,
              maxWornSlots: EQUIPMENT_SLOTS.length,
              relicsExhausted: relicsExhaustedFor(this.meta.vault, [
                ...carriedRelicIds(world.run),
                ...world.run.bankedRelics,
              ]),
              bagHasJunk: world.player.inventory.some(isJunkCommon),
              relicFits: (() => {
                const preview = world.merchantRelicPreview();
                return (
                  !!preview &&
                  !world.player.equipment[preview.slot] &&
                  weaponAllows(preview, world.player.weapon)
                );
              })(),
            },
            onBuy: (id) => {
              if (world.buyFromShop(targetId, id)) this.sound.click();
              render();
            },
            onClose: () => this.resume(),
          })
        );
      });
    render();
  }

  private pause(): void {
    this.screenBack = undefined;
    this.state = 'paused';
    this.sound.setSuspended(true);
    this.input.releaseAll();
    this.screens.show(
      pauseScreen({
        world: this.world,
        onResume: () => this.click(() => this.resume()),
        onQuests: () => this.click(() => this.showQuestLog(() => this.pause())),
        onSettings: () => this.click(() => this.showSettings(() => this.pause())),
        onControls: () => this.click(() => this.showControls(() => this.pause())),
        onAbandon: () =>
          this.click(() => {
            if (this.runSettled) {
              this.showHub();
              return;
            }
            this.runSettled = true;
            this.meta = recordRun(this.meta, this.run!, false);
            const saved = this.store.saveMeta(this.meta);
            if (saved) this.store.clearRun();
            this.showHub();
            if (!saved)
              this.screens.notice(
                'This expedition could not be saved — it is still waiting to continue and settle again safely.'
              );
          }),
      })
    );
  }

  private resume(): void {
    this.screenBack = undefined;
    this.sound.setSuspended(false);
    this.screens.close();
    this.input.releaseAll();
    this.accumulator = 0;
    this.state = 'playing';
  }

  /** Closes the in-room menu and hands control back to the room. */
  private resumeRoom(): void {
    // A wrapped back is single-use; never let it outlive the room resume.
    this.screenBack = undefined;
    this.sound.setSuspended(false);
    this.screens.close();
    this.input.releaseAll();
    this.accumulator = 0;
    this.state = this.world?.mode === 'sanctuary' ? 'sanctuary' : 'playing';
  }

  /** Opens Controls remembering where Esc should return to. */
  private showControls(back: () => void): void {
    const wrapped = (): void => {
      this.screenBack = undefined;
      back();
    };
    this.screenBack = wrapped;
    this.screens.show(controlsScreen(wrapped));
  }

  /** Removes a sold/given relic from the pending saved expedition, if any. */
  private scrubPendingRun(defId: string): void {
    const run = this.store.loadRun();
    if (!run) return;
    removeRelicFromRun(run, defId);
    this.store.saveRun(run);
  }

  /** Touch controls live outside the HUD; show them only while actually playing. */
  private updateTouchVisibility(): void {
    const active =
      (this.state === 'playing' || this.state === 'sanctuary') &&
      !document.querySelector('.screen');
    if (active !== this.touchControlsVisible) {
      this.touchControlsVisible = active;
      this.touchControlsEl.classList.toggle('hidden', !active);
    }
  }

  private showSettings(onBack: () => void): void {
    const wrapped = (): void => {
      this.screenBack = undefined;
      onBack();
    };
    this.screenBack = wrapped;
    this.screens.show(
      settingsScreen(
        this.meta.settings,
        (settings) => {
          this.meta = { ...this.meta, settings };
          this.applySettings(settings);
          this.store.saveMeta(this.meta);
        },
        wrapped
      )
    );
  }

  private applySettings(settings: Settings): void {
    this.sound.setVolumes(settings.masterVolume, settings.musicVolume, settings.sfxVolume);
    this.renderer.setDamageNumbers(settings.damageNumbers);
    this.renderer.setScreenFlash(settings.screenFlash);
    this.renderer.setScreenShake(settings.screenShake);
  }

  private onMenu(action: MenuAction): void {
    const closeOverlay = (): void => {
      // An overlay opened inside a resident's room returns to that room, never
      // to the hub: only the explicit "Back to the Sanctuary" leaves.
      if (this.world?.mode === 'sanctuary') this.resumeRoom();
      else this.resume();
    };
    if (action === 'pause') {
      if (
        this.screenBack &&
        (this.state === 'title' ||
          this.state === 'paused' ||
          this.state === 'map' ||
          this.state === 'inventory' ||
          this.state === 'quests' ||
          this.state === 'hub')
      ) {
        const back = this.screenBack;
        this.screenBack = undefined;
        back();
      } else if (this.state === 'sanctuary') this.showSanctuaryMenu();
      else if (this.state === 'hub') {
        // A panel opened inside a resident's room returns to that room; the
        // hub root has nothing to close.
        if (this.world?.mode === 'sanctuary') this.resumeRoom();
        else if (!document.querySelector('.sanctuary-hub')) this.showHub();
      } else if (this.state === 'playing') this.pause();
      else if (
        this.state === 'paused' ||
        this.state === 'map' ||
        this.state === 'inventory' ||
        this.state === 'quests'
      )
        closeOverlay();
    } else if (action === 'map') {
      if (this.state === 'playing' && this.world) {
        this.screenBack = undefined;
        this.state = 'map';
        this.input.releaseAll();
        this.screens.show(mapScreen(this.world, () => this.resume()));
      } else if (this.state === 'map') this.resume();
    } else if (action === 'inventory') {
      if ((this.state === 'playing' || this.state === 'sanctuary') && this.world)
        this.showInventory();
      else if (this.state === 'inventory') closeOverlay();
    } else if (action === 'quests') {
      if ((this.state === 'playing' || this.state === 'sanctuary') && this.world)
        this.showQuestOverlay();
      else if (this.state === 'quests') {
        this.sound.setSuspended(false);
        if (this.world?.mode === 'sanctuary') this.resumeRoom();
        else this.resume();
      }
    } else if (action === 'confirm' && this.state === 'choice') {
      // Gamepad confirm takes the focused card, else the first card, and the
      // screen's own arming guard still protects against an accidental press.
      const focused = document.activeElement;
      const card =
        focused instanceof HTMLButtonElement && focused.classList.contains('card')
          ? focused
          : document.querySelector<HTMLButtonElement>('.card');
      card?.click();
    }
  }
}
