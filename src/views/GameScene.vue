<template lang="pug">
  div.scene-root(:class="{ 'small-pf': playfieldStyle, 'weak-fx': CALM_HUD }")
    div.canvas-host(ref="canvasHost" :style="playfieldStyle")
    //- The mission's gestures, and the walk through the lab (#173).
    div.input-surface(v-show="flow.screen === 'mission' || flow.screen === 'hub'" ref="surface")
    div.hud-layer(v-if="flow.screen === 'mission'" :class="{ cine: hud.phase === 'beamOut' || hud.introCine || (hud.freezeKind && hud.freezeFrame !== 'fp') }")
      MissionHud(@pause="openPause")
    HubScreen(v-else-if="flow.screen === 'hub'" @options="optionsOpen = true")
    CutsceneLayer(v-else-if="flow.screen === 'intro'")
    EndingLayer(v-else-if="flow.screen === 'ending'")
    DebriefLayer(v-else-if="flow.screen === 'debrief'")
    //- After an ad the mouse is free and a browser only re-captures on a
    //- click: the run waits under this veil until the player gives one.
    div.relock(
      v-if="relockVeil"
      role="button"
      tabindex="0"
      :aria-label="t('tips.capture')"
      @pointerdown.prevent.stop="relock"
      @keydown.enter.prevent="relock"
    )
      div.relock-glyph
        InputGlyph(kind="mouse" button="left" :click="true" :no-key="true")
    MissionOverlays(v-if="flow.screen === 'mission'")
    SceneBubble(v-if="flow.screen === 'mission' || flow.screen === 'hub' || flow.screen === 'ending' || flow.screen === 'debrief'")
    GameModals(
      :options-open="optionsOpen"
      :can-replay-intro="INTRO_ENABLED && flow.screen === 'hub'"
      @options="optionsOpen = true"
      @close-options="optionsOpen = false"
      @replay-intro="onReplayIntro"
    )
    MissionLoading
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import InputGlyph from '@/components/hud/InputGlyph.vue'
import { loadMissionHud, loadMissionOverlays, loadGameModals, loadEndingLayer, loadDebriefLayer } from '@/game/lazy'
import { app } from '@/game/engine/app'
import { deviceClass } from '@/use/deviceProfile'
import { smallPlayfieldEnabled, measureInsets, playfieldOffset, type PlayfieldInsets } from '@/game/engine/smallPlayfield'
import {
  attachInput, isPointerLocked, releasePointerLock, requestPointerLock, unlockedRecently
} from '@/game/engine/input'
import { loadKeyboardLayout } from '@/game/engine/keyLabels'
import { actionForCode } from '@/game/engine/keyBindings'
import { hubTab } from '@/components/hub/hubLesson'
import { hubDialog, hubUi } from '@/game/state/hubUi'
import { input, adoptBootMode, currentMission, currentHub } from '@/game/boot'
import { flow, startMission, storyFor, goHub, replayIntro, INTRO_ENABLED } from '@/game/flow'
import { botActive } from '@/game/bot/state'
import { toggleHelp } from '@/game/help'
import { hud } from '@/game/state/hud'
import { profile } from '@/game/state/profile'
import { chargeHum } from '@/game/audio/synth'
import { CHARGE_L2 } from '@/game/sim/stats'
import { isGamePaused, isAdShowing, isVisibilityHidden, isPlatformPaused, acquireAppPause } from '@/use/useGamePause'
import { isAnyModalOpen } from '@/use/useModalState'
import { isCrazyGameplayLive, isGameplayLive, syncGameplayLifecycle, type GameplayLiveInputs } from '@/use/useGameplayLifecycle'
import { startGameMusic } from '@/use/useSound'
import { armNavigationGuard, disarmNavigationGuard } from '@/use/useBrowserGuard'
import { registerGameCheats } from '@/game/cheats'
import SceneBubble from '@/components/story/SceneBubble.vue'
import HubScreen from '@/components/hub/HubScreen.vue'
import { englishVoice, hasOwnVoice } from '@/use/useEnglishVoice'
import { currentLocale } from '@/game/audio/voice'
import MissionLoading from '@/components/hud/MissionLoading.vue'
import CutsceneLayer from '@/components/story/CutsceneLayer.vue'
import { cine, holdToSkip, openGate, skipCutscene } from '@/game/story/cine'

