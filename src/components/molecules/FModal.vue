<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import FTabs, { type TabOption } from '@/components/atoms/FTabs.vue'
import GameIcon from '@/components/icons/GameIcon.vue'
import { sfx } from '@/game/audio/sfx'
import { acquireModalOpen, type ModalHold } from '@/use/useModalState'
import { modalBannerShown, modalMayBringBanner } from '@/use/useAdBanners'
import { isSdkActive, requestBanner, clearBanner } from '@/use/useCrazyGames'
import { isCrazyWeb } from '@/use/useUser'

const { t } = useI18n()

interface Props {
  modelValue: boolean | any
  title?: string
  isClosable?: boolean
  /** A click on the backdrop closes it (with `isClosable`); false for a question
   *  that must be answered: only its X or its buttons close it. */
  closeOnBackdrop?: boolean
  tabs?: TabOption[]
  activeTab?: string | number
  /** Room for a CrazyGames banner under the modal, where it fits without
   *  making the modal scroll (a menu, never over gameplay). */
  banner?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  isClosable: true,
  closeOnBackdrop: true,
  tabs: () => []
})

const emit = defineEmits(['update:modelValue', 'update:activeTab'])

// Root is a <Teleport>, so class/style passed by parents can't auto-inherit and
// Vue warns about extraneous attrs. Opt out and forward $attrs explicitly.
defineOptions({ inheritAttrs: false })



// ─── Header / content overlap ───────────────────────────────────────────────
//
// The ribbon header deliberately overhangs the frame's top edge (that's the
// look). Previously the content slot compensated with a hard-coded
// `pt-6 sm:pt-7 md:pt-9`, which is a guess: it was too small when the title
// wrapped to two lines or the tab row grew, and the first row of content ended
// up UNDER the ribbon.
//
// Now the header's real height is measured with a ResizeObserver and published
// as `--fmodal-header-overlap`. The content slot pads by exactly the amount the
// header actually overhangs, so an overlap is impossible at any viewport, in
// any language, at any font size.
const headerRef = ref<HTMLElement | null>(null)
const headerOverlap = ref(0)
let observer: ResizeObserver | null = null

/** How far the header dips INTO the frame, in px. The header sits above the
 *  frame and is pulled down by this much (see `--fmodal-header-dip`), so the
 *  content must clear exactly that plus a small breathing gap. */
const HEADER_DIP_RATIO = 0.55

const measureHeader = (): void => {
  const el = headerRef.value
  if (!el) { headerOverlap.value = 0; return }
  const h = el.getBoundingClientRect().height
  headerOverlap.value = h > 0 ? Math.round(h * HEADER_DIP_RATIO) : 0
}

const attachObserver = async (): Promise<void> => {
  await nextTick()
  if (!headerRef.value) return
  observer?.disconnect()
  observer = new ResizeObserver(measureHeader)
  observer.observe(headerRef.value)
  measureHeader()
}

// ─── Modal-open signal (CrazyGames gameplayStop/Start) ──────────────────────
// Centralised here so every FModal consumer participates without per-modal
// wiring. Refcounted; held once per open, dropped on close or unmount.
let releaseModalOpen: ModalHold | null = null
/** This modal's place in the open stack (0 = closed): its banner shows only on top. */
const modalId = ref(0)
const markOpen = (): void => { if (!releaseModalOpen) { releaseModalOpen = acquireModalOpen(); modalId.value = releaseModalOpen.id } }
const markClosed = (): void => { releaseModalOpen?.(); releaseModalOpen = null; modalId.value = 0 }

watch(() => props.modelValue, (open, prev) => {
  if (open && !prev) sfx('uiOpen')
  else if (!open && prev) sfx('uiClose')
  if (open) { markOpen(); void attachObserver() } else { markClosed(); observer?.disconnect() }
})

// Re-measure when the header's content changes (title text, tab set).
watch(() => [props.title, props.tabs?.length], () => { void nextTick(measureHeader) })

onMounted(() => {
  if (props.modelValue) { markOpen(); void attachObserver() }
})
onUnmounted(() => {
  markClosed()
  observer?.disconnect()
  observer = null
})

