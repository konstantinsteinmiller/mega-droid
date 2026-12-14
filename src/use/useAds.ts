// Single entry point for ad placements. Picks a provider at module load
// time based on build flags and re-exports a stable surface
// (`isAdsReady`, `showRewardedAd`, `showMidgameAd`, `initAds`) that the
// four in-game ad placements bind to without caring which backend is
// live.
//
// Provider selection:
//   • `isCrazyWeb` build        → CrazyGames SDK (gate also requires
//                                  `isCrazyGamesFullRelease` inside the
//                                  provider)
//   • `isGameDistribution` build → GameDistribution.com SDK
//   • `showMediatorAds && isNative` → Unity LevelPlay (Tauri plugin)
//   • everything else           → Noop (ads UI hidden, calls inert)
//
// The CrazyGames SDK is still initialised directly from `main.ts` — it
// has to run before the SaveManager hydrates. LevelPlay and GameDistribution
// init happen after mount via `initAds()` — LevelPlay because the native
// side needs the Android Activity / iOS ViewController to be alive,
// GameDistribution because the SDK script is dynamically injected and we
// don't want to pay that latency on the boot critical path.
import { computed, ref } from 'vue'
import { isCrazyWeb, isWaveDash, isItch, isGlitch, isGameDistribution, isPlaygama, isGamepix, isGameMonetize, isYandex, isPoki, isKongregate, isNative, showMediatorAds } from '@/use/useUser'
import type { AdProvider } from './ads/types'
import { resolveAdProvider } from '@/platforms/resolveAdProvider'
import { isRewardedThrottled, recordRewardedGranted } from '@/use/useRewardedThrottle'
import { isAdShowing, isGamePaused, acquireAppPause } from '@/use/useGamePause'
import { installGamePauseAudio } from '@/use/useGamePauseAudio'
import { __audioDebugSnapshot, killOneShotSfx } from '@/use/useAssets'
import { isDebug } from '@/use/useMatch'
import { forceStopMusic } from '@/use/useSound'

const provider: AdProvider = resolveAdProvider({
  flags: { isCrazyWeb, isWaveDash, isItch, isGlitch, isGameDistribution, isPlaygama, isGamepix, isGameMonetize, isYandex, isPoki, isKongregate },
  showMediatorAds,
  isNative
})

// Wire the universal pause gate → audio-suspend orchestrator at module
// load. `useAds` is imported by `main.ts` on every build, so this guarantees
// the audio mute is armed before any ad can show — even if `main.ts`'s
// explicit install is ever reordered. Idempotent: the orchestrator installs
// a single subscriber no matter how many callers invoke it.
installGamePauseAudio()

const TAG = '[ads]'

/** Debug-gated info log for the ad lifecycle (START/END). Fires on every ad,
 *  so gate it behind `isDebug` (set via the `cmarc` cheat or
 *  `localStorage.setItem('debug','true')`). The ERROR `console.warn`s on the
 *  cut-off path stay unconditional. */
const dlog = (...args: unknown[]): void => {
  if (isDebug.value) console.info(...args)
}

export const adProviderName = provider.name
// `isAdsReady` is the coarse "SDK initialised" gate. Most placements
// should NOT bind directly to it — they want a per-format readiness
// flag that flips false when no ad is currently loaded, so the UI
// disappears instead of offering a button that does nothing on tap.
export const isAdsReady = computed(() => provider.isReady.value)
// Throttle ride-along: when the player has already watched
// `MAX_REWARDED` rewarded videos in the trailing 10-min window, we
// flip `isRewardedReady` false so every reward placement
// (RouletteWheel respin, AdRewardButton, 2x speed boost) hides — the
// same UX as a no-fill SDK state. Anti-abuse for kids audience: caps
// the watch-only reward farming pattern.
export const isRewardedReady = computed(() =>
  provider.isRewardedReady.value && !isRewardedThrottled.value
)
export const isInterstitialReady = computed(() => provider.isInterstitialReady.value)
/** The provider's consent platform wants a way back into the player's privacy
 *  choice (LevelPlay + Google UMP, GDPR regions only) — the Options menu shows
 *  a "Privacy settings" entry while this is true. */
export const privacyOptionsRequired = computed(() => provider.privacyOptionsRequired?.value ?? false)
export const showPrivacyOptions = (): Promise<void> => provider.showPrivacyOptions?.() ?? Promise.resolve()
/** True once the active ad provider has detected a browser-extension
 *  ad-blocker (uBlock, AdGuard, Brave Shields, etc.). Drives the
 *  shared `AdsBlockedModal`. Always false on native builds. */
