// The rank boards on the lab's wall (owner, 2026-12-31): where they hang, how
// the camera frames them, which places each shows.
import { describe, expect, it } from 'vitest'
import { AIRLOCK_END, BOARDS_SPOT, DOOR_HALF, LAB_POSTS, LAB_R, LAB_WALK_R, PAD_POSTS, POI_BY_ID, POSTS, WALLS, poiAt, zoneAt } from '@/game/world/hubLayout'
import { BOARD_A, BOARD_R, FACE_OVER, LAB_BOARDS, boardFov, boardShot, boardsFor, facePx, singleBoard } from '@/game/world/labBoards'
import { PER_BOARD, boardSlices } from '@/game/state/hubBoards'
import { newWalker, stepWalker, walkRoute } from '@/game/sim/hubWalk'
import { routeTo } from '@/game/world/hubLayout'

const corners = (i: number, over = FACE_OVER): Array<[number, number, number]> => {
  const b = LAB_BOARDS[i]!
  return [-1, 1].flatMap(sx => [-1, 1].map((sy): [number, number, number] => {
    const lx = (sx * (b.w + over)) / 2
    return [b.x + Math.cos(b.yaw) * lx, b.y + (sy * b.h) / 2, b.z - Math.sin(b.yaw) * lx]
  }))
}

describe('the boards on the wall', () => {
  it('hang out of Flux\'s reach, inside the wall, clear of the door and of each other', () => {
    for (const i of [0, 1, 2]) for (const [x, y, z] of corners(i)) {
      const r = Math.hypot(x, z)
      expect(r).toBeGreaterThan(LAB_WALK_R)
      expect(r).toBeLessThan(LAB_R)
      expect(y).toBeGreaterThan(0.6)
      expect(!(Math.abs(x) < DOOR_HALF + 0.4 && z > 0)).toBe(true)
    }
    // Their edges, by angle round the lab, never meet
    const span = (i: number) => corners(i, 0.3).map(([x, , z]) => (Math.atan2(z, x) + Math.PI * 2) % (Math.PI * 2))
    expect(Math.max(...span(0))).toBeLessThan(Math.min(...span(1)))
    expect(Math.max(...span(1))).toBeLessThan(Math.min(...span(2)))
  })

  it('are a station in the lab: Flux reaches it from the pad, the table, the door and the hall', () => {
    const p = POI_BY_ID.records
    expect(Math.atan2(p.z, p.x)).toBeCloseTo(BOARD_A)
    expect(zoneAt(p.ax, p.az)).toBe('lab')
    for (const post of [...LAB_POSTS, ...PAD_POSTS]) expect(Math.hypot(post.x - p.ax, post.z - p.az)).toBeGreaterThan(post.r + 0.6)
    for (const [x, z] of [[0, 0], [0, -2.3], [3, 2], [-2.4, -4.5], [2.2, -4.4], [0, 6.5], [0, AIRLOCK_END + 5], [7, 21.7]] as const) {
      const w = newWalker(x, z, 0)
      walkRoute(w, routeTo(x, z, p), p.yaw + Math.PI)
      let t = 0
      for (; t < 20 && !w.arrived; t += 1 / 60) stepWalker(w, { moveX: 0, moveY: 0, camYaw: 0, free: true, funnel: { x: 0, z0: 3.5, z1: 7.4, reach: 3.6 } }, 1 / 60, WALLS, POSTS)
      expect(poiAt(w.x, w.z)?.id, `from ${x}, ${z}: at ${w.x.toFixed(1)}, ${w.z.toFixed(1)}`).toBe('records')
      expect(Math.hypot(w.x - BOARDS_SPOT.x, w.z - BOARDS_SPOT.z)).toBeLessThan(1)
    }
  })
})

describe('the camera on them', () => {
  const inView = (aspect: number, focus: number, which: readonly number[], i: number): boolean => {
    const s = boardShot(aspect, focus, which)
    const f = [s.tx - s.x, s.tz - s.z]
    const l = Math.hypot(f[0]!, f[1]!)
    const [fx, fz] = [f[0]! / l, f[1]! / l]
    const tv = Math.tan((boardFov(aspect) / 360) * Math.PI)
    return corners(i).every(([x, y, z]) => {
      const [dx, dz] = [x - s.x, z - s.z]
      const depth = dx * fx + dz * fz
      return depth > 1 && Math.abs(-dx * fz + dz * fx) / depth <= tv * aspect && Math.abs(y - s.y) / depth <= tv
    })
  }
  it.each([2.4, 2.16, 16 / 9, 4 / 3, 1.2])('shows all three on a wide screen (%f)', (aspect) => {
    expect(singleBoard(aspect)).toBe(false)
    for (const i of [0, 1, 2]) expect(inView(aspect, 1, [0, 1, 2], i)).toBe(true)
  })
  it.each([0.46, 0.56, 0.75, 1])('shows the one in focus on a tall one (%f), and stays in the lab', (aspect) => {
    for (const i of [0, 1, 2]) expect(inView(aspect, i, [0, 1, 2], i)).toBe(true)
    const s = boardShot(aspect, 1, [0, 1, 2])
    expect(Math.hypot(s.x, s.z)).toBeLessThan(3)
  })
  it('knows how sharp a face has to be painted: about the width of a phone it fills', () => {
    const px = facePx(390 / 844, 844 * 3, [0, 1, 2])
    expect(px).toBeGreaterThan(390 * 3 * 0.85)
    expect(px).toBeLessThan(390 * 3)
  })
  it('hangs only the middle board where there is no list to show', () => {
    expect(boardsFor(true)).toEqual([0, 1, 2])
    expect(boardsFor(false)).toEqual([1])
    expect(BOARD_R).toBeGreaterThan(LAB_WALK_R)
  })
})

describe('which places a board shows', () => {
  const of = (n: number, own = -1) => boardSlices(n, own).map(s => [s.from, s.to, s.around])
  it('1–10 in the middle, 11–20 left, 21–30 right', () => {
    expect(of(100)).toEqual([[10, 20, false], [0, 10, false], [20, 30, false]])
    expect(of(100, 4)).toEqual(of(100))
    expect(of(100, 29)).toEqual(of(100))
  })
  it('the ten round the player once they are further down the list', () => {
    expect(of(100, 30)[2]).toEqual([25, 35, true])
    expect(of(100, 44)[2]).toEqual([39, 49, true])
    expect(of(100, 99)[2]).toEqual([90, 100, true])
    for (let own = 30; own < 100; own++) {
      const { from, to } = boardSlices(100, own)[2]!
      expect(own).toBeGreaterThanOrEqual(from)
      expect(own).toBeLessThan(to)
      expect(to - from).toBe(PER_BOARD)
    }
  })
  it('a short list leaves the outer boards short or empty', () => {
    expect(of(13)).toEqual([[10, 13, false], [0, 10, false], [20, 13, false]])
  })
})
