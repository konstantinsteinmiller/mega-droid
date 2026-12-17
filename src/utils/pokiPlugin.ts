// ─── Poki platform plugin ───────────────────────────────────────────────────
//
// Wraps PokiSDK v2 (https://game-cdn.poki.com/scripts/v2/poki-sdk.js) behind a
// small, safe surface. Nothing outside this file should touch `window.PokiSDK`,
// because three of the platform's rules are footguns this module exists to
// neutralise. The first two were found by de-minifying the shipped bundle and
// are in neither of Poki's docs; the third is a requirement Poki QA enforces by
// hand.
//
//   1. THE BAD-EVENT KILL SWITCH. A `gameplayStart()` landing within 50 ms of
//      the preceding `gameplayStop()` increments an internal `badEvents`
//      counter. At 10, `gameplayStart`, `gameplayStop` AND `commercialBreak`
//      all become no-ops for the rest of the session (the counter decays 1/s).
//      Nothing surfaces but a debug log line — the game keeps running and
//      simply stops earning.
//
//      This project drives the bracket from `watch(isLiveGameplay, …)` in
//      `GameScene.vue` (via `useGameplayLifecycle`), and `isLiveGameplay` is a
//      computed over FIVE reactive inputs (phase / showResult / isAnyModalOpen /
//      isAdShowing / tutorialActive). A modal closing in
//      the same tick an ad opens produces exactly the sub-50 ms stop→start pair
//      the SDK penalises. `pokiGameplayStart/Stop` below collapse duplicate
//      consecutive events and DEFER a start that lands inside the guard window
//      (cancelling it outright if a stop arrives first, so we never emit an
//      unmatched event).
//
//   2. `rewardedBreak()` IS NOT QUEUED BY THE LOADER SHIM. The 5.5 KB shim
//      queues `init` and `commercialBreak` for replay once the ~325 KB core
//      lands, but its `rewardedBreak` is a literal `() => Promise.resolve(false)`.
//      A rewarded button tapped in the first few hundred ms silently refuses the
//      reward. Hence `isPokiSdkActive` — flipped only after `init()` settles,
//      and the provider's `isRewardedReady` hangs off it, which is what
//      `canOfferReward` in `useAdGate` gates the ×3 button on.
//
//   3. `gameplayStart()` MAY NOT FIRE WITHOUT A PLAYER INTERACTION — a rule Poki
//      QA checks by hand. The game boots straight into a live mission, so the
//      bracket asks to open during mount. The start is HELD until the first
//      TRUSTED pointer/key event (or the browser's sticky user activation) and
//      released then; see "Gameplay bracket" below.
//
// Poki has NO cloud-save API (its wrapper mirrors localStorage + IndexedDB
// itself — see PokiStrategy), NO audio-mute signal and NO pause signal. The
// game owns all three. The only ad-audio edge available is the `onStart`
// callback, which fires ONLY when a video ad genuinely opens — a no-fill
// resolves the promise without ever calling it. That is why PokiProvider sets
// `managesMidgameAudio: true`.
//
// NOTE ON `isAdShowing`: this module deliberately does NOT touch it. In this
// codebase `useAds` owns the pause/audio gate and passes an `onImpression`
// callback down; the wrappers here just invoke it on the real-ad edge. Flipping
// the ref from both places would double-manage the gate.

import { ref, computed } from 'vue'
import { startPillPlacement } from '@/platforms/poki/pill'

// ─── Types ──────────────────────────────────────────────────────────────────

export type PokiDeviceCategory = 'desktop' | 'mobile' | 'tablet'
export type PokiRewardedSize = 'small' | 'medium' | 'large'

