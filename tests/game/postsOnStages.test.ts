// A stage's mesh draws a pilaster on every wall corner and two posts at each
// doorway (`climbMesh.ts`); the nav's posts (`Nav.posts`) are what a shot and a
// glance bump into. They were built for flat maps only, so on a stage a shot
// (and the targeting's sight test) flew straight through a doorway's post or a
// corner pilaster: Flux hit machines through a column he could see.

import { describe, expect, it } from 'vitest'
import { CELL, Cell } from '@/game/world/levelGen'
import { createNav, hasLineOfSight } from '@/game/world/nav'
import { generateStage, type StageSector } from '@/game/world/stages'

const stage = (sector: string, seed: number) => generateStage(sector as StageSector, seed)

/** Distance from (px, pz) to the segment a→b. */
const segDist = (ax: number, az: number, bx: number, bz: number, px: number, pz: number): number => {
  const dx = bx - ax
  const dz = bz - az
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(ax + dx * t - px, az + dz * t - pz)
}

describe('posts on a stage map', () => {
  for (const [sector, seed] of [['scrapyard', 0], ['scrapyard', 3], ['cryo', 1]] as const) {
    it(`${sector} #${seed}: no clear line runs through a doorway post or a wall-corner pilaster`, () => {
      const map = stage(sector, seed)
      expect(map.terrain).toBeTruthy()
      const nav = createNav(map)
      expect(nav.posts).toBeTruthy()
      const W1 = map.w + 1
      // Every drawn post: the door frames' (0.4) and the corner pilasters' (0.3).
      const posts: Array<[number, number, number]> = []
      for (let j = 0; j <= map.h; j++) {
        for (let i = 0; i <= map.w; i++) {
          const r = nav.posts![j * W1 + i]!
          if (r > 0) posts.push([i * CELL, j * CELL, r])
        }
      }
      expect(posts.length).toBeGreaterThan(10)
      // The door posts are among them.
      expect(posts.some(p => p[2] >= 0.4)).toBe(true)
      let tried = 0
      let n = 0
      for (const [px, pz, r] of posts) {
        for (let k = 0; k < 40; k++, n++) {
          // A deterministic fan of lines passing within the post's drawn radius.
          const ang = (n * 2.399963) % (Math.PI * 2)
          const off = ((n * 0.618034) % 1 - 0.5) * 2 * r * 0.8
          const cx = px - Math.sin(ang) * off
          const cz = pz + Math.cos(ang) * off
          const ax = cx - Math.cos(ang) * 2
          const az = cz - Math.sin(ang) * 2
          const bx = cx + Math.cos(ang) * 2
          const bz = cz + Math.sin(ang) * 2
          if (segDist(ax, az, bx, bz, px, pz) > r * 0.85) continue
          tried++
          expect(hasLineOfSight(nav, ax, az, bx, bz), `line through the post at ${px},${pz}`).toBe(false)
        }
      }
      expect(tried).toBeGreaterThan(200)
    })
  }

  it('a corridor\'s straight joints stay bare (the mesh draws no pilaster there)', () => {
    const map = stage('scrapyard', 0)
    const nav = createNav(map)
    const W1 = map.w + 1
    const walk = (i: number, j: number) => i >= 0 && j >= 0 && i < map.w && j < map.h && map.cell[j * map.w + i] !== Cell.Void
    let joints = 0
    for (let j = 1; j < map.h; j++) {
      for (let i = 1; i < map.w; i++) {
        const tl = walk(i - 1, j - 1), tr = walk(i, j - 1), bl = walk(i - 1, j), br = walk(i, j)
        if (+tl + +tr + +bl + +br !== 2 || !((tl && tr) || (bl && br) || (tl && bl) || (tr && br))) continue
        const cs = [tl && map.cell[(j - 1) * map.w + i - 1], tr && map.cell[(j - 1) * map.w + i], bl && map.cell[j * map.w + i - 1], br && map.cell[j * map.w + i]].filter(Boolean)
        if (!cs.every(c => c === Cell.Corridor)) continue
        joints++
        // Unless a door frame's post stands there.
        const r = nav.posts![j * W1 + i]!
        expect(r === 0 || r >= 0.4).toBe(true)
      }
    }
    expect(joints).toBeGreaterThan(0)
  })
})
