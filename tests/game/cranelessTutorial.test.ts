// @vitest-environment jsdom
// The tutorial without cranes on weak and very weak devices (owner,
// 2026-12-30): what they would bring falls out of the high sky (2026-12-31).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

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
vi.mock('@/game/flow', async (orig) => ({ ...(await orig<typeof import('@/game/flow')>()), finishMission: async () => {}, retryFromSnapshot: async () => {} }))
vi.mock('@/game/state/profile', async (orig) => ({ ...(await orig<typeof import('@/game/state/profile')>()), writeSnapshot: () => {}, saveProfile: () => {} }))

import { DUEL_CRATE_EVERY, DUEL_CRATES, Mission, setupFromQuest } from '@/game/sim/mission'
import { tutorialQuest } from '@/game/data/quests'
import { SECTOR_BY_ID } from '@/game/data/regions'
import { createInput } from '@/game/engine/input'
import { profile } from '@/game/state/profile'
import { groundAt, isSolidAt } from '@/game/world/nav'
import { setDeviceTier, type DeviceTier } from '@/game/engine/sceneTier'
import { planWalkthrough } from '@/game/sim/walkthrough'
import { planDecor } from '@/game/world/decor'
import { generateWakeUpCall } from '@/game/world/stages/tutorial'
import type { Enemy } from '@/game/sim/enemies'
import type { RoomCrane } from '@/game/sim/roomCrane'
import { SKY_FALL, SKY_HIGH, SkyDrop } from '@/game/sim/skyDrop'

const ctx: unknown = new Proxy(function () {}, {
  get: (_t, k) => (k === 'width' || k === 'height' ? 1 : k === 'data' ? new Uint8ClampedArray(4 * 256 * 256) : k === Symbol.toPrimitive ? () => 0 : ctx),
  set: () => true,
  apply: () => ctx
})
;(globalThis as unknown as { Path2D: unknown }).Path2D = class { constructor() { return ctx as object } }
;(HTMLCanvasElement.prototype as unknown as { getContext: () => unknown }).getContext = () => ctx

