// @vitest-environment jsdom
// (Event-Analysis 2.1.3) The tutorial's living world: reward waves out of the
// lesson doors (chained kills, a bolt fountain), the five Vex spy cams that
// dart off the crosshair (each a piñata, all five the Vex-red visor), the
// burning cargo pod with the flame capsule in its mouth, and the pure helpers.

import { describe, expect, it, vi } from 'vitest'

// The real rigs bake canvas textures jsdom cannot draw (as walkthrough.test.ts).
vi.mock('@/game/sim/enemies', async (orig) => ({
  ...(await orig<object>()),
  createEnemy: (kind: string, level: number, x: number, z: number, room: number) => ({
    id: Math.random(), kind, level, x, z, y: 0, room, hp: 30, maxHp: 30, state: 'idle', awake: false, boss: false, yaw: 0, def: { fly: 1.6 }
  }),
  wake: (_w: unknown, e: { awake: boolean }) => { e.awake = true }
}))

const { generateWakeUpCall } = await import('@/game/world/stages/tutorial')
const { createNav } = await import('@/game/world/nav')
const { CELL, WALL_H } = await import('@/game/world/levelGen')
const { planWalkthrough, ambushSpots, AMBUSH_ANGLES } = await import('@/game/sim/walkthrough')
const life = await import('@/game/sim/tutorialLife')
const { TutorialLife, chainStamp, nextPerch, camKey, VISOR_KEY, CAM_ROOMS, WAVE_SIZES } = life
type Enemy = import('@/game/sim/world').Enemy
const { Scene } = await import('three')

const map = generateWakeUpCall(1)
const nav = createNav(map)
const plan = planWalkthrough(map)
const roomOf = (x: number, z: number) => map.room[Math.floor(z / CELL) * map.w + Math.floor(x / CELL)]

const host = (seen = new Set<string>()) => {
  const enemies: Enemy[] = []
  const calls = { stamps: [] as string[], toasts: [] as string[], pickups: 0, cams: [] as boolean[], blinks: 0 }
  const p0 = map.start
  const h = {
    scene: new Scene(),
    fx: { emit: () => { calls.blinks++ }, sparks: () => {}, burst: () => {}, ring: () => {} } as never,
    map, nav, enemies,
    player: { x: p0.x, y: 0, z: p0.z, yaw: 0, pitch: 0 },
    enemyLevel: 1,
    world: { enemies } as never,
    sfx: () => {}, shake: () => {}, say: () => {},
    addEnemy: (e: Enemy) => { enemies.push(e) },
    spawnPickup: () => { calls.pickups++ },
    stamp: (k: string) => { calls.stamps.push(k) },
    toast: (k: string) => { calls.toasts.push(k) },
    crates: () => [],
    lessonCrate: () => null,
    seen: (k: string) => seen.has(k),
    mark: (k: string) => { seen.add(k) },
    showCams: (c: boolean[]) => { calls.cams = c }
  }
  return { h, calls, seen, enemies }
}

describe('the tutorial life: pure helpers', () => {
  it('chains quick kills: nothing for the first, DOUBLE, then TRIPLE', () => {
    expect(chainStamp(1)).toBeNull()
    expect(chainStamp(2)).toBe('combat.double')
    expect(chainStamp(3)).toBe('combat.triple')
    expect(chainStamp(5)).toBe('combat.triple')
  })

  it('a looked-at cam darts to the corner farthest off the aim, never its own', () => {
    const perches: Array<[number, number]> = [[0, 0], [10, 0], [10, 10], [0, 10]]
    // Flux at the middle looking at (0,0) (along -x-z): the corners off that line are (10,0) and (0,10).
    const f = Math.SQRT1_2
    const k = nextPerch(perches, 0, 5, 5, -f, -f)
    expect(k === 1 || k === 3).toBe(true)
    // Never the corner dead ahead of his aim: looking at (10,10) from the middle.
    expect(nextPerch(perches, 0, 5, 5, f, f)).not.toBe(2)
    expect(nextPerch(perches, 2, 5, 5, f, f)).not.toBe(2)
  })
})

