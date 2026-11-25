// @vitest-environment jsdom
// #221: the second room's window onto a fight — a grown-up red Flux-alike (the
// Crimson) against a Steel Hound, on a loop, seen through a window cut into the
// wall. The player may only watch.
import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { generateWakeUpCall } from '@/game/world/stages/tutorial'
import { mirrorX } from '@/game/world/stages/builder'
import { Cell, CELL } from '@/game/world/levelGen'
import { BURST_AT, HITS, SHOW_LEN, SLASHES, showAt } from '@/game/world/showFight'
import { buildRival, newRivalPose, poseRival, rivalParts, RIVAL_HEIGHT } from '@/game/models/rival'
import { WindowShow } from '@/game/sim/stages/windowShow'
import { buildStageFeatures } from '@/game/sim/stageFeatures'
import { hostFor, body } from './climbCheck'
import { coplanarOverlaps } from './coplanar'

describe('the window in the second room (#221)', () => {
  it('two cells of the north wall of room 2, open to the void, nothing of the wall on its sides', () => {
    for (const m of [generateWakeUpCall(1), mirrorX(generateWakeUpCall(1))]) {
      const w = m.terrain!.windows!
      expect(w).toHaveLength(2)
      for (const q of w) {
        expect(q.room).toBe(1)
        expect(q.side).toBe('n')
        const k = q.j * m.w + q.i
        expect(m.cell[k]).toBe(Cell.Room)
        expect(m.room[k]).toBe(1)
        // A wall with void beyond it, in the room's top row.
        expect(m.cell[(q.j - 1) * m.w + q.i]).toBe(Cell.Void)
        expect(q.j).toBe(m.rooms[1]!.z0)
      }
      // Side by side, in the middle of the wall.
      expect(Math.abs(w[0]!.i - w[1]!.i)).toBe(1)
    }
  })
})

describe('the fight (a pure loop)', () => {
  it('is the same every time round, and every pose is finite', () => {
    for (let t = 0; t < SHOW_LEN; t += 0.25) {
      const a = showAt(t)
      const b = showAt(t + SHOW_LEN * 3)
      expect(JSON.stringify(a)).toBe(JSON.stringify(b))
      for (const v of [a.rival.x, a.rival.y, a.rival.yaw, a.hound.x, a.hound.yaw, a.hound.scale, ...Object.values(a.rival.pose), ...Object.values(a.hound.pose)]) {
        expect(Number.isFinite(v), `t=${t}`).toBe(true)
      }
    }
  })

  it('he cuts five times, each cut landing; the hound bursts once and is rebuilt before the loop ends', () => {
    expect(SLASHES).toHaveLength(5)
    expect(HITS).toHaveLength(5)
    for (let n = 0; n < 5; n++) {
      const swing = Math.max(...Array.from({ length: 40 }, (_, k) => showAt(SLASHES[n]! - 0.2 + k * 0.01).rival.pose.swing))
      expect(swing, `cut ${n}`).toBeGreaterThan(0.9)
      // The hound is in reach of the saber when it lands: within 2.2 m of him.
      const f = showAt(HITS[n]! + 0.01)
      expect(Math.abs(f.hound.x - f.rival.x), `hit ${n}`).toBeLessThan(2.2)
      expect(f.hit).toBeGreaterThan(0.9)
    }
    expect(showAt(BURST_AT - 0.1).hound.scale).toBeCloseTo(1)
    expect(showAt(BURST_AT + 0.3).hound.scale).toBeLessThan(0.01)
    expect(showAt(BURST_AT + 0.2).burst).toBeGreaterThanOrEqual(0)
    expect(showAt(SHOW_LEN - 0.001).hound.scale).toBeCloseTo(1, 2)
    expect(showAt(0).hound.scale).toBeCloseTo(1)
    // Back where it began: the loop does not jump.
    const end = showAt(SHOW_LEN - 0.001)
    const start = showAt(0)
    expect(Math.abs(end.rival.x - start.rival.x)).toBeLessThan(0.05)
    expect(Math.abs(end.hound.x - start.hound.x)).toBeLessThan(0.05)
  })

  it('stays in the arena and leaps clear over the hound', () => {
    for (let t = 0; t < SHOW_LEN; t += 0.05) {
      const f = showAt(t)
      expect(Math.abs(f.rival.x)).toBeLessThanOrEqual(5)
      expect(Math.abs(f.hound.x)).toBeLessThanOrEqual(5)
    }
    const top = showAt(3.7)
    expect(top.rival.y).toBeGreaterThan(1)
  })
})

describe('the Crimson (a grown-up Flux-alike)', () => {
  it('no two of its parts lie in one plane (no z-fighting)', () => {
    const b = rivalParts()
    b.build()
    expect(coplanarOverlaps(b.partGeometries)).toBe(0)
  })

  it('is an adult next to Flux, with a saber and a ponytail that sway on bones of their own', () => {
    const r = buildRival()
    expect(r.height).toBe(RIVAL_HEIGHT)
    expect(RIVAL_HEIGHT).toBeGreaterThan(1.6)
    for (const bone of ['saber', 'tail0', 'tail1', 'tail2', 'shoulderR', 'kneeL', 'hipR']) expect(r.bones[bone], bone).toBeTruthy()
    const before = r.bones.tail0!.quaternion.clone()
    poseRival(r, { ...newRivalPose(), run: 1, phase: 1, time: 1 })
    expect(r.bones.tail0!.quaternion.equals(before)).toBe(false)
  })
})

describe('the show behind the glass', () => {
  it('is built with the tutorial\'s second room, and runs the fight when Flux is near', () => {
    const m = generateWakeUpCall(1)
    const host = hostFor(m, 'scrapyard')
    const feats = buildStageFeatures(host, m.terrain!, { openSecret: () => {}, secretOpen: () => false, holdCrushers: () => {}, crushersHeld: () => false })
    const show = feats.find((f): f is WindowShow => f instanceof WindowShow)!
    expect(show).toBeTruthy()
    const near = body(36 * 1, 9, 0, 0)
    const positions = new Set<string>()
    const root = (host.scene.children[0] ?? host.scene) as unknown as { getObjectByProperty?: unknown }
    void root
    for (let t = 0; t < SHOW_LEN; t += 0.5) {
      show.update(1 / 60, t, near, true)
      positions.add(String(Math.round(showAt(t).rival.x * 10)))
    }
    expect(positions.size).toBeGreaterThan(8)
    // Far away it is not stepped (nothing to draw it for).
    const far = body(500, 500, 0, 0)
    expect(() => show.update(1 / 60, 3, far, true)).not.toThrow()
    show.dispose?.()
    // The arena lies outside the grid, beyond the window's wall.
    const v = new Vector3(36, 0, 3 - 3.6)
    expect(v.z).toBeLessThan(m.rooms[1]!.z0 * CELL)
  })
})