// ─── Fit: the whole modal, ribbon included, inside the window ───────────────
//
// The container is zoomed (`--ui-scale`) and engines disagree on how a
// percentage `max-height` meets `zoom` (Safari resolves it before the zoom,
// so a scaled modal could overflow and centring pushed the ribbon off the
// top: CG QA, iPad and the CG iframe). The room is measured in screen px and
// handed over as a px length divided by the zoom actually applied, which
// every engine scales the same way.
const rootRef = ref<HTMLElement | null>(null)
const containerRef = ref<HTMLElement | null>(null)
const contentRef = ref<HTMLElement | null>(null)
const bannerBox = ref<{ w: number; h: number } | null>(null)
const BANNER_ID = 'fmodal-banner'
const BANNER_GAP = 10
/** CrazyGames' fixed banner sizes, largest first. */
const BANNER_SIZES = [{ w: 728, h: 90 }, { w: 468, h: 60 }, { w: 320, h: 50 }]
const bannerPreview = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('bannerpreview')
// One banner at a time: none of its own while a Lab station's is up (CG QA).
const bannerOn = (): boolean => !!props.banner && modalMayBringBanner() && ((isCrazyWeb && isSdkActive.value) || bannerPreview)
/** Covered by a modal or overlay above it, the banner is hidden, not cleared
 *  (`useAdBanners.ts`): the SDK refreshes only what shows. */
const bannerShown = computed(() => modalBannerShown(modalId.value))
/** A request asked for while covered: sent once the banner shows. */
let bannerPending = false
const askBanner = (): void => {
  if (bannerPreview || !bannerBox.value || !document.getElementById(BANNER_ID)) { bannerPending = false; return }
  if (!bannerShown.value) { bannerPending = true; return }
  bannerPending = false
  void requestBanner(BANNER_ID)
}
watch(bannerShown, (v) => { if (v && bannerPending) void nextTick(askBanner) })

const zoomOf = (el: HTMLElement): number => {
  const z = parseFloat(getComputedStyle(el).zoom || '1')
  return Number.isFinite(z) && z > 0 ? z : 1
}
/** The room the modal's box has, in screen px, with `reserve` px kept free under it. */
const roomFor = (root: HTMLElement, reserve: number): number => {
  const cs = getComputedStyle(root)
  return root.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - reserve
}
const applyFit = (root: HTMLElement, box: HTMLElement, reserve: number): void => {
  const h = Math.max(0, roomFor(root, reserve) / zoomOf(box))
  box.style.setProperty('--fmodal-fit', `${Math.floor(h)}px`)
}

let lastBannerKey = ''
const fit = (): void => {
  const root = rootRef.value
  const box = containerRef.value
  if (!root || !box) return
  let pick: { w: number; h: number } | null = null
  if (bannerOn()) {
    const content = contentRef.value
    for (const s of BANNER_SIZES) {
      if (s.w > window.innerWidth - 2 * BANNER_GAP) continue
      // Try it: a banner that would make the menu scroll is not worth it.
      applyFit(root, box, s.h + BANNER_GAP)
      if (!content || content.scrollHeight <= content.clientHeight + 1) { pick = s; break }
    }
  }
  applyFit(root, box, pick ? pick.h + BANNER_GAP : 0)
  const key = pick ? `${pick.w}x${pick.h}` : ''
  if (key === lastBannerKey) return
  lastBannerKey = key
  bannerBox.value = pick
  clearBanner(BANNER_ID)
  // The box mounts on the next tick; the SDK looks it up by id.
  bannerPending = false
  if (pick) void nextTick(askBanner)
}
const fitSoon = (): void => { void nextTick(fit) }
let fitObserver: ResizeObserver | null = null
const startFit = async (): Promise<void> => {
  await nextTick()
  fitObserver?.disconnect()
  if (typeof ResizeObserver === 'function') {
    fitObserver = new ResizeObserver(fit)
    if (rootRef.value) fitObserver.observe(rootRef.value)
    if (contentRef.value?.firstElementChild) fitObserver.observe(contentRef.value.firstElementChild)
  }
  fit()
}
const stopFit = (): void => {
  fitObserver?.disconnect(); fitObserver = null
  if (lastBannerKey) clearBanner(BANNER_ID)
  lastBannerKey = ''
  bannerPending = false
  bannerBox.value = null
}
watch(() => props.modelValue, (open) => { if (open) void startFit(); else stopFit() })
onMounted(() => {
  window.addEventListener('resize', fitSoon)
  if (props.modelValue) void startFit()
})
onUnmounted(() => {
  window.removeEventListener('resize', fitSoon)
  stopFit()
})

