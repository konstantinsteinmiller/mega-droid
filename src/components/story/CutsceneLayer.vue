<template lang="pug">
  div.cutscene-layer.no-os-ui(:dir="dir")
    //- Everything that moves is painted by the HUD ticker from `cineLive`
    //- (direct style writes, the game loop's clock): ads, a hidden tab and a
    //- platform pause freeze it with the scene.
    div.blur(ref="blurEl" aria-hidden="true")
    div.cutin(ref="cutinEl" aria-hidden="true")
    div.rewind(ref="rewindEl" aria-hidden="true")
      div.scan(ref="scanEl")
      div.atlas-glyph.corner(ref="cornerEl")
    div.vex-bubble(v-if="cine.vex" ref="bubbleEl" aria-hidden="true")
      span.vex-text {{ t(`story.vex.${cine.vex}`) }}
    //- The Overload preview (#137): the game's charge ring on the weak spot
    //- Flux aims at, and the game's "KRANCK!" when the shot lands in it.
    div.charge-xh(ref="xhEl" aria-hidden="true")
      svg(viewBox="0 0 100 100")
        circle.track(cx="50" cy="50" r="40")
        circle.l1(ref="xhL1El" cx="50" cy="50" r="40")
        circle.l2(ref="xhL2El" cx="50" cy="50" r="46")
        circle.dot(cx="50" cy="50" r="5")
    span.kranck(ref="kranckEl" aria-hidden="true") {{ t('combat.kranck') }}
    div.fp-hud(ref="hudEl" aria-hidden="true")
      div.hp
        div.cells
        div.lit
          div.fill(ref="hpFillEl")
      div.lv(ref="lvEl") {{ t('hud.level', { n: 1 }) }}
      div.atlas-slot(ref="slotEl")
        div.atlas-glyph(ref="slotGlyphEl")
    div.tag.fort(ref="fortEl" aria-hidden="true") {{ t('hub.levels', { a: 18, b: 26 }) }}
    div.tag.scrap(ref="scrapEl" aria-hidden="true") {{ t('hub.levels', { a: 1, b: 4 }) }}
    div.atlas-line(v-if="cine.atlas" ref="atlasEl" :key="cine.atlasSeq" aria-hidden="true")
      div.atlas-glyph(ref="atlasGlyphEl")
      span.atlas-text {{ t(`story.atlas.${cine.atlas}`) }}
    div.lids(aria-hidden="true")
      div.lid.top(ref="lidTopEl")
      div.lid.bottom(ref="lidBottomEl")
    div.black(ref="blackEl" aria-hidden="true")
    div.flash(ref="flashEl" aria-hidden="true")
      //- The logo on the loaders' night-blue grid, not on the bare white.
      div.logo-card(ref="logoCardEl")
        SplashBackdrop
      div.logo(ref="logoEl" v-html="LOGO_HTML")
    //- Skip: a labelled button, bottom corner (thumb reach on a phone); with a
    //- keyboard, also "hold Space", its ring filling as it is held.
    //- The intro skips on any press anywhere (#Event-Analysis); the button
    //- stays as the visible sign that it can be skipped.
    div.skip-anywhere(v-if="cine.skip && flow.screen === 'intro'" aria-hidden="true" @pointerdown.stop="skipCutscene()")
    Transition(name="skip")
      div.skip-dock(v-if="cine.skip")
        button.cutscene-skip(
          type="button"
          aria-keyshortcuts="Space Escape"
          @click.stop="skipCutscene()"
          @pointerdown.stop
        )
          span.skip-label {{ t('ui.skip') }}
          span.skip-icon(aria-hidden="true")
            GameIcon(name="skip-forward")
          //- Its key: Space (any key skips; Space is the one to name).
          KeyCap.skip-kc(v-if="keyboard" code="Space")
    div.sr-only(aria-live="polite") {{ cine.line ? t(`story.intro.${cine.line}`) : '' }}
    //- The start gate: no press on the page yet, so the browser would mute
    //- the film's opening. The whole screen is the button.
    Transition(name="gate")
      button.start-gate(
        v-if="cine.gate"
        type="button"
        @click.stop="openGate()"
        @pointerdown.stop
      )
        span.gate-glow(aria-hidden="true")
        span.gate-logo(v-html="LOGO_HTML" aria-hidden="true")
        span.gate-cta
          span.gate-icon(aria-hidden="true")
            GameIcon(name="play")
          span.gate-label {{ t(keyboard ? 'ui.clickToStart' : 'ui.tapToStart') }}
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { addHudTicker } from '@/game/state/hud'
import { cine, cineLive, openGate, skipCutscene } from '@/game/story/cine'
import { flow } from '@/game/flow'
import { ATLAS_HOLD, VEX_ON, OVER_STATS, ramp } from '@/game/story/introScript'
import { chargeInfo } from '@/game/sim/stats'
import { initChargeRing, paintChargeRing } from '@/components/hud/chargeRing'
import { KRANCK_LIFE, kranckTransform } from '@/components/hud/kranck'
import GameIcon from '@/components/icons/GameIcon.vue'
import KeyCap from '@/components/hud/KeyCap.vue'
import { LOGO_HTML } from './logoLockup'
import SplashBackdrop from '@/components/atoms/SplashBackdrop.vue'

