<template lang="pug">
  //- The sky shoot's clock (#178): while it runs, the seconds left in big
  //- digits and a pip per drone (lit: still up). Wordless; the sentence is
  //- for screen readers. Red and pulsing for the last five seconds.
  Transition(name="sky")
    div.sky-clock(
      v-if="hud.skyT >= 0"
      role="timer"
      :class="{ hurry: hud.skyT <= 5 }"
      :aria-label="t('combat.skyClock', { s: Math.ceil(hud.skyT), n: hud.skyLeft })"
    )
      //- A bonus, said in so many words (playtest 2026-12-14: an unlabelled
      //- red clock read as failing the level).
      span.label {{ t('combat.skyBonus') }}
      span.digits {{ shown }}
      span.pips(aria-hidden="true")
        span.pip(v-for="k in hud.skyN" :key="k" :class="{ up: k <= hud.skyLeft }")
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { hud } from '@/game/state/hud'
import { formatTenths } from '@/utils/localeNumber'

const { t, locale } = useI18n()
/** Tenths under ten seconds, whole seconds above. */
const shown = computed(() => (hud.skyT < 10 ? formatTenths(hud.skyT, locale.value) : String(Math.ceil(hud.skyT))))
</script>

<style scoped lang="sass">
@use '@/assets/css/tech' as *
.sky-clock
  position: absolute
  // On the right, under the status buttons: the middle of the top is the
  // target frame's and Atlas's bubble's.
  right: calc(env(safe-area-inset-right, 0px) + clamp(10px, 2vmin, 16px))
  top: calc(env(safe-area-inset-top, 0px) + clamp(66px, 11vh, 92px))
  transform-origin: 100% 0
  display: flex
  flex-direction: column
  align-items: center
  gap: 4px
  padding: 0.3em 1.1em 0.5em
  pointer-events: none
  filter: drop-shadow(0 0.2em 0 rgba(0, 0, 0, 0.35))
  +tech-plate(var(--ui-cyan), tech-fill(var(--ui-cyan), 16%), 0.7em, var(--ui-edge), false)
.label
  font-family: var(--font-pixel)
  font-size: clamp(11px, 2.4vmin, 15px)
  letter-spacing: 0.08em
  color: #ffd84a
  text-shadow: 0 2px 0 #141a33
.digits
  font-family: var(--font-pixel)
  font-size: clamp(22px, 5vmin, 34px)
  color: #9fe6ff
  text-shadow: 0 3px 0 #141a33
  font-variant-numeric: tabular-nums
.pips
  display: flex
  gap: 4px
.pip
  width: 10px
  height: 10px
  background: #2a3352
  +tech-cut(3px)
  &.up
    background: linear-gradient(180deg, #dff1ff, #3c8dff)
.hurry
  --plate-edge: var(--ui-danger)
  --plate-fill: #{tech-fill(var(--ui-danger), 30%)}
  animation: hurry 0.5s ease-in-out infinite alternate
  .digits
    color: #ff6a74
@keyframes hurry
  to
    transform: scale(1.07)
.sky-enter-active, .sky-leave-active
  transition: opacity 0.25s, transform 0.25s
.sky-enter-from, .sky-leave-to
  opacity: 0
  transform: translateY(-10px)
@media (prefers-reduced-motion: reduce)
  .hurry
    animation: none
</style>
