// @vitest-environment jsdom
// (Owner, 2026-12-15) "The shield crest on the wall with the explanation of
// the perfect block actually does grab the players attention and lead to the
// player trying out the shield himself, place such animated shields for all
// lesson rooms with the same level of polish": the charged shot, the slide
// dodge, the wall-kick climb and the copied weapon (the room behind the boss)
// each get the Perfect Block screen's twin, looping the move with its input.

import { describe, expect, it, vi } from 'vitest'

vi.mock('@/game/sim/enemies', () => ({
  createEnemy: (kind: string, level: number, x: number, z: number, room: number) => ({
    id: Math.random(), kind, level, x, z, y: 0, room, hp: 30, maxHp: 30, state: 'idle', awake: false, boss: false, yaw: 0
  })
}))

const { generateWakeUpCall } = await import('@/game/world/stages/tutorial')
const { CELL, Cell } = await import('@/game/world/levelGen')
const { planDecor } = await import('@/game/world/decor')
const { planWalkthrough } = await import('@/game/sim/walkthrough')
const { SCREEN_W, BEZEL_PAD, BEZEL_D } = await import('@/game/fx/blockScreen')
const { PIPE_OFF, PIPE_R } = await import('@/game/world/wallPipe')
const { LESSON_LOOP, LESSON_PRESS, LESSON_CAPTION, lessonInputDown } = await import('@/game/fx/lessonScreen')
const en = (await import('@/i18n/locales/en')).default as Record<string, unknown>

const map = generateWakeUpCall(1)
const plan = planWalkthrough(map)
const cellAt = (x: number, z: number) => map.cell[Math.floor(z / CELL) * map.w + Math.floor(x / CELL)]
const roomAt = (x: number, z: number) => map.room[Math.floor(z / CELL) * map.w + Math.floor(x / CELL)]

describe('the lesson wall screens', () => {
  const screens = map.lessonScreens ?? []

  it('one for each move the walk teaches past the block: charge, slide, wall-kick, the copied weapon', () => {
    expect(screens.map(s => s.kind).sort()).toEqual(['charge', 'kick', 'slide', 'weapon'])
    // The charge and the slide in the walkthrough's own lesson rooms.
    const gateOf = (step: string) => plan.gates.find(g => g.steps.includes(step as never))?.room
    expect(screens.find(s => s.kind === 'charge')!.room).toBe(gateOf('charge'))
    expect(screens.find(s => s.kind === 'slide')!.room).toBe(gateOf('slide'))
    // The wall-kick's: the room of the tier-0 climb (its hologram's).
    const kick = map.terrain!.climbs!.find(c => c.tier === 0)!
    expect(screens.find(s => s.kind === 'kick')!.room).toBe(kick.room)
    // The weapon's: the lesson room behind the boss.
    expect(screens.find(s => s.kind === 'weapon')!.room).toBe(map.exit!.room)
  })

  for (const kind of ['charge', 'slide', 'kick', 'weapon'] as const) {
    it(`${kind}: on a bare wall of its room, facing in, clear of every doorway, the wall pipe and the room's props`, () => {
      const s = screens.find(x => x.kind === kind)!
      const nx = Math.sin(s.yaw)
      const nz = Math.cos(s.yaw)
      const ax = Math.cos(s.yaw)
      const az = -Math.sin(s.yaw)
      const half = SCREEN_W / 2 + BEZEL_PAD
      for (let t = -half; t <= half + 1e-6; t += 0.2) {
        const x = s.x + ax * t
        const z = s.z + az * t
        // Behind it: wall (no doorway, no corridor) the whole width.
        expect(cellAt(x - nx * (s.off + 0.2), z - nz * (s.off + 0.2)), `${kind} at ${t.toFixed(1)}`).toBe(Cell.Void)
        // In front: its room's floor.
        expect(roomAt(x + nx * 0.8, z + nz * 0.8), `${kind} at ${t.toFixed(1)}`).toBe(s.room)
        expect(cellAt(x + nx * 0.8, z + nz * 0.8)).toBe(Cell.Room)
      }
      // Off the wall face as the Shield hall's: clear of the rail and a wall pipe.
      expect(s.off - BEZEL_D).toBeGreaterThan(PIPE_OFF + PIPE_R)
      // No doorway within a cell of it along the wall.
      for (const d of map.doors) {
        const dx = (d.i + 0.5) * CELL - s.x
        const dz = (d.j + 0.5) * CELL - s.z
        const along = Math.abs(dx * ax + dz * az)
        const out = Math.abs(dx * nx + dz * nz)
        if (out < CELL) expect(along, `${kind}: door ${d.id}`).toBeGreaterThan(half + 0.3)
      }
      // No wall prop of the room's set dressing on that stretch of wall.
      for (const p of planDecor(map, 'scrapyard').props) {
        const dx = p.x - s.x
        const dz = p.z - s.z
        if (Math.abs(dx * nx + dz * nz) > 1.2) continue
        expect(Math.abs(dx * ax + dz * az), `${kind}: ${p.kind}`).toBeGreaterThan(half + 0.4)
      }
      expect(s.y).toBeCloseTo(2.0, 6)
    })
  }

  it('each loop presses its input once at the move (the charge: a tap, then the hold), and lets go before it ends', () => {
    for (const kind of ['charge', 'slide', 'kick', 'weapon'] as const) {
      const L = LESSON_LOOP[kind]
      const presses = LESSON_PRESS[kind]
      expect(presses.length).toBe(kind === 'charge' ? 2 : 1)
      for (const [a, b] of presses) {
        expect(a).toBeGreaterThan(0.3)
        expect(b).toBeGreaterThan(a)
        expect(b).toBeLessThan(L - 0.5)
        expect(lessonInputDown(kind, (a + b) / 2)).toBe(true)
      }
      expect(lessonInputDown(kind, 0.05)).toBe(false)
      expect(lessonInputDown(kind, L - 0.1)).toBe(false)
    }
    // The charge's hold is long (a full charge), its tap short.
    const [tap, hold] = LESSON_PRESS.charge
    expect(tap![1] - tap![0]).toBeLessThan(0.25)
    expect(hold![1] - hold![0]).toBeGreaterThan(1)
  })

  it('names its move in the player\'s language (train.screen.*)', () => {
    const screen = ((en.train as Record<string, unknown>).screen as Record<string, string>)
    for (const kind of ['charge', 'slide', 'kick', 'weapon'] as const) {
      const [key, fallback] = LESSON_CAPTION[kind]
      expect(key).toBe(`train.screen.${kind}`)
      expect(screen[kind]).toBe(fallback)
    }
  })
})
