// @vitest-environment jsdom
// One step of the game's logic a picture, machinery that rests two rooms away, and
// the sky drawn after every solid thing (trace 3.4.3; owner, 2026-12-30).
import { afterEach, describe, expect, it, vi } from 'vitest'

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

import { CELL } from '@/game/world/levelGen'
import { Mission, setupFromQuest } from '@/game/sim/mission'
import { storyQuest, tutorialQuest } from '@/game/data/quests'
import { SECTOR_BY_ID } from '@/game/data/regions'
import { createInput, consumeEdges } from '@/game/engine/input'
import { hud } from '@/game/state/hud'

// No 2D canvas in jsdom: every texture paints into a context that takes anything.
const ctx: unknown = new Proxy(function () {}, {
  get: (_t, k) => (k === 'width' || k === 'height' ? 1 : k === 'data' ? new Uint8ClampedArray(4 * 256 * 256) : k === Symbol.toPrimitive ? () => 0 : ctx),
  set: () => true,
  apply: () => ctx
})
;(globalThis as unknown as { Path2D: unknown }).Path2D = class { constructor() { return ctx as object } }
;(HTMLCanvasElement.prototype as unknown as { getContext: () => unknown }).getContext = () => ctx


import { Mesh, type Material } from 'three'
import { slicesOf } from '@/game/sim/mission'
import { SKY_ORDER } from '@/game/world/levelMesh'

type M = {
  update(dt: number, first: boolean): void; enter(): void; dispose?(): void
  oneStep: boolean; time: number; phaseT: number
  player: { x: number; z: number; y: number; px: number; pz: number; yaw: number }
  scene: { traverse(f: (o: unknown) => void): void }
  map: { rooms: Array<{ id: number }> }
  climb: { lifts: Array<{ def: { ax: number; bx: number; az: number; bz: number }; platIdx: number }> } | null
  shots: { list?: unknown[] }
  farOff(x: number, z: number): boolean
  roomHops(from: number): number[]; roomAtXZ(x: number, z: number): number; ownerAt(x: number, z: number): number
  aiStop: boolean; enemies: unknown[]
}
const quest = (sector: string) => sector === 'tutorial' ? tutorialQuest() : storyQuest(SECTOR_BY_ID[sector as 'blaze'])
/** The same dice for both runs of a comparison. */
const seeded = (): void => {
  let a = 7
  vi.spyOn(Math, 'random').mockImplementation(() => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  })
}
const make = async (sector: string, input = createInput()): Promise<M> => {
  seeded()
  const m = (await Mission.create(setupFromQuest(quest(sector), null), input)) as unknown as M
  m.enter()
  for (let i = 0; i < 300; i++) m.update(1 / 60, true)
  hud.phase = 'play'
  return m
}

describe('one step a picture', () => {
  it('cuts only what must not be jumped over, into steps of a thirtieth', () => {
    expect([1 / 60, 1 / 30, 0.05, 0.1].map(d => slicesOf(d))).toEqual([1, 1, 2, 3])
  })

  it.each([20, 10])('at %i pictures a second Flux gets as far as at 60, and so does the clock', async (fps) => {
    const run = async (rate: number) => {
      const input = createInput()
      const m = await make('tutorial', input)
      expect(m.oneStep).toBe(true)
      m.enemies.length = 0
      const at = { x: m.player.x, z: m.player.z, t: m.time }
      for (let i = 0; i < rate; i++) {
        input.moveY = 1
        m.update(1 / rate, true)
        consumeEdges(input)
      }
      return { at, gone: Math.hypot(m.player.x - at.x, m.player.z - at.z), t: m.time - at.t }
    }
    // (The first level built rolls more dice than those after it, which take
    // their shapes from the cache: three.js draws lots for every new one's id.
    // One before the two, or they do not start alike.)
    await run(60)
    const fine = await run(60)
    const slow = await run(fps)
    expect(slow.at.x).toBeCloseTo(fine.at.x, 5)
    expect(slow.at.z).toBeCloseTo(fine.at.z, 5)
    expect(fine.gone).toBeGreaterThan(2)
    expect(Math.abs(slow.gone - fine.gone)).toBeLessThan(0.35)
    expect(slow.t).toBeCloseTo(fine.t, 5)
  })
})

describe('the stage two rooms away', () => {
  it('rests there and nowhere else, and only where machines rest too', async () => {
    const m = await make('blaze')
    m.aiStop = true
    m.update(1 / 60, true)
    const hops = m.roomHops(m.roomAtXZ(m.player.x, m.player.z))
    expect(m.farOff(m.player.x, m.player.z)).toBe(false)
    const rooms = (m.map as unknown as { rooms: Array<{ id: number; x0: number; z0: number; w: number; h: number }> }).rooms
    let far = 0
    for (const r of rooms) {
      const x = (r.x0 + r.w / 2) * CELL
      const z = (r.z0 + r.h / 2) * CELL
      if (m.ownerAt(x, z) !== r.id) continue
      if ((hops[r.id] ?? 0) >= 2) far++
      expect(m.farOff(x, z), `room ${r.id}, ${hops[r.id]} doors off`).toBe((hops[r.id] ?? 0) >= 2)
    }
    expect(far).toBeGreaterThan(2)
    m.aiStop = false
    m.update(1 / 60, true)
    expect(rooms.some(r => m.farOff((r.x0 + r.w / 2) * CELL, (r.z0 + r.h / 2) * CELL))).toBe(false)
  })
})

describe('the sky', () => {
  it.each(['tutorial', 'blaze', 'gale', 'neon', 'tide'])('%s: comes after every solid thing, and covers none', async (sector) => {
    const m = await make(sector)
    const before: string[] = []
    let skies = 0
    m.scene.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      for (const mat of ([] as Material[]).concat(mesh.material)) {
        if (mat.transparent || mat.depthWrite) continue
        if (mesh.renderOrder === SKY_ORDER) skies++
        // (Solid, writes no depth, drawn before the sky: the sky would paint over it.)
        else if (mesh.renderOrder < SKY_ORDER) before.push(`${mesh.name || mesh.type} ${mat.type}`)
      }
    })
    expect(skies).toBe(1)
    expect(before).toEqual([])
  })
})

afterEach(() => { hud.phase = 'play'; vi.restoreAllMocks() })
