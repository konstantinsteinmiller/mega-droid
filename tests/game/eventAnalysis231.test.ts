// @vitest-environment jsdom
// Event-Analysis 2.3.1: the two traps the 2.3.1 Fit test and a bot run on a
// landscape phone found in the Wake-Up Call.
//  - The slide lesson's Stomper, pounced into the doorway with Flux out in the
//    corridor, stayed shielded for good (one player in five lost between the
//    Store room and the Stomper yard; 2.1.3: one in seventeen).
//  - On touch the lock-on IS the aim, and a spy cam perched in the line of
//    sight held it while the ambush drones fought (touch lost more in the cam
//    rooms; desktop, aiming by mouse, lost less).
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/game/audio/sfx', () => ({ sfx: () => {} }))
vi.mock('@/use/useAds', () => ({ showMidgameAd: async () => {} }))
vi.mock('@/use/useAdGate', () => ({ canShowInterstitial: () => false, markInterstitialShown: () => {} }))
vi.mock('@/use/useCrazyGames', () => ({ triggerHappytime: () => {} }))
vi.mock('@/game/engine/app', () => ({ app: { setMode: () => {}, setWanted: () => {} } }))

import { generateWakeUpCall } from '@/game/world/stages/tutorial'
import { planWalkthrough } from '@/game/sim/walkthrough'
import { Mission, SLIDE_SHIELD_MAX, SLIDE_SHIELD_NEAR, spyCamYields } from '@/game/sim/mission'
import { createNav } from '@/game/world/nav'
import { CELL, cellCenter } from '@/game/world/levelGen'
import type { Enemy } from '@/game/sim/world'

describe('the slide lesson\'s shield has a time cap', () => {
  const map = generateWakeUpCall(1)
  const nav = createNav(map)
  const plan = planWalkthrough(map)
  const room = plan.gates.find(g => g.steps.includes('slide'))!.room
  const door = map.doors[map.rooms[room]!.door]!
  const ox = door.axis === 'x' ? door.dir : 0
  const oz = door.axis === 'z' ? door.dir : 0

  type Cap = { stepSlideShieldCap(dt: number): void, lessonShield(e: unknown): boolean, slideCueDone: boolean }
  const rig = (px: number, pz: number) => {
    // The Stomper in the doorway (where the pounce left it), Flux out in the corridor.
    const e = { kind: 'hopper', room, state: 'engage', x: cellCenter(door.i), z: cellCenter(door.j), y: 0, awake: true, pounce: true } as unknown as Enemy
    const m = Object.assign(Object.create(Mission.prototype) as Record<string, unknown>, {
      map, nav, enemies: [e], player: { x: px, y: 0, z: pz }, time: 0,
      training: { id: null, done: new Set<string>() },
      slideCueDone: false, slideNearT: 0, slidePouncing: null,
      walk: { active: true, current: { room, steps: ['slide'] }, teacher: () => e }
    }) as unknown as Cap
    return { m, e }
  }

  it('Flux in the corridor by the doorway Stomper: shielded, then not, after SLIDE_SHIELD_MAX', () => {
    const { m, e } = rig(cellCenter(door.i - ox * 2), cellCenter(door.j - oz * 2))
    expect(m.lessonShield(e)).toBe(true)
    for (let t = 0; t < SLIDE_SHIELD_MAX - 0.5; t += 0.1) m.stepSlideShieldCap(0.1)
    expect(m.lessonShield(e)).toBe(true)
    for (let t = 0; t < 1; t += 0.1) m.stepSlideShieldCap(0.1)
    expect(m.lessonShield(e)).toBe(false)
    expect(m.slideCueDone).toBe(true)
    expect(e.pounce).toBe(false)
  })

  it('Flux far off (out of SLIDE_SHIELD_NEAR): the clock does not run', () => {
    const far = SLIDE_SHIELD_NEAR + 6
    const { m, e } = rig(cellCenter(door.i) - ox * far, cellCenter(door.j) - oz * far)
    for (let t = 0; t < SLIDE_SHIELD_MAX * 3; t += 0.1) m.stepSlideShieldCap(0.1)
    expect(m.lessonShield(e)).toBe(true)
    expect(CELL).toBe(3)
  })
})

describe('a spy cam yields the lock-on to a machine that fights', () => {
  const cam = { spyCam: true, fixture: true, awake: false, state: 'idle', x: 5, z: 0 } as unknown as Enemy
  const drone = (over: Partial<Enemy> = {}) => ({ awake: true, state: 'engage', x: 8, z: 0, ...over }) as unknown as Enemy

  it('yields while an awake machine is near', () => {
    expect(spyCamYields([cam, drone()], 0, 0)).toBe(true)
  })
  it('keeps its chance when nothing fights, or only far off, or only other targets', () => {
    expect(spyCamYields([cam], 0, 0)).toBe(false)
    expect(spyCamYields([cam, drone({ x: 40 })], 0, 0)).toBe(false)
    expect(spyCamYields([cam, drone({ state: 'dead' })], 0, 0)).toBe(false)
    expect(spyCamYields([cam, drone({ sky: true } as Partial<Enemy>)], 0, 0)).toBe(false)
    expect(spyCamYields([cam, { ...cam, awake: true } as Enemy], 0, 0)).toBe(false)
  })
})
