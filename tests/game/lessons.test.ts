// The scene lessons (src/game/sim/lessons.ts): the charge drone after the
// first beam-in, the crate in the second room once it is quiet, and the row
// of sleeping drones for the special weapon. Driven on a real tutorial map
// with a fake mission around it, so the rules — when each lesson starts,
// what counts as learned, what a wrong try does — are pinned without a GPU.
// (In the tutorial the walkthrough schedules the drone and the crate: see
// walkthrough.test.ts.)

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Group, Scene } from 'three'
import { generateMap, roomCenter, cellCenter, CELL, type MapData } from '@/game/world/levelGen'
import { generateClimb } from '@/game/world/climbGen'
import { generateStage } from '@/game/world/stages'
import { createNav, hasLineOfSight, isSolidAt, groundAt } from '@/game/world/nav'
import { profile } from '@/game/state/profile'
import { flushPersist } from '@/use/useGameState'
import { tutorialQuest } from '@/game/data/quests'
import type { Enemy, Shot } from '@/game/sim/world'
import type { Crate } from '@/game/sim/objectives'
import { hudEvents } from '@/game/state/hud'
import { QUICK_HITS_PER_CHARGE } from '@/game/sim/constants'

// The real rig bakes canvas textures jsdom cannot draw: a plain record is
// all the director needs from a drone.
vi.mock('@/game/sim/enemies', () => ({
  createEnemy: (kind: string, level: number, x: number, z: number, room: number) => ({
    id: Math.random(), kind, level, x, z, y: 1.5, room, hp: 40, maxHp: 40, state: 'idle', awake: false,
    boss: false, yaw: 0, def: { aimY: 0, hitR: 0.5 }
  })
}))

const { LessonDirector, lessonDone, roomAt, roomClear, droneRow, DRONE_STRAY } = await import('@/game/sim/lessons')
type Host = import('@/game/sim/lessons').LessonHost
type Tick = import('@/game/sim/lessons').LessonTick

const TUTORIAL = { seed: tutorialQuest().seed, rooms: tutorialQuest().rooms, boss: true }

const makeHost = (tutorial: boolean, climbSeed = -1) => {
  const map: MapData = climbSeed >= 0 ? generateClimb(climbSeed) : generateMap(TUTORIAL)
  const nav = createNav(map)
  const scene = new Scene()
  const crates: Crate[] = []
  const enemies: Enemy[] = []
  const noop = () => {}
  const host: Host = {
    time: 0, map, nav, scene,
    player: { x: map.start.x, z: map.start.z, yaw: map.start.yaw },
    enemies,
    fx: { sparks: noop, orbBurst: noop, flash: noop, riseRing: noop } as unknown as Host['fx'],
    shocks: { spawn: noop } as unknown as Host['shocks'],
    combat: { we: 0, maxWe: 28 },
    setup: { tutorial, enemyLevel: 1 },
    propParent: () => scene,
    sfx: noop,
    shake: noop,
    crates: () => crates,
    addCrate: (x, z) => {
      const c = { id: crates.length, x, z, kind: 'crate', mesh: { root: new Group(), body: null, glow: null }, hp: 12, broken: false, navIdx: 0, hitT: 0 } as Crate
      crates.push(c)
      return c
    },
    addEnemy: (e) => { enemies.push(e) },
    spawnPickup: noop,
    weaponCost: () => 2,
    weaponDamage: () => 15
  }
  return { host, map, crates, enemies }
}

/** Step the director for `secs` of game time. */
const run = (d: InstanceType<typeof LessonDirector>, h: Host, secs: number, over: Partial<Tick> = {}) => {
  const o: Tick = { playing: true, combat: false, controls: false, ...over }
  for (let t = 0; t < secs; t += 1 / 30) {
    h.time += 1 / 30
    d.update(1 / 30, o)
  }
}

const shotAt = (x: number, y: number, z: number, kind: Shot['kind']): Shot =>
  ({ x, y, z, radius: 0.1, kind } as Shot)

