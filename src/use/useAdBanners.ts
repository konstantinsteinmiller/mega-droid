import { computed, reactive } from 'vue'
import { topModalId } from '@/use/useModalState'

/**
 * ─── Which CrazyGames banner may show, and when (CG QA, 2026-12-07) ────────
 *
 * - A banner that something covers (a modal, a yes-or-no, the Lab tour's dim)
 *   is HIDDEN, never cleared and never left blurred under a backdrop. The SDK
 *   refreshes only visible banners, so its refresh clock holds while it is
 *   hidden and runs on once it shows again; a request asked for while hidden
 *   waits until it shows (`whenShown`).
 * - One banner at a time: a modal that brings its own (`FModal`'s `banner`
 *   prop) brings none while a station's banner is up in the Lab. No modal asks
 *   for one today: Pip's supplies dropped its banner on 2026-12-10.
 * - No banner on a screen the player leaves within seconds: the level-up pick
 *   after a mission has none (`LevelUpModal`).
 */
export const adBanners = reactive({
  /** A Lab station's banner has a box on screen (`HubBanner`). */
  station: false,
  /** Overlays other than modals that cover the screen (`coverBanners`). */
  covers: 0
})

/** Hold every banner hidden while an overlay covers the screen. Returns the
 *  release (idempotent). */
export const coverBanners = (): (() => void) => {
  adBanners.covers += 1
  let done = false
  return () => {
    if (done) return
    done = true
    adBanners.covers = Math.max(0, adBanners.covers - 1)
  }
}

/** The station banner shows only with nothing over it. */
export const stationBannerShown = computed(() => adBanners.covers === 0 && topModalId.value === 0)

/** A modal's own banner shows only while that modal is on top. */
export const modalBannerShown = (id: number): boolean => adBanners.covers === 0 && id !== 0 && topModalId.value === id

/** A modal may bring its own banner only when no other is up. */
export const modalMayBringBanner = (): boolean => !adBanners.station