/**
 * The one game view. Hosts the canvas, the gesture surface and whichever UI
 * the flow is in — the mission HUD or the hub — plus every modal. Modals
 * acquire the pause gate (FModal → useModalState), and the loop is suspended
 * while any pause reason holds (ads, modals, platform pause, hidden tab).
 */
registerGameCheats()

const canvasHost = ref<HTMLElement | null>(null)
const surface = ref<HTMLElement | null>(null)
const optionsOpen = ref(false)

// The smaller playfield (weak touch devices, behind a build flag): during live
// play the canvas leaves out the strips the HUD covers.
const SMALL_PF = smallPlayfieldEnabled()
// Weak devices: the HUD's always-running decorative loops stand still (see
// the global style block below). `?hudfx=off|on` forces it.
const CALM_HUD = ((): boolean => {
  const q = new URLSearchParams(window.location.search).get('hudfx')
  return q === 'off' ? true : q === 'on' ? false : deviceClass() === 'weak'
})()
const pfInsets = ref<PlayfieldInsets>({ top: 0, bottom: 0 })
const playfieldStyle = computed(() => {
  const i = pfInsets.value
  if (!SMALL_PF || flow.screen !== 'mission' || hud.phase !== 'play' || (!i.top && !i.bottom)) return null
  return { top: `${i.top}px`, bottom: `${i.bottom}px` }
})
watch(playfieldStyle, (st) => { playfieldOffset.top = st ? pfInsets.value.top : 0 }, { immediate: true })
let pfTimer = 0
const remeasurePlayfield = () => {
  if (flow.screen !== 'mission') return
  const next = measureInsets()
  if (next.top !== pfInsets.value.top || next.bottom !== pfInsets.value.bottom) pfInsets.value = next
}
let detachInput: (() => void) | null = null
/** How long back / close stay guarded after the capture is LOST (ms). */
const LOCK_LOSS_GRACE_MS = 2500

/** Options → Replay intro: close the sheet, then play it (it ends in the hub). */
const onReplayIntro = () => {
  optionsOpen.value = false
  replayIntro()
}

/** The lab's walk, with no panel, dialog or film over it (#204). */
const hubWalking = (): boolean => flow.screen === 'hub' && hubTab.value === 'missions' && !hubDialog.open && !hubUi.cine

const openPause = () => {
  if (flow.modal) return
  if (flow.screen === 'mission' && hud.phase === 'play') flow.modal = 'pause'
  // The 3D lab pauses too: it had no menu at all, and no way to leave.
  else if (hubWalking()) flow.modal = 'pause'
}

