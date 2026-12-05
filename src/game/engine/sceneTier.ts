// ─── Lighter scenes for weak and mid-range devices (2026-12-04) ─────────────
//
// Measured on a throttled weak-phone profile (PERF-LEDGER): a mission frame is
// bound by triangles, most of them purely decorative level parts (window
// trims, wall caps, storey bands, baseboards, wall pipes, pilasters, light
// strips, set-dressing props) and the cartoon outlines drawn round them.
//
// - `liteDecor()`: build levels WITHOUT that decoration. On for a weak device
//   (weak GPU, little RAM, few cores: desktop or touch) and for a mid-range
//   touch device (<= 4 cores or <= 4 GB reported). Everything a player reads
//   stays: floors, walls, ledge lips, ladders, spikes, cover pillars, doors.
//   `?decor=off|on` forces it.
// - The outline watchdog (`outlineWatch.ts`) drops the outlines on a weak
//   device still under 15 fps with that done.

import { deviceClass } from '@/use/deviceProfile'
import { touchFirst } from './input'

const param = (name: string): string | null => {
  try { return new URLSearchParams(window.location.search).get(name) } catch { return null }
}

/** A touch device that reports mid-range hardware (Chrome-only numbers; an
 *  iPhone reports neither and is not counted). */
const midTouch = (): boolean => {
  if (typeof navigator === 'undefined' || !touchFirst()) return false
  const nav = navigator as Navigator & { deviceMemory?: number }
  const fewCores = typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4
  const smallRam = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4
  return fewCores || smallRam
}

let lite: boolean | null = null
export const liteDecor = (): boolean => {
  if (lite !== null) return lite
  const q = param('decor')
  if (q === 'off') return (lite = true)
  if (q === 'on') return (lite = false)
  if (typeof window === 'undefined') return (lite = false)
  return (lite = deviceClass() === 'weak' || midTouch())
}
/** Test seam. */
export const setLiteDecor = (v: boolean | null): void => { lite = v }
