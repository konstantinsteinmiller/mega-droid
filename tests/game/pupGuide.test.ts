// #223 (owner, 2026-12-16): the scrap pup leads the Wake-Up Call's walk from
// the start pad's door to the cliff hall. Its way (`sim/pupGuide.ts`) must be
// floor all along — never through a wall, a prop or a pit (but the one leap
// over the cliff) — wait inside the room before each door, and end on the
// cliff's far ledge, outside the arena.
import { describe, expect, it } from 'vitest'
import { generateWakeUpCall } from '@/game/world/stages/tutorial'
import { createNav, isSolidAt } from '@/game/world/nav'
import { CELL } from '@/game/world/levelGen'
import { planWalkthrough } from '@/game/sim/walkthrough'
import { buildGuideRoute, guideAt, guideBlock, guideProgress, guideTarget, GUIDE_LEAD } from '@/game/sim/pupGuide'

const map = generateWakeUpCall(1)
const nav = createNav(map)
const plan = planWalkthrough(map)!
const route = buildGuideRoute(map, plan.path)!
const roomOf = (x: number, z: number) => map.room[Math.floor(z / CELL) * map.w + Math.floor(x / CELL)]
const pit = (x: number, z: number) => !!map.terrain?.pit[Math.floor(z / CELL) * map.w + Math.floor(x / CELL)]

describe('the guide dog\'s way', () => {
  it('runs from the pad door, through every door of the walk up to the cliff hall, and ends on its far ledge', () => {
    expect(route).toBeTruthy()
    const doors = route.pts.filter(q => q.door >= 0)
    const k = plan.path.indexOf(map.pupGuide!.room)
    expect(doors).toHaveLength(k)
    // Each wait point sits in the room before its door; the first door is the pad's.
    doors.forEach((q, n) => expect(roomOf(q.x, q.z)).toBe(plan.path[n]))
    expect(route.firstDoor).toBe(doors[0]!.door)
    expect(roomOf(route.pts[0]!.x, route.pts[0]!.z)).toBe(plan.path[0])
    // It starts behind the pad door, in the next room.
    const st = guideAt(route, route.startS, { x: 0, z: 0, leap: -1 })
    expect(roomOf(st.x, st.z)).toBe(plan.path[1])
    const end = route.pts[route.pts.length - 1]!
    expect(roomOf(end.x, end.z)).toBe(map.pupGuide!.room)
    const arena = map.rooms.find(r => r.role === 'boss')!.id
    expect(roomOf(end.x, end.z)).not.toBe(arena)
  })

  it('is open floor every 20 cm, but over the cliff\'s one leap', () => {
    const at = { x: 0, z: 0, leap: -1 }
    const bad: string[] = []
    let leapt = 0
    for (let s = 0; s <= route.endS; s += 0.2) {
      guideAt(route, s, at)
      if (at.leap >= 0) {
        if (pit(at.x, at.z)) leapt++
        continue
      }
      if (isSolidAt(nav, at.x, at.z) || pit(at.x, at.z) || roomOf(at.x, at.z) === undefined) bad.push(`${s.toFixed(1)} m (${at.x.toFixed(1)}, ${at.z.toFixed(1)})`)
    }
    expect(bad).toEqual([])
    // The leap does cross the pit.
    expect(leapt).toBeGreaterThan(5)
  })

  it('knows where Flux is along it, and holds the pup short of a shut door ahead of it, not one behind', () => {
    const q = route.pts[2]!
    const pr = guideProgress(route, q.x, q.z, q.s)
    expect(pr.d).toBeLessThan(0.01)
    expect(pr.s).toBeCloseTo(q.s, 3)
    // The pad door open, every other shut.
    const open = (id: number) => id === route.firstDoor
    expect(guideBlock(route, 0, open)).toBe(q.s)
    // The lead: GUIDE_LEAD ahead, never past the shut door.
    expect(guideTarget(route, 1, 1, open)).toBe(1 + GUIDE_LEAD)
    expect(guideTarget(route, q.s - 1, q.s - 1, open)).toBe(q.s)
    // Past a door that shut behind it (the gel corridor's slams): on it goes.
    expect(guideTarget(route, q.s + 2, q.s + 2, (id) => id !== q.door)).toBe(q.s + 2 + GUIDE_LEAD)
  })
})
