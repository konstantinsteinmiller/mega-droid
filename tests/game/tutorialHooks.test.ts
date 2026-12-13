// #Event-Analysis (2026-12-07): the 2.1.2 Fit test's hooks for the tutorial.
// No content cut; the way to the first boss made easier to stay on:
//   - the cliff hall (two in five main-path players lost there, its first
//     required wall-kick): a slide anywhere in a shaft's foot cell kicks, a
//     slide into the wall kicks, arrows over the shafts once the decks are
//     out, and Atlas says the kick again after a while on the hall floor;
//   - a second Core Master's power (the Ice Lance) in the Shield hall;
//   - the sky's show again as Flux walks into the Crossing hall.
import { describe, expect, it, vi } from 'vitest'
import { Color, Scene } from 'three'
import { CELL, cellCenter } from '@/game/world/levelGen'
import { generateWakeUpCall, S } from '@/game/world/stages/tutorial'
import { ClimbRun, KICK_REACH_WIDE, KICK_SIDE_WIDE } from '@/game/sim/climb'
import { DrawbridgeFeature, KICK_REMIND_AFTER, OUT_TIME } from '@/game/sim/stages/drawbridge'
import { planBorrowed } from '@/game/sim/borrowed'
import { TutorialOpening, SHIP_AT, CRASH_AT, CRASH_LEN, ENCORE_SHIP_IN, SHIP_LEN, ENCORE_HOVER_U, ENCORE_LINGER, ENCORE_SEEN_HOLD } from '@/game/sim/tutorialOpening'
import { PLAYER_R } from '@/game/sim/constants'
import { HOLO_RIM } from '@/game/fx/vexHologram'
import { body, hostFor } from './climbCheck'

const map = generateWakeUpCall(1)
const t = map.terrain!
const CLIFF = 11
const cliffShafts = (t.climbs ?? []).filter(c => c.room === CLIFF).map(c => t.ladders[c.ladders[0]!]!)
const secret = t.ladders.find(l => l.branch)!

/** Flux `out` m from a shaft's wall and `side` m along it, facing it. */
const at = (L: typeof secret, out: number, side: number) => {
  const ex = L.di ? (L.di > 0 ? (L.i + 1) * CELL : L.i * CELL) : cellCenter(L.i)
  const ez = L.dj ? (L.dj > 0 ? (L.j + 1) * CELL : L.j * CELL) : cellCenter(L.j)
  // Along the wall: (|dj|, |di|); out from it: (−di, −dj).
  return body(ex - L.di * out + Math.abs(L.dj) * side, ez - L.dj * out + Math.abs(L.di) * side, L.y0, Math.atan2(-L.di, -L.dj))
}