export const isAdsBlocked = computed(() => provider.isAdsBlocked.value)

/**
 * Toggled true by `showRewardedAd()` when the rewarded show resolved
 * `false` AND the active provider has detected an ad-blocker. The
 * `AdsBlockedModal` v-if's on this flag and exposes a dismiss action
 * via `dismissAdsBlockedModal()`.
 *
 * Only the REWARDED path triggers the modal — interstitial / midgame
 * ads aren't user-initiated, so a missed one shouldn't surface a
 * blocking explainer mid-game. The blocker flag itself still flips
 * true via that path so the modal will fire on the player's next
 * watch-ad tap.
 */
export const isAdsBlockedModalShown = ref(false)

// While the modal is up the game must STAY paused — the rewarded show
// already dropped its own `isAdShowing` gate by the time we surface this, so
// without an explicit hold the game would resume the instant the modal
// appeared (QA: "it resumes behind the modal; it should only resume on
// close"). We take a refcounted app-pause and release it on dismiss, so the
// `isGamePaused` gate carries the freeze across the `isAdShowing` drop with
// no transient resume in between.
let adsBlockedPauseRelease: (() => void) | null = null

/** Surface the shared AdsBlockedModal AND freeze the game until it's
 *  dismissed. Idempotent — a second call while already shown is a no-op (no
 *  double-acquire of the pause). */
const showAdsBlockedModal = (): void => {
  if (adsBlockedPauseRelease) return
  isAdsBlockedModalShown.value = true
  adsBlockedPauseRelease = acquireAppPause()
}

export const dismissAdsBlockedModal = (): void => {
  isAdsBlockedModalShown.value = false
  adsBlockedPauseRelease?.()
  adsBlockedPauseRelease = null
}

export const initAds = (): Promise<void> => provider.init()

/**
 * Small wait after the audio kill so the audio thread has time to drain
 * the in-flight buffer before the SDK opens the ad overlay. `pause()` on
 * HTMLAudio and `suspend()` on the Web Audio context both apply
 * synchronously on the main thread, but the actual audio output can lag
 * by a buffer or two on some browsers / devices. GamePix QA explicitly
 * called this out: "wait for the music to be stopped before showing the
 * interstitial ad." 200ms is below human-perceptible delay yet covers the
 * largest audio buffer Chrome/Edge will hold.
 */
const AUDIO_DRAIN_MS = 200

// ─── The stuck-ad cap ───────────────────────────────────────────────────────
//
// Every provider here resolves its promise from SDK CALLBACKS — CrazyGames from
// `adFinished` / `adError`, Poki from `commercialBreak`, and so on. A callback
// that never fires is therefore a promise that never settles, and `await`ing it
// strands the caller forever.
//
// That is not hypothetical. It shipped: on Edge 132, whose Tracking Prevention
// is ON by default and blocks ad hosts mid-flight, the SDK accepted the request
// and then reported nothing. `GameScene.presentResult()` awaits the interstitial
// BEFORE revealing the win/lose overlay (deliberately — the ad must not land on
// top of the result screen), so the end screen simply never appeared, on death
// and on a boss kill alike. The game was not frozen; it was waiting on an ad
// that would never answer.
//
// Two caps, because "no answer" and "a real 30 s video" have to be told apart:
//
//   • AD_OPEN_MS  — the ad never reported OPENING. Treat as a no-fill and move
//     on. Providers signal the open edge through the `onImpression` callback.
//   • AD_MAX_MS   — it opened, but never reported finishing. A generous ceiling
//     that no legitimate interstitial reaches.
//
// Hitting either cap only releases the WAIT. The provider's own promise is left
// alone to settle whenever it likes; `isAdShowing` is dropped in the `finally`
// below either way, so audio and the loop always come back.
const AD_OPEN_MS = 6000
const AD_MAX_MS = 60000

/**
 * Resolve when `call` settles, or when the caps above expire — whichever comes
 * first.
 *
 * A provider REJECTION is re-thrown rather than swallowed, so the caller's
 * existing catch still logs the cut-off path: an SDK that reports an error is
 * behaving correctly and that stays visible in the console. Only the CAPS
 * resolve quietly — they exist for the SDK that reports nothing at all.
 */
