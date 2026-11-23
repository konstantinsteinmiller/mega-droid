<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import GameIcon from '@/components/icons/GameIcon.vue'

interface Option {
  value: string | number
  label: string
  /** The label's own language (a language picker's autonyms): its font
   *  fallback and its uppercasing follow it, not the UI's language. */
  lang?: string
}

interface Props {
  modelValue: string | number
  options: Option[]
  placeholder?: string
  label?: string
  maxHeight?: string
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: 'SELECT...',
  maxHeight: '200px'
})

const emit = defineEmits(['update:modelValue'])

const isOpen = ref(false)
const dropdownRef = ref<HTMLElement | null>(null)

const selectedLabel = computed(() => {
  const option = props.options.find(opt => opt.value === props.modelValue)
  return option ? option.label : props.placeholder
})
const selectedLang = computed(() => props.options.find(opt => opt.value === props.modelValue)?.lang)

/** The list opens upward when there is more room above, and never runs past
 *  the viewport: on a 640×360 phone the difficulty list ran under the
 *  Options footer and cut "SCHWER" off (playtest 2026-10-07). */
const openUp = ref(false)
const listMax = ref(props.maxHeight)
const compact = ref(false)
const fitList = (): void => {
  const el = dropdownRef.value
  if (!el) return
  const r = el.getBoundingClientRect()
  // The box that clips it: the nearest scrolling ancestor (a modal's body),
  // else the viewport.
  let top = 0
  let bottom = window.innerHeight
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY
    if (o === 'auto' || o === 'scroll' || o === 'hidden') {
      const b = p.getBoundingClientRect()
      top = Math.max(top, b.top)
      bottom = Math.min(bottom, b.bottom)
      break
    }
  }
  const below = bottom - r.bottom - 16
  const above = r.top - top - 16
  const want = parseFloat(props.maxHeight) || 200
  openUp.value = below < Math.min(want, 160) && above > below
  const room = Math.max(96, openUp.value ? above : below)
  listMax.value = `${Math.min(want, room)}px`
  // Short of room: tighter rows, so a short list still fits whole.
  compact.value = room < want
}
const toggle = () => {
  if (!isOpen.value) fitList()
  isOpen.value = !isOpen.value
}

const selectOption = (value: string | number) => {
  emit('update:modelValue', value)
  isOpen.value = false
}

// Close when clicking outside
const handleClickOutside = (event: MouseEvent) => {
  if (dropdownRef.value && !dropdownRef.value.contains(event.target as Node)) {
    isOpen.value = false
  }
}

onMounted(() => document.addEventListener('click', handleClickOutside))
onUnmounted(() => document.removeEventListener('click', handleClickOutside))
</script>

<template lang="pug">
  div.f-select(ref="dropdownRef")
    //- Label (Optional)
    div.label-text(v-if="label") {{ label }}

    //- The trigger: a tech plate like every other control.
    button.f-select__trigger(
      type="button"
      :class="{ 'is-open': isOpen }"
      :aria-expanded="isOpen"
      @click="toggle"
    )
      span.f-select__body
        span.f-select__value.text(:lang="selectedLang") {{ selectedLabel }}
        span.f-select__caret-wrap(:class="{ 'is-flipped': isOpen }")
          GameIcon.f-select__caret(name="down")

    //- The dropdown menu: a plate of its own, options as inset strips.
    transition(name="pop")
      div.f-select__menu(
        v-if="isOpen"
        :class="openUp ? 'is-up' : 'is-down'"
      )
        div.f-select__list.custom-scrollbar(:style="{ maxHeight: listMax }")
          div.f-select__item(
            v-for="option in options"
            :key="option.value"
            :class="{ 'is-selected': modelValue === option.value, 'is-compact': compact }"
            @click="selectOption(option.value)"
          )
            span.f-select__option.text(:lang="option.lang") {{ option.label }}
</template>

<style scoped lang="sass">
@use '@/assets/css/tech' as *
.f-select
  position: relative
  width: 100%

.f-select__trigger
  display: block
  position: relative
  width: 100%
  padding: 0
  border: 0
  background: none
  cursor: pointer
  user-select: none
  touch-action: manipulation
  -webkit-tap-highlight-color: transparent
  transition: transform 75ms ease-out, filter 75ms ease-out
  filter: drop-shadow(0 0 0.4em color-mix(in srgb, var(--ui-cyan) 30%, transparent))

  &:hover
    filter: brightness(1.12) drop-shadow(0 0 0.5em color-mix(in srgb, var(--ui-cyan) 50%, transparent))
  &:active
    transform: scale(0.98)
  &:focus-visible .f-select__body, &.is-open .f-select__body
    --plate-edge: var(--ui-text)

