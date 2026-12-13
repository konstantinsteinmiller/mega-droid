// @vitest-environment jsdom
// (Event-Analysis 2.1.3) The perfect block is no longer a forced, frozen
// lesson in the Shield hall: it is taught in an optional room off it. Its
// door stands in the hall's south wall, to the right of the way through the
// hall (the way on is ahead, behind the hall's Trooper), in the training
// livery, a wall screen looping the move beside it. Inside: the block
// hologram, and a Trooper rooted to its spot with three times the health.

import { describe, expect, it, vi } from 'vitest'

// The real rigs bake canvas textures jsdom cannot draw (as walkthrough.test.ts).
vi.mock('@/game/sim/enemies', () => ({
  createEnemy: (kind: string, level: number, x: number, z: number, room: number) => ({
    id: Math.random(), kind, level, x, z, y: 0, room, hp: 30, maxHp: 30, state: 'idle', awake: false, boss: false, yaw: 0
  })
}))

const { generateWakeUpCall } = await import('@/game/world/stages/tutorial')
const { createNav } = await import('@/game/world/nav')
const { CELL, Cell } = await import('@/game/world/levelGen')
const { planWalkthrough, doorwayOf } = await import('@/game/sim/walkthrough')
const { spawnTutorial, TUTORIAL_HP_MUL } = await import('@/game/sim/spawn')
const { SCREEN_W, BEZEL_PAD, BEZEL_D } = await import('@/game/fx/blockScreen')
const { PIPE_OFF, PIPE_R } = await import('@/game/world/wallPipe')

describe('the Perfect Block room', () => {
  const map = generateWakeUpCall(1)
  const plan = planWalkthrough(map)
  const br = map.blockRoom!
  const hall = plan.gates[3]!.room

  it('is a room off the Shield hall, off the walkthrough, behind a training door', () => {
    expect(br).toBeTruthy()
    expect(plan.path).not.toContain(br.room)
    const d = map.doors[br.door]!
    expect(d.training).toBe(true)
    expect(d.boss).toBe(false)
    expect(d.from).toBe(hall)
    expect(d.to).toBe(br.room)
    // Nothing else leads in or out: a dead end.
    expect(map.doors.filter(x => x.to === br.room || x.from === br.room)).toHaveLength(1)
    expect(map.cell[d.j * map.w + d.i]).toBe(Cell.Corridor)
  })

  it("stands to the right of the way through the hall, never on it", () => {
    const d = map.doors[br.door]!
    const [ix, iz] = doorwayOf(map, hall)
    const out = map.doors[plan.gates[3]!.door]!
    const ox = (out.i + 0.5) * CELL
    const oz = (out.j + 0.5) * CELL
    const tx = (d.i + 0.5) * CELL
    const tz = (d.j + 0.5) * CELL
    // Facing from the way in toward the way out: right of that line (three.js: x right of -z).
    const fx = ox - ix
    const fz = oz - iz
    const cross = fx * (tz - iz) - fz * (tx - ix)
    expect(cross).toBeGreaterThan(0)
    expect(out.id).not.toBe(d.id)
  })

  it('hangs its screen on the hall wall beside the door, inside the hall, clear of the doorway', () => {
    const d = map.doors[br.door]!
    const s = br.screen
    const R = map.rooms[hall]!
    const half = SCREEN_W / 2 + BEZEL_PAD
    expect(s.x - half).toBeGreaterThan(R.x0 * CELL)
    expect(s.x + half).toBeLessThan(d.i * CELL)
    // Off the wall face, toward the hall: the bezel's back (BEZEL_D behind the
    // root) clear of the wall rail (0.18 proud) and a wall pipe (0.25), the
    // bracket reaching back to the wall.
    expect(s.z).toBeLessThan((R.z0 + R.h) * CELL)
    expect((R.z0 + R.h) * CELL - s.z).toBeCloseTo(s.off, 6)
    expect(s.off - BEZEL_D).toBeGreaterThan(PIPE_OFF + PIPE_R)
    expect(s.off).toBeLessThan(0.5)
    // The wall behind it is wall all along.
    for (let i = Math.floor((s.x - half) / CELL); i <= Math.floor((s.x + half) / CELL); i++) {
      expect(map.room[(R.z0 + R.h) * map.w + i]).toBe(-1)
    }
  })

  it('casts a rooted Trooper with three times the health, and plays the block hologram inside', async () => {
    const cast = await spawnTutorial(map, createNav(map), plan, 1)
    const t = cast.filter(e => e.room === br.room)
    expect(t.map(e => e.kind)).toEqual(['trooper'])
    expect(t[0]!.rooted).toBe(true)
    expect(t[0]!.maxHp).toBe(Math.round(30 * TUTORIAL_HP_MUL * 3))
    const R = map.rooms[br.room]!
    const inRoom = (x: number, z: number) => x > R.x0 * CELL && x < (R.x0 + R.w) * CELL && z > R.z0 * CELL && z < (R.z0 + R.h) * CELL
    expect(inRoom(br.holo.x, br.holo.z)).toBe(true)
    expect(inRoom(t[0]!.x, t[0]!.z)).toBe(true)
  })
})
