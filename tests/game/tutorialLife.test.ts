// @vitest-environment jsdom
// (Event-Analysis 2.1.3) The tutorial's living world: reward waves out of the
// lesson doors (chained kills, a bolt fountain), the five Vex spy cams that
// dart off the crosshair (each a piñata, all five the Vex-red visor), the
// burning cargo pod with the flame capsule in its mouth, and the pure helpers.

import { describe, expect, it, vi } from 'vitest'
import type { Sprite, SpriteMaterial } from 'three'

// The real rigs bake canvas textures jsdom cannot draw (as walkthrough.test.ts).
vi.mock('@/game/sim/enemies', async (orig) => ({
  ...(await orig<object>()),
  createEnemy: (kind: string, level: number, x: number, z: number, room: number) => ({
    id: Math.random(), kind, level, x, z, y: 0, room, hp: 30, maxHp: 30, state: 'idle', awake: false, boss: false, yaw: 0, def: { fly: 1.6 }
  }),
  wake: (_w: unknown, e: { awake: boolean }) => { e.awake = true }
}))

// The blob shadow paints a canvas gradient jsdom cannot draw.
vi.mock('@/game/fx/markers', async (orig) => {
  const { Mesh, BufferGeometry, MeshBasicMaterial } = await import('three')
  return { ...(await orig<object>()), makeBlobShadow: () => new Mesh(new BufferGeometry(), new MeshBasicMaterial()) }
})
const { generateWakeUpCall, STORE_GEL } = await import('@/game/world/stages/tutorial')
const { createNav, resolveCircle } = await import('@/game/world/nav')
const { PLAYER_R } = await import('@/game/sim/constants')
const { PICK_R } = await import('@/game/sim/borrowed')
const { CELL, WALL_H } = await import('@/game/world/levelGen')
const { planWalkthrough, ambushSpots, AMBUSH_ANGLES } = await import('@/game/sim/walkthrough')
const life = await import('@/game/sim/tutorialLife')
const { buildGuideRoute, guideAt, GUIDE_LEAD } = await import('@/game/sim/pupGuide')
const { TutorialLife, chainStamp, nextPerch, aheadPerches, wayOut, CAM_INSET, CAM_AHEAD_MIN, camKey, VISOR_KEY, CAM_ROOMS, WAVE_SIZES, KILL_CHAIN_GAP, CAM_DARTS, CAM_DAZED, quietAfter, POD_SOLID } = life
type Enemy = import('@/game/sim/world').Enemy
const { Scene } = await import('three')

const map = generateWakeUpCall(1)
const nav = createNav(map)
const plan = planWalkthrough(map)
const roomOf = (x: number, z: number) => map.room[Math.floor(z / CELL) * map.w + Math.floor(x / CELL)]

/** The pad's door and the rest: shut unless a test opens them (the pup waits behind it). */
const openDoors = new Set<number>()
const host = (seen = new Set<string>()) => {
  openDoors.clear()
  const enemies: Enemy[] = []
  const calls = { stamps: [] as string[], toasts: [] as string[], pickups: 0, cams: [] as boolean[], blinks: 0 }
  const p0 = map.start
  const h = {
    scene: new Scene(),
    fx: { emit: () => { calls.blinks++ }, sparks: () => {}, burst: () => {}, ring: () => {}, flash: () => {}, orbBurst: () => {}, riseRing: () => {} } as never,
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
    doorOpen: (id: number) => openDoors.has(id),
    seen: (k: string) => seen.has(k),
    mark: (k: string) => { seen.add(k) },
    showCams: (c: boolean[]) => { calls.cams = c }
  }
  return { h, calls, seen, enemies }
}

