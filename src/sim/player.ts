/**
 * Player controller: movement, the three-hit combo, dash, bolt and potion.
 */
import { angleBetween, inArc, rollDamage, type Arena } from './combat';
import type { InputFrame, Player } from './entities';
import { hasLineOfSight, moveAndCollide } from './physics';
import { NO_STATUS, applyStatus, moveScale } from './status';
import { cycleRage, normalizeRage, rageAttackScale, rageDamageScale } from './rage';
import { applyAspect } from './aspects';
import { applyEquipment, emptyEquipment, type EquipmentSlots } from './equipment';
import { computeStats } from './upgrades';
import { ENGAGEMENT_TUNING } from './tuning';
import { WEAPON_ART_IMPACT, WEAPONS, weaponDef, swingImpact, type WeaponId } from './weapons';

export { swingImpact, weaponDef };

/** Fraction of a swing at which its hit lands. */
const SWING_ACTIVE_AT = 0.38;
const COMBO_GRACE = 0.4;
/** How long a strike pressed during a swing or dash stays queued. */
const ATTACK_BUFFER = 0.18;
const BOLT_BUFFER = 0.18;
const DASH_BUFFER = 0.18;
const DASH_TIME = 0.17;
const DASH_SPEED = 560;
const DASH_IFRAMES = 0.24;
const BOLT_SPEED = 560;
const BOLT_COOLDOWN = 0.3;
const BOLT_SPREAD = 0.2;
const POTION_HEAL = 0.45;
/** Fraction of max mana a mana flask restores. */
const MANA_POTION_RESTORE = 0.6;
const SHOCKWAVE_RADIUS = 90;
/** Extra reach beyond the bodies for a dash to count as a near miss (tunable). */
const GRAZE_REACH = ENGAGEMENT_TUNING.grazeReach;

export function createPlayer(x: number, y: number): Player {
  const stats = computeStats({});
  return {
    x,
    y,
    radius: 11,
    aim: 0,
    action: 'idle',
    health: stats.maxHealth,
    mana: stats.maxMana,
    stats,
    upgrades: {},
    weapon: 'sword',
    bombs: 2,
    traps: 1,
    artCooldown: 0,
    equipment: emptyEquipment(),
    inventory: [],
    nextEquipmentId: 1,
    level: 1,
    xp: 0,
    shards: 0,
    potions: 2,
    manaPotions: 1,
    dashCharges: stats.dashCharges,
    combo: 0,
    swingTime: -1,
    swingDuration: 0,
    swingHitDone: false,
    comboWindow: 0,
    attackBuffer: 0,
    boltBuffer: 0,
    dashBuffer: 0,
    artBuffer: 0,
    potionBuffer: 0,
    manaPotionBuffer: 0,
    dashTime: 0,
    dashDirX: 1,
    dashDirY: 0,
    dashHits: [],
    dashGrazes: [],
    resonance: 0,
    resonanceTime: 0,
    boltCooldown: 0,
    stagger: 0,
    invulnerable: 0,
    guardTime: 0,
    soulTime: 0,
    knockX: 0,
    knockY: 0,
    hurtFlash: 0,
    clutchUsed: false,
    status: NO_STATUS,
    rage: 'none',
  };
}

/**
 * Recomputes stats after an upgrade, stance or equip change. Health and
 * mana preserve their fraction of the old maximum (a zero-damage stance
 * visit cannot tax the walker, and a dance can never raise the fraction),
 * dash charges stay clamp-only, and consumable counts clamp to their caps.
 */
export function refreshStats(player: Player, equipped?: EquipmentSlots): void {
  const after = applyAspect(
    applyEquipment(computeStats(player.upgrades), equipped ?? player.equipment, player.weapon),
    player.aspect
  );
  const scalePool = (cur: number, beforeMax: number, afterMax: number): number =>
    beforeMax > 0 ? Math.min(afterMax, (cur * afterMax) / beforeMax) : Math.min(afterMax, cur);
  player.health = scalePool(
    player.health,
    player.stats?.maxHealth ?? after.maxHealth,
    after.maxHealth
  );
  player.mana = scalePool(player.mana, player.stats?.maxMana ?? after.maxMana, after.maxMana);
  player.dashCharges = Math.min(after.dashCharges, player.dashCharges);
  player.potions = Math.min(after.maxPotions, player.potions);
  player.manaPotions = Math.min(after.maxManaFlask, player.manaPotions);
  player.stats = after;
}

