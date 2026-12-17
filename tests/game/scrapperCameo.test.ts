// @vitest-environment jsdom
// #224: the Scrapper in the Shield hall — there from the start by the way
// out, it smashes its supply crates once Flux is in (40 bolts, a health and a
// power capsule), turns to Flux after two seconds, looks and scratches its
// head for a second and a half, then leaps over the wall by the way out and
// comes down out of sight in the next room, gone as it lands. Pure scenery.

import { describe, expect, it, vi } from 'vitest'
import { Group, Scene } from 'three'

// The real rigs bake canvas textures jsdom cannot draw: a bare stand-in.
vi.mock('@/game/models/bosses', () => ({
  buildBossRig: () => ({ root: new Group(), material: { dispose: () => {} }, glowMaterial: { dispose: () => {} }, bones: {}, rest: {} }),
  poseBoss: () => {}
}))
// The blob shadow paints a canvas gradient jsdom cannot draw.
vi.mock('@/game/fx/markers', async (orig) => {
  const { Mesh, BufferGeometry, MeshBasicMaterial } = await import('three')
  return { ...(await orig<object>()), makeBlobShadow: () => new Mesh(new BufferGeometry(), new MeshBasicMaterial()) }
})
vi.mock('@/game/models/kit', async (orig) => ({ ...(await orig<object>()), pose: () => {} }))

const { ScrapperCameo, cameoLayout, CAMEO_LOOK_AT, CAMEO_LOOK_FOR, CAMEO_CROUCH, CAMEO_LEAP, CAMEO_CRATES, CAMEO_BOLT_V } = await import('@/game/sim/scrapperCameo')
const { generateWakeUpCall } = await import('@/game/world/stages/tutorial')
const { createNav, isSolidAt, hasLineOfSight } = await import('@/game/world/nav')
const { CELL, WALL_H } = await import('@/game/world/levelGen')
const { planWalkthrough } = await import('@/game/sim/walkthrough')
const { wayOut, hiddenLanding } = await import('@/game/sim/tutorialLife')

const map = generateWakeUpCall(1)
const nav = createNav(map)
const plan = planWalkthrough(map)
const room = plan.path[3]!
const r = map.rooms[room]!
const roomOf = (x: number, z: number) => map.room[Math.floor(z / CELL) * map.w + Math.floor(x / CELL)]
const cx = (r.x0 + r.w / 2) * CELL
const cz = (r.z0 + r.h / 2) * CELL
const exit = wayOut(map, plan.path, 3)!
const [nx, nz] = Math.abs(cx - exit[0]) > Math.abs(cz - exit[1]) ? [Math.sign(cx - exit[0]), 0] : [0, Math.sign(cz - exit[1])]
const next = plan.path[4]!
const eye: [number, number] = [exit[0] + nx * CELL, exit[1] + nz * CELL]
const land = (ax: number, az: number) => hiddenLanding(map, nav, next, eye, ax, az)
const solid = (x: number, z: number) => isSolidAt(nav, x, z)
const make = (h: ConstructorParameters<typeof ScrapperCameo>[0]) => new ScrapperCameo(h, exit, nx, nz, cx, cz, land, solid, WALL_H)

describe('#224: where the Scrapper stands in the Shield hall', () => {
  const L = cameoLayout(exit, nx, nz, cx, cz)
  it('it and its crates stand on the hall\'s open floor, clear of the way from door to door', () => {
    for (const [x, z] of [L.boss, ...L.crates]) {
      expect(roomOf(x, z)).toBe(room)
      expect(isSolidAt(nav, x, z)).toBe(false)
    }
    // Off to the side of the way out, not in its mouth.
    expect(Math.hypot(L.boss[0] - exit[0], L.boss[1] - exit[1])).toBeGreaterThan(3)
    expect(L.crates).toHaveLength(CAMEO_CRATES)
  })
  it('it comes down in the next room (the Crossing hall), on open floor no one in the Shield hall\'s way out can see', () => {
    const [x, z] = land(L.aim[0], L.aim[1])
    expect(roomOf(x, z)).toBe(next)
    expect(isSolidAt(nav, x, z)).toBe(false)
    expect(hasLineOfSight(nav, eye[0], eye[1], x, z)).toBe(false)
    // Beyond the way out's wall (the room is on the +n side of it).
    expect((x - exit[0]) * nx + (z - exit[1]) * nz).toBeLessThan(0)
  })
})