/** A room other than the start one, and a floor spot inside it. */
const otherRoom = (map: MapData) => {
  const start = roomAt(map, map.start.x, map.start.z)
  const room = map.rooms.find(r => r.id !== start && r.role !== 'boss')!
  const [cx, cz] = roomCenter(room)
  return { room, cx, cz }
}

beforeEach(() => {
  profile.tips = {}
  profile.hero.slots = ['', '']
})

// A learned lesson is saved through useGameState's debounced write: flush it
// before the next case's storage exists (tests/stubs/drainPersist.ts). This
// file never resets modules, so the static import is the instance in use.
afterEach(() => flushPersist())

describe('the charge lesson (first beam-in)', () => {
  /** A tutorial director with its drone up, the glyph already in. */
  const withDrone = () => {
    const h = makeHost(true)
    const d = new LessonDirector(h.host, { guided: true })
    d.placeTarget()
    run(d, h.host, 0.1, { controls: true })
    const buf = new Float32Array(9)
    d.anchors(buf)
    return { ...h, d, buf }
  }

  it('hovers a training drone in the start room, in sight of the pad', () => {
    const { host, map, d, buf } = withDrone()
    expect(d.droneUp).toBe(true)
    expect(d.view()?.id).toBe('charge')
    expect(d.anchors(buf)).toBe(1)
    const [x, , z] = buf
    expect(roomAt(map, x!, z!)).toBe(roomAt(map, map.start.x, map.start.z))
    expect(hasLineOfSight(host.nav, map.start.x, map.start.z, x!, z!)).toBe(true)
  })

  it('its glyph waits for the coach\'s move and look, then comes onto the drone', () => {
    const { host } = makeHost(true)
    const d = new LessonDirector(host, { guided: true })
    d.placeTarget()
    run(d, host, 3)
    expect(d.view()).toBeNull()
    // Waiting, it keeps the coach free: the thumbs' glyphs are what shows.
    expect(d.focus(host.player.x, host.player.z, host.player.yaw)).toBe(false)
    // …but a press on the drone is already a shot, not a look or a walk.
    expect(d.inSights(host.player.x, host.player.z, host.player.yaw)).toBe(true)
    run(d, host, 0.1, { controls: true })
    expect(d.view()?.id).toBe('charge')
    expect(d.focus(host.player.x, host.player.z, host.player.yaw)).toBe(true)
  })

  it('…or comes in anyway after a while', () => {
    const { host } = makeHost(true)
    const d = new LessonDirector(host, { guided: true })
    d.placeTarget()
    run(d, host, 8)
    expect(d.view()).toBeNull()
    run(d, host, 2.5)
    expect(d.view()?.id).toBe('charge')
  })

  it('a quick shot off the bubble brings the glyph in at once, shaking', () => {
    // Where the drone hovers (the placement is deterministic)…
    const { buf } = withDrone()
    // …shot at before its glyph came in.
    const { host } = makeHost(true)
    const d = new LessonDirector(host, { guided: true })
    d.placeTarget()
    run(d, host, 0.1)
    expect(d.view()).toBeNull()
    expect(d.shotHits(shotAt(buf[0]!, buf[1]!, buf[2]!, 'pellet'))).toBe('deflect')
    expect(d.view()).toMatchObject({ id: 'charge', nudge: 1, done: false })
  })

  it('turns quick shots away (a nudge each) and pops to a charged one', () => {
    const { host, d, buf } = withDrone()
    hudEvents.length = 0
    expect(d.shotHits(shotAt(buf[0]!, buf[1]!, buf[2]!, 'pellet'))).toBe('deflect')
    // Says why, in the weak spot's big amber wobble.
    expect(hudEvents).toContainEqual(expect.objectContaining({ t: 'kranck', key: 'combat.tooWeak' }))
    expect(d.shotHits(shotAt(buf[0]!, buf[1]!, buf[2]!, 'pellet'))).toBe('deflect')
    expect(d.view()?.nudge).toBe(2)
    expect(lessonDone('charge')).toBe(false)
    expect(d.shotHits(shotAt(buf[0]!, buf[1]!, buf[2]!, 'charge1'))).toBe('hit')
    expect(lessonDone('charge')).toBe(true)
    expect(d.droneUp).toBe(false)
    // The check stays a moment, then the lesson is gone for good.
    expect(d.view()?.done).toBe(true)
    run(d, host, 1.5)
    expect(d.view()).toBeNull()
  })

  it('wears through after QUICK_HITS_PER_CHARGE quick shots, the slow way (2026-12-14)', () => {
    const { d, buf } = withDrone()
    for (let k = 1; k < QUICK_HITS_PER_CHARGE; k++) expect(d.shotHits(shotAt(buf[0]!, buf[1]!, buf[2]!, 'pellet'))).toBe('deflect')
    expect(lessonDone('charge')).toBe(false)
    expect(d.shotHits(shotAt(buf[0]!, buf[1]!, buf[2]!, 'pellet'))).toBe('hit')
    expect(lessonDone('charge')).toBe(true)
    expect(QUICK_HITS_PER_CHARGE).toBeGreaterThanOrEqual(15)
    expect(QUICK_HITS_PER_CHARGE).toBeLessThanOrEqual(20)
  })

  it('a hold let go too soon at the drone shakes the glyph; away from it, nothing', () => {
    const { host, d } = withDrone()
    const p = host.player
    d.earlyRelease(p.x, p.z, p.yaw)
    expect(d.view()?.nudge).toBe(1)
    d.earlyRelease(p.x, p.z, p.yaw + Math.PI)
    expect(d.view()?.nudge).toBe(1)
  })

  it('a miss is a miss', () => {
    const { d } = withDrone()
    expect(d.shotHits(shotAt(-50, 1, -50, 'charge2'))).toBeNull()
  })

  it('only in the tutorial — and again in a replayed one, whatever the flag says', () => {
    const a = makeHost(false)
    const d = new LessonDirector(a.host)
    d.placeTarget()
    run(d, a.host, 0.2, { controls: true })
    expect(d.droneUp).toBe(false)
    expect(d.view()).toBeNull()
    profile.tips['lesson:charge'] = true
    const b = makeHost(true)
    const d2 = new LessonDirector(b.host, { guided: true })
    d2.placeTarget()
    run(d2, b.host, 0.2, { controls: true })
    expect(d2.view()?.id).toBe('charge')
  })

  it('its off-screen bubble belongs to the start room only', () => {
    const { host, map, d } = withDrone()
    expect(d.inRoom(host.player.x, host.player.z)).toBe(true)
    const { cx, cz } = otherRoom(map)
    expect(d.inRoom(cx, cz)).toBe(false)
    // A corridor is no room at all.
    const door = map.doors[0]!
    expect(d.inRoom((door.i + 0.5) * 3, (door.j + 0.5) * 3)).toBe(false)
  })
})