const awaitAdBounded = (call: Promise<unknown>, hasOpened: () => boolean): Promise<void> =>
  new Promise<void>((resolve, reject) => {
    let settled = false
    let openTimer: ReturnType<typeof setTimeout> | undefined
    let maxTimer: ReturnType<typeof setTimeout> | undefined

    const clear = (): void => {
      clearTimeout(openTimer)
      clearTimeout(maxTimer)
    }

    const finish = (reason: string): void => {
      if (settled) return
      settled = true
      clear()
      if (reason !== 'settled') {
        console.warn(`${TAG} ad wait released by cap (${reason}) — the SDK never answered`)
      }
      resolve()
    }

    const fail = (e: unknown): void => {
      if (settled) return
      settled = true
      clear()
      reject(e)
    }

    call.then(() => finish('settled'), fail)
    openTimer = setTimeout(() => { if (!hasOpened()) finish('never opened') }, AD_OPEN_MS)
    maxTimer = setTimeout(() => finish('never finished'), AD_MAX_MS)
  })

export const showRewardedAd = async (): Promise<boolean> => {
  // Throttle gate: refuse the SDK call once the player has burned
  // their 10-min budget. Returning `false` here matches the
  // contract callers already handle (no grant). The reward UI is
  // already hidden via `isRewardedReady`, so this branch only fires
  // if a placement somehow bypassed that check.
  if (isRewardedThrottled.value) return false
  // Flip `isAdShowing` BEFORE the await. It OR's into `isGamePaused`,
  // which the audio orchestrator (`useGamePauseAudio`) watches with
  // `flush: 'sync'` — so the renderer pause AND the audio suspend both
  // fire inside THIS call stack, before the SDK call yields. GamePix's
  // rewarded ad opens its overlay synchronously and never fires the
  // platform pause callback for rewarded placements, so this flip is the
  // only signal that mutes audio + physics underneath the ad.
  // Kill any in-flight one-shot SFX before requesting the ad so nothing tails
  // into it (the ctx-suspend below only freezes Web Audio; an early gate-drop
  // would otherwise let a stray one-shot resume under the ad).
  forceStopMusic()
  killOneShotSfx()
  dlog(`${TAG} ▶ rewarded START (provider=${provider.name})`)
  isAdShowing.value = true
  try {
    // Same drain the midgame path takes, and for the same reason GamePix QA
    // gave us: `suspend()` and `pause()` apply synchronously on the main
    // thread, but the audio device can still be holding a buffer or two. The
    // rewarded path was skipping it purely because it was written first — a
    // player who claims the ×3 on a stage-clear jingle would hear the tail cut
    // into the ad exactly as they would have on a midgame.
    await new Promise((r) => setTimeout(r, AUDIO_DRAIN_MS))
    // Bounded like the interstitial below — a rewarded that never answers would
    // otherwise hold `adInFlight` forever, leaving the button dead and the game
    // paused behind a video that never plays.
    let opened = false
    let granted = false
    const call = provider.showRewardedAd(() => { opened = true })
    call.then((ok) => { granted = ok }, () => { granted = false })
    await awaitAdBounded(call, () => opened)
    if (granted) {
      recordRewardedGranted()
    } else if (provider.isAdsBlocked.value && !provider.ownsAdBlockUi) {
      // Skip the shared modal when the SDK shows its own ad-blocker notice
      // (CrazyGames) — stacking two popups was flagged by CG QA.
      showAdsBlockedModal()
    }
    dlog(`${TAG} ⏹ rewarded END (provider=${provider.name}, granted=${granted})`)
    return granted
  } catch (e) {
    // Defensive: provider contract is not to reject, but if a backend
    // throws (SDK error, network) we still drop the pause gate so audio +
    // gameplay resume — the "cut off due to error" case QA called out.
    console.warn(`${TAG} ✖ rewarded ERROR (provider=${provider.name}) — resuming`, e)
    return false
  } finally {
    // Dropping `isAdShowing` clears the gate (assuming no other reason is
    // active) → orchestrator resumes audio synchronously, render loop
    // restarts. Runs on success, no-fill, AND the throw path above.
    isAdShowing.value = false
  }
}