export function updatePlayer(arena: Arena, input: InputFrame, dt: number): void {
  const p = arena.player;
  if (p.action === 'dead') return;
  const s = p.stats;

  p.invulnerable = Math.max(0, p.invulnerable - dt);
  p.stagger = Math.max(0, p.stagger - dt);
  p.hurtFlash = Math.max(0, p.hurtFlash - dt);
  p.boltCooldown = Math.max(0, p.boltCooldown - dt);
  p.artCooldown = Math.max(0, p.artCooldown - dt);
  p.comboWindow = Math.max(0, p.comboWindow - dt);
  // Hold the buffer while a swing resolves. The greatsword's arcs last
  // 0.42-0.54s, so a tap early in the swing must survive longer than the
  // 0.18s window instead of being dropped before the swing ends.
  if (p.swingTime < 0 && p.dashTime <= 0 && p.stagger <= 0 && (p.guardTime ?? 0) <= 0)
    p.attackBuffer = Math.max(0, p.attackBuffer - dt);
  p.boltDeniedCd = Math.max(0, (p.boltDeniedCd ?? 0) - dt);
  // A bolt pressed during a dash waits for the dash to finish, just like a
  // strike; hold the buffer for the committed move instead of dropping it.
  p.guardTime = Math.max(0, (p.guardTime ?? 0) - dt);
  p.soulTime = Math.max(0, (p.soulTime ?? 0) - dt);
  if (p.dashTime <= 0 && p.boltCooldown <= 0 && p.stagger <= 0 && (p.guardTime ?? 0) <= 0)
    p.boltBuffer = Math.max(0, p.boltBuffer - dt);
  if (p.dashTime <= 0 && p.stagger <= 0) p.dashBuffer = Math.max(0, p.dashBuffer - dt);
  if (p.dashTime <= 0 && (p.guardTime ?? 0) <= 0 && p.stagger <= 0)
    p.artBuffer = Math.max(0, (p.artBuffer ?? 0) - dt);
  if (p.dashTime <= 0 && p.swingTime < 0 && (p.guardTime ?? 0) <= 0 && p.stagger <= 0) {
    p.potionBuffer = Math.max(0, (p.potionBuffer ?? 0) - dt);
    p.manaPotionBuffer = Math.max(0, (p.manaPotionBuffer ?? 0) - dt);
  }
  p.resonanceTime = Math.max(0, p.resonanceTime - dt);
  if (p.resonanceTime === 0) p.resonance = 0;
  p.mana = Math.min(s.maxMana, p.mana + s.manaRegen * dt);
  if (p.dashCharges < s.dashCharges)
    p.dashCharges = Math.min(s.dashCharges, p.dashCharges + dt / s.dashRecharge);
  p.aim = angleBetween(p.x, p.y, input.aimX, input.aimY);
  // One key walks none -> frenzy -> berserker -> none. Announce the new stance so the view and
  // audio can mark a commitment that is easy to miss in the middle of a fight.
  if (input.rage && p.stagger > 0) p.pendingRage = true;
  else if ((input.rage || p.pendingRage) && p.stagger <= 0) {
    p.pendingRage = false;
    p.rage = cycleRage(normalizeRage(p.rage));
    arena.emit({ type: 'rage', mode: p.rage, x: p.x, y: p.y });
  }

  let moveX = input.moveX;
  let moveY = input.moveY;
  const len = Math.hypot(moveX, moveY);
  // Analog magnitude survives normalization: a partial tilt walks partially.
  const moveMag = Math.min(1, len);
  if (len > 1e-6) {
    moveX /= len;
    moveY /= len;
  }

  // Staggered walkers can only stumble: no swings, bolts, arts or dashes
  // until they find their feet, and movement drags at under half speed.
  const staggered = p.stagger > 0;
  const weaponTap = input.weapon >= 0 && input.weapon < WEAPONS.length ? input.weapon : undefined;
  if (staggered) {
    // Taps during stagger record into pendings and fire on recovery.
    if (weaponTap !== undefined) p.pendingWeapon = weaponTap;
    if (input.bomb) {
      if (p.bombs <= 0) arena.emit({ type: 'actionDenied', action: 'bomb' });
      else p.pendingBomb = true;
    }
    if (input.trap) {
      if (p.traps <= 0) arena.emit({ type: 'actionDenied', action: 'trap' });
      else p.pendingTrap = true;
    }
  } else {
    const switchTo = weaponTap ?? p.pendingWeapon;
    if (switchTo !== undefined) switchWeapon(arena, switchTo);
    p.pendingWeapon = undefined;
    if (input.bomb || p.pendingBomb) {
      p.pendingBomb = false;
      throwBomb(arena);
    }
    if (input.trap || p.pendingTrap) {
      p.pendingTrap = false;
      placeTrap(arena);
    }
  }
  // Art and flasks pressed mid-dash are queued below, not fired inside the
  // i-frames; outside a dash they fire immediately (see the queued block).
  if (input.dash) {
    if (p.dashTime > 0) {
      if (p.dashCharges >= 1) p.dashBuffer = DASH_BUFFER;
      else if (p.dashCharges + (p.dashTime + DASH_BUFFER) / s.dashRecharge >= 1)
        p.dashBuffer = DASH_BUFFER;
    } else if (!staggered && p.dashCharges >= 1) {
      arena.run.stats.onboarding |= 4;
      startDash(arena, len > 1e-6 ? moveX : Math.cos(p.aim), len > 1e-6 ? moveY : Math.sin(p.aim));
    } else if (staggered) {
      // Hold only when a charge lands inside the held window; else buzz.
      if (p.dashCharges + (p.stagger + DASH_BUFFER) / s.dashRecharge >= 1)
        p.dashBuffer = DASH_BUFFER;
      else arena.emit({ type: 'actionDenied', action: 'dash' });
    } else if (p.dashCharges + DASH_BUFFER / s.dashRecharge >= 1) {
      // A charge that refills inside the buffer window is not a miss: hold the press for it.
      p.dashBuffer = DASH_BUFFER;
    } else if (!staggered) {
      arena.emit({ type: 'actionDenied', action: 'dash' });
    }
  }

  if (p.dashTime > 0) {
    // Strikes, bolts, arts and flasks pressed mid-dash wait for the dash to
    // finish instead of being swallowed by it (or firing inside i-frames).
    if (input.attack) p.attackBuffer = ATTACK_BUFFER;
    if (input.bolt) p.boltBuffer = BOLT_BUFFER;
    if (input.art) {
      if ((p.artBuffer ?? 0) <= 0) p.artWeapon = p.weapon;
      p.artBuffer = ATTACK_BUFFER;
    }
    if (input.potion) p.potionBuffer = ATTACK_BUFFER;
    if (input.manaPotion) p.manaPotionBuffer = ATTACK_BUFFER;
    updateDash(arena, dt);
    return;
  }

  // A chained dash queued during the previous dash starts first; arts and
  // flasks queued beside it wait for that dash too.
  if (p.dashBuffer > 0 && !staggered) {
    if (p.dashCharges >= 1) {
      p.dashBuffer = 0;
      arena.run.stats.onboarding |= 4;
      startDash(arena, len > 1e-6 ? moveX : Math.cos(p.aim), len > 1e-6 ? moveY : Math.sin(p.aim));
      // Co-taps on the chaining frame queue exactly like a fresh dash's.
      if (input.attack) p.attackBuffer = ATTACK_BUFFER;
      if (input.bolt) p.boltBuffer = BOLT_BUFFER;
      if (input.art) {
        if ((p.artBuffer ?? 0) <= 0) p.artWeapon = p.weapon;
        p.artBuffer = ATTACK_BUFFER;
      }
      if (input.potion) p.potionBuffer = ATTACK_BUFFER;
      if (input.manaPotion) p.manaPotionBuffer = ATTACK_BUFFER;
      updateDash(arena, dt);
      return;
    }
  }

  // Arts fire the frame the walker is grounded and unguarded; a tap during
  // stagger buffers instead of vanishing. Flasks execute after updateSwing
  // below so a heal queued beside an attack lands at the chain frame.
  if (staggered) {
    if (input.art) {
      if (p.artCooldown > p.stagger + ATTACK_BUFFER)
        arena.emit({ type: 'actionDenied', action: 'art' });
      else {
        if ((p.artBuffer ?? 0) <= 0) p.artWeapon = p.weapon;
        p.artBuffer = ATTACK_BUFFER;
      }
    }
  } else if (input.art || (p.artBuffer ?? 0) > 0) {
    if ((p.guardTime ?? 0) > 0) {
      if (p.artCooldown > (p.guardTime ?? 0)) {
        // Denial is mathematically certain at guard end: buzz now, not later.
        p.artBuffer = 0;
        p.artWeapon = undefined;
        arena.emit({ type: 'actionDenied', action: 'art' });
      } else {
        if ((p.artBuffer ?? 0) <= 0) p.artWeapon = p.weapon;
        p.artBuffer = ATTACK_BUFFER;
      }
    } else if (p.artCooldown > 0 && p.artCooldown <= ATTACK_BUFFER) {
      // Expiry falls inside the buffer window: hold the tap, do not buzz.
      if ((p.artBuffer ?? 0) <= 0) p.artWeapon = p.weapon;
      p.artBuffer = ATTACK_BUFFER;
    } else {
      p.artBuffer = 0;
      useWeaponArt(arena);
    }
  }

  if (input.bolt && staggered) {
    const funded =
      p.mana + s.manaRegen * (p.stagger + BOLT_BUFFER) >= s.boltCost || (p.manaPotions ?? 0) > 0;
    if (p.boltCooldown > p.stagger + BOLT_BUFFER || !funded) {
      if ((p.boltDeniedCd ?? 0) <= 0) {
        p.boltDeniedCd = 0.25;
        arena.emit({ type: 'actionDenied', action: 'bolt' });
      }
    } else p.boltBuffer = BOLT_BUFFER;
  }
  if ((input.bolt || p.boltBuffer > 0) && !staggered) {
    const boltTapped = input.bolt || p.boltBuffer > 0;
    const allSpawnsSolid = (): boolean => {
      for (let i = 0; i < s.boltCount; i++) {
        const offset = (i - (s.boltCount - 1) / 2) * BOLT_SPREAD;
        const angle = p.aim + offset;
        if (!arena.grid.isSolidAtPixel(p.x + Math.cos(angle) * 14, p.y + Math.sin(angle) * 14))
          return false;
      }
      return s.boltCount > 0;
    };
    if ((p.guardTime ?? 0) > 0) {
      p.boltBuffer = BOLT_BUFFER;
    } else if (p.boltCooldown <= 0 && p.mana >= s.boltCost && allSpawnsSolid()) {
      if (boltTapped && (p.boltDeniedCd ?? 0) <= 0) {
        p.boltDeniedCd = 0.25;
        arena.emit({ type: 'actionDenied', action: 'bolt' });
      }
      p.boltBuffer = 0;
    } else if (fireBolt(arena)) {
      p.boltBuffer = 0;
    } else if (input.manaPotion || (p.manaPotionBuffer ?? 0) > 0) {
      // A mana flask queued behind this bolt funds it: hold the tap silently.
      p.boltBuffer = BOLT_BUFFER;
    } else if (p.boltCooldown <= 0 && p.mana + s.manaRegen * BOLT_BUFFER >= s.boltCost) {
      // A cast the regen funds inside the buffer window is not a miss: hold.
      p.boltBuffer = BOLT_BUFFER;
    } else if (p.boltCooldown <= 0) {
      // Mana-denied: buzz once (throttled) and clear the tap.
      if (boltTapped && (p.boltDeniedCd ?? 0) <= 0) {
        p.boltDeniedCd = 0.25;
        arena.emit({ type: 'actionDenied', action: 'bolt' });
      }
      p.boltBuffer = 0;
    } else {
      // On cooldown: keep the tap so it casts on expiry instead of vanishing.
      p.boltBuffer = BOLT_BUFFER;
    }
  }
  if (input.attack) {
    if (!staggered && p.swingTime < 0 && (p.guardTime ?? 0) <= 0 && (p.artBuffer ?? 0) <= 0) {
      arena.run.stats.onboarding |= 1;
      startSwing(arena);
      p.attackBuffer = 0;
    } else {
      // Queue the press: holding works, but a deliberate tap during the
      // current swing should not be lost either.
      p.attackBuffer = ATTACK_BUFFER;
    }
  }
  if (p.swingTime >= 0) updateSwing(arena, dt);
  // Flasks fire at the swing boundary, before a buffered attack chains:
  // heal-or-hit stays a choice, but the heal is not starved a full swing.
  if (staggered) {
    // Certainly-denied flask taps buzz now, not on the recovery frame: mana
    // only regens during stagger, and a burn-free full-health walker cannot
    // be hurt inside the hurt i-frames (wave54; cache caveat stands).
    if (input.potion) {
      if (p.health >= p.stats.maxHealth && (p.status?.burn ?? 0) <= 0)
        arena.emit({ type: 'actionDenied', action: 'potion' });
      else p.potionBuffer = ATTACK_BUFFER;
    }
    if (input.manaPotion) {
      if (p.mana >= p.stats.maxMana) arena.emit({ type: 'actionDenied', action: 'manaPotion' });
      else p.manaPotionBuffer = ATTACK_BUFFER;
    }
  } else {
    const guarding = (p.guardTime ?? 0) > 0;
    if (input.potion || (p.potionBuffer ?? 0) > 0) {
      if (guarding || p.swingTime >= 0) p.potionBuffer = ATTACK_BUFFER;
      else {
        p.potionBuffer = 0;
        drinkPotion(arena);
      }
    }
    if (input.manaPotion || (p.manaPotionBuffer ?? 0) > 0) {
      if (guarding || p.swingTime >= 0) p.manaPotionBuffer = ATTACK_BUFFER;
      else {
        p.manaPotionBuffer = 0;
        drinkManaPotion(arena);
      }
    }
  }
  if (
    p.swingTime < 0 &&
    p.attackBuffer > 0 &&
    !staggered &&
    (p.guardTime ?? 0) <= 0 &&
    (p.artBuffer ?? 0) <= 0
  ) {
    p.attackBuffer = 0;
    arena.run.stats.onboarding |= 1;
    startSwing(arena);
  }

  const slow =
    (p.swingTime >= 0 ? weaponDef(p.weapon).moveFactor : 1) *
    (staggered ? 0.45 : 1) *
    moveScale(p.status ?? NO_STATUS);
  const speed = s.moveSpeed * slow * moveMag;
  moveAndCollide(arena.grid, p, (moveX * speed + p.knockX) * dt, (moveY * speed + p.knockY) * dt);
  const decay = Math.exp(-12 * dt);
  p.knockX *= decay;
  p.knockY *= decay;
  if (p.swingTime >= 0) p.action = 'attack';
  else p.action = len > 1e-6 ? 'move' : 'idle';
}

