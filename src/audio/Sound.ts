/**
 * Synthesized sound: short procedural effects for sim events and a quiet
 * generative ambience per biome. Nothing is loaded from disk.
 *
 * Browsers only allow audio after a user gesture, so the context is created
 * on the first `unlock()` call (the title screen's first click or key).
 */
import type { BiomeId } from '../sim/content';
import type { AttackKind } from '../sim/entities';
import type { SimEvent } from '../sim/events';
import { flowMilestone } from '../sim/feats';
import { arrangement, beatSeconds, isBattleMode, type Arrangement } from './arrangement';
import { musicUrls, trackFor, type MusicTrack } from './music';

/**
 * Data-driven enemy attack audio. Every AttackKind the sim can telegraph
 * resolves to exactly one preset so no telegraph is ever silent.
 *
 * Projectile launches share the `shot` throttle key so a volley, fan, wall
 * or spiral curtain cannot stack into clipping. Attacks that already emit
 * a dedicated event with its own sound on the same tick (beam, blink, bomb,
 * hook) resolve to `none` here so the cue plays once, not twice.
 */
export type EnemyAttackAudio =
  | { op: 'none' }
  | { op: 'whoosh'; duration: number; cutoff: number; volume: number }
  | {
      op: 'tone';
      from: number;
      to: number;
      duration: number;
      wave: OscillatorType;
      volume: number;
      key: string;
    }
  | { op: 'thump'; freq: number; volume: number; key: string }
  | { op: 'chord'; freqs: number[]; duration: number; volume: number };

export const ENEMY_ATTACK_AUDIO: Record<AttackKind, EnemyAttackAudio> = {
  strike: { op: 'whoosh', duration: 0.09, cutoff: 1150, volume: 0.16 },
  lunge: { op: 'whoosh', duration: 0.14, cutoff: 900, volume: 0.18 },
  slam: { op: 'thump', freq: 60, volume: 0.5, key: 'slam' },
  shot: { op: 'tone', from: 700, to: 300, duration: 0.15, wave: 'sine', volume: 0.08, key: 'shot' },
  spread: {
    op: 'tone',
    from: 700,
    to: 300,
    duration: 0.15,
    wave: 'sine',
    volume: 0.08,
    key: 'shot',
  },
  ring: { op: 'tone', from: 700, to: 300, duration: 0.15, wave: 'sine', volume: 0.08, key: 'shot' },
  charge: { op: 'whoosh', duration: 0.22, cutoff: 700, volume: 0.22 },
  volley: {
    op: 'tone',
    from: 760,
    to: 320,
    duration: 0.18,
    wave: 'sine',
    volume: 0.08,
    key: 'shot',
  },
  summon: { op: 'chord', freqs: [220, 277, 330], duration: 0.4, volume: 0.12 },
  beam: { op: 'none' },
  mortar: {
    op: 'tone',
    from: 300,
    to: 120,
    duration: 0.25,
    wave: 'square',
    volume: 0.08,
    key: 'mortar',
  },
  mines: {
    op: 'tone',
    from: 500,
    to: 200,
    duration: 0.2,
    wave: 'sine',
    volume: 0.08,
    key: 'mines',
  },
  spiral: {
    op: 'tone',
    from: 600,
    to: 900,
    duration: 0.2,
    wave: 'sine',
    volume: 0.08,
    key: 'shot',
  },
  blink: {
    op: 'tone',
    from: 300,
    to: 900,
    duration: 0.12,
    wave: 'sine',
    volume: 0.06,
    key: 'blink',
  },
  bomb: { op: 'none' },
  swarm: { op: 'chord', freqs: [330, 415, 494], duration: 0.3, volume: 0.1 },
  hook: { op: 'none' },
  quake: { op: 'thump', freq: 70, volume: 0.4, key: 'quake' },
  fan: { op: 'tone', from: 820, to: 360, duration: 0.16, wave: 'sine', volume: 0.08, key: 'shot' },
  sweep: { op: 'whoosh', duration: 0.3, cutoff: 800, volume: 0.24 },
  wall: { op: 'tone', from: 520, to: 240, duration: 0.22, wave: 'sine', volume: 0.08, key: 'shot' },
  pillars: { op: 'thump', freq: 85, volume: 0.35, key: 'pillars' },
  combo: { op: 'whoosh', duration: 0.1, cutoff: 1000, volume: 0.2 },
  dashStrike: { op: 'whoosh', duration: 0.1, cutoff: 1000, volume: 0.2 },
  bolt: { op: 'tone', from: 880, to: 480, duration: 0.1, wave: 'sine', volume: 0.06, key: 'shot' },
};