const close = (): void => emit('update:modelValue', false)
const handleTabChange = (val: string | number): void => emit('update:activeTab', val)
</script>

<template lang="pug">
  //- Teleport to body so `position: fixed` isn't trapped by an ancestor
  //- transform, which would promote that ancestor to a containing block.
  Teleport(to="body")
    Transition(
      name="pop"
      appear
      enter-active-class="transition-all duration-[380ms] ease-[cubic-bezier(0.18,0.89,0.32,1.28)]"
      leave-active-class="transition-all duration-[180ms] ease-[cubic-bezier(0.6,-0.28,0.735,0.045)]"
      enter-from-class="opacity-0 scale-90 translate-y-6"
      leave-to-class="opacity-0 scale-90 translate-y-6"
    )
      div.f-modal(
        v-if="modelValue"
        ref="rootRef"
        v-bind="$attrs"
        :style="{ '--fmodal-header-overlap': headerOverlap + 'px', '--fmodal-banner': bannerBox ? (bannerBox.h + BANNER_GAP) + 'px' : '0px' }"
        role="dialog"
        aria-modal="true"
      )
        //- Backdrop
        div.f-modal__backdrop(@click="isClosable && closeOnBackdrop && close()")

        div.f-modal__container(ref="containerRef" :class="{ 'f-modal__container--tabbed': tabs && tabs.length > 0 }")
          //- Header (title ribbon or tab bar). Lives IN the layout flow so it
          //- can never be pushed above the viewport's top edge.
          div.f-modal__header(
            v-if="(tabs && tabs.length > 0) || title"
            ref="headerRef"
          )
            FTabs(
              v-if="tabs && tabs.length > 0"
              :model-value="activeTab"
              :options="tabs"
              @update:model-value="handleTabChange"
            )
            div.f-modal__ribbon(v-else-if="title")
              span.f-modal__ribbon-body
                span.f-modal__ribbon-text {{ title }}

          //- Frame: a tech plate. Its clip-path would cut off the close button
          //- that overhangs the corner, so the button sits beside it, on the wrap.
          div.f-modal__frame-wrap
            button.f-modal__close(
              v-if="isClosable"
              type="button"
              :aria-label="t('close')"
              @click="close"
            )
              span.f-modal__close-body
                GameIcon.f-modal__close-icon(name="close")
            div.f-modal__frame
              //- Scrollable content. Top padding is the MEASURED header
              //- overhang plus a gap — never a guess.
              div.f-modal__content(ref="contentRef")
                slot

              //- Footer — pinned, collapses out of layout when empty.
              div.f-modal__footer
                slot(name="footer")

        //- Keeps the banner's strip free: centred together with the modal,
        //- so the modal always ends above the strip.
        div.f-modal__banner-room(v-if="bannerBox" aria-hidden="true")
        //- The banner's box, in the strip kept free under the modal (screen
        //- px, outside the zoom: the SDK fills it at its own size).
        div.f-modal__banner(
          v-if="bannerBox"
          :id="BANNER_ID"
          :class="{ preview: bannerPreview, covered: !bannerShown }"
          :style="{ width: bannerBox.w + 'px', height: bannerBox.h + 'px' }"
        )
</template>