function drinkPotion(arena: Arena): void {
  const p = arena.player;
  if (p.potions <= 0 || p.health >= p.stats.maxHealth) {
    arena.emit({ type: 'actionDenied', action: 'potion' });
    return;
  }
  // The field manual only ticks once the flask is actually drunk.
  arena.run.stats.onboarding |= 8;
  const healed = Math.min(
    p.stats.maxHealth - p.health,
    Math.round(p.stats.maxHealth * POTION_HEAL)
  );
  p.potions--;
  p.health += healed;
  if (p.health > p.stats.maxHealth * ENGAGEMENT_TUNING.clutchThreshold) p.clutchUsed = false;
  arena.emit({ type: 'potion', healed });
}

function drinkManaPotion(arena: Arena): void {
  const p = arena.player;
  if (p.manaPotions <= 0 || p.mana >= p.stats.maxMana) {
    arena.emit({ type: 'actionDenied', action: 'manaPotion' });
    return;
  }
  const restored = Math.min(
    p.stats.maxMana - p.mana,
    Math.round(p.stats.maxMana * MANA_POTION_RESTORE)
  );
  p.manaPotions--;
  p.mana += restored;
  arena.emit({ type: 'manaPotion', restored });
}

function startDash(arena: Arena, dirX: number, dirY: number): void {
  const p = arena.player;
  p.dashCharges -= 1;
  p.dashTime = DASH_TIME;
  p.dashDirX = dirX;
  p.dashDirY = dirY;
  p.dashRage = rageDamageScale(p.rage ?? 'none');
  p.dashKnockScale = p.rage === 'berserker' ? 1.5 : 1;
  p.dashMelee = p.stats.meleeDamage;
  p.dashCritChance = p.stats.critChance;
  p.dashCritMultiplier = p.stats.critMultiplier;
  p.dashDistanceFactor = p.stats.dashDistance;
  p.dashHits = [];
  p.dashGrazes = [];
  p.invulnerable = Math.max(p.invulnerable, DASH_IFRAMES);
  p.guardTime = Math.max(p.guardTime ?? 0, DASH_IFRAMES);
  // Dashing cancels a swing; the combo stays alive for a dash-then-strike —
  // but only when a swing was actually cancelled or grace was already open.
  // A dash from idle must not turn the opener into step two.
  const continueCombo = p.swingTime >= 0 || p.comboWindow > 0;
  p.swingTime = -1;
  if (continueCombo) p.comboWindow = Math.max(p.comboWindow, COMBO_GRACE);
  p.action = 'dash';
  arena.emit({ type: 'dash', x: p.x, y: p.y, weapon: p.weapon });
}

