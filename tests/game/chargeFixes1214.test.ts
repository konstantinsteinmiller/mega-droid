// @vitest-environment jsdom
// 2026-12-14, after the playtest-flaws round and an NG+ report:
//  - The Overload (violet) had no perfect window, so it never critted on
//    timing: with Perfect Timing ranks a gold full charge outhit it. It has
//    its own window now; a late one sits between a perfect full charge and a
//    perfect Overload.
//  - A charged shot let go mid-slide, mid-block or mid-jolt vanished; it is
//    kept for CHARGE_KEEP and fires the moment Flux may act.
//  - A spy cam takes the lock-on only with the crosshair on it.
//  - The Store room's chest brings a violet and two green drones that hold
//    no door.
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/game/audio/sfx', () => ({ sfx: () => {} }))
vi.mock('@/use/useAds', () => ({ showMidgameAd: async () => {} }))
vi.mock('@/use/useAdGate', () => ({ canShowInterstitial: () => false, markInterstitialShown: () => {} }))
vi.mock('@/use/useCrazyGames', () => ({ triggerHappytime: () => {} }))
vi.mock('@/game/engine/app', () => ({ app: { setMode: () => {}, setWanted: () => {} } }))
vi.mock('@/game/fx/markers', async (orig) => {
  const { Mesh, Group } = await import('three')
  return { ...(await orig<object>()), makeBlobShadow: () => new Mesh(), makeTeleRing: () => new Group(), setTeleRing: () => {} }
})
vi.mock('@/game/world/textures', async (orig) => {
  const { Texture } = await import('three')
  return { ...(await orig<object>()), glowTexture: () => new Texture(), ringTexture: () => new Texture() }
})

import { baseStats, chargeInfo, chargeMul, CHARGE_L2, OVERLOAD_EXTRA, PERFECT_DELAY, PERFECT_LEN } from '@/game/sim/stats'
import { Mission, CHARGE_KEEP, spyCamLockable, SPYCAM_KEEP_ANG, SPYCAM_LOCK_ANG, type MissionSetup } from '@/game/sim/mission'
import { BOSS_INTRO_T } from '@/game/sim/bosses'
import { roomEmpty, planWalkthrough } from '@/game/sim/walkthrough'
import { roomAt } from '@/game/sim/lessons'
import { createInput, consumeEdges } from '@/game/engine/input'
import { SECTORS } from '@/game/data/regions'
import { hud } from '@/game/state/hud'
import { generateWakeUpCall } from '@/game/world/stages/tutorial'
import { createNav } from '@/game/world/nav'
import { CELL, type MapData } from '@/game/world/levelGen'
import type { Enemy } from '@/game/sim/world'

const DT = 1 / 60
const noop = (): void => {}

describe('the Overload\'s perfect release', () => {
  const s = { ...baseStats(), giga: true }
  const l3 = CHARGE_L2 + OVERLOAD_EXTRA

  it('has its own window, as long as the full charge\'s, a beat after it arrives', () => {
    expect(chargeInfo(l3 + PERFECT_DELAY / 2, s)).toMatchObject({ level: 3, perfect: false, late: false })
    expect(chargeInfo(l3 + PERFECT_DELAY + PERFECT_LEN / 2, s)).toMatchObject({ level: 3, perfect: true })
    expect(chargeInfo(l3 + PERFECT_DELAY + PERFECT_LEN + 0.05, s)).toMatchObject({ level: 3, perfect: false, late: true })
    // The full charge's own window is unchanged.
    expect(chargeInfo(CHARGE_L2 + PERFECT_DELAY + 0.1, s)).toMatchObject({ level: 2, perfect: true })
    expect(chargeInfo(CHARGE_L2 + 1, s)).toMatchObject({ level: 2, perfect: false, late: true })
  })

  it('perfect Overload > late Overload > perfect full charge, at every crit multiplier', () => {
    for (const c of [1.5, 1.75, 2, 2.25, 2.5, 3, 4]) {
      const perfect3 = chargeMul(3, true, false, c)
      const late3 = chargeMul(3, false, false, c)
      const lucky3 = chargeMul(3, false, true, c)
      const perfect2 = chargeMul(2, true, false, c)
      expect(perfect3).toBeGreaterThan(late3)
      expect(late3).toBeGreaterThan(perfect2)
      // A lucky crit on a late one is never above a perfect one.
      expect(lucky3).toBeLessThanOrEqual(perfect3)
      expect(lucky3).toBeGreaterThan(perfect2)
    }
    // The rest as before: half 2.2, full 4, a crit times critMul.
    expect(chargeMul(1, false, false, 2)).toBe(2.2)
    expect(chargeMul(2, false, false, 2)).toBe(4)
    expect(chargeMul(2, false, true, 2)).toBe(8)
    expect(chargeMul(3, false, false, 1.5)).toBe(7)
  })
})