/**
 * ─── The intro's screen layer ────────────────────────────────────────────────
 *
 * What the 3D scene cannot draw by itself: the tape-rewind tear with Atlas's
 * glyph, Dr. Vex's gilded speech bubble (anchored to his hologram), Blaze
 * Master's cut-in frame, the first-person eyelids and focus blur, the HUD
 * booting (the 28-cell bar ticking full, `Lv 1`, Atlas's slot), the
 * hologram's level tags, Atlas's captions, the white flash and the logo.
 *
 * The skip button ("Skip ⏭", bottom right in the safe area, from 0.5 s) is
 * the only control: a labelled pill with a thumb-sized target, never taking
 * focus by itself. With a keyboard (a fine pointer, or any key pressed) a
 * "hold Space to skip" hint sits beside it: a space-bar cap in a ring that
 * fills while Space is held and empties when it is let go (`holdSkip.ts`,
 * stepped by the cutscene; `GameScene` routes the key). `Esc` skips at once.
 * A tap anywhere else only unlocks the sound (the audio gate's window
 * listener does that) — this layer swallows it, so nothing underneath
 * reacts. The screen-reader line for each shot is announced through the
 * `aria-live` region.
 */
const { t, locale } = useI18n()
const dir = computed(() => (locale.value === 'ar' ? 'rtl' : 'ltr'))

/** A keyboard is likely (a mouse or trackpad), or one was just used. */
const keyboard = ref(typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches)
const onAnyKey = (): void => {
  if (!keyboard.value) keyboard.value = true
}
const holdEl = ref<HTMLElement | null>(null)
const ringEl = ref<SVGCircleElement | null>(null)

const blurEl = ref<HTMLElement | null>(null)
const cutinEl = ref<HTMLElement | null>(null)
const rewindEl = ref<HTMLElement | null>(null)
const scanEl = ref<HTMLElement | null>(null)
const cornerEl = ref<HTMLElement | null>(null)
const bubbleEl = ref<HTMLElement | null>(null)
const hudEl = ref<HTMLElement | null>(null)
const hpFillEl = ref<HTMLElement | null>(null)
const lvEl = ref<HTMLElement | null>(null)
const slotEl = ref<HTMLElement | null>(null)
const slotGlyphEl = ref<HTMLElement | null>(null)
const fortEl = ref<HTMLElement | null>(null)
const scrapEl = ref<HTMLElement | null>(null)
const atlasEl = ref<HTMLElement | null>(null)
const atlasGlyphEl = ref<HTMLElement | null>(null)
const lidTopEl = ref<HTMLElement | null>(null)
const lidBottomEl = ref<HTMLElement | null>(null)
const blackEl = ref<HTMLElement | null>(null)
const flashEl = ref<HTMLElement | null>(null)
const logoEl = ref<HTMLElement | null>(null)
const logoCardEl = ref<HTMLElement | null>(null)
const xhEl = ref<HTMLElement | null>(null)
const xhL1El = ref<SVGCircleElement | null>(null)
const xhL2El = ref<SVGCircleElement | null>(null)
const kranckEl = ref<HTMLElement | null>(null)

/** A pop: overshoot then settle, over `len` seconds from `age` 0. */
const pop = (age: number, len = 0.32): number => {
  if (age <= 0) return 0
  if (age >= len) return 1
  const k = age / len
  return k < 0.55 ? (k / 0.55) * 1.14 : 1.14 - 0.14 * ((k - 0.55) / 0.45)
}

