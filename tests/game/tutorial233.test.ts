// @vitest-environment jsdom
// Roadmap #233 (owner, 2026-12-23): in the tutorial the Wheel hall's Roller and
// Shield Trooper keep their corners instead of stacking up in the doorway, and
// the Shade waits well inside the Crossing hall. And the lighter Vex ship for weak devices in the first rooms.
import { afterEach, describe, expect, it, vi } from 'vitest'
vi.mock('@/game/fx/markers', async () => {
  const { Mesh, Group } = await import('three')
  return { makeBlobShadow: () => new Mesh(), makeTeleRing: () => new Group(), setTeleRing: () => {} }
})
vi.mock('@/game/world/textures', async (orig) => {
  const { Texture } = await import('three')
  return { ...(await orig<object>()), levelAtlas: () => new Texture(), glowTexture: () => new Texture(), ringTexture: () => new Texture() }
})
import { Mesh, type BufferGeometry } from 'three'
import { generateWakeUpCall } from '@/game/world/stages/tutorial'
import { createNav, hasLineOfSight, isSolidAt } from '@/game/world/nav'
import { doorwayOf, planWalkthrough } from '@/game/sim/walkthrough'
import { spawnTutorial } from '@/game/sim/spawn'
import { updateEnemy, wake } from '@/game/sim/enemies'
import { SHIP_LITE_TRIS, buildVexShip, vexShipParts } from '@/game/sim/tutorialOpening'
import { setDeviceTier } from '@/game/engine/sceneTier'
import { coplanarOverlaps } from './coplanar'
import type { Enemy, World } from '@/game/sim/world'

const map = generateWakeUpCall(1)
const nav = createNav(map)
const plan = planWalkthrough(map)
const cast = await spawnTutorial(map, nav, plan, 1)
const inRoom = (room: number, kind: string): Enemy => cast.find(e => e.room === room && e.kind === kind)!
const world = (x: number, z: number, enemies: Enemy[]): World => ({
  map, nav, time: 0, player: { x, z, y: 0, yaw: 0, pitch: 0 }, enemies,
  sfx: () => {}, fireEnemyShot: () => {}, lobShell: () => {}, hitPlayer: () => '', telegraph: () => {},
  fx: { emit: () => {}, sparks: () => {}, riseRing: () => {} }, shocks: { spawn: () => {} }, shake: () => {}
}) as unknown as World

describe('the Wheel hall', () => {
  it('its two stand at open, separate spots in plain view of the doorway, off its line', () => {
    const r = inRoom(8, 'roller')
    const t = inRoom(8, 'trooper')
    const [dx, dz] = doorwayOf(map, 8)
    for (const e of [r, t]) {
      expect(isSolidAt(nav, e.x, e.z)).toBe(false)
      expect(hasLineOfSight(nav, dx, dz, e.x, e.z)).toBe(true)
      expect(Math.hypot(e.x - dx, e.z - dz)).toBeGreaterThan(7)
      expect(Math.abs(e.z - dz)).toBeGreaterThan(4)
    }
    expect(Math.hypot(r.x - t.x, r.z - t.z)).toBeGreaterThan(8)
  })

  it('awake, with Flux backed out of the hall, they keep clear of the doorway (they stacked up in it)', () => {
    const r = inRoom(8, 'roller')
    const t = inRoom(8, 'trooper')
    const [dx, dz] = doorwayOf(map, 8)
    // Flux in the corridor, straight through the open door.
    const w = world(dx + 5 * 3, dz, [r, t])
    wake(w, r)
    for (let n = 0; n < 60 * 15; n++) {
      ;(w as { time: number }).time += 1 / 60
      for (const e of [r, t]) {
        updateEnemy(w, e, 1 / 60)
        expect(Math.hypot(e.x - dx, e.z - dz)).toBeGreaterThan(5)
      }
    }
    expect(r.awake && t.awake).toBe(true)
  })
})

describe('the Crossing hall’s Shade', () => {
  it('waits well inside the hall, in sight of the doorway', () => {
    const s = inRoom(4, 'shade')
    const [dx, dz] = doorwayOf(map, 4)
    expect(isSolidAt(nav, s.x, s.z)).toBe(false)
    expect(Math.hypot(s.x - dx, s.z - dz)).toBeGreaterThan(11)
    expect(hasLineOfSight(nav, dx, dz, s.x, s.z)).toBe(true)
  })
})

describe('the weak device’s Vex ship', () => {
  afterEach(() => setDeviceTier(null))
  const drawn = (lite: boolean): number => {
    let n = 0
    buildVexShip(lite).traverse(o => {
      const g = (o as Mesh).geometry as BufferGeometry | undefined
      if (g) n += (g.index ? g.index.count : g.attributes.position!.count) / 3
    })
    return n
  }
  const box = (lite: boolean): number[] => {
    const lo = [1e9, 1e9, 1e9]
    const hi = [-1e9, -1e9, -1e9]
    const p = vexShipParts(lite)
    for (const g of [...p.toon, ...p.glow]) {
      g.computeBoundingBox()
      g.boundingBox!.min.toArray().forEach((v, i) => { lo[i] = Math.min(lo[i]!, v) })
      g.boundingBox!.max.toArray().forEach((v, i) => { hi[i] = Math.max(hi[i]!, v) })
    }
    return [...lo, ...hi]
  }

  it(`draws at most ${SHIP_LITE_TRIS} triangles, its outline included, under a third of the full one`, () => {
    expect(drawn(true)).toBeLessThanOrEqual(SHIP_LITE_TRIS)
    expect(drawn(false)).toBeGreaterThan(drawn(true) * 2.5)
  })

  it('keeps the silhouette: the same reach on every side, within half a metre', () => {
    const a = box(true)
    box(false).forEach((v, i) => expect(Math.abs(v - a[i]!), `side ${i}`).toBeLessThan(0.5))
  })

  it('has no two coplanar faces', () => {
    const p = vexShipParts(true)
    expect(coplanarOverlaps([...p.toon, ...p.glow])).toBe(0)
  })

  it('is the one a weak device gets; the others keep the full ship', () => {
    const full = vexShipParts(false).toon.length
    setDeviceTier('weak')
    expect(vexShipParts().toon.length).toBeLessThan(full)
    setDeviceTier('medium')
    expect(vexShipParts().toon.length).toBe(full)
  })
})
