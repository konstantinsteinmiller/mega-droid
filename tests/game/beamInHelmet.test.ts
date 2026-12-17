// @vitest-environment jsdom
// The real mission, headless (the harness of padTrail.test.ts).
import { describe, expect, it, vi } from 'vitest'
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
import { tutorialQuest } from '@/game/data/quests'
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

const seedRandom = (seed: number): void => {
  let a = seed >>> 0
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}


import { BEAM_IN_DIVE, BEAM_IN_END, BODY_CLEAR, lensInBody } from '@/game/sim/beamIn'
import { EYE_H } from '@/game/sim/constants'

// Playtest 2.5.1 (8a211a9d, a Mali-G52 phone): gameplay stopped during the
// beam-in's dive and for 22 s the screen was the inside of Flux's helmet —
// dark navy and two orange eyes. A stop mid-dive holds the first-person view;
// a lens at his head never draws the body round it.
describe('the beam-in never holds the lens inside his helmet', () => {
  it('lensInBody: within BODY_CLEAR of his axis', () => {
    expect(lensInBody(0, 0, 0, 0)).toBe(true)
    expect(lensInBody(BODY_CLEAR - 0.01, 0, 0, 0)).toBe(true)
    expect(lensInBody(BODY_CLEAR + 0.01, 0, 0, 0)).toBe(false)
  })

  it('a pause at every point of the dive shows the first-person view, the body hidden; play draws the dive again', async () => {
    seedRandom(3)
    profile.level = 1
    const input = createInput()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const m = (await Mission.create(setupFromQuest(tutorialQuest(), null), input)) as any
    m.enter()
    const STEP = 1 / 60
    let t = 0
    let insideSeen = 0
    for (; t < BEAM_IN_END - 0.05; t += STEP) {
      m.update(STEP, true)
      consumeEdges(input)
      expect(hud.phase).toBe('beamIn')
      if (m.phaseT < BEAM_IN_DIVE) continue
      const p = m.player
      const cam = m.camera.position
      // Running: wherever the lens is, a drawn body never has it inside.
      m.render(1, STEP)
      const hero = m.exitView.heroRoot
      const d = Math.hypot(cam.x - p.x, cam.z - p.z)
      if (hero.visible) expect(d).toBeGreaterThanOrEqual(BODY_CLEAR)
      else if (d < 0.4) insideSeen++
      // Stopped here (a pause, a modal, an ad): the first-person eye, no body.
      m.held(true)
      m.render(0, 0)
      expect(m.exitView.heroRoot.visible).toBe(false)
      expect(Math.hypot(cam.x - p.x, cam.z - p.z)).toBeLessThan(0.05)
      expect(Math.abs(cam.y - (p.y + EYE_H))).toBeLessThan(0.3)
      m.held(false)
    }
    // The dive does pass his head (the case the guard is for).
    expect(insideSeen).toBeGreaterThan(0)
  }, 120_000)
})
