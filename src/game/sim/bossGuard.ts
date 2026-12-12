/**
 * ─── The first boss's safety net (Event-Analysis 2.1.3) ─────────────────────
 *
 * The Fit test lost about one in six players who reached the Scrapper on its
 * defeat screen: one down, then "Retreat", and the session was over. So in
 * the first boss fight (the tutorial's Core Master, while it stands) a down
 * is caught before it happens:
 *
 *   1. health under GUARD_AT of the bar, or the next hit as hard as the
 *      hardest the boss has landed would end him: a Repair Gel from the pack
 *      is used on its own;
 *   2. no gel left: Atlas steps in once ("Don't you die on me there!" /
 *      "You get one more chance, I used a heal pack for you!") and repairs
 *      him to full;
 *   3. both spent: a down is a down (the defeat screen, with no Retreat in
 *      this fight, and the free reboot it already had).
 *
 * Pure: the mission asks `guardAction` after every hit it took and applies
 * the answer.
 */

/** Health share under which the net catches him. */
export const GUARD_AT = 0.2

export type GuardAction = 'gel' | 'atlas' | null

export interface GuardState {
  hp: number
  maxHp: number
  /** Repair Gels in the pack. */
  tanks: number
  /** Atlas's one save of the fight has been spent. */
  atlasUsed: boolean
  /** The hardest hit the boss has landed so far (0: none yet). */
  hardest: number
}

/** Is he in danger: under GUARD_AT, or one more such hit from the end? */
export const inDanger = (s: Pick<GuardState, 'hp' | 'maxHp' | 'hardest'>): boolean =>
  s.hp <= s.maxHp * GUARD_AT || (s.hardest > 0 && s.hp <= s.hardest)

/** What the net does now: a gel, Atlas's save, or nothing. */
export const guardAction = (s: GuardState): GuardAction => {
  if (s.maxHp <= 0 || !inDanger(s)) return null
  if (s.tanks > 0) return 'gel'
  if (!s.atlasUsed) return 'atlas'
  return null
}