/** Windup tells: the ear should distinguish a quake from a beam before either lands. */
interface WindupAudio {
  from: number;
  to: number;
  duration: number;
  wave: OscillatorType;
  volume: number;
}

/** Exhaustive by AttackKind so a new telegraph cannot be silent. */
export const WINDUP_AUDIO: Record<AttackKind, WindupAudio> = {
  strike: { from: 240, to: 520, duration: 0.18, wave: 'triangle', volume: 0.06 },
  lunge: { from: 300, to: 640, duration: 0.16, wave: 'triangle', volume: 0.07 },
  slam: { from: 90, to: 220, duration: 0.28, wave: 'square', volume: 0.09 },
  shot: { from: 700, to: 300, duration: 0.15, wave: 'sine', volume: 0.05 },
  spread: { from: 760, to: 340, duration: 0.17, wave: 'sine', volume: 0.05 },
  ring: { from: 420, to: 700, duration: 0.22, wave: 'sine', volume: 0.05 },
  charge: { from: 220, to: 500, duration: 0.24, wave: 'sawtooth', volume: 0.07 },
  volley: { from: 820, to: 380, duration: 0.18, wave: 'sine', volume: 0.05 },
  summon: { from: 200, to: 600, duration: 0.3, wave: 'triangle', volume: 0.06 },
  beam: { from: 300, to: 900, duration: 0.3, wave: 'sine', volume: 0.06 },
  mortar: { from: 240, to: 120, duration: 0.24, wave: 'square', volume: 0.07 },
  mines: { from: 380, to: 160, duration: 0.2, wave: 'triangle', volume: 0.06 },
  spiral: { from: 500, to: 900, duration: 0.26, wave: 'sine', volume: 0.05 },
  blink: { from: 900, to: 1400, duration: 0.12, wave: 'sine', volume: 0.05 },
  bomb: { from: 300, to: 120, duration: 0.22, wave: 'square', volume: 0.08 },
  swarm: { from: 520, to: 260, duration: 0.2, wave: 'triangle', volume: 0.06 },
  hook: { from: 420, to: 780, duration: 0.18, wave: 'triangle', volume: 0.06 },
  quake: { from: 70, to: 180, duration: 0.32, wave: 'square', volume: 0.1 },
  fan: { from: 640, to: 280, duration: 0.16, wave: 'sine', volume: 0.05 },
  sweep: { from: 180, to: 420, duration: 0.26, wave: 'sawtooth', volume: 0.08 },
  wall: { from: 140, to: 300, duration: 0.24, wave: 'square', volume: 0.08 },
  pillars: { from: 120, to: 360, duration: 0.26, wave: 'square', volume: 0.09 },
  combo: { from: 260, to: 700, duration: 0.2, wave: 'sawtooth', volume: 0.07 },
  dashStrike: { from: 340, to: 820, duration: 0.18, wave: 'sawtooth', volume: 0.07 },
  bolt: { from: 1100, to: 500, duration: 0.12, wave: 'square', volume: 0.05 },
};

/** Each denied input gets its own short blip so a dropped press is distinguishable. */
export const DENIED_AUDIO: Record<
  Extract<SimEvent, { type: 'actionDenied' }>['action'],
  { from: number; to: number }
> = {
  dash: { from: 170, to: 110 },
  bolt: { from: 260, to: 210 },
  bomb: { from: 140, to: 80 },
  trap: { from: 200, to: 120 },
  potion: { from: 320, to: 180 },
  manaPotion: { from: 520, to: 300 },
  art: { from: 120, to: 90 },
};

/**
 * Gate-spawn arrival cue: teleport spawns already announce themselves with
 * blink, but gate waves materialise silently. One quiet rising pop on its
 * own throttle key, so a four-strong wave pays a single cue and never
 * suppresses — or is suppressed by — combat sounds.
 */
