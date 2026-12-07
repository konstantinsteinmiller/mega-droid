import { ref, computed } from 'vue'
import { acquireAppPause } from '@/use/useGamePause'

// ─── UI modal-open signal ────────────────────────────────────────────────────
//
// Tracks how many blocking FModal dialogs (Upgrades, Options, Daily, Battle
// Pass, Achievements, …) are currently open, and HALTS THE SIMULATION while
// any of them is up.
//
// The pause is not cosmetic. Every one of these menus is opened mid-siege — the
// tech tree in particular is where the player goes to answer a wave that is
// beating them — and letting enemies keep chewing the tower while the player
// reads a menu punishes them for using the game's own systems. It also makes
// the CrazyGames contract honest: `gameplayStop()` is meant to mean gameplay
// actually stopped, not that a panel happens to be covering it.
//
// Two separate signals come out of this, deliberately:
//   * `isAnyModalOpen` — the SDK-event signal, consumed by the gameplay
//     lifecycle driver in `GameScene`.
//   * an app pause from `useGamePause` — the simulation + audio gate.
//
// Refcounted so overlapping / stacked modals compose: gameplay only resumes
// once the LAST modal closes. `acquireModalOpen()` returns a release function
// the caller (FModal) invokes on close / unmount.

/** The open modals, oldest first: each holds an id, the last is on top
 *  (the ad banners ask which modal is uncovered, `useAdBanners.ts`). */
const stack = ref<number[]>([])
let seq = 0
const openCount = computed(() => stack.value.length)

/** True while at least one blocking modal is open. */
export const isAnyModalOpen = computed(() => openCount.value > 0)

/** The modal on top, 0 when none is open. */
export const topModalId = computed(() => stack.value[stack.value.length - 1] ?? 0)

/** A held modal: call it to release; `id` names it in the stack. */
export type ModalHold = (() => void) & { id: number }

/** Mark a modal as open. Returns a release fn — call once on close/unmount.
 *  Idempotent release so wrapping in cleanup hooks is safe. */
export const acquireModalOpen = (): ModalHold => {
  const id = ++seq
  stack.value = [...stack.value, id]
  const releasePause = acquireAppPause()
  let released = false
  const release = (): void => {
    if (released) return
    released = true
    stack.value = stack.value.filter(x => x !== id)
    releasePause()
  }
  return Object.assign(release, { id })
}