function updateDash(arena: Arena, dt: number): void {
  const p = arena.player;
  p.dashTime -= dt;
  p.action = 'dash';
  // The Long Stride upgrade widens the same short dash instead of lengthening
  // its i-frames: the walker covers more ground in the same committed time.
  // A frozen or mudded walker dashes at their slowed rate, like enemy lunges.
  const speed =
    DASH_SPEED * (p.dashDistanceFactor ?? p.stats.dashDistance) * moveScale(p.status ?? NO_STATUS);
  const fromX = p.x;
  const fromY = p.y;
  moveAndCollide(arena.grid, p, p.dashDirX * speed * dt, p.dashDirY * speed * dt);
  // Knock sheds during the dash at the grounded rate instead of banking.
  const knockDecay = Math.exp(-12 * dt);
  p.knockX *= knockDecay;
  p.knockY *= knockDecay;
  arena.hitHazards(p.x, p.y, p.radius + 10, (p.dashMelee ?? p.stats.meleeDamage) * 0.35);
  for (const enemy of arena.enemies) {
    if (enemy.state === 'spawning' || enemy.state === 'dying') continue;
    const touch = enemy.radius + p.radius;
    // Test the whole travelled segment, not just the frame endpoint: at
    // Long Stride speeds an enemy can pass through the lane mid-frame.
    const laneDist = segmentDistance(enemy.x, enemy.y, fromX, fromY, p.x, p.y);
    if (
      p.stats.dashStrike &&
      !p.dashHits.includes(enemy.id) &&
      laneDist <= touch + 6 &&
      (hasLineOfSight(arena.grid, fromX, fromY, enemy.x, enemy.y) ||
        hasLineOfSight(arena.grid, p.x, p.y, enemy.x, enemy.y))
    ) {
      p.dashHits.push(enemy.id);
      const hit = rollDamage(
        arena.rng,
        (p.dashMelee ?? p.stats.meleeDamage) * 0.8,
        p.dashCritChance ?? p.stats.critChance,
        p.dashCritMultiplier ?? p.stats.critMultiplier
      );
      arena.damageEnemy(
        enemy,
        hit.amount,
        'dash',
        hit.crit,
        120,
        false,
        p.dashDirX,
        p.dashDirY,
        p.dashRage,
        p.dashKnockScale
      );
      continue;
    }
    // Slipping past a body without striking it is a near miss worth rewarding.
    if (
      laneDist > touch + GRAZE_REACH ||
      p.dashGrazes.includes(enemy.id) ||
      p.dashHits.includes(enemy.id)
    )
      continue;
    p.dashGrazes.push(enemy.id);
    arena.graze(enemy.x, enemy.y);
  }
}