/** A key typed into a form field is text, not a game key. */
const typing = (e: KeyboardEvent): boolean => {
  const tag = (e.target as HTMLElement | null)?.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

const onKey = (e: KeyboardEvent) => {
  // Esc closes Options first (settings apply as they change, so it is the
  // SAVE & CLOSE button). It used to shut the pause menu UNDER it instead.
  if (e.code === 'Escape' && optionsOpen.value) {
    e.preventDefault()
    if (!e.repeat) optionsOpen.value = false
    return
  }
  // F1 and "?" are the HUD's "?" button (the controls legend): a captured
  // mouse has no cursor to click it with. `e.key` so "?" is found on every
  // layout. Both keys are the game's here: F1 never opens the browser's help.
  if (e.code === 'F1' || (e.key === '?' && !typing(e))) {
    e.preventDefault()
    if (!e.repeat) toggleHelp()
    return
  }
  // F2 is the mute key, toggled app-wide (`installMuteKey`); here it is just
  // not a game key (and never "any key" to the intro's start gate).
  if (e.code === 'F2' || e.key === 'F2') return
  // F4 during a kill-cam: kill-cams off (Options → Gameplay turns them back
  // on). Only then: F4 is nothing else of the game's.
  if (e.code === 'F4' && hud.freezeKind === 'kill') {
    e.preventDefault()
    if (!e.repeat) currentMission()?.killCamsOff()
    return
  }
  // The intro: any key skips it at once (from `SKIP_AFTER`; the cutscene
  // decides). Space never scrolls or presses a focused button here. There is
  // no pause menu over a cutscene, and no captured mouse.
  if (flow.screen === 'intro') {
    // The start gate: any key that the browser counts as a press starts the film.
    if (cine.gate) {
      if (!e.repeat) openGate()
      return
    }
    // Any key skips it (#Event-Analysis: a held Space was found by nobody).
    if (e.code === 'Space' && !typing(e)) e.preventDefault()
    if (!e.repeat && !typing(e)) skipCutscene()
    return
  }
  // While the mouse is captured, Esc belongs to the browser: it releases the
  // capture, and the lost capture opens the pause menu (`onLockLost`). The
  // same Esc must not then toggle the menu shut again.
  if (e.code === 'Escape' && (isPointerLocked() || unlockedRecently())) return
  // The bot playing a mission: Esc and P leave it running (the player only
  // takes the mouse back; the run, the focus and the keys stay the game's).
  if (botActive.value && flow.screen === 'mission' && !flow.modal && (e.code === 'Escape' || e.code === 'KeyP')) {
    e.preventDefault()
    return
  }
  // P pauses too, unless the player has bound it to an action (`keyBindings.ts`).
  // Esc is NOT a pause key: the browser uses it to leave fullscreen (portal
  // rule). It only closes an open pause menu; P opens and closes it.
  const closeOnly = e.code === 'Escape' && flow.modal === 'pause'
  if (closeOnly || (e.code === 'KeyP' && !actionForCode('KeyP'))) {
    // The hub's own Esc (closing a station's panel) has the key.
    if (e.defaultPrevented) return
    if (flow.modal === 'pause') flow.modal = ''
    else openPause()
  }
}

/** Space let go (or the window lost it, so its keyup never comes): the
 *  hold-to-skip ring empties. Harmless outside a cutscene. */
const onKeyUp = (e: KeyboardEvent) => {
  if (e.code === 'Space') holdToSkip(false)
}
const onWindowBlur = () => holdToSkip(false)

onMounted(async () => {
  if (!canvasHost.value || !surface.value) return
  app.attach(canvasHost.value)
  if (SMALL_PF) {
    pfTimer = window.setInterval(remeasurePlayfield, 1000)
    window.addEventListener('resize', remeasurePlayfield)
  }
  detachInput = attachInput(surface.value, input, {
    fireMode: () => currentMission()?.wantsFire() ?? false,
    // Capture the mouse only over live play: never under a modal or an ad.
    // The lab's hall in first person captures it too, as a mission does.
    // Never while the bot plays: the player's mouse stays free.
    canLock: () => !botActive.value && !flow.modal && !isGamePaused.value && (
      (flow.screen === 'mission' && (hud.phase === 'play' || hud.phase === 'beamIn')) ||
      (flow.screen === 'hub' && !!currentHub()?.wantsLock())),
    // Esc, alt-tab or a system dialog took the mouse back: pause, like
    // every desktop shooter.
    // Not while the bot plays: it plays on, the game keeps the keys.
    onLockLost: () => { if (!botActive.value) openPause() },
    // Browser gestures (Opera's rocker, gesture extensions) must not take
    // the player off the page while captured; a lost capture keeps the
    // guard a moment longer, since the stroke that broke it may still end.
    onLockChange: (locked, asked) => {
      if (locked) armNavigationGuard()
      else if (playLive.value) armNavigationGuard(false)
      else disarmNavigationGuard(asked ? 0 : LOCK_LOSS_GRACE_MS)
    }
  })
  void loadKeyboardLayout()
  app.setSuspended(isGamePaused.value)
  app.setWanted(true)
  // Music intent from the first frame; the context itself unlocks on the
  // first gesture (autoplay policy), and the gates keep it silent under ads.
  startGameMusic()
  window.addEventListener('keydown', onKey)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onWindowBlur)
  if (import.meta.env.DEV) {
    const w = window as unknown as Record<string, unknown>
    w.__game = { app, input, flow, startMission, storyFor, goHub, mission: currentMission }
    // The cinematic trailer's staging and autopilot seam (tools/cinematic-trailer).
    void import('@/game/trailer').then(t => t.installTrailerSeam())
    // A fumble on demand (QA, screenshots): the charge as held, else a full
    // one (`sim/fumble.ts`). Folds away in production.
    w.__fumble = () => {
      const m = currentMission()
      if (!m || hud.phase !== 'play') return
      if (!m.combat.charging) {
        m.combat.charging = true
        m.combat.charge = CHARGE_L2 * m.stats.chargeTimeMul
      }
      m.fumbleCharge()
    }
  }
  // The loader's prepared first scene. The scene never builds its own copy
  // while the loader is still priming (see `adoptBootMode`).
  app.setMode(await adoptBootMode())
})

