// @vitest-environment jsdom
// #223 (owner, 2026-12-16): Vex's ship drops the pad's ambush instead of the
// drones beaming in from nowhere, then parks over the Charge room's way out
// until that door opens. The real mission, headless (padTrail.test.ts's harness).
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


import { Vector3 } from 'three'
import { AMBUSH_AT, PARK_H, SHIP_AT, SHIP_ARRIVE, SHIP_SCALE } from '@/game/sim/tutorialOpening'
import { cellCenter } from '@/game/world/levelGen'

describe("Vex's ship drops the ambush, then parks over the way on", () => {
  it('in view as it drops; the drones take over where the dropped ones land; parked over the second door; gone once it opens', async () => {
    seedRandom(11)
    profile.level = 1
    const input = createInput()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const m = (await Mission.create(setupFromQuest(tutorialQuest(), null), input)) as any
    m.enter()
    const STEP = 1 / 60
    let t = 0
    const run = (until: number, each?: () => void) => {
      for (; t < until; t += STEP) { each?.(); m.update(STEP, true); consumeEdges(input) }
    }
    // Until control: the opening's own clock starts with it.
    run(1)
    while (hud.phase !== 'play') run(t + STEP)
    const op = m.opening
    // 10 % smaller than the model: it filled the sky over the pad.
    expect(SHIP_SCALE).toBeCloseTo(0.9)
    expect(op.ship.scale.x).toBeCloseTo(SHIP_SCALE)
    /** Step until the opening's clock reads `at` (s). */
    const runOp = (at: number, each?: () => void) => { while (op.t < at) run(t + STEP, each) }
    expect(op.t).toBeLessThan(SHIP_AT)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ambush = m.enemies.filter((e: any) => e.ambush)
    expect(ambush).toHaveLength(3)
    // Hanging at its drop spot, in front of him and up over the pad's walls.
    let dropSeen = false
    runOp(SHIP_AT + SHIP_ARRIVE + 0.2, () => {
      if (op.flight !== 'hold' || dropSeen) return
      dropSeen = true
      m.render(1, STEP)
      const ship = op.ship.position as Vector3
      const ndc = ship.clone().project(m.camera)
      expect(Math.abs(ndc.x)).toBeLessThan(1)
      expect(ndc.y).toBeLessThan(1)
      expect(ndc.y).toBeGreaterThan(0)
      expect(ndc.z).toBeLessThan(1)
    })
    expect(dropSeen).toBe(true)
    // Still offstage while the dropped ones fly down…
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(ambush.every((e: any) => e.offstage)).toBe(true)
    runOp(AMBUSH_AT + 0.4)
    // …then in, awake, exactly where the dropped ones landed.
    for (let n = 0; n < 3; n++) {
      const e = ambush[n]
      expect(e.offstage).toBe(false)
      expect(e.awake).toBe(true)
      expect(Math.hypot(e.x - m.ambushDrop[n][0], e.z - m.ambushDrop[n][2])).toBeLessThan(0.01)
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(op.drops.every((d: any) => !d.root.visible)).toBe(true)
    // Parked over the walk's second door, PARK_H up.
    runOp(12)
    expect(op.flight).toBe('park')
    const id = m.walk.gateDoor(1)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const d = m.map.doors.find((o: any) => o.id === id)
    const ship = op.ship.position as Vector3
    expect(Math.hypot(ship.x - cellCenter(d.i), ship.z - cellCenter(d.j))).toBeLessThan(2)
    expect(ship.y).toBeGreaterThan(PARK_H - 1.5)
    expect(op.ship.visible).toBe(true)
    // Still there a long while later, the door shut.
    runOp(40)
    expect(op.flight).toBe('park')
    // The door opens: it flies off and is gone.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    m.doors.find((o: any) => o.id === id).open = 1
    runOp(46)
    expect(op.flight).toBe('gone')
    expect(op.ship.visible).toBe(false)
  }, 120_000)
})
