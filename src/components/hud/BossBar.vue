<template lang="pug">
  Transition(name="bb")
    div.bb(v-if="shown" aria-hidden="true" data-zone="boss" :class="{ challenge: hud.bossStyle === 'challenge' }")
      //- The name over the bar's left end, marked with the skull (a
      //- challenge's mini-boss: the trophy, the bar in amber).
      div.bb-name
        span.skull
          GameIcon(:name="hud.bossStyle === 'challenge' ? 'trophy' : 'skull'")
        span.label {{ t(hud.bossName) }}
      div.bb-bar
        div.track
          div.fill(:style="{ width: segPct + '%' }")
          //- A multi-part boss: where each part's share ends.
          span.mark(v-for="m in hud.bossMarks" :key="m" :style="{ left: (m * 100) + '%' }")
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { hud } from '@/game/state/hud'
import GameIcon from '@/components/icons/GameIcon.vue'
import { bossBarShown } from './hudLayout'

/**
 * The Core Master's energy (#276): a horizontal 28-segment bar right under
 * the compass strip, the way most action RPGs hang a boss's health across
 * the top, with its name over the bar's left end. In violet under a skull, a
 * colour none of Flux's bars ever take (yellow or red health, weapon
 * colours). The Grand Master's part marks stand across it.
 *
 * It fills segment by segment during the entrance (the mission ramps
 * `bossHp01`), with no tween, so every step lands whole. In portrait it
 * follows the compass down under the top row.
 */
const { t } = useI18n()
const SEG = 28
/** The bar has shown health since this boss's came up: empty again, the
 *  boss is dead and the bar goes at once (#151: it hung on empty under the
 *  kill's banner and toasts). */
const filled = ref(false)
watch(() => hud.bossName, () => { filled.value = false })
watch(() => hud.bossHp01, (v) => { if (v > 0 && hud.bossName) filled.value = true })
const shown = computed(() => bossBarShown(hud.bossName, hud.bossHp01, filled.value))
const segPct = computed(() => (Math.ceil(Math.min(1, Math.max(0, hud.bossHp01)) * SEG) / SEG) * 100)
</script>

<style scoped lang="sass">
@use '@/assets/css/tech' as *
// ─── Under the compass (Compass.vue: its top, its strip, its labels) ────────
.bb
  position: absolute
  left: 50%
  top: calc(env(safe-area-inset-top, 0px) + clamp(6px, 1.6vmin, 12px) + clamp(16px, 3.4vmin, 22px) + 14px)
  transform: translateX(-50%)
  width: min(46vw, 360px)
  display: flex
  flex-direction: column
  gap: 3px
  pointer-events: none
  z-index: 2
.bb-name
  display: flex
  align-items: center
  gap: 5px
  min-width: 0
  font-family: var(--font-ui)
  font-size: clamp(12px, 2.6vmin, 16px)
  color: #fff
  text-shadow: 0 2px 0 #141a33, 0 0 6px rgba(180, 92, 255, 0.7)
  letter-spacing: 0.04em
  white-space: nowrap
.skull
  display: block
  flex: none
  width: 1.2em
  height: 1.2em
  color: #c98bff
  filter: drop-shadow(0 2px 0 #141a33)
.label
  min-width: 0
  overflow: hidden
  text-overflow: ellipsis
.bb-bar
  box-sizing: border-box
  padding: 3px
  filter: drop-shadow(0 0.18em 0 rgba(0, 0, 0, 0.35))
  +tech-track(var(--bb-edge, var(--ui-violet, #b45cff)), 0.45em, 1px)
.track
  position: relative
  height: clamp(9px, 2vmin, 13px)
  border-radius: 0
  background: #0b1433
  overflow: hidden
  // The first and last block follow the frame's cuts (1px edge + 3px padding)
  +tech-well-cut(0.45em, 1px, 4px, 4px)
  // Segment gaps drawn over whatever fill is below
  &::after
    content: ''
    position: absolute
    inset: 0
    background: repeating-linear-gradient(to right, transparent 0, transparent calc(100% / 28 - 1.5px), #0b1433 calc(100% / 28 - 1.5px), #0b1433 calc(100% / 28))
    pointer-events: none
.fill
  position: absolute
  left: 0
  top: 0
  bottom: 0
  background: linear-gradient(180deg, #f4e0ff 0%, #f4e0ff 30%, #b45cff 31%, #7a2ee0 100%)
.mark
  position: absolute
  top: -2px
  bottom: -2px
  width: 2px
  margin-left: -1px
  background: #ffd84a
  z-index: 1
// A challenge room's mini-boss (`sim/challenge.ts`): amber, the trophy.
.challenge
  --bb-edge: #ffb43a
  .bb-name
    text-shadow: 0 2px 0 #141a33, 0 0 6px rgba(255, 176, 58, 0.7)
  .skull
    color: #ffc23a
  .fill
    background: linear-gradient(180deg, #fff3cf 0%, #fff3cf 30%, #ffb43a 31%, #e07a12 100%)
.bb-enter-active, .bb-leave-active
  transition: opacity 0.3s, transform 0.3s
.bb-enter-from, .bb-leave-to
  opacity: 0
  transform: translate(-50%, -8px)
// A narrow landscape screen: the compass dropped under the top row
// (Compass.vue); the bar follows it, as wide.
@media (min-aspect-ratio: 1/1) and (max-width: 1100px)
  .bb
    top: calc(env(safe-area-inset-top, 0px) + clamp(8px, 2.2vmin, 18px) + clamp(36px, 8vmin, 48px) + 8px + clamp(16px, 3.4vmin, 22px) + 14px)
    width: 40vw
// Portrait: the compass drops under the top row; the bar follows it.
@media (max-aspect-ratio: 1/1)
  .bb
    top: calc(env(safe-area-inset-top, 0px) + clamp(8px, 2.2vmin, 18px) + clamp(36px, 8vmin, 48px) + 8px + clamp(16px, 3.4vmin, 22px) + 14px)
    width: min(62vw, 320px)
</style>
