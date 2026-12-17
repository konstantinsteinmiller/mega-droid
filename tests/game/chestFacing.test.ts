import { describe, expect, it } from 'vitest'
import { generateStage } from '@/game/world/stages'
import { generateWakeUpCall } from '@/game/world/stages/tutorial'
import { CELL, Cell, type MapData } from '@/game/world/levelGen'
import { SECTORS } from '@/game/data/regions'

// A chest's yaw faces the wall it backs onto (`Objectives.addChestAt`): its
// lid opens the other way. The tutorial's cliff-hall chest had it backwards
// and opened into the wall (a playtest, 2026-12-15).
describe('stage chests', () => {
  const maps: Array<[string, MapData]> = [['tutorial', generateWakeUpCall(1)]]
  for (const s of SECTORS) if (s.id !== 'scrapyard') maps.push([s.id, generateStage(s.id, 1)])

  it('open into the room: the cell in front of each is no wall', () => {
    let n = 0
    for (const [name, m] of maps) {
      for (const c of m.terrain?.chests ?? []) {
        const i = Math.floor(c.x / CELL)
        const j = Math.floor(c.z / CELL)
        const fi = i + Math.round(Math.sin(c.yaw))
        const fj = j + Math.round(Math.cos(c.yaw))
        expect(m.cell[fj * m.w + fi], `${name} chest at (${i}, ${j})`).not.toBe(Cell.Void)
        n++
      }
    }
    expect(n).toBeGreaterThan(20)
  })
})
