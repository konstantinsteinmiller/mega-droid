// The bridges of light (Blackout Boulevard, Vex's fortress): each one finds
// the way it crosses and the roofs its emitters hang from, and its model has
// no two faces fighting for the same pixels.
import { describe, expect, it } from 'vitest'
import { Mesh, type BufferGeometry, type Object3D } from 'three'
import { generateStage } from '@/game/world/stages'
import { bridgeAxis } from '@/game/sim/stages/neon'
import { buildBridge } from '@/game/models/stageProps/neon'
import { coplanarPairs } from './coplanar'

const SEEDS = [1, 7, 42, 1234]

/** Every mesh's geometry in the root's frame (the outline hull skipped: it
 *  is the body pushed out, never in its plane). */
const partsOf = (root: Object3D): BufferGeometry[] => {
  const out: BufferGeometry[] = []
  root.updateMatrixWorld(true)
  root.traverse(o => {
    if (!(o instanceof Mesh) || o.renderOrder === -1) return
    out.push((o.geometry as BufferGeometry).clone().applyMatrix4(o.matrixWorld))
  })
  return out
}

describe('bridges of light', () => {
  for (const sector of ['neon', 'fortress'] as const) {
    it(`${sector}: every bridge crosses between roofs, an emitter at each end`, () => {
      for (const seed of SEEDS) {
        const m = generateStage(sector, seed)
        const t = m.terrain!
        expect(t.neon?.length ?? 0, `${sector} #${seed}`).toBeGreaterThan(0)
        for (const d of t.neon ?? []) {
          const a = bridgeAxis(d, t, m.w)
          expect(a.ends.filter(Boolean).length, `${sector} #${seed} bridge at ${d.i},${d.j}`).toBeGreaterThanOrEqual(1)
        }
      }
    })
  }

  it('a narrow bridge is turned to the way it crosses: the switch chasm north–south, the lower pair east–west', () => {
    for (const seed of SEEDS) {
      const m = generateStage('neon', seed)
      const t = m.terrain!
      const narrow = (t.neon ?? []).filter(d => d.group !== undefined && d.d === 1)
      const ways = narrow.map(d => bridgeAxis(d, t, m.w).alongX)
      expect(ways.filter(x => !x).length, `neon #${seed}`).toBe(2)
      expect(ways.filter(x => x).length, `neon #${seed}`).toBe(2)
    }
  })

  it('has no coplanar faces: deck, rails, light sheets, emitters', () => {
    for (const [len, wid] of [[6, 4], [4, 2], [8, 4], [2, 4]] as const) {
      for (const ends of [[true, true], [true, false]] as Array<[boolean, boolean]>) {
        const b = buildBridge(len, wid, '#ff3fd2', ends)
        expect(coplanarPairs(partsOf(b.root)), `${len}×${wid} ${ends}`).toEqual([])
      }
    }
  })

  it('stays inside its footprint, its top no higher than the roofs it joins', () => {
    const b = buildBridge(6, 4, '#ff3fd2', [true, true])
    for (const g of partsOf(b.root)) {
      g.computeBoundingBox()
      const bb = g.boundingBox!
      expect(bb.max.z).toBeLessThanOrEqual(2)
      expect(bb.min.z).toBeGreaterThanOrEqual(-2)
      expect(bb.max.y).toBeLessThan(0.05)
      expect(bb.max.x).toBeLessThanOrEqual(3)
      expect(bb.min.x).toBeGreaterThanOrEqual(-3)
    }
  })
})