// The mouse is handed back whenever play stops for something else: a modal,
// an ad, the hub. Resuming from the pause menu takes it again (the Resume
// click is the gesture a capture needs; Esc is not one, so after an Esc the
// click glyph asks for a click on the scene).
watch(() => [isGamePaused.value, flow.screen] as const, ([paused, screen]) => {
  if (paused || (screen !== 'mission' && screen !== 'hub')) releasePointerLock()
})
watch(() => flow.modal, (m, prev) => {
  if (flow.abandoning) { flow.abandoning = false; return }
  if (!m && prev && flow.screen === 'mission' && input.device === 'mouse' && hud.phase === 'play') {
    requestPointerLock(input)
    // Esc closed the menu (no gesture, so no capture: Wavedash): play must
    // not run on under a free mouse that turns nothing. The click veil asks
    // for the click a capture needs (#192).
    setTimeout(() => {
      if (isPointerLocked() || input.lockRefused || flow.modal || hud.phase !== 'play' ||
        flow.screen !== 'mission' || relockVeil.value || botActive.value) return
      relockVeil.value = true
      relockRelease = acquireAppPause()
    }, 250)
  }
})

// Live play without a capture (the lock refused or lost, a portal iframe
// without `allow-pointer-lock`) still blocks on the right button, so a rocker
// gesture can still go back: keep the history entry, without the close prompt.
const playLive = computed(() => flow.screen === 'mission' && hud.phase === 'play' &&
  !flow.modal && !isGamePaused.value)
watch(playLive, (v) => {
  if (v) {
    if (!isPointerLocked()) armNavigationGuard(false)
  } else if (!isPointerLocked()) disarmNavigationGuard()
})

// ── Pointer lock around ads ──
// An ad takes the mouse back (the pause gate releases the lock). A browser
// only captures again on a user gesture, and the ad's own close click happens
// in the SDK's frame, not ours — so a mouse player comes back to a paused run
// under a "click to continue" veil, never to machines shooting at a camera
// that no longer turns.
const { t } = useI18n()
const relockVeil = ref(false)
/** An ad ended during this mission: the veil is owed once play is back (a
 *  revive ad ends while Flux is still down, under the defeat modal). */