describe('the crate lesson (second room, once quiet)', () => {
  beforeEach(() => { profile.tips = { 'lesson:charge': true } })

  it('waits for the room to be cleared, then lights a crate there', () => {
    const { host, map, enemies } = makeHost(false)
    const d = new LessonDirector(host)
    run(d, host, 0.1) // the pad: room one
    const { room, cx, cz } = otherRoom(map)
    const guard = { room: room.id, state: 'engage', boss: false } as Enemy
    enemies.push(guard)
    host.player.x = cx
    host.player.z = cz
    run(d, host, 2, { playing: true, combat: true })
    expect(d.view()).toBeNull()
    guard.state = 'dead'
    run(d, host, 0.5)
    expect(d.view()).toBeNull() // settling
    run(d, host, 1)
    expect(d.view()?.id).toBe('crate')
    expect(d.lessonRoom).toBe(room.id)
  })

  it('uses a crate of that room, or brings one in where there is none', () => {
    const { host, map, crates } = makeHost(false)
    const d = new LessonDirector(host)
    run(d, host, 0.1)
    const { room, cx, cz } = otherRoom(map)
    host.player.x = cx
    host.player.z = cz
    run(d, host, 1.5)
    expect(crates).toHaveLength(1)
    const c = crates[0]!
    expect(roomAt(map, c.x, c.z)).toBe(room.id)
    expect(isSolidAt(host.nav, c.x, c.z)).toBe(false)
    const buf = new Float32Array(9)
    expect(d.anchors(buf)).toBe(1)
    expect(buf[0]).toBeCloseTo(c.x)
    // A quick shot off it nudges, and so does a hold let go too soon at it;
    // breaking it (a charge) is learning it.
    d.crateDeflected(c)
    expect(d.view()?.nudge).toBe(1)
    host.player.yaw = Math.atan2(-(c.x - cx), -(c.z - cz))
    d.earlyRelease(cx, cz, host.player.yaw)
    expect(d.view()?.nudge).toBe(2)
    c.broken = true
    run(d, host, 0.1)
    expect(lessonDone('crate')).toBe(true)
    expect(d.crateBroken).toBe(true)
    expect(d.view()?.done).toBe(true)
  })

  it('in the tutorial it waits for the walkthrough, which names the room', () => {
    const { host, map, crates } = makeHost(true)
    const d = new LessonDirector(host, { guided: true })
    run(d, host, 0.1)
    const { room, cx, cz } = otherRoom(map)
    host.player.x = cx
    host.player.z = cz
    run(d, host, 3)
    expect(d.view()).toBeNull()
    expect(crates).toHaveLength(0)
    expect(d.startCrate(room.id)).toBe(true)
    expect(d.view()?.id).toBe('crate')
    expect(d.inRoom(cx, cz)).toBe(true)
    expect(d.crateBroken).toBe(false)
    crates[0]!.broken = true
    run(d, host, 0.1)
    expect(d.crateBroken).toBe(true)
  })

  it('in the tutorial a crate broken before the lesson lit counts (no second crate beamed in)', () => {
    const { host, map, crates } = makeHost(true)
    const d = new LessonDirector(host, { guided: true })
    run(d, host, 0.1)
    const { room, cx, cz } = otherRoom(map)
    host.player.x = cx
    host.player.z = cz
    // A charged shot broke the room's crate on the way in.
    crates.push({ kind: 'crate', x: cx, y: 0, z: cz, broken: true } as unknown as (typeof crates)[number])
    expect(d.startCrate(room.id)).toBe(true)
    run(d, host, 0.1)
    expect(d.crateBroken).toBe(true)
    expect(crates.filter(c => !c.broken)).toHaveLength(0)
  })

  it('in the tutorial the crate brought in lands in front of the way out', () => {
    const { host, map, crates } = makeHost(true)
    const d = new LessonDirector(host, { guided: true })
    run(d, host, 0.1)
    const { room, cx, cz } = otherRoom(map)
    host.player.x = cx
    host.player.z = cz
    // A door of the room other than the one leading in: its way out.
    const exit = map.doors.findIndex(dr => dr.from === room.id)
    expect(exit).toBeGreaterThanOrEqual(0)
    expect(d.startCrate(room.id, exit)).toBe(true)
    expect(crates).toHaveLength(1)
    const c = crates[0]!
    const dr = map.doors[exit]!
    expect(roomAt(map, c.x, c.z)).toBe(room.id)
    // A few metres from the exit's mouth (the room's floor cell nearest the
    // door), and nearer the door than the room's middle is.
    let mouth = [0, 0]
    let best = Infinity
    for (const [i, j] of room.spots) {
      const l = Math.hypot(cellCenter(i) - cellCenter(dr.i), cellCenter(j) - cellCenter(dr.j))
      if (l < best) { best = l; mouth = [cellCenter(i), cellCenter(j)] }
    }
    expect(Math.hypot(c.x - mouth[0]!, c.z - mouth[1]!)).toBeLessThan(3)
    const toDoor = Math.hypot(c.x - cellCenter(dr.i), c.z - cellCenter(dr.j))
    expect(toDoor).toBeLessThan(Math.hypot(cx - cellCenter(dr.i), cz - cellCenter(dr.j)))
  })

  it('in the tutorial it is taught again, even to a player who learned it before', () => {
    profile.tips['lesson:crate'] = true
    const { host, map } = makeHost(true)
    const d = new LessonDirector(host, { guided: true })
    const { room, cx, cz } = otherRoom(map)
    host.player.x = cx
    host.player.z = cz
    run(d, host, 0.1)
    expect(d.startCrate(room.id)).toBe(true)
    expect(d.view()?.id).toBe('crate')
  })
})

