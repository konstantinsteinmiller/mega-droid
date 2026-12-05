// The canvas's pixel ratio: native on a normal device, capped at 2 on a weak
// one (user decision 2026-12-04: weak phones trade a little sharpness for
// 56 % fewer pixels at 3x). Never below 1.

import { describe, expect, it } from 'vitest'
import { pixelRatioFor } from '@/game/engine/renderer'

describe('the pixel ratio', () => {
  it('is never below the device ratio on a normal device', () => {
    for (const d of [1, 1.25, 1.5, 1.6, 1.75, 2, 2.625, 3, 3.5, 4]) expect(pixelRatioFor(d, false)).toBeGreaterThanOrEqual(d)
  })
  it('a weak device draws at most 2x, and never below its own ratio up to 2', () => {
    expect(pixelRatioFor(3, true)).toBe(2)
    expect(pixelRatioFor(2.625, true)).toBe(2)
    expect(pixelRatioFor(2, true)).toBe(2)
    expect(pixelRatioFor(1.5, true)).toBe(1.5)
  })
  it('a 3x phone draws at 3 when not weak', () => {
    expect(pixelRatioFor(3, false)).toBe(3)
  })
  it('never below 1', () => {
    expect(pixelRatioFor(0.5, false)).toBe(1)
    expect(pixelRatioFor(0, true)).toBe(1)
  })
})
