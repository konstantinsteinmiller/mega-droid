/**
 * Derived player stats — everything combat reads, computed from level,
 * attributes, circuit skills and gear (see `state/profile.ts`). The mission
 * never looks at the profile directly, only at this flat record.
 */
export interface PlayerStats {
  level: number
  maxHp: number
  maxWe: number
  maxPower: number
  /** Damage of one quick pellet. */
  busterDmg: number
  pelletMul: number
  chargeDmgMul: number
  /** Multiplier on charge TIME (smaller = faster). */
  chargeTimeMul: number
  /** Multiplier on the perfect-release window length. */
  perfectMul: number
  critMul: number
  /** Multiplier on damage TAKEN (armor). */
  damageTakenMul: number
  blockCostMul: number
  blockDmgMul: number
  parryBonus: number
  parryStunBonus: number
  /** Fraction of max HP regenerated per second out of combat. */
  regen: number
  reflectPct: number
  lastStand: boolean
  specialMul: number
  weCostMul: number
  slideCdMul: number
  slideCost: number
  boltMul: number
  magnetMul: number
  tanksMax: number
  scanner: boolean
  piercing: boolean
  giga: boolean
  moveMul: number
  /** Extra crit chance on any hit (chips). */
  critChance: number
}

export const baseStats = (): PlayerStats => ({
  level: 1,
  maxHp: 100,
  maxWe: 28,
  maxPower: 100,
  busterDmg: 10,
  pelletMul: 1,
  chargeDmgMul: 1,
  chargeTimeMul: 1,
  perfectMul: 1,
  critMul: 1.5,
  damageTakenMul: 1,
  blockCostMul: 1,
  blockDmgMul: 1,
  parryBonus: 0,
  parryStunBonus: 0,
  regen: 0,
  reflectPct: 0,
  lastStand: false,
  specialMul: 1,
  weCostMul: 1,
  slideCdMul: 1,
  slideCost: 25,
  boltMul: 1,
  magnetMul: 1,
  tanksMax: 2,
  scanner: false,
  piercing: false,
  giga: false,
  moveMul: 1,
  critChance: 0
})

// Charge timing (seconds at chargeTimeMul = 1)
export const CHARGE_L1 = 0.55
export const CHARGE_L2 = 1.2
/** The Overload (#100): this much longer than a full charge, whatever the
 *  charge-speed upgrades — they shorten the first two levels only. */
export const OVERLOAD_EXTRA = 3
export const PERFECT_DELAY = 0.08
export const PERFECT_LEN = 0.24

export interface ChargeInfo {
  level: 0 | 1 | 2 | 3
  /** 0..1 progress toward the next level (for the ring). */
  toL1: number
  toL2: number
  /** 0..1 progress from full charge to the Overload (0 without it). */
  toL3: number
  perfect: boolean
  /** Perfect window has passed (release now is a normal full charge). */
  late: boolean
}

export const chargeInfo = (t: number, s: PlayerStats): ChargeInfo => {
  const l1 = CHARGE_L1 * s.chargeTimeMul
  const l2 = CHARGE_L2 * s.chargeTimeMul
  const l3 = l2 + OVERLOAD_EXTRA
  const p0 = l2 + PERFECT_DELAY
  const p1 = p0 + PERFECT_LEN * s.perfectMul
  // The Overload has its own perfect window, as long as the full charge's,
  // opening the same beat after it arrives.
  const q0 = l3 + PERFECT_DELAY
  const q1 = q0 + PERFECT_LEN * s.perfectMul
  const level: ChargeInfo['level'] = s.giga && t >= l3 ? 3 : t >= l2 ? 2 : t >= l1 ? 1 : 0
  return {
    level,
    toL1: Math.min(1, t / l1),
    toL2: Math.min(1, Math.max(0, (t - l1) / (l2 - l1))),
    toL3: s.giga ? Math.min(1, Math.max(0, (t - l2) / OVERLOAD_EXTRA)) : 0,
    perfect: (level === 2 && t >= p0 && t <= p1) || (level === 3 && t >= q0 && t <= q1),
    late: level === 3 ? t > q1 : t > p1
  }
}

/** A charged shot's damage multiplier on the buster (before the charge-damage
 *  stat): a half charge 2.2, a full one 4, the Overload 7. */
export const CHARGE_MUL = [0, 2.2, 4, 7] as const
/** A late Overload never falls under this many times the crit multiplier, so
 *  it always beats a perfect full charge (4 × critMul): it was held 3 s longer
 *  (a player with Perfect Timing ranks found it weaker than a gold shot). */
export const OVERLOAD_LATE_CRIT = 4.5

/**
 * A charged shot's multiplier on `busterDmg × chargeDmgMul`, crits included.
 * A perfect release always crits; another crits on the crit chance (`lucky`).
 * The Overload: perfect = 7 × critMul, the most there is; late = the larger of
 * 7 and 4.5 × critMul, above a perfect full charge and below a perfect
 * Overload — and a lucky crit on a late one lands as a perfect one, never above.
 */
export const chargeMul = (level: 1 | 2 | 3, perfect: boolean, lucky: boolean, critMul: number): number => {
  if (level === 3 && !perfect) return lucky ? CHARGE_MUL[3] * critMul : Math.max(CHARGE_MUL[3], OVERLOAD_LATE_CRIT * critMul)
  return CHARGE_MUL[level] * (perfect || lucky ? critMul : 1)
}

/** From one shot to the next hold (s). */
const SHOT_GAP = 0.3
/** What Flux can dish out with this gear, a second: a steady stream of perfect full charges. */
export const possibleDps = (s: PlayerStats): number =>
  s.busterDmg * s.chargeDmgMul * chargeMul(2, true, false, s.critMul) / (CHARGE_L2 * s.chargeTimeMul + PERFECT_DELAY + SHOT_GAP)
