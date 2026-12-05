// The smaller playfield's strips: only what the HUD covers, capped.
import { describe, expect, it } from 'vitest'
import { insetsFor } from '@/game/engine/smallPlayfield'

describe('insetsFor', () => {
  it('portrait: the status row on top, the resting controls at the bottom', () => {
    expect(insetsFor(915, 412, { bottom: 46 }, [{ top: 728 }, { top: 744 }])).toEqual({ top: 52, bottom: 192 })
  })
  it('landscape: the bottom stays open view', () => {
    expect(insetsFor(412, 915, { bottom: 46 }, [{ top: 300 }])).toEqual({ top: 52, bottom: 0 })
  })
  it('caps both strips so the view never collapses', () => {
    expect(insetsFor(800, 400, { bottom: 400 }, [{ top: 100 }])).toEqual({ top: 144, bottom: 240 })
  })
  it('no HUD, no strips', () => {
    expect(insetsFor(915, 412, null, [])).toEqual({ top: 0, bottom: 0 })
  })
})