const relockOwed = ref(false)
let relockRelease: (() => void) | null = null
watch(isAdShowing, (v, prev) => {
  if (!v && prev && flow.screen === 'mission') relockOwed.value = true
})
watch(() => [relockOwed.value, hud.phase, flow.modal, isAdShowing.value] as const, ([owed, ph, modal, ad]) => {
  if (!owed || ph !== 'play' || modal || ad) return
  relockOwed.value = false
  if (input.device !== 'mouse' || input.lockRefused || isPointerLocked() || botActive.value) return
  relockVeil.value = true
  relockRelease = acquireAppPause()
})
const relock = () => {
  relockVeil.value = false
  relockRelease?.()
  relockRelease = null
  requestPointerLock(input)
}
// The bot takes over: the mouse goes back to the player at once, and any
// "click to continue" veil goes (the bot needs no capture). Keyboard focus
// stays on the game window, so its keys (and the bot's off switch) still land.
watch(botActive, (on) => {
  if (!on) return
  releasePointerLock()
  if (relockVeil.value) {
    relockVeil.value = false
    relockRelease?.()
    relockRelease = null
  }
  window.focus()
})
watch(() => flow.screen, (sc) => {
  if (sc === 'mission') return
  relockOwed.value = false
  if (relockVeil.value) relock()
})

// A touch player's first mission: the controls legend once, right after the
// beam-in (phone testers never found it in the pause menu).
// The first play that began with the intro is an ordinary one from the
// moment the mission hands over control: its bracket follows the usual rule.
watch(() => hud.phase, (ph) => {
  if (ph === 'play') flow.introPlay = false
})

// After a landing: first the English voice-over question (a language with no
// voice-over of its own, not answered yet — the tutorial's first room for a new
// player), then a touch player's controls legend. One at a time, in that order.
const afterLanding = () => {
  if (hud.phase !== 'play' || flow.screen !== 'mission' || flow.modal) return
  if (englishVoice.value === null && !hasOwnVoice(currentLocale())) flow.modal = 'englishVoice'
  else if (input.device === 'touch' && !profile.tips['controlsIntro:touch']) flow.modal = 'controls'
}
watch(() => hud.phase, afterLanding)
watch(() => flow.modal, (now, before) => { if (before === 'englishVoice' && !now) afterLanding() })

watch(isGamePaused, (p) => {
  app.setSuspended(p)
  // The sim is frozen, so nothing re-pitches the buster's charge hum: silence
  // it (audio itself keeps running under a modal — see `isAudioPaused`).
  if (p) chargeHum(null)
})

// The portals' gameplay bracket (CrazyGames / Poki / Playgama). The rule is in
// `isGameplayLive`; the Poki arm defers a start inside its 50 ms bad-event
// window, so a modal closing in the same breath as an ad opening is safe.
// CrazyGames reads the same inputs its own way (`isCrazyGameplayLive`: the
// intro is not play there, the first start is the tutorial landing).
const liveInputs = computed<GameplayLiveInputs>(() => ({
  introPlay: flow.introPlay,
  screen: flow.screen,
  phase: hud.phase,
  flowModal: flow.modal !== '',
  anyModalOpen: isAnyModalOpen.value,
  adShowing: isAdShowing.value,
  visibilityHidden: isVisibilityHidden.value,
  platformPaused: isPlatformPaused.value
}))
const live = computed(() => isGameplayLive(liveInputs.value))
const crazyLive = computed(() => isCrazyGameplayLive(liveInputs.value))
watch([live, crazyLive], ([v, c]) => syncGameplayLifecycle(v, c), { immediate: true })

// The mission's HUD, its overlays, the modals and the story layers are their
// own chunks (and their own CSS): none of them is on screen while the game
// loads, so none of it is in the first download. `game/boot.ts` fetches them
// once the first scene is up.
const MissionHud = defineAsyncComponent(loadMissionHud)
const MissionOverlays = defineAsyncComponent(loadMissionOverlays)
const GameModals = defineAsyncComponent(loadGameModals)
const EndingLayer = defineAsyncComponent(loadEndingLayer)
const DebriefLayer = defineAsyncComponent(loadDebriefLayer)

