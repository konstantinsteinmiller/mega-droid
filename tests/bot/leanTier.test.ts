// @vitest-environment jsdom
// What weak devices do without in play (`engine/leanTier.ts`): the game itself must not notice.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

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

// (The lit material asks once, by this)
vi.mock('@/use/deviceProfile', async (orig) => ({ ...(await orig<object>()), deviceClass: () => 'weak' }))

import { CELL } from '@/game/world/levelGen'
import { Mission, setupFromQuest } from '@/game/sim/mission'
import { storyQuest, tutorialQuest } from '@/game/data/quests'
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


import { Matrix4, Frustum, PerspectiveCamera, Vector3, type InstancedMesh, type Material } from 'three'
import { cellCenter } from '@/game/world/levelGen'
import { createTrailPath, buildTrailPath } from '@/game/fx/objectiveTrail'
import { levelTrackShown } from '@/components/hud/levelTrack'
import { setDeviceTier } from '@/game/engine/sceneTier'
import type { Enemy, Shot } from '@/game/sim/world'

type M = {
  update(dt: number, first: boolean): void; enter(): void; time: number; slices: number
  player: { x: number; z: number; y: number; px: number; pz: number; yaw: number }
  map: { start: { x: number; z: number }; doors: Array<{ boss: boolean; i: number; j: number; to: number }>; rooms: unknown[] }
  nav: never; enemies: Enemy[]; scene: { children: unknown[] }
  system: { shots: Shot[]; pickups: unknown[]; update(dt: number): void; hops(s: Shot, dt: number): number; spawnPickup(k: string, v: number, x: number, y: number, z: number): void; syncPickups(f: Frustum): void }
  shadeBatch: { mesh: InstancedMesh } | null
  syncBatches(f: Frustum): void
  lessons: { update(...a: unknown[]): void }
}
const play = async (quest = storyQuest(SECTOR_BY_ID.blaze)): Promise<M> => {
  const m = (await Mission.create(setupFromQuest(quest, null), createInput())) as unknown as M
  m.enter()
  for (let i = 0; i < 300; i++) m.update(1 / 60, true)
  hud.phase = 'play'
  return m
}
beforeAll(() => { setDeviceTier('weak') })
afterAll(() => { setDeviceTier(null) })

