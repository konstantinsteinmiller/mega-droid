<template lang="pug">
  //- A CrazyGames banner under Flux, beside a station's panel (Armory, Smithy,
  //- Chip lab). The box is sized from the room the panel leaves; the SDK's
  //- responsive banner fills it. No room (a phone on its side) = no banner.
  //- Covered by a menu it is hidden, not cleared (`useAdBanners.ts`).
  div.hub-banner(v-if="box.w > 0" :id="BANNER_ID" :class="{ covered: !shown }" :style="{ width: box.w + 'px', height: box.h + 'px', left: box.x + 'px', top: box.y + 'px' }")
    span.ph(v-if="isDev") {{ box.w }}×{{ box.h }}
</template>

<script setup lang="ts">
import { computed, reactive, nextTick, onMounted, onUnmounted, watch } from 'vue'
import { isSdkActive, requestBanner, clearBanner } from '@/use/useCrazyGames'
import { isCrazyWeb } from '@/use/useUser'
import { hubUi } from '@/game/state/hubUi'
import { adBanners, stationBannerShown } from '@/use/useAdBanners'

const props = defineProps<{ panel: HTMLElement | null }>()
const BANNER_ID = 'hub-station-banner'
/** The dev page shows an outline where the ad would go, to judge the fit. */
const isDev = import.meta.env.DEV && new URLSearchParams(location.search).has('bannerpreview')
const on = (): boolean => (isCrazyWeb && isSdkActive.value) || isDev

// CrazyGames banner sizes run from 320x50 up to 970x250; below this the SDK has nothing to put in.
const MIN_W = 300
const MIN_H = 50
const MAX_W = 728
const MAX_H = 250
const GAP = 10

const box = reactive({ x: 0, y: 0, w: 0, h: 0 })
let timer: ReturnType<typeof setTimeout> | null = null
let lastKey = ''
const shown = computed(() => stationBannerShown.value)
/** A request asked for while covered: sent once the banner shows. */
let pending = false
const ask = (): void => {
  if (box.w <= 0 || isDev || !document.getElementById(BANNER_ID)) { pending = false; return }
  if (!shown.value) { pending = true; return }
  pending = false
  void requestBanner(BANNER_ID)
}
watch(shown, (v) => { if (v && pending) void nextTick(ask) })

/** The free rectangle: landscape = right of the panel, under Flux; portrait (tablet) = the strip under the top bar. */
const measure = (): void => {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const pr = props.panel?.getBoundingClientRect()
  if (!on() || !pr || pr.width === 0) { box.w = 0; return }
  let x: number, y: number, w: number, h: number
  if (vw > vh) {
    // Beside the panel, along the bottom edge; Flux stands above it.
    x = pr.right + GAP
    // The level badge stacks above the banner (`hubUi.bannerH`), so the whole
    // free width is the banner's.
    w = Math.min(MAX_W, vw - x - GAP)
    h = Math.min(120, Math.max(0, vh * 0.14))
    y = vh - h - GAP
  } else {
    // Upright: only a tablet has the room; the strip under the top bar, over
    // the machine's backdrop. A phone's Flux fills that space, so no banner.
    if (vw < 700) { box.w = 0; return }
    w = Math.min(MAX_W, vw - 2 * GAP)
    x = Math.round((vw - w) / 2)
    h = Math.min(90, Math.max(0, vh * 0.08))
    y = 58
  }
  if (w < MIN_W || h < MIN_H) { box.w = 0; return }
  // Stay centred in the strip when it is wider than a banner.
  box.x = Math.round(x); box.y = Math.round(y); box.w = Math.round(w); box.h = Math.round(h)
}

const refresh = async (): Promise<void> => {
  measure()
  hubUi.bannerH = box.w > 0 ? box.h + GAP : 0
  adBanners.station = box.w > 0
  const key = `${box.x},${box.y},${box.w},${box.h}`
  if (key === lastKey) return
  lastKey = key
  clearBanner(BANNER_ID)
  // The box is drawn (v-if) on the next tick: the SDK looks the element up by
  // id when asked, so asking before it exists got no ad at all.
  await nextTick()
  ask()
}
const schedule = (): void => {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => { void refresh() }, 250)
}

onMounted(() => {
  // After the panel's own enter transition has put it in place.
  setTimeout(() => { void refresh() }, 300)
  window.addEventListener('resize', schedule)
})
onUnmounted(() => {
  if (timer) clearTimeout(timer)
  window.removeEventListener('resize', schedule)
  hubUi.bannerH = 0
  adBanners.station = false
  pending = false
  clearBanner(BANNER_ID)
})
</script>

<style scoped lang="sass">
.hub-banner
  position: fixed
  z-index: 3
  pointer-events: auto
  display: flex
  align-items: center
  justify-content: center
  overflow: hidden
.hub-banner.covered
  // Hidden, not cleared: the SDK keeps the ad and refreshes only what shows.
  visibility: hidden
  pointer-events: none
.ph
  font: 700 12px/1 monospace
  color: var(--ui-dim)
  outline: 1px dashed var(--ui-cyan)
  width: 100%
  height: 100%
  display: flex
  align-items: center
  justify-content: center
</style>