export const ENEMY_SPAWN_AUDIO = {
  op: 'tone',
  from: 300,
  to: 520,
  duration: 0.18,
  wave: 'sine',
  volume: 0.05,
  key: 'spawn',
} as const;

/** Pentatonic-ish scale roots per biome, in Hz, for the ambient pad. */
const BIOME_ROOTS: Record<BiomeId, number> = {
  ruins: 110,
  forest: 123.47,
  caves: 98,
  crystal: 130.81,
  ash: 92.5,
  foundry: 103.83,
  abyss: 82.41,
  void: 87.31,
  frost: 155.56,
  mire: 73.42,
  bloom: 138.59,
  hive: 110,
  catacomb: 87.31,
  tide: 98,
  storm: 164.81,
  sanctuary: 146.83,
};
const SCALE = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2];

export class Sound {
  private ctx: AudioContext | undefined;
  private master!: GainNode;
  private sfx!: GainNode;
  private music!: GainNode;
  private noise!: AudioBuffer;
  private ambience: { stop(): void } | undefined;
  private ambienceKey = '';
  /** A request made before the first user gesture; replayed on unlock. */
  private pendingAmbience: { biome: BiomeId; tense: boolean } | undefined;
  private pendingTrack: MusicTrack | undefined;
  /** A generated track currently looping, when one could be loaded. */
  private track: { id: string; stop(fadeOut: boolean): void } | undefined;
  /** Monotonic id for music requests, so a stale decode cannot replace a newer one. */
  private trackRequest = 0;
  /** Track ids that are known to be missing, so the loader asks once each. */
  private readonly missingTracks = new Set<string>();
  /** Decoded track buffers, keyed by URL, so a revisit does not refetch. */
  private readonly trackBuffers = new Map<string, AudioBuffer>();
  private volumes = { master: 0.8, music: 0.5, sfx: 0.8 };
  /** Sticky pause state; the generic unlock gesture must not resume it. */
  private suspended = false;
  private lastPlayed = new Map<string, number>();