const show = (el: HTMLElement | null, o: number): void => {
  if (!el) return
  el.style.opacity = o.toFixed(3)
  el.style.visibility = o > 0.001 ? 'visible' : 'hidden'
}

let off: (() => void) | null = null
let lastHold = -1
onMounted(() => {
  window.addEventListener('keydown', onAnyKey)
  if (xhL1El.value && xhL2El.value) initChargeRing(xhL1El.value, xhL2El.value)
  off = addHudTicker(() => {
    const L = cineLive
    const tt = L.t
    const w = window.innerWidth
    const h = window.innerHeight
    show(blackEl.value, L.black)
    // Rewind: the tear jitters sideways; Atlas's ring spins in the corner.
    show(rewindEl.value, L.rewind)
    if (L.rewind > 0 && scanEl.value) scanEl.value.style.transform = `translate3d(${(Math.sin(tt * 97) * 6).toFixed(1)}px, ${((tt * 900) % 8).toFixed(1)}px, 0)`
    if (cornerEl.value) cornerEl.value.style.transform = `rotate(${(tt * 420) % 360}deg)`
    show(cutinEl.value, L.cutin)
    // Vex's bubble, anchored to his hologram, kept on screen.
    const b = bubbleEl.value
    if (b) {
      const s = pop(tt - VEX_ON - 0.1, 0.36)
      const bw = b.offsetWidth
      const bh = b.offsetHeight
      const x = Math.min(Math.max(L.bubbleX * w, 12), w - bw - 12)
      const y = Math.min(Math.max(L.bubbleY * h - bh, 12 + h * 0.06), h - bh - 12)
      b.style.transform = `translate3d(${x.toFixed(0)}px, ${y.toFixed(0)}px, 0) scale(${s.toFixed(3)}) rotate(${((1 - Math.min(1, s)) * -8).toFixed(2)}deg)`
    }
    // The Overload preview: the charge ring as the crosshair's in play (the
    // same painter, the same states), sitting on the weak spot…
    const xh = xhEl.value
    if (xh && xhL1El.value && xhL2El.value) {
      const on = L.charge >= 0 && L.ringX >= 0
      xh.style.visibility = on ? 'visible' : 'hidden'
      if (on) {
        const info = chargeInfo(L.charge, OVER_STATS)
        const showing = info.toL1 > 0.12
        paintChargeRing(xh, xhL1El.value, xhL2El.value, info, showing, tt)
        xh.style.transform = `translate3d(${(L.ringX * w).toFixed(0)}px, ${(L.ringY * h).toFixed(0)}px, 0) translate(-50%, -50%) scale(${(1 + (showing ? 0.25 + info.toL2 * 0.25 : 0)).toFixed(3)})`
      }
    }
    // …and "KRANCK!" over it when the shot lands.
    const kr = kranckEl.value
    if (kr) {
      const age = tt - L.kranckAt
      const on = age >= 0 && age < KRANCK_LIFE
      kr.style.visibility = on ? 'visible' : 'hidden'
      if (on) kr.style.transform = `translate3d(${(L.kranckX * w).toFixed(0)}px, ${(L.kranckY * h).toFixed(0)}px, 0) translate(-50%, -50%) ${kranckTransform(age)}`
    }
    // First person: eyelids, focus, the HUD booting.
    const lid = L.eyelid
    if (lidTopEl.value) lidTopEl.value.style.transform = `translate3d(0, ${((lid - 1) * 100).toFixed(1)}%, 0)`
    if (lidBottomEl.value) lidBottomEl.value.style.transform = `translate3d(0, ${((1 - lid) * 100).toFixed(1)}%, 0)`
    if (blurEl.value) {
      const px = L.blur * (Math.min(w, h) / 1080)
      const f = px > 0.05 ? `blur(${px.toFixed(2)}px)` : 'none'
      if (blurEl.value.style.backdropFilter !== f) {
        blurEl.value.style.backdropFilter = f
        blurEl.value.style.setProperty('-webkit-backdrop-filter', f)
      }
    }
    show(hudEl.value, L.hud)
    if (hpFillEl.value) {
      // The classic tick-fill: whole cells, one at a time.
      const cells = Math.round(L.hp * 28) / 28
      hpFillEl.value.style.transform = `scaleX(${Math.max(0.0001, cells).toFixed(4)})`
    }
    if (lvEl.value) {
      lvEl.value.style.transform = `scale(${pop(L.lv * 0.32, 0.32).toFixed(3)})`
      lvEl.value.style.opacity = L.lv > 0 ? '1' : '0'
    }
    show(slotEl.value, L.glyph)
    if (slotGlyphEl.value) slotGlyphEl.value.style.transform = `rotate(${((tt * (120 + 600 * (1 - L.glyph))) % 360).toFixed(1)}deg) scale(${(0.4 + 0.6 * L.glyph).toFixed(3)})`
    // The hologram's tags.
    const tag = (el: HTMLElement | null, o: number, x: number, y: number): void => {
      show(el, o)
      if (el && o > 0) el.style.transform = `translate3d(${(x * w).toFixed(0)}px, ${(y * h).toFixed(0)}px, 0) translate(-50%, -100%) scale(${pop(o * 0.3, 0.3).toFixed(3)})`
    }
    tag(fortEl.value, L.tagFortress, L.fortX, L.fortY)
    tag(scrapEl.value, L.tagScrap, L.scrapX, L.scrapY)
    // Atlas's caption: in, hold, out.
    if (atlasEl.value) {
      const age = tt - L.atlasAt
      show(atlasEl.value, ramp(0, 0.15, age) * (1 - ramp(ATLAS_HOLD - 0.3, ATLAS_HOLD, age)))
      atlasEl.value.style.transform = `translate(-50%, ${((1 - ramp(0, 0.2, age)) * 10).toFixed(1)}px)`
    }
    if (atlasGlyphEl.value) atlasGlyphEl.value.style.transform = `rotate(${((tt * 300) % 360).toFixed(1)}deg)`
    // The flash, and the logo stamped onto it.
    // The hold-to-skip ring (written only when it moves).
    if (ringEl.value && L.hold !== lastHold) {
      lastHold = L.hold
      ringEl.value.style.strokeDashoffset = (1 - L.hold).toFixed(4)
      holdEl.value?.classList.toggle('held', L.hold > 0)
    }
    show(flashEl.value, L.flash)
    show(logoCardEl.value, L.logoCard)
    if (logoEl.value) {
      logoEl.value.style.opacity = L.logo.toFixed(3)
      logoEl.value.style.transform = `scale(${(1.35 - 0.35 * L.logo).toFixed(3)})`
    }
  })
})
onUnmounted(() => {
  off?.()
  window.removeEventListener('keydown', onAnyKey)
})
</script>