describe('the tutorial life: reward waves', () => {
  const gates = plan.gates.filter(g => g.steps.some(s => s === 'charge' || s === 'crate' || s === 'slide' || s === 'chest'))

  it('a lesson door lets out a wave of one-hit bonus drones in the room it leaves', () => {
    const { h, enemies } = host()
    const L = new TutorialLife(h, plan.path, false)
    const g = gates[0]!
    L.onGatePassed(g.room, g.steps, g.door)
    expect(enemies).toHaveLength(WAVE_SIZES[0])
    for (const e of enemies) {
      expect(e.bonus).toBe(true)
      expect(e.maxHp).toBe(1)
      expect(e.awake).toBe(true)
      expect(roomOf(e.x, e.z)).toBe(g.room)
    }
    L.dispose()
  })

  it('a door with no lesson lets nothing out, and the waves stop after three', () => {
    const { h, enemies } = host()
    const L = new TutorialLife(h, plan.path, false)
    const quiet = plan.gates.find(g => !g.steps.some(s => s === 'charge' || s === 'crate' || s === 'slide' || s === 'chest'))!
    L.onGatePassed(quiet.room, quiet.steps, quiet.door)
    expect(enemies).toHaveLength(0)
    const g = gates[0]!
    for (let k = 0; k < 5; k++) L.onGatePassed(g.room, g.steps, g.door)
    expect(enemies).toHaveLength(WAVE_SIZES.reduce((a, b) => a + b, 0))
    L.dispose()
  })

  it('quick kills stamp DOUBLE then TRIPLE, and the last one sprays a bolt fountain', () => {
    const { h, calls, enemies } = host()
    const L = new TutorialLife(h, plan.path, false)
    // The third wave is three strong.
    for (let k = 0; k < 3; k++) L.onGatePassed(gates[0]!.room, gates[0]!.steps, gates[0]!.door)
    const third = enemies.slice(-3)
    for (const e of third) {
      e.state = 'dead'
      L.onKill(e)
      L.update(0.3, false)
    }
    expect(calls.stamps).toEqual(['combat.double', 'combat.triple'])
    expect(calls.pickups).toBe(10)
    L.dispose()
  })
})

describe('the tutorial life: spy cams', () => {
  it('perches one fixture cam high in each of the first five rooms, out of reach of the walkthrough', () => {
    const { h, enemies, calls } = host()
    const L = new TutorialLife(h, plan.path, false)
    L.update(0.016, true)
    expect(enemies).toHaveLength(CAM_ROOMS.length)
    expect(calls.cams).toEqual([false, false, false, false, false])
    CAM_ROOMS.forEach((k, i) => {
      const e = enemies[i]!
      expect(e.fixture).toBe(true)
      expect(e.spyCam).toBe(true)
      expect(e.nameKey).toBe('enemy.spyCam')
      expect(roomOf(e.x, e.z)).toBe(plan.path[k])
      expect((e.floor ?? 0) + e.def.fly).toBeCloseTo(WALL_H - 0.9)
    })
    L.dispose()
  })

  // Owner, 2026-12-13: spy cams should be spotted early. Each starts in the
  // corner nearest the line of sight of a player coming in (the start pad's:
  // from the landing, the way he faces), within a phone's narrowest view
  // (62° wide), and its red lamp blinks.
  it('starts each cam in sight of a player coming in, and blinks its lamp', () => {
    const { h, enemies, calls } = host()
    const L = new TutorialLife(h, plan.path, false)
    L.update(0.016, true)
    CAM_ROOMS.forEach((k, i) => {
      const e = enemies[i]!
      const r = map.rooms[plan.path[k]!]!
      const d = map.doors[r.door]
      const ex = d ? (d.i + 0.5) * CELL : map.start.x
      const ez = d ? (d.j + 0.5) * CELL : map.start.z
      const fx = d ? (r.x0 + r.w / 2) * CELL - ex : -Math.sin(map.start.yaw)
      const fz = d ? (r.z0 + r.h / 2) * CELL - ez : -Math.cos(map.start.yaw)
      const dx = e.x - ex
      const dz = e.z - ez
      const off = Math.abs(Math.atan2(dx * fz - dz * fx, dx * fx + dz * fz))
      expect(off, `room ${k}`).toBeLessThan((31 * Math.PI) / 180)
    })
    for (let n = 0; n < 40; n++) L.update(0.05, true)
    expect(calls.blinks).toBeGreaterThanOrEqual(CAM_ROOMS.length)
    L.dispose()
  })

  it('skips cams caught on an earlier run', () => {
    const { h, enemies, calls } = host(new Set([camKey(0), camKey(3)]))
    const L = new TutorialLife(h, plan.path, false)
    L.update(0.016, true)
    expect(enemies).toHaveLength(CAM_ROOMS.length - 2)
    expect(calls.cams).toEqual([true, false, false, true, false])
    L.dispose()
  })

  it('darts off the crosshair when Flux looks straight at it', () => {
    const { h, enemies } = host()
    const L = new TutorialLife(h, plan.path, false)
    L.update(0.016, true)
    const cam = enemies[0]!
    const r = map.rooms[plan.path[0]!]!
    // Flux in the middle of the first room, looking right at the cam.
    h.player.x = (r.x0 + r.w / 2) * CELL
    h.player.z = (r.z0 + r.h / 2) * CELL
    h.player.yaw = Math.atan2(-(cam.x - h.player.x), -(cam.z - h.player.z))
    const x0 = cam.x
    const z0 = cam.z
    for (let k = 0; k < 30; k++) L.update(0.05, true)
    expect(Math.hypot(cam.x - x0, cam.z - z0)).toBeGreaterThan(2)
    L.dispose()
  })

  it('each catch counts on the track; all five unlock the Vex-red visor once', () => {
    const { h, enemies, calls, seen } = host()
    const L = new TutorialLife(h, plan.path, false)
    L.update(0.016, true)
    for (const e of [...enemies]) {
      e.state = 'dead'
      L.onKill(e)
    }
    expect(calls.toasts.filter(t => t === 'walk.spyCam')).toHaveLength(5)
    expect(calls.toasts.filter(t => t === 'walk.visorUnlocked')).toHaveLength(1)
    expect(seen.has(VISOR_KEY)).toBe(true)
    expect(calls.cams).toEqual([true, true, true, true, true])
    expect(calls.pickups).toBe(5 * 8)
    L.dispose()
  })
})