onUnmounted(() => {
  syncGameplayLifecycle(false)
  detachInput?.()
  disarmNavigationGuard()
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('blur', onWindowBlur)
  app.setWanted(false)
  app.detach()
  window.clearInterval(pfTimer)
  window.removeEventListener('resize', remeasurePlayfield)
})
</script>

<style scoped lang="sass">
.scene-root
  position: fixed
  inset: 0
  overflow: hidden
  background: #0a1224
.relock
  position: absolute
  inset: 0
  z-index: 40
  display: grid
  place-items: center
  background: rgba(6, 10, 26, 0.45)
  cursor: pointer
.relock-glyph
  width: clamp(96px, 16vmin, 132px)
  aspect-ratio: 140 / 112
  filter: drop-shadow(0 3px 0 rgba(20, 26, 51, 0.55))
  animation: relock-bob 1.1s ease-in-out infinite
@keyframes relock-bob
  50%
    transform: translateY(-6px)
@media (prefers-reduced-motion: reduce)
  .relock-glyph
    animation: none
.canvas-host
  position: absolute
  inset: 0
  // The canvas fills its host in CSS pixels; its backing store is css × dpr.
  // (Nested under .small-pf by mistake in 2.0.2, the canvas showed at its
  // BACKING size on every screen above 1× — the view overflowed down-right,
  // the arm cannon went off screen and shots missed the crosshair.)
  :deep(canvas)
    display: block
    width: 100%
    height: 100%
    touch-action: none
// The smaller playfield's strips: the loader's night blue and grid lines
// behind the HUD, where the canvas no longer reaches.
.small-pf
  background: radial-gradient(circle at 50% 40%, #1d2f63 0%, #111d42 52%, #0a1224 100%)
  &::before
    content: ''
    position: absolute
    inset: 0
    background-image: linear-gradient(rgba(120, 160, 230, 0.16) 2px, transparent 2px), linear-gradient(90deg, rgba(120, 160, 230, 0.16) 2px, transparent 2px)
    background-size: 32px 32px
    pointer-events: none
.input-surface
  position: absolute
  inset: 0
  touch-action: none
  -webkit-user-select: none
  user-select: none
.hud-layer
  position: absolute
  inset: 0
  pointer-events: none
  // The resting joystick's centre, from the lower-left corner (inside the
  // safe area). Shared by the stick and the coach's move glyph drawn over it.
  // ~2 stick radii in from each edge: a full push, thumb and all, stays on
  // the glass instead of slipping off it.
  --joy-home-x: 104px
  --joy-home-y: max(104px, 13vh)
  transition: opacity 0.35s, visibility 0s linear 0s
  // The exit cutscene (phase `beamOut`) and the beam-in's opening shot of
  // Flux (`hud.introCine`) are film: the whole HUD fades away,
  // and hidden it takes no taps either, so any press reaches the scene (the
  // skip). The banner and the skip glyph live outside this layer.
  &.cine
    opacity: 0
    visibility: hidden
    transition: opacity 0.35s, visibility 0s linear 0.35s
</style>

<style lang="sass">
// ─── Calm HUD on weak devices (2026-12-04) ──────────────────────────────────
// Every running CSS animation costs a style recalc and a repaint each frame
// (perf trace: ~13 recalcs a frame on a weak phone). These loops are pure
// decoration that runs the whole mission, so a weak device shows them at
// rest. Warnings (low health, the clock's hurry, the target blink, the gel
// and bolt nudges) and teaching cues (demo finger, press and hold glyphs,
// the compass turn nudge, control hints) keep moving: they tell the player
// something.
.scene-root.weak-fx
  .training-frame .vignette,
  .locator .bob,
  .locator .halo,
  .checklist .item.current,
  .atlas-say .bubble.gold,
  .loot-card.up,
  .ctx-btn,
  .exit-skip .game-icon
    animation: none !important
</style>
