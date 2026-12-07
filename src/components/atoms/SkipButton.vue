<template lang="pug">
  //- THE skip button of every cutscene (the intro, the debrief, the ending,
  //- Vex's scenes in the Lab, the exit and boss cuts): the word, the skip
  //- glyph and, with a keyboard, the Space cap: Space skips them all.
  //- `passive`: only the sign, where a press anywhere skips (no own target).
  component.skip-btn(
    :is="passive ? 'span' : 'button'"
    :type="passive ? undefined : 'button'"
    :aria-hidden="passive ? 'true' : undefined"
    :aria-keyshortcuts="passive ? undefined : 'Space Escape'"
    :class="{ passive }"
    @pointerdown.stop
    @click.stop="!passive && emit('skip')"
  )
    span.skip-label {{ t('ui.skip') }}
    span.skip-icon(aria-hidden="true")
      GameIcon(name="skip-forward")
    KeyCap.skip-kc(v-if="keyboardLikely" code="Space")
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import GameIcon from '@/components/icons/GameIcon.vue'
import KeyCap from '@/components/hud/KeyCap.vue'
import { keyboardLikely } from '@/use/useKeyboardLikely'

defineProps<{ passive?: boolean }>()
const emit = defineEmits<{ skip: [] }>()
const { t } = useI18n()
</script>

<style scoped lang="sass">
@use '@/assets/css/tech' as *
.skip-btn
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
  pointer-events: auto
  +tech-plate(var(--ui-cyan), tech-fill(var(--ui-cyan), 24%), 0.6em, var(--ui-edge), false)
  @media (hover: hover)
    &:hover
      --plate-edge: var(--ui-cyan-hi)
  &:active
    --plate-fill: #{tech-fill(var(--ui-cyan), 36%)}
  &:focus-visible
    --plate-edge: var(--ui-gold)
  &.passive
    pointer-events: none
    cursor: default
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
</style>
