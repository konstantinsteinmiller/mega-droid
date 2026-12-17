// @vitest-environment jsdom
// (Event-Analysis 2.1.3) The pieces of the 2.1.3 tutorial rework that stand
// on their own: the first boss's safety net (auto gel, then Atlas's one save),
// the placed level-ups, the violet Burst Drone (keeps its distance, three-shot
// bursts, sinks in when called), the cliff Hardhat that lowers the
// drawbridges, and the new models' faces (no two parts in one plane).

import { describe, expect, it, vi } from 'vitest'

vi.mock('@/game/fx/markers', async () => {
  const { Mesh, Group } = await import('three')
  return { makeBlobShadow: () => new Mesh(), makeTeleRing: () => new Group(), setTeleRing: () => {} }
})
vi.mock('@/game/world/textures', async (orig) => {
  const { Texture } = await import('three')
  return { ...(await orig<object>()), levelAtlas: () => new Texture(), glowTexture: () => new Texture(), ringTexture: () => new Texture() }
})

import { Group } from 'three'
import { guardAction, inDanger, GUARD_AT } from '@/game/sim/bossGuard'
import { TutorialXpPace, PACE_MAX_START } from '@/game/sim/tutorialXp'
import { xpToNext } from '@/game/data/progression'
import { createEnemy, updateEnemy, wake, BURST_DEF, BURST_TOO_CLOSE, BURST_SINK } from '@/game/sim/enemies'
import { generateWakeUpCall } from '@/game/world/stages/tutorial'
import { createNav } from '@/game/world/nav'
import { CELL, type MapData } from '@/game/world/levelGen'
import { THEMES } from '@/game/world/themes'
import { DrawbridgeFeature, OUT_TIME } from '@/game/sim/stages/drawbridge'
import { planWalkthrough, roomEmpty } from '@/game/sim/walkthrough'
import type { ClimbBody, ClimbHost } from '@/game/sim/climb'
import type { Enemy, World } from '@/game/sim/world'
import { trainingFrameParts } from '@/game/models/props'
import { blockScreenParts } from '@/game/fx/blockScreen'
import { cargoPodParts } from '@/game/models/cargoPod'
import { scrapPupParts, TRACK, TRACK_LOOP, trackAt } from '@/game/models/scrapPup'
import { xform } from '@/game/models/kit'
import { coplanarOverlaps } from './coplanar'

const noop = (): void => {}

describe("the first boss's safety net", () => {
  const s = { hp: 100, maxHp: 100, tanks: 2, atlasUsed: false, hardest: 0 }

  it('does nothing while he is healthy', () => {
    expect(guardAction(s)).toBeNull()
    expect(guardAction({ ...s, hp: 21 })).toBeNull()
  })

  it('uses a gel under a fifth of the bar, or when the next such hit would end him', () => {
    expect(GUARD_AT).toBe(0.2)
    expect(guardAction({ ...s, hp: 20 })).toBe('gel')
    expect(inDanger({ hp: 40, maxHp: 100, hardest: 45 })).toBe(true)
    expect(guardAction({ ...s, hp: 40, hardest: 45 })).toBe('gel')
    expect(guardAction({ ...s, hp: 50, hardest: 45 })).toBeNull()
  })

  it('out of gel, Atlas saves him once; then a down is a down', () => {
    expect(guardAction({ ...s, hp: 10, tanks: 0 })).toBe('atlas')
    expect(guardAction({ ...s, hp: 10, tanks: 0, atlasUsed: true })).toBeNull()
  })
})

describe('the placed level-ups', () => {
  it('no kill crosses a level until the first Hardhat, which tops the bar up', () => {
    const p = new TutorialXpPace(1)
    const need = xpToNext(1)
    expect(p.give(1, 0, need * 3)).toBe(need - 1)
    expect(p.bank).toBe(need * 3 - (need - 1))
    expect(p.firstHardhat(1, need - 1)).toBe(1)
    // Once only.
    expect(p.firstHardhat(2, 0)).toBe(0)
  })

  it('the shutter tops up only when every machine on the way is down, once', () => {
    const p = new TutorialXpPace(1)
    expect(p.beforeBoss(2, 5, true)).toBe(xpToNext(2) - 5)
    expect(p.beforeBoss(2, 5, true)).toBe(0)
    const q = new TutorialXpPace(1)
    expect(q.beforeBoss(2, 5, false)).toBe(0)
  })

  it('the boss pays the bank out, and a replaying hero is never paced', () => {
    const p = new TutorialXpPace(1)
    p.give(1, 0, xpToNext(1) + 40)
    const banked = p.bank
    expect(p.release()).toBe(banked)
    expect(p.give(2, 0, 999)).toBe(999)
    const old = new TutorialXpPace(PACE_MAX_START + 1)
    expect(old.give(3, 0, 999)).toBe(999)
    expect(old.firstHardhat(3, 0)).toBe(0)
  })
})