describe('the cliff hall, made easier to stay in', () => {
  it('has a kick shaft on each tower', () => {
    expect(cliffShafts).toHaveLength(2)
    for (const L of cliffShafts) expect(L.kick).toBe(true)
  })

  it('a slide anywhere in a shaft’s foot cell kicks, and the kick still takes Flux onto the ledge', () => {
    const run = new ClimbRun(hostFor(map, 'scrapyard'), 1)
    for (const L of cliffShafts) {
      // Where the old hologram stood a player off: a stride out and to the side.
      const p = at(L, KICK_REACH_WIDE - 0.05, KICK_SIDE_WIDE - 0.05)
      expect(run.kick(p), `shaft ${L.i},${L.j}`).toBe(true)
      const out: [number, number] = [0, 0]
      for (let f = 1; f < 60 * 20 && (p.ladder >= 0 || p.mantle > 0); f++) {
        if (p.ladder >= 0 && f % 20 === 0) run.kick(p)
        run.stepBody(p, out, 0, 0, 1 / 60, false)
        p.x = out[0]
        p.z = out[1]
      }
      expect(p.ladder).toBe(-1)
      expect(p.y).toBeCloseTo(L.y1, 1)
      expect(Math.floor(p.x / CELL)).toBe(L.i + L.di)
      expect(Math.floor(p.z / CELL)).toBe(L.j + L.dj)
    }
  })

  it('still not facing the wall, or past its foot cell: no kick', () => {
    const run = new ClimbRun(hostFor(map, 'scrapyard'), 1)
    const L = cliffShafts[0]!
    expect(run.kick({ ...at(L, 1, 0), yaw: Math.atan2(-L.di, -L.dj) + Math.PI })).toBe(false)
    expect(run.kick(at(L, KICK_REACH_WIDE + 0.3, 0))).toBe(false)
    expect(run.kick(at(L, 1, KICK_SIDE_WIDE + 0.3))).toBe(false)
  })

  it("the hidden way's tower keeps its tight reach: found by sliding at the wall itself", () => {
    const run = new ClimbRun(hostFor(map, 'scrapyard'), 1)
    expect(run.kick(at(secret, 1.8, 0))).toBe(false)
    expect(run.kick(at(secret, 1, 1.2))).toBe(false)
    expect(run.kick(at(secret, PLAYER_R + 0.3, 0))).toBe(true)
  })

  it('arrows over the shafts once the decks are out, Atlas says the kick again, and both stop once Flux is up', () => {
    const said: string[] = []
    const host = { ...hostFor(map, 'scrapyard'), say: (l: string) => { said.push(l) } }
    const f = new DrawbridgeFeature(host as never, t)
    expect(f.kicks).toHaveLength(2)
    // (The drone itself is not made here: a machine wants a DOM for its shadow.)
    ;(f as unknown as { spawned: boolean }).spawned = true
    // On the hall floor, on the near side.
    const p = body(cellCenter(32), cellCenter(21 + S), 0, 0)
    const step = (s: number) => { for (let n = 0; n < s * 60; n++) f.update(1 / 60, 0, p, true) }
    step(1)
    expect(f.kicks.every(k => !k.arrow.root.visible)).toBe(true)
    f.drones[0]!.down = true
    step(OUT_TIME + 0.5)
    expect(f.kicks.every(k => k.arrow.root.visible)).toBe(true)
    expect(said).not.toContain('hint.neon.kick')
    step(KICK_REMIND_AFTER)
    expect(said.filter(l => l === 'hint.neon.kick')).toHaveLength(1)
    // Up on a tower: done for good, even back on the floor.
    p.y = cliffShafts[0]!.y1
    step(0.5)
    p.y = 0
    step(KICK_REMIND_AFTER + 1)
    expect(f.climbed).toBe(true)
    expect(f.kicks.every(k => !k.arrow.root.visible)).toBe(true)
    expect(said.filter(l => l === 'hint.neon.kick')).toHaveLength(1)
  })
})

describe('a second power on the way', () => {
  it('the salvage bay (its cargo pod) lends the flame, the Shield hall the Ice Lance, off the way from door to door', () => {
    const spots = planBorrowed(map, { tutorial: true, owned: [], slots: [] })
    expect(spots.map(s => [s.weapon, s.room])).toEqual([['flameWave', 2], ['iceLance', 3]])
    const ice = spots[1]!
    const k = Math.floor(ice.z / CELL) * map.w + Math.floor(ice.x / CELL)
    expect(map.room[k]).toBe(3)
    // Not on the door row (j = 4) the walk from door to door takes.
    expect(Math.floor(ice.z / CELL)).not.toBe(4)
    expect(planBorrowed({ ...map, teaseCapsule: undefined, wayCapsules: undefined }, { tutorial: true })).toEqual([])
  })
})