/** A Mission with a bare floor, its shots recorded (as tests/game/bossCharged's). */
const mission = (stats = { ...baseStats(), giga: true }) => {
  const sector = SECTORS[0]!
  const setup: MissionSetup = { sector: sector.id, seed: 1, rooms: 1, boss: false, enemyLevel: 1, encounters: sector.encounters, stats }
  const input = createInput()
  const m = new (Mission as unknown as new (s: MissionSetup, i: typeof input) => Mission)(setup, input)
  const W = 24
  const map = { w: W, h: W, cell: new Uint8Array(W * W).fill(1), pillars: [], room: new Int16Array(W * W), rooms: [] } as unknown as MapData
  const mid = (W / 2) * CELL
  m.map = map
  m.nav = createNav(map)
  m.player = { x: mid, z: mid, px: mid, pz: mid, vx: 0, vz: 0, yaw: 0, pitch: 0, path: null, bob: 0, bobAmp: 0, y: 0, py: 0, vy: 0, ground: true, ladder: -1, plat: -1, air: 0, safeY: 0, mantle: 0, mx: 0, mz: 0 }
  m.fx = { emit: noop, sparks: noop, flash: noop } as unknown as Mission['fx']
  const shots: Array<{ kind: string; dmg: number; crit: boolean }> = []
  Object.assign(m as object, {
    vm: { barrier: { impact: noop } }, activePellets: () => 0,
    aimShot: () => [0, 0, -1, null, null, 0], muzzle: () => [0, 1, 0], shotOpensDoor: noop, shake: noop,
    shocks: { spawn: noop }, coach: { use: noop }, makeNoise: noop,
    system: { spawnPlayerShot: (kind: string, ...a: unknown[]) => { shots.push({ kind, dmg: a[6] as number, crit: a[7] as boolean }); return {} } },
    firePellet: () => shots.push({ kind: 'pellet', dmg: 0, crit: false })
  })
  hud.phase = 'play'
  const step = () => {
    ;(m as unknown as { updatePlayer(dt: number, first: boolean): void }).updatePlayer(DT, true)
    consumeEdges(input)
    m.time += DT
  }
  const hold = (secs: number) => {
    input.firePressed = true
    input.fireHeld = true
    step()
    for (let i = 0; i < Math.round(secs / DT); i++) { input.fireHeld = true; step() }
  }
  const release = () => { input.fireHeld = false; input.fireReleased = true; step() }
  return { m, shots, hold, release, step }
}

describe('a charged shot let go while Flux cannot fire', () => {
  it('fires as it was let go once the slide ends', () => {
    const { m, shots, hold, release, step } = mission()
    hold(CHARGE_L2 + OVERLOAD_EXTRA + PERFECT_DELAY + PERFECT_LEN / 2)
    m.combat.slideT = 0.3
    release()
    expect(shots.filter(s => s.kind !== 'pellet')).toEqual([])
    for (let i = 0; i < 30 && !shots.some(s => s.kind === 'charge3'); i++) { m.combat.slideT = Math.max(0, m.combat.slideT - DT); step() }
    expect(shots.find(s => s.kind === 'charge3')).toMatchObject({ crit: true })
  })

  it('is dropped when Flux still cannot act after CHARGE_KEEP', () => {
    const { m, shots, hold, release, step } = mission()
    hold(CHARGE_L2 + 0.2)
    m.combat.slideT = 5
    release()
    for (let t = 0; t < CHARGE_KEEP + 0.2; t += DT) step()
    m.combat.slideT = 0
    for (let i = 0; i < 10; i++) step()
    expect(shots.filter(s => s.kind !== 'pellet')).toEqual([])
  })

  it('a free release fires at once, as before', () => {
    const { shots, hold, release } = mission()
    hold(CHARGE_L2 + 0.2)
    release()
    expect(shots.filter(s => s.kind === 'charge2').length).toBe(1)
  })
})

