// @vitest-environment jsdom
// The belt hall (#255): belts he walks on freely. A lane against him cannot be
// beaten on foot or by sliding, one shot at the lamp carries him in, and from the
// ring a lane always runs out. Beside it, for a chest, a second loop: its lane
// opens for a while when one of the blue switches riding on it is hit. From
// every spot there is a way on. And nobody has to take them (owner,
// 2026-12-31): from the podium by the door he sees all three ways, the easy
// one past three drones, the deck with its machines, and the belts.

import { describe, expect, it, vi } from 'vitest'

vi.mock('@/game/world/textures', async (orig) => {
  const { Texture } = await import('three')
  return { ...(await orig<object>()), levelAtlas: () => new Texture(), glowTexture: () => new Texture(), ringTexture: () => new Texture() }
})
import { Group, type Mesh } from 'three'
import { BELT_BLOCK, BELT_CHEST, BELT_DECK, BELT_DECK_Y, BELT_HALL, BELT_PODIUM, BELT_SKY, BELT_WALK, generateWakeUpCall } from '@/game/world/stages/tutorial'
import { STEP_UP, createNav, findPath, floorAt, moveBody } from '@/game/world/nav'
import { CELL, cellCenter } from '@/game/world/levelGen'
import { mirrorX } from '@/game/world/stages/builder'
import { spawnTutorial } from '@/game/sim/spawn'
import { THEMES } from '@/game/world/themes'
import { BeltFeature, HINT_AFTER, RIDER_BODY, OPEN_T, RIDE_AFTER, RIDERS, LAMP_REST, LANE_V, RING_V, TURN_AFTER, beltRun, ringLegs, ringPoint } from '@/game/sim/stages/belts'
import { buildBeltLamp, buildBeltRider, buildParcelStacks } from '@/game/models/stageProps/belts'
import { planWalkthrough } from '@/game/sim/walkthrough'
import { buildGuideRoute } from '@/game/sim/pupGuide'
import { PLAYER_R, WALK_SPEED } from '@/game/sim/constants'
import type { ClimbBody, ClimbHost } from '@/game/sim/climb'
import type { Enemy, Shot } from '@/game/sim/world'
import { coplanarOverlaps } from './coplanar'

/** A slide (`Mission.startSlide`). */
const [SLIDE_SPEED, SLIDE_TIME] = [15, 0.28]
const DT = 1 / 60
const map = generateWakeUpCall(1)
const hall = map.terrain!.belts![0]!
type Lane = typeof hall.lanes[0]
const [IN, OUT, RIDE, BACK] = hall.lanes as [Lane, Lane, Lane, Lane]
/** The middle of the lane out, and of the chest's. */
const [OX, SX] = [OUT, RIDE].map(l => (l.i0 + l.i1 + 1) / 2 * CELL) as [number, number]
const LOOP = hall.loop!
const LX = (hall.ring.i0 + hall.ring.i1 + 1) / 2 * CELL
const LZ = (hall.ring.j0 + hall.ring.j1 + 1) / 2 * CELL
/** Half the lamp's block (m), along x and z. */
const [BX, BZ] = [(hall.ring.i1 - hall.ring.i0 - 1) / 2 * CELL, (hall.ring.j1 - hall.ring.j0 - 1) / 2 * CELL]
/** The middle of the lane in, and the landing before it. */
const IX = (IN.i0 + IN.i1 + 1) / 2 * CELL
const START = { x: IX, z: (IN.j0 - 0.5) * CELL }

const rig = () => {
  const nav = createNav(map)
  const said: string[] = []
  const bolts: number[] = []
  const enemies: Enemy[] = []
  const host = {
    nav, map, theme: THEMES.scrapyard, enemies,
    fx: { riseRing: vi.fn(), sparks: vi.fn() }, sfx: vi.fn(), propParent: () => new Group(),
    spawnPickup: (_k: string, v: number) => { bolts.push(v) },
    say: (l: string) => { said.push(l) }
  } as unknown as ClimbHost
  const f = new BeltFeature(host, map.terrain!)
  const p = { x: START.x, z: START.z, y: 0, vx: 0, vz: 0 } as unknown as ClimbBody
  let now = 0
  const out: [number, number] = [0, 0]
  /** One step, walking at (vx, vz) m/s. */
  const step = (vx = 0, vz = 0): void => {
    now += DT
    f.update(DT, now, p, true)
    const m = { friction: 1, pushX: 0, pushZ: 0 }
    f.move(p, m)
    moveBody(nav, p.x, p.z, p.y, (vx + m.pushX) * DT, (vz + m.pushZ) * DT, PLAYER_R, out)
    p.x = out[0]
    p.z = out[1]
  }
  const go = (seconds: number, vx = 0, vz = 0, until: () => boolean = () => false): boolean => {
    for (let t = 0; t < seconds; t += DT) { if (until()) return true; step(vx, vz) }
    return until()
  }
  const hit = (x: number, y: number, z: number): boolean => f.shot({ px: x, py: y, pz: z + 0.5, x, y, z, radius: 0.12 } as unknown as Shot)
  const shoot = (): boolean => hit(LX, f.lampY(), LZ)
  const shootBlue = (k = 0): boolean => { const q = f.riderAt(k); return hit(q.x, q.y, q.z) }
  return { nav, f, p, go, step, hit, shoot, shootBlue, said, bolts, enemies, host }
}

