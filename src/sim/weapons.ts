/**
 * Melee weapons. Each one is a small combat stance: its own combo table,
 * reach/arc, movement commitment and swing effect. The sword is the baseline,
 * the spear trades width for reach and speed, the greatsword trades speed for
 * a wide, heavy finisher that always shockwaves.
 */
export type WeaponId = 'sword' | 'spear' | 'greatsword';

export interface WeaponStep {
  /** Multiplier on melee damage. */
  damage: number;
  reach: number;
  /** Half-angle of the hit arc, radians. */
  halfArc: number;
  knockback: number;
  /** Base duration before attack speed. */
  duration: number;
  /** Forward lunge impulse applied at swing start; spears travel, greatswords plant. */
  lunge: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  blurb: string;
  /** How the swing is drawn: crescent, thrust line or wide crescent. */
  style: 'arc' | 'thrust' | 'wide';
  steps: readonly WeaponStep[];
  /** Movement multiplier while swinging: heavy weapons root you more. */
  moveFactor: number;
  /** The last step always emits a shockwave, even without the upgrade. */
  finisherShockwave: boolean;
  /** Attack sheet playback speed; slower weapons read as heavier. */
  animationFps: number;
}

export const WEAPONS: readonly WeaponDef[] = [
  {
    id: 'sword',
    name: 'Sword',
    blurb: 'Three balanced cuts. The finisher sweeps wide.',
    style: 'arc',
    steps: [
      { damage: 1, reach: 60, halfArc: 1.0, knockback: 150, duration: 0.3, lunge: 90 },
      { damage: 1.15, reach: 62, halfArc: 1.0, knockback: 170, duration: 0.3, lunge: 100 },
      { damage: 1.8, reach: 71, halfArc: 1.45, knockback: 340, duration: 0.4, lunge: 160 },
    ],
    moveFactor: 0.4,
    finisherShockwave: false,
    animationFps: 13,
  },
  {
    id: 'spear',
    name: 'Spear',
    blurb: 'Two long, narrow thrusts. Hits harder at max reach and keeps you mobile.',
    style: 'thrust',
    steps: [
      { damage: 0.9, reach: 86, halfArc: 0.34, knockback: 120, duration: 0.24, lunge: 240 },
      { damage: 1.5, reach: 102, halfArc: 0.38, knockback: 230, duration: 0.34, lunge: 300 },
    ],
    moveFactor: 0.68,
    finisherShockwave: false,
    animationFps: 18,
  },
  {
    id: 'greatsword',
    name: 'Long Sword',
    blurb: 'Two wide, slow arcs. The finisher always shockwaves, but you barely move.',
    style: 'wide',
    steps: [
      { damage: 1.35, reach: 75, halfArc: 1.35, knockback: 240, duration: 0.42, lunge: 50 },
      { damage: 2.25, reach: 86, halfArc: 1.7, knockback: 420, duration: 0.54, lunge: 40 },
    ],
    moveFactor: 0.24,
    finisherShockwave: true,
    animationFps: 9,
  },
];

/**
 * Stance-art impact feel. The 7s-cooldown art is the heaviest single moment
 * in the kit, so it must freeze at least as hard as a finisher swing
 * (0.07s): sword/spear match a hard swing, the greatsword quake beats it.
 * Shake strengths preserve the long-standing 9/5 split.
 */
export interface WeaponArtImpact {
  hitstop: number;
  shake: number;
}

/** Per-swing impact feel by weapon weight; sword landed-on-one preserves the old flat values. */
const SWING_WEIGHTS: Record<WeaponId, number> = { sword: 1, spear: 0.8, greatsword: 1.4 };

/** Hitstop/shake for a landed swing: heavier weapons and multi-body hits land harder, capped. */
export function swingImpact(
  weapon: WeaponId,
  finisher: boolean,
  landed: number
): { hitstop: number; shake: number } {
  const w = SWING_WEIGHTS[weapon] ?? 1;
  const extra = Math.max(0, landed - 1);
  return {
    hitstop: Math.min(0.12, (finisher ? 0.07 : 0.035) * w + 0.01 * extra),
    shake: Math.min(9, Math.round((finisher ? 5 : 2) * w) + extra),
  };
}

export const WEAPON_ART_IMPACT: Record<WeaponId, WeaponArtImpact> = {
  sword: { hitstop: 0.07, shake: 5 },
  spear: { hitstop: 0.07, shake: 5 },
  greatsword: { hitstop: 0.09, shake: 9 },
};

const BY_ID = new Map(WEAPONS.map((weapon) => [weapon.id, weapon]));

export function weaponDef(id: string): WeaponDef {
  return BY_ID.get(id as WeaponId) ?? WEAPONS[0];
}

export function isWeaponId(id: unknown): id is WeaponId {
  return typeof id === 'string' && BY_ID.has(id as WeaponId);
}