describe('the tutorial life: pure helpers', () => {
  it('chains quick kills: nothing for the first, DOUBLE, TRIPLE, then MEGA', () => {
    expect(chainStamp(1)).toBeNull()
    expect(chainStamp(2)).toBe('combat.double')
    expect(chainStamp(3)).toBe('combat.triple')
    expect(chainStamp(4)).toBe('combat.mega')
    expect(chainStamp(7)).toBe('combat.mega')
  })

  it('dead air counts up only while nothing goes on in the same room', () => {
    expect(quietAfter(3, 0.5, false, false)).toBe(3.5)
    expect(quietAfter(3, 0.5, true, false)).toBe(0)
    expect(quietAfter(3, 0.5, false, true)).toBe(0)
  })

  it('a looked-at cam darts to the perch farthest off the aim but still in front of Flux, never its own', () => {
    // A far wall of perches ahead of Flux at the origin, looking along +x.
    const perches: Array<[number, number]> = [[10, -6], [10, 0], [10, 6], [-8, 0], [0, 7]]
    // From the middle one: the far wall's ends, never the one behind him (-8,0) nor beside him (0,7).
    const k = nextPerch(perches, 1, 0, 0, 1, 0)
    expect(k === 0 || k === 2).toBe(true)
    for (let at = 0; at < 3; at++) {
      const to = nextPerch(perches, at, 0, 0, 1, 0)
      expect(to).not.toBe(3)
      expect(to).not.toBe(4)
      expect(to).not.toBe(at === 1 ? 1 : -1)
    }
    // Nothing in front: it stays where it is.
    expect(nextPerch(perches, 3, 0, 0, -1, 0)).toBe(3)
  })

  it('perches cams in the half of a room toward its way out, clear of the walls', () => {
    // An 18 m room, entered at its west wall, left through its east wall.
    const ps = aheadPerches(0, 0, 18, 18, 1, 9, 1, 0)
    expect(ps.length).toBeGreaterThanOrEqual(3)
    for (const [x, z] of ps) {
      expect(x).toBeGreaterThanOrEqual(9)
      expect(Math.min(x, 18 - x, z, 18 - z)).toBeGreaterThanOrEqual(CAM_INSET - 1e-9)
    }
  })
})

describe('the tutorial life: no shader links as play begins', () => {
  it("the spy cams' unfogged flare is in the scene (hidden) from the start, so the loader compiles it", () => {
    const { h } = host()
    const L = new TutorialLife(h, plan.path, false)
    const flares = () => {
      const out: SpriteMaterial[] = []
      h.scene.traverse(o => { if ((o as Sprite).isSprite) { const m = (o as Sprite).material; if (!m.fog) out.push(m) } })
      return out
    }
    const warm = flares()
    expect(warm.length).toBeGreaterThan(0)
    // Play begins: the cams' own flares match the warmed program's key.
    L.update(1 / 60, true)
    const live = flares().filter(m => !warm.includes(m))
    expect(live.length).toBeGreaterThan(0)
    for (const m of live) {
      expect(m.blending).toBe(warm[0]!.blending)
      expect(m.toneMapped).toBe(warm[0]!.toneMapped)
      expect(m.transparent).toBe(warm[0]!.transparent)
      expect(!!m.map).toBe(!!warm[0]!.map)
    }
    L.dispose()
  })
})

describe('the tutorial life: reward waves', () => {
  const gates = plan.gates.filter(g => g.steps.some(s => s === 'charge' || s === 'crate' || s === 'slide' || s === 'chest'))

  // (Owner, 2026-12-16) Only the charge room (the walk's second room) lets a
  // wave out, and it is one drone; the start pad's three come from the ship.
  const chargeGate = gates.find(g => plan.path.indexOf(g.room) === 1)!

  it('the charge room\'s lesson door lets out ONE one-hit bonus drone in the room it leaves', () => {
    const { h, enemies } = host()
    const L = new TutorialLife(h, plan.path, false)
    const g = chargeGate
    L.onGatePassed(g.room, g.steps, g.door)
    expect(WAVE_SIZES[1]).toBe(1)
    expect(enemies).toHaveLength(1)
    for (const e of enemies) {
      expect(e.bonus).toBe(true)
      expect(e.maxHp).toBe(1)
      expect(e.awake).toBe(true)
      expect(roomOf(e.x, e.z)).toBe(g.room)
    }
    L.dispose()
  })

  it('no other lesson door lets anything out, and the charge room\'s only once', () => {
    const { h, enemies } = host()
    const L = new TutorialLife(h, plan.path, false)
    const quiet = plan.gates.find(g => !g.steps.some(s => s === 'charge' || s === 'crate' || s === 'slide' || s === 'chest'))!
    L.onGatePassed(quiet.room, quiet.steps, quiet.door)
    for (const g of gates) if (g !== chargeGate) L.onGatePassed(g.room, g.steps, g.door)
    expect(enemies).toHaveLength(0)
    for (let k = 0; k < 5; k++) L.onGatePassed(chargeGate.room, chargeGate.steps, chargeGate.door)
    expect(enemies).toHaveLength(1)
    L.dispose()
  })

  it('the wave\'s drone down sprays a bolt fountain', () => {
    const { h, calls, enemies } = host()
    const L = new TutorialLife(h, plan.path, false)
    L.onGatePassed(chargeGate.room, chargeGate.steps, chargeGate.door)
    const e = enemies[0]!
    e.state = 'dead'
    L.onKill(e)
    expect(calls.stamps).toEqual([])
    expect(calls.pickups).toBe(10)
    L.dispose()
  })
})