function fireBolt(arena: Arena): boolean {
  const p = arena.player;
  const s = p.stats;
  if (p.boltCooldown > 0 || p.mana < s.boltCost) return false;
  // A denied cast must not satisfy the field manual's bolt step.
  arena.run.stats.onboarding |= 2;
  p.mana -= s.boltCost;
  p.boltCooldown = BOLT_COOLDOWN;
  for (let i = 0; i < s.boltCount; i++) {
    const offset = (i - (s.boltCount - 1) / 2) * BOLT_SPREAD;
    const angle = p.aim + offset;
    arena.spawnProjectile({
      owner: 'player',
      x: p.x + Math.cos(angle) * 14,
      y: p.y + Math.sin(angle) * 14,
      vx: Math.cos(angle) * BOLT_SPEED,
      vy: Math.sin(angle) * BOLT_SPEED,
      radius: 6,
      damage: s.boltDamage,
      life: 0.85,
      pierce: s.boltPierce,
      rageScale: rageDamageScale(p.rage ?? 'none'),
      critChance: s.critChance,
      critMultiplier: s.critMultiplier,
    });
  }
  arena.emit({ type: 'bolt', x: p.x, y: p.y, angle: p.aim });
  return true;
}

/** Switches stance; a switch cancels the current swing but keeps the flow meter. */
function switchWeapon(arena: Arena, index: number): void {
  const p = arena.player;
  const next = WEAPONS[index].id;
  if (next === p.weapon) return;
  p.weapon = next;
  p.swingTime = -1;
  p.combo = 0;
  p.comboWindow = 0;
  // A stance switch can light up or darken a weapon-locked relic.
  refreshStats(p);
  arena.emit({ type: 'weaponSwitch', weapon: next });
}

