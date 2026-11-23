<script setup lang="ts">
export interface TabOption {
  label: string
  value: string | number
  /** Optional image icon shown instead of the label. */
  icon?: string
}

interface Props {
  modelValue: string | number
  options: TabOption[]
}

defineProps<Props>()
const emit = defineEmits(['update:modelValue'])

const selectTab = (value: string | number): void => {
  emit('update:modelValue', value)
}
</script>

<template lang="pug">
  //- The row scrolls horizontally rather than wrapping: on a 320px phone with
  //- four tabs, wrapping would push the modal content down and the previous
  //- fixed padding compensation would no longer clear the header.
  div.f-tabs(role="tablist")
    button.f-tabs__tab(
      v-for="tab in options"
      :key="tab.value"
      type="button"
      role="tab"
      :aria-selected="modelValue === tab.value"
      :class="{ 'is-active': modelValue === tab.value }"
      @click="selectTab(tab.value)"
    )
      span.f-tabs__body
        img.f-tabs__icon(v-if="tab.icon" :src="tab.icon" :alt="tab.label" draggable="false")
        span.f-tabs__label(v-else) {{ tab.label }}
</template>

<style scoped lang="sass">
@use '@/assets/css/tech' as *
.f-tabs
  display: flex
  align-items: flex-end
  justify-content: center
  gap: 0.25rem
  max-width: 100%
  padding-inline: clamp(0.25rem, 2vw, 1rem)
  // Room above for the lifted active tab, below for its halo.
  padding-top: 0.3rem
  overflow-x: auto
  overflow-y: hidden
  scrollbar-width: none

  &::-webkit-scrollbar
    display: none

.f-tabs__tab
  position: relative
  flex: 0 0 auto
  // Floor so a tab can never render as an invisible sliver.
  min-width: 3.25rem
  min-height: 2.5rem
  padding: 0
  border: 0
  background: none
  cursor: pointer
  opacity: 0.85
  transition: transform 140ms ease-out, opacity 140ms ease-out, filter 140ms ease-out
  -webkit-tap-highlight-color: transparent

  &:hover
    opacity: 1

  &:active
    transform: scale(0.94)

  &:focus-visible .f-tabs__body
    --plate-edge: var(--ui-text)

  &.is-active
    z-index: 10
    opacity: 1
    translate: 0 -0.2rem
    filter: drop-shadow(0 0 0.45em color-mix(in srgb, var(--ui-gold) 45%, transparent))

// A tab is a plate; the active one only swaps its tone variables.
.f-tabs__body
  position: relative
  display: flex
  align-items: center
  justify-content: center
  box-sizing: border-box
  min-height: 2.5rem
  // The cut is 0.45rem: pad at least that on the sides or a letter is sliced.
  padding: clamp(0.2rem, 1vw, 0.4rem) clamp(0.7rem, 3.2vw, 1.35rem)
  color: var(--ui-slate-hi)
  transition: color 140ms ease-out
  +tech-plate(var(--ui-slate), tech-fill(var(--ui-slate), 14%), 0.45rem, var(--ui-edge), false)

  .f-tabs__tab:hover &
    --plate-edge: var(--ui-blue)

  .f-tabs__tab.is-active &
    --plate-edge: var(--ui-gold)
    --plate-fill: #{tech-fill(var(--ui-gold), 34%)}
    color: var(--ui-gold-hi)

.f-tabs__label
  font-weight: 700
  text-transform: uppercase
  letter-spacing: 0.06em
  white-space: nowrap
  font-size: clamp(0.65rem, 2.9vw, 1rem)
  text-shadow: var(--ui-text-outline)

.f-tabs__icon
  width: clamp(1.15rem, 5vw, 1.75rem)
  height: clamp(1.15rem, 5vw, 1.75rem)
  object-fit: contain
  pointer-events: none
</style>