describe('a weak device', () => {
  it('has the level track without a compass, and it fills along the walk', async () => {
    const m = await play()
    expect(hud.compass).toEqual([])
    expect(levelTrackShown()).toBe(true)
    const door = m.map.doors.find(d => d.boss)!
    const path = createTrailPath(4096)
    expect(buildTrailPath(m.nav, m.map.start.x, m.map.start.z, cellCenter(door.i), cellCenter(door.j), path)).toBe(true)
    m.enemies.length = 0
    // Every 2 m of the walk, a tenth of a second a picture: never back, never stuck
    let was = -1
    for (let s = 0, k = 1; s < path.len - 4; s += 2) {
      while (k < path.n - 1 && path.s[k]! < s) k++
      const t = (s - path.s[k - 1]!) / (path.s[k]! - path.s[k - 1]!)
      m.player.x = m.player.px = path.x[k - 1]! + (path.x[k]! - path.x[k - 1]!) * t
      m.player.z = m.player.pz = path.z[k - 1]! + (path.z[k]! - path.z[k - 1]!) * t
      for (let i = 0; i < 4; i++) m.update(0.1, true)
      if (hud.phase !== 'play') break
      expect(hud.levelProgress, `at ${s.toFixed(0)} m of ${path.len.toFixed(0)}`).toBeGreaterThan(was - 0.03)
      expect(Math.abs(hud.levelProgress - s / path.len), `at ${s.toFixed(0)} m of ${path.len.toFixed(0)}`).toBeLessThan(0.08)
      was = hud.levelProgress
    }
    expect(was).toBeGreaterThan(0.85)
  }, 120_000)

  it('cuts a step in two where another cuts it in three, and a fast shot into hops', async () => {
    const m = await play()
    m.update(0.1, true)
    expect(m.slices).toBe(2)
    expect(m.system.hops({ kind: 'plasma', vx: 26, vy: 0, vz: 0 } as unknown as Shot, 1 / 15)).toBe(2)
    expect(m.system.hops({ kind: 'plasma', vx: 60, vy: 0, vz: 0 } as unknown as Shot, 1 / 15)).toBe(5)
    expect(m.system.hops({ kind: 'plasma', vx: 26, vy: 0, vz: 0 } as unknown as Shot, 1 / 30)).toBe(1)
  }, 60_000)

  it('draws shadows and bolts together: the ones in view, no more', async () => {
    const m = await play()
    const loose = (m.enemies as Enemy[]).filter(e => e.shadow.parent)
    expect(m.enemies.length).toBeGreaterThan(3)
    expect(loose).toEqual([])
    const e = m.enemies.find(x => !x.boss)!
    const at = new Vector3(e.x, 0, e.z)
    for (const o of m.enemies) o.shadow.visible = o === e
    e.shadow.position.copy(at)
    const cam = new PerspectiveCamera(70, 1, 0.1, 60)
    const look = (x: number, z: number): Frustum => {
      cam.position.set(at.x, 2, at.z + 5)
      cam.lookAt(x, 0, z)
      cam.updateMatrixWorld()
      return new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    }
    m.syncBatches(look(at.x, at.z))
    expect(m.shadeBatch!.mesh.count).toBe(1)
    const got = new Matrix4()
    m.shadeBatch!.mesh.getMatrixAt(0, got)
    expect(new Vector3().setFromMatrixPosition(got).distanceTo(at)).toBeLessThan(1e-3)
    m.syncBatches(look(at.x, at.z + 20))
    expect(m.shadeBatch!.mesh.count).toBe(0)
    expect(m.shadeBatch!.mesh.visible).toBe(false)
    // Sixty bolts: more than it starts with room for
    for (let k = 0; k < 60; k++) m.system.spawnPickup('bolt', 1, at.x, 0.5, at.z)
    m.syncBatches(look(at.x, at.z))
    const n = (m.system as unknown as { batch: { by: Map<string, Array<{ mesh: InstancedMesh }>> } }).batch.by.get('bolt')!.map(b => b.mesh.count)
    expect(n[0]).toBeGreaterThanOrEqual(60)
    expect(n[1]).toBe(n[0])
  }, 60_000)

  it('draws a figure once, its glowing corners told apart from the lit ones', async () => {
    const m = await play()
    const one = m.enemies.filter(e => !Array.isArray(e.rig.mesh.material as Material | Material[]))
    expect(one.length).toBeGreaterThan(3)
    for (const e of one) {
      const g = e.rig.mesh.geometry
      if (g.groups.length !== 2) continue
      const lit = g.attributes.aLit!
      const [a, b] = g.groups
      for (let i = 0; i < a!.count; i += 7) expect(lit.getX(g.index ? g.index.getX(i) : i)).toBe(1)
      for (let i = b!.start; i < b!.start + b!.count; i += 7) expect(lit.getX(g.index ? g.index.getX(i) : i)).toBe(0)
    }
  }, 60_000)

  it('runs no lesson once the tutorial is done, on any device', async () => {
    const was = profile.world.tutorialDone
    try {
      for (const tier of ['weak', 'strong'] as const) {
        setDeviceTier(tier)
        for (const over of [true, false]) {
          profile.world.tutorialDone = over
          const m = await play()
          const f = vi.spyOn(m.lessons, 'update')
          for (let i = 0; i < 10; i++) m.update(1 / 30, true)
          expect(f.mock.calls.length > 0, `${tier}, tutorial done: ${over}`).toBe(!over)
        }
      }
    } finally { profile.world.tutorialDone = was; setDeviceTier('weak') }
  }, 120_000)
})
