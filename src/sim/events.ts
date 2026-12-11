/**
 * Events a world step emits. The view turns them into effects, the audio
 * layer into sounds and the UI into messages; the sim never depends on them.
 */
import type { AttackKind, HazardKind, InteractableKind, PickupKind } from './entities';
import type { RageMode } from './rage';

export type SimEvent =
  | {
      type: 'swing';
      x: number;
      y: number;
      angle: number;
      combo: number;
      weapon: 'sword' | 'spear' | 'greatsword';
    }
  | { type: 'weaponSwitch'; weapon: 'sword' | 'spear' | 'greatsword' }
  | {
      /** A duellist swinging a player-style weapon arc. */
      type: 'enemySlash';
      x: number;
      y: number;
      angle: number;
      combo: number;
      weapon: 'sword' | 'spear' | 'greatsword';
    }
  | { type: 'bombThrown'; x: number; y: number; owner: 'player' | 'enemy' }
  | {
      type: 'weaponArt';
      weapon: 'sword' | 'spear' | 'greatsword';
      x: number;
      y: number;
      radius: number;
      angle?: number;
      length?: number;
    }
  | { type: 'dash'; x: number; y: number; weapon: string }
  | { type: 'bolt'; x: number; y: number; angle: number }
  | {
      type: 'hit';
      x: number;
      y: number;
      amount: number;
      crit: boolean;
      target: 'enemy' | 'player';
      dot?: boolean;
    }
  | { type: 'shockwave'; x: number; y: number; radius: number; alert?: boolean }
  | { type: 'enemySpawned'; id: number; x: number; y: number }
  | { type: 'enemyWindup'; id: number; attack: AttackKind }
  | { type: 'enemyAttack'; id: number; attack: AttackKind; x: number; y: number; radius?: number }
  | { type: 'enemyDied'; id: number; x: number; y: number; boss: boolean; defId: string }
  | { type: 'playerHurt'; amount: number }
  | { type: 'playerDied' }
  | { type: 'soulAnchor'; x: number; y: number }
  | { type: 'potion'; healed: number }
  | { type: 'pickup'; kind: PickupKind; x: number; y: number; amount: number; defId?: string }
  | { type: 'levelUp'; level: number }
  | { type: 'resonance'; count: number; multiplier: number }
  | { type: 'resonanceBreak'; count: number }
  | { type: 'rage'; mode: RageMode; x: number; y: number }
  | { type: 'graze'; x: number; y: number }
  | { type: 'clutchGraze'; x: number; y: number }
  | { type: 'lootSurge'; x: number; y: number; kind: 'rich' | 'jackpot'; amount: number }
  | { type: 'objectiveComplete'; shards: number }
  | { type: 'flawlessRoom'; roomId: number; shards: number }
  | {
      type: 'equipment';
      name: string;
      rarity: 'common' | 'rare' | 'epic';
      slot: 'weapon' | 'armor' | 'trinket' | 'head' | 'cape';
      auto: boolean;
      /** Shards gained instead of carrying the relic (bag full, junk swap, or duplicate). */
      sold?: number;
      /** The sale was a duplicate of a bagged relic, not a bag-full sale. */
      duplicate?: boolean;
    }
  | {
      type: 'hazardBurst';
      kind: HazardKind;
      x: number;
      y: number;
      radius: number;
    }
  | { type: 'hazardHit'; kind: HazardKind; x: number; y: number }
  | { type: 'sanctuary'; kind: 'structure' | 'npc' | 'gate'; id: string }
  | { type: 'buildingExit'; id: string }
  | { type: 'blast'; x: number; y: number; radius: number }
  | { type: 'bombExploded'; x: number; y: number; radius: number }
  | { type: 'beam'; x: number; y: number; angle: number; length: number; width: number }
  | { type: 'blink'; x: number; y: number; toX: number; toY: number }
  | { type: 'hook'; x: number; y: number; toX: number; toY: number }
  | { type: 'roomLocked'; roomId: number; x: number; y: number }
  | { type: 'roomCleared'; roomId: number }
  /** A lever opened a sealed vault; the view rebuilds the floor to show it. */
  | { type: 'secretOpened'; roomId: number }
  | {
      type: 'actionDenied';
      action: 'dash' | 'bolt' | 'bomb' | 'trap' | 'potion' | 'manaPotion' | 'art';
    }
  | { type: 'bossIntro'; name: string; x: number; y: number }
  | { type: 'bossPhase'; phase: number; x: number; y: number; dialogue?: string }
  | { type: 'fragmentFound'; fragmentId: string }
  | { type: 'interact'; kind: InteractableKind; x: number; y: number }
  | { type: 'shop'; targetId: number }
  | { type: 'manaPotion'; restored: number }
  | { type: 'notice'; text: string }
  | { type: 'floorExit' }
  | { type: 'victory' }
  | { type: 'shake'; strength: number };
