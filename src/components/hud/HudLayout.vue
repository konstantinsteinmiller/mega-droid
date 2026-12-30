<template lang="pug">
  div.hud-layout(ref="root" aria-hidden="true")
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { addHudTicker } from '@/game/state/hud'
import { COLUMN, COLUMN_FIXED, ZONE_GAP, stackColumn, touchesZone, zones, type Rect, type ZoneId } from './hudLayout'
import { perfFlag } from '@/use/perfVariants'
import { deviceClass } from '@/use/deviceProfile'
import { leanOn } from '@/game/engine/leanTier'

/**
 * The HUD's one layout (`hudLayout.ts`), applied from the HUD ticker when
 * something changed: measures every piece marked `data-zone`, pushes the top-centre
 * column apart (a margin, so each piece's own transforms and animations are
 * left alone) and publishes the zones for the per-frame pieces that keep off
 * them (Atlas's bubble, the call-outs). Renders nothing.
 */
const root = ref<HTMLElement | null>(null)
/**
 * Seconds between polled layouts, on every device (0: every frame). Each
 * layout reads every zone's box, which makes the browser lay the page out
 * there and then (#perf-Analysis 2026-12-19: 2.4 s of an 88 s weak phone
 * profile in `getBoundingClientRect` alone). A piece that comes, goes or
 * changes size lays the HUD out at once (`dirty`, from the observers below),
 * and the poll only catches fades and moves, 4 times a second.
 *
 * 2026-12-21 (1.1.0 vs 2.6.6 profiles): desktops still laid out every frame
 * (1.3 ms a frame at 4x CPU), and on phones the poll was beaten by the
 * observer, which flagged ANY class change under the scene root: compass pins
 * and cooldown buttons change theirs several times a second (2.6 ms a frame
 * on a software-GL profile). Now every device polls, and only a change that
 * touches a zone piece (`touchesZone`) lays out at once.
 *
 * 2026-12-30: the end of a fade or a slide reports itself too, so a weak device
 * polls only every five seconds, for what no report covers.
 * `?perf=hud-legacy`: every frame.
 */
const LAYOUT_EVERY = perfFlag('hud-legacy') ? 0 : leanOn('hud') ? 5 : deviceClass() === 'weak' ? 2 : 1 / 4
/** …and lays out at most this often (s) however much changes at once. */
const LAYOUT_LEAST = LAYOUT_EVERY > 2 ? 0.3 : LAYOUT_EVERY > 1 ? 0.12 : 0
let since = Infinity
let dirty = true
let ro: ResizeObserver | null = null
let mo: MutationObserver | null = null
const watched = new Set<Element>()
/** Watch every zone piece for a size change (its entrance, its text). */
const rewatch = (scope: ParentNode): void => {
  if (!ro) return
  const now = new Set<Element>(scope.querySelectorAll('[data-zone]'))
  for (const el of watched) if (!now.has(el)) { ro.unobserve(el); watched.delete(el) }
  for (const el of now) if (!watched.has(el)) { ro.observe(el); watched.add(el) }
}
/** The push each column piece carries now, px. */
const pushOf = new WeakMap<HTMLElement, number>()
let off: (() => void) | null = null
let quiet: (() => void) | null = null

/** On screen: laid out, not hidden, not faded to nothing (its own or a parent's). */
const showing = (el: HTMLElement, r: DOMRect): boolean => {
  if (r.width <= 0 || r.height <= 0) return false
  const check = (el as HTMLElement & { checkVisibility?: (o: object) => boolean }).checkVisibility
  return check ? check.call(el, { opacityProperty: true, visibilityProperty: true }) : true
}

const layout = (): void => {
  const scope = root.value?.closest('.scene-root') ?? document
  const found = new Map<ZoneId, { el: HTMLElement, r: DOMRect }>()
  for (const el of scope.querySelectorAll<HTMLElement>('[data-zone]')) {
    const id = el.dataset.zone as ZoneId
    const r = el.getBoundingClientRect()
    if (!found.has(id) && showing(el, r)) found.set(id, { el, r })
  }
  // The column: read every piece first, then write the pushes.
  const pieces = COLUMN.map((id) => {
    const f = found.get(id)
    const push = f ? (pushOf.get(f.el) ?? 0) : 0
    // The layout height: a card scaling in would otherwise pull the pieces
    // under it up and down through its entrance.
    return { el: f?.el ?? null, top: f ? f.r.top - push : 0, height: f ? f.el.offsetHeight || f.r.height : 0, on: !!f, fixed: COLUMN_FIXED.includes(id), push }
  })
  const pushes = stackColumn(pieces)
  const rects: Partial<Record<ZoneId, Rect>> = {}
  for (const [id, f] of found) rects[id] = { x: f.r.left, y: f.r.top, w: f.r.width, h: f.r.height }
  pieces.forEach((p, i) => {
    const want = pushes[i]!
    if (!p.el) return
    if (Math.abs(want - p.push) > 0.5) {
      p.el.style.marginTop = want > 0 ? `${want.toFixed(0)}px` : ''
      pushOf.set(p.el, want)
    }
    const r = rects[COLUMN[i]!]
    if (r) r.y += want - p.push
  })
  zones.rects = rects
  let clear = 0
  for (const id of ['compass', 'boss'] as const) {
    const r = rects[id]
    if (r) clear = Math.max(clear, r.y + r.h + ZONE_GAP)
  }
  zones.topClear = clear
}

/** A zone piece (or a box round it) has finished moving or fading. */
const settled = (e: Event): void => {
  const el = e.target
  if (!dirty && el instanceof Element && (el.hasAttribute('data-zone') || el.querySelector('[data-zone]'))) dirty = true
}

const tick = (dt: number): void => {
  since += dt
  if (since < (dirty ? LAYOUT_LEAST : LAYOUT_EVERY)) return
  since = 0
  dirty = false
  layout()
}
onMounted(() => {
  since = Infinity
  dirty = true
  off = addHudTicker(tick, { measuresFirst: true })
  if (!LAYOUT_EVERY || typeof ResizeObserver === 'undefined' || typeof MutationObserver === 'undefined') return
  const scope = root.value?.closest('.scene-root') ?? document.body
  ro = new ResizeObserver(() => { dirty = true })
  // A piece added or taken away (a card, the boss bar), or shown and hidden by
  // a class on it or on a box around it: lay out next frame, and watch the new
  // ones. A pin moving inside the compass is not one (its size is the
  // ResizeObserver's).
  mo = new MutationObserver((records) => {
    if (!touchesZone(records)) return
    dirty = true
    rewatch(scope)
  })
  mo.observe(scope, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-zone'] })
  rewatch(scope)
  scope.addEventListener('transitionend', settled, true)
  scope.addEventListener('animationend', settled, true)
  quiet = () => {
    scope.removeEventListener('transitionend', settled, true)
    scope.removeEventListener('animationend', settled, true)
  }
})
onUnmounted(() => {
  quiet?.()
  ro?.disconnect()
  mo?.disconnect()
  ro = null
  mo = null
  watched.clear()
  off?.()
  zones.rects = {}
  zones.topClear = 0
})
</script>

<style scoped lang="sass">
.hud-layout
  display: none
</style>
