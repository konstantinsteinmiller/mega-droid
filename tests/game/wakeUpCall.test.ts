import { describe, expect, it } from 'vitest'
import { generateWakeUpCall, TUTORIAL_STEPS, S } from '@/game/world/stages/tutorial'
import { planWalkthrough } from '@/game/sim/walkthrough'
import { createNav, floorAt, walkStep } from '@/game/world/nav'
import { planDecor } from '@/game/world/decor'
import { climbProblems } from './climbCheck'
import { CELL, Cell, cellCenter, corridorMouth } from '@/game/world/levelGen'

// Mission 1 is a built stage: its lessons in a fixed order (charge, crate,
// block, the gap, the chest, the slide), three fighting rooms (two rotor
// drones; a running wheel and a Shield Trooper; a crate golem), the Repair
// Gel corridor into the breather (a whole room between its trap and the boss
// door), and a spiked one-cell gap that only an edge-leap crosses.
describe('Wake-Up Call (the built tutorial)', () => {
  const map = generateWakeUpCall(1)

  it('teaches its rooms in order, then three fighting rooms, the breather right before the boss', () => {
    const plan = planWalkthrough(map)
    expect(plan.gates.map(g => g.steps)).toEqual(TUTORIAL_STEPS)
    expect(map.doors[plan.gates[plan.gates.length - 1]!.door]!.boss).toBe(true)
    expect(map.walkCast!.slice(7, 10)).toEqual([['*heli', '*burst', '*armored', '*repair'], ['roller', 'trooper'], ['golem']])
  })

  it('puts the Repair Gel corridor into the breather, a whole room before the boss door', () => {
    const plan = planWalkthrough(map)
    expect(plan.gel).not.toBeNull()
    const g = plan.gates[plan.gel!.gate]!
    expect(plan.gates[plan.gel!.gate + 1]!.steps).toContain('rest')
    // The corridor runs long: the plate is well before the door into the breather.
    const door = map.doors[g.door]!
    expect(Math.hypot(cellCenter(door.i) - cellCenter(plan.gel!.spot.i), cellCenter(door.j) - cellCenter(plan.gel!.spot.j))).toBeGreaterThanOrEqual(CELL)
    expect(map.doors[g.door]!.boss).toBeFalsy()
  })

  it("has no edge-leap gap (that lesson was cut): its one pit is the cliff hall's, crossed on drawbridges (#215)", () => {
    const t = map.terrain!
    const cliff = 11
    expect(map.rooms[cliff]!.role).toBe('combat')
    // Every pit cell is in the cliff hall, and every floor outside it is level.
    for (let k = 0; k < t.pit.length; k++) if (t.pit[k]) expect(map.room[k], `cell ${k}`).toBe(cliff)
    expect(t.pit.some(Boolean)).toBe(true)
    expect(TUTORIAL_STEPS.flat()).not.toContain('gap')
  })

  it('the cliff hall: a pit nine metres wide, two drawbridges across it, a drone to shoot, a tuned buster in a chest (#215)', () => {
    const t = map.terrain!
    expect(map.rooms[12]!.role).toBe('boss')
    expect(map.doors[map.rooms[12]!.door]!.boss).toBe(true)
    expect(t.drawbridges).toHaveLength(2)
    for (const d of t.drawbridges!) {
      expect(d.n).toBe(3)
      expect(d.room).toBe(11)
      // The deck's cells are pit, level with the tower's top, a wall-kick up.
      for (let n = 0; n < d.n; n++) expect(t.pit[(d.j + d.dj * n) * map.w + d.i + d.di * n]).toBe(1)
      expect(d.y).toBeGreaterThan(1)
    }
    // One drone for both; it hovers across the cliff from the towers.
    expect(new Set(t.drawbridges!.map(d => d.drone.x)).size).toBe(1)
    expect(t.drawbridges![0]!.drone.x).toBeGreaterThan(cellCenter(t.drawbridges![0]!.i + 2))
    // Both towers are a wall-kick (a tier-0 climb): the first teaches it.
    expect(t.climbs!.filter(c => !c.extra).map(c => c.tier)).toEqual([0, 0])
    expect(t.ladders.filter(l => l.kick)).toHaveLength(3) // …and the hidden way's (#220)
    const chest = t.chests!.find(c => c.room === 11)!
    expect(chest.loot).toMatchObject({ rarity: 'tuned', slot: 'buster' })
  })

  // #Event-Analysis 2026-12-05: the pad is no longer walled in (the Fit
  // test's top quit point); the charge lesson has a room of its own.
  it('opens the start pad onto the charge room, whose window looks into the sealed boss arena', () => {
    const plan = planWalkthrough(map)
    const pad = map.rooms[plan.gates[0]!.room]!
    expect(pad.role).toBe('start')
    expect(plan.gates[0]!.steps).toEqual(['clear'])
    expect(plan.gates[1]!.steps).toEqual(['charge'])
    // The pad's door out leads into the charge room, and the charge pose stands in it.
    const charge = plan.gates[1]!.room
    expect(map.doors[plan.gates[0]!.door]!.to).toBe(charge)
    const at = map.chargeAt!
    expect(map.room[Math.floor(at.z / CELL) * map.w + Math.floor(at.x / CELL)]).toBe(charge)
    // The boss window: four cells of the charge room's north wall, open to the void.
    const w = map.terrain!.windows!.filter(q => q.show === 'boss')
    expect(w).toHaveLength(4)
    for (const q of w) {
      expect(q.room).toBe(charge)
      expect(map.cell[(q.j - 1) * map.w + q.i]).toBe(Cell.Void)
    }
    // The weapon tease: off the pad since 2026-12-08 (too much at once there),
    // and since Event-Analysis 2.1.3 out of the charge room too, in the mouth
    // of the burning cargo pod in the salvage bay's north wall.
    const tc = map.teaseCapsule!
    const bay = plan.path[2]!
    expect(map.room[Math.floor(tc.z / CELL) * map.w + Math.floor(tc.x / CELL)]).toBe(bay)
    expect(map.cargoPod!.room).toBe(bay)
  })

  it("finds a corridor's mouth for every door, whichever way it runs", () => {
    for (const d of map.doors) {
      const at = corridorMouth(map, d)
      const di = d.axis === 'x' ? at.n : 0
      const dj = d.axis === 'z' ? at.n : 0
      const i = Math.floor((at.x - di * 0.1) / CELL)
      const j = Math.floor((at.z - dj * 0.1) / CELL)
      // Just past the mouth: the corridor. Just before it: the room the door leaves.
      expect(map.cell[j * map.w + i], `door ${d.id}`).toBe(Cell.Corridor)
      expect(map.room[(j + dj) * map.w + i + di], `door ${d.id}`).toBe(d.from)
    }
  })

  it('every room has spots for its cast, and the start pad is in the start room', () => {
    for (const r of map.rooms) expect(r.spots.length, `room ${r.id}`).toBeGreaterThan(4)
    const i = Math.floor(map.start.x / 3)
    const j = Math.floor(map.start.z / 3)
    expect(map.rooms[map.room[j * map.w + i]!]!.role).toBe('start')
  })
})