  /** Creates the audio context; call from a user gesture. Safe to call repeatedly. */
  unlock(): void {
    if (this.ctx) {
      if (!this.suspended && this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.sfx = this.ctx.createGain();
    this.music = this.ctx.createGain();
    this.sfx.connect(this.master);
    this.music.connect(this.master);
    this.master.connect(this.ctx.destination);
    this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.applyVolumes();
    if (this.suspended) void this.ctx.suspend();
    // The title requests its ambience before the first gesture; play it now.
    const pendingTrack = this.pendingTrack;
    if (pendingTrack) {
      this.pendingTrack = undefined;
      this.pendingAmbience = undefined;
      this.playTrack(pendingTrack);
      return;
    }
    const pending = this.pendingAmbience;
    if (pending) {
      this.pendingAmbience = undefined;
      this.playAmbience(pending.biome, pending.tense);
    }
  }

  setVolumes(master: number, music: number, sfx: number): void {
    this.volumes = { master, music, sfx };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    this.master.gain.value = this.volumes.master;
    this.music.gain.value = this.volumes.music * 0.5;
    this.sfx.gain.value = this.volumes.sfx * 0.6;
  }

  /** Suspends or resumes all audio (e.g. while paused in the background). */
  setSuspended(suspended: boolean): void {
    this.suspended = suspended;
    if (!this.ctx) return;
    void (suspended ? this.ctx.suspend() : this.ctx.resume());
  }

  handle(events: readonly SimEvent[]): void {
    for (const e of events) {
      switch (e.type) {
        case 'swing': {
          const isFinisher =
            e.combo === (e.weapon === 'greatsword' || e.weapon === 'spear' ? 1 : 2);
          if (e.weapon === 'greatsword') {
            this.whoosh(isFinisher ? 0.22 : 0.14, isFinisher ? 700 : 1100, 0.3);
            if (isFinisher) this.thump(80, 0.25, 'swing');
          } else if (e.weapon === 'spear') {
            this.whoosh(isFinisher ? 0.12 : 0.08, isFinisher ? 2200 : 1800, 0.22);
          } else {
            this.whoosh(isFinisher ? 0.16 : 0.1, isFinisher ? 900 : 1600, 0.25);
          }
          break;
        }
        case 'hit':
          if (e.target === 'enemy') {
            this.thump(e.crit ? 220 : 160, e.crit ? 0.35 : 0.22, 'hit');
            if (e.crit) this.tone(1480, 2200, 0.08, 'triangle', 0.16, 'critPing');
          } else if (e.target === 'player') {
            this.tone(240, 140, 0.06, 'triangle', 0.04, 'playerBurn');
          }
          break;
        case 'playerHurt':
          this.tone(180, 70, 0.22, 'sawtooth', 0.3);
          this.thump(90, 0.4, 'hurt');
          break;
        case 'dash':
          this.whoosh(0.18, 600, 0.2);
          break;
        case 'bolt':
          this.tone(1200, 500, 0.12, 'square', 0.08);
          break;
        case 'enemyWindup': {
          const cue = WINDUP_AUDIO[e.attack];
          this.tone(cue.from, cue.to, cue.duration, cue.wave, cue.volume, 'windup');
          break;
        }
        case 'enemySlash':
          this.whoosh(e.combo === 2 ? 0.11 : 0.08, 1150, 0.16);
          break;
        case 'enemyAttack': {
          const preset = ENEMY_ATTACK_AUDIO[e.attack];
          if (preset.op === 'whoosh') this.whoosh(preset.duration, preset.cutoff, preset.volume);
          else if (preset.op === 'tone')
            this.tone(
              preset.from,
              preset.to,
              preset.duration,
              preset.wave,
              preset.volume,
              preset.key
            );
          else if (preset.op === 'thump') this.thump(preset.freq, preset.volume, preset.key);
          else if (preset.op === 'chord') this.chord(preset.freqs, preset.duration, preset.volume);
          break;
        }
        case 'hook':
          this.tone(420, 780, 0.16, 'sine', 0.09);
          break;
        case 'shockwave':
          this.thump(70, 0.3, 'shockwave');
          break;
        case 'enemyDied':
          this.tone(
            e.boss ? 200 : 420,
            e.boss ? 40 : 120,
            e.boss ? 1.2 : 0.25,
            'triangle',
            e.boss ? 0.4 : 0.12
          );
          this.whoosh(e.boss ? 0.8 : 0.15, 400, 0.2);
          break;
        case 'enemySpawned': {
          const cue = ENEMY_SPAWN_AUDIO;
          this.tone(cue.from, cue.to, cue.duration, cue.wave, cue.volume, cue.key);
          break;
        }
        case 'pickup':
          if (e.kind === 'shard')
            this.tone(1300 + Math.random() * 300, 1800, 0.06, 'sine', 0.06, 'shard');
          else this.chord([660, 880], 0.25, 0.1);
          break;
        case 'potion':
          this.chord([392, 494, 587], 0.4, 0.12);
          break;
        case 'manaPotion':
          this.chord([440, 554, 740], 0.35, 0.12);
          break;
        case 'levelUp':
          this.fanfare();
          break;
        case 'graze':
          this.tone(1400, 2200, 0.07, 'sine', 0.05, 'graze');
          break;
        case 'clutchGraze':
          this.chord([880, 1109, 1319], 0.28, 0.15);
          break;
        case 'resonance':
          if (flowMilestone(e.count))
            this.tone(440 + e.count * 40, 880 + e.count * 40, 0.12, 'triangle', 0.07);
          break;
        case 'resonanceBreak':
          this.tone(240, 120, 0.3, 'sawtooth', 0.12);
          break;
        case 'rage':
          if (e.mode === 'frenzy') this.tone(220, 440, 0.22, 'sawtooth', 0.12);
          else if (e.mode === 'berserker') this.chord([196, 247, 294], 0.42, 0.1);
          else this.tone(300, 180, 0.18, 'triangle', 0.08);
          break;
        case 'lootSurge':
          this.arpeggio(
            e.kind === 'jackpot' ? [659, 880, 1109, 1319, 1760] : [659, 880, 1109],
            0.07,
            0.12
          );
          break;
        case 'equipment':
          this.arpeggio(
            e.rarity === 'epic' ? [659, 880, 1319, 1760] : [587, 784, 1047],
            0.06,
            0.12
          );
          break;
        case 'hazardBurst':
          if (e.kind === 'crystal') this.chord([1046, 1319, 1568], 0.22, 0.07);
          else if (e.kind === 'crate' || e.kind === 'urn') this.tone(190, 70, 0.12, 'square', 0.07);
          else this.tone(e.kind === 'poison' ? 220 : 140, 70, 0.18, 'square', 0.08);
          break;
        case 'hazardHit':
          this.tone(
            e.kind === 'crystal' ? 780 : 150,
            e.kind === 'crystal' ? 620 : 110,
            0.05,
            'triangle',
            0.05
          );
          break;
        case 'blast':
          this.tone(120, 50, 0.3, 'sawtooth', 0.14);
          break;
        case 'beam':
          this.tone(1200, 300, 0.28, 'sawtooth', 0.1);
          break;
        case 'blink':
          this.tone(300, 900, 0.12, 'sine', 0.06, 'blink');
          break;
        case 'weaponSwitch':
          this.tone(520, 720, 0.08, 'triangle', 0.05);
          break;
        case 'bombThrown':
          this.tone(220, 140, 0.16, 'sine', 0.06);
          break;
        case 'bombExploded':
          this.tone(160, 40, 0.4, 'sawtooth', 0.16);
          break;
        case 'weaponArt':
          this.chord(
            e.weapon === 'greatsword'
              ? [196, 294, 392]
              : e.weapon === 'spear'
                ? [440, 660, 880]
                : [330, 494, 660],
            0.35,
            0.12
          );
          break;
        case 'flawlessRoom':
          this.arpeggio([784, 988, 1319], 0.06, 0.09);
          break;
        case 'objectiveComplete':
          this.chord([392, 523, 659, 784], 0.7, 0.14);
          break;
        case 'roomLocked':
          this.thump(70, 0.5, 'lock');
          this.tone(110, 108, 0.8, 'sawtooth', 0.06);
          break;
        case 'roomCleared':
          this.arpeggio([392, 523, 659], 0.09, 0.12);
          break;
        case 'bossIntro':
          this.tone(55, 50, 2.5, 'sawtooth', 0.18);
          this.tone(82, 80, 2.5, 'sine', 0.2);
          break;
        case 'actionDenied': {
          const cue = DENIED_AUDIO[e.action];
          this.tone(cue.from, cue.to, 0.06, 'square', 0.04, `denied-${e.action}`);
          break;
        }
        case 'bossPhase':
          this.tone(80, 160, 0.6, 'sawtooth', 0.15);
          break;
        case 'fragmentFound':
          this.arpeggio([784, 988, 1175, 1568], 0.11, 0.12);
          break;
        case 'interact':
          this.chord([440, 554, 659], 0.6, 0.12);
          break;
        case 'notice':
          this.tone(300, 260, 0.15, 'square', 0.05);
          break;
        case 'playerDied':
          this.arpeggio([392, 330, 262, 196], 0.18, 0.15);
          break;
        case 'soulAnchor':
          this.shatter();
          break;
        case 'victory':
          this.arpeggio([523, 659, 784, 1047, 1319], 0.16, 0.15);
          break;
        // Silent by design: these drive the renderer, a screen change or scene setup, not audio.
        case 'shake':
        case 'shop':
        case 'sanctuary':
        case 'buildingExit':
        case 'secretOpened':
        case 'floorExit':
          break;
        default: {
          // Exhaustiveness: a new SimEvent type must choose a cue or join the silent list above,
          // otherwise this assignment fails to compile instead of the event being ignored.
          const unhandled: never = e;
          void unhandled;
          break;
        }
      }
    }
  }

  /** Plays a menu click. */
  click(): void {
    this.tone(880, 990, 0.05, 'sine', 0.06);
  }

  /** A relic locks into the Reliquary: a bright, settled two-note chime. */
  attune(): void {
    this.chord([659, 988, 1319], 0.45, 0.12);
    this.tone(1568, 2093, 0.18, 'sine', 0.07);
  }

  /** Level-up fanfare: a rising swell, a bright run, then a ringing peak. */
  private fanfare(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const swell = ctx.createOscillator();
    const swellGain = ctx.createGain();
    swell.type = 'triangle';
    swell.frequency.setValueAtTime(262, t);
    swell.frequency.exponentialRampToValueAtTime(523, t + 0.35);
    this.envelope(swellGain, 0.12, 0.5, t);
    swell.connect(swellGain).connect(this.sfx);
    swell.start(t);
    swell.stop(t + 0.55);
    this.arpeggio([523, 659, 784, 1047], 0.06, 0.13);
    [1047, 1319, 1568].forEach((freq, i) => {
      const start = t + 0.32 + i * 0.015;
      const tone = ctx.createOscillator();
      const toneGain = ctx.createGain();
      tone.type = 'sine';
      tone.frequency.value = freq;
      this.envelope(toneGain, 0.07, 0.7, start);
      tone.connect(toneGain).connect(this.sfx);
      tone.start(start);
      tone.stop(start + 0.75);
    });
  }

  /** Throttles a named sound so a crowd of identical events doesn't clip. */
  private throttled(key: string | undefined, gap = 0.04): boolean {
    if (!this.ctx || !key) return false;
    const now = this.ctx.currentTime;
    if (now - (this.lastPlayed.get(key) ?? -1) < gap) return true;
    this.lastPlayed.set(key, now);
    return false;
  }

  private envelope(gain: GainNode, peak: number, duration: number, start: number): void {
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  }

  private tone(
    from: number,
    to: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    key?: string
  ): void {
    const ctx = this.ctx;
    if (!ctx || this.throttled(key)) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + duration);
    this.envelope(gain, volume, duration, t);
    osc.connect(gain).connect(this.sfx);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  private whoosh(duration: number, cutoff: number, volume: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(cutoff * 0.5, t);
    filter.frequency.exponentialRampToValueAtTime(cutoff * 1.6, t + duration);
    filter.Q.value = 1.2;
    const gain = ctx.createGain();
    this.envelope(gain, volume, duration, t);
    src.connect(filter).connect(gain).connect(this.sfx);
    src.start(t, Math.random() * 0.5);
    src.stop(t + duration + 0.05);
  }

  private thump(freq: number, volume: number, key: string): void {
    if (!this.ctx || this.throttled(key, 0.03)) return;
    this.tone(freq, freq * 0.4, 0.14, 'sine', volume);
    this.whoosh(0.06, 2500, volume * 0.5);
  }

  /** A rare second wind: high glass noise, a bright shard chord, a low snap. */
  private shatter(): void {
    this.whoosh(0.38, 5200, 0.38);
    this.chord([1760, 2093, 2637], 0.5, 0.1);
    this.thump(55, 0.5, 'soulAnchor');
  }

  private chord(freqs: number[], duration: number, volume: number): void {
    for (const f of freqs) this.tone(f, f, duration, 'triangle', volume / freqs.length + 0.03);
  }

  private arpeggio(freqs: number[], step: number, volume: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    freqs.forEach((f, i) => {
      const t = ctx.currentTime + i * step;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      this.envelope(gain, volume, step * 3, t);
      osc.connect(gain).connect(this.sfx);
      osc.start(t);
      osc.stop(t + step * 3 + 0.05);
    });
  }

  /** Starts (or keeps) the ambient pad for a biome; `tense` adds a low pulse for boss fights. */
  /**
   * Starts (or keeps) procedural music for a biome. Calm is a slow pad with
   * sparse bells; battle is a different piece: a faster tempo, a repeating bass
   * figure and percussion on the beat (see `arrangement`). Used whenever no
   * rendered track exists, and for the menu and Sanctuary by design.
   */
  playAmbience(biome: BiomeId, tense = false): void {
    const key = `${biome}:${tense}`;
    if (!this.ctx) {
      // No gesture yet: remember the request instead of dropping it.
      this.pendingAmbience = { biome, tense };
      return;
    }
    this.pendingAmbience = undefined;
    if (this.ambienceKey === key) return;
    this.ambience?.stop();
    this.ambienceKey = key;
    const ctx = this.ctx;
    const root = BIOME_ROOTS[biome];
    const spec = arrangement(biome, isBattleMode(tense));
    const battle = spec.drive > 0;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.gain.linearRampToValueAtTime(1, ctx.currentTime + 2.5);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = battle ? 1150 : 600;
    filter.connect(out).connect(this.music);

    // Two detuned drones with a slow filter sweep. Battle keeps them quieter so
    // the rhythm carries the piece instead of sitting under a loud pad.
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = battle ? 0.18 : 0.07;
    lfoGain.gain.value = battle ? 320 : 250;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
    const padLevel = battle ? 0.55 : 1;
    const drones = [root / 2, (root / 2) * 1.5, root].map((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      osc.detune.value = (i - 1) * 6;
      g.gain.value = (i === 0 ? 0.22 : 0.08) * padLevel;
      osc.connect(g).connect(filter);
      osc.start();
      return osc;
    });

    // Sparse bell notes drawn from the scale.
    const bellGap = battle ? Math.round(beatSeconds(spec) * 1000 * 1.5) : 2200;
    const timer = window.setInterval(() => {
      if (!this.ctx || this.suspended) return;
      const t = ctx.currentTime;
      const f =
        root * 2 * SCALE[Math.floor(Math.random() * SCALE.length)] * (Math.random() < 0.3 ? 2 : 1);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(battle ? 0.045 : 0.07, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (battle ? 1.1 : 2.4));
      osc.connect(g).connect(out);
      osc.start(t);
      osc.stop(t + (battle ? 1.2 : 2.5));
    }, bellGap);

    // The battle layer: eighth-note bass steps and percussion on the beat.
    const rhythm = battle ? this.startRhythm(spec, root, out) : undefined;

    this.ambience = {
      stop: () => {
        window.clearInterval(timer);
        rhythm?.stop();
        const t = ctx.currentTime;
        out.gain.cancelScheduledValues(t);
        out.gain.setValueAtTime(out.gain.value, t);
        out.gain.linearRampToValueAtTime(0, t + 1.2);
        for (const o of [...drones, lfo]) o.stop(t + 1.3);
      },
    };
  }

  /**
   * The rhythmic half of battle music: one eighth-note clock that plays the
   * bass figure and a short noise hit wherever the arrangement asks for one.
   */
  private startRhythm(spec: Arrangement, root: number, out: AudioNode): { stop(): void } {
    const ctx = this.ctx;
    if (!ctx) return { stop: () => undefined };
    const stepMs = Math.round((beatSeconds(spec) * 1000) / 2);
    const stepsPerBar = spec.bass.length;
    const hitSteps = new Set(spec.hits.map((beat) => Math.round(beat * 2)));
    let step = 0;
    const timer = window.setInterval(() => {
      if (!this.ctx || this.suspended) return;
      const t = ctx.currentTime;
      const index = step % Math.max(1, stepsPerBar);
      const degree = spec.bass[index] ?? -1;
      if (degree >= 0) {
        const freq = (root / 2) * SCALE[Math.min(degree, SCALE.length - 1)];
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = freq;
        const length = beatSeconds(spec) * spec.noteLength;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.1 * spec.drive, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + length);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 900;
        osc.connect(lp).connect(g).connect(out);
        osc.start(t);
        osc.stop(t + length + 0.05);
      }
      if (hitSteps.has(index)) this.rhythmHit(t, out, spec.drive);
      step += 1;
    }, stepMs);
    return { stop: () => window.clearInterval(timer) };
  }

  /** One short percussive hit: a filtered noise burst with a fast decay. */
  private rhythmHit(t: number, out: AudioNode, drive: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16 * drive, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    src.connect(filter).connect(g).connect(out);
    src.start(t, Math.random() * 0.4);
    src.stop(t + 0.2);
  }

  stopAmbience(): void {
    this.pendingAmbience = undefined;
    this.ambience?.stop();
    this.ambience = undefined;
    this.ambienceKey = '';
  }

  /**
   * Plays the generated track for a biome and mode, crossfading from whatever is
   * already playing. If the track has not been rendered, the procedural ambience
   * keeps the room instead, so audio never goes silent just because a file is
   * absent. Boss rooms use the shared guardian theme.
   */
  playMusic(
    biome: BiomeId,
    mode: 'ambient' | 'battle' = 'ambient',
    boss = false,
    enraged = false
  ): void {
    const track = trackFor(biome, mode, boss, enraged);
    if (!track) {
      this.stopTrack();
      this.playAmbience(biome, mode === 'battle');
      return;
    }
    this.playTrack(track);
  }

  /** Stops generated music and any procedural ambience. */
  stopMusic(): void {
    this.trackRequest++;
    this.stopTrack();
    this.stopAmbience();
  }

  private playTrack(track: MusicTrack): void {
    if (!this.ctx) {
      // No gesture yet: remember the actual track (and ambience fallback) so
      // the first unlock plays the rendered track, boss identity included.
      this.pendingTrack = track;
      this.pendingAmbience = {
        biome: track.biome === 'boss' ? 'void' : track.biome,
        tense: track.mode === 'battle',
      };
      return;
    }
    if (this.track?.id === track.id) return;
    const request = ++this.trackRequest;
    const ctx = this.ctx;
    const play = (buffer: AudioBuffer): void => {
      // A newer request (or a stop) arrived while this one decoded; it wins.
      if (request !== this.trackRequest || this.track?.id === track.id) return;
      this.stopTrack();
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const fade = ctx.createGain();
      fade.gain.value = 0;
      fade.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.6);
      source.connect(fade).connect(this.music);
      source.start();
      this.ambience?.stop();
      this.ambience = undefined;
      this.ambienceKey = '';
      this.track = {
        id: track.id,
        stop: (fadeOut: boolean): void => {
          const t = ctx.currentTime;
          fade.gain.cancelScheduledValues(t);
          fade.gain.setValueAtTime(fade.gain.value, t);
          fade.gain.linearRampToValueAtTime(0, t + (fadeOut ? 1.2 : 0.01));
          try {
            source.stop(t + (fadeOut ? 1.25 : 0.02));
          } catch {
            // Already stopped; nothing to do.
          }
        },
      };
    };
    // A track may be shipped as OGG, MP3 or WAV, so try each in that order and
    // keep the first that decodes. The synth script writes WAV; Muse can export
    // either of the others.
    const urls = musicUrls(track.id);
    const cachedUrl = urls.find((url) => this.trackBuffers.has(url));
    if (cachedUrl) {
      play(this.trackBuffers.get(cachedUrl)!);
      return;
    }
    if (urls.every((url) => this.missingTracks.has(url))) {
      this.stopTrack();
      this.playAmbience(track.biome === 'boss' ? 'void' : track.biome, track.mode === 'battle');
      return;
    }
    void this.loadFirstTrack(urls).then((loaded) => {
      if (request !== this.trackRequest) return;
      if (!loaded) {
        for (const url of urls) this.missingTracks.add(url);
        this.stopTrack();
        this.playAmbience(track.biome === 'boss' ? 'void' : track.biome, track.mode === 'battle');
        return;
      }
      this.trackBuffers.set(loaded.url, loaded.buffer);
      // Cap retained decodes (each is a few MB of PCM): keep the current
      // track plus the two most recently stored.
      while (this.trackBuffers.size > 3) {
        const oldest = this.trackBuffers.keys().next().value;
        if (oldest === undefined || oldest === loaded.url) break;
        this.trackBuffers.delete(oldest);
      }
      play(loaded.buffer);
    });
  }

  /** Tries each candidate URL in order; the first that decodes wins. */
  private async loadFirstTrack(
    urls: readonly string[]
  ): Promise<{ url: string; buffer: AudioBuffer } | undefined> {
    for (const url of urls) {
      if (this.missingTracks.has(url)) continue;
      const buffer = await this.loadTrack(url);
      if (buffer) return { url, buffer };
      this.missingTracks.add(url);
    }
    return undefined;
  }

  /** Fetches and decodes one track; undefined when the file is absent or broken. */
  private async loadTrack(url: string): Promise<AudioBuffer | undefined> {
    const ctx = this.ctx;
    if (!ctx) return undefined;
    try {
      const response = await fetch(url, { cache: 'force-cache' });
      if (!response.ok) return undefined;
      const bytes = await response.arrayBuffer();
      return await ctx.decodeAudioData(bytes);
    } catch {
      return undefined;
    }
  }

  private stopTrack(): void {
    if (!this.track) return;
    this.track.stop(true);
    this.track = undefined;
  }
}