const STEP = 1 / 60
const seedRandom = (seed: number): void => {
  let a = seed >>> 0
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
beforeEach(() => { localStorage.clear(); setDeviceTier(null) })
afterEach(() => setDeviceTier(null))


interface Inner {
  roomCranes: RoomCrane[]
  skyDrops: SkyDrop[]
  markers: { spawn: (...a: unknown[]) => void }
  craneShow: unknown
  golemDrop: unknown
  enemies: Enemy[]
  objects: { crates: Array<{ kind: string; supply?: boolean; broken?: boolean; x: number; y: number; z: number }> }
}
const start = async (tier: DeviceTier, seed = 1): Promise<{ m: Mission; i: Inner }> => {
  setDeviceTier(tier)
  seedRandom(seed)
  profile.level = SECTOR_BY_ID.scrapyard.levels[0]
  const m = await Mission.create(setupFromQuest(tutorialQuest(seed), null), createInput())
  return { m, i: m as unknown as Inner }
}
const roomOf = (m: Mission, o: { x: number; z: number }): number => m.map.room[Math.floor(o.z / 3) * m.map.w + Math.floor(o.x / 3)]!

describe('the tutorial without cranes', () => {
  /** Flux at (x, z), whole or hurt, for `s` seconds. */
  const stay = (m: Mission, x: number, z: number, s: number, hp = 1, each?: () => void): void => {
    const p = m.player
    for (let t = 0; t < s; t += STEP) {
      p.x = p.px = x
      p.z = p.pz = z
      p.y = p.py = groundAt(m.map, x, z)
      m.combat.hp = m.combat.maxHp * hp
      m.update(STEP, true)
      each?.()
    }
  }

  it.each([1, 2, 3])('on a weak device: no crane; the first crate falls from the sky onto a marked spot as Flux comes in (seed %i)', async (seed) => {
    const { m, i } = await start('weak', seed)
    expect(i.roomCranes).toHaveLength(0)
    expect(i.skyDrops.length).toBeGreaterThanOrEqual(5)
    const supply = () => i.objects.crates.filter(c => c.supply)
    expect(supply()).toHaveLength(0)
    m.enter()
    const show = m.map.craneShow!
    const marks: unknown[][] = []
    const spawn = i.markers.spawn.bind(i.markers)
    i.markers.spawn = (...a) => { marks.push(a); spawn(...a) }
    let high = 0
    stay(m, show.to[0] + 3.5, show.to[1], SKY_FALL + 6, 1, () => {
      for (const d of i.skyDrops) high = Math.max(high, (d as unknown as { job: { y: number } | null }).job?.y ?? 0)
    })
    expect(high).toBeGreaterThan(SKY_HIGH * 0.9)
    expect(supply()).toHaveLength(1)
    const c = supply()[0]!
    expect([c.x, c.z]).toEqual([...show.to])
    expect(c.y).toBeCloseTo(groundAt(m.map, c.x, c.z))
    // Its spot was marked where it lands, up as long as it fell
    const mark = marks.find(a => a[0] === show.to[0] && a[1] === show.to[1])!
    expect(mark[3]).toBeCloseTo(SKY_FALL)
    expect(mark[6]).toEqual({ kind: 'safe' })
    // Its room has no second one, however hurt he is
    stay(m, show.to[0] + 3.5, show.to[1], 4, 0.3)
    expect(supply()).toHaveLength(1)
    // The golem stands in its hall as a machine, not held up anywhere
    expect(i.golemDrop).toBeNull()
    const e = i.enemies.find(o => o.callsDrone && o.golem)!
    expect([e.dormant, e.offstage ?? false, e.hang]).toEqual([false, false, undefined])
    m.dispose()
  }, 60000)

  it.each([1, 2])('the crate lesson\'s crate falls in its own room, once (seed %i)', async (seed) => {
    const { m, i } = await start('weak', seed)
    const g = planWalkthrough(m.map).gates.find(o => o.steps.includes('crate'))!
    const there = () => i.objects.crates.filter(c => c.kind === 'crate' && !c.supply && roomOf(m, c) === g.room)
    expect(there()).toHaveLength(0)
    m.lessons.dropCrate(g.room, g.door)
    m.lessons.dropCrate(g.room, g.door)
    expect(there()).toHaveLength(1)
    const [c] = there()
    expect(isSolidAt({ ...m.nav, props: [] } as typeof m.nav, c!.x, c!.z)).toBe(false)
    const d = i.skyDrops.find(o => !o.resting)!
    for (let t = 0; t < SKY_FALL + 0.1; t += STEP) d.update(STEP)
    expect(d.resting).toBe(true)
    expect((c as unknown as { mesh: { root: { position: { y: number } } } }).mesh.root.position.y).toBeCloseTo(c!.y)
    m.dispose()
  }, 60000)

  it('over the duel one falls after another, near Flux, never more than three unopened', async () => {
    const { m, i } = await start('weak')
    m.enter()
    const run = m.crimson!
    const q = m.map.round![0]!
    const e = run.foes[0]!
    const inHall = () => i.objects.crates.filter(c => c.supply && roomOf(m, c) === q.room)
    stay(m, q.x, (q.z0 + q.z1) / 2 + 6, DUEL_CRATE_EVERY * 3.6 + 8, 1, () => { if (e.hp < e.maxHp * 0.6) e.hp = e.maxHp * 0.6 })
    expect(inHall().length).toBeGreaterThanOrEqual(3)
    expect(inHall().filter(c => !c.broken).length).toBeLessThanOrEqual(DUEL_CRATES)
    m.dispose()
  }, 90000)

  it.each(['medium', 'strong'] as const)('keeps them on a %s device', async (tier) => {
    const { m, i } = await start(tier)
    expect(i.roomCranes.length).toBeGreaterThanOrEqual(5)
    expect(i.objects.crates.filter(c => c.supply)).toHaveLength(0)
    expect(i.craneShow).not.toBeNull()
    expect(i.golemDrop).not.toBeNull()
    m.dispose()
  }, 60000)

  it('leaves the other levels\' cranes alone', () => {
    setDeviceTier('weak')
    const p = planDecor(generateWakeUpCall(5), 'scrapyard')
    expect(p.cranes).toHaveLength(0)
    expect(p.sky.length).toBeGreaterThan(0)
    expect(planDecor(generateWakeUpCall(5), 'magnet').sky).toHaveLength(0)
    expect(planDecor(generateWakeUpCall(5), 'magnet').cranes.length).toBeGreaterThan(0)
  })
})
