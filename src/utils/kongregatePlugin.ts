// ─── Kongregate plugin ──────────────────────────────────────────────────────
//
// Lazy-loaded (dynamic import behind `VITE_APP_KONGREGATE`), so no other build
// carries a byte of it. It owns everything the game says to Kongregate, which
// is deliberately little. The 2026 docs define:
//
//   • the JavaScript API, `https://cdn1.kongregate.com/javascripts/kongregate_api.js`,
//     which creates `window.kongregateAPI`. `loadAPI(cb)` then `getAPI()` gives
//     the `kongregate` object. Load it ONCE per page (docs/javascript-api).
//   • `kongregate.stats.submit(name, int)`, the only "analytics" a web game
//     sends. Stats feed the on-site leaderboards and are what Kongregate builds
//     badges from (docs/concepts-statistics). They must be non-negative
//     integers, defined in the portal first (game page → /statistics), and
//     RESUBMITTED ON EVERY LOAD as well as when they change ("this point cannot
//     be emphasized enough"), so a badge added later still finds every player.
//   • `kongregate.services`: isGuest / getUsername / getUserId and the `login`
//     event, which fires when a guest signs in WITHOUT a page reload. Guests
//     cannot submit stats, so a sign-in resubmits everything.
//
// What it does NOT do, on purpose:
//   • No gameplay start/stop, loading or pause signals: Kongregate's web API has
//     none. The site measures plays, DAU and retention itself.
//   • No ads. The upload agreement forbids every third-party ad system, and
//     Kongregate sells the ads AROUND the game frame (banner, interstitial and
//     pre-roll at site level: the 2026 Welcome Back revenue share). This build
//     therefore runs on the Noop ad provider, so no rewarded button renders.
//     The script also carries an undocumented incentivized-ads surface
//     (`mtx.initializeIncentivizedAds` / `showIncentivizedAd`, `adsAvailable`)
//     that Kongregate has announced but not documented for web yet. It is not
//     wired until they publish it.
//   • No account, login wall or outside link. Kongregate forbids all three.
//
// The API only works inside kongregate.com's frame. Opened anywhere else
// (a local preview), `loadAPI`'s callback never fires, because the frame
// parameters never arrive. That case resolves on a timeout and every call
// below stays a silent no-op, so the game never waits on Kongregate.

import { ref, watch } from 'vue'
import { gameState } from '@/use/useGameState'
import { LEVEL_KEY, STORY_KEY, QUESTS_DONE_KEY, STATS_KEY, WORLD_KEY, TUTORIAL_KEY } from '@/keys'

const SDK_SRC = 'https://cdn1.kongregate.com/javascripts/kongregate_api.js'
const SDK_SCRIPT_ID = 'kongregate-api'
/** Long enough for a slow CDN, short enough that a preview off-site settles. */
const LOAD_TIMEOUT_MS = 15_000

/**
 * The statistics this game submits. Every one must exist in the Kongregate
 * portal under EXACTLY this name before it counts (game page → /statistics →
 * "Add Statistic"). All are type **Max**: the server keeps the highest value
 * seen, so resubmitting on every load is always safe and never lowers a score.
 *
 * Mark the first four "Display in Leaderboards". `initialized` is the docs'
 * load beacon (a 1 at the title screen, every load). Keep it off the
 * leaderboards.
 */
export const KONGREGATE_STATS = {
  initialized: 'initialized',
  heroLevel: 'HeroLevel',
  sectorsCleared: 'SectorsCleared',
  missionsCompleted: 'MissionsCompleted',
  enemiesDestroyed: 'EnemiesDestroyed',
  gameComplete: 'GameComplete'
} as const

export type KongregateStatName = (typeof KONGREGATE_STATS)[keyof typeof KONGREGATE_STATS]

const toStat = (v: unknown): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? 0))
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

/**
 * The progress stats for one snapshot of the state blob. Pure, so the mapping
 * is testable without a browser. Returns `null` for a cheated save, which
 * must never reach a public leaderboard.
 */
export const kongregateStatsFrom = (state: Record<string, any>): Record<KongregateStatName, number> | null => {
  if (state[TUTORIAL_KEY]?.cheated === true) return null
  const world = state[WORLD_KEY] ?? {}
  const seen: unknown[] = Array.isArray(world.seen) ? world.seen : []
  const finished = seen.includes('ending') || toStat(world.ngPlus) >= 1
  return {
    [KONGREGATE_STATS.initialized]: 1,
    [KONGREGATE_STATS.heroLevel]: toStat(state[LEVEL_KEY]),
    [KONGREGATE_STATS.sectorsCleared]: toStat(state[STORY_KEY]),
    [KONGREGATE_STATS.missionsCompleted]: toStat(state[QUESTS_DONE_KEY]),
    [KONGREGATE_STATS.enemiesDestroyed]: toStat(state[STATS_KEY]?.kills),
    [KONGREGATE_STATS.gameComplete]: finished ? 1 : 0
  } as Record<KongregateStatName, number>
}