<style scoped lang="sass">
@use '@/assets/css/tech' as *
@use '../hud/chargeRing'
@use '../hud/kranck'
// ── The start gate ──
.start-gate
  position: absolute
  inset: 0
  z-index: 30
  display: flex
  flex-direction: column
  align-items: center
  justify-content: center
  gap: clamp(18px, 5vmin, 44px)
  margin: 0
  padding: 0
  border: 0
  background: radial-gradient(ellipse at 50% 42%, #24306e 0%, #141a33 55%, #0a0d1f 100%)
  color: #fff
  font-family: var(--font-ui)
  cursor: pointer
  touch-action: manipulation
  -webkit-tap-highlight-color: transparent
  &:focus-visible .gate-cta
    outline: 3px solid #ffd84a
    outline-offset: 4px
.gate-glow
  position: absolute
  left: 50%
  top: 42%
  width: min(90vmin, 620px)
  aspect-ratio: 1
  transform: translate(-50%, -50%)
  border-radius: 50%
  background: radial-gradient(circle, rgba(255, 180, 60, 0.28), rgba(255, 180, 60, 0) 65%)
  pointer-events: none
  animation: gate-breathe 2.4s ease-in-out infinite
.gate-logo
  display: block
  position: relative
  width: min(56vmin, 340px)
  :deep(img)
    display: block
    width: 46%
    margin: 0 auto -12%
  filter: drop-shadow(0 6px 0 rgba(8, 10, 24, 0.55))
  :deep(svg)
    display: block
    width: 100%
    height: auto
.gate-cta
  position: relative
  display: inline-flex
  align-items: center
  gap: 0.55em
  min-height: 56px
  padding: 0.55em 1.7em 0.55em 1.3em
  color: #141a33
  filter: drop-shadow(0 0 0.6em rgba(255, 216, 74, 0.45))
  +tech-plate(#7a4a00, linear-gradient(180deg, #ffe27a, #ffb020), 0.8em, 2px, false)
  font-size: clamp(18px, 4.2vmin, 28px)
  font-weight: 700
  letter-spacing: 0.02em
  line-height: 1.1
  animation: gate-pulse 1.3s ease-in-out infinite
.gate-icon
  display: inline-flex
  width: 1.15em
  height: 1.15em
.start-gate:active .gate-cta
  transform: translateY(3px)
  box-shadow: 0 2px 0 #141a33, 0 0 0 4px rgba(255, 216, 74, 0.25)
  animation: none
.gate-leave-active
  transition: opacity 0.35s ease
.gate-leave-to
  opacity: 0
@keyframes gate-pulse
  50%
    transform: scale(1.06)
@keyframes gate-breathe
  50%
    opacity: 0.6
    transform: translate(-50%, -50%) scale(1.08)
@media (prefers-reduced-motion: reduce)
  .gate-cta, .gate-glow
    animation: none
.no-os-ui
  caret-color: transparent
  user-select: none
  -webkit-user-select: none
  -webkit-touch-callout: none
  -webkit-tap-highlight-color: transparent
.cutscene-layer
  position: absolute
  inset: 0
  overflow: hidden
  z-index: 5
  pointer-events: auto
  touch-action: none
  font-family: var(--font-ui)
.blur, .cutin, .rewind, .black, .flash, .lids
  position: absolute
  inset: 0
  pointer-events: none
.black
  background: #000
.flash
  background: #fff
  display: grid
  place-items: center
  visibility: hidden
.logo-card
  position: absolute
  inset: 0
  visibility: hidden
.logo
  position: relative
  width: min(62vw, 46vh, 420px)
  opacity: 0
  :deep(img)
    display: block
    width: 46%
    margin: 0 auto -12%
  :deep(svg)
    display: block
    width: 100%
    height: auto
    filter: drop-shadow(0 6px 0 rgba(20, 26, 51, 0.25))

// ── The tape rewind: scan-lines, a cyan cast, Atlas's ring in a corner ──
.rewind
  visibility: hidden
  background: rgba(40, 200, 255, 0.18)
  mix-blend-mode: screen
.scan
  position: absolute
  inset: -12px
  background: repeating-linear-gradient(180deg, rgba(160, 250, 255, 0.35) 0, rgba(160, 250, 255, 0.35) 2px, transparent 2px, transparent 8px)
  will-change: transform
.corner
  position: absolute
  top: calc(env(safe-area-inset-top, 0px) + clamp(14px, 3vmin, 26px))
  left: calc(env(safe-area-inset-left, 0px) + clamp(14px, 3vmin, 26px))
  width: clamp(28px, 6vmin, 44px)
  height: clamp(28px, 6vmin, 44px)
.atlas-glyph
  border-radius: 50%
  border: 3px solid #7ff4ff
  border-top-color: transparent
  box-shadow: 0 0 10px rgba(127, 244, 255, 0.8), inset 0 0 6px rgba(127, 244, 255, 0.6)
  box-sizing: border-box

// ── Blaze Master's cut-in: a red comic frame, slashed ──
.cutin
  visibility: hidden
  border: clamp(6px, 1.4vmin, 12px) solid #ff2d3f
  box-shadow: inset 0 0 0 4px #141a33, inset 0 0 60px rgba(255, 45, 63, 0.55)
  background: linear-gradient(115deg, rgba(20, 26, 51, 0.9) 0 9%, transparent 9% 91%, rgba(20, 26, 51, 0.9) 91%)

// ── Dr. Vex's bubble: ornate, gilded and red ──
// The Overload preview's charge ring (the crosshair's size and look) and
// "KRANCK!" (the call-out's), placed by the ticker.
.charge-xh
  position: absolute
  left: 0
  top: 0
  width: clamp(44px, 9vmin, 64px)
  height: clamp(44px, 9vmin, 64px)
  pointer-events: none
  visibility: hidden
  will-change: transform
  +chargeRing.look
.kranck
  position: absolute
  left: 0
  top: 0
  line-height: 1
  white-space: nowrap
  pointer-events: none
  visibility: hidden
  will-change: transform
  +kranck.look
.vex-bubble
  position: absolute
  left: 0
  top: 0
  max-width: min(64vw, 420px)
  padding: 0.65em 1.4em 0.7em
  color: var(--ui-text)
  font-weight: 700
  font-size: clamp(14px, 3.1vmin, 24px)
  line-height: 1.2
  letter-spacing: 0.02em
  text-align: center
  text-shadow: var(--ui-text-outline)
  transform-origin: 0% 100%
  pointer-events: none
  will-change: transform
  // Dr. Vex's plate: the danger red, as his lines everywhere else.
  +tech-plate(var(--ui-danger), tech-fill(var(--ui-danger), 30%), 0.9em)
.vex-text
  display: -webkit-box
  -webkit-line-clamp: 3
  -webkit-box-orient: vertical
  overflow: hidden
  overflow-wrap: anywhere

// ── The first-person HUD booting ──
.fp-hud
  position: absolute
  top: calc(env(safe-area-inset-top, 0px) + clamp(12px, 2.6vmin, 22px))
  left: calc(env(safe-area-inset-left, 0px) + clamp(12px, 2.6vmin, 22px))
  display: flex
  align-items: center
  gap: clamp(8px, 1.8vmin, 14px)
  visibility: hidden
  pointer-events: none
.hp
  position: relative
  width: clamp(140px, 30vmin, 260px)
  height: clamp(14px, 3vmin, 22px)
  box-sizing: border-box
  +tech-track(var(--ui-slate), 0.45em, 1px)
.cells, .lit
  position: absolute
  inset: 3px
  -webkit-mask-image: repeating-linear-gradient(90deg, #000 0, #000 calc((100% - 54px) / 28), transparent calc((100% - 54px) / 28), transparent calc((100% - 54px) / 28 + 2px))
  mask-image: repeating-linear-gradient(90deg, #000 0, #000 calc((100% - 54px) / 28), transparent calc((100% - 54px) / 28), transparent calc((100% - 54px) / 28 + 2px))
.cells
  background: rgba(255, 255, 255, 0.08)
.fill
  width: 100%
  height: 100%
  background: linear-gradient(180deg, #fff6c8, #ffa733 60%, #e07a10)
  transform-origin: 0 50%
  transform: scaleX(0)
[dir="rtl"] .fill
  transform-origin: 100% 50%
.lv
  padding: 0.12em 0.6em
  color: #141a33
  +tech-plate(#7a4a00, linear-gradient(180deg, #ffe27a, #ffd84a), 0.4em, 2px, false)
  font-size: clamp(12px, 2.6vmin, 18px)
  line-height: 1
  opacity: 0
.atlas-slot
  width: clamp(24px, 5vmin, 36px)
  height: clamp(24px, 5vmin, 36px)
  visibility: hidden
  .atlas-glyph
    width: 100%
    height: 100%

// ── The hologram's level tags ──
.tag
  position: absolute
  left: 0
  top: 0
  padding: 0.2em 0.8em
  font-weight: 700
  font-size: clamp(12px, 2.5vmin, 18px)
  line-height: 1.1
  white-space: nowrap
  visibility: hidden
  pointer-events: none
  &.fort
    color: #ffd6dc
    +tech-plate(var(--ui-danger), tech-fill(var(--ui-danger), 34%), 0.45em, var(--ui-edge), false)
  &.scrap
    color: #dffcff
    +tech-plate(var(--ui-cyan), tech-fill(var(--ui-cyan), 26%), 0.45em, var(--ui-edge), false)

// ── Atlas's captions: calm, cyan, low in the frame ──
.atlas-line
  position: absolute
  left: 50%
  // Low in the frame, but always clear above the skip dock's row, which a
  // centred caption can reach on a narrow or portrait screen.
  bottom: calc(env(safe-area-inset-bottom, 0px) + max(clamp(18px, 7vh, 60px), clamp(12px, 2.6vmin, 22px) + 62px))
  display: flex
  align-items: center
  gap: 0.55em
  max-width: min(86vw, 520px)
  padding: 0.45em 1.3em 0.5em 0.8em
  color: var(--ui-text)
  font-weight: 700
  text-shadow: var(--ui-text-outline)
  font-size: clamp(13px, 2.8vmin, 20px)
  line-height: 1.15
  // Atlas's plate: the blue of his lines in a mission.
  +tech-plate(var(--ui-blue), tech-fill(var(--ui-blue), 24%), 0.7em, var(--ui-edge), false)
  visibility: hidden
  pointer-events: none
  .atlas-glyph
    flex: none
    width: 1.15em
    height: 1.15em
    border-width: 2px

// ── Eyelids ──
.lid
  position: absolute
  left: 0
  right: 0
  height: 51%
  background: #000
  will-change: transform
  &.top
    top: 0
    transform: translate3d(0, -100%, 0)
  &.bottom
    bottom: 0
    transform: translate3d(0, 100%, 0)

// ── Skip: bottom right, clear of the safe area, a thumb-sized target ──
.skip-anywhere
  position: absolute
  inset: 0
  pointer-events: auto
  z-index: 1

.skip-dock
  position: absolute
  bottom: calc(env(safe-area-inset-bottom, 0px) + clamp(12px, 2.6vmin, 22px))
  inset-inline-end: calc(max(env(safe-area-inset-left, 0px), env(safe-area-inset-right, 0px)) + clamp(12px, 2.6vmin, 22px))
  display: flex
  align-items: center
  gap: clamp(10px, 2vmin, 16px)
  z-index: 2
.cutscene-skip
  display: inline-flex
  align-items: center
  gap: 0.45em
  min-width: 48px
  min-height: 48px
  padding: 0 1.3em
  box-sizing: border-box
  color: var(--ui-text)
  font-family: var(--font-ui)
  font-weight: 700
  font-size: clamp(15px, 2.6vmin, 19px)
  line-height: 1
  letter-spacing: 0.04em
  text-transform: uppercase
  text-shadow: var(--ui-text-outline)
  cursor: pointer
  touch-action: manipulation
  +tech-plate(var(--ui-cyan), tech-fill(var(--ui-cyan), 24%), 0.6em, var(--ui-edge), false)
  @media (hover: hover)
    &:hover
      --plate-edge: var(--ui-cyan-hi)
  &:active
    --plate-fill: #{tech-fill(var(--ui-cyan), 36%)}
  &:focus-visible
    --plate-edge: var(--ui-gold)
.skip-kc
  position: relative
  inset: auto
  margin-inline-start: 0.2em
  transform: none
.skip-icon
  display: block
  width: 1.1em
  height: 1.1em
  :deep(svg)
    display: block
    width: 100%
    height: 100%
[dir="rtl"] .skip-icon
  transform: scaleX(-1)
.hold-hint
  display: inline-flex
  align-items: center
  gap: 0.5em
  padding: 0.3em 1.1em 0.3em 0.3em
  color: var(--ui-dim)
  font-weight: 700
  font-size: clamp(13px, 2.1vmin, 16px)
  line-height: 1.1
  white-space: nowrap
  pointer-events: none
  +tech-plate(var(--ui-slate), var(--ui-glass-soft), 0.55em, var(--ui-edge), false)
[dir="rtl"] .hold-hint
  padding: 0.3em 0.3em 0.3em 0.8em
.hold-key
  position: relative
  display: grid
  place-items: center
  width: 44px
  height: 44px
  flex: none
.hold-ring
  position: absolute
  inset: 0
  width: 100%
  height: 100%
  // The fill starts at twelve o'clock and runs clockwise.
  transform: rotate(-90deg)
  circle
    fill: none
    stroke-width: 4
  .ring-track
    stroke: rgba(255, 255, 255, 0.22)
  .ring-fill
    stroke: #ffd84a
    stroke-linecap: round
    stroke-dasharray: 1
    stroke-dashoffset: 1
// The space bar: a bar in a cap (shapes, never words — as `KeyCap.vue`).
.spacebar
  position: relative
  width: 26px
  height: 15px
  box-sizing: border-box
  +tech-plate(var(--ui-cyan), linear-gradient(180deg, var(--ui-deep-1), var(--ui-deep-2)), 5px, var(--ui-edge), false)
.spacebar::after
  content: ''
  position: absolute
  left: 4px
  right: 4px
  top: 50%
  height: 2px
  margin-top: -1px
  background: var(--ui-cyan-hi)
// Held: the cap pressed down, lit, and the words brighten.
.hold-hint.held
  color: var(--ui-text)
  .spacebar
    transform: translateY(2px)
    --plate-edge: var(--ui-gold)
    --plate-fill: #{tech-fill(var(--ui-gold), 60%)}
.hold-hint.held .spacebar::after
  background: var(--ui-ink)
.skip-enter-active, .skip-leave-active
  transition: opacity 0.25s
.skip-enter-from, .skip-leave-to
  opacity: 0
@media (prefers-reduced-motion: reduce)
  .skip-enter-active, .skip-leave-active, .cutscene-skip
    transition: none

.sr-only
  position: absolute
  width: 1px
  height: 1px
  margin: -1px
  overflow: hidden
  clip: rect(0 0 0 0)
  white-space: nowrap
</style>
