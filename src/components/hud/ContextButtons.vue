<template lang="pug">
  div.ctx(v-if="hud.phase === 'play'")
    Transition(name="ctx-pop")
      button.ctx-btn.interact(v-if="hud.interactKey" type="button" tabindex="-1" @mousedown.prevent @click="interact")
        KeyCap(v-if="hud.device === 'mouse'" code="KeyF")
        GameIcon.ico(:name="icon")
        span {{ t(hud.interactKey) }}
        CoachRing.ring(:hint="hud.hints.find(h => h.id === 'interact' && h.family === 'touch')")
    Transition(name="ctx-pop")
      button.ctx-btn.beam(v-if="hud.objectiveDone && !hud.beamBlocked" type="button" tabindex="-1" @mousedown.prevent @click="beamOut")
        KeyCap(v-if="hud.device === 'mouse'" code="KeyB")
        GameIcon.ico(name="up")
        span {{ t('hud.beamOut') }}
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { hud } from '@/game/state/hud'
import { currentMission, input } from '@/game/boot'
import GameIcon from '@/components/icons/GameIcon.vue'
import CoachRing from './CoachRing.vue'
import KeyCap from './KeyCap.vue'
import type { GameIconName } from '@/components/icons/iconNames'

/** Contextual actions, bottom centre: open / rescue / enter, and Beam out
 *  once the objective is done and the room is quiet. On desktop each one
 *  leads with its key — "[E] Open", "[B] Beam out" — because a captured
 *  mouse has no cursor to click them with. */
const { t } = useI18n()
const icon = computed<GameIconName>(() =>
  hud.interactKey === 'interact.chest' ? 'chest' : hud.interactKey === 'interact.rescue' ? 'heart' : 'skull')
/** A tap on a button must not leave it focused: a focused button draws the
 *  browser's own frame (a white rectangle round the plate) and answers
 *  Space / Enter, which belong to the game. */
const release = (e: Event) => (e.currentTarget as HTMLElement | null)?.blur()
const interact = (e: Event) => {
  release(e)
  input.touched = true
  currentMission()?.doInteract()
}
const beamOut = (e: Event) => {
  release(e)
  input.touched = true
  currentMission()?.beamOut()
}
</script>

<style scoped lang="sass">
@use '@/assets/css/tech' as *
.ctx
  position: absolute
  left: 50%
  bottom: calc(env(safe-area-inset-bottom, 0px) + clamp(90px, 20vmin, 150px))
  transform: translateX(-50%)
  display: flex
  flex-direction: column
  align-items: center
  gap: 10px
  pointer-events: none
// A tech plate that hangs a coach ring outside it, so the plate is the ::before
// (a clip-path on the button itself would cut the ring off).
.ctx-btn
  --ctx-tone: var(--ui-gold)
  --ctx-hi: var(--ui-gold-hi)
  position: relative
  isolation: isolate
  pointer-events: auto
  display: flex
  align-items: center
  gap: 0.5em
  min-height: 2.75rem
  padding: 0.5em 1.5em
  border: 0
  background: none
  color: var(--ui-text)
  font-family: var(--font-ui)
  font-weight: 700
  font-size: clamp(14px, 3vmin, 18px)
  line-height: 1.1
  letter-spacing: 0.04em
  text-transform: uppercase
  text-shadow: var(--ui-text-outline)
  filter: drop-shadow(0 0.3em 0.35em rgba(0, 0, 0, 0.4))
  animation: ctx-bob 1.4s ease-in-out infinite
  // No native look, tap flash, callout or focus frame — the frame is the
  // plate's, never the browser's. (`::-moz-focus-inner` is Firefox's dotted
  // box inside a focused button, drawn in the text colour: white.)
  -webkit-appearance: none
  appearance: none
  -webkit-tap-highlight-color: transparent
  -webkit-touch-callout: none
  touch-action: manipulation
  outline: none
  &::-moz-focus-inner
    border: 0
  &:focus, &:focus-visible
    outline: none
  &::before
    content: ''
    position: absolute
    inset: 0
    z-index: -1
    pointer-events: none
    +tech-plate(var(--ctx-tone), tech-fill(var(--ctx-tone), 30%), 0.7em)
  &:active
    transform: translateY(2px)
.keycap
  font-size: 1.05em
  margin-inline-end: 2px
.ico
  width: 1.4em
  height: 1.4em
  color: var(--ctx-hi)
  filter: drop-shadow(0.05em 0.07em 0 var(--ui-ink))
// The coach ring follows the plate.
.ring :deep(.pulse), .ring :deep(.approve)
  inset: -8px
  border-radius: 0.9em
.beam
  --ctx-tone: var(--ui-cyan)
  --ctx-hi: var(--ui-cyan-hi)
@keyframes ctx-bob
  50%
    transform: translateY(-3px)
.ctx-pop-enter-active, .ctx-pop-leave-active
  transition: all 0.2s
.ctx-pop-enter-from, .ctx-pop-leave-to
  opacity: 0
  transform: scale(0.8)
</style>
