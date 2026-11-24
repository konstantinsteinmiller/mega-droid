import { getState, flushPersist } from '@/use/useGameState'
import { RESET_AT_KEY } from '@/keys'
import { pendingResetAt, clearResetPending } from './resetMarker'

/**
 * Boot, right after the save layer hydrated: did "Reset progress" ask for a
 * wipe before this reload? Two outcomes, and the note is removed in both:
 *
 * - the hydrated save carries that reset (its `ma_reset_at` is as late as the
 *   request): the wipe landed, nothing to do;
 * - it does not (a portal SDK answered the first read after the reload with
 *   the previous run — its cloud sync lagged the reload, or it served a cache):
 *   wipe again here, before anything reads the profile, and push it with `push`.
 *   The note stays until `push` reports the wipe landed, so a push that fails
 *   is retried by the next boot of the tab.
 *
 * Returns true when it wiped.
 */
export const reapplyPendingReset = async (push: () => Promise<boolean | void>): Promise<boolean> => {
  const asked = pendingResetAt()
  if (asked <= 0) return false
  if ((Number(getState(RESET_AT_KEY)) || 0) >= asked) {
    clearResetPending()
    return false
  }
  const { initProfile, resetProgress } = await import('./profile')
  initProfile()
  resetProgress({ at: asked, lock: false })
  flushPersist()
  void Promise.resolve(push()).then((landed) => { if (landed !== false) clearResetPending() }, () => {})
  return true
}