// ─── The hidden way (#220) ───────────────────────────────────────────────────

describe('Wake-Up Call: the hidden way (#220)', () => {
  const map = generateWakeUpCall(1)
  const t = map.terrain!
  const plan = planWalkthrough(map)
  const idx = (i: number, j: number) => j * map.w + i
  const den = map.rooms.findIndex((r, id) => id > 12 && r.w === 12 && r.h === 7)
  const supply = map.rooms.findIndex((r, id) => id > 12 && r.w === 26 && r.h === 3)

  /** Cells reached from the start: walk (a step up, any drop down), the kicks when `kicks`. */
  const reach = (kicks: boolean): Set<number> => {
    const hops = new Map<number, number[]>()
    if (kicks) for (const l of t.ladders) if (l.kick) hops.set(idx(l.i, l.j), [idx(l.i + l.di, l.j + l.dj)])
    const seen = new Set<number>()
    const stack = [Math.floor(map.start.z / CELL) * map.w + Math.floor(map.start.x / CELL)]
    while (stack.length) {
      const k = stack.pop()!
      if (seen.has(k)) continue
      seen.add(k)
      const i = k % map.w
      const j = (k - i) / map.w
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const ni = i + di
        const nj = j + dj
        if (ni < 0 || nj < 0 || ni >= map.w || nj >= map.h) continue
        if (map.cell[idx(ni, nj)] === Cell.Void || t.pit[idx(ni, nj)]) continue
        if (walkStep(map, i, j, ni, nj)) stack.push(idx(ni, nj))
      }
      for (const n of hops.get(k) ?? []) stack.push(n)
    }
    return seen
  }

  it('a kick-high tower in the Crossing hall, taught by nothing: no hologram, no climb of the plan\'s', () => {
    const l = t.ladders.find(x => x.kick && map.room[idx(x.i, x.j)] === 4)!
    expect(l).toBeTruthy()
    expect(l.y1 - l.y0).toBe(1.5)
    expect(t.climbs!.filter(c => c.extra)).toHaveLength(1)
    // The plan's order is kept: the cliff hall's practice towers come first (the lesson hologram is theirs).
    expect(t.climbs![0]!.extra).toBeFalsy()
  })

  it('two rooms of its own, off the path, and a long corridor between them down the east edge', () => {
    expect(den).toBeGreaterThan(12)
    expect(supply).toBeGreaterThan(den)
    for (const r of [den, supply]) expect(plan.path).not.toContain(r)
    expect(t.sections[den]).toBe('hall')
    const d1 = map.doors.find(d => d.to === den)!
    expect(d1.from).toBe(4)
    const long = map.doors.find(d => d.from === den && d.to === supply)!
    expect(Math.abs(long.j - (map.rooms[den]!.z0 + map.rooms[den]!.h))).toBeGreaterThanOrEqual(18)
  })

  it('only a climber gets in: the kick up, then everything down to the cliff hall\'s ledge, no walk back up', () => {
    const walk = reach(false)
    const kicked = reach(true)
    for (const r of [den, supply]) {
      const R = map.rooms[r]!
      const any = (s: Set<number>) => { for (let j = R.z0; j < R.z0 + R.h; j++) for (let i = R.x0; i < R.x0 + R.w; i++) if (s.has(idx(i, j))) return true; return false }
      expect(any(walk), `room ${r} without the kick`).toBe(false)
      expect(any(kicked), `room ${r}`).toBe(true)
    }
    // The ledge in the cliff hall: a kick high, reached; the hall below it too.
    // (Rows from the Store room on sit S lower since the Perfect Block room, Event-Analysis 2.1.3.)
    expect(kicked.has(idx(31, 25 + S))).toBe(true)
    expect(t.floor[idx(31, 25 + S)]).toBe(1.5)
    expect(kicked.has(idx(31, 24 + S))).toBe(true)
    // Down is a step, back up is none.
    expect(walkStep(map, 31, 25 + S, 31, 24 + S)).toBe(true)
    expect(walkStep(map, 31, 24 + S, 31, 25 + S)).toBe(false)
    // The cliff hall keeps its one door in (the ledge's doorway is a second way into it, `shortcut`).
    expect(map.doors.filter(d => d.to === 11 && !d.shortcut)).toHaveLength(1)
    expect(map.doors.filter(d => d.to === 11 && d.shortcut)).toHaveLength(1)
    expect(map.rooms[11]!.door).toBe(map.doors.find(d => d.to === 11 && !d.shortcut)!.id)
  })

  it('casts a golem, a roller and two drones in the first room, two cannons and a Hardhat in the long one', () => {
    const cast = map.sideCast!
    expect(cast[den]!.filter(c => !c.leash).map(c => c.kind).sort()).toEqual(['golem', 'heli', 'heli', 'roller'])
    expect(cast[supply]!.map(c => c.kind).sort()).toEqual(['hardhat', 'turret', 'turret'])
    for (const c of [...cast[den]!.filter(c => !c.leash), ...cast[supply]!]) {
      const r = map.rooms[map.room[idx(c.i, c.j)]!]!
      expect(r === map.rooms[den] || r === map.rooms[supply]).toBe(true)
      expect(t.pit[idx(c.i, c.j)]).toBe(0)
    }
    // Its lamp puzzle: three lamps on the first room's walls, a prize behind a false wall.
    const s = t.secrets!.find(x => x.room === den)!
    expect(s.kind).toBe('lights')
    expect(s.buttons).toHaveLength(3)
  })

  it('the long east corridor holds two Hardhats and two supply crates, all on its floor', () => {
    const lane = map.sideCast![den]!.filter(c => c.leash)
    expect(lane.map(c => c.kind)).toEqual(['hardhat', 'hardhat'])
    expect(map.sideCrates).toHaveLength(2)
    for (const c of [...lane, ...map.sideCrates!]) {
      expect(c.i).toBe(55)
      expect(c.j).toBeGreaterThanOrEqual(9)
      expect(c.j).toBeLessThanOrEqual(27 + S)
      expect(t.pit[idx(c.i, c.j)]).toBe(0)
    }
    // A crate sits off the centre line, so the corridor stays passable beside it.
    for (const c of map.sideCrates!) expect(Math.abs(c.ox)).toBeLessThan(1.2)
  })

  it('the long room has a row of cranes over it, each with a crate, and two harmless blue drones', () => {
    expect(t.craneRooms).toEqual([supply])
    const cranes = planDecor(map, 'scrapyard').cranes.filter(c => c.room === supply)
    expect(cranes.length).toBeGreaterThanOrEqual(3)
    expect(cranes.every(c => c.carry === 'crate')).toBe(true)
    // Side by side along the room, none over another.
    const R = map.rooms[supply]!
    const spans = cranes.map(c => [c.x0, c.x1]).sort((a, b) => a[0]! - b[0]!)
    expect(spans[0]![0]).toBe(R.x0 * CELL)
    expect(spans[spans.length - 1]![1]).toBe((R.x0 + R.w) * CELL)
    for (let n = 1; n < spans.length; n++) expect(spans[n]![0]).toBe(spans[n - 1]![1])
    expect(t.dummyDrones).toHaveLength(2)
    for (const d of t.dummyDrones!) expect(d.room).toBe(supply)
  })
})

describe('Wake-Up Call: the hidden tower is a real wall-kick (#220)', () => {
  it('readable, reachable, bare and climbable with the game\'s own body, at a slow beat too', () => {
    const m = generateWakeUpCall(1)
    const extra = m.terrain!.climbs!.findIndex(c => c.extra)
    expect(extra).toBeGreaterThanOrEqual(0)
    const problems = climbProblems(m, 'scrapyard', 'tutorial', true).filter(p => p.includes(`climb ${extra} `))
    expect(problems).toEqual([])
  })
})