describe('the burning cargo pod', () => {
  it('lies in the salvage bay, the flame capsule in its mouth', () => {
    const pod = map.cargoPod!
    expect(pod).toBeTruthy()
    expect(roomOf(pod.x, pod.z)).toBe(pod.room)
    expect(pod.room).toBe(plan.path[2])
    const tc = map.teaseCapsule!
    expect(tc.room).toBe(pod.room)
    expect(Math.hypot(tc.x - pod.x, tc.z - pod.z)).toBeLessThan(2.5)
  })
})

// Owner, 2026-12-13: a first player ran for the start pad's door with the
// ambush beamed in behind him; the door stayed shut with no machine in sight.
describe("the start pad's ambush beams in where Flux looks", () => {
  const r = map.rooms[plan.path[0]!]!
  const inView = (x: number, z: number, px: number, pz: number, yaw: number) => {
    const fx = -Math.sin(yaw)
    const fz = -Math.cos(yaw)
    const dx = x - px
    const dz = z - pz
    return Math.abs(Math.atan2(dx * fz - dz * fx, dx * fx + dz * fz))
  }
  it('three spots in the room, in front of him, on a phone held upright too, whichever way he faces', () => {
    const p = map.start
    for (const yaw of [p.yaw, p.yaw + Math.PI / 2, p.yaw - Math.PI / 2, p.yaw + Math.PI]) {
      const spots = ambushSpots(nav, map, r.id, p.x, p.z, yaw)
      expect(spots).toHaveLength(AMBUSH_ANGLES.length)
      for (const at of spots) {
        expect(at).not.toBeNull()
        const [x, z] = at!
        expect(roomOf(x, z)).toBe(r.id)
        expect(inView(x, z, p.x, p.z, yaw)).toBeLessThanOrEqual(0.31)
        expect(Math.hypot(x - p.x, z - p.z)).toBeGreaterThanOrEqual(2.5)
      }
    }
  })
  it('running for the door: between him and it, not behind', () => {
    // Two cells short of the exit, facing it.
    const d = map.doors.find(d => d.from === r.id)
    const ex = d ? (d.i + 0.5) * CELL : (r.x0 + r.w) * CELL
    const ez = d ? (d.j + 0.5) * CELL : (r.z0 + r.h / 2) * CELL
    const px = (r.x0 + r.w - 1.5) * CELL
    const pz = ez
    const yaw = Math.atan2(-(ex - px), -(ez - pz))
    const spots = ambushSpots(nav, map, r.id, px, pz, yaw).filter(Boolean)
    expect(spots.length).toBeGreaterThanOrEqual(1)
    for (const [x, z] of spots as Array<[number, number]>) expect(inView(x, z, px, pz, yaw)).toBeLessThanOrEqual(0.31)
  })
})
