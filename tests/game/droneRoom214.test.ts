// The Event-Analysis 2.1.3 follow-up: weak shots glance off guarded machines
// instead of vanishing, the tutorial's drone room comes as four champions with
// a green Repair Drone that welds fallen drones back up, Repair Drones turn up
// in other levels (never two in one room), the Blaze hidden run's pests are
// smaller, the cranes are back over the tutorial rooms they used to hang in,
// and the spy cams perch under a crane's load instead of in it.

import { describe, expect, it, vi } from 'vitest'

vi.mock('@/game/fx/markers', async () => {
  const { Mesh, Group } = await import('three')
  return { makeBlobShadow: () => new Mesh(), makeTeleRing: () => new Group(), setTeleRing: () => {} }
})
vi.mock('@/game/world/textures', async (orig) => {
  const { Texture } = await import('three')
  return { ...(await orig<object>()), levelAtlas: () => new Texture(), glowTexture: () => new Texture(), ringTexture: () => new Texture() }
})

import { ricochetDir } from '@/game/fx/ricochets'
import { camPerchY, CAM_UNDER_CRANE } from '@/game/sim/tutorialLife'
import { createEnemy, CHAMPION_HP, SMALL_DRONE_SCALE, WEAK_SCALE } from '@/game/sim/enemies'
import { RepairCrews, RepairPicker, repairRoom, REPAIR_TIME, rebuildable } from '@/game/sim/repairDrones'
import { planDecor, TUTORIAL_CRANE_ROOMS, TUTORIAL_GOLEM_ROOM } from '@/game/world/decor'
import { generateWakeUpCall } from '@/game/world/stages/tutorial'
import type { Enemy, World } from '@/game/sim/world'

const noop = (): void => {}

describe('a weak shot glances off', () => {
  it('flies off to the side and a little up, never back into Flux\'s face', () => {
    for (const side of [-1, 1]) {
      // Straight in along −z onto a face whose normal points back at Flux.
      const d = ricochetDir(0, 0, -1, 0, 0, 1, side)
      expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1, 6)
      expect(Math.sign(d.x)).toBe(side)
      expect(Math.abs(d.x)).toBeGreaterThan(0.6)
      expect(d.y).toBeGreaterThan(0)
      // Never straight back down the line it came in on.
      expect(d.z).toBeLessThan(0.6)
    }
  })

  it('copes with a degenerate normal (a shot inside the body)', () => {
    const d = ricochetDir(1, 0, 0, 0, 0, 0, 1)
    expect(Number.isFinite(d.x + d.y + d.z)).toBe(true)
    expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1, 6)
  })
})

describe('the drone room\'s machines', () => {
  it('a champion has half again the health', () => {
    const plain = createEnemy('heli', 3, 0, 0, 1)
    const champ = createEnemy('heli', 3, 0, 0, 1, { champion: true })
    expect(champ.champion).toBe(true)
    expect(champ.maxHp).toBe(Math.max(1, Math.round(plain.maxHp * CHAMPION_HP)))
  })

  it('the Armour Drone and the Repair Drone are their own named machines; the Repair Drone never hurts', () => {
    const a = createEnemy('heli', 2, 0, 0, 1, { armored: true })
    const r = createEnemy('heli', 2, 0, 0, 1, { repair: true })
    expect(a.armored).toBe(true)
    expect(a.nameKey).toBe('enemy.armorHeli')
    expect(r.repair).toBe(true)
    expect(r.nameKey).toBe('enemy.repairHeli')
    expect(r.dmg).toBe(0)
    // Only a Rotor Drone takes either.
    expect(createEnemy('trooper', 2, 0, 0, 1, { armored: true, repair: true }).armored).toBeFalsy()
  })

  it('every small red drone is half a normal one\'s size; a spy cam keeps the swarm size; other swarm machines too', () => {
    expect(SMALL_DRONE_SCALE).toBeCloseTo(0.5, 6)
    expect(createEnemy('heli', 2, 0, 0, 1).rig.root.scale.x).toBeCloseTo(1, 6)
    expect(createEnemy('heli', 2, 0, 0, 1, { weak: true }).rig.root.scale.x).toBeCloseTo(0.5, 6)
    expect(createEnemy('heli', 2, 0, 0, 1, { weak: true, small: false }).rig.root.scale.x).toBeCloseTo(WEAK_SCALE, 6)
    expect(createEnemy('hardhat', 2, 0, 0, 1, { weak: true }).rig.root.scale.x).toBeCloseTo(WEAK_SCALE, 6)
  })
})