// Fluid metrics replace the old fixed `text-sm md:text-lg` / `px-4 py-3` pairs
// so the control reads the same on a 320px phone and a 4K desktop, and the
// `min-height` floor guarantees a legal touch target in every layout.
.f-select__body
  display: flex
  align-items: center
  justify-content: space-between
  box-sizing: border-box
  min-height: 2.75rem
  min-width: clamp(6rem, 40vw, 9rem)
  // The cut is 0.55rem: pad at least that on the sides.
  padding: clamp(0.4rem, 1.8vw, 0.75rem) clamp(0.7rem, 3vw, 1.1rem)
  +tech-plate(var(--ui-cyan), tech-fill(var(--ui-cyan), 22%), 0.55rem)

// The caret is the shared `down` chevron — solid like the rest of the set.
// Nested to outrank `GameIcon`'s own `.game-icon` rule, which carries the same
// specificity a flat class selector would — on a tie the winner is whichever
// stylesheet the bundler emitted last.
.f-select__caret-wrap
  flex: 0 0 auto
  color: var(--ui-cyan-hi)
  transition: transform 200ms

  &.is-flipped
    transform: rotate(180deg)

  .f-select__caret
    width: 1.25rem
    height: 1.25rem
    filter: drop-shadow(0.05em 0.07em 0 var(--ui-ink))

.f-select__value
  display: block
  margin-inline-end: 0.5rem
  overflow: hidden
  text-overflow: ellipsis
  white-space: nowrap
  font-size: clamp(0.7rem, 3vw, 1.05rem)

.f-select__menu
  position: absolute
  z-index: 1
  left: 0
  right: 0
  box-sizing: border-box
  padding: 0.5rem
  // The cut and the edge on the menu; no overflow:hidden needed, the clip does it.
  +tech-plate(var(--ui-cyan), linear-gradient(180deg, var(--ui-deep-2), var(--ui-deep-3)), 0.55rem)
  filter: drop-shadow(0 0.4em 0.8em rgba(0, 0, 0, 0.55))

  &.is-down
    margin-top: 0.75rem
  &.is-up
    bottom: 100%
    margin-bottom: 0.75rem

.f-select__list
  overflow-y: auto

.f-select__item
  position: relative
  margin-bottom: 0.25rem
  padding: 0.75rem
  cursor: pointer
  border-inline-start: var(--ui-rim-w) solid transparent
  transition: background-color 75ms
  &:last-child
    margin-bottom: 0
  &.is-compact
    padding: 0.375rem 0.75rem
  &:hover
    background: color-mix(in srgb, var(--ui-blue) 28%, transparent)
  &:active
    transform: scale(0.97)
  &.is-selected
    background: linear-gradient(90deg, color-mix(in srgb, var(--ui-cyan) 34%, transparent), color-mix(in srgb, var(--ui-cyan) 8%, transparent))
    border-inline-start-color: var(--ui-cyan)

.f-select__option
  display: block
  font-size: clamp(0.7rem, 3vw, 1rem)

.label-text
  margin: 0 0 0.25rem 0.25rem
  font-size: clamp(0.75rem, 3.2vw, 1.1rem)
  letter-spacing: 0.08em
  text-transform: uppercase
  color: var(--ui-dim)

.text, .label-text
  font-weight: 700
  text-transform: uppercase
  letter-spacing: 0.05em
  color: var(--ui-text)
  text-shadow: var(--ui-text-outline)

.label-text
  color: var(--ui-dim)

/* Custom Scrollbar: a thin machined rail */
.custom-scrollbar
  &::-webkit-scrollbar
    width: 10px

  &::-webkit-scrollbar-track
    background: var(--ui-ink)
    margin: 4px

  &::-webkit-scrollbar-thumb
    background: var(--ui-cyan)
    border: 2px solid var(--ui-ink)

    &:hover
      background: var(--ui-cyan-hi)

/* Transition Animations */
.pop-enter-active, .pop-leave-active
  transition: transform 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275), opacity 0.1s

.pop-enter-from, .pop-leave-to
  opacity: 0
  transform: translateY(-10px) scale(0.95)
</style>