/** Player-thrown bomb: arcs toward the aim, fuses, hurts both sides. */
function throwBomb(arena: Arena): void {
  const p = arena.player;
  if (p.bombs <= 0) {
    arena.emit({ type: 'actionDenied', action: 'bomb' });
    return;
  }
  const spawnX = p.x + Math.cos(p.aim) * 16;
  const spawnY = p.y + Math.sin(p.aim) * 16;
  // A spawn buried in a wall can never travel out; deny like the bolt (wave 52).
  if (arena.grid.isSolidAtPixel(spawnX, spawnY)) {
    arena.emit({ type: 'actionDenied', action: 'bomb' });
    return;
  }
  p.bombs--;
  const speed = 400;
  arena.spawnBomb(
    p.x + Math.cos(p.aim) * 16,
    p.y + Math.sin(p.aim) * 16,
    Math.cos(p.aim) * speed,
    Math.sin(p.aim) * speed,
    'player',
    62,
    1.25
  );
}

/** Drops a trap just ahead of the player. It arms quickly and ignores sides. */
function placeTrap(arena: Arena): void {
  const p = arena.player;
  if (p.traps <= 0) {
    arena.emit({ type: 'actionDenied', action: 'trap' });
    return;
  }
  const tx = p.x + Math.cos(p.aim) * 22;
  const ty = p.y + Math.sin(p.aim) * 22;
  // A trap buried in a wall is charged for nothing and bursts through tiles.
  if (arena.grid.isSolidAtPixel(tx, ty)) {
    arena.emit({ type: 'actionDenied', action: 'trap' });
    return;
  }
  p.traps--;
  arena.placePlayerTrap(tx, ty);
  arena.emit({ type: 'notice', text: 'Trap armed' });
}

/** Stance art on a cooldown: sword nova, spear pierce, greatsword quake. */
export const WEAPON_ART_COOLDOWN: Record<WeaponId, number> = { sword: 5, spear: 7, greatsword: 9 };