<style scoped lang="sass">
@use '@/assets/css/tech' as *
.f-modal
  position: fixed
  inset: 0
  // Above the result overlay (`FReward`, z-100) and below the ad-blocker
  // explainer (z-150) and the splash (z-200). The shop is opened FROM the
  // result screen — at z-50 it rendered behind it and the player got a blurred
  // rectangle with the result buttons floating on top.
  z-index: 110
  display: flex
  flex-direction: column
  align-items: center
  // `safe`: a modal taller than the window starts at the top instead of
  // overflowing both edges (the ribbon was the part that got cut).
  justify-content: safe center
  // Room above for the ribbon's glow, on every screen.
  padding: calc(clamp(0.6rem, 2vw, 1rem) + env(safe-area-inset-top, 0px)) calc(clamp(0.4rem, 2vw, 1rem) + env(safe-area-inset-right, 0px)) calc(clamp(0.4rem, 2vw, 1rem) + env(safe-area-inset-bottom, 0px)) calc(clamp(0.4rem, 2vw, 1rem) + env(safe-area-inset-left, 0px))

.f-modal__backdrop
  position: absolute
  inset: 0
  background-color: rgba(4, 8, 18, 0.74)
  backdrop-filter: blur(4px)

.f-modal__container
  position: relative
  // Smaller on a small screen, the whole modal at once (`use/useUiScale.ts`).
  zoom: var(--ui-scale, 1)
  display: flex
  flex-direction: column
  flex: 0 1 auto
  min-height: 0
  width: 100%
  max-width: min(42rem, 96vw)
  // Measured room (`fit()`), px already divided by the zoom; 100% until then.
  max-height: var(--fmodal-fit, 100%)

// A tabbed modal keeps one height for every tab, so its tab bar stays put
// instead of jumping as a short tab re-centres it (playtest 2026-10-06).
.f-modal__container--tabbed
  height: min(36rem, var(--fmodal-fit, 100%))

.f-modal__banner-room
  flex: none
  height: var(--fmodal-banner, 0px)

.f-modal__banner
  position: absolute
  left: 50%
  bottom: calc(env(safe-area-inset-bottom, 0px) + 4px)
  translate: -50% 0
  z-index: 5
  &.covered
    visibility: hidden
    pointer-events: none
  &.preview
    outline: 2px dashed #ffd84a
    background: rgba(255, 216, 74, 0.12)

.f-modal__header
  position: relative
  z-index: 20
  display: flex
  flex-shrink: 0
  justify-content: center
  // The ribbon dips into the frame by HEADER_DIP_RATIO of its own height; the
  // negative margin removes that dip from the layout flow so the frame starts
  // underneath it.
  margin-bottom: calc(var(--fmodal-header-overlap, 0px) * -1)
  // The header is a full-width strip stacked ABOVE the frame (z 20) and the close
  // button overhangs into it: left clickable, it swallowed most of the X's press.
  // Only the tabs and the ribbon take the pointer; the strip itself is air.
  pointer-events: none
  .f-modal__ribbon, :deep(.f-tabs)
    pointer-events: auto

.f-modal__ribbon
  position: relative
  max-width: 100%
  filter: drop-shadow(0 0 0.5em color-mix(in srgb, var(--ui-gold) 40%, transparent))

.f-modal__ribbon-body
  position: relative
  display: flex
  align-items: center
  justify-content: center
  box-sizing: border-box
  min-height: 2.25rem
  padding: clamp(0.3rem, 1.4vw, 0.6rem) clamp(1.1rem, 6vw, 2.75rem)
  +tech-plate(var(--ui-gold), tech-fill(var(--ui-gold), 30%), 0.7rem)

.f-modal__ribbon-text
  color: var(--ui-text)
  font-weight: 700
  text-transform: uppercase
  letter-spacing: 0.08em
  text-align: center
  font-size: clamp(0.95rem, 4.4vw, 1.85rem)
  line-height: 1.15
  text-shadow: var(--ui-text-outline)

