<script setup lang="ts">
import { computed, useSlots } from 'vue'
import { useI18n } from 'vue-i18n'
import GameIcon from '@/components/icons/GameIcon.vue'
import { resolveIconLabel } from '@/components/icons/iconLabels'
import type { GameIconName } from '@/components/icons/iconNames'

/**
 * The standard HUD chip used by every meta button in the bottom rows
 * (Daily Rewards, Missions, Achievements, Battle Pass, Ad Reward, Settings,
 * Tech Tree, Themes).
 *
 * Exists to kill the copy-pasted `scale-80 sm:scale-100` wrappers that used to
 * live in each of those components. Those transforms shrank the painted chip
 * without shrinking its layout box, so the bottom row reserved full-size gaps
 * around 80%-size buttons and the spacing looked wrong on exactly the screens
 * that could least afford it. Everything here is fluid `clamp()` sizing with a
 * hard 2.5rem floor, so the row is compact on a 320px phone, comfortable on a
 * tablet, and never collapses.
 *
 * The glyph normally comes from the shared set via the `icon` prop; the default
 * slot stays for the handful of marks that are art rather than UI (a bitmap
 * prop, a component with its own fallback logic). `badge` = the corner
 * indicator (claim count, reward pill, timer).
 */

interface Props {
  /** Colour family. `gold` is the "there is something to collect" default. */
  tone?: 'gold' | 'blue' | 'green' | 'slate'
  /** Soft glow pulse — used when the button has an unclaimed reward. */
  attention?: boolean
  isDisabled?: boolean
  /** A glyph from the shared set. Ignored when the default slot is filled. */
  icon?: GameIconName
  /** A painting under `images/ui/` that may stand in for the glyph once the
   *  art pipeline has produced it — see `ArtIcon`. */
  art?: string
  ariaLabel?: string
}

const props = withDefaults(defineProps<Props>(), {
  tone: 'gold',
  attention: false,
  isDisabled: false
})

defineEmits(['click'])

const slots = useSlots()
const { t, te } = useI18n()

/** The caller's label, or the shared floor under a glyph that arrived without
 *  one — see `iconLabels.ts`. */
const resolvedAriaLabel = computed<string | undefined>(
  () => resolveIconLabel(props.ariaLabel, props.icon, t, te)
)
</script>

<template lang="pug">
  button.f-hud-button(
    type="button"
    :class="[`tone-${tone}`, { 'is-attention': attention, 'is-disabled': isDisabled }]"
    :aria-label="resolvedAriaLabel"
    :disabled="isDisabled"
    @click="!isDisabled && $emit('click')"
  )
    span.f-hud-button__body
      GameIcon.f-hud-button__glyph(v-if="icon && !slots.default" :name="icon")
      slot
    span.f-hud-button__badge(v-if="$slots.badge")
      slot(name="badge")
</template>

<style scoped lang="sass">
@use '@/assets/css/tech' as *
.f-hud-button
  --fhb-tone: var(--ui-gold)
  --fhb-tone-hi: var(--ui-gold-hi)
  position: relative
  display: inline-flex
  align-items: center
  justify-content: center
  flex: 0 0 auto
  // Floors keep the tap target legal and the chip visible in any layout.
  min-width: 2.5rem
  min-height: 2.5rem
  width: clamp(2.5rem, 11vw, 3.4rem)
  height: clamp(2.5rem, 11vw, 3.4rem)
  padding: 0
  border: 0
  background: none
  cursor: pointer
  pointer-events: auto
  touch-action: manipulation
  -webkit-tap-highlight-color: transparent
  transition: transform 90ms ease-out, filter 90ms ease-out
  // A clip-path eats a box-shadow; a filter on the button runs after it.
  filter: drop-shadow(0 0 0.4em color-mix(in srgb, var(--fhb-tone) 35%, transparent))

  &:hover:not(.is-disabled)
    filter: brightness(1.15) drop-shadow(0 0 0.5em color-mix(in srgb, var(--fhb-tone) 55%, transparent))

  &:active:not(.is-disabled)
    transform: translateY(2px) scale(0.94)

  &:focus-visible .f-hud-button__body
    --plate-edge: var(--ui-text)

  &.is-disabled
    opacity: 0.45
    filter: grayscale(1)
    cursor: not-allowed

.f-hud-button__body
  position: relative
  display: flex
  align-items: center
  justify-content: center
  width: 100%
  height: 100%
  box-sizing: border-box
  color: var(--fhb-tone-hi)
  +tech-plate(var(--fhb-tone), tech-fill(var(--fhb-tone), 24%), 0.55rem)

  // The glyph fills a consistent fraction of the chip regardless of chip size,
  // so a row of mixed icons reads as one set. A bitmap needs the larger box to
  // read as the same optical size — its art carries its own margin, a vector
  // glyph does not.
  .f-hud-button__glyph
    width: 54%
    height: 54%
    filter: drop-shadow(0.05em 0.07em 0 var(--ui-ink))

  // A painted glyph carries its own outline and sits larger than a flat one.
  img.f-hud-button__glyph
    width: 70%
    height: 70%

  :slotted(svg), :slotted(img)
    width: 62%
    height: 62%
    pointer-events: none

.f-hud-button__badge
  position: absolute
  top: 0
  right: 0
  translate: 30% -30%
  display: flex
  align-items: center
  justify-content: center
  pointer-events: none

// ─── Tones ──────────────────────────────────────────────────────────────────

.tone-gold
  --fhb-tone: var(--ui-gold)
  --fhb-tone-hi: var(--ui-gold-hi)
.tone-blue
  --fhb-tone: var(--ui-blue)
  --fhb-tone-hi: var(--ui-blue-hi)
.tone-green
  --fhb-tone: var(--ui-ok)
  --fhb-tone-hi: var(--ui-ok-hi)
.tone-slate
  --fhb-tone: var(--ui-slate)
  --fhb-tone-hi: var(--ui-slate-hi)

// The pulse animates a child's opacity, never the button itself, and follows
// the plate round its cuts (a plain border ring would be clipped square).
.is-attention .f-hud-button__body::after
  content: ''
  position: absolute
  inset: 0
  border: calc(var(--ui-edge) * 1.5) solid var(--fhb-tone-hi)
  background: tech-cut-strokes(var(--fhb-tone-hi), 0.55rem, calc(var(--ui-edge) * 1.5))
  opacity: 0
  pointer-events: none
  animation: hud-pulse 1.6s ease-in-out infinite

@keyframes hud-pulse
  50%
    opacity: 0.9

@media (prefers-reduced-motion: reduce)
  .is-attention .f-hud-button__body::after
    animation: none
    opacity: 0.6
</style>