describe("the sky's show again", () => {
  it('the encore room is the Crossing hall', () => {
    const r = map.rooms[map.encoreRoom!]!
    expect(map.encoreRoom).toBe(4)
    expect([r.x0, r.z0]).toEqual([34, 2])
  })

  it("Vex's ship crosses again (once) after the encore is asked for, and the drone bursts", () => {
    const sfx = vi.fn()
    const fx = { emit: () => {}, sparks: () => {}, flash: () => {}, orbBurst: () => {} }
    const op = new TutorialOpening(new Scene(), fx as never, sfx)
    const c = { x: 0, y: 1.6, z: 0, yaw: 0 }
    const run = (s: number) => { for (let n = 0; n < s * 60; n++) op.update(1 / 60, c) }
    run(CRASH_AT + CRASH_LEN + 2)
    const count = (n: string) => sfx.mock.calls.filter(a => a[0] === n).length
    expect([count('vexGlitch'), count('explode')]).toEqual([1, 1])
    run(30)
    op.encore()
    op.encore()
    run(ENCORE_SHIP_IN + (CRASH_AT - SHIP_AT) + CRASH_LEN + 1)
    expect([count('vexGlitch'), count('explode')]).toEqual([2, 2])
    run(30)
    expect([count('vexGlitch'), count('explode')]).toEqual([2, 2])
    op.dispose()
  })

  // Owner, 2026-12-13: the ship was gone before the room was clear. Now it
  // laughs as it comes, hangs over the fight, and leaves only once the room
  // is clear and Flux has seen it (3 s on) or 10 s have passed.
  describe('the encore ship laughs and hangs in the sky over the fight', () => {
    const make = () => {
      const fx = { emit: () => {}, sparks: () => {}, flash: () => {}, orbBurst: () => {} }
      const laugh = vi.fn()
      const op = new TutorialOpening(new Scene(), fx as never, () => {}, laugh)
      const ship = (op as unknown as { ship: { visible: boolean } }).ship
      const c = { x: 0, y: 1.6, z: 0, yaw: 0, cleared: false, inView: (): boolean => false }
      const run = (s: number) => { for (let n = 0; n < Math.round(s * 60); n++) op.update(1 / 60, c) }
      run(CRASH_AT + CRASH_LEN + 2)
      expect(laugh).not.toHaveBeenCalled()
      op.encore()
      run(ENCORE_SHIP_IN + 0.1)
      expect(laugh).toHaveBeenCalledTimes(1)
      return { op, ship, c, run }
    }
    it('stays while the room is fought, far past its old crossing', () => {
      const { ship, run } = make()
      run(SHIP_LEN * 4)
      expect(ship.visible).toBe(true)
    })
    it('leaves ENCORE_SEEN_HOLD after Flux sees it, once the room is clear', () => {
      const { ship, c, run } = make()
      run(SHIP_LEN * ENCORE_HOVER_U + 2)
      c.cleared = true
      c.inView = () => true
      run(ENCORE_SEEN_HOLD - 0.5)
      expect(ship.visible).toBe(true)
      run(1 + SHIP_LEN * (1 - ENCORE_HOVER_U) + 0.2)
      expect(ship.visible).toBe(false)
    })
    it('leaves ENCORE_LINGER after the clear, never seen', () => {
      const { ship, c, run } = make()
      run(SHIP_LEN * ENCORE_HOVER_U + 2)
      c.cleared = true
      run(ENCORE_LINGER - 0.5)
      expect(ship.visible).toBe(true)
      run(1 + SHIP_LEN * (1 - ENCORE_HOVER_U) + 0.2)
      expect(ship.visible).toBe(false)
    })
    // Owner, 2026-12-13: the hanging ship projects Vex (the Mk-I) under it,
    // dark red, mocking Flux; gone with the ship.
    it('projects Vex under itself while it hangs there, dark red, and takes him along', () => {
      const { op, ship, c, run } = make()
      const holoOf = () => (op as unknown as { holo: { root: { visible: boolean; position: { y: number } } } | null }).holo
      run(SHIP_LEN * ENCORE_HOVER_U - 1)
      expect(holoOf()?.root.visible ?? false).toBe(false)
      run(4)
      const h = holoOf()!
      expect(h.root.visible).toBe(true)
      const sp = (ship as unknown as { position: { y: number } }).position
      expect(h.root.position.y).toBeLessThan(sp.y - 3)
      expect(new Color(HOLO_RIM).r).toBeGreaterThan(new Color(HOLO_RIM).g * 4)
      expect(new Color(HOLO_RIM).getHSL({ h: 0, s: 0, l: 0 }).l).toBeLessThan(0.35)
      c.cleared = true
      run(ENCORE_LINGER + 2)
      expect(h.root.visible).toBe(false)
      op.dispose()
    })
  })
})
