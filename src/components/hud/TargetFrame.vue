<template lang="pug">
  Transition(name="tf")
    div.target(v-if="hud.targetName" :class="{ elite: hud.targetElite, champion: hud.targetChampion && !hud.targetElite, lost: hud.targetHidden, 'under-track': underTrack }")
      div.row
        span.lv {{ t('enemy.level', { n: hud.targetLevel }) }}
        span.name
          template(v-if="hud.targetElite") {{ t('enemy.elite') }}&nbsp;
          template(v-else-if="hud.targetChampion") {{ t('enemy.champion') }}&nbsp;
          | {{ t(hud.targetName) }}
      div.cells(aria-hidden="true")
        span.cell(v-for="i in CELLS" :key="i" :class="{ on: i <= lit, last: nearlyDown && i === lit }")
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { hud } from '@/game/state/hud'
import { levelTrackShown } from './levelTrack'

/**
 * The locked target's name, level and energy, top-centre (Blades-style). The
 * energy is a chunky Mega Man cell bar: 20 discrete cells, rounded UP so a
 * machine with any HP left keeps a lit cell (the GDD's bar rule). When it is
 * nearly down the last lit cell blinks: one more hit. Elites wear gold trim,
 * champions silver.
 * A target out of sight (the lock's grace, `hud.targetHidden`) fades to a
 * grey ghost with a dashed rim until it is seen again or the lock lets go.
 *
 * Per-cell DOM rather than one fill under a mask (as the 28-segment bars
 * are): 20 boxes lay out on whole pixels, where a gradient mask across a
 * fractional width smears the gaps between cells.
 */
const { t } = useI18n()
const CELLS = 20
/** The level track hangs under the compass: the frame steps down under it. */
const underTrack = computed(levelTrackShown)
/** At or below this share of HP the last lit cell blinks. */
const NEARLY_DOWN = 0.2
const hp01 = computed(() => Math.min(1, Math.max(0, hud.targetHp01)))
const lit = computed(() => Math.ceil(hp01.value * CELLS))
const nearlyDown = computed(() => hp01.value > 0 && hp01.value <= NEARLY_DOWN)
</script>

<style scoped lang="sass">
@use '@/assets/css/tech' as *
.target
  position: absolute
  left: 50%
  top: calc(env(safe-area-inset-top, 0px) + clamp(32px, 7vmin, 46px))
  transform: translateX(-50%)
  width: clamp(170px, 42vmin, 300px)
  pointer-events: none
// Wide screens: the compass is on the top row, the level track under it.
@media (min-aspect-ratio: 1/1) and (min-width: 1101px)
  .target.under-track
    top: calc(env(safe-area-inset-top, 0px) + clamp(32px, 7vmin, 46px) + clamp(18px, 3.4vmin, 24px))
.row
  display: flex
  justify-content: center
  align-items: baseline
  gap: 8px
  font-family: var(--font-ui)
  color: #fff
  text-shadow: 0 2px 0 #141a33, 0 0 4px #141a33
  font-size: clamp(13px, 2.8vmin, 18px)
  white-space: nowrap
.lv
  font-family: var(--font-pixel)
  font-size: 0.62em
  color: #9fe6ff
.elite .name
  color: #ffd84a
.champion .name
  color: #e4ecf8
// The tech track: its edge and the gaps between the cells frame the stripes.
.cells
  --tf-edge: var(--ui-slate)
  display: flex
  gap: 2px
  margin-top: 4px
  box-sizing: border-box
  height: clamp(16px, 3.4vmin, 22px)
  padding: 2px
  filter: drop-shadow(0 0.15em 0 rgba(0, 0, 0, 0.35))
  +tech-track(var(--tf-edge), 0.4em, 1px)
// Each cell carries the light stripe across its top. Empty cells stay dark
// but keep the stripe faintly, so the drained length still reads as cells.
.cell
  flex: 1
  border-radius: 1px
  background: linear-gradient(#3b2633 0%, #3b2633 28%, #221520 28%, #221520 100%)
  &:first-child
    +tech-well-cut(0.4em, 1px, 3px, 3px, 1.5px, true, false)
  &:last-child
    +tech-well-cut(0.4em, 1px, 3px, 3px, 1.5px, false, true)
  &.on
    background: linear-gradient(#ffe6b8 0%, #ffe6b8 28%, #ff8a3a 28%, #ff8a3a 70%, #dd5220 70%, #dd5220 100%)
  &.last
    animation: blink 0.5s steps(1) infinite
// Gold trim: a gold edge and a faint gold glow.
.elite .cells
  --tf-edge: var(--ui-gold)
  filter: drop-shadow(0 0 0.5em rgba(255, 216, 74, 0.5)) drop-shadow(0 0.15em 0 rgba(0, 0, 0, 0.35))
// Silver frame: a champion (50 % more health than its kind). A 1 px silver
// edge read as the plain slate one in play, so its frame is twice as thick,
// with a bright silver sheen and glow round it.
.champion .cells
  --tf-edge: #e8eef8
  +tech-track(var(--tf-edge), 0.4em, 2px)
  filter: drop-shadow(0 0 0.35em rgba(232, 238, 248, 0.85)) drop-shadow(0 0 0.9em rgba(190, 205, 230, 0.45)) drop-shadow(0 0.15em 0 rgba(0, 0, 0, 0.35))
  .cell:first-child
    +tech-well-cut(0.4em, 2px, 4px, 4px, 1.5px, true, false)
  .cell:last-child
    +tech-well-cut(0.4em, 2px, 4px, 4px, 1.5px, false, true)
// Out of sight: faint, grey, the plate's rim broken into dashes, no blink —
// a lock on nothing that can be hit. It fades out; seen again, it is back at
// once (no transition on the way back). On the children, so the frame's own
// opacity and transition stay free for its enter/leave.
.target.lost
  .row, .cells
    opacity: 0.38
    filter: grayscale(1)
    transition: opacity 0.15s, filter 0.15s
  .cells
    --tf-edge: #6b7a9e
  .cell.last
    animation: none
.tf-enter-active, .tf-leave-active
  transition: opacity 0.2s, transform 0.2s
.tf-enter-from, .tf-leave-to
  opacity: 0
  transform: translate(-50%, -8px)
@keyframes blink
  50%
    opacity: 0.15
@media (max-aspect-ratio: 1/1)
  .target
    top: calc(env(safe-area-inset-top, 0px) + clamp(8px, 2.2vmin, 18px) + clamp(36px, 8vmin, 48px) + 40px)
// No blink: the last cell burns white-hot instead.
@media (prefers-reduced-motion: reduce)
  .cell.last
    animation: none
    background: linear-gradient(#ffffff 0%, #ffffff 28%, #ffd2a6 28%, #ffd2a6 100%)
</style>