describe('the Burst Drone', () => {
  const map = generateWakeUpCall(1)
  const plan = planWalkthrough(map)
  // The room after the Shield hall: two Burst Drones there now.
  const r = map.rooms[plan.path[4]!]!
  const cx = (r.x0 + r.w / 2) * CELL
  const cz = (r.z0 + r.h / 2) * CELL

  const worldOf = (m: MapData, enemies: Enemy[], shots: number[]): World => ({
    map: m, nav: createNav(m), time: 0,
    player: { x: cx, z: cz, yaw: 0, pitch: 0 },
    combat: { iframes: 1e9, charging: false, charge: 0 } as unknown as World['combat'],
    enemies,
    fx: { sparks: noop, emit: noop, orbBurst: noop, flash: noop, riseRing: noop } as unknown as World['fx'],
    markers: { spawn: noop } as unknown as World['markers'],
    shocks: { spawn: noop, spawnLinear: noop } as unknown as World['shocks'],
    fireEnemyShot: () => { shots.push(w0.time) }, lobShell: noop, spawnWave: noop, spawnRing: noop, fireOrb: noop,
    pull: noop, slowPlayer: noop,
    hitPlayer: () => 'miss', shake: noop, sfx: noop
  } as unknown as World)
  let w0: World

  const run = (w: World, e: Enemy, s: number) => {
    for (let t = 0; t < s; t += 1 / 60) {
      w.time += 1 / 60
      updateEnemy(w, e, 1 / 60)
    }
  }

  it('is a violet rotor drone with its own name and a long reach', () => {
    const e = createEnemy('heli', 1, cx, cz, plan.path[4]!, { burst: true })
    expect(e.burst).toBe(true)
    expect(e.nameKey).toBe('enemy.burstHeli')
    expect(BURST_DEF.range[0]).toBeGreaterThanOrEqual(BURST_TOO_CLOSE)
  })

  it('backs off when Flux closes in, and fires in bursts of three', () => {
    const shots: number[] = []
    const e = createEnemy('heli', 1, cx + 2.5, cz, plan.path[4]!, { burst: true })
    const w = worldOf(map, [e], shots)
    w0 = w
    wake(w, e)
    run(w, e, 1.2)
    expect(Math.hypot(e.x - cx, e.z - cz)).toBeGreaterThan(4)
    run(w, e, 8)
    expect(shots.length).toBeGreaterThanOrEqual(3)
    // The first three come close together: one burst.
    expect(shots[2]! - shots[0]!).toBeLessThan(0.5)
  })

  it('called down from high above, it sinks to its height before it fights', () => {
    const shots: number[] = []
    const e = createEnemy('heli', 1, cx + 8, cz, plan.path[4]!, { burst: true })
    const w = worldOf(map, [e], shots)
    w0 = w
    wake(w, e)
    e.state = 'engage'
    e.sinking = true
    const y0 = e.y + 10
    e.y = y0
    run(w, e, 1)
    expect(e.y).toBeLessThan(y0 - BURST_SINK * 0.8)
    expect(e.sinking).toBe(true)
    expect(shots).toHaveLength(0)
    run(w, e, 4)
    expect(e.sinking).toBe(false)
  })
})

describe("the cliff hall's Hardhat lowers the drawbridges", () => {
  it('killing it slides the decks out as shooting the blue drone does', () => {
    const map = generateWakeUpCall(1)
    const nav = createNav(map)
    const spawned: Enemy[] = []
    const hat = { opensBridge: true, room: -1, state: 'idle' } as unknown as Enemy
    const host = {
      nav, map, theme: THEMES.scrapyard, enemyLevel: 1,
      fx: { riseRing: vi.fn(), sparks: vi.fn(), emit: vi.fn() },
      sfx: vi.fn(), shake: vi.fn(), propParent: () => new Group(),
      addEnemy: (e: Enemy) => { spawned.push(e) },
      say: vi.fn(),
      enemies: [hat]
    } as unknown as ClimbHost
    const feat = new DrawbridgeFeature(host, map.terrain!)
    const body = { x: 0, y: 0, z: 0 } as unknown as ClimbBody
    const run = (s: number) => { for (let t = 0; t < s; t += 0.05) feat.update(0.05, t, body, true) }
    run(0.5)
    hat.room = feat.drones[0]!.room
    run(1)
    for (const b of feat.bridges) expect(b.p).toBe(0)
    hat.state = 'dead'
    run(OUT_TIME + 1)
    for (const b of feat.bridges) expect(b.p).toBe(1)
    // The blue drone is spent with it.
    expect(feat.drones[0]!.down).toBe(true)
  })
})