describe('the belt hall\'s plan', () => {
  it('lies between the Crossing hall and the Store room, and holds nobody', () => {
    const plan = planWalkthrough(map)
    const k = plan.path.indexOf(BELT_HALL.room)
    expect(plan.gates[k]!.steps).toEqual(['belts'])
    expect(map.rooms[plan.path[k + 1]!]!.role).toBe('treasure')
    expect(plan.gates[k + 1]!.steps).toEqual(['chest'])
    // No pit, no hazard in it.
    const t = map.terrain!
    for (let c = 0; c < t.pit.length; c++) if (map.room[c] === BELT_HALL.room) expect(t.pit[c]).toBe(0)
  })

  it('has belts on plain floor alone, and a floor of its own for each', () => {
    const t = map.terrain!
    let n = 0
    for (let k = 0; k < t.belt!.length; k++) {
      if (!t.belt![k]) continue
      n++
      expect(map.room[k]).toBe(BELT_HALL.room)
      expect(t.floor[k]).toBe(0)
      expect(beltRun(hall, cellCenter(k % map.w), cellCenter(Math.floor(k / map.w)), 1, [0, 0])).toBe(true)
    }
    // The ring and the loop, the lane in and the one out; the chest's and the one home from it
    expect(n).toBe(20 + 14 + 4 + 16 + 4 + 3)
    expect(hall.lanes.map(l => [l.start, !!l.rider, l.own])).toEqual([[-1, false, undefined], [1, false, 'slow'], [-1, true, undefined], [1, false, 'fast']])
  })

  it('mirrors with its map: the lanes the same way on, the ring on the same cells', () => {
    const m = mirrorX(map)
    const h = m.terrain!.belts![0]!
    expect(h.ring.i1 - h.ring.i0).toBe(hall.ring.i1 - hall.ring.i0)
    for (let i = h.ring.i0; i <= h.ring.i1; i++) expect(m.terrain!.belt![h.ring.j0 * m.w + i]).toBe(1)
    for (let i = h.loop!.i0; i <= h.loop!.i1; i++) expect(m.terrain!.belt![h.loop!.j0 * m.w + i]).toBe(1)
    expect(h.lanes.map(l => [l.dx + 0, l.dz, l.start])).toEqual(hall.lanes.map(l => [-l.dx + 0, l.dz, l.start]))
  })
})

