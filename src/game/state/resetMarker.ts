// "Reset progress" leaves two notes for the page it reloads into, in
// `sessionStorage` (not game state, and never the portal-scrubbed localStorage).
//
// 1. PENDING: "the player asked for a wipe at <time>". The wipe itself travels
//    through the save layer (the blob plus `ma_reset_at`), but on a cloud-only
//    build (CrazyGames) that is the only copy, and the portal SDK may answer the
//    next read with the previous run. Boot compares the hydrated save with this
//    note and wipes again if it is older (`resetBoot.ts`). It is REMOVED the
//    moment the hydrated save carries the reset (or the re-applied wipe landed),
//    so it never outlives the job it was written for.
// 2. GATE: one-shot "open the intro on its start screen" (the click), even where
//    the browser would let the sound start unasked. The intro takes it.

const PENDING = 'md_reset_at'
const GATE = 'md_reset_gate'

const get = (key: string): string | null => {
  try {
    return window.sessionStorage.getItem(key)
  } catch {
    return null
  }
}
const set = (key: string, value: string): void => {
  try {
    window.sessionStorage.setItem(key, value)
  } catch { /* storage blocked: the cloud copy alone has to carry the reset */ }
}
const del = (key: string): void => {
  try {
    window.sessionStorage.removeItem(key)
  } catch { /* nothing to clear */ }
}

/** The player asked for a wipe at `at` (epoch ms). */
export const markResetPending = (at: number): void => {
  set(PENDING, String(at))
  set(GATE, '1')
}

/** When the pending wipe was asked for; 0 = none pending. */
export const pendingResetAt = (): number => {
  const n = Number(get(PENDING))
  return Number.isFinite(n) && n > 0 ? n : 0
}

/** The hydrated save carries the reset: the note has done its job. */
export const clearResetPending = (): void => del(PENDING)

/** The intro's start screen asks: did this page load come from a reset? Answers once. */
export const consumeResetGate = (): boolean => {
  if (get(GATE) === null) return false
  del(GATE)
  return true
}
