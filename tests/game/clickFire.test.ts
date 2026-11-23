// @vitest-environment jsdom
// #213 A short click must always shoot. The buster used to drop a click that
// came while the last shot's 0.2 s cooldown ran (or with three quick shots
// still in flight): no bullet, no sound, no sign why. A click is now kept for
// a beat and fires the moment it may, and at three in flight the oldest
// shot makes room for the new one.

// BOT_SEED    the seed of Math.random (default 1): a run is repeatable
// BOT_ATTEMPT the quest attempt number (default 0: another one mirrors / reseeds the stage)
// BOT_ROUTE   a module (relative to src/game/bot/routes) exporting `route`, to try
//             one without registering it
//
// Without BOT_LEVEL this file does nothing, so `vitest run` stays fast. The
// verdict is the Core Master's death (`boss.state === 'dead'`) inside the budget.

import { afterAll, describe, expect, it, vi } from 'vitest'

vi.mock('@/game/audio/sfx', () => ({ sfx: () => {} }))
vi.mock('@/use/useAds', () => ({ showMidgameAd: async () => {} }))
vi.mock('@/use/useAdGate', () => ({ canShowInterstitial: () => false, markInterstitialShown: () => {} }))
vi.mock('@/use/useCrazyGames', () => ({ triggerHappytime: () => {} }))
vi.mock('@/game/engine/app', () => ({ app: { setMode: () => {}, setWanted: () => {} } }))
vi.mock('@/game/engine/renderer', async (orig) => {
  const f: unknown = new Proxy(function () {}, {
    get: (_t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'then' ? undefined : f), apply: () => f, set: () => true
  })
  return { ...(await orig<object>()), getRenderer: () => f, hasRenderer: () => false }
})
const done = vi.hoisted(() => ({ finishes: [] as boolean[] }))
vi.mock('@/game/flow', async (orig) => ({
  ...(await orig<typeof import('@/game/flow')>()),
  finishMission: async (success: boolean) => { done.finishes.push(success) },
  retryFromSnapshot: async () => {}
}))
vi.mock('@/game/state/profile', async (orig) => ({
  ...(await orig<typeof import('@/game/state/profile')>()),
  writeSnapshot: () => {},
  saveProfile: () => {}
}))
import { Mission, setupFromQuest } from '@/game/sim/mission'
import { storyQuest } from '@/game/data/quests'
import { SECTOR_BY_ID } from '@/game/data/regions'
import { createInput, consumeEdges } from '@/game/engine/input'
import { hud } from '@/game/state/hud'
import { profile } from '@/game/state/profile'

// No 2D canvas in jsdom: every texture paints into a context that takes anything.
const ctx: unknown = new Proxy(function () {}, {
  get: (_t, k) => (k === 'width' || k === 'height' ? 1 : k === 'data' ? new Uint8ClampedArray(4 * 256 * 256) : k === Symbol.toPrimitive ? () => 0 : ctx),
  set: () => true,
  apply: () => ctx
})
;(globalThis as unknown as { Path2D: unknown }).Path2D = class { constructor() { return ctx as object } }
;(HTMLCanvasElement.prototype as unknown as { getContext: () => unknown }).getContext = () => ctx

describe('a short click always shoots', () => {
  it('every click of a quick clicker (4–5 a second) puts a bullet out within a beat', async () => {
    profile.level = 6
    const input = createInput()
    const m: any = await Mission.create(setupFromQuest(storyQuest(SECTOR_BY_ID.blaze, 6, 0), null), input)
    m.enter()
    for (let i = 0; i < 60 * 12 && hud.phase !== 'play'; i++) { input.anyPressed = true; m.update(1 / 60, true); consumeEdges(input) }
    expect(hud.phase).toBe('play')
    const shots: number[] = []
    const orig = m.system.spawnPlayerShot.bind(m.system)
    m.system.spawnPlayerShot = (...a: unknown[]) => { if (a[0] === 'pellet') shots.push(t); return orig(...a) }
    let seed = 7
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
    const clicks: number[] = []
    let t = 0
    let nextClick = 0.1
    let releaseAt = -1
    for (; t < 20; t += 1 / 60) {
      if (t >= nextClick) {
        input.fireHeld = true
        input.firePressed = true
        clicks.push(t)
        releaseAt = t + 0.05
        nextClick = t + 0.22 * (0.9 + rnd() * 0.3)
      } else if (releaseAt > 0 && t >= releaseAt) {
        input.fireHeld = false
        input.fireReleased = true
        releaseAt = -1
      }
      m.update(1 / 60, true)
      consumeEdges(input)
    }
    expect(clicks.length).toBeGreaterThan(70)
    // Each click has a shot at or after it, within 0.3 s.
    let silent = 0
    for (const c of clicks) if (!shots.some(s => s >= c - 1e-6 && s - c <= 0.3)) silent++
    expect(silent).toBe(0)
  }, 120000)
})
