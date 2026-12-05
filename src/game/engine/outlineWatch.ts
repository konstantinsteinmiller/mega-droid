// ─── Outline watchdog (weak devices) ────────────────────────────────────────
//
// Weak devices still under 15 fps once Flux has landed get, in order: the
// pixel ratio capped at 2 (re-measured), then no outlines.
//
// The cartoon outlines draw every outlined part a second time. On a weak
// device that, after the 2x pixel cap, the lighter shapes and the bare levels,
// still runs under 15 fps once Flux has landed, they are switched off for the
// rest of the session (user decision 2026-12-04). Decided once, from the
// median frame over the first ~3 s of play, so it never flickers on and off.
// `?outlines=off|on` forces it.

import { deviceClass } from '@/use/deviceProfile'
import { setOutlinesVisible } from '../models/toon'
import { capPixelRatio } from './renderer'

export const OUTLINE_MIN_FPS = 15
const SAMPLE_MS = 3000

const forced = ((): 'off' | 'on' | null => {
  try {
    const v = new URLSearchParams(window.location.search).get('outlines')
    return v === 'off' || v === 'on' ? v : null
  } catch { return null }
})()

let armed = false
let ratioStepDone = false
let decided = forced !== null
const samples: number[] = []
let sampled = 0

if (forced === 'off') setOutlinesVisible(false)

/** Flux has landed: start sampling (weak devices only, once per session). */
export const armOutlineWatch = (): void => {
  if (decided || armed || deviceClass() !== 'weak') return
  armed = true
  samples.length = 0
  sampled = 0
}

/** The verdict over a set of frame intervals (ms). Pure, for tests. */
export const outlinesTooSlow = (intervals: readonly number[]): boolean => {
  if (!intervals.length) return false
  const a = [...intervals].sort((x, y) => x - y)
  return 1000 / a[Math.floor(a.length / 2)]! < OUTLINE_MIN_FPS
}

/** Every frame, with its interval (ms). Costs one branch until armed. */
export const sampleOutlineFrame = (ms: number): void => {
  if (!armed) return
  if (ms > 0 && ms < 2000) { samples.push(ms); sampled += ms }
  if (sampled < SAMPLE_MS) return
  armed = false
  if (!outlinesTooSlow(samples)) { decided = true; return }
  // First step: cap the pixel ratio at 2 and measure again. Only if that
  // changed nothing, or did not lift it over 15 fps, drop the outlines.
  if (!ratioStepDone) {
    ratioStepDone = true
    if (capPixelRatio()) { armed = true; samples.length = 0; sampled = 0; return }
  }
  decided = true
  setOutlinesVisible(false)
}

/** Test seam. */
export const __resetOutlineWatch = (): void => { armed = false; ratioStepDone = false; decided = forced !== null; samples.length = 0; sampled = 0 }