interface PokiSDKGlobal {
  init: (options?: Record<string, unknown>) => Promise<unknown>
  gameLoadingFinished: () => void
  gameplayStart: () => void
  gameplayStop: () => void
  commercialBreak: (onStart?: () => void) => Promise<unknown>
  rewardedBreak: (
    arg?: (() => void) | { onStart?: () => void, size?: PokiRewardedSize }
  ) => Promise<boolean>
  measure: (category: string, what?: string, action?: string) => void
  captureError: (err: unknown) => void
  getLanguage: () => string
  getDeviceInfo: () => { category: PokiDeviceCategory }
  getURLParam: (name: string) => string
  movePill: (topPercent: number, topPx: number) => void
  muteAd: () => void
  setVolume: (volume: number) => void
  setDebug: (on?: boolean) => void
}

declare global {
  interface Window {
    PokiSDK?: PokiSDKGlobal
    /** Local-dev switch (set before init): no monetization; `init()` resolves
     *  in ~10 ms, `commercialBreak()` in 100 ms, `rewardedBreak()` resolves
     *  TRUE in ~200 ms. Lets the grant path be exercised without a stub. */
    __poki_no_ads?: boolean
  }
}

const SDK_SRC = 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js'

/**
 * The SDK penalises a `gameplayStart` less than 50 ms after a `gameplayStop`.
 * 120 ms gives headroom for rAF jitter and for a promise chain that settles
 * inside a single frame.
 */
const MIN_EVENT_GAP_MS = 120

/** How long to wait for the shim to define `window.PokiSDK`. The tag is in
 *  index.html and module scripts are deferred, so in practice this resolves on
 *  the first poll; the budget only matters if the CDN is slow or blocked. */
const SDK_WAIT_TIMEOUT_MS = 8000

const getSdk = (): PokiSDKGlobal | null =>
  (typeof window !== 'undefined' && window.PokiSDK) || null

const warn = (...args: unknown[]): void => console.warn('[poki]', ...args)

// ─── Reactive state ─────────────────────────────────────────────────────────

/** True once `PokiSDK.init()` has SETTLED — resolved OR rejected. Poki's docs
 *  are explicit that a rejected init must still boot the game, and the core is
 *  loaded either way, so the real (queued) methods are live from that point.
 *  Every rewarded surface gates on this: before it flips, `rewardedBreak()`
 *  resolves `false` from the loader shim's stub. */
export const isPokiSdkActive = ref(false)

/**
 * Constant `false`. `PokiSDK.isAdBlocked()` is hardcoded `() => false` in the
 * shipped v2 core, and `rewardedBreak()` resolving `false` conflates "blocked",
 * "no fill" and "player skipped" — so there is no signal that could drive the
 * shared AdsBlockedModal without firing it on legitimate no-fills.
 *
 * Poki does not forbid such a modal (unlike the CrazyGames case, where the SDK
 * shows its own and `ownsAdBlockUi` suppresses ours to avoid stacking). It is
 * simply undetectable here. The binding requirement is the hard one from Poki's
 * requirements page — "games must remain fully playable when ad blockers are
 * active" — which is verified by playing the build with uBlock on, not by a flag.
 */
export const isPokiAdsBlocked = computed(() => false)

/** Portal language hint: `?iso_lang`, falling back to `navigator.language`.
 *  A HINT, not the player's choice — never persisted into LANGUAGE_KEY.
 *  Readable synchronously from the loader shim, before `init()` resolves. */
export const pokiLocale = ref<string | null>(null)

/** `'desktop' | 'mobile' | 'tablet'`. Poki requires tablets to be forced onto
 *  the MOBILE control scheme, and the SDK's classifier handles the iPadOS
 *  desktop-UA case (via `navigator.maxTouchPoints`) that a `pointer: coarse`
 *  media query gets wrong. Also readable pre-init. */
export const pokiDeviceCategory = ref<PokiDeviceCategory | null>(null)

// ─── Boot ───────────────────────────────────────────────────────────────────

let initPromise: Promise<void> | null = null
/** Mobile-pill watcher (see `platforms/poki/pill.ts`), started once after init. */
let stopPillPlacement: (() => void) | null = null

