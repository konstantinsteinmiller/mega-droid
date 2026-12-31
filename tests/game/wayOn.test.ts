// @vitest-environment jsdom
// The way to the next room (owner, 2026-12-31): a cut-corner entrance of its own colour
// before every corridor that leads on, and a small red drone in the first four.
import { beforeEach, describe, expect, it, vi } from 'vitest'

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

import { Color } from 'three'
import { Mission, setupFromQuest } from '@/game/sim/mission'
import { tutorialQuest } from '@/game/data/quests'
import { createInput } from '@/game/engine/input'
import { profile } from '@/game/state/profile'
import { CELL, corridorMouth } from '@/game/world/levelGen'
import { generateWakeUpCall } from '@/game/world/stages/tutorial'
import { SENTRY_DMG, SENTRY_ROOMS, sentryPost } from '@/game/sim/roomPayoff'
import { planWalkthrough } from '@/game/sim/walkthrough'
import { PLAYER_R } from '@/game/sim/constants'
import { WAY_HALF, WAY_HIGH, leadsOn, wayOnGeo } from '@/game/world/wayOn'
import { coplanarOverlaps } from './coplanar'
import type { Enemy } from '@/game/sim/world'

const ctx: unknown = new Proxy(function () {}, {
  get: (_t, k) => (k === 'width' || k === 'height' ? 1 : k === 'data' ? new Uint8ClampedArray(4 * 256 * 256) : k === Symbol.toPrimitive ? () => 0 : ctx),
  set: () => true,
  apply: () => ctx
})
;(globalThis as unknown as { Path2D: unknown }).Path2D = class { constructor() { return ctx as object } }
;(HTMLCanvasElement.prototype as unknown as { getContext: () => unknown }).getContext = () => ctx

const STEP = 1 / 60
beforeEach(() => { profile.level = 1; profile.hero.xp = 0; profile.world.seen = [] })

describe('the entrance of a corridor that leads on', () => {
  const wall = '#868b9c'
  const g = wayOnGeo(wall)
  const pos = g.getAttribute('position')
  const nor = g.getAttribute('normal')

  it('is 50 flat triangles, its faces wound the way they look, no two in one plane', () => {
    expect(g.index!.count / 3).toBe(50)
    for (let t = 0; t < g.index!.count; t += 3) {
      const [a, b, c] = [0, 1, 2].map(k => g.index!.getX(t + k)) as [number, number, number]
      const u = [pos.getX(b) - pos.getX(a), pos.getY(b) - pos.getY(a), pos.getZ(b) - pos.getZ(a)] as const
      const v = [pos.getX(c) - pos.getX(a), pos.getY(c) - pos.getY(a), pos.getZ(c) - pos.getZ(a)] as const
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const
      expect(n[0] * nor.getX(a) + n[1] * nor.getY(a) + n[2] * nor.getZ(a)).toBeGreaterThan(0)
    }
    expect(coplanarOverlaps([g])).toBe(0)
  })

  it('leaves Flux his way: his shoulders never reach it, nor his eyes its lintel', () => {
    expect(WAY_HALF).toBeGreaterThan(CELL / 2 - PLAYER_R)
    expect(WAY_HIGH).toBeGreaterThan(3)
  })

  it('is lighter than the wall it stands in', () => {
    const col = g.getAttribute('color')
    const base = new Color(wall)
    let front = 0
    for (let k = 0; k < pos.count; k++) if (nor.getZ(k) > 0.5 && col.getX(k) + col.getY(k) + col.getZ(k) > (base.r + base.g + base.b) * 1.15) front++
    expect(front).toBeGreaterThanOrEqual(20)
  })

  it('marks every room\'s way on in the tutorial, and no side door', () => {
    const map = generateWakeUpCall(1)
    const on = map.doors.filter(d => leadsOn(d, map.hiddenWay))
    // The walk from room to room, and the way out behind the boss
    const { path } = planWalkthrough(map)
    const boss = map.rooms.findIndex(r => r.role === 'boss')
    for (const d of on) expect(d.to === path[path.indexOf(d.from) + 1] || d.from === boss || d.to === boss, `${d.from} → ${d.to}`).toBe(true)
    expect(on.length).toBeGreaterThanOrEqual(12)
    expect(new Set(on.map(d => d.from)).size).toBe(on.length)
    for (const d of on) {
      const m = corridorMouth(map, d)
      const k = Math.floor((m.z + (m.axis === 'z' ? m.n : 0)) / CELL) * map.w + Math.floor((m.x + (m.axis === 'x' ? m.n : 0)) / CELL)
      expect(map.room[k]).toBe(d.from)
    }
  })
})

describe('the red drone in the corridor', () => {
  type Inner = Mission & { gatePassed(room: number, waived: boolean, s: number): void; walk: { plan: { path: number[]; gates: Array<{ room: number; door: number }> } } }
  const open = async (): Promise<Inner> => {
    const m = await Mission.create(setupFromQuest(tutorialQuest(), null), createInput()) as unknown as Inner
    m.enter()
    for (let t = 0; t < 6; t += STEP) m.update(STEP, true)
    return m
  }
  const drones = (m: Inner): Enemy[] => m.enemies.filter(e => e.sentry && e.state !== 'dead')
  const put = (m: Inner, x: number, z: number): void => {
    const p = m.player
    p.x = p.px = x
    p.z = p.pz = z
    p.vx = p.vz = 0
    m.combat.hp = m.combat.maxHp
  }

  it('comes with the open door of the first four rooms, hangs still before it, shoots, and folds away behind Flux', async () => {
    const m = await open()
    const { path, gates } = m.walk.plan
    for (const e of m.enemies) if (e.state !== 'dead') { e.state = 'dead'; e.deathT = 99 }
    for (let n = 0; n < path.length - 1 && n < SENTRY_ROOMS + 2; n++) {
      const room = path[n]!
      const r = m.map.rooms[room]!
      const d = m.map.doors[gates.find(g => g.room === room)!.door]!
      const [cx, cz] = [(r.x0 + r.w / 2) * CELL, (r.z0 + r.h / 2) * CELL]
      put(m, cx, cz)
      const at = sentryPost(d)
      const here = (): Enemy[] => drones(m).filter(e => e.x === at[0] && e.z === at[1])
      // (With nobody left in it the room may have opened by itself)
      if (!here().length) m.gatePassed(room, false, 1)
      if (n >= SENTRY_ROOMS) { expect(here()).toHaveLength(0); continue }
      const [e] = here()
      expect(here(), `room ${room}`).toHaveLength(1)
      expect([e!.x, e!.z]).toEqual(at)
      expect(e!.dmg).toBe(SENTRY_DMG)
      // It holds nothing up
      expect(e!.bonus).toBe(true)
      let shots = 0
      const fire = m.fireEnemyShot.bind(m)
      m.fireEnemyShot = (...a) => { if (a[0] === e) shots++; fire(...a) }
      // Six metres before it, on the way through
      const back = d.axis === 'x' ? [at[0] - d.dir * 8, at[1]] : [at[0], at[1] - d.dir * 8]
      for (let t = 0; t < 6; t += STEP) { put(m, back[0]!, back[1]!); m.update(STEP, true) }
      expect(shots, `room ${room}`).toBeGreaterThanOrEqual(2)
      expect([e!.x, e!.z]).toEqual(at)
      const to = m.map.rooms[path[n + 1]!]!
      put(m, (to.x0 + to.w / 2) * CELL, (to.z0 + to.h / 2) * CELL)
      m.update(STEP, true)
      expect(here()).toHaveLength(0)
    }
    m.dispose()
  }, 60000)
})