describe('the belts', () => {
  it('against him: neither a walk nor a slide gets through, and he is never hurt or held', () => {
    for (const slide of [false, true]) {
      const r = rig()
      let far = 0
      // Sliding as often as the best upgrade allows (1 s), till just before the lamp turns by itself.
      for (let t = 0; t < TURN_AFTER - 3; t += DT) {
        const v = slide && t % 1 < SLIDE_TIME ? SLIDE_SPEED : WALK_SPEED
        r.step(0, v)
        far = Math.max(far, r.p.z)
      }
      expect(far, slide ? 'sliding' : 'walking').toBeLessThan(hall.ring.j0 * CELL)
      // Letting go, he is simply back at the start.
      r.go(2.5)
      expect(r.p.z).toBeLessThan(IN.j0 * CELL)
    }
  })

  /** The plain player: turns the belts when the lane in runs at him, goes round
   *  the ring the way it runs (or, `against`, by the side he is on) and out;
   *  from the side way back up to the ring first. Seconds it took, or −1. */
  const cross = (r: ReturnType<typeof rig>, stick = 1, against = false): number => {
    const at = (x: number, z: number): [number, number] => {
      const d = Math.hypot(x - r.p.x, z - r.p.z)
      const v = d < 0.05 ? 0 : WALK_SPEED * stick / d
      return [(x - r.p.x) * v, (z - r.p.z) * v]
    }
    const [top, low] = [hall.ring.j0 * CELL, hall.ring.j1 * CELL]
    const last = (OUT.j1 + 1) * CELL
    const [bx0, bx1] = [(LOOP.i0 + 1) * CELL - 0.65, LOOP.i1 * CELL + 0.65]
    for (let t = 0; t < 60; t += DT) {
      const { x, z } = r.p
      const out = x < (OUT.i1 + 1) * CELL
      if (z > last + 0.3 && out) return t
      if (z < top) {
        // In front of the lane in first, then in
        if (r.f.wayOf() > 0) r.shoot()
        r.step(...at(IX, Math.abs(x - IX) < CELL - 0.7 ? z + 2 : START.z))
      } else if (z > last) r.step(...at(OX, last + CELL / 2))
      else if (z > low + CELL && out) r.step(...at(OX, z + 2))
      else if (z > (LOOP.j1 + 1) * CELL) r.step(...at(SX, z - 2))
      else if (z > (LOOP.j0 + 1) * CELL - 0.6) {
        // Off the loop: up one of its sides
        const west = against ? x < SX : true
        const beside = west ? x < bx0 : x > bx1
        r.step(...at(cellCenter(west ? LOOP.i0 : LOOP.i1), beside ? z - 2 : cellCenter(LOOP.j1)))
      } else if (z > low + CELL - 0.6 && !out) r.step(...at(Math.max(x, (LOOP.i0 + 1.7) * CELL), x > (LOOP.i0 + 1.3) * CELL ? z - 2 : cellCenter(LOOP.j0)))
      else if (z > low + 0.2) r.step(...at(OX, Math.abs(x - OX) < CELL - 0.7 ? z + 2 : low + CELL / 2))
      else {
        const west = against ? x < LX : r.f.wayOf() < 0
        const side = cellCenter(west ? hall.ring.i0 : hall.ring.i1)
        r.step(...at(side, Math.abs(x - LX) > BX + 0.35 && x < LX === west ? low + CELL / 2 : cellCenter(hall.ring.j0)))
      }
    }
    return -1
  }

  it('one shot and he is through: in, standing still, round the corner and out', () => {
    const r = rig()
    expect(r.f.wayOf()).toBe(1)
    r.go(0.5)
    expect(r.shoot()).toBe(true)
    expect(r.f.wayOf()).toBe(-1)
    r.go(1)
    // A step onto the belt, then no stick at all: onto the ring and round to the lane out.
    expect(r.go(2, 0, WALK_SPEED, () => r.p.z > IN.j0 * CELL + 0.2)).toBe(true)
    expect(r.go(3, 0, 0, () => r.p.z > hall.ring.j0 * CELL)).toBe(true)
    expect(r.go(15, 0, 0, () => r.p.z > hall.ring.j1 * CELL + 0.6)).toBe(true)
    expect(r.p.x).toBeLessThan((OUT.i1 + 1) * CELL)
    expect(r.go(10, 0, 1, () => r.p.z > (OUT.j1 + 1.2) * CELL)).toBe(true)
    const q = rig()
    let shots = 0
    const hit = q.shoot
    q.shoot = () => { shots++; return hit() }
    const all = cross(q)
    expect(all).toBeGreaterThan(4)
    expect(all).toBeLessThan(15)
    expect(shots).toBe(1)
    // And a thumb that only pushes the stick half way gets through too.
    expect(cross(rig(), 0.75)).toBeGreaterThan(0)
  })

  it('calls for the lamp as long as the lane in runs against him, and for nothing after', () => {
    const r = rig()
    r.go(0.1)
    expect(r.f.call()).toMatchObject({ x: LX, z: LZ })
    r.shoot()
    r.go(0.1)
    expect(r.f.call()).toBeNull()
    // The switches are his own affair: no marker sends him there
    Object.assign(r.p, { x: SX, z: cellCenter(LOOP.j1) })
    r.go(0.1)
    expect(r.f.call()).toBeNull()
  })

  it('the way out can be walked back up, to the side way', () => {
    const r = rig()
    r.shoot()
    Object.assign(r.p, { x: OX, z: cellCenter(OUT.j1) })
    expect(r.go(20, 0, -WALK_SPEED, () => r.p.z < OUT.j0 * CELL)).toBe(true)
  })

  it('the chest: in by a blue switch alone, home by a belt, and nobody up that', () => {
    const chest = map.terrain!.chests!.find(q => q.room === BELT_HALL.room)!
    expect([Math.floor(chest.x / CELL), Math.floor(chest.z / CELL)]).toEqual([...BELT_CHEST])
    const r = rig()
    Object.assign(r.p, { x: SX, z: cellCenter(LOOP.j1) })
    r.go(3, 0, WALK_SPEED)
    expect(r.p.z).toBeLessThan((RIDE.j1 + 1) * CELL)
    r.shootBlue()
    expect(r.go(5, 0, WALK_SPEED, () => r.p.z > cellCenter(BELT_CHEST[1]) - 0.4)).toBe(true)
    expect(r.go(2, WALK_SPEED, 0, () => r.p.x > chest.x - 2)).toBe(true)
    // West, onto the belt home, and off its end without a hand on the stick
    expect(r.go(2, -WALK_SPEED, 0, () => r.p.x < BACK.i1 * CELL + 1)).toBe(true)
    expect(r.go(4, 0, 0, () => r.p.x < BACK.i0 * CELL)).toBe(true)
    // From the way out nobody gets there, not even sliding
    for (let t = 0; t < 8; t += DT) {
      r.step(t % 1 < SLIDE_TIME ? SLIDE_SPEED : WALK_SPEED, 0)
      expect(r.p.x).toBeLessThan(RIDE.i0 * CELL)
    }
  })

  it('a rider who does nothing goes round and round the lamp, clear of its block', () => {
    const r = rig()
    r.p.x = cellCenter(hall.ring.i1)
    r.p.z = LZ
    let quarters = 0
    let last = 0
    for (let t = 0; t < 40; t += DT) {
      r.step()
      const a = Math.floor(((Math.atan2(r.p.z - LZ, r.p.x - LX) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 2))
      if (a !== last) { quarters++; last = a }
      const [dx, dz] = [Math.abs(r.p.x - LX), Math.abs(r.p.z - LZ)]
      expect(Math.max(dx - BX, dz - BZ)).toBeGreaterThan(PLAYER_R - 0.05)
      expect(Math.max(dx - BX, dz - BZ)).toBeLessThan(CELL)
    }
    expect(quarters).toBeGreaterThanOrEqual(4)
  })

  it('the lamp has no say over the chest lane: a blue switch opens it, for a while, long enough round with the belt and too short against it', () => {
    /** At the loop's north side, a switch hit, then round by one side and down the lane. */
    const round = (side: number, stick = 1): boolean => {
      const r = rig()
      Object.assign(r.p, { x: SX, z: cellCenter(LOOP.j0) })
      r.shoot()
      r.go(1)
      expect(r.f.openFor()).toBe(0)
      Object.assign(r.p, { x: SX, z: cellCenter(LOOP.j0) })
      expect(r.shootBlue()).toBe(true)
      expect(r.f.openFor()).toBeCloseTo(OPEN_T)
      const v = WALK_SPEED * stick
      const x = cellCenter(side)
      const w = Math.sign(x - SX)
      r.go(20, w * v, 0, () => (r.p.x - x) * w > -0.2)
      r.go(20, 0, v, () => r.p.z > cellCenter(LOOP.j1) - 0.2)
      r.go(20, -w * v, 0, () => (r.p.x - SX) * w < 1.5)
      return r.go(4, 0, v, () => r.p.z > (RIDE.j1 + 1) * CELL)
    }
    expect(round(LOOP.i1), 'with the belt').toBe(true)
    expect(round(LOOP.i1, 0.8), 'with the belt, at an easy pace').toBe(true)
    expect(round(LOOP.i0), 'against it').toBe(false)
  })

  it('nobody on the chest\'s lane is carried back when its time is up', () => {
    const r = rig()
    Object.assign(r.p, { x: SX, z: cellCenter(RIDE.j0) - 0.5 })
    r.shootBlue()
    for (let t = 0; t < OPEN_T + 3; t += DT) {
      r.p.z = Math.min(r.p.z, cellCenter(RIDE.j0))
      r.step()
    }
    expect(r.go(4, 0, WALK_SPEED, () => r.p.z > (RIDE.j1 + 1) * CELL)).toBe(true)
    r.go(1)
    expect(r.f.openFor()).toBe(0)
  })

  it('a switch comes by the chest\'s lane often enough to wait for it there', () => {
    const r = rig()
    const [x, z] = [SX, cellCenter(LOOP.j1)]
    let near = 0
    let wait = 0
    for (let t = 0; t < 60; t += DT) {
      r.step()
      const d = Math.min(...Array.from({ length: RIDERS }, (_, k) => { const q = r.f.riderAt(k); return Math.hypot(q.x - x, q.z - z) }))
      near = d < 2 * CELL ? 0 : near + DT
      wait = Math.max(wait, near)
    }
    expect(wait).toBeLessThan(6)
  })

  it('one who does not find the blue switches is told, and then the chest\'s lane stays open', () => {
    const r = rig()
    Object.assign(r.p, { x: SX, z: cellCenter(LOOP.j1) })
    const stay = (s: number): void => { for (let t = 0; t < s; t += DT) { Object.assign(r.p, { x: SX, z: cellCenter(LOOP.j1) }); r.step() } }
    stay(HINT_AFTER + 0.5)
    expect(r.said).toEqual(['hint.scrapyard.riders'])
    stay(RIDE_AFTER - HINT_AFTER)
    expect(r.f.openFor()).toBe(Infinity)
    const q = rig()
    q.f.restore(JSON.parse(JSON.stringify(r.f.save())))
    expect(q.f.openFor()).toBe(Infinity)
    expect(r.go(4, 0, WALK_SPEED, () => r.p.z > (RIDE.j1 + 1) * CELL)).toBe(true)
  })

  it('a burst of shots turns them once', () => {
    const r = rig()
    r.shoot()
    r.go(LAMP_REST * 0.4)
    expect(r.shoot()).toBe(true)
    expect(r.f.wayOf()).toBe(-1)
    r.go(LAMP_REST)
    r.shoot()
    expect(r.f.wayOf()).toBe(1)
  })

  it('the lamp is hit from the start, over every block and past no wall', () => {
    const r = rig()
    // From the eye's height at the start, and nothing of the level as high as the line.
    expect(r.f.lampY()).toBeGreaterThan(BELT_BLOCK + 0.8)
    for (let k = 0; k <= 40; k++) {
      const [x, z] = [START.x + (LX - START.x) * k / 40, START.z + (LZ - START.z) * k / 40]
      expect(floorAt(r.nav, x, z)).toBeLessThan(1.1)
    }
    // A thumb's aim, 15° off, still finds it; one turned away does not, nor one outside the hall.
    const a = 0.26
    r.f.restore([{ to: 1, told: 0, gone: [1, 1, 1, 1, 1] }])
    expect(r.f.aimAt(START.x, 1.36, START.z, Math.sin(a), 0, Math.cos(a), 0.3)).toMatchObject({ x: LX, z: LZ })
    expect(r.f.aimAt(START.x, 1.36, START.z, 0, 0, -1, 0.3)).toBeNull()
    expect(r.f.aimAt(cellCenter(40), 1.36, cellCenter(6), 0, 0, 1, 0.3)).toBeNull()
  })

  it('one who does not see it is told, and then the lamp turns by itself', () => {
    const r = rig()
    r.go(HINT_AFTER - 0.5)
    expect(r.said).toEqual([])
    r.go(1)
    expect(r.said).toEqual(['hint.scrapyard.belts'])
    r.go(TURN_AFTER - HINT_AFTER)
    expect(r.f.wayOf()).toBe(-1)
    // Told once, and not again while the way is open.
    r.go(TURN_AFTER)
    expect(r.f.wayOf()).toBe(-1)
    expect(r.said).toHaveLength(1)
  })

  it('from every spot on the floor, whichever way they run, there is a way out', () => {
    const t = map.terrain!
    for (const turned of [false, true]) {
      for (let k = 0; k < t.floor.length; k++) {
        const [i, j] = [k % map.w, Math.floor(k / map.w)]
        if (map.room[k] !== BELT_HALL.room || t.floor[k] !== 0 || (i <= BELT_DECK[2] && j <= BELT_DECK[3])) continue
        const r = rig()
        if (turned) r.shoot()
        r.go(1.1)
        r.p.x = cellCenter(i)
        r.p.z = cellCenter(j)
        const from = r.f.save()
        expect(cross(r), `cell ${i},${j}${turned ? ' turned' : ''}`).toBeGreaterThanOrEqual(0)
        const q = rig()
        q.f.restore(from)
        Object.assign(q.p, { x: cellCenter(i), z: cellCenter(j) })
        expect(cross(q, 1, true), `cell ${i},${j}${turned ? ' turned' : ''}, against the ring`).toBeGreaterThanOrEqual(0)
      }
    }
  }, 60_000)

  it('nobody walks through a blue switch: he slips round it, and it round him', () => {
    for (const off of [0, 0.02, -0.3]) for (const way of [1, -1]) {
      const r = rig()
      r.go(0.2)
      const q = r.f.riderAt(0)
      const run: [number, number] = [0, 0]
      beltRun(hall, q.x, q.z, 1, run)
      const v = Math.hypot(...run)
      const [dx, dz] = [run[0] / v, run[1] / v]
      Object.assign(r.p, { x: q.x - dx * way * 1.6 + dz * off, z: q.z - dz * way * 1.6 - dx * off })
      let near = Infinity
      let past = false
      for (let t = 0; t < 1.6; t += DT) {
        r.step(dx * way * WALK_SPEED, dz * way * WALK_SPEED)
        const b = r.f.riderAt(0)
        near = Math.min(near, Math.hypot(r.p.x - b.x, r.p.z - b.z))
        past ||= ((r.p.x - b.x) * dx + (r.p.z - b.z) * dz) * way > 0.8
      }
      expect(near, `${off} ${way}`).toBeGreaterThan(PLAYER_R + RIDER_BODY - 0.08)
      expect(past, `${off} ${way}`).toBe(true)
    }
  })

  it('keeps its way, its hint and its parcels in a save', () => {
    const r = rig()
    r.shoot()
    r.go(HINT_AFTER)
    const s = JSON.parse(JSON.stringify(r.f.save()))
    s[0].gone[1] = 1
    const q = rig()
    q.f.restore(s)
    expect(q.f.wayOf()).toBe(-1)
    expect((q.f.save() as Array<{ gone: number[] }>)[0]!.gone[1]).toBe(1)
    for (const bad of [null, 3, [null], [{ to: 'x', gone: 5 }]]) expect(() => q.f.restore(bad)).not.toThrow()
  })
})

describe('the parcels', () => {
  const legs = ringLegs(hall)
  const round = legs.reduce((n, l) => n + l.len, 0)

  it('ride the ring as fast as the belt runs, without a jump', () => {
    const a = { x: 0, z: 0, yaw: 0 }
    const b = { x: 0, z: 0, yaw: 0 }
    for (let s = 0; s < round; s += 0.05) {
      ringPoint(legs, s, a)
      ringPoint(legs, (s + 0.05) % round, b)
      const d = Math.hypot(a.x - b.x, a.z - b.z)
      expect(d).toBeGreaterThan(0.04)
      expect(d).toBeLessThan(0.052)
      // The belt under it runs the way it goes.
      const v: [number, number] = [0, 0]
      expect(beltRun(hall, a.x, a.z, 1, v)).toBe(true)
      expect((v[0] * (b.x - a.x) + v[1] * (b.z - a.z)) / d).toBeGreaterThan(RING_V * 0.9)
    }
    expect(LANE_V).toBeGreaterThan(WALK_SPEED * 1.5)
  })

  it('burst into bolts, shot or walked into, once each', () => {
    const r = rig()
    // (Half-way between two of them)
    const at = { x: 0, z: 0, yaw: 0 }
    ringPoint(legs, 2.85 * round / 8, at)
    r.p.x = at.x
    r.p.z = at.z
    // Standing still he rides with them; walking against the ring he meets them all.
    r.go(10)
    expect(r.bolts).toEqual([])
    const v: [number, number] = [0, 0]
    for (let k = 0; k < 60 * 25; k++) {
      beltRun(hall, r.p.x, r.p.z, -1, v)
      r.step(v[0] / RING_V * WALK_SPEED, v[1] / RING_V * WALK_SPEED)
    }
    expect(r.bolts.length).toBeGreaterThanOrEqual(12)
    const n = r.bolts.length
    r.go(5)
    expect(r.bolts.length).toBe(n)
  })
})

describe('the podium and the easy way', () => {
  const t = map.terrain!
  const way = map.doors.find(d => d.to === BELT_HALL.room)!
  const out = map.doors.find(d => d.from === BELT_HALL.room)!
  const [px, pz] = [cellCenter(way.i), BELT_HALL.z0 * CELL + 0.7]
  const eye = floorAt(createNav(map), px, pz) + 1.36
  /** How far left (+) or right (−) of straight ahead a cell lies for one coming in (rad). */
  const side = (i: number, j: number): number => Math.atan2(cellCenter(i) - px, cellCenter(j) - pz)

  it('the door leads onto a low podium, no step of it higher than a stride', () => {
    expect(eye - 1.36).toBeCloseTo(2 * BELT_PODIUM)
    expect(BELT_PODIUM).toBeLessThanOrEqual(STEP_UP)
    // From its lower step the block beside the lane is a wall: nobody is on the ring before he has shot the lamp.
    expect(BELT_BLOCK - BELT_PODIUM).toBeGreaterThan(STEP_UP)
  })

  it('from there he sees the ladder and who stands on the deck, the belts to his left, the easy way to his right', () => {
    const l = t.ladders.find(q => map.room[q.j * map.w + q.i] === BELT_HALL.room)!
    expect(Math.abs(side(l.i, l.j))).toBeLessThan(0.45)
    // The first machine up there: more than half of it over the deck's edge, and not behind the ladder
    const edge = BELT_DECK[1] * CELL - pz
    const near = map.sideCast![BELT_HALL.room]!.filter(c => c.aloft).sort((a, b) => a.j - b.j)[0]!
    const hidden = eye + (BELT_DECK_Y - eye) * (cellCenter(near.j) - pz) / edge - BELT_DECK_Y
    expect(hidden).toBeLessThan(0.6)
    expect(near.i).not.toBe(l.i)
    // The lamp and the lane in: left of the middle, the easy way right of it (facing +z, +x is his left)
    expect(Math.atan2(LX - px, LZ - pz)).toBeGreaterThan(0.2)
    expect(Math.atan2(IX - px, cellCenter(IN.j1) - pz)).toBeGreaterThan(0.2)
    expect(side(BELT_WALK[0], BELT_WALK[1])).toBeLessThan(-0.2)
  })

  it('the trail takes the easy way: no belt, no climb, and on foot he gets through', () => {
    const nav = createNav(map)
    const path = findPath(nav, px, pz, cellCenter(out.i), cellCenter(out.j))!
    expect(path.length).toBeGreaterThan(0)
    for (const [x, z] of path as Array<[number, number]>) {
      const k = Math.floor(z / CELL) * map.w + Math.floor(x / CELL)
      expect(t.belt![k]).toBe(0)
      expect(t.floor[k]).toBeLessThan(BELT_BLOCK)
      if (map.room[k] === BELT_HALL.room) expect(Math.floor(x / CELL)).toBeLessThan(BELT_DECK[0] + 2)
    }
    const r = rig()
    Object.assign(r.p, { x: px, z: pz })
    for (const [x, z] of [[36 * CELL, cellCenter(BELT_DECK[1])], [36 * CELL, cellCenter(BELT_HALL.z0 + BELT_HALL.h - 1)], [cellCenter(out.i), cellCenter(out.j)]] as const) {
      const there = (): boolean => Math.hypot(r.p.x - x, r.p.z - z) < 0.4
      for (let s = 0; s < 20 && !there(); s += DT) {
        const d = Math.hypot(x - r.p.x, z - r.p.z)
        r.step((x - r.p.x) / d * WALK_SPEED, (z - r.p.z) / d * WALK_SPEED)
        r.p.y = floorAt(r.nav, r.p.x, r.p.z)
      }
      expect(there()).toBe(true)
    }
    // Not a word about the lamp, no marker on it, and the belts stand as they were
    expect(r.said).toEqual([])
    expect(r.f.call()).toBeNull()
    expect(r.f.wayOf()).toBe(1)
  })

  it('the lamp is no matter of his while he looks round on the podium', () => {
    for (const [i, j] of [[37, 9], [38, 9], [39, 9], [39, 10], [38, 11]] as const) {
      const r = rig()
      const y = t.floor[j * map.w + i]!
      expect(y).toBeGreaterThan(0)
      Object.assign(r.p, { x: cellCenter(i), z: cellCenter(j), y })
      r.go(TURN_AFTER + 1)
      expect(r.said, `${i},${j}`).toEqual([])
      expect(r.f.call()).toBeNull()
      expect(r.f.wayOf()).toBe(1)
    }
  })

  it('has two green drones and a violet one on it, plain ones, who hold no door', async () => {
    const all = (await spawnTutorial(map, createNav(map), planWalkthrough(map), 1)).filter(e => e.room === BELT_HALL.room)
    const mine = all.filter(e => e.strip)
    expect(mine.map(e => (e.burst ? 'violet' : e.repair ? 'green' : e.kind)).sort()).toEqual(['green', 'green', 'violet'])
    for (const e of mine) {
      expect(e.champion).toBeFalsy()
      expect(e.optional && e.hold && !e.offstage).toBe(true)
      expect(e.leash![2]).toBeLessThan(BELT_DECK[0] * CELL)
    }
    // Each way wakes its own: the deck's sleep on while he is down here, and the other way round
    const r = rig()
    r.enemies.push(...all)
    Object.assign(r.p, { x: px, z: pz, y: 2 * BELT_PODIUM })
    r.go(1)
    expect(all.every(e => e.hold || e.lampCue)).toBe(true)
    Object.assign(r.p, { x: cellCenter(36), z: cellCenter(BELT_WALK[1]) - CELL, y: 0 })
    r.step()
    expect(mine.some(e => e.hold)).toBe(false)
    expect(all.filter(e => e.aloft).every(e => e.hold)).toBe(true)
    expect(all.filter(e => e.lampCue).every(e => e.offstage)).toBe(true)
  })
})

describe('the deck beside the belts', () => {
  const [i0, j0, i1, j1] = BELT_DECK
  it('has a Shield Trooper, a Gear Roller and a Shade on it, and a ladder up', () => {
    const cast = map.sideCast![BELT_HALL.room]!.filter(c => c.aloft)
    expect(cast.map(c => c.kind).sort()).toEqual(['roller', 'shade', 'trooper'])
    const t = map.terrain!
    for (const c of cast) {
      expect(c.aloft).toBe(true)
      expect(c.i >= i0 && c.i <= i1 && c.j >= j0 && c.j <= j1).toBe(true)
      expect(t.floor[c.j * map.w + c.i]).toBeCloseTo(BELT_DECK_Y)
    }
    expect(t.ladders.some(l => map.room[l.j * map.w + l.i] === BELT_HALL.room)).toBe(true)
  })

  it('is too high to step up to from the belts or the easy way, and comes down past them', () => {
    const nav = createNav(map)
    // (Its own sides are the wall: nobody gets up it from the floor, on either side)
    expect(BELT_DECK_Y).toBeGreaterThan(STEP_UP + BELT_BLOCK)
    // Off its south end onto the landing the lane out leads to, and on to the door.
    const out: [number, number] = [0, 0]
    let [x, z, y] = [cellCenter(37), cellCenter(j1), BELT_DECK_Y]
    for (let k = 0; k < 200; k++) {
      moveBody(nav, x, z, y, 0, 0.05, PLAYER_R, out)
      ;[x, z] = out
      y = Math.min(y, floorAt(nav, x, z, y))
    }
    expect(y).toBe(0)
    expect(z).toBeGreaterThan((j1 + 1) * CELL)
    const way = map.doors.find(d => d.from === BELT_HALL.room)!
    expect(way.i).toBe(36)
    for (let k = 0; k < 800 && z < cellCenter(way.j); k++) { moveBody(nav, x, z, y, Math.abs(cellCenter(way.i) - x) > 0.1 ? -0.05 : 0, x < cellCenter(way.i) + 0.2 ? 0.05 : 0, PLAYER_R, out); [x, z] = out }
    expect(z).toBeGreaterThanOrEqual(cellCenter(way.j))
  })

  it('has two heal capsules behind its three machines, before the way down', () => {
    const last = Math.max(...map.sideCast![BELT_HALL.room]!.filter(c => c.aloft).map(c => c.j))
    const heal = map.terrain!.rewards!.filter(q => q.room === BELT_HALL.room && q.kind === 'hp' && q.y === BELT_DECK_Y)
    expect(heal).toHaveLength(2)
    for (const q of heal) {
      const [i, j] = [Math.floor(q.x / CELL), Math.floor(q.z / CELL)]
      expect(i >= i0 && i <= i1 && j > last && j <= j1).toBe(true)
    }
  })

  it('sleeps until Flux is up there', () => {
    const r = rig()
    const e = { aloft: true, hold: true, room: BELT_HALL.room, floor: BELT_DECK_Y, leash: [i0 * CELL, j0 * CELL, (i1 + 1) * CELL, (j1 + 1) * CELL] } as unknown as Enemy
    r.enemies.push(e)
    r.go(10, 0, 1)
    expect(e.hold).toBe(true)
    Object.assign(r.p, { x: cellCenter(37), z: cellCenter(j0) + 0.5, y: BELT_DECK_Y })
    r.step()
    expect(e.hold).toBe(false)
    // Up there no belt pulls at him.
    const m = { friction: 1, pushX: 0, pushZ: 0 }
    r.f.move(r.p, m)
    expect([m.pushX, m.pushZ]).toEqual([0, 0])
  })
})

describe('the four drones over the belts', () => {
  const cast = async () => (await spawnTutorial(map, createNav(map), planWalkthrough(map), 1)).filter(e => e.room === BELT_HALL.room && e.lampCue)

  it('are champions of four colours, held over the belts, and no door waits for them', async () => {
    const drones = await cast()
    expect(drones.map(e => (e.burst ? 'burst' : e.armored ? 'armored' : e.repair ? 'repair' : 'heli')).sort()).toEqual(['armored', 'burst', 'heli', 'repair'])
    for (const e of drones) {
      expect(e.champion).toBe(true)
      expect(e.offstage).toBe(true)
      expect(e.hold).toBeFalsy()
      expect(e.leash![0]).toBeGreaterThan(BELT_SKY[0] * CELL)
      expect(e.leash![3]).toBeLessThan((BELT_SKY[3] + 1) * CELL)
      // Neither the way in nor the way out lies under them
      expect(BELT_SKY[1]).toBeGreaterThan(BELT_HALL.z0 + 1)
      expect(BELT_SKY[3]).toBeLessThan(BELT_HALL.z0 + BELT_HALL.h - 2)
    }
    expect(planWalkthrough(map).gates.find(g => g.room === BELT_HALL.room)!.steps).toEqual(['belts'])
  })

  it('come in once he has ridden in, not while he looks for the lamp, and never for one who takes the deck', async () => {
    const r = rig()
    const drones = await cast()
    r.enemies.push(...drones)
    r.go(2)
    r.shoot()
    r.go(1)
    expect(drones.every(e => e.offstage)).toBe(true)
    r.go(4, 0, WALK_SPEED, () => r.p.z > hall.ring.j0 * CELL + 0.5)
    r.go(0.1)
    expect(drones.some(e => e.offstage)).toBe(false)
    // Resumed with the lamp solved and him past it: they are there
    const again = await cast()
    const q = rig()
    q.f.restore(r.f.save())
    q.enemies.push(...again)
    Object.assign(q.p, { x: OX, z: cellCenter(OUT.j0) })
    q.go(0.1)
    expect(again.some(e => e.offstage)).toBe(false)
    const over = await cast()
    const d = rig()
    d.enemies.push(...over)
    d.shoot()
    Object.assign(d.p, { x: cellCenter(37), z: cellCenter(BELT_HALL.z0 + BELT_HALL.h - 1) })
    d.go(0.5)
    expect(over.every(e => e.offstage)).toBe(true)
  })

  it('do not take the aim off the lamp: under the crosshair it comes first, turned away it does not', () => {
    const r = rig()
    const [dx, dy, dz] = [LX - START.x, r.f.lampY() - 1.36, LZ - START.z]
    const n = Math.hypot(dx, dy, dz)
    expect(r.f.aimFirst(START.x, 1.36, START.z, dx / n, dy / n, dz / n, 0.3)).toMatchObject({ x: LX, z: LZ })
    expect(r.f.aimFirst(START.x, 1.36, START.z, 1, 0, 0, 0.3)).toBeNull()
    // Up on the deck it is out of the question
    expect(r.f.aimFirst(cellCenter(37), BELT_DECK_Y + 1.36, cellCenter(13), dx / n, dy / n, dz / n, 0.3)).toBeNull()
  })
})

describe('the hall\'s models', () => {
  it('has parcels on every block beside the belts, each stack on its own block', () => {
    const at = [{ x: 0, z: 0 }, { x: 6, z: 0 }, { x: 0, z: 6 }, { x: 6, z: 6 }, { x: 12, z: 0 }]
    for (const [n, p] of at.entries()) {
      const g = buildParcelStacks(at.slice(0, n + 1).map(q => ({ ...q, y: BELT_BLOCK }))).children[0] as Mesh
      const v = g.geometry.attributes.position!
      for (let k = 0; k < v.count; k++) {
        const q = at.find(a => Math.abs(v.getX(k) - a.x) < CELL / 2 && Math.abs(v.getZ(k) - a.z) < CELL / 2)
        expect(q, `stack ${n}`).toBeDefined()
        expect(v.getY(k)).toBeGreaterThan(BELT_BLOCK - 0.05)
        // Low enough to see (and shoot) the lamp over them.
        expect(v.getY(k)).toBeLessThan(BELT_BLOCK + 1.4)
      }
      void p
    }
  })

  it('have no two faces in one plane', () => {
    const geos = (g: Group) => { const out: Mesh['geometry'][] = []; g.updateMatrixWorld(true); g.traverse(o => { const m = o as Mesh; if (m.isMesh && m.renderOrder !== -1 && !(m.material as { transparent?: boolean }).transparent) out.push(m.geometry.clone().applyMatrix4(m.matrixWorld)) }); return out }
    expect(coplanarOverlaps(geos(buildBeltLamp().root))).toBe(0)
    expect(coplanarOverlaps(geos(buildBeltRider().root))).toBe(0)
    expect(coplanarOverlaps(geos(buildParcelStacks([{ x: 0, y: 0, z: 0 }, { x: 3, y: 0, z: 0 }])))).toBe(0)
  })

  it('the pup leads along the easy way, past the deck and off the belts', () => {
    const plan = planWalkthrough(map)
    const { pts } = buildGuideRoute(map, plan.path)!
    for (let k = 1; k < pts.length; k++) {
      const [a, b] = [pts[k - 1]!, pts[k]!]
      if (a.leap) continue
      for (let u = 0; u <= 1; u += 0.02) {
        const [i, j] = [Math.floor((a.x + (b.x - a.x) * u) / CELL), Math.floor((a.z + (b.z - a.z) * u) / CELL)]
        if (map.room[j * map.w + i] !== BELT_HALL.room) continue
        expect(map.terrain!.floor[j * map.w + i], `${i},${j}`).toBeLessThan(1)
        expect(map.terrain!.belt![j * map.w + i], `${i},${j}`).toBe(0)
      }
    }
  })
})