describe('Repair Drones', () => {
  const world = (enemies: Enemy[]): World => ({ enemies, sfx: noop } as unknown as World)
  const crewOf = (enemies: Enemy[]) => new RepairCrews({
    enemies,
    fx: { sparks: noop, emit: noop, riseRing: noop, flash: noop } as never,
    world: world(enemies),
    sfx: noop,
    addEnemy: (e) => { enemies.push(e) }
  })

  it('weld a fallen drone of their room back up after REPAIR_TIME s, at full health, marked rebuilt', () => {
    const red = createEnemy('heli', 3, 4, 4, 2, { champion: true })
    const green = createEnemy('heli', 3, 0, 0, 2, { repair: true, champion: true })
    const enemies = [red, green]
    const crews = crewOf(enemies)
    red.state = 'dead'
    crews.onKill(red)
    expect(crews.wrecks).toHaveLength(1)
    // It is told where to fly; over the spot, the weld runs.
    crews.update(0.1)
    expect(green.repairTo).toEqual({ x: 4, z: 4 })
    green.x = 4
    green.z = 4
    for (let t = 0; t < REPAIR_TIME - 0.2; t += 0.1) crews.update(0.1)
    expect(enemies).toHaveLength(2)
    for (let k = 0; k < 4; k++) crews.update(0.1)
    expect(enemies).toHaveLength(3)
    const back = enemies[2]!
    expect(back.rebuilt).toBe(true)
    expect(back.champion).toBe(true)
    expect(back.hp).toBe(red.maxHp)
    expect(back.room).toBe(2)
    expect(crews.wrecks).toHaveLength(0)
  })

  it('leave other rooms\' wrecks alone, and their own room\'s once they are down', () => {
    const red = createEnemy('heli', 3, 4, 4, 2)
    const far = createEnemy('heli', 3, 4, 4, 5)
    const green = createEnemy('heli', 3, 0, 0, 2, { repair: true })
    const enemies = [red, far, green]
    const crews = crewOf(enemies)
    far.state = 'dead'
    crews.onKill(far)
    expect(crews.wrecks).toHaveLength(0)
    red.state = 'dead'
    crews.onKill(red)
    expect(crews.wrecks).toHaveLength(1)
    green.state = 'dead'
    crews.onKill(green)
    expect(crews.wrecks).toHaveLength(0)
  })

  it('rebuild only ordinary Rotor Drones of the fight', () => {
    expect(rebuildable(createEnemy('heli', 2, 0, 0, 1, { burst: true }))).toBe(true)
    expect(rebuildable(createEnemy('heli', 2, 0, 0, 1, { armored: true }))).toBe(true)
    expect(rebuildable(createEnemy('heli', 2, 0, 0, 1, { repair: true }))).toBe(false)
    expect(rebuildable(createEnemy('trooper', 2, 0, 0, 1))).toBe(false)
  })

  it('come one to a room at most, in about a third of the rooms', () => {
    let rooms = 0
    for (let seed = 1; seed <= 40; seed++) {
      const pick = new RepairPicker(seed)
      for (let room = 0; room < 20; room++) {
        let n = 0
        for (let k = 0; k < 8; k++) if (pick.next(room)) n++
        expect(n).toBeLessThanOrEqual(1)
        expect(n).toBe(repairRoom(seed, room) ? 1 : 0)
        rooms += n
      }
    }
    expect(rooms / (40 * 20)).toBeGreaterThan(0.2)
    expect(rooms / (40 * 20)).toBeLessThan(0.45)
  })

  it('never the first drone of a room (a room of one drone keeps it plain)', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const pick = new RepairPicker(seed)
      for (let room = 0; room < 10; room++) expect(pick.next(room)).toBe(false)
    }
  })
})

describe('the tutorial\'s cranes', () => {
  it('hang over the charge room, the salvage bay, the wheel hall and the golem room', () => {
    expect([...TUTORIAL_CRANE_ROOMS]).toEqual([1, 2, 8, 9])
    const m = generateWakeUpCall(1)
    const plan = planDecor(m, 'scrapyard')
    for (const r of TUTORIAL_CRANE_ROOMS) {
      const c = plan.cranes.find(x => x.room === r)
      expect(c, `room ${r}`).toBeDefined()
      // The golem room's crane holds the golem, not a crate.
      expect(c!.carry, `room ${r}`).toBe(r === TUTORIAL_GOLEM_ROOM ? 'none' : 'crate')
    }
  })

  it('a spy cam perches under a crane\'s hanging load, never in it', () => {
    const free = camPerchY(null)
    expect(camPerchY(undefined)).toBe(free)
    // A load far above changes nothing; a low one pushes the cam under it.
    expect(camPerchY(free + 5)).toBe(free)
    const low = free - 0.4
    expect(camPerchY(low)).toBeCloseTo(low - CAM_UNDER_CRANE, 6)
    expect(camPerchY(low)).toBeLessThan(low)
  })
})