describe('the tutorial life: every kill chains (Event-Analysis 2.3.1)', () => {
  const machine = (): Enemy => ({ id: Math.random(), kind: 'heli', x: 0, y: 0, z: 0, state: 'dead', def: {} }) as unknown as Enemy

  it('plain machines killed close together stamp DOUBLE, TRIPLE, MEGA; a pause starts over', () => {
    const { h, calls } = host()
    const L = new TutorialLife(h, plan.path, false)
    for (let k = 0; k < 4; k++) {
      L.onKill(machine())
      L.update(KILL_CHAIN_GAP * 0.5, false)
    }
    expect(calls.stamps).toEqual(['combat.double', 'combat.triple', 'combat.mega'])
    L.update(KILL_CHAIN_GAP + 0.1, false)
    L.onKill(machine())
    expect(calls.stamps).toHaveLength(3)
    L.dispose()
  })

  it('a spy cam caught is no link in the chain', () => {
    const { h, calls, enemies } = host()
    const L = new TutorialLife(h, plan.path, false)
    L.update(0.016, true)
    for (const e of [...enemies].slice(0, 3)) {
      e.state = 'dead'
      L.onKill(e)
    }
    expect(calls.stamps).toEqual([])
    L.dispose()
  })
})

describe('the tutorial life: spy cams', () => {
  it('perches one fixture cam in each of the first five rooms, a metre over his eye line', () => {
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
      expect((e.floor ?? 0) + e.def.fly).toBeCloseTo(life.CAM_Y)
    })
    L.dispose()
  })

  // Owner, 2026-12-13: spy cams should be spotted early. Each starts in the
  // corner nearest the line of sight of a player coming in (the start pad's:
  // from the landing, the way he faces), within a phone's narrowest view
  // (62° wide), and its red lens flare pulses (2026-12-15: it was a lamp).
  it('starts each cam in sight of a player coming in, its lens flare pulsing', () => {
    const { h, enemies } = host()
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
    const cams = (L as unknown as { cams: Array<{ e: Enemy; flare: import('three').Sprite | null }> }).cams
    const seen = cams.map(() => ({ lo: Infinity, hi: -Infinity }))
    for (let n = 0; n < 60; n++) {
      L.update(0.05, true)
      cams.forEach((c, i) => {
        const f = c.flare!
        expect(f.parent).toBe(h.scene)
        expect(f.visible).toBe(true)
        // On its lens, in front of the body.
        expect(Math.hypot(f.position.x - c.e.x, f.position.z - c.e.z)).toBeLessThan(0.6)
        const o = (f.material as import('three').SpriteMaterial).opacity
        seen[i]!.lo = Math.min(seen[i]!.lo, o)
        seen[i]!.hi = Math.max(seen[i]!.hi, o)
      })
    }
    // A slow breath, bright to dim, over CAM_BLINK s.
    for (const s of seen) expect(s.hi - s.lo).toBeGreaterThan(0.5)
    L.dispose()
    for (const c of cams) expect(c.flare!.parent).toBeNull()
  })

  it('skips cams caught on an earlier run', () => {
    const { h, enemies, calls } = host(new Set([camKey(0), camKey(3)]))
    const L = new TutorialLife(h, plan.path, false)
    L.update(0.016, true)
    expect(enemies).toHaveLength(CAM_ROOMS.length - 2)
    expect(calls.cams).toEqual([true, false, false, true, false])
    L.dispose()
  })

  // A playtest video (2026-12-14): the pad's cam fled to the wall behind the
  // landing, Flux walked on to the door and never looked back. Chased by the
  // crosshair all the way from the way in to the way out, each room's cam
  // stays ahead of him until he is most of the way there.
  it('keeps every cam ahead of Flux as he walks from the way in to the way out, staring at it', () => {
    const { h, enemies } = host()
    const L = new TutorialLife(h, plan.path, false)
    L.update(0.016, true)
    CAM_ROOMS.forEach((k, i) => {
      const cam = enemies[i]!
      const room = plan.path[k]!
      const r = map.rooms[room]!
      const d = map.doors[r.door]
      const ex = d ? (d.i + 0.5) * CELL : map.start.x
      const ez = d ? (d.j + 0.5) * CELL : map.start.z
      const [ox, oz] = wayOut(map, plan.path, k)!
      const len = Math.hypot(ox - ex, oz - ez)
      const ux = (ox - ex) / len
      const uz = (oz - ez) / len
      let behind = 0
      for (let s = 0; s <= 0.6 * len; s += 0.25) {
        h.player.x = ex + ux * s
        h.player.z = ez + uz * s
        h.player.yaw = Math.atan2(-(cam.x - h.player.x), -(cam.z - h.player.z))
        L.update(0.05, true)
        if ((cam.x - h.player.x) * ux + (cam.z - h.player.z) * uz < CAM_AHEAD_MIN * 0.5) behind++
      }
      expect(behind, `room ${k}`).toBe(0)
    })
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

  it('tires after CAM_DARTS darts: hangs dazed on its perch, looked at or not, then darts again', () => {
    const { h, enemies } = host()
    const L = new TutorialLife(h, plan.path, false)
    L.update(0.016, true)
    const cam = enemies[0]!
    const r = map.rooms[plan.path[0]!]!
    h.player.x = (r.x0 + r.w / 2) * CELL
    h.player.z = (r.z0 + r.h / 2) * CELL
    const look = () => { h.player.yaw = Math.atan2(-(cam.x - h.player.x), -(cam.z - h.player.z)) }
    // Chase it with the crosshair: it darts, and darts, and then tires.
    const c = (L as unknown as { cams: Array<{ e: Enemy; darts: number; dazed: number }> }).cams.find(k => k.e === cam)!
    let darts = 0
    let prev = 0
    for (let t = 0; t < 20 && c.dazed <= 0; t += 0.05) {
      look()
      L.update(0.05, true)
      if (c.darts > prev) darts++
      prev = c.darts
    }
    expect(darts).toBe(CAM_DARTS)
    expect(c.dazed).toBeGreaterThan(0)
    // Dazed: stared at, it stays put for most of CAM_DAZED…
    const x0 = cam.x
    const z0 = cam.z
    for (let t = 0; t < CAM_DAZED - 0.7; t += 0.05) { look(); L.update(0.05, true) }
    expect(Math.hypot(cam.x - x0, cam.z - z0)).toBeLessThan(0.01)
    // …and then it is off again.
    for (let t = 0; t < 1.5; t += 0.05) { look(); L.update(0.05, true) }
    expect(Math.hypot(cam.x - x0, cam.z - z0)).toBeGreaterThan(1)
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

  // Owner, 2026-12-16: Flux walked right into the landed hull.
  it('is solid once it is down, and Flux walking at the capsule stops within its reach', () => {
    const { h } = host()
    const before = nav.props.length
    const L = new TutorialLife(h, plan.path, true)
    const mine = nav.props.slice(before)
    expect(mine).toHaveLength(POD_SOLID.length)
    expect(mine.every(p => p.active)).toBe(true)
    const tc = map.teaseCapsule!
    // From a few metres into the room, straight at the capsule, then on into the hull.
    let [x, z] = [tc.x, tc.z + 4]
    for (let k = 0; k < 200; k++) [x, z] = resolveCircle(nav, x, z - 0.05, PLAYER_R)
    expect(Math.hypot(x - map.cargoPod!.x, z - map.cargoPod!.z - POD_SOLID[0]![1])).toBeGreaterThanOrEqual(POD_SOLID[0]![2] + PLAYER_R - 1e-6)
    expect(Math.hypot(x - tc.x, z - tc.z)).toBeLessThan(PICK_R)
    L.dispose()
    expect(nav.props).toHaveLength(before)
  })

  it('falling, it is not solid yet', () => {
    const { h } = host()
    const before = nav.props.length
    const L = new TutorialLife(h, plan.path, false)
    expect(nav.props.slice(before).some(p => p.active)).toBe(false)
    L.dispose()
  })
})

describe('the Store room\'s free Repair Gel (owner, 2026-12-16)', () => {
  it('lies on open floor in the Store room, on the way to its exit', () => {
    const gel = map.terrain!.rewards.filter(r => r.kind === 'tank' && r.room === 5)
    expect(gel).toHaveLength(1)
    const g = gel[0]!
    expect(g.x).toBe(STORE_GEL[0])
    expect(g.z).toBe(STORE_GEL[1])
    expect(roomOf(g.x, g.z)).toBe(5)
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

// The owner, 2026-12-15: the pup "always disappears below your feet and you
// really have to run away from it to take a glance at it". Freed, it runs into
// his view, to one side (its greeting) — and runs round him, never through
// him. Then (the owner again: in view all the time "is annoying") it trails
// behind the way he walks, and is there when he turns round.
// #223 (owner, 2026-12-16): no cage. The pup waits behind the start pad's
// door; the ambush down and the door open, it runs out to a spot in front of
// Flux, sits a moment, and leads the walk to the cliff hall, where it waits.
describe('the scrap pup: out of the pad door, in view, then ahead of him', () => {
  const view = (x: number, z: number, p: { x: number; z: number; yaw: number }): number => {
    // The angle off his aim (rad).
    const fx = -Math.sin(p.yaw)
    const fz = -Math.cos(p.yaw)
    const dx = x - p.x
    const dz = z - p.z
    const L = Math.hypot(dx, dz)
    return Math.acos((dx * fx + dz * fz) / L)
  }

  it('its greeting spot: in front of him, off to the side it keeps, whichever way he faces', () => {
    for (const yaw of [0, 0.7, Math.PI / 2, 2.5, Math.PI, -1.2]) {
      const p = { x: 10, z: 10, yaw }
      for (const side of [1, -1]) {
        const s = life.pupSpot(p, side, () => true)
        expect(s.side).toBe(side)
        expect(Math.hypot(s.x - p.x, s.z - p.z)).toBeGreaterThan(4)
        const a = view(s.x, s.z, p)
        // Well inside a ~70° view, and never dead ahead (in his line of fire).
        expect(a).toBeLessThan(0.6)
        expect(a).toBeGreaterThan(0.2)
        if (yaw === 0) expect(Math.sign(s.x - p.x)).toBe(side)
      }
    }
  })

  it('takes the other side, or comes closer, where a wall is in the way; still in front', () => {
    const p = { x: 0, z: 0, yaw: 0 }
    const right = life.pupSpot(p, 1, (x) => x < 0)
    expect(right.side).toBe(-1)
    expect(right.x).toBeLessThan(0)
    const near = life.pupSpot(p, 1, (_x, z) => z > -2)
    expect(near.z).toBeLessThan(-1)
    expect(near.z).toBeGreaterThan(-2)
  })

  it('waits behind the pad door; out once it opens, sits in his view, then leads ahead of him door to door', () => {
    const { h, seen } = host()
    const route = buildGuideRoute(map, plan.path)!
    const L = new TutorialLife(h, plan.path, false)
    const o = L as unknown as { pupX: number; pupZ: number; pupMode: string; pupS: number; playerS: number; sitting: number }
    const dt = 1 / 60
    const run = (s: number, each?: () => void) => { for (let t = 0; t < s; t += dt) { each?.(); L.update(dt, true) } }
    // Behind its door, in the next room, while the ambush is on.
    run(3)
    expect(roomOf(o.pupX, o.pupZ)).toBe(plan.path[1])
    expect(o.pupMode).toBe('behind')
    // The door opens: out it comes, into the pad, in front of him.
    h.player.yaw = Math.atan2(-(route.pts[0]!.x - h.player.x), -(route.pts[0]!.z - h.player.z))
    openDoors.add(route.firstDoor)
    let sat = false
    run(4, () => {
      if (o.pupMode !== 'sit' || sat) return
      sat = true
      expect(roomOf(o.pupX, o.pupZ)).toBe(plan.path[0])
      expect(view(o.pupX, o.pupZ, h.player)).toBeLessThan(0.7)
      expect(Math.hypot(o.pupX - h.player.x, o.pupZ - h.player.z)).toBeGreaterThan(2)
    })
    expect(sat).toBe(true)
    expect(seen.has(life.PUP_KEY)).toBe(true)
    // Then it leads: GUIDE_LEAD ahead of him along the way, short of the next
    // shut door (the Charge room's way out), where it sits.
    run(3)
    expect(o.pupMode).toBe('lead')
    expect(o.pupS).toBeCloseTo(Math.min(o.playerS + GUIDE_LEAD, route.pts[2]!.s), 0)
    // He walks into the Charge room: it waits by its shut door out.
    const k1 = route.pts[2]!
    h.player.x = k1.x - 4
    h.player.z = k1.z
    run(4)
    expect(Math.abs(o.pupS - k1.s)).toBeLessThan(0.3)
    expect(Math.hypot(o.pupX - k1.x, o.pupZ - k1.z)).toBeLessThan(0.3)
    expect(o.sitting).toBeGreaterThan(0.9)
    L.dispose()
  })

  it('walked to the cliff hall with every door open: always ahead, never in the arena, waiting on the far ledge', () => {
    const { h } = host()
    const route = buildGuideRoute(map, plan.path)!
    for (const q of route.pts) if (q.door >= 0) openDoors.add(q.door)
    const L = new TutorialLife(h, plan.path, false)
    const o = L as unknown as { pupX: number; pupZ: number; pupMode: string; pupS: number; playerS: number }
    const dt = 1 / 60
    // Out and greeted.
    h.player.yaw = Math.atan2(-(route.pts[0]!.x - h.player.x), -(route.pts[0]!.z - h.player.z))
    for (let t = 0; t < 6; t += dt) L.update(dt, true)
    expect(o.pupMode).toBe('lead')
    // He walks the way at a walking pace; it keeps ahead of him.
    const at = { x: 0, z: 0, leap: -1 }
    const arena = map.rooms.find(r => r.role === 'boss')!.id
    const leapAt = route.pts.find(q => q.leap)!.s
    for (let s = 0; s < route.endS - 8; s += 4 * dt) {
      guideAt(route, s, at)
      h.player.x = at.x
      h.player.z = at.z
      L.update(dt, true)
      expect(roomOf(o.pupX, o.pupZ)).not.toBe(arena)
      if (s > 10) expect(o.pupS).toBeGreaterThan(s)
      // (The cliff's leap is taken whole: it may then be a pit ahead of him.)
      if (s + GUIDE_LEAD < leapAt) expect(o.pupS - s).toBeLessThan(GUIDE_LEAD + 1)
    }
    for (let t = 0; t < 6; t += dt) L.update(dt, true)
    // Over the cliff, on the far ledge, waiting.
    const end = route.pts[route.pts.length - 1]!
    expect(Math.hypot(o.pupX - end.x, o.pupZ - end.z)).toBeLessThan(0.3)
    expect(roomOf(o.pupX, o.pupZ)).toBe(map.pupGuide!.room)
    L.dispose()
  })
})

// The owner, 2026-12-15: the black spy drones were "hardly spotted by any
// player". They fly lower, and every now and then each one leaves its perch
// for the way on — into the corridor out of its room (the start pad's), else
// over the ledge of the door on — and hangs there CAM_SHOW_STAY s.
describe('the spy cams show themselves on the way on', () => {
  const { camShowSpot, CAM_Y, CAM_LEDGE_Y, CAM_SHOW_STAY, CAM_SHOW_FIRST, CAM_SHOW_EVERY } = life
  const cellAt = (x: number, z: number) => map.cell[Math.floor(z / CELL) * map.w + Math.floor(x / CELL)]

  it('fly a metre over his eye line, under the wall tops', () => {
    expect(CAM_Y).toBeLessThan(WALL_H - 1.2)
    expect(CAM_Y).toBeGreaterThan(2)
  })

  it('each room of the walk has its spot: the start pad\'s in its corridor, any other on the way to the next room', () => {
    CAM_ROOMS.forEach((k) => {
      const s = camShowSpot(map, plan.path, k)
      expect(s, `room ${k}`).not.toBeNull()
      // On open floor: a corridor's cell, or the room's own.
      expect(cellAt(s!.x, s!.z), `room ${k}`).not.toBe(0)
      if (s!.corridor) {
        expect(cellAt(s!.x, s!.z), `room ${k}`).toBe(2)
        expect(s!.y).toBe(CAM_Y)
      } else {
        expect(roomOf(s!.x, s!.z), `room ${k}`).toBe(plan.path[k])
        expect(s!.y).toBe(CAM_LEDGE_Y)
      }
    })
    expect(camShowSpot(map, plan.path, 0)!.corridor).toBe(true)
    expect(camShowSpot(map, plan.path, plan.path.length - 1)).toBeNull()
  })

  it('the pad\'s cam flies into the corridor, hangs there CAM_SHOW_STAY s, then goes home; and again', () => {
    const { h, enemies } = host()
    const L = new TutorialLife(h, plan.path, false)
    L.update(0.016, true)
    const cam = enemies[0]!
    const s = camShowSpot(map, plan.path, 0)!
    // Flux on the pad, looking the other way (never at the cam).
    const r = map.rooms[plan.path[0]!]!
    h.player.x = (r.x0 + r.w / 2) * CELL
    h.player.z = (r.z0 + r.h / 2) * CELL
    const there: number[] = []
    const dt = 0.05
    for (let t = 0; t < CAM_SHOW_FIRST + CAM_SHOW_EVERY + 2 * CAM_SHOW_STAY + 6; t += dt) {
      h.player.yaw = Math.atan2(cam.x - h.player.x, cam.z - h.player.z)
      L.update(dt, true)
      if (Math.hypot(cam.x - s.x, cam.z - s.z) < 0.1) there.push(t)
    }
    expect(there.length).toBeGreaterThan(0)
    // Two visits, each CAM_SHOW_STAY s long.
    const visits: number[][] = []
    for (const t of there) {
      const v = visits[visits.length - 1]
      if (v && t - v[v.length - 1]! < dt * 1.5) v.push(t)
      else visits.push([t])
    }
    expect(visits.length).toBe(2)
    for (const v of visits) expect(v[v.length - 1]! - v[0]!).toBeCloseTo(CAM_SHOW_STAY, 0)
    // In between, home on a perch in its room.
    expect(roomOf(cam.x, cam.z)).toBe(plan.path[0])
    L.dispose()
  })

  it('every cam\'s leash reaches its show spot (the game clamps a machine to its leash)', () => {
    const { h, enemies } = host()
    const L = new TutorialLife(h, plan.path, false)
    L.update(0.016, true)
    const cams = enemies.filter(e => e.spyCam)
    expect(cams.length).toBeGreaterThan(0)
    let corridors = 0
    for (const e of cams) {
      const k = plan.path.indexOf(e.room)
      const s = camShowSpot(map, plan.path, k)
      if (!s) continue
      if (s.corridor) corridors++
      const l = e.leash!
      expect(s.x).toBeGreaterThanOrEqual(l[0])
      expect(s.x).toBeLessThanOrEqual(l[2])
      expect(s.z).toBeGreaterThanOrEqual(l[1])
      expect(s.z).toBeLessThanOrEqual(l[3])
    }
    expect(corridors).toBeGreaterThan(0)
    L.dispose()
  })
})