describe('a spy cam and the lock-on', () => {
  it('takes it only with the crosshair on it, keeps it a little further, never while a machine fights', () => {
    expect(spyCamLockable(SPYCAM_LOCK_ANG * 0.5, false, false)).toBe(true)
    expect(spyCamLockable(SPYCAM_LOCK_ANG * 1.5, false, false)).toBe(false)
    expect(spyCamLockable(SPYCAM_LOCK_ANG * 1.5, true, false)).toBe(true)
    expect(spyCamLockable(SPYCAM_KEEP_ANG * 1.1, true, false)).toBe(false)
    expect(spyCamLockable(0, false, true)).toBe(false)
  })
})

describe('the boss entrance', () => {
  it('is 2 s long', () => {
    expect(BOSS_INTRO_T).toBe(2)
  })
})

describe('the Store room\'s drones after its chest', () => {
  const map = generateWakeUpCall(1)
  const nav = createNav(map)
  const plan = planWalkthrough(map)
  const gate = plan.gates.find(g => g.steps.includes('chest'))!
  const r = map.rooms[gate.room]!
  const chest = { x: (r.x0 + r.w / 2) * CELL, z: (r.z0 + r.h / 2) * CELL }
  type Drop = { chestRoomDrones(c: unknown): void }
  const rig = (tutorial: boolean, steps = gate.steps) => {
    const enemies: Enemy[] = []
    // Flux south of the chest, facing north (−z): his left is −x.
    const player = { x: chest.x, y: 0, z: chest.z + 2.5 }
    const m = Object.assign(Object.create(Mission.prototype) as Record<string, unknown>, {
      map, nav, enemies, player, time: 0,
      setup: { tutorial, enemyLevel: 1 },
      walk: { active: true, current: { ...gate, steps } },
      fx: { riseRing: noop, emit: noop, sparks: noop, flash: noop }, sfx: noop,
      addEnemy: (e: Enemy) => { enemies.push(e) }
    }) as unknown as Drop
    return { m, enemies }
  }

  it('one violet by the way on, two green to the chest\'s left; none holds the door', () => {
    const { m, enemies } = rig(true)
    m.chestRoomDrones({ ...chest, y: 0 })
    expect(enemies.length).toBe(3)
    const violet = enemies.filter(e => e.burst)
    const green = enemies.filter(e => e.repair)
    expect(violet.length).toBe(1)
    expect(green.length).toBe(2)
    for (const e of enemies) {
      expect(e.optional).toBe(true)
      expect(e.awake).toBe(true)
      expect(roomAt(map, e.x, e.z)).toBe(gate.room)
    }
    const d = map.doors[gate.door]!
    const dx = (d.i + 0.5) * CELL
    const dz = (d.j + 0.5) * CELL
    expect(Math.hypot(violet[0]!.x - dx, violet[0]!.z - dz)).toBeLessThan(Math.hypot(chest.x - dx, chest.z - dz))
    for (const g of green) expect(g.x).toBeLessThan(chest.x)
    expect(roomEmpty(enemies, gate.room)).toBe(true)
  })

  it('only in the tutorial\'s chest room', () => {
    const a = rig(false)
    a.m.chestRoomDrones({ ...chest, y: 0 })
    expect(a.enemies.length).toBe(0)
    const b = rig(true, ['slide'])
    b.m.chestRoomDrones({ ...chest, y: 0 })
    expect(b.enemies.length).toBe(0)
  })
})