.f-modal__frame-wrap
  position: relative
  display: flex
  flex: 1 1 auto
  flex-direction: column
  // `min-height: 0` lets the inner scroll container actually scroll instead of
  // stretching the frame to fit its content.
  min-height: 0
  // The plate clips its own shadow; the halo is a filter on the wrap.
  filter: drop-shadow(0 0 0.9em color-mix(in srgb, var(--ui-cyan) 26%, transparent)) drop-shadow(0 0.5em 1em rgba(0, 0, 0, 0.5))

.f-modal__frame
  position: relative
  display: flex
  flex: 1 1 auto
  flex-direction: column
  min-height: 0
  box-sizing: border-box
  +tech-plate(var(--ui-cyan), linear-gradient(180deg, var(--ui-deep-2), var(--ui-deep-3)), clamp(0.9rem, 3.4vw, 1.5rem))

.f-modal__content
  flex: 1 1 auto
  min-height: 0
  overflow-y: auto
  overflow-x: hidden
  overscroll-behavior: contain
  color: var(--ui-text)
  text-align: center
  // The measured header overhang plus a breathing gap. This is the fix for the
  // "header overlaps the content" bug — it is derived, not guessed.
  padding-top: calc(var(--fmodal-header-overlap, 0px) + clamp(0.6rem, 2.4vw, 1.1rem))
  padding-bottom: clamp(0.4rem, 1.6vw, 0.75rem)
  padding-inline: clamp(0.5rem, 3vw, 1.5rem)

.f-modal__footer
  flex-shrink: 0
  display: flex
  justify-content: center
  gap: clamp(0.4rem, 2.4vw, 1rem)
  padding-bottom: clamp(0.4rem, 1.6vw, 0.75rem)
  padding-inline: clamp(0.5rem, 3vw, 1.5rem)

  &:empty
    display: none

.f-modal__close
  position: absolute
  top: 0
  right: 0
  z-index: 30
  // Overhang the frame corner, scaled with the viewport so it never collides
  // with the content on a small screen.
  translate: 28% -34%
  width: clamp(2.1rem, 8.5vw, 2.75rem)
  height: clamp(2.1rem, 8.5vw, 2.75rem)
  min-width: 2.1rem
  min-height: 2.1rem
  padding: 0
  border: 0
  background: none
  cursor: pointer
  -webkit-tap-highlight-color: transparent
  filter: drop-shadow(0 0 0.4em color-mix(in srgb, var(--ui-danger) 45%, transparent))

  // A few px of hit area beyond the plate, so a press on its very edge or on
  // a cut corner still lands on the button. The press itself moves the plate
  // INSIDE, never the button: a button that shrinks under the finger ends the
  // press outside itself, and the click is lost.
  &::after
    content: ''
    position: absolute
    inset: -0.4rem

  &:active .f-modal__close-body
    translate: 0 0.12rem
    scale: 0.92

.f-modal__close-body
  pointer-events: none
  transition: scale 90ms ease-out, translate 90ms ease-out
  position: relative
  display: flex
  align-items: center
  justify-content: center
  width: 100%
  height: 100%
  box-sizing: border-box
  color: var(--ui-danger-hi)
  +tech-plate(var(--ui-danger), tech-fill(var(--ui-danger), 40%), 0.5rem, var(--ui-edge), false)

  // Nested to outrank `GameIcon`'s own `.game-icon` rule, which has the same
  // specificity a flat class selector would.
  .f-modal__close-icon
    width: 45%
    height: 45%
    filter: drop-shadow(0.05em 0.07em 0 var(--ui-ink))

// ─── Short viewports (landscape phone, embedded iframe) ─────────────────────
// Claim the full short axis so the header is never pushed off-screen and the
// dead space above the modal collapses.
// The modal is as tall as its content (it used to be stretched to the full
// height, an empty frame with the ribbon pressed to the top edge: CG QA).
@media (max-height: 520px)
  .f-modal
    padding-block: calc(0.5rem + env(safe-area-inset-top, 0px)) calc(0.3rem + env(safe-area-inset-bottom, 0px))

  .f-modal__container
    max-width: min(46rem, 98vw)

  .f-modal__ribbon-text
    font-size: clamp(0.85rem, 3.4vh, 1.2rem)
</style>
