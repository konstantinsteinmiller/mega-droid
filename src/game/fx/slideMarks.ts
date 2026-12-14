import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, type Object3D } from 'three'
import { cellCenter, type MapData } from '../world/levelGen'
import { floorAt, STEP_UP, type Nav } from '../world/nav'
import { gameText } from '../../i18n/gameText'

/**
 * ─── "SLIDE!" floor marks (playtest 2026-12-14) ──────────────────────────────
 *
 * The edge-leap (walk off a lip) only takes a landing no more than EDGE_DROP
 * under the feet (`ClimbRun.edgeLeap`): over a one-cell pit onto a ledge a
 * storey lower, a walk off the edge just falls, and only the slide's dash
 * leap gets across. On Blaze's catwalks players walked off the level gaps
 * fine and fell into the lava at the deep one, with nothing to tell the two
 * apart. Before each such crossing lies a mark — two chevrons toward the gap
 * and the word — so it reads as a different move. One mark per run of lip
 * cells (the middle one), not one per cell.
 *
 * The mark is a decal: it floats DECAL_UP over the floor, writes no depth and
 * pulls toward the camera with polygonOffset, so it never fights the floor.
 */

/** The edge-leap's deepest landing (m, `climb.ts` EDGE_DROP), and the deepest a
 *  dash leap is marked for (m). */
export const WALK_DROP = 1.6
export const SLIDE_DROP = 6.5
/** The mark's side (m) and its lift over the floor (m). */
const MARK_SIZE = 2.2
export const DECAL_UP = 0.06

export interface SlideSpot {
  x: number
  z: number
  y: number
  /** Toward the gap (yaw 0 faces −z). */
  yaw: number
}

/** The take-offs a slide is for: a floor cell, one pit cell, then a floor
 *  more than WALK_DROP and at most SLIDE_DROP under it. Runs of such cells
 *  side by side (same way, same heights) give one spot, their middle. */
export const slideSpots = (map: MapData, nav: Nav): SlideSpot[] => {
  const t = map.terrain
  if (!t?.pit) return []
  const { w, h } = map
  const floor = (i: number, j: number, under?: number): number =>
    i < 0 || j < 0 || i >= w || j >= h || t.pit[j * w + i] || !map.cell[j * w + i] ? -Infinity : floorAt(nav, cellCenter(i), cellCenter(j), under)
  const hits: Array<{ i: number; j: number; di: number; dj: number; y0: number; y1: number }> = []
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const y0 = floor(i, j)
      if (y0 === -Infinity) continue
      for (const [di, dj] of DIRS) {
        const pi = i + di
        const pj = j + dj
        if (pi < 0 || pj < 0 || pi >= w || pj >= h || !t.pit[pj * w + pi]) continue
        const y1 = floor(i + 2 * di, j + 2 * dj, y0 + STEP_UP)
        if (y1 === -Infinity || y0 - y1 <= WALK_DROP || y0 - y1 > SLIDE_DROP) continue
        hits.push({ i, j, di, dj, y0, y1 })
      }
    }
  }
  // Runs along the lip (perpendicular to the leap): one spot each.
  const out: SlideSpot[] = []
  const used = new Set<number>()
  hits.forEach((a, n) => {
    if (used.has(n)) return
    const run = [a]
    used.add(n)
    // Along the lip: +x/−x for a leap along z, +z/−z for one along x.
    const ax = a.dj ? 1 : 0
    const az = a.di ? 1 : 0
    for (let grew = true; grew;) {
      grew = false
      hits.forEach((b, m) => {
        if (used.has(m) || b.di !== a.di || b.dj !== a.dj || Math.abs(b.y0 - a.y0) > 0.01 || Math.abs(b.y1 - a.y1) > 0.01) return
        if (run.some(r => (ax ? r.j === b.j && Math.abs(r.i - b.i) === 1 : r.i === b.i && Math.abs(r.j - b.j) === 1) && (ax || az))) {
          run.push(b)
          used.add(m)
          grew = true
        }
      })
    }
    run.sort((p, q) => (ax ? p.i - q.i : p.j - q.j))
    const mid = run[Math.floor((run.length - 1) / 2)]!
    const x = cellCenter(mid.i)
    const z = cellCenter(mid.j)
    out.push({ x, z, y: mid.y0, yaw: Math.atan2(-mid.di, -mid.dj) })
  })
  return out
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const

/** The mark's picture: two amber chevrons pointing up the canvas (toward the
 *  gap) over the word, in the player's language. */
const markTexture = (): CanvasTexture => {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.lineJoin = 'round'
  g.lineCap = 'round'
  g.strokeStyle = '#ffd84a'
  g.lineWidth = 18
  for (const y of [40, 92]) {
    g.beginPath()
    g.moveTo(58, y + 44)
    g.lineTo(128, y)
    g.lineTo(198, y + 44)
    g.stroke()
  }
  const word = gameText('combat.slideMark', 'SLIDE!')
  let size = 54
  g.font = `900 ${size}px system-ui, sans-serif`
  while (g.measureText(word).width > 236 && size > 22) g.font = `900 ${(size -= 2)}px system-ui, sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineWidth = 8
  g.strokeStyle = '#141a33'
  g.strokeText(word, 128, 204)
  g.fillStyle = '#ffd84a'
  g.fillText(word, 128, 204)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

/** Lay a mark at each wide leap's take-off; returns them (for disposal). */
export const buildSlideMarks = (
  map: MapData, nav: Nav, parentAt: (x: number, z: number) => Object3D
): Mesh[] => {
  const spots = slideSpots(map, nav)
  if (!spots.length || typeof document === 'undefined') return []
  const geo = new PlaneGeometry(MARK_SIZE, MARK_SIZE).rotateX(-Math.PI / 2)
  const mat = new MeshBasicMaterial({
    map: markTexture(), transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  })
  return spots.map(s => {
    const m = new Mesh(geo, mat)
    m.position.set(s.x, s.y + DECAL_UP, s.z)
    // The plane's top edge (−z before the turn) faces the gap.
    m.rotation.y = s.yaw
    m.renderOrder = 3
    parentAt(s.x, s.z).add(m)
    return m
  })
}