describe('the special-weapon lesson (sleeping drones)', () => {
  beforeEach(() => {
    profile.tips = { 'lesson:charge': true, 'lesson:crate': true }
    profile.hero.slots = ['scrapBurst', '']
  })

  /** Into a quiet room, where the mission teaches the weapon (`teachWeapon`:
   *  the room behind the boss it was copied from). */
  const intoQuietRoom = (teach = true) => {
    const h = makeHost(false)
    const d = new LessonDirector(h.host)
    run(d, h.host, 0.1)
    const { room, cx, cz } = otherRoom(h.map)
    h.host.player.x = cx
    h.host.player.z = cz
    run(d, h.host, 1.5)
    const taught = teach ? d.teachWeapon(room.id, 'scrapBurst') : false
    return { ...h, d, room, taught }
  }

  it('never starts by itself — not in a quiet room, not in the landing room (only the room behind the boss teaches)', () => {
    // An owned, slotted weapon never taught: walking about starts nothing.
    const { d, host, enemies } = intoQuietRoom(false)
    run(d, host, 5)
    expect(d.view()).toBeNull()
    expect(enemies).toHaveLength(0)
    const start = makeHost(false)
    const s = new LessonDirector(start.host)
    run(s, start.host, 5)
    expect(s.view()).toBeNull()
    expect(start.enemies).toHaveLength(0)
  })

  it('beams in three sleeping drones, one spread-angle apart, with energy to spare', () => {
    const { d, host, enemies, taught } = intoQuietRoom()
    expect(taught).toBe(true)
    expect(d.view()?.id).toBe('weapon')
    expect(d.view()?.slot).toBe(1)
    expect(enemies).toHaveLength(3)
    expect(enemies.every(e => e.hold && e.hp <= 15)).toBe(true)
    expect(host.combat.we).toBeGreaterThanOrEqual(6)
    const p = host.player
    // Bearings relative to the middle drone (wrapped: the fan may straddle ±π).
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
    const raw = enemies.map(e => Math.atan2(e.x - p.x, e.z - p.z))
    const bearings = raw.map(a => wrap(a - raw[1]!)).sort((a, b) => a - b)
    expect(bearings[1]! - bearings[0]!).toBeCloseTo(0.21, 2)
    expect(bearings[2]! - bearings[1]!).toBeCloseTo(0.21, 2)
  })

  it('is learned by using the weapon on them', () => {
    const { d, host, enemies } = intoQuietRoom()
    // While it runs the mission keeps the Weapon Energy full (#125).
    expect(d.weaponLive).toBe(true)
    d.weaponFired()
    for (const e of enemies) e.state = 'dead'
    run(d, host, 0.1)
    expect(d.weaponLearned).toBe('scrapBurst')
    expect(d.weaponLive).toBe(false)
  })

  it('shot down with the buster is not learned: the drones come back in a beat', () => {
    const { d, host, enemies } = intoQuietRoom()
    for (const e of enemies) e.state = 'dead'
    run(d, host, 0.1)
    expect(d.weaponLearned).toBeNull()
    run(d, host, 2)
    expect(d.view()?.id).toBe('weapon')
    expect(enemies.filter(e => e.state !== 'dead')).toHaveLength(3)
  })

  // Playtest 2026-10-20 (Blaze, the room behind the boss): the lesson began
  // on the threshold, put a drone back through the open doorway, the door
  // shut behind Flux and the beam-out pedestal stayed dark for good.
  it('a drone that ends up outside the lesson room is beamed back in front of Flux, asleep', () => {
    const { d, host, enemies, room, map } = intoQuietRoom()
    const stray = enemies[1]!
    const away = map.rooms.find(r => r.id !== room.id)!
    const [ax, az] = roomCenter(away)
    Object.assign(stray, { x: ax, z: az, awake: true, hold: false, state: 'engage' })
    run(d, host, DRONE_STRAY + 0.2)
    expect(roomAt(map, stray.x, stray.z)).toBe(room.id)
    expect(stray.hold).toBe(true)
    expect(stray.state).toBe('idle')
    expect(hasLineOfSight(host.nav, host.player.x, host.player.z, stray.x, stray.z)).toBe(true)
    // ...and the lesson still finishes on it.
    d.weaponFired()
    for (const e of enemies) e.state = 'dead'
    run(d, host, 0.1)
    expect(d.weaponLearned).toBe('scrapBurst')
  })

  it('a stray drone with no spot to come back to is no longer waited on', () => {
    const { d, host, enemies, room, map } = intoQuietRoom()
    const stray = enemies[0]!
    const away = map.rooms.find(r => r.id !== room.id)!
    const [ax, az] = roomCenter(away)
    stray.x = ax
    stray.z = az
    // Flux out of the room: no row can be placed in it from where he stands.
    host.player.x = ax
    host.player.z = az
    d.weaponFired()
    enemies[1]!.state = 'dead'
    enemies[2]!.state = 'dead'
    run(d, host, DRONE_STRAY + 0.2)
    expect(stray.state).not.toBe('dead')
    expect(d.weaponLearned).toBe('scrapBurst')
  })

  it('the taught lesson retries when no row fits for a beat, instead of stopping for good', () => {
    const { d, host, enemies } = intoQuietRoom()
    for (const e of enemies) e.state = 'dead'
    run(d, host, 0.1)
    // Nothing fits for now (every cell solid).
    const nav = host.nav
    const realSolid = nav.solid.slice()
    nav.solid.fill(1)
    run(d, host, 2)
    expect(d.weaponLive).toBe(false)
    nav.solid.set(realSolid)
    run(d, host, 2)
    expect(d.weaponLive).toBe(true)
  })

  it('never without a slotted weapon', () => {
    profile.hero.slots = ['', '']
    const { d, enemies, taught } = intoQuietRoom()
    expect(taught).toBe(false)
    expect(d.view()).toBeNull()
    expect(enemies).toHaveLength(0)
  })

  it('on a terrain map (the climb) the drones hover over Flux\'s own floor, never a pit or another level', () => {
    let rows = 0
    for (const seed of [1, 2, 3, 4242, 99999]) {
      const probe = generateClimb(seed)
      for (const cp of probe.terrain!.checkpoints) {
        if (probe.rooms[cp.room]!.role === 'start') continue
        const h = makeHost(false, seed)
        const d = new LessonDirector(h.host)
        run(d, h.host, 0.1)
        Object.assign(h.host.player, { x: cp.x, z: cp.z, yaw: cp.yaw, y: cp.y })
        run(d, h.host, 1.5)
        d.teachWeapon(cp.room, 'scrapBurst')
        if (!h.enemies.length) continue
        rows++
        expect(h.enemies).toHaveLength(3)
        for (const e of h.enemies) {
          const f = groundAt(h.map, e.x, e.z)
          expect(Math.abs(f - cp.y), `seed ${seed} cp ${cp.room}`).toBeLessThanOrEqual(0.6)
          expect(e.floor).toBe(f)
          expect(e.hover).toEqual([f, f])
        }
      }
    }
    // Enough ledges fit a row that the rule is exercised, not just avoided.
    expect(rows).toBeGreaterThan(3)
  })
})

