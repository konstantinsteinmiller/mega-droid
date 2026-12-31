// @vitest-environment jsdom
// The platforms that move, drop or bite (`models/stageProps/plate.ts`): no two
// solid faces in one plane, and the small boxes they are made of reach their
// own corners. And the floor's marks lie on the water, where there is some.
import { describe, expect, it } from 'vitest'
import { Mesh, ShaderMaterial, type BufferGeometry, type Material, type Object3D } from 'three'
import { buildCrumble } from '@/game/models/stageProps/crumble'
import { buildDrawbridge } from '@/game/models/stageProps/drawbridge'
import { buildCart, buildMineCart, buildShockPanel } from '@/game/models/stageProps/rail'
import { buildMagnetRail, magnetRailParts } from '@/game/models/stageProps/magnet'
import { THEMES } from '@/game/world/themes'
import { rbox } from '@/game/models/kit'
import { FloorMarkers } from '@/game/fx/markers'
import { coplanarPairs } from './coplanar'

const solid = (root: Object3D): BufferGeometry[] => {
  root.updateMatrixWorld(true)
  const out: BufferGeometry[] = []
  root.traverse((o) => {
    const m = o as Mesh
    if (!m.isMesh || !m.visible || m.renderOrder < 0) return
    const mat = m.material as Material
    if (mat.transparent || mat instanceof ShaderMaterial || mat.polygonOffset) return
    out.push(m.geometry.clone().applyMatrix4(m.matrixWorld))
  })
  return out
}

describe('platforms', () => {
  it('have no two solid faces in one plane', () => {
    const theme = Object.values(THEMES)[0]!
    for (const [name, m] of Object.entries({
      crumble: buildCrumble(1, 1), wide: buildCrumble(1, 3), bridge: buildDrawbridge(2, 6), cart: buildCart(theme),
      mineCart: buildMineCart(theme), shock: buildShockPanel(3), rail: buildMagnetRail(0, 0, 0, 9, 0)
    })) {
      const parts = solid(m.root)
      expect(parts.length, name).toBeGreaterThan(0)
      expect(coplanarPairs(parts).slice(0, 3), name).toEqual([])
    }
  })

  it('a magnet rail costs little, part by part no two faces in one plane', () => {
    for (const [w, d] of [[33, 12], [12, 33], [6, 12], [15, 6]] as const) {
      const parts = magnetRailParts(w, d)
      expect(coplanarPairs(parts).slice(0, 3), `${w} × ${d}`).toEqual([])
      expect(parts.reduce((n, g) => n + g.index!.count / 3, 0)).toBeLessThanOrEqual(480)
    }
  })

  it('a four-sided box fills its box: corners on the corners', () => {
    const g = rbox(2, 1, 1, 0.1, 4, 4)
    g.computeBoundingBox()
    const p = g.getAttribute('position')
    let far = 0
    for (let k = 0; k < p.count; k++) far = Math.max(far, Math.min(Math.abs(p.getX(k)) / 1, Math.abs(p.getZ(k)) / 0.5))
    expect(far).toBeGreaterThan(0.85)
  })
})

describe('the marks on the floor', () => {
  it('lie on the water, rise and fall with it', () => {
    const m = new FloorMarkers()
    let deep = 0
    m.water = (x) => (x > 0 ? deep : 0)
    m.spawn(3, 0, 2, 5)
    m.spawn(-3, 0, 2, 5)
    const [wet, dry] = m.root.children as [Mesh, Mesh]
    for (const d of [0, 0.4, 0.2, 0]) {
      deep = d
      m.update(0.1, 0)
      expect(wet.position.y).toBeCloseTo(d ? d + 0.06 : 0.03)
      expect(dry.position.y).toBeCloseTo(0.03)
      // (The water is drawn third)
      expect(wet.renderOrder > 3).toBe(d > 0)
    }
  })
})