function useWeaponArt(arena: Arena): void {
  const p = arena.player;
  if (p.artCooldown > 0) {
    arena.emit({ type: 'actionDenied', action: 'art' });
    return;
  }
  const artWeapon = p.artWeapon ?? p.weapon;
  p.artWeapon = undefined;
  const weapon = weaponDef(artWeapon);
  let landed = 0;
  let struck = 0;
  p.artCooldown = WEAPON_ART_COOLDOWN[weapon.id];
  p.swingTime = -1;
  p.combo = 0;
  p.comboWindow = 0;

  if (weapon.id === 'spear') {
    const dx = Math.cos(p.aim);
    const dy = Math.sin(p.aim);
    const ox = p.x;
    const oy = p.y;
    const travel = 150 * moveScale(p.status ?? NO_STATUS);
    const ex = ox + dx * travel;
    const ey = oy + dy * travel;
    for (const enemy of arena.enemies) {
      if (enemy.state === 'dying' || enemy.state === 'spawning') continue;
      if (segmentDistance(enemy.x, enemy.y, ox, oy, ex, ey) > enemy.radius + 26) continue;
      if (!hasLineOfSight(arena.grid, ox, oy, enemy.x, enemy.y)) continue;
      const hit = rollDamage(
        arena.rng,
        p.stats.meleeDamage * 1.85 * spearTipScale(Math.hypot(enemy.x - ox, enemy.y - oy), travel),
        p.stats.critChance,
        p.stats.critMultiplier
      );
      if (arena.damageEnemy(enemy, hit.amount, 'melee', hit.crit, 300, false, dx, dy) > 0) landed++;
      if (p.aspect === 'ember' && enemy.health > 0)
        enemy.status = applyStatus(enemy.status ?? NO_STATUS, 'burn', 2);
    }
    struck += arena.hitHazards((ox + ex) / 2, (oy + ey) / 2, 62, p.stats.meleeDamage * 1.5);
    moveAndCollide(arena.grid, p, dx * travel, dy * travel);
    // The pierce travels into the pack; grant the same i-frames as a dash —
    // but only when the walker actually travelled. A wall-hugging art that
    // moves under a body's width is a stationary attack, not an evasion.
    if (Math.hypot(p.x - ox, p.y - oy) >= 12) {
      p.invulnerable = Math.max(p.invulnerable, DASH_IFRAMES);
      p.guardTime = Math.max(p.guardTime ?? 0, DASH_IFRAMES);
    }
    arena.emit({
      type: 'weaponArt',
      weapon: 'spear',
      x: ox,
      y: oy,
      radius: 34,
      angle: p.aim,
      length: travel,
    });
  } else {
    const heavy = weapon.id === 'greatsword';
    const radius = heavy ? 165 : 120;
    const power = heavy ? 1.75 : 1.35;
    for (const enemy of arena.enemies) {
      if (enemy.state === 'dying' || enemy.state === 'spawning') continue;
      if (Math.hypot(enemy.x - p.x, enemy.y - p.y) > radius + enemy.radius) continue;
      if (!hasLineOfSight(arena.grid, p.x, p.y, enemy.x, enemy.y)) continue;
      const hit = rollDamage(
        arena.rng,
        p.stats.meleeDamage * power,
        p.stats.critChance,
        p.stats.critMultiplier
      );
      if (arena.damageEnemy(enemy, hit.amount, 'melee', hit.crit, heavy ? 620 : 420) > 0) landed++;
      if (p.aspect === 'ember' && enemy.health > 0)
        enemy.status = applyStatus(enemy.status ?? NO_STATUS, 'burn', 2);
    }
    struck += arena.hitHazards(p.x, p.y, radius, p.stats.meleeDamage * power);
    arena.emit({
      type: 'weaponArt',
      weapon: weapon.id,
      x: p.x,
      y: p.y,
      radius,
    });
  }
  const impact = WEAPON_ART_IMPACT[weapon.id];
  if (landed > 0 || struck > 0) {
    arena.hitstop(impact.hitstop);
    arena.emit({ type: 'shake', strength: impact.shake });
  }
  arena.emit({ type: 'notice', text: `${weapon.name} art` });
}

function segmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

/** Graded spear spacing reward: 0.85 at the haft rising to 1.2 at the tip. */
export function spearTipScale(dist: number, reach: number): number {
  return 0.85 + 0.35 * Math.min(1, Math.max(0, reach > 0 ? dist / reach : 0));
}

function startSwing(arena: Arena): void {
  const p = arena.player;
  const weapon = weaponDef(p.weapon);
  p.combo = p.comboWindow > 0 ? (p.combo + 1) % weapon.steps.length : 0;
  p.swingDuration =
    weapon.steps[p.combo].duration / (p.stats.attackSpeed * rageAttackScale(p.rage ?? 'none'));
  // Damage is committed with the swing, not read live at impact.
  p.swingRage = rageDamageScale(p.rage ?? 'none');
  p.swingKnockScale = p.rage === 'berserker' ? 1.5 : 1;
  p.swingMelee = p.stats.meleeDamage;
  p.swingCritChance = p.stats.critChance;
  p.swingCritMultiplier = p.stats.critMultiplier;
  p.swingLifesteal = p.stats.lifesteal;
  p.swingTime = 0;
  p.swingHitDone = false;
  p.swingLanded = 0;
  // Spear thrusts commit to the swing-start aim; wide arcs keep tracking.
  p.swingAim = p.aim;
  // A forward step makes each swing feel committed; spears travel, greatswords plant.
  const lunge = weapon.steps[p.combo].lunge;
  p.knockX += Math.cos(p.aim) * lunge;
  p.knockY += Math.sin(p.aim) * lunge;
  arena.emit({ type: 'swing', x: p.x, y: p.y, angle: p.aim, combo: p.combo, weapon: p.weapon });
}