interface KongregateApi {
  services: {
    isGuest: () => boolean
    getUsername: () => string
    getUserId: () => number | string
    addEventListener: (type: 'login', cb: () => void) => void
    showRegistrationBox: () => void
  }
  stats: { submit: (name: string, value: number) => void }
}

declare global {
  interface Window {
    kongregateAPI?: { loadAPI: (cb: () => void) => void; getAPI: () => KongregateApi }
    kongregate?: KongregateApi
  }
}

/** True once `loadAPI` called back, which only happens on kongregate.com. */
export const isKongregateReady = ref(false)
/** Whether the player is a guest (not signed in to Kongregate). */
export const kongregateIsGuest = ref(true)
/** The signed-in player's Kongregate username, '' for a guest. */
export const kongregateUsername = ref('')

let api: KongregateApi | null = null
let initPromise: Promise<void> | null = null
/** Last value sent per stat: a change submits only what moved. */
const sent = new Map<string, number>()

const submit = (name: string, value: number): void => {
  if (!api) return
  try { api.stats.submit(name, value) }
  catch (e) { console.warn(`[kongregate] stats.submit(${name}) threw`, e) }
}

/**
 * Send the current stats. `all` resubmits every one (load and sign-in, as the
 * docs require). Otherwise only the stats whose value changed are sent. Zeros are
 * never sent. They carry no information, and a Max stat cannot go below one.
 */
export const submitKongregateStats = (all = false): void => {
  if (!api) return
  const stats = kongregateStatsFrom(gameState.value)
  if (!stats) return
  for (const [name, value] of Object.entries(stats)) {
    if (value <= 0) continue
    if (!all && sent.get(name) === value) continue
    sent.set(name, value)
    submit(name, value)
  }
}

const readUser = (): void => {
  if (!api) return
  try {
    kongregateIsGuest.value = api.services.isGuest()
    kongregateUsername.value = kongregateIsGuest.value ? '' : String(api.services.getUsername() ?? '')
  } catch (e) {
    console.warn('[kongregate] reading the user failed', e)
  }
}

const onApiLoaded = (): void => {
  api = window.kongregateAPI?.getAPI() ?? null
  if (!api) return
  // The docs' own convention, so their examples and the console both work.
  window.kongregate = api
  isKongregateReady.value = true
  readUser()

  // A guest who signs in mid-session (welcome box, chat link) becomes a user
  // without a reload. Their stats only count from now on, so send them all.
  api.services.addEventListener('login', () => {
    readUser()
    submitKongregateStats(true)
  })

  submitKongregateStats(true)
  // Progress lands in the state blob at every checkpoint (`saveProfile`), and
  // every write replaces the blob's identity (`setState`), so a shallow watch
  // sees a level-up, a cleared sector, a finished mission and the ending, with
  // no hook in the game code. Unchanged stats are filtered by `sent`.
  watch(gameState, () => submitKongregateStats(false))
}

/**
 * Inject the API script and connect. Idempotent: every caller shares one
 * promise. It always resolves, also off-site, on a blocked script or on a timeout,
 * because nothing in the game may wait on it.
 */
export const kongregatePlugin = (): Promise<void> => {
  if (initPromise) return initPromise
  initPromise = new Promise<void>((resolve) => {
    if (import.meta.env.VITE_APP_KONGREGATE !== 'true' || typeof window === 'undefined') { resolve(); return }

    let settled = false
    const done = (): void => { if (!settled) { settled = true; resolve() } }
    const timer = setTimeout(() => {
      if (!isKongregateReady.value) console.info('[kongregate] API did not connect (not on kongregate.com?) — stats off')
      done()
    }, LOAD_TIMEOUT_MS)

    const connect = (): void => {
      if (!window.kongregateAPI) { console.warn('[kongregate] API script loaded without kongregateAPI'); clearTimeout(timer); done(); return }
      window.kongregateAPI.loadAPI(() => {
        try { onApiLoaded() } catch (e) { console.warn('[kongregate] API init failed', e) }
        clearTimeout(timer)
        done()
      })
    }

    if (window.kongregateAPI) { connect(); return }
    const existing = document.getElementById(SDK_SCRIPT_ID) as HTMLScriptElement | null
    const script = existing ?? document.createElement('script')
    script.addEventListener('load', connect, { once: true })
    script.addEventListener('error', () => {
      console.warn('[kongregate] API script failed to load (blocked / offline)')
      clearTimeout(timer)
      done()
    }, { once: true })
    if (!existing) {
      script.id = SDK_SCRIPT_ID
      script.src = SDK_SRC
      script.async = true
      document.head.appendChild(script)
    }
  })
  return initPromise
}

/** Open Kongregate's own sign-in / register box (no-op off-site or signed in). */
export const showKongregateRegistration = (): void => {
  if (!api || !kongregateIsGuest.value) return
  try { api.services.showRegistrationBox() }
  catch (e) { console.warn('[kongregate] showRegistrationBox threw', e) }
}

/** Test seam. */
export const __resetKongregate = (): void => {
  api = null
  initPromise = null
  sent.clear()
  isKongregateReady.value = false
  kongregateIsGuest.value = true
  kongregateUsername.value = ''
}
