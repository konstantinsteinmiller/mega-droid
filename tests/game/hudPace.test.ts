import { afterEach, describe, expect, it, vi } from 'vitest'

const tier = { weak: true }
vi.mock('@/game/engine/sceneTier', async (real) => ({ ...await real<object>(), deviceTier: () => tier.weak ? 'weak' : 'strong' }))
import { addHudTicker, hudTurn, tickHud, tickHudPaced } from '@/game/state/hud'

/** `n` pictures of 0.1 s: which of them wrote values, and what the tickers got. */
const play = (n: number) => {
  const wrote: number[] = []
  const got: Array<[number, number]> = []
  let i = 0
  const off = addHudTicker(dt => got.push([i, dt]))
  for (; i < n; i++) {
    if (hudTurn()) wrote.push(i)
    tickHudPaced(0.1)
  }
  off()
  return { wrote, got }
}

afterEach(() => { tier.weak = true })

describe('the HUD on weak devices', () => {
  it('moves on every second picture, values and tickers on the same one, and loses no time', () => {
    const { wrote, got } = play(20)
    expect(wrote).toHaveLength(10)
    expect(got.map(g => g[0])).toEqual(wrote)
    expect(wrote[1]! - wrote[0]!).toBe(2)
    for (const [, dt] of got.slice(1)) expect(dt).toBeCloseTo(0.2, 6)
  })

  it('moves on every picture everywhere else', () => {
    tier.weak = false
    play(1)
    const { wrote, got } = play(8)
    expect(wrote).toHaveLength(8)
    expect(got).toHaveLength(8)
    for (const [, dt] of got) expect(dt).toBeCloseTo(0.1, 6)
  })

  it('leaves the cutscenes and the hub alone', () => {
    let n = 0
    const off = addHudTicker(() => { n++ })
    for (let i = 0; i < 6; i++) tickHud(0.1)
    off()
    expect(n).toBe(6)
  })
})