function updateSwing(arena: Arena, dt: number): void {
  const p = arena.player;
  p.swingTime += dt;
  if (!p.swingHitDone && p.swingTime >= p.swingDuration * SWING_ACTIVE_AT) {
    p.swingHitDone = true;
    resolveSwing(arena);
  }
  // A landed, buffered non-finisher chains early at 80%; whiffs and finishers
  // always run full commitment.
  const finisherStep = p.combo === weaponDef(p.weapon).steps.length - 1;
  const endAt =
    !finisherStep && (p.swingLanded ?? 0) > 0 && p.attackBuffer > 0
      ? p.swingDuration * 0.8
      : p.swingDuration;
  if (p.swingTime >= endAt) {
    p.swingTime = -1;
    p.comboWindow = p.combo === weaponDef(p.weapon).steps.length - 1 ? 0 : COMBO_GRACE;
  }
}

function resolveSwing(arena: Arena): void {
  const p = arena.player;
  const weapon = weaponDef(p.weapon);
  const step = weapon.steps[p.combo];
  const aim = weapon.id === 'spear' ? (p.swingAim ?? p.aim) : p.aim;
  let landed = 0;
  for (const enemy of arena.enemies) {
    if (enemy.state === 'spawning' || enemy.state === 'dying') continue;
    if (!inArc(p.x, p.y, aim, step.reach, step.halfArc, enemy.x, enemy.y, enemy.radius)) continue;
    if (!hasLineOfSight(arena.grid, p.x, p.y, enemy.x, enemy.y)) continue;
    const dist = Math.hypot(enemy.x - p.x, enemy.y - p.y);
    // The spear rewards spacing: a graded ramp from haft to tip.
    const reachBonus = weapon.id === 'spear' ? spearTipScale(dist, step.reach) : 1;
    const hit = rollDamage(
      arena.rng,
      (p.swingMelee ?? p.stats.meleeDamage) * step.damage * reachBonus,
      p.swingCritChance ?? p.stats.critChance,
      p.swingCritMultiplier ?? p.stats.critMultiplier
    );
    arena.damageEnemy(
      enemy,
      hit.amount,
      'melee',
      hit.crit,
      step.knockback,
      false,
      undefined,
      undefined,
      p.swingRage,
      p.swingKnockScale,
      p.swingLifesteal
    );
    if (p.aspect === 'ember' && p.combo === weapon.steps.length - 1 && enemy.health > 0)
      enemy.status = applyStatus(enemy.status ?? NO_STATUS, 'burn', 2);
    landed++;
  }
  // Swings also break destructible props in the arc they carve, not behind the player.
  const struck = arena.hitHazards(
    p.x,
    p.y,
    step.reach,
    (p.swingMelee ?? p.stats.meleeDamage) * step.damage,
    aim,
    step.halfArc
  );
  const finisher = p.combo === weapon.steps.length - 1;
  if (finisher && (p.stats.shockwave || weapon.finisherShockwave)) {
    const cx = p.x + Math.cos(aim) * 30;
    const cy = p.y + Math.sin(aim) * 30;
    if (landed + struck > 0) {
      arena.emit({ type: 'shockwave', x: cx, y: cy, radius: SHOCKWAVE_RADIUS });
      for (const enemy of arena.enemies) {
        if (enemy.state === 'spawning' || enemy.state === 'dying') continue;
        if (Math.hypot(enemy.x - cx, enemy.y - cy) > SHOCKWAVE_RADIUS + enemy.radius) continue;
        if (!hasLineOfSight(arena.grid, cx, cy, enemy.x, enemy.y)) continue;
        const swLen = Math.hypot(enemy.x - cx, enemy.y - cy) || 1;
        arena.damageEnemy(
          enemy,
          Math.round((p.swingMelee ?? p.stats.meleeDamage) * 0.7),
          'shockwave',
          false,
          220,
          false,
          (enemy.x - cx) / swLen,
          (enemy.y - cy) / swLen,
          p.swingRage,
          p.swingKnockScale
        );
        if (p.aspect === 'ember' && enemy.health > 0)
          enemy.status = applyStatus(enemy.status ?? NO_STATUS, 'burn', 2);
      }
      arena.hitHazards(
        cx,
        cy,
        SHOCKWAVE_RADIUS,
        Math.round((p.swingMelee ?? p.stats.meleeDamage) * 0.7)
      );
    }
  }
  p.swingLanded = landed + struck;
  if (landed + struck > 0) {
    const impact = swingImpact(weapon.id, finisher, landed + struck);
    arena.hitstop(impact.hitstop);
    arena.emit({ type: 'shake', strength: impact.shake });
  }
}
