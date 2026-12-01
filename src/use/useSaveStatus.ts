// Reactive view of the SaveManager's hydrate state, plus a one-shot
// notice queue for the on-screen banner. Module-level singleton so any
// component can read/write without prop-drilling.
//
// Wired from main.ts after the SaveManager has been constructed. The
// banner component (`SaveStatusBanner.vue`) reads from here.

import { ref, computed } from 'vue'
import type { Ref } from 'vue'
import type { SaveManager } from '@/utils/save/SaveManager'
import type { HydrateNotice, HydrateState } from '@/utils/save/types'
import { reloadGameState, flushPersist } from '@/use/useGameState'

const hydrateState: Ref<HydrateState> = ref('pending')
const lastNotice: Ref<HydrateNotice | null> = ref(null)
const bonusCoinsAwarded: Ref<number> = ref(0)
const retryInFlight: Ref<boolean> = ref(false)
/**
 * Increments every time a hydrate transitions to `success-with-data`.
 * Composables that hold module-level refs initialised from localStorage
 * (`currentStageId`, `coins`, `ownedSkins`, …) watch this and re-read
 * their keys when it bumps. Without this, a successful background retry
 * after a partial-cloud-failure cold launch writes new values into
 * localStorage that the already-loaded refs never see — the player
 * stays at stage 1 / 0 coins despite the strategy having restored
 * the cloud save.
 */
const saveDataVersion: Ref<number> = ref(0)
let manager: SaveManager | null = null

/**
 * Refresh the in-memory `mega_droid_state` blob from (now-patched) localStorage,
 * THEN bump `saveDataVersion`. Order is load-bearing: composables re-read
 * their refs via `getState(...)` inside a `watch(saveDataVersion)` callback,
 * and `getState` reads from the `gameState` ref — so the blob MUST already
 * hold the cloud-hydrated values when the watcher fires. Without the reload,
 * everything that re-reads on `saveDataVersion` (tech levels, achievements,
 * the resumable run, battle pass, user settings, …) would see the pre-hydrate
 * blob and silently drop the player's cloud progress — the exact "falsely
 * treated as a fresh user" bug this ordering exists to prevent.
 */
const bumpSaveDataVersion = (): void => {
  reloadGameState()
  saveDataVersion.value++
}

/**
 * Force the whole save pipeline to flush NOW, bypassing both debounces:
 *   1. `flushPersist()` writes the in-memory `mega_droid_state` blob to localStorage
 *      immediately (cancels the 200ms persist debounce) — which routes through
 *      the SaveManager proxy into the active strategy's dirty queue.
 *   2. `manager.flush()` drains that queue to the backend immediately
 *      (cancels the strategy's 250ms flush debounce).
 *
 * Use at hard checkpoints that MUST survive an immediate reload — a wave
 * cleared, a run ended, a tech node bought. On the CrazyGames cloud-only build
 * the `sdk.data` write is async and only starts after the debounces elapse, so
 * a player who clears wave 12 and reloads a moment later would land back on
 * wave 11. Starting the push the instant the wave resolves gives the cloud
 * write the time it needs.
 * Fire-and-forget (`void`) so callers never block the UI on the network.
 */
export const flushSaveNow = async (): Promise<void> => {
  flushPersist()
  try {
    await manager?.flushPaced()
  } catch (e) {
    console.warn('[save] flushSaveNow failed', e)
  }
}

/**
 * Deliver a "Reset progress" (`profile.resetProgress`) to the backend and say
 * whether it landed: persist the blob now, then let the manager push it with
 * retries (`SaveManager.flushReset`). Awaited by the caller BEFORE the reload —
 * on the cloud-only builds (CrazyGames) the reload drops the in-memory copy, so
 * a reset the cloud never received comes back as the old run.
 */
export const flushSaveForReset = async (): Promise<boolean> => {
  flushPersist()
  // A portal SDK whose write never answers must not hold the page: the caller
  // reloads either way, and boot re-applies the wipe (`resetMarker.ts`).
  const cap = new Promise<boolean>(resolve => setTimeout(() => resolve(false), RESET_FLUSH_CAP_MS))
  return Promise.race([(async () => (await manager?.flushReset()) ?? true)(), cap])
}
const RESET_FLUSH_CAP_MS = 8_000

export const installSaveStatus =(m: SaveManager): void => {
  manager = m
  hydrateState.value = m.hydrateState
  m.onHydrateNotice((notice) => {
    lastNotice.value = notice
    hydrateState.value = notice.state
    if (notice.bonusCoinsAwarded && notice.bonusCoinsAwarded > 0) {
      bonusCoinsAwarded.value = notice.bonusCoinsAwarded
    }
    // Bump only AFTER initial boot completes. Notices arriving during
    // `init()` fire from inside the strategy's `hydrate()` — patches
    // aren't installed yet, so any composable watcher that re-reads
    // localStorage in response would hit raw storage instead of the
    // BlobStorage proxy and miss the cloud-hydrated values. Background
    // retries (offline → online recovery) are post-boot and bump
    // normally so refs refresh after a recovered cloud read.
    if (notice.state === 'success-with-data' && m.isHydrated()) {
      bumpSaveDataVersion()
    }
  })
  // Initial boot bump: fires once when SaveManager finishes patching
  // localStorage at the end of init(). After this, every composable's
  // saveDataVersion watcher sees the patched accessor and reads
  // hydrated cloud state.
  m.onBootComplete(() => {
    bumpSaveDataVersion()
  })
}

export const retrySync = async (): Promise<void> => {
  if (!manager || retryInFlight.value) return
  retryInFlight.value = true
  try {
    await manager.retryHydrate()
  } finally {
    retryInFlight.value = false
  }
}

export const acknowledgeBonus = (): void => {
  bonusCoinsAwarded.value = 0
}

/** True while we don't yet know the state of the cloud save — UI may
 *  want to render a small "syncing" spinner. */
export const isSyncPending = computed(() => hydrateState.value === 'pending')

/** True when remote is unreachable and the strategy is in retry mode.
 *  Drives the offline banner. */
export const isOfflineMode = computed(() =>
  hydrateState.value === 'failed-retrying' || hydrateState.value === 'failed-final'
)

/** True after a successful merge that surpassed local — used to show
 *  the "+N coins for your old account" thank-you. */
export const hasBonusToShow = computed(() => bonusCoinsAwarded.value > 0)

export {
  hydrateState,
  lastNotice,
  bonusCoinsAwarded,
  retryInFlight,
  saveDataVersion
}