const ensureScriptTag = (): void => {
  if (typeof document === 'undefined') return
  if (document.querySelector(`script[src="${SDK_SRC}"]`)) return
  // Defensive: some QA wrappers serve their own index.html. Harmless when the
  // build-time tag is present (the query above short-circuits).
  const tag = document.createElement('script')
  tag.src = SDK_SRC
  tag.async = false
  document.head.appendChild(tag)
}

const waitForSdk = async (timeoutMs = SDK_WAIT_TIMEOUT_MS): Promise<PokiSDKGlobal | null> => {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const sdk = getSdk()
    if (sdk) return sdk
    if (Date.now() >= deadline) return null
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

/**
 * Read the portal language WITHOUT waiting for init. `getLanguage()` is fully
 * implemented in the loader shim, so it answers correctly the moment the tag has
 * run — which is what lets `main.ts` use the PARALLEL init arm and keep an ad
 * SDK off the first-paint critical path (Poki measures conversion-to-play on the
 * first `gameplayStart()`, so boot latency is revenue).
 */
export const readPokiLanguage = (): string | null => {
  // Once per page: `main.ts` reads it before the SDK core lands and the init
  // below would read it again (#114: one language read per session).
  if (pokiLocale.value) return pokiLocale.value
  const sdk = getSdk()
  if (!sdk) return null
  try {
    const raw = sdk.getLanguage?.()
    // The whole tag: `main.ts` maps it region-aware (pt-PT, zh-TW).
    const code = typeof raw === 'string' ? raw.trim() : ''
    if (code) pokiLocale.value = code
    return code || null
  } catch (e) {
    warn('getLanguage threw', e)
    return null
  }
}

/**
 * Idempotent SDK boot. Safe to call from several entry points (`main.ts`, the
 * AdProvider's `init()`); they all join the same promise, so `PokiSDK.init()`
 * runs exactly once per page load. (Calling it twice only warns and returns the
 * original promise, but we don't rely on that.)
 */
export const pokiPlugin = (): Promise<void> => {
  if (initPromise) return initPromise

  // Armed SYNCHRONOUSLY, before the await below: a player who taps during the
  // splash must still count as the first interaction that releases the gameplay
  // bracket (see `armFirstInteraction`).
  armFirstInteraction()

  initPromise = (async () => {
    ensureScriptTag()
    const sdk = await waitForSdk()
    if (!sdk) {
      warn('SDK never appeared — continuing without Poki (game stays playable)')
      return
    }

    readPokiLanguage()
    try {
      pokiDeviceCategory.value = sdk.getDeviceInfo?.().category ?? null
    } catch (e) {
      warn('getDeviceInfo threw', e)
    }

    // `setDebug(true)` is IGNORED on *.poki-gdn.com / gdn.poki.com and the
    // attempt is REPORTED to Poki as a `debugTrueInProduction` event. Never let
    // it out of dev.
    if (import.meta.env.DEV) {
      try { sdk.setDebug?.(true) } catch { /* non-fatal */ }
    }

    try {
      await sdk.init({})
    } catch (e) {
      // Documented behaviour: "Initialized, something went wrong, load your game
      // anyway." The core script has loaded regardless, so the real methods are
      // live from here.
      warn('init() rejected — booting the game anyway', e)
    }

    isPokiSdkActive.value = true

    // Mobile / tablet: poki.com draws its nav pill over our HUD's top-left
    // corner (the HP / energy bars). Keep it clear — see `platforms/poki/pill.ts`.
    if (pokiDeviceCategory.value === 'mobile' || pokiDeviceCategory.value === 'tablet') {
      stopPillPlacement ??= startPillPlacement(pokiMovePill)
    }
  })()

  return initPromise
}

// ─── Loading bracket ────────────────────────────────────────────────────────

let loadingFinishedSent = false

/**
 * The ONE strictly-required SDK call. Fired from `FLogoProgress.vue` on the
 * splash-resolved edge — the same edge that drives CrazyGames' `loadingStop`,
 * Playgama's `game_ready`, GamePix's `gameLoaded` and Yandex's
 * `LoadingAPI.ready()`.
 *
 * `gameLoadingStart()` and `gameLoadingProgress()` are `() => {}` in the v2
 * core — the loading bar is ours to drive, and there is nothing to report into.
 *
 * It is also the first half of the bracket-release gate below: Poki's documented
 * order is `gameLoadingFinished()` → `gameplayStart()`, and the Inspector flags
 * a start that arrives before it.
 */
export const pokiGameLoadingFinished = (): void => {
  if (loadingFinishedSent) return
  const sdk = getSdk()
  if (!sdk) return
  loadingFinishedSent = true
  try { sdk.gameLoadingFinished() } catch (e) { warn('gameLoadingFinished threw', e) }
  // The game may already be asking to play (the scene mounts under the splash),
  // in which case the bracket has been held in state and can now be sent.
  tryOpenBracket()
}

// ─── Gameplay bracket (bad-event-safe, interaction-gated) ───────────────────
//
// The bracket has TWO release gates on top of the bad-event guard, both of which
// the Poki Inspector's event log checks:
//
//   1. `gameLoadingFinished()` must have been sent. The documented order is
//      loading-finished → gameplayStart, and the Inspector marks a start that
//      arrives before it as an error.
//
//   2. The player must have INTERACTED. Poki's requirement is that the first
//      `gameplayStart()` marks the player actually starting to play — not the
//      loader finishing. It is also what conversion-to-play (the Web Fit Test's
//      65 % gate) is measured on, so a start fired at load time counts every
//      bounced loader visit as a "play" and quietly poisons the one metric the
//      funnel gates on.
//
// Until both are true a requested start is HELD IN STATE, not dropped: the game
// keeps reporting whether it wants gameplay, and the moment the last gate opens
// the bracket is sent — if it is still wanted. That is also what removes the
// unmatched `gameplayStop` the Inspector was showing: a stop is only ever sent
// when a start actually reached the SDK, so a bracket that opened and closed
// while still gated emits nothing at all.

type Bracket = 'idle' | 'playing'

/** What the GAME wants — not necessarily what the SDK has been told. */
let bracket: Bracket = 'idle'
/** Whether the currently-open bracket actually reached the SDK. Guards against
 *  emitting a stop that has no matching start. */
let startEmitted = false
let lastStopEmittedAt = 0
let pendingStart: ReturnType<typeof setTimeout> | null = null
/** Gate 2: set on the player's first real input (see `armFirstInteraction`). */
let firstInteractionSeen = false
let detachInteractionListeners: (() => void) | null = null

const emitStart = (): void => {
  const sdk = getSdk()
  if (!sdk) return
  try { sdk.gameplayStart() } catch (e) { warn('gameplayStart threw', e) }
}

const emitStop = (): void => {
  const sdk = getSdk()
  if (!sdk) return
  try { sdk.gameplayStop() } catch (e) { warn('gameplayStop threw', e) }
  lastStopEmittedAt = performance.now()
}

/** Both release gates. Until these are true nothing is sent to the SDK. */
const bracketMayOpen = (): boolean => loadingFinishedSent && firstInteractionSeen

/**
 * Has this document had a real user gesture yet, according to the BROWSER?
 *
 * `navigator.userActivation.hasBeenActive` is sticky for the life of the
 * document and is only ever set by a trusted input event inside this frame
 * (activation in the Poki page around us does not propagate into a cross-origin
 * game iframe). It catches the gesture the listeners were armed too late for:
 * a tap that landed while the entry chunk was still parsing, before
 * `pokiPlugin()` ran. Without it that player had already interacted and the
 * gate demanded a SECOND tap — exactly the conversion cost the gate must not
 * have. Optional-chained: Safari only shipped it in 16.4, and where it is
 * missing the listeners are the whole gate.
 */
const hasStickyActivation = (): boolean => {
  try {
    return typeof navigator !== 'undefined' && navigator.userActivation?.hasBeenActive === true
  } catch {
    return false
  }
}

/**
 * Send the start if the game still wants it, the gates are open, and the SDK's
 * 50 ms bad-event window has cleared. Called from every edge that can change any
 * one of those three inputs; a no-op whenever it is not yet the moment.
 */
const tryOpenBracket = (): void => {
  if (bracket !== 'playing' || startEmitted || pendingStart) return
  // Ask the browser before declaring the gate shut — see `hasStickyActivation`.
  if (!firstInteractionSeen && hasStickyActivation()) markInteracted()
  if (!bracketMayOpen()) return

  const since = performance.now() - lastStopEmittedAt
  if (lastStopEmittedAt === 0 || since >= MIN_EVENT_GAP_MS) {
    startEmitted = true
    emitStart()
    return
  }

  pendingStart = setTimeout(() => {
    pendingStart = null
    if (bracket !== 'playing') return
    startEmitted = true
    emitStart()
  }, MIN_EVENT_GAP_MS - since)
}

/** Inputs that count as "the player started playing". `pointerdown` covers mouse
 *  and touch on every browser this game ships to; `touchstart` is belt-and-braces
 *  for older mobile Safari, and `keydown` covers desktop keyboard play. The UP
 *  edges are there for a touch that went down before the listeners were armed
 *  (during the splash): a touch grants the browser's user activation on the up
 *  edge, and without these nothing would notice until the player's next touch. */
const INTERACTION_EVENTS = ['pointerdown', 'touchstart', 'keydown', 'pointerup', 'touchend'] as const

/**
 * Listen for the player's first input. Armed from `pokiPlugin()` SYNCHRONOUSLY,
 * before it awaits the SDK, so a tap during the splash still counts — and a tap
 * that landed even earlier, before this ran at all, is read off the browser's
 * sticky activation instead (see `hasStickyActivation`).
 *
 * Capture phase + passive: the game's own input handling must be unaffected, and
 * `passive` keeps this off the scroll-blocking path. Capture on `window` also
 * means a canvas handler calling `stopPropagation()` cannot hide the gesture.
 *
 * TRUSTED EVENTS ONLY. Poki's rule is that the first `gameplayStart()` follows a
 * real player interaction; a synthetic `dispatchEvent` — from the game's own
 * code, a library, or a harness driving the page from inside — is not one, and
 * must not open the bracket. (That is also why the specs open the gate through
 * `notePokiFirstInteraction()` rather than by dispatching: jsdom cannot produce
 * a trusted event.)
 */
const armFirstInteraction = (): void => {
  if (typeof window === 'undefined') return
  if (firstInteractionSeen || detachInteractionListeners) return

  // Asked first: a player who already tapped needs no listener at all.
  if (hasStickyActivation()) {
    markInteracted()
    return
  }

  const onInteract = (e: Event): void => {
    if (!e.isTrusted) return
    notePokiFirstInteraction()
  }
  for (const type of INTERACTION_EVENTS) {
    window.addEventListener(type, onInteract, { capture: true, passive: true })
  }
  detachInteractionListeners = () => {
    for (const type of INTERACTION_EVENTS) {
      window.removeEventListener(type, onInteract, { capture: true })
    }
    detachInteractionListeners = null
  }
}

/** Open gate 2 and drop the listeners. Does NOT try to emit — callers decide. */
const markInteracted = (): void => {
  firstInteractionSeen = true
  detachInteractionListeners?.()
}

/**
 * Mark the player as having interacted, releasing gate 2. Wired to a global
 * (trusted-only) listener by `pokiPlugin()`, and exported so a call site can
 * declare a more specific "this was real gameplay input" moment if the global
 * one ever proves too generous. Idempotent.
 *
 * Only ever call it from a player-driven path. Calling it from a timer, a
 * lifecycle hook or an SDK callback defeats the whole point of the gate.
 */
export const notePokiFirstInteraction = (): void => {
  if (firstInteractionSeen) return
  markInteracted()
  tryOpenBracket()
}

/**
 * Report that gameplay is live. Poki measures conversion-to-play on the FIRST
 * start that reaches the SDK, so this should be called as soon as the player can
 * act — not behind a menu. It is not forwarded until the player has actually
 * interacted and the loading bracket has closed (see the gates above).
 *
 * Idempotent, and never emits inside the SDK's 50 ms bad-event window: a start
 * that lands too soon after a stop is deferred rather than dropped.
 */
export const pokiGameplayStart = (): void => {
  if (bracket === 'playing') return
  bracket = 'playing'
  tryOpenBracket()
}

/**
 * Close the gameplay bracket: pause, modal, result screen, defeat, ad showing.
 * Emitted SYNCHRONOUSLY (never deferred) so it always precedes an ad request.
 *
 * Emits NOTHING when the matching start never reached the SDK — whether it was
 * still waiting on a release gate or sitting in the guard-window timer. An
 * unmatched `gameplayStop` is exactly what the Inspector was reporting before
 * the gates existed.
 */
export const pokiGameplayStop = (): void => {
  if (bracket === 'idle') return
  bracket = 'idle'

  if (pendingStart) {
    clearTimeout(pendingStart)
    pendingStart = null
  }
  if (!startEmitted) return

  startEmitted = false
  emitStop()
}

/** Test seam — resets the bracket state machine between specs. */
export const __resetPokiGameplayBracketForTests = (): void => {
  if (pendingStart) clearTimeout(pendingStart)
  detachInteractionListeners?.()
  stopPillPlacement?.()
  stopPillPlacement = null
  pendingStart = null
  bracket = 'idle'
  startEmitted = false
  lastStopEmittedAt = 0
  loadingFinishedSent = false
  firstInteractionSeen = false
}

// ─── Ads ────────────────────────────────────────────────────────────────────

/**
 * Interstitial. Resolves when the ad finished, errored, or was never shown —
 * never rejects.
 *
 * POSITION IS IMPLICIT: the SDK reports this as a PREROLL until the first
 * `gameplayStart()` and a MIDROLL after it (`__gameStarted ? midroll : preroll`
 * in the core). The first-play placement this project fires before the opening
 * wave therefore lands as a preroll, which is what Poki wants.
 *
 * `onImpression` is invoked ONLY when a video ad genuinely opens. A no-fill
 * resolves without calling it — which is what `managesMidgameAudio: true` on the
 * provider exists to exploit: the win/lose stinger survives an unfilled break.
 */
export const showMidgameAdPoki = async (onImpression?: () => void): Promise<void> => {
  const sdk = getSdk()
  if (!sdk || !isPokiSdkActive.value) return
  try {
    await sdk.commercialBreak(() => {
      try { onImpression?.() } catch (e) { warn('onImpression threw', e) }
    })
  } catch (e) {
    warn('commercialBreak threw', e)
  }
}

/**
 * Rewarded video. Resolves `true` ONLY when the reward is earned.
 *
 * `size` is undocumented but real: 'small' | 'medium' | 'large' plays 1 | 2 | 3
 * ads back to back. We stay on 'small' — this game's reward (the ×3 coin
 * multiplier on the result screen) is single-ad sized, and chaining videos for
 * the same payout is the kind of thing Poki's monetization review pushes back on.
 *
 * Returns `false` when the SDK has not initialised — matching the loader shim's
 * own stub, so callers behave identically either way. The provider keeps the
 * button hidden until then, so a player should never reach this branch.
 */
export const showRewardedAdPoki = async (
  size: PokiRewardedSize = 'small',
  onImpression?: () => void
): Promise<boolean> => {
  const sdk = getSdk()
  if (!sdk || !isPokiSdkActive.value) return false
  try {
    return await sdk.rewardedBreak({
      size,
      onStart: () => {
        try { onImpression?.() } catch (e) { warn('onImpression threw', e) }
      }
    })
  } catch (e) {
    warn('rewardedBreak threw', e)
    return false
  }
}

/**
 * Mirror the player's own mute onto the ad video, so an ad isn't the loudest
 * thing on the page for someone who muted the game. Both calls are undocumented
 * but present in the shipped core, and both no-op under `__poki_no_ads`.
 */
export const syncPokiAdVolume = (volume: number): void => {
  const sdk = getSdk()
  if (!sdk) return
  try {
    if (volume <= 0) sdk.muteAd?.()
    else sdk.setVolume?.(volume)
  } catch (e) { warn('ad volume sync failed', e) }
}

// ─── Analytics / errors / chrome ────────────────────────────────────────────

const MEASURE_FORBIDDEN = /[/^]/
/** The characters the SDK lets through in a measure value (poki-sdk.js, Dec 2026). */
const MEASURE_CHARS = /^[A-Za-z0-9 \-_:.+|]*$/

/**
 * Why the SDK would drop this measure row, or null when it takes it. The SDK
 * refuses (console.error, counted on P4D's Errors page) a row with an empty
 * category or what, a character outside `A-Z a-z 0-9 space - _ : . + |`, or
 * MORE THAN TWO runs of digits across the three values joined: 2.5.1 sent
 * `lesson | r0-done-0-5s` (three runs) and not one lesson or dwell row arrived
 * (534 errors in one day's playtests).
 */
export const measureProblem = (category: string, what: string, action: string): string | null => {
  if (!category || !what) return 'category and what are required'
  const vals = [category, what, action]
  if (vals.some((v) => MEASURE_FORBIDDEN.test(v) || !MEASURE_CHARS.test(v))) return 'a character the SDK refuses'
  if (vals.join(' ').split(/\d+|\{n\}/i).length - 1 > 2) return 'more than 2 numbers'
  return null
}

/**
 * Progression + interaction funnels, e.g.
 *   pokiMeasure('wave', String(wave), 'start' | 'complete' | 'fail')
 *   pokiMeasure('rewarded', 'respin', 'visible' | 'interact')
 *
 * Rules: `/` and `^` are rejected outright by the SDK; a `start` must be
 * followed by exactly one of `complete`/`fail`; pair `visible` with `interact`;
 * keep the values stable across versions or the funnels break.
 *
 * NEVER measure an ad impression — the SDK tracks those itself and a duplicate
 * corrupts the report.
 */
export const pokiMeasure = (category: string, what: string, action: string): void => {
  const sdk = getSdk()
  if (!sdk) return
  const problem = measureProblem(category, what, action)
  if (problem) {
    warn(`measure() row refused (${problem}) —`, category, what, action)
    return
  }
  try { sdk.measure(category, what, action) } catch (e) { warn('measure threw', e) }
}

/** Feeds P4D's 24-hour Error Scanner. Wired to the app's global error handlers
 *  in `main.ts`. Must never throw — it runs from inside an error path. */
export const pokiCaptureError = (err: unknown): void => {
  const sdk = getSdk()
  if (!sdk) return
  try { sdk.captureError(err) } catch { /* swallow: never fail while reporting */ }
}

/**
 * Move Poki's mobile nav pill off the game's top HUD. The pill is 46×62 px on
 * narrow screens / 92×64 px on wide ones and sits at the top of the canvas;
 * the platform default is `movePill(0, 24)`. Implemented as a
 * `window.top.postMessage`, so it silently no-ops outside the Poki wrapper —
 * harmless in the Inspector and in dev.
 */
export const pokiMovePill = (topPercent: number, topPx: number): void => {
  const sdk = getSdk()
  if (!sdk) return
  try {
    sdk.movePill?.(Math.min(50, Math.max(0, topPercent)), topPx)
  } catch (e) {
    warn('movePill threw', e)
  }
}
