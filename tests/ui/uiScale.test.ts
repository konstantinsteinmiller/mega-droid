// The menus' scale (src/use/useUiScale.ts): a phone on its side draws the Lab
// and every modal ~25 % smaller (QA: iPhone landscape did not fit); a desktop,
// an iPad and an upright phone keep the designed size.
import { describe, expect, it } from 'vitest'
import { UI_MIN, uiScaleFor } from '@/use/useUiScale'

describe('UI scale', () => {
  it('leaves a desktop, an iPad and an upright phone at 1', () => {
    for (const [w, h] of [[1280, 720], [1920, 1080], [1180, 820], [820, 1180], [390, 844]]) expect(uiScaleFor(w, h), `${w}x${h}`).toBe(1)
  })

  it('draws a phone on its side 20-30 % smaller', () => {
    expect(uiScaleFor(844, 390)).toBeCloseTo(0.75, 2)
    expect(uiScaleFor(915, 412)).toBeCloseTo(0.792, 2)
  })

  it('draws an old phone upright smaller by its width', () => {
    expect(uiScaleFor(320, 568)).toBeCloseTo(0.853)
  })

  it('never shrinks text below readable', () => {
    expect(uiScaleFor(480, 240)).toBe(UI_MIN)
    expect(uiScaleFor(240, 400)).toBe(UI_MIN)
  })
})
