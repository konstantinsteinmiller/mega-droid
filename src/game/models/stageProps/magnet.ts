import { Group, Mesh, type BufferGeometry } from 'three'
import { merge, slab, tapered, xform } from '../kit'
import { toonVC } from '../toon'
import { PlateMark } from './plate'
import { buildWallTarget, type WallTarget } from './wallTarget'

/**
 * The Polarity Works' props (`sim/stages/magnet.ts`):
 *
 *  - a magnet rail's floor: a steel strip with raised edge rails and a field
 *    of chevrons that scroll the way it pulls, red (north) or blue (south) —
 *    the colour and the arrows both say which way Flux will be dragged;
 *  - its polarity panel: a plate on a wall, a horseshoe magnet in a
 *    lit ring in the colour of the rail's pull now. Shoot it to flip.
 *
 * The arrows are the floor marks' own lane (`plate.ts`): one quad per rail (no textures, nothing
 * per step but two uniforms).
 */

export const NORTH = '#ff4a5e'
export const SOUTH = '#5a8cff'

const STEEL = '#59607a'
const EDGE = '#a7afc4'
const COIL = '#c8843c'

export interface MagnetRailMesh {
  root: Group
  mark: PlateMark
}

/** A block standing on the rail's floor, its sides leaning in by `lean` (m) to
 *  its top; no underside: 10 triangles. */
const block = (w: number, h: number, d: number, hex: string, lean: number): BufferGeometry =>
  tapered(slab(-w / 2, w / 2, 0, h, -d / 2, d / 2, hex, 'xXYzZ'), 1 - 2 * lean / w, 1 - 2 * lean / d)

/** A rail's solid parts over w × d m: the steel strip, a kerb along each longer
 *  side and coils set into the kerbs. All flat faces: small, low and only ever
 *  seen from above (rounded, the longest rail had 2,346 triangles). */
export const magnetRailParts = (w: number, d: number): BufferGeometry[] => {
  const along = w >= d
  const long = (along ? w : d) - 0.1
  const wide = (along ? d : w) / 2 - 0.15
  const parts: BufferGeometry[] = [block(w - 0.1, 0.06, d - 0.1, STEEL, 0.02)]
  const put = (g: BufferGeometry, u: number, v: number): void => {
    parts.push(xform(g, along ? [u, 0, v] : [v, 0, u], along ? [0, 0, 0] : [0, Math.PI / 2, 0]))
  }
  const n = Math.max(2, Math.round(long / 1.5))
  for (const s of [-1, 1]) {
    put(block(long, 0.15, 0.2, EDGE, 0.035), 0, s * wide)
    for (let k = 0; k < n; k++) put(block(0.34, 0.175, 0.26, COIL, 0.04), ((k + 0.5) / n - 0.5) * long, s * wide)
  }
  return parts
}

/** The floor of a rail over the rectangle (x0, z0)–(x1, z1) at height y. */
export const buildMagnetRail = (x0: number, z0: number, x1: number, z1: number, y: number): MagnetRailMesh => {
  const w = x1 - x0
  const d = z1 - z0
  const root = new Group()
  root.position.set((x0 + x1) / 2, y, (z0 + z1) / 2)
  root.add(new Mesh(merge(magnetRailParts(w, d)), toonVC()))
  const mark = new PlateMark('lane', w - 0.02, d - 0.02, NORTH)
  mark.mesh.position.y = 0.075
  root.add(mark.mesh)
  return { root, mark }
}

/** Point a rail's arrows along world (dx, dz) in `color`; `hot` 0..1: a flip is coming. */
export const setRailPull = (m: MagnetRailMesh, dx: number, dz: number, color: string, time: number, hot = 0): void => {
  m.mark.color.set(color)
  m.mark.way(dx, dz, 1).set(1, time, hot)
}

export type PolarityPanelMesh = WallTarget

/** A polarity panel facing +Z (`wallTarget.ts`). */
export const buildPolarityPanel = (): PolarityPanelMesh => buildWallTarget('magnet', NORTH)

export const setPanelColor = (p: PolarityPanelMesh, color: string, bright = 1): void => {
  p.ring.color.set(color).multiplyScalar(bright)
}
