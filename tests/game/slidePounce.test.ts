// @vitest-environment jsdom
// The slide lesson's Stomper used to wake, wait out a cooldown and hop closer
// before its first leap: Flux could shoot at it and walk off before the held
// leap that teaches the slide ever came. Now, in the real Wake-Up Call, it
// waits across its room in line with the way in and pounces the moment it sees
// him in the corridor.
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/game/audio/sfx', () => ({ sfx: () => {} }))
vi.mock('@/use/useAds', () => ({ showMidgameAd: async () => {} }))
vi.mock('@/use/useAdGate', () => ({ canShowInterstitial: () => false, markInterstitialShown: () => {} }))
vi.mock('@/use/useCrazyGames', () => ({ triggerHappytime: () => {} }))
vi.mock('@/game/engine/app', () => ({ app: { setMode: () => {}, setWanted: () => {} } }))

import { generateWakeUpCall } from '@/game/world/stages/tutorial'
import { planWalkthrough } from '@/game/sim/walkthrough'
import { Mission } from '@/game/sim/mission'
import { hopperLeapTime } from '@/game/sim/enemies'
import { createNav, hasLineOfSight } from '@/game/world/nav'
import { CELL, cellCenter } from '@/game/world/levelGen'

type Frozen = {
  stepFreeze(dt: number, first: boolean): void
  combat: { iframes: number; slideCd: number; power: number; maxPower: number }
}

type Fake = {
  stepSlidePounce(room: number, inRoom: boolean): boolean
  onWayInto(room: number, x: number, z: number): boolean
}

describe('the slide lesson\'s pounce, in the Wake-Up Call', () => {
  const map = generateWakeUpCall(1)
  const plan = planWalkthrough(map)
  const room = plan.gates.find(g => g.steps.includes('slide'))!.room
  const door = map.doors[map.rooms[room]!.door]!
  const ox = door.axis === 'x' ? door.dir : 0
  const oz = door.axis === 'z' ? door.dir : 0

  it('the forced slide covers the whole rest of the leap: its landing cannot hit', () => {
    // Held at 47 % of a 20 m leap.
    const air = hopperLeapTime(20)
    const e = { sx: 0, sz: 0, tx: 20, tz: 0, st: air * 0.47 }
    const m = Object.assign(Object.create(Mission.prototype) as Record<string, unknown>, {
      slideCue: e, slideCueDone: false, freeze: { shot: { kind: 'lesson' }, end: () => {} },
      input: { slideQueued: true, anyPressed: true }, combat: { iframes: 0, slideCd: 3, power: 0, maxPower: 100 },
      writeHud: () => {}
    }) as unknown as Frozen
    m.stepFreeze(1 / 60, true)
    expect(m.combat.iframes).toBeGreaterThan(air - e.st)
    expect([m.combat.slideCd, m.combat.power]).toEqual([0, 100])
  })

  it('the way in is the doorway and the corridor cell before it, not the room before', () => {
    const m = Object.assign(Object.create(Mission.prototype) as Record<string, unknown>, { map }) as unknown as Fake
    const at = (n: number) => m.onWayInto(room, cellCenter(door.i - ox * n), cellCenter(door.j - oz * n))
    expect([at(0), at(1)]).toEqual([true, true])
    expect(at(2)).toBe(false)
    expect(m.onWayInto(room, cellCenter(door.i + ox * 4), cellCenter(door.j + oz * 4))).toBe(false)
  })

  it('a spot straight in from the open doorway sees the corridor: the pounce has its line', () => {
    const nav = createNav(map)
    const sx = cellCenter(door.i) + ox * 18
    const sz = cellCenter(door.j) + oz * 18
    for (let n = 0; n <= 1; n++) {
      expect(hasLineOfSight(nav, sx, sz, cellCenter(door.i - ox * n), cellCenter(door.j - oz * n)), `corridor cell ${n}`).toBe(true)
    }
    // …and its leap reaches that far.
    expect(Math.hypot(sx - cellCenter(door.i - ox), sz - cellCenter(door.j - oz))).toBeLessThanOrEqual(24)
    expect(CELL).toBe(3)
  })
})