describe('#224: its moment', () => {
  const host = () => {
    const calls = { bolts: 0, hp: 0, we: 0, said: [] as string[], sfx: [] as string[] }
    const scene = new Scene()
    const h = {
      scene,
      fx: { emit: () => {}, sparks: () => {}, orbBurst: () => {}, riseRing: () => {} } as never,
      sfx: (n: string) => { calls.sfx.push(n) },
      shake: () => {},
      say: (l: string) => { calls.said.push(l) },
      spawnPickup: (k: string, v: number) => { if (k === 'bolt') calls.bolts += v; if (k === 'hp') calls.hp++; if (k === 'we') calls.we++ }
    }
    return { h, calls, scene }
  }
  const STEP = 1 / 60

  it('stands by its crates, untouched, until Flux is in', () => {
    const { h, calls, scene } = host()
    const c = make(h)
    for (let i = 0; i < 600; i++) c.update(STEP, cx, cz)
    expect(c.done).toBe(false)
    expect(calls.bolts + calls.hp + calls.we).toBe(0)
    expect(scene.children[0]!.position.y).toBe(0)
    c.dispose()
  })

  it('smashes every crate before it turns (40 bolts, a health and a power capsule), looks at Flux, leaps the wall, and is gone as it lands behind it', () => {
    const { h, calls, scene } = host()
    const c = make(h)
    expect(scene.children.length).toBeGreaterThan(0)
    const root = scene.children[0]!
    c.start()
    let t = 0
    const run = (until: number) => { while (t < until) { c.update(STEP, cx, cz); t += STEP } }
    run(CAMEO_LOOK_AT - 0.01)
    expect(calls.bolts).toBe(40)
    expect(calls.bolts % CAMEO_BOLT_V).toBe(0)
    expect(calls.hp).toBe(1)
    expect(calls.we).toBe(1)
    expect(calls.said).toEqual([])
    // Turned to Flux (in the room's middle) and saying its line.
    run(CAMEO_LOOK_AT + 0.6)
    const toFlux = Math.atan2(cx - root.position.x, cz - root.position.z)
    expect(Math.abs(Math.atan2(Math.sin(root.rotation.y - toFlux), Math.cos(root.rotation.y - toFlux)))).toBeLessThan(0.1)
    expect(calls.said).toEqual(['warn.stalk'])
    // Still on the floor until the leap.
    run(CAMEO_LOOK_AT + CAMEO_LOOK_FOR + CAMEO_CROUCH - 0.02)
    expect(root.position.y).toBe(0)
    expect(c.done).toBe(false)
    // Up over every wall under its arc (never through one), down past it.
    let last = { x: 0, y: 0, z: 0 }
    while (!c.done && t < 20) {
      c.update(STEP, cx, cz)
      t += STEP
      if (c.done) break
      last = { x: root.position.x, y: root.position.y, z: root.position.z }
      if (solid(last.x, last.z)) expect(last.y).toBeGreaterThan(WALL_H)
    }
    expect(c.done).toBe(true)
    expect(t).toBeLessThan(CAMEO_LOOK_AT + CAMEO_LOOK_FOR + CAMEO_CROUCH + CAMEO_LEAP + 0.05)
    // Gone at the floor of the next room, where it came down.
    expect(roomOf(last.x, last.z)).toBe(next)
    expect(last.y).toBeLessThan(1)
    expect(Math.hypot(last.x - c.landing[0], last.z - c.landing[1])).toBeLessThan(0.5)
    expect(calls.sfx).toContain('stomp')
    expect(scene.children).toHaveLength(0)
  })
})