describe('the Repair Gel lesson', () => {
  const hurt = { hp01: 0.25, tanks: 1 }

  it('the walkthrough lights it: the subject is the HUD button, so it has the eyes wherever they look', () => {
    const h = makeHost(true)
    const d = new LessonDirector(h.host, { guided: true })
    expect(d.startGel()).toBe(true)
    run(d, h.host, 0.5, hurt)
    expect(d.view()?.id).toBe('gel')
    expect(d.gelLive).toBe(true)
    expect(d.active).toBe(true)
    // Any direction: the coach keeps to survival and the thumbs meanwhile.
    for (const yaw of [0, 1.5, 3, 4.5]) expect(d.focus(h.host.player.x, h.host.player.z, yaw)).toBe(true)
    // No world point to pin to; no press means "fire" because of it.
    expect(d.anchors(new Float32Array(9))).toBe(0)
    expect(d.inSights(h.host.player.x, h.host.player.z, 0)).toBe(false)
    expect(d.inRoom(h.host.player.x, h.host.player.z)).toBe(false)
  })

  it('using a gel pops the check and learns it for good', () => {
    const h = makeHost(true)
    const d = new LessonDirector(h.host, { guided: true })
    d.startGel()
    run(d, h.host, 0.5, hurt)
    expect(d.gelEnded).toBe(false)
    d.gelUsed()
    expect(d.view()).toMatchObject({ id: 'gel', done: true })
    expect(d.gelEnded).toBe(true)
    expect(lessonDone('gel')).toBe(true)
    run(d, h.host, 1.5, { hp01: 1, tanks: 0 })
    expect(d.view()).toBeNull()
  })

  it('in the tutorial, health back some other way changes nothing: its door waits for a gel used', () => {
    const h = makeHost(true)
    const d = new LessonDirector(h.host, { guided: true })
    d.startGel()
    run(d, h.host, 0.5, hurt)
    run(d, h.host, 5, { hp01: 1, tanks: 1 })
    expect(d.view()?.id).toBe('gel')
    expect(d.gelLive).toBe(true)
    expect(d.gelEnded).toBe(false)
    d.gelUsed()
    expect(d.gelEnded).toBe(true)
    expect(lessonDone('gel')).toBe(true)
  })

  it('elsewhere, health back some other way: it steps aside unlearned', () => {
    const h = makeHost(false)
    const d = new LessonDirector(h.host)
    d.startGel()
    run(d, h.host, 0.5, hurt)
    run(d, h.host, 0.1, { hp01: 1, tanks: 1 })
    expect(d.view()).toBeNull()
    expect(d.gelEnded).toBe(true)
    expect(lessonDone('gel')).toBe(false)
  })

  it('never shoulders another lesson aside', () => {
    const h = makeHost(true)
    const d = new LessonDirector(h.host, { guided: true })
    d.placeTarget()
    run(d, h.host, 0.1, { controls: true })
    expect(d.view()?.id).toBe('charge')
    expect(d.startGel()).toBe(false)
    expect(d.view()?.id).toBe('charge')
  })

  it('is never shouldered aside either: a training drone still up does not take the stage from it', () => {
    const h = makeHost(true)
    const d = new LessonDirector(h.host, { guided: true })
    // The charge room's drone is still hovering (its door was passed another
    // way), and the gel lesson is lit: the drone must wait.
    d.placeTarget()
    d.startGel()
    run(d, h.host, 0.5, { ...hurt, controls: true })
    expect(d.view()?.id).toBe('gel')
    expect(d.gelLive).toBe(true)
    d.gelUsed()
    expect(d.gelEnded).toBe(true)
  })

  it('outside the tutorial: the first calm moment under half health with a gel carried', () => {
    const h = makeHost(false)
    const d = new LessonDirector(h.host)
    run(d, h.host, 3, { hp01: 0.6, tanks: 1 })
    expect(d.view()).toBeNull()
    run(d, h.host, 3, { hp01: 0.3, tanks: 0 })
    expect(d.view()).toBeNull()
    run(d, h.host, 3, { hp01: 0.3, tanks: 1, combat: true })
    expect(d.view()).toBeNull()
    run(d, h.host, 0.8, hurt)
    expect(d.view()).toBeNull() // it settles first
    run(d, h.host, 0.6, hurt)
    expect(d.view()?.id).toBe('gel')
  })

  it('…but never once learned, and never in the tutorial on its own', () => {
    profile.tips['lesson:gel'] = true
    const a = makeHost(false)
    const learned = new LessonDirector(a.host)
    run(learned, a.host, 3, hurt)
    expect(learned.view()).toBeNull()
    profile.tips = {}
    const b = makeHost(true)
    const guided = new LessonDirector(b.host, { guided: true })
    run(guided, b.host, 3, hurt)
    expect(guided.view()).toBeNull()
  })
})

