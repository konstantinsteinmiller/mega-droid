// ─── Smaller playfield on weak touch devices (experiment) ───────────────────
//
// On a phone the top status row and (in portrait) the bottom control cluster
// cover strips of the 3D view. With `VITE_SMALLER_SCREEN_WEAK_DEVICES=true`
// those strips are cut off the canvas during a mission: the canvas only
// covers the band between them, and the strips show the loader's blue grid
// behind the HUD, so the GPU shades fewer pixels.
//
// Measured on a 4x-throttled phone (see PERF-LEDGER): the game there is
// CPU-bound, so the saving is small. Kept behind the flag for real-device
// trials. `?playfield=small|full` forces it either way for QA and A/B runs.

import { deviceClass } from '@/use/deviceProfile'
import { touchFirst } from './input'

const envOn = import.meta.env.VITE_SMALLER_SCREEN_WEAK_DEVICES === 'true'

const forced = ((): 'small' | 'full' | null => {
  try {
    const v = new URLSearchParams(window.location.search).get('playfield')
    return v === 'small' || v === 'full' ? v : null
  } catch { return null }
})()

/** Resolved once: whether this device plays on the smaller playfield. */
export const smallPlayfieldEnabled = (): boolean => {
  if (forced) return forced === 'small'
  return envOn && touchFirst() && deviceClass() === 'weak'
}

/** The canvas's live offset from the HUD layer's top (CSS px), kept by the
 *  scene: world-to-screen projections add it. 0 on a full-screen canvas. */
export const playfieldOffset = { top: 0 }

export interface PlayfieldInsets { top: number; bottom: number }

const GAP = 6
const SNAP = 4
const snap = (v: number): number => Math.max(0, Math.round(v / SNAP) * SNAP)

/**
 * The strips the HUD covers solidly, in CSS px. Pure over the given rects so
 * it can be tested without a DOM:
 * - top: the status row's bottom edge, capped at 18% of the height;
 * - bottom (portrait only): from the highest resting control to the bottom,
 *   capped at 30%. In landscape the controls sit in the corners and the
 *   middle of the bottom edge is open view, so nothing is cut there.
 */
export const insetsFor = (
  h: number, w: number,
  status: { bottom: number } | null,
  controls: Array<{ top: number }>
): PlayfieldInsets => {
  const top = status ? Math.min(status.bottom + GAP, h * 0.18) : 0
  let bottom = 0
  if (h > w && controls.length) {
    const highest = Math.min(...controls.map(r => r.top))
    bottom = Math.min(Math.max(0, h - highest + GAP), h * 0.3)
  }
  return { top: snap(top), bottom: snap(bottom) }
}

/** Read the live HUD. Zero insets when the HUD is not there. */
export const measureInsets = (): PlayfieldInsets => {
  const h = window.innerHeight
  const w = window.innerWidth
  const status = document.querySelector('.top-status')?.getBoundingClientRect() ?? null
  const controls = ['.joy-base', '.actions']
    .map(s => document.querySelector(s)?.getBoundingClientRect())
    .filter((r): r is DOMRect => !!r && r.height > 0)
  return insetsFor(h, w, status && status.height > 0 ? status : null, controls)
}
