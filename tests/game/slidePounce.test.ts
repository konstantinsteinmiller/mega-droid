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
import { hud } from '@/game/state/hud'

type Cue = {
  stepSlideCue(e: unknown): void
  slideCounts(): boolean
  lessonShield(e: unknown): boolean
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

  // (Event-Analysis 2.1.3) The leap no longer freezes time: its arrows show
  // while it is in the air, a slide under it ticks the lesson off, and its
  // landing ends the Stomper's shield, slide or not.
  it('the held leap is gone: arrows while it flies, a slide under it counts, the landing ends the shield', () => {
    const air = hopperLeapTime(20)
    const e = { sx: 0, sz: 0, tx: 20, tz: 0, st: air * 0.6, state: 'act', kind: 'hopper', room }
    let froze = false
    const tr = { id: 'slide', done: new Set<string>(), counts: () => true }
    const m = Object.assign(Object.create(Mission.prototype) as Record<string, unknown>, {
      training: tr, slideCueDone: false, slideWaitAt: -1, slideCued: null, slideCue: null, slideMissed: false, time: 0,
      walk: { active: true, current: { room, steps: ['slide'] } },
      // Flux 8 m short of where it lands: no cue (playtest 2026-12-14: a dimmed
      // Space cue with the Stomper 20 m off)…
      player: { x: 12, z: 0 },
      startFreeze: () => { froze = true }
    }) as unknown as Cue
    hud.slideCue = false
    m.stepSlideCue(e)
    expect(hud.slideCue).toBe(false)
    // …under it, the cue.
    ;(m as unknown as { player: { x: number; z: number } }).player = { x: 19, z: 0.5 }
    m.stepSlideCue(e)
    expect(froze).toBe(false)
    expect(hud.slideCue).toBe(true)
    expect(m.slideCounts()).toBe(true)
    expect(m.lessonShield(e)).toBe(true)
    e.state = 'recover'
    m.stepSlideCue(e)
    expect(hud.slideCue).toBe(false)
    expect(m.lessonShield(e)).toBe(false)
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