describe('helpers', () => {
  it('a room is clear when its own machines are down and nothing fights', () => {
    const e = [{ room: 2, state: 'idle', boss: false }, { room: 3, state: 'dead', boss: false }] as Enemy[]
    expect(roomClear(e, 3, false)).toBe(true)
    expect(roomClear(e, 2, false)).toBe(false)
    expect(roomClear(e, 3, true)).toBe(false)
  })

  it('a line layout stacks the drones along the view for piercing weapons', () => {
    const map = generateMap(TUTORIAL)
    const nav = createNav(map)
    for (const r of map.rooms) {
      const [cx, cz] = roomCenter(r)
      for (let yaw = 0; yaw < Math.PI * 2; yaw += 0.5) {
        const row = droneRow(nav, map, cx, cz, yaw, 'line')
        if (!row) continue
        const b = row.map(([x, z]) => Math.atan2(x - cx, z - cz))
        expect(Math.abs(b[0]! - b[2]!)).toBeLessThan(1e-6)
        return
      }
    }
    throw new Error('no room fits a line of drones')
  })

  it('given its room, a row never leaves it, not even from the threshold back through the doorway', () => {
    for (const s of ['blaze', 'cryo', 'volt', 'gale', 'magnet', 'drill', 'tide', 'neon', 'rotor'] as const) {
      for (const seed of [1, 2, 3]) {
        const map = generateStage(s, seed)
        const nav = createNav(map)
        const ex = map.exit!
        const door = map.doors[ex.door]!
        const di = door.axis === 'x' ? door.dir : 0
        const dj = door.axis === 'z' ? door.dir : 0
        let tried = 0
        for (let k = -0.5; k <= 3; k += 0.25) {
          for (let lat = -0.45; lat <= 0.45; lat += 0.45) {
            const px = cellCenter(door.i) + (di * k + (1 - Math.abs(di)) * lat) * CELL
            const pz = cellCenter(door.j) + (dj * k + (1 - Math.abs(dj)) * lat) * CELL
            if (roomAt(map, px, pz) !== ex.room) continue
            for (let yaw = 0; yaw < Math.PI * 2; yaw += 0.4) {
              for (const layout of ['fan', 'line'] as const) {
                tried++
                for (const [x, z] of droneRow(nav, map, px, pz, yaw, layout, 0, ex.room) ?? []) {
                  expect(roomAt(map, x, z), `${s}#${seed}`).toBe(ex.room)
                }
              }
            }
          }
        }
        expect(tried, `${s}#${seed}`).toBeGreaterThan(0)
      }
    }
  })

  it('on a terrain map a row only ever stands over floor at the player\'s height', () => {
    const map = generateClimb(31337)
    const nav = createNav(map)
    for (const cp of map.terrain!.checkpoints) {
      for (let yaw = 0; yaw < Math.PI * 2; yaw += 0.5) {
        for (const layout of ['fan', 'line'] as const) {
          const row = droneRow(nav, map, cp.x, cp.z, yaw, layout, cp.y)
          for (const [x, z] of row ?? []) expect(Math.abs(groundAt(map, x, z) - cp.y)).toBeLessThanOrEqual(0.6)
        }
      }
    }
  })
})
