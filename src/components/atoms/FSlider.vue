<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  modelValue: number
  min?: number
  max?: number
  step?: number
  label?: string
  /** Overrides the tone of the fill and thumb (a CSS colour). */
  colorFrom?: string
  /** Kept for callers; the plate paints one tone now. */
  colorTo?: string
  trackColor?: string
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: 50,
  min: 0,
  max: 100,
  step: 1,
  colorFrom: '',
  colorTo: '',
  trackColor: '#1a2b4b' // Dark Blue depth
})

const emit = defineEmits(['update:modelValue'])

const progress = computed(() => {
  return ((props.modelValue - props.min) / (props.max - props.min)) * 100
})

const updateValue = (event: Event) => {
  const target = event.target as HTMLInputElement
  emit('update:modelValue', Number(target.value))
}
</script>

<template lang="pug">
  div.f-slider-container(:style="colorFrom ? { '--fsl-tone': colorFrom } : undefined")
    //- Label (Optional)
    div.slider-label(v-if="label") {{ label }}

    div.f-slider__row
      //- The track: a cut well with ruler ticks.
      div.f-slider__track
        //- Progress fill, cut to clear the track's edge along its corners.
        div.f-slider__fill(:style="{ width: `${progress}%` }")

      //- Native Input (Invisible but functional)
      input.f-slider__input(
        type="range"
        :min="min"
        :max="max"
        :step="step"
        :value="modelValue"
        @input="updateValue"
      )

      //- Custom Thumb (Visual Only): a hexagon socket.
      div.thumb-visual(:style="{ left: `calc(${progress}% - var(--fsl-thumb) / 2)` }")
        span.thumb-hex
        span.thumb-grip
</template>

<style scoped lang="sass">
@use '@/assets/css/tech' as *
.slider-label
  margin-bottom: 0.5rem
  text-align: start
  font-size: clamp(0.75rem, 3.2vw, 1.1rem)
  font-weight: 700
  text-transform: uppercase
  letter-spacing: 0.08em
  color: var(--ui-dim)
  text-shadow: var(--ui-text-outline)

.f-slider-container
  --fsl-tone: var(--ui-cyan)
  width: 100%
  // Thumb size drives the row height, the track height AND the left offset, so
  // all three stay in sync at any viewport instead of a hard-coded 40px.
  --fsl-thumb: clamp(2rem, 9vw, 2.5rem)
  padding-block: clamp(0.4rem, 2vw, 1rem)
  -webkit-tap-highlight-color: transparent

.f-slider__row
  position: relative
  display: flex
  align-items: center
  height: var(--fsl-thumb)

.f-slider__track
  position: absolute
  inset: 0
  margin-block: auto
  height: calc(var(--fsl-thumb) * 0.6)
  box-sizing: border-box
  +tech-track(var(--fsl-tone), 0.4rem, var(--ui-edge))

.f-slider__fill
  height: 100%
  transition: width 75ms
  background: linear-gradient(180deg, color-mix(in srgb, var(--fsl-tone) 70%, white) 0%, var(--fsl-tone) 45%, color-mix(in srgb, var(--fsl-tone) 55%, var(--ui-ink)) 100%)
  +tech-track-fill(0.4rem, var(--ui-edge))

.f-slider__input
  position: absolute
  inset: 0
  z-index: 10
  width: 100%
  height: var(--fsl-thumb)
  opacity: 0
  cursor: pointer
  touch-action: manipulation

.thumb-visual
  position: absolute
  display: flex
  align-items: center
  justify-content: center
  width: var(--fsl-thumb)
  height: var(--fsl-thumb)
  pointer-events: none
  filter: drop-shadow(0 0 0.35em color-mix(in srgb, var(--fsl-tone) 55%, transparent))

.thumb-hex
  position: absolute
  inset: 0
  +tech-hex(var(--fsl-tone), linear-gradient(180deg, var(--ui-deep-1), var(--ui-deep-3)), var(--ui-rim-w))

.thumb-grip
  position: relative
  width: 0.3rem
  height: 1rem
  background: var(--fsl-tone)
  box-shadow: -0.4rem 0 0 var(--fsl-tone), 0.4rem 0 0 var(--fsl-tone)
  opacity: 0.8

/* Ensure the native range covers the whole area for better hitboxes */
input[type="range"]
  -webkit-appearance: none
  background: transparent

  &::-webkit-slider-thumb
    -webkit-appearance: none
    width: var(--fsl-thumb)
    height: var(--fsl-thumb)
    cursor: pointer

  &::-moz-range-thumb
    width: var(--fsl-thumb)
    height: var(--fsl-thumb)
    cursor: pointer
    border: none
    background: transparent
</style>