describe("the cliff hall's shutter", () => {
  const foe = (kind: string, o: Partial<Enemy> = {}) => ({ kind, room: 11, state: 'idle', boss: false, ...o }) as unknown as Enemy
  it('opens once the Hardhat OR the blue drone is down, the Guardroid optional', () => {
    const hat = foe('hardhat', { opensBridge: true })
    const drone = foe('heli', { opensBridge: true, fixture: true })
    const brute = foe('brute')
    expect(roomEmpty([hat, drone, brute], 11)).toBe(false)
    hat.state = 'dead'
    expect(roomEmpty([hat, drone, brute], 11)).toBe(true)
    hat.state = 'idle'
    drone.state = 'dead'
    expect(roomEmpty([hat, drone, brute], 11)).toBe(true)
  })
  it('a room with no key still wants every machine down (fixtures aside)', () => {
    const a = foe('trooper')
    const cam = foe('heli', { fixture: true })
    expect(roomEmpty([a, cam], 11)).toBe(false)
    a.state = 'dead'
    expect(roomEmpty([a, cam], 11)).toBe(true)
  })
  it('the blue drone is a key of its room', () => {
    const map = generateWakeUpCall(1)
    const spawned: Enemy[] = []
    const host = {
      nav: createNav(map), map, theme: THEMES.scrapyard, enemyLevel: 1,
      fx: { riseRing: vi.fn(), sparks: vi.fn(), emit: vi.fn() },
      sfx: vi.fn(), shake: vi.fn(), propParent: () => new Group(),
      addEnemy: (e: Enemy) => { spawned.push(e) }, say: vi.fn()
    } as unknown as ClimbHost
    const feat = new DrawbridgeFeature(host, map.terrain!)
    for (let t = 0; t < 1; t += 0.05) feat.update(0.05, t, { x: 0, y: 0, z: 0 } as unknown as ClimbBody, true)
    expect(spawned[0]!.opensBridge).toBe(true)
  })
})

describe('the new models: no two parts in one plane', () => {
  it('the training door frame', () => {
    const p = trainingFrameParts()
    expect(coplanarOverlaps([...p.toon, ...p.glow, ...p.lamps, ...p.globes])).toBe(0)
  })
  it('the Perfect Block wall screen', () => {
    expect(coplanarOverlaps(blockScreenParts())).toBe(0)
    // On its bracket, as the tutorial hangs it, clear of the wall rail.
    const parts = blockScreenParts(0.36)
    expect(parts).toHaveLength(3)
    expect(coplanarOverlaps(parts)).toBe(0)
  })
  it('the cargo pod', () => {
    const p = cargoPodParts()
    expect(coplanarOverlaps([...p.toon, ...p.glow, p.beacon])).toBe(0)
  })
  it('the scrap pup', () => {
    const p = scrapPupParts()
    expect(coplanarOverlaps([...p.body, ...p.bodyGlow, ...p.head, ...p.headGlow, ...p.tail, ...p.tailGlow])).toBe(0)
  })
  it('the scrap pup\'s tank chassis: hull, body, sprockets and road wheels where they are built', () => {
    const p = scrapPupParts()
    const placed = ([-1, 1] as const).flatMap((s, i) => [
      ...[TRACK.z, -TRACK.z].flatMap(z => p.sprocket[i]!.map(g => xform(g.clone(), [s * TRACK.x, TRACK.y, z]))),
      ...[TRACK.wheel.z, -TRACK.wheel.z].flatMap(z => p.wheel[i]!.map(g => xform(g.clone(), [s * TRACK.x, TRACK.wheel.y, z])))
    ])
    expect(coplanarOverlaps([...p.body, ...p.chassis, ...p.chassisGlow, ...placed])).toBe(0)
  })
  it('the scrap pup\'s chain: a closed loop, its links one gap apart, never under the floor', () => {
    const at = { y: 0, z: 0, a: 0 }
    const gap = TRACK_LOOP / TRACK.links
    let prev: { y: number; z: number } | null = null
    for (let k = 0; k <= TRACK.links; k++) {
      trackAt(k * gap + 0.013, at)
      expect(at.y - TRACK.link.h / 2).toBeGreaterThanOrEqual(-1e-9)
      if (prev) expect(Math.hypot(at.y - prev.y, at.z - prev.z)).toBeLessThanOrEqual(gap + 1e-9)
      prev = { y: at.y, z: at.z }
    }
    trackAt(0.013, at)
    expect(Math.hypot(at.y - prev!.y, at.z - prev!.z)).toBeLessThan(1e-9)
  })
})
