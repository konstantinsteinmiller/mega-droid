import { xpToNext } from '../data/progression'

/**
 * ─── The tutorial's level-ups, placed (Event-Analysis 2.1.3) ────────────────
 *
 * Level 2 used to come around minute 3, wherever the XP happened to run out,
 * and 42 % of the Fit test's recorded sessions ended still at level 1. A new
 * hero's first mission now places its two level-ups:
 *
 *   1. the first Hardhat down (the salvage bay, about a minute in) tops the
 *      bar up to level 2;
 *   2. the shutter to the first boss opening, with every machine on the way
 *      down (the optional Perfect Block room and the hidden way not
 *      counted), tops it up to the next level.
 *
 * In between, no other kill may level him up: XP that would cross the next
 * level is BANKED instead (the bar stops a point short) and paid out once the
 * boss falls. A hero above level 2 when the mission starts (a replay) gets
 * the plain XP. Pure bookkeeping; the mission feeds it.
 */

/** The pacing applies to a hero at or under this level when the tutorial starts. */
export const PACE_MAX_START = 2

export class TutorialXpPace {
  /** XP held back from kills, paid when the boss falls (`release`). */
  bank = 0
  /** The first Hardhat's level-up has been given. */
  firstDone = false
  /** The shutter's level-up has been decided (given or not). */
  bossDone = false
  /** Off for good: the boss fell (or the pacing never applied). */
  off: boolean

  constructor(startLevel: number) {
    this.off = startLevel > PACE_MAX_START
  }

  /**
   * How much of a kill's `gain` to give now, the hero at `level` with `xp`
   * into it: all of it while the next level stays out of reach, else up to a
   * point short of it (the rest banked).
   */
  give(level: number, xp: number, gain: number): number {
    if (this.off || gain <= 0) return gain
    const room = Math.max(0, xpToNext(level) - 1 - xp)
    const now = Math.min(gain, room)
    this.bank += gain - now
    return now
  }

  /** The first Hardhat fell: what tops the bar up to the next level (0 if
   *  it is not level 1 any more, or this was given already). */
  firstHardhat(level: number, xp: number): number {
    if (this.off || this.firstDone) return 0
    this.firstDone = true
    return level === 1 ? Math.max(0, xpToNext(level) - xp) : 0
  }

  /** The shutter to the boss opened: the top-up to the next level when every
   *  machine on the way is down, else nothing (once). */
  beforeBoss(level: number, xp: number, killedAll: boolean): number {
    if (this.off || this.bossDone) return 0
    this.bossDone = true
    return killedAll ? Math.max(0, xpToNext(level) - xp) : 0
  }

  /** The boss fell: the banked XP, and the pacing ends. */
  release(): number {
    if (this.off) return 0
    this.off = true
    const b = this.bank
    this.bank = 0
    return b
  }
}