export const showMidgameAd = async (): Promise<void> => {
  // The audio kill: hard-stop the music, cut every in-flight one-shot SFX so
  // nothing tails into the ad, and flip the pause gate (`isAdShowing` →
  // `isGamePaused`, which `useGamePauseAudio` watches with `flush: 'sync'` to
  // suspend Web Audio + pause every tracked HTMLAudio in this same call
  // stack). Hard-stopping the music means it's never queued for auto-resume,
  // so it can't restart UNDER the ad; the next round's `startBattleMusic()`
  // brings it back.
  const killAudioForAd = (): void => {
    forceStopMusic()
    killOneShotSfx()
    isAdShowing.value = true
  }
  // Set from the provider's impression callback: the ad genuinely opened, so the
  // short "never opened" cap must not fire on a real video.
  let opened = false
  try {
    if (provider.managesMidgameAudio) {
      // Provider mutes audio only when the ad ACTUALLY opens — it invokes
      // `killAudioForAd` from its impression callback. A no-fill (Yandex
      // flashes the container open + closed, or it never opens) therefore
      // leaves the win/lose result stinger + music untouched, instead of
      // cutting them for an ad the player never saw. The reward-screen
      // interstitial is already delayed by REWARD_AD_DELAY_MS in GameScene so
      // the sound gets its window before we even request the ad.
      killAudioForAd()
      await new Promise<void>((resolve) => setTimeout(resolve, AUDIO_DRAIN_MS))
      dlog(`${TAG} ▶ interstitial START (provider=${provider.name}, mute-on-open)`)
      await awaitAdBounded(
        provider.showMidgameAd(() => { opened = true; killAudioForAd() }),
        () => opened
      )
    } else {
      // Default: kill audio BEFORE the SDK shows. GamePix-style SDKs resolve
      // `interstitialAd()` before the ad visually closes, so up front is the
      // only safe moment to mute; then yield AUDIO_DRAIN_MS so the audio
      // thread flushes its buffer before the ad layer paints (GamePix
      // submission is rejected if any background audio is still audible).
      killAudioForAd()
      await new Promise<void>((resolve) => setTimeout(resolve, AUDIO_DRAIN_MS))
      dlog(`${TAG} ▶ interstitial START (provider=${provider.name})`)
      await awaitAdBounded(
        provider.showMidgameAd(() => { opened = true }),
        () => opened
      )
    }
    dlog(`${TAG} ⏹ interstitial END (provider=${provider.name})`)
  } catch (e) {
    // Same "cut off due to error" safety net as the rewarded path: never
    // leave the game muted/paused if the interstitial backend throws.
    console.warn(`${TAG} ✖ interstitial ERROR (provider=${provider.name}) — resuming`, e)
  } finally {
    isAdShowing.value = false
  }
}

// ⚠️ TEMP TEST HARNESS (remove before commit) ──────────────────────────────
// Deterministic verification of the universal pause+mute gate WITHOUT a live
// ad SDK. From the browser console / Chrome DevTools MCP, with a battle
// running and music playing:
//     window.__audioDebug()             // snapshot before  → audioCtxState:'running'
//     await window.__testInterstitial() // holds the gate for 5s
//     window.__audioDebug()             // snapshot during  → suspended + paused
// During the hold: `isGamePaused` is true (render loop early-returns in
// GameScene) and the AudioContext is suspended + every tracked HTMLAudio is
// paused (no music, no SFX). This mirrors EXACTLY what `showMidgameAd` does
// around a real interstitial — only the provider/SDK call is replaced by a
// timer, so it isolates the gate from SDK promise-timing quirks.
// Gated on `import.meta.env.DEV`, so it is dead-code-eliminated from every
// production/platform build.
if (import.meta.env.DEV && typeof window !== 'undefined') {
  const w = window as unknown as Record<string, unknown>
  w.__testInterstitial = async (ms = 5000): Promise<void> => {
    console.info(`${TAG} [TEST] ▶ fake interstitial START — holding gate ${ms}ms`)
    isAdShowing.value = true
    try {
      await new Promise((resolve) => setTimeout(resolve, ms))
    } finally {
      isAdShowing.value = false
      console.info(`${TAG} [TEST] ⏹ fake interstitial END — gate released`)
    }
  }
  w.__audioDebug = () => {
    const snap = {
      isGamePaused: isGamePaused.value,
      isAdShowing: isAdShowing.value,
      ...__audioDebugSnapshot()
    }
    console.info(`${TAG} [TEST] audio snapshot`, snap)
    return snap
  }
}

const useAds = () => ({
  adProviderName,
  isAdsReady,
  isRewardedReady,
  isInterstitialReady,
  initAds,
  showRewardedAd,
  showMidgameAd
})

export default useAds
