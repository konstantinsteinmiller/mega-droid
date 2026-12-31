import { BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, PlaneGeometry } from 'three'
import { bbox, bcyl, bhoop, gem8, lathe, paint, plate, ring4, slab, stripUv, tapered, topDisc, xform, type Faces, type V3 } from './kit'
import {
  AIRLOCK_END, AIRLOCK_HALF, DOOR_H, DOOR_HALF, GATE_DEPTH, GATE_HALF, HALL_END, HALL_H, HALL_HALF, LAB_R,
  NICHE_DEPTH, NICHE_HALF, ROWS, TABLE_R, TABLE_Z, rowZ, type Poi
} from '../world/hubLayout'
import { LAB_BOARDS } from '../world/labBoards'
import type { SectorId } from '../world/themes'

/**
 * ─── The Deployment Hall's set (#173) ────────────────────────────────────────
 *
 * Geometry only, painted and placed, as part lists: the hub mode puts them all
 * into ONE mesh (`labSkin.ts`: one draw for everything that never moves), and
 * the z-fighting test (`tests/game/hubHall.test.ts`) reads the same lists for
 * coplanar faces.
 *
 * The look is the lab's: deep blue panels, gunmetal trim, cyan light strips
 * and the warm yellow of the lab's console lamps — so the hall reads as the
 * lab grown long.
 *
 * Cut from flat faces (owner, 2026-12-27: the lab drew 540,000 triangles, most
 * of them round edges nobody saw). Machines are bevelled boxes and drums
 * (`bbox`, `bcyl`), walls only the faces that can be seen from inside, and
 * what is long is cut where one room of the hall ends (`HALL_CUTS`), so the
 * rooms out of view are left out of the draw.
 *
 * Layering rule (the one that keeps it free of z-fighting): every flat face
 * that sits on another stands at least 2 cm proud of it, and two faces of the
 * same plane only ever meet edge to edge.
 */

export interface Parts {
  /** Toon-shaded, no outline (the architecture). */
  plain: BufferGeometry[]
  /** Toon-shaded and outlined (props). */
  toon: BufferGeometry[]
  /** Unlit glow (strips, screens, lamps). */
  glow: BufferGeometry[]
  /** Unlit and out of the fog's reach (the night, Vex's spire). */
  sky?: BufferGeometry[]
}

export const newParts = (): Parts => ({ plain: [], toon: [], glow: [] })

export const C = {
  floor: '#3a5088',
  floorAlt: '#33477c',
  seam: '#141c38',
  wall: '#3d5898',
  wallLow: '#25376b',
  wallHi: '#6a8ee0',
  trim: '#3a5a9a',
  steel: '#5d6a82',
  steelHi: '#8a97ad',
  gun: '#3b4458',
  dark: '#1d2438',
  ink: '#141a33',
  pearl: '#e6eaf2',
  cyan: '#7ff4ff',
  cyanDeep: '#4fd8ff',
  yellow: '#ffd84a',
  amber: '#ffb04a',
  red: '#ff2d3f'
} as const

/** Where one room of the lab ends and the next begins (z, m): the lab, the
 *  airlock, each row of niches, the gate. */
export const HALL_CUTS: readonly number[] = [
  LAB_R + 0.7, AIRLOCK_END, ...Array.from({ length: ROWS - 1 }, (_, r) => (rowZ(r) + rowZ(r + 1)) / 2), HALL_END - 0.5
]

/** Something long along the hall, from z0 to z1, a piece to each room. */
const lengths = (z0: number, z1: number): Array<[number, number]> => {
  const at = [z0, ...HALL_CUTS.filter(c => c > z0 + 0.01 && c < z1 - 0.01), z1]
  return at.slice(1).map((z, k) => [at[k]!, z])
}

/** A bevelled box, painted and placed. */
const block = (w: number, h: number, d: number, bevel: number, hex: string, p: V3, r?: V3): BufferGeometry =>
  xform(paint(bbox(w, h, d, bevel), hex), p, r ?? [0, 0, 0])
/** A bevelled drum, painted and placed. */
export const drum = (r: number, h: number, bevel: number, segs: number, hex: string, p: V3, rot?: V3): BufferGeometry =>
  xform(paint(bcyl(r, h, bevel, segs), hex), p, rot ?? [0, 0, 0])

/** A wall block's faces: its body shading from the dark skirting up into the
 *  panel blue, and a lighter band along its top. */
const wallBlock = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, faces: Faces, out: BufferGeometry[]): void => {
  const top = Math.max(y0 + 0.5, y1 - 0.42)
  out.push(slab(x0, x1, y0, top, z0, z1, y => (y < y0 + 0.5 ? C.wallLow : C.wall), faces))
  out.push(slab(x0, x1, top, y1, z0, z1, C.wallHi, faces.replace('y', '')))
}

// ─── The floor ───────────────────────────────────────────────────────────────

const TILE = 2
const TILE_GAP = 0.05

/** Floor tiles as loose quads (a seam shows between them, over the dark base):
 *  one geometry to each room. */
const tiles = (x0: number, x1: number, z0: number, z1: number, out: BufferGeometry[]): void => {
  const rows = new Map<number, Array<[number, number, number, number, string]>>()
  for (let x = x0; x < x1 - 1e-6; x += TILE) {
    for (let z = z0; z < z1 - 1e-6; z += TILE) {
      const zb = Math.min(z1, z + TILE)
      const room = HALL_CUTS.findIndex(c => (z + zb) / 2 < c)
      if (!rows.has(room)) rows.set(room, [])
      rows.get(room)!.push([x + TILE_GAP, Math.min(x1, x + TILE) - TILE_GAP, z + TILE_GAP, zb - TILE_GAP, (Math.round(x / TILE) + Math.round(z / TILE)) % 2 === 0 ? C.floor : C.floorAlt])
    }
  }
  const c = new Color()
  for (const list of rows.values()) {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(list.flatMap(([a, b, q, r]) => [a, 0, r, b, 0, r, b, 0, q, a, 0, q]), 3))
    g.setAttribute('normal', new Float32BufferAttribute(list.flatMap(() => [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3))
    g.setAttribute('color', new Float32BufferAttribute(list.flatMap(([, , , , h]) => { c.set(h); return [0, 1, 2, 3].flatMap(() => [c.r, c.g, c.b]) }), 3))
    g.setIndex(list.flatMap((_, k) => [0, 1, 2, 0, 2, 3].map(i => k * 4 + i)))
    out.push(g)
  }
}

// ─── The hall ────────────────────────────────────────────────────────────────

/** A square rib arching over the hall, as seen from below: its underside and
 *  its two flanks (`RIB_SEGS` × 6 triangles). `a` its half-span, `b` its rise. */
const RIB_SEGS = 12
const rib = (a: number, b: number, thick: number, wide: number): BufferGeometry => {
  const pos: number[] = []
  const nor: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const under = new Color(C.steelHi)
  const flank = new Color(C.steel)
  // Four lines along it, each corner twice: for the underside and for a flank
  const lines: Array<[out: number, z: number, n: number, c: Color]> = [
    [-1, -1, 0, under], [-1, 1, 0, under], [-1, -1, -1, flank], [1, -1, -1, flank], [-1, 1, 1, flank], [1, 1, 1, flank]
  ]
  for (let k = 0; k <= RIB_SEGS; k++) {
    const t = (k / RIB_SEGS) * Math.PI
    const [x, y] = [Math.cos(t) * a, Math.sin(t) * b]
    const l = Math.hypot(Math.cos(t) * b, Math.sin(t) * a)
    const [nx, ny] = [Math.cos(t) * b / l, Math.sin(t) * a / l]
    for (const [o, z, n, c] of lines) {
      pos.push(x + nx * o * thick / 2, y + ny * o * thick / 2, z * wide / 2)
      nor.push(...(n ? [0, 0, n] : [-nx, -ny, 0]))
      col.push(c.r, c.g, c.b)
    }
  }
  for (let k = 0; k < RIB_SEGS; k++) {
    const [p, q] = [k * 6, k * 6 + 6]
    // (Counter-clockwise from below for the underside, from outside for a flank)
    for (const [i, j, flip] of [[0, 1, 1], [2, 3, 0], [4, 5, 1]] as const) {
      if (flip) idx.push(p + i, p + j, q + j, p + i, q + j, q + i)
      else idx.push(p + i, q + j, p + j, p + i, q + i, q + j)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  return g
}

/** The arch rib's rise over the wall tops. */
export const ARCH_RISE = 2.4

/** The shell: floors, walls with their niches, the airlock, ribs and the gate's
 *  niche. Of every wall only what can be seen from the walkway. */
export const buildHallShell = (): Parts => {
  const p = newParts()
  const W = HALL_HALF
  const D = HALL_HALF + NICHE_DEPTH
  const BACK = 0.5
  const H = HALL_H
  const NH = 4.8
  const zEnd = HALL_END + GATE_DEPTH
  // Floor: a dark base under the whole hall and the airlock (its top 3 cm
  // under the tiles: the seams), and the tiles on the walkway and in the niches.
  for (const [z0, z1] of lengths(LAB_R + 0.7, zEnd + BACK - 0.05)) p.plain.push(slab(-D - BACK, D + BACK, -0.4, -0.03, z0, z1, C.seam, 'Y'))
  tiles(-W, W, AIRLOCK_END, HALL_END, p.plain)
  tiles(-AIRLOCK_HALF, AIRLOCK_HALF, LAB_R + 0.7, AIRLOCK_END, p.plain)
  tiles(-GATE_HALF, GATE_HALF, HALL_END, zEnd, p.plain)
  for (let r = 0; r < ROWS; r++) {
    const z = rowZ(r)
    tiles(W, D, z - NICHE_HALF, z + NICHE_HALF, p.plain)
    tiles(-D, -W, z - NICHE_HALF, z + NICHE_HALF, p.plain)
  }
  // The walkway's light: a dashed lane down the middle toward the gate, and
  // a thin line along each wall.
  for (let z = AIRLOCK_END + 1; z < HALL_END - 1; z += 2.2) p.glow.push(slab(-0.09, 0.09, 0.01, 0.035, z, z + 1.3, C.cyanDeep, 'Y'))
  for (const s of [-1, 1]) for (const [z0, z1] of lengths(AIRLOCK_END + 0.4, HALL_END - 0.4)) p.glow.push(slab(...span2(s, W - 0.62, W - 0.5), 0.01, 0.035, z0, z1, C.cyanDeep, 'Y'))

  for (const s of [-1, 1] as const) {
    const xs = (a: number, b: number): [number, number] => span2(s, a, b)
    /** The face toward the hall. */
    const hall = s > 0 ? 'x' : 'X'
    // The wall: deep blocks between the niches (their ends are the niches'
    // side walls), a lintel over each niche, a back wall in each.
    let z = AIRLOCK_END
    const blockEnds: Array<[number, number]> = []
    for (let r = 0; r <= ROWS; r++) {
      const z1 = r < ROWS ? rowZ(r) - NICHE_HALF : HALL_END
      blockEnds.push([z, z1])
      z = r < ROWS ? rowZ(r) + NICHE_HALF : z
    }
    blockEnds.forEach(([z0, z1], k) => {
      const [x0, x1] = xs(W, D + BACK)
      wallBlock(x0, x1, -0.1, H, z0, z1, hall + (k ? 'z' : '') + (k < ROWS ? 'Z' : ''), p.plain)
      // A light strip up the middle of the block's face (broken by a warm
      // lamp on its bracket at head height).
      const mid = (z0 + z1) / 2
      const [g0, g1] = xs(W - 0.06, W)
      if (z1 - z0 > 0.8) {
        p.glow.push(slab(g0, g1, 0.9, 2.55, mid - 0.06, mid + 0.06, C.cyan, hall + 'zZ'))
        p.glow.push(slab(g0, g1, 3.55, H - 1.0, mid - 0.06, mid + 0.06, C.cyan, hall + 'zZ'))
        p.plain.push(xform(paint(tapered(bbox(0.34, 0.2, 0.44, 0.06), 1.25), C.gun), [s * (W - 0.14), 2.9, mid]))
        p.glow.push(xform(paint(tapered(bbox(0.24, 0.32, 0.3, 0.07), 0.6), C.yellow), [s * (W - 0.18), 3.17, mid]))
      }
    })
    for (let r = 0; r < ROWS; r++) {
      const zc = rowZ(r)
      const [lx0, lx1] = xs(W, D + BACK)
      wallBlock(lx0, lx1, NH, H, zc - NICHE_HALF, zc + NICHE_HALF, hall + 'y', p.plain)
      const [bx0, bx1] = xs(D, D + BACK)
      wallBlock(bx0, bx1, -0.1, NH, zc - NICHE_HALF, zc + NICHE_HALF, hall, p.plain)
      // The niche's frame: a gunmetal band over its mouth, 4 cm proud.
      const [f0, f1] = xs(W - 0.04, W)
      p.plain.push(slab(f0, f1, NH - 0.34, NH, zc - NICHE_HALF, zc + NICHE_HALF, C.gun, hall + 'yYXx'.replace(hall, '')))
      // Its yellow lamp strip under the lintel's front edge.
      const [y0, y1] = xs(W + 0.02, W + 0.3)
      p.glow.push(slab(y0, y1, NH - 0.05, NH - 0.02, zc - NICHE_HALF + 0.3, zc + NICHE_HALF - 0.3, C.yellow, 'yxX'))
    }
    // The cornice along the wall top.
    const [c0, c1] = xs(W - 0.32, W)
    for (const [z0, z1] of lengths(AIRLOCK_END, HALL_END)) p.plain.push(slab(c0, c1, H - 0.34, H, z0, z1, C.trim, hall + 'y'))
    // The hall's front wall either side of the airlock, and the airlock.
    const [fw0, fw1] = xs(AIRLOCK_HALF + 0.5, D + BACK)
    // (Its back shows over the lab's own wall)
    wallBlock(fw0, fw1, -0.1, H, AIRLOCK_END - 0.4, AIRLOCK_END, 'zZ', p.plain)
    const [aw0, aw1] = xs(AIRLOCK_HALF, AIRLOCK_HALF + 0.5)
    wallBlock(aw0, aw1, -0.1, 4.2, LAB_R + 0.05, AIRLOCK_END, hall + 'zZ', p.plain)
    const [ag0, ag1] = xs(AIRLOCK_HALF - 0.04, AIRLOCK_HALF)
    p.glow.push(...[1.0, 3.4].map(y => slab(ag0, ag1, y, y + 0.08, LAB_R + 0.6, AIRLOCK_END - 0.3, C.cyan, hall + 'yY')))
    // The end wall either side of the gate, and the gate's niche walls.
    const [ew0, ew1] = xs(GATE_HALF, D + BACK)
    wallBlock(ew0, ew1, -0.1, H, HALL_END, HALL_END + 0.6, hall + 'z', p.plain)
    const [gw0, gw1] = xs(GATE_HALF, GATE_HALF + 0.5)
    wallBlock(gw0, gw1, -0.1, H, HALL_END + 0.6, zEnd + BACK, hall, p.plain)
  }
  // Over the airlock: its ceiling, and the hall's front wall above it.
  p.plain.push(slab(-AIRLOCK_HALF - 0.5, AIRLOCK_HALF + 0.5, 4.2, 4.6, LAB_R + 0.05, AIRLOCK_END, C.gun, 'yz'))
  wallBlock(-AIRLOCK_HALF - 0.5, AIRLOCK_HALF + 0.5, 4.6, H, AIRLOCK_END - 0.4, AIRLOCK_END, 'zZ', p.plain)
  // The hall's entrance frame (4 cm proud of the front wall), its lamp.
  p.plain.push(slab(-AIRLOCK_HALF - 0.5, AIRLOCK_HALF + 0.5, 4.2, 4.6, AIRLOCK_END, AIRLOCK_END + 0.04, C.gun, 'xXYZ'))
  p.glow.push(slab(-AIRLOCK_HALF, AIRLOCK_HALF, 4.25, 4.31, AIRLOCK_END + 0.04, AIRLOCK_END + 0.1, C.cyan, 'xXyYZ'))
  // The lab's crest over the entrance: a ring with Gauss's bolt.
  p.glow.push(xform(paint(ring4(0.9, 0.08, 16), C.cyan), [0, 6.4, AIRLOCK_END + 0.18]))
  p.glow.push(...bolt(0.62, C.yellow, [0, 6.4, AIRLOCK_END + 0.12]))
  // The gate's back wall and the wall over the gate's niche.
  wallBlock(-GATE_HALF, GATE_HALF, -0.1, H, zEnd, zEnd + BACK, 'z', p.plain)
  wallBlock(-GATE_HALF, GATE_HALF, 6.6, H, HALL_END, HALL_END + 0.6, 'yz', p.plain)
  // The ribs over the hall (one between each pair of niches) and three beams along them.
  for (let r = 0; r <= ROWS; r++) {
    const z = r === 0 ? AIRLOCK_END + 0.6 : r === ROWS ? HALL_END - 0.6 : (rowZ(r - 1) + rowZ(r)) / 2 - 0.02
    p.plain.push(xform(rib(W - 0.2, ARCH_RISE, 0.36, 0.34), [0, H - 0.1, z]))
  }
  for (const [z0, z1] of lengths(AIRLOCK_END + 0.6, HALL_END - 0.6)) {
    p.plain.push(slab(-0.13, 0.13, H + ARCH_RISE - 0.22, H + ARCH_RISE + 0.1, z0, z1, C.gun, 'xXy'))
    for (const s of [-1, 1]) {
      const x = s * (W - 0.2) * 0.62
      const y = H - 0.1 + ARCH_RISE * Math.sqrt(1 - 0.62 * 0.62)
      p.plain.push(slab(x - 0.1, x + 0.1, y - 0.09, y + 0.14, z0, z1, C.gun, 'xXy'))
    }
  }
  return p
}

/** [a, b] on the right (`s` 1), mirrored on the left. */
const span2 = (s: number, a: number, b: number): [number, number] => (s > 0 ? [a, b] : [-b, -a])

/** Gauss's bolt: two strokes and the bar between them, `h` tall, facing +z. */
const bolt = (h: number, hex: string, at: V3): BufferGeometry[] => [
  plate(h * 0.24, h * 0.78, 0.05, hex, [at[0] + h * 0.17, at[1] + h * 0.34, at[2]], 'xXyYZ', [0, 0, -0.42]),
  plate(h * 0.24, h * 0.78, 0.05, hex, [at[0] - h * 0.17, at[1] - h * 0.34, at[2] + 0.012], 'xXyYZ', [0, 0, -0.42])
]

// ─── The night over it ───────────────────────────────────────────────────────

/** The stars: a triangle each, thinly over the whole sky, facing the hall. */
export const buildStars = (n = 300): BufferGeometry => {
  const pos: number[] = []
  const col: number[] = []
  let seed = 9137
  const r = (): number => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  const c = new Color()
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2
    const e = Math.asin(0.14 + r() * 0.85)
    const d = 190
    const at: V3 = [Math.cos(a) * Math.cos(e) * d, Math.sin(e) * d, 40 + Math.sin(a) * Math.cos(e) * d]
    // Across and up it, seen from the middle
    const [ux, uz] = [-Math.sin(a), Math.cos(a)]
    const v: V3 = [-Math.cos(a) * Math.sin(e), Math.cos(e), -Math.sin(a) * Math.sin(e)]
    const s = 0.42 + r() ** 3 * 0.42
    c.set(i % 9 === 0 ? '#ffe2b0' : '#cfe6ff').multiplyScalar(0.5 + r() * 0.5)
    // (Counter-clockwise from inside)
    for (const [x, y] of [[0, 1], [-0.87, -0.5], [0.87, -0.5]] as const) {
      pos.push(at[0] + (ux * x + v[0] * y) * s, at[1] + v[1] * y * s, at[2] + (uz * x + v[2] * y) * s)
      col.push(c.r, c.g, c.b)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  return g
}

/** Vex's spire far beyond the hall's end, over the gate (no fog on it). */
export const buildSpire = (): BufferGeometry[] => {
  const z = HALL_END + 95
  const R: Array<[r: number, y: number]> = [[14, 0], [9, 12], [6, 30], [3, 46], [0.6, 57]]
  const out = [xform(paint(lathe(R, 8), '#120a18'), [0, -10, z])]
  /** The spire's own width at height `y`. */
  const wide = (y: number): number => {
    const k = R.findIndex(q => q[1] >= y)
    const [a, b] = [R[k - 1]!, R[k]!]
    return a[0] + (b[0] - a[0]) * ((y - a[1]) / (b[1] - a[1]))
  }
  for (let k = 0; k < 9; k++) {
    const y = 3 + k * 5.6
    const r = wide(y) + 0.25
    out.push(xform(paint(stripUv(new CylinderGeometry(r, r, k % 3 === 0 ? 0.5 : 0.3, 8, 1, true)), k % 3 === 0 ? '#ff2d3f' : '#5a0f1c'), [0, y - 10, z]))
  }
  out.push(xform(paint(gem8(1.5, 2.4), '#ff4050'), [0, 48.6, z]))
  return out
}

// ─── The lab's own walls ─────────────────────────────────────────────────────

/** A tall wall panel facing the lab's middle, cut at its edges: dark at its
 *  foot, panel blue, a band of light blue along its top. Its back is left open
 *  (nobody is behind it). Local: facing +z, its foot at y 0. */
export const labPanel = (hi: string, mid: string, low: string): BufferGeometry => {
  const [w, h, d, b] = [2.5, 6, 0.5, 0.2]
  // The outline as seen from above, round the front from the back's left to its right
  const line: Array<[x: number, z: number, nx: number, nz: number]> = [
    [-w / 2, -d / 2, -1, 0], [-w / 2, d / 2 - b, -1, 0], [-w / 2 + b, d / 2, 0, 1], [w / 2 - b, d / 2, 0, 1], [w / 2, d / 2 - b, 1, 0], [w / 2, -d / 2, 1, 0]
  ]
  const pos: number[] = []
  const nor: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const c = new Color()
  const ring = (y: number, hex: string, inset = 0, up = 0): number => {
    const o = pos.length / 3
    c.set(hex)
    for (const [x, z, nx, nz] of line) {
      pos.push(x - Math.sign(x) * inset, y, z - (z > 0 ? inset : 0))
      nor.push(...(up ? [0, 1, 0] : [nx, 0, nz]))
      col.push(c.r, c.g, c.b)
    }
    return o
  }
  const join = (p: number, q: number): void => { for (let k = 0; k < 5; k++) idx.push(p + k, p + k + 1, q + k + 1, p + k, q + k + 1, q + k) }
  join(ring(0, low), ring(0.7, low))
  join(ring(0.7, mid), ring(5.3, mid))
  const top = ring(h - b, hi)
  join(ring(5.3, hi), top)
  const cap = ring(h, hi, b, 1)
  join(top, cap)
  for (let k = 1; k < 5; k++) idx.push(cap, cap + k, cap + k + 1)
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  return g
}

/** A light strip up a wall, facing the lab's middle from the angle `a`. */
export const labStrip = (a: number, r: number, y: number, h: number, hex: string, w = 0.14): BufferGeometry =>
  xform(slab(-w / 2, w / 2, -h / 2, h / 2, -0.04, 0.04, hex, 'xXyYZ'), [Math.cos(a) * r, y, Math.sin(a) * r], [0, -a - Math.PI / 2, 0])

/** The lab's floor: a round platform in three rings of plates, edge to edge. */
export const labFloor = (): BufferGeometry => {
  const N = 32
  const rings: Array<[r0: number, r1: number, a: string, b: string]> = [[0, 3.2, '#2b3e70', '#2b3e70'], [3.2, 5.6, '#26365f', '#293a66'], [5.6, 9, '#22315a', '#26365f']]
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const c = new Color()
  for (const [r0, r1, ca, cb] of rings) for (let k = 0; k < N; k++) {
    const [a, b] = [(k / N) * Math.PI * 2, ((k + 1) / N) * Math.PI * 2]
    const o = pos.length / 3
    const q = r0 ? [[r0, a], [r1, a], [r1, b], [r0, b]] : [[0, a], [r1, a], [r1, b]]
    // (A plate is four steps wide)
    c.set((k >> 2) & 1 ? cb : ca)
    for (const [r, t] of q as Array<[number, number]>) {
      pos.push(Math.sin(t) * r, 0, Math.cos(t) * r)
      col.push(c.r, c.g, c.b)
    }
    idx.push(o, o + 1, o + 2)
    if (r0) idx.push(o, o + 2, o + 3)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  return g
}

/** The angles of the lab's front panels (the back ring is `buildLabSet`'s). */
export const LAB_FRONT_ANGLES: readonly number[] = [0.1, 0.2, 0.3].map(k => k * Math.PI)
  .flatMap(a => [a, Math.PI - a])
  .concat([1.2, Math.PI - 1.2])

export const buildLabFront = (): Parts => {
  const p = newParts()
  for (const a of LAB_FRONT_ANGLES) {
    p.plain.push(xform(labPanel(C.cyanDeep, C.wall, C.wallLow), [Math.cos(a) * LAB_R, 0, Math.sin(a) * LAB_R], [0, -a - Math.PI / 2, 0]))
    p.glow.push(labStrip(a, 7.9, 3.2, 3.3, C.cyan))
  }
  // The door: two posts, a header and its lamp, at the gap in the ring.
  const zf = Math.sqrt(LAB_R * LAB_R - (DOOR_HALF + 0.3) ** 2)
  for (const s of [-1, 1]) {
    p.toon.push(block(0.6, DOOR_H + 0.4, 0.9, 0.1, C.gun, [s * (DOOR_HALF + 0.3), (DOOR_H + 0.4) / 2, zf]))
    p.glow.push(slab(...span2(s, DOOR_HALF - 0.04, DOOR_HALF + 0.02), 0.4, DOOR_H - 0.3, zf - 0.05, zf + 0.05, C.cyan, 'xXzZ'))
  }
  p.toon.push(block(DOOR_HALF * 2 + 1.36, 0.7, 1.0, 0.12, C.gun, [0, DOOR_H + 0.42, zf]))
  p.glow.push(plate(DOOR_HALF * 2 - 0.2, 0.1, 0.06, C.yellow, [0, DOOR_H + 0.3, zf + 0.53]))
  p.glow.push(plate(DOOR_HALF * 2 - 0.2, 0.1, 0.06, C.yellow, [0, DOOR_H + 0.3, zf - 0.53], 'xXyYz'))
  // A threshold plate over the floors' joint (6 cm up: Flux walks over it).
  p.toon.push(block(DOOR_HALF * 2 + 0.8, 0.12, 1.6, 0.03, C.steel, [0, 0.0, zf + 0.5]))
  return p
}

/** The door's energy curtain: its size and place. */
export const DOOR_CURTAIN = { w: DOOR_HALF * 2, h: DOOR_H, z: Math.sqrt(LAB_R * LAB_R - (DOOR_HALF + 0.3) ** 2) }

/** The curtain's sheet of light, bright at its edges, with bright lines across
 *  it (brightness as a vertex colour). */
export const doorCurtainGeometry = (): BufferGeometry => {
  const { w, h } = DOOR_CURTAIN
  const g = stripUv(new PlaneGeometry(w, h, 4, 8))
  const pos = g.attributes.position!
  const col: number[] = []
  for (let i = 0; i < pos.count; i++) {
    // (Its columns drawn out toward the edges, where it brightens)
    const x = pos.getX(i) / (w / 2)
    pos.setX(i, Math.sign(x) * Math.abs(x) ** 0.4 * (w / 2))
    const v = Math.min(1, (Math.abs(x) > 0.99 ? 1 : Math.abs(x) > 0.4 ? 0.45 : 0.25) + (Math.round((pos.getY(i) / h + 0.5) * 8) % 2 ? 0.2 : 0))
    col.push(v, v, v)
  }
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  return g
}

// ─── The briefing table ──────────────────────────────────────────────────────

/** The projector table: the hologram of the valley floats over it (`hubHolo.ts`). */
export const buildHoloTable = (): Parts => {
  const p = newParts()
  const z = TABLE_Z
  // A cut foot, a waist with four braces, a wide twelve-sided top.
  p.toon.push(xform(paint(tapered(bcyl(TABLE_R * 0.7, 0.3, 0.06, 12), 0.72), C.gun), [0, 0.15, z]))
  p.toon.push(xform(paint(tapered(bcyl(TABLE_R * 0.4, 0.56, 0.02, 12), 1.7), C.dark), [0, 0.56, z]))
  p.toon.push(xform(paint(bcyl(TABLE_R, 0.14, 0.045, 24), C.gun), [0, 0.86, z]))
  for (let k = 0; k < 4; k++) {
    const a = (k + 0.5) * Math.PI / 2
    p.toon.push(block(0.12, 0.6, 0.14, 0.03, C.steel, [Math.sin(a) * TABLE_R * 0.62, 0.52, z + Math.cos(a) * TABLE_R * 0.62], [-0.55 * Math.cos(a) * -1, 0, -0.55 * Math.sin(a)]))
  }
  p.toon.push(xform(paint(bhoop(TABLE_R - 0.08, 0.14, 0.05, 24), C.steelHi), [0, 0.93, z]))
  p.glow.push(xform(paint(topDisc(TABLE_R - 0.22, 0.03, 24), C.cyanDeep), [0, 0.935, z]))
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2
    p.glow.push(xform(paint(bbox(0.2, 0.05, 0.05, 0.02), C.yellow), [Math.sin(a) * TABLE_R, 0.86, z + Math.cos(a) * TABLE_R], [0, a, 0]))
  }
  return p
}

// ─── Pads ────────────────────────────────────────────────────────────────────

/** A beam pedestal: an octagonal plinth, its rim and the inner disc. `x, z`
 *  the centre; the disc's light is a slot of its own (it changes colour). */
export const PAD_R = 1.2
export const PAD_TOP = 0.3

/** A plinth with hazard stripes round its slope: a face to each stripe. */
const stripedPlinth = (): BufferGeometry => {
  const N = 16
  const pos: number[] = []
  const nor: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const c = new Color()
  const [r0, r1] = [PAD_R + 0.15, PAD_R]
  for (let k = 0; k < N; k++) {
    const [a, b] = [(k / N) * Math.PI * 2, ((k + 1) / N) * Math.PI * 2]
    const o = pos.length / 3
    c.set(k & 1 ? C.yellow : C.ink)
    for (const [r, y, t] of [[r0, 0, a], [r0, 0, b], [r1, PAD_TOP, b], [r1, PAD_TOP, a]] as const) {
      pos.push(Math.sin(t) * r, y, Math.cos(t) * r)
      nor.push(Math.sin(t) * 0.89, 0.45, Math.cos(t) * 0.89)
      col.push(c.r, c.g, c.b)
    }
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }
  c.set(C.gun)
  const o = pos.length / 3
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2
    pos.push(Math.sin(a) * r1, PAD_TOP, Math.cos(a) * r1)
    nor.push(0, 1, 0)
    col.push(c.r, c.g, c.b)
  }
  for (let k = 1; k < N - 1; k++) idx.push(o, o + k, o + k + 1)
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  return g
}

export const padParts = (x: number, z: number, hazard: boolean): Parts => {
  const p = newParts()
  p.toon.push(hazard
    ? xform(stripedPlinth(), [x, 0, z])
    : xform(paint(tapered(bcyl(PAD_R + 0.15, PAD_TOP, 0.05, 8), 0.93), C.gun), [x, PAD_TOP / 2, z], [0, Math.PI / 8, 0]))
  p.toon.push(xform(paint(bhoop(PAD_R - 0.13, 0.17, 0.07, 16), C.steel), [x, PAD_TOP, z]))
  // Four emitters round the rim.
  for (let k = 0; k < 4; k++) {
    const a = (k + 0.5) * Math.PI / 2
    const [ex, ez] = [x + Math.sin(a) * (PAD_R + 0.26), z + Math.cos(a) * (PAD_R + 0.26)]
    p.toon.push(xform(paint(tapered(bcyl(0.17, 0.44, 0.04, 4), 0.75), C.steel), [ex, 0.22, ez], [0, a + Math.PI / 4, 0]))
  }
  return p
}

/** The pad's light disc (its own slot, coloured by its state). */
export const padDisc = (): BufferGeometry => paint(topDisc(PAD_R - 0.24, 0.035, 16), '#ffffff')

/** A pedestal's Master as a hologram: how tall, how high its soles float (over
 *  the pad's light and rim, at the bottom of its bob too), and that bob. */
export const HOLO_H = 2.05
/** Dr. Vex over the gate: as wide as he is tall, he has to fit between Flux and the wall. */
export const GATE_HOLO_H = 2.2
export const HOLO_LIFT = PAD_TOP + 0.17
export const HOLO_BOB = 0.05
/** How far behind the pad's middle it stands, toward the portal (Flux on the
 *  pad faces it): what is on its back stays clear of the portal's frame as it
 *  turns. The Gale Master's cape needs the most room. */
const HOLO_BACK = 0.6
const HOLO_BACK_OF: Partial<Record<SectorId, number>> = { gale: 0.36 }

/** Where a pedestal's Master stands. */
export const holoSpot = (p: Pick<Poi, 'side' | 'x' | 'z' | 'sector'>): [number, number] =>
  p.side !== 0 ? [p.x + p.side * (HOLO_BACK_OF[p.sector!] ?? HOLO_BACK), p.z] : [p.x, p.z + 1.1]

/** A hologram's emitter: a ring of light on the pad. */
export const holoEmitter = (x: number, z: number, hex: string): BufferGeometry =>
  xform(paint(bhoop(0.34, 0.07, 0.03, 12), hex), [x, PAD_TOP + 0.05, z])

/** A story niche's back wall: a tall oval portal frame. `side` the wall. */
export const portalFrame = (side: -1 | 1, z: number): Parts => {
  const p = newParts()
  const x = side * (HALL_HALF + NICHE_DEPTH - 0.06)
  const yaw = side < 0 ? Math.PI / 2 : -Math.PI / 2
  p.toon.push(xform(paint(ring4(1.2, 0.13, 16), C.gun), [x, 2.45, z], [0, yaw, 0], [1, 1.5, 1]))
  p.toon.push(xform(paint(bbox(2.0, 0.4, 0.5, 0.08), C.steel), [x, 0.35, z], [0, yaw, 0]))
  return p
}

/** The portal's screen (its own slot: the sector's colour, by state): an oval
 *  with its light falling off to the rim, in its place, facing the hall. */
export const portalScreen = (side: -1 | 1, z: number): BufferGeometry => {
  const N = 16
  const pos: number[] = [0, 0, 0]
  const col: number[] = [1, 1, 1]
  const idx: number[] = []
  const radii = [0.5, 0.8, 1]
  for (const r of radii) for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2
    pos.push(Math.cos(a) * r * 1.12, Math.sin(a) * r * 1.68, 0)
    const v = 1 - 0.75 * r * r
    col.push(v, v, v)
  }
  for (let k = 0; k < N; k++) {
    const n = (k + 1) % N
    idx.push(0, 1 + k, 1 + n)
    for (let j = 0; j + 1 < radii.length; j++) {
      const [a, b, c, d] = [1 + j * N + k, 1 + j * N + n, 1 + (j + 1) * N + k, 1 + (j + 1) * N + n]
      idx.push(a, c, d, a, d, b)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  return xform(g, [side * (HALL_HALF + NICHE_DEPTH - 0.09), 2.45, z], [0, side < 0 ? Math.PI / 2 : -Math.PI / 2, 0])
}

/** A locked niche's emitters, one at each end of its fence. */
export const fencePost = (x: number, z: number): Parts => {
  const p = newParts()
  p.toon.push(drum(0.16, 2.5, 0.04, 6, C.gun, [x, 1.25, z]))
  p.toon.push(xform(paint(tapered(bcyl(0.21, 0.2, 0.05, 6), 0.7), C.steel), [x, 2.58, z]))
  return p
}

// ─── The stations ────────────────────────────────────────────────────────────

/** Where a station's floor is: the niche's middle, against its back wall. */
const nicheBack = (side: -1 | 1): number => side * (HALL_HALF + NICHE_DEPTH)

/** A station is built as the player sees it: x to their right, y up, z out
 *  from the niche's back wall toward them. */
const inNiche = (side: -1 | 1, z: number, make: (p: Parts) => void): Parts => {
  const p = newParts()
  make(p)
  const yaw = side < 0 ? Math.PI / 2 : -Math.PI / 2
  for (const list of [p.plain, p.toon, p.glow]) for (const g of list) xform(g, [nicheBack(side), 0, z], [0, yaw, 0])
  return p
}

/** A bar from one point to another in the plane facing the player, `w` wide, `d` deep. */
const link = (a: [number, number], b: [number, number], z: number, w: number, d: number, bevel: number, hex: string): BufferGeometry =>
  block(w, Math.hypot(b[0] - a[0], b[1] - a[1]), d, bevel, hex, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z], [0, 0, Math.atan2(a[0] - b[0], b[1] - a[1])])

/** One copied cannon in its cradle, muzzle up: `c` its colour, null while its
 *  Master stands. Three kinds of muzzle, so the row is no pattern. */
const rackCannon = (p: Parts, i: number, x: number, y: number, c: string | null): void => {
  const z = 0.5
  // Its bay: a lit field behind it, and the shelf it stands on
  p.glow.push(plate(0.52, 1.06, 0.02, c ? `#${new Color(c).lerp(new Color('#101a3a'), 0.72).getHexString()}` : '#101830', [x, y, 0.29], 'Z'))
  p.plain.push(plate(0.54, 0.06, 0.34, C.steel, [x, y - 0.56, 0.45]))
  p.glow.push(plate(0.4, 0.035, 0.02, c ?? '#2a3352', [x, y - 0.56, 0.635], 'Z'))
  const shell = c ? '#dfe4ec' : '#46506a'
  const band = c ? '#343a48' : '#2a3048'
  p.toon.push(drum(0.155, 0.2, 0.04, 6, band, [x, y - 0.41, z]))
  p.toon.push(xform(paint(tapered(bcyl(0.15, 0.44, 0.03, 6), 0.82), shell), [x, y - 0.1, z]))
  if (!c) return
  p.toon.push(drum(0.15, 0.1, 0.03, 6, band, [x, y + 0.16, z]))
  // Its colour down its front
  p.glow.push(plate(0.05, 0.24, 0.02, c, [x, y - 0.1, z + 0.145], 'xXZ', [-0.06, 0, 0]))
  const kind = i % 3
  if (kind === 0) {
    p.plain.push(drum(0.1, 0.16, 0.02, 6, shell, [x, y + 0.27, z]))
    p.glow.push(xform(paint(gem8(0.08, 0.1), c), [x, y + 0.36, z]))
  } else if (kind === 1) {
    for (const s of [-1, 1]) p.plain.push(plate(0.06, 0.24, 0.12, shell, [x + s * 0.09, y + 0.32, z], 'xXYzZ'))
    p.glow.push(xform(paint(gem8(0.06, 0.12), c), [x, y + 0.34, z]))
  } else {
    p.plain.push(xform(paint(tapered(bcyl(0.09, 0.18, 0.01, 6), 1.7), shell), [x, y + 0.29, z]))
    p.glow.push(xform(paint(topDisc(0.12, 0.02, 6), c), [x, y + 0.385, z]))
  }
}

/** The armory: ten copied cannons standing in two rows of lit bays (a dark one
 *  waits for its Master), Flux's kit on a stand, and the gear locker. */
export const buildWeaponRack = (side: -1 | 1, z: number, colors: ReadonlyArray<string | null>): Parts => inNiche(side, z, (p) => {
  // The wall: a frame round a dark field, a light along its top and foot.
  p.toon.push(block(3.5, 3.3, 0.24, 0.07, C.gun, [0, 2.4, 0.14]))
  p.glow.push(plate(3.22, 2.9, 0.02, '#0c1430', [0, 2.4, 0.268], 'Z'))
  for (const y of [0.83, 3.98]) p.toon.push(block(3.64, 0.2, 0.42, 0.035, C.steel, [0, y, 0.27]))
  p.glow.push(plate(3.3, 0.05, 0.03, C.cyan, [0, 3.98, 0.495], 'xXyYZ'))
  p.glow.push(plate(3.3, 0.05, 0.03, C.cyan, [0, 0.83, 0.495], 'xXyYZ'))
  colors.forEach((c, i) => rackCannon(p, i, ((i % 5) - 2) * 0.62, 3.2 - Math.floor(i / 5) * 1.36, c))
  // Over it, the armory's sign: two chevrons up.
  for (const [y, hex] of [[4.32, C.yellow], [4.52, C.amber]] as const) for (const s of [-1, 1]) {
    p.glow.push(plate(0.34, 0.07, 0.04, hex, [s * 0.14, y, 0.1 + (s > 0 ? 0.012 : 0)], 'xXyYZ', [0, 0, -s * 0.62]))
  }

  // Flux's kit on its stand: chest, shoulders and helmet, visor lit.
  const [sx, sz] = [1.5, 1.35]
  p.toon.push(drum(0.36, 0.12, 0.04, 8, C.gun, [sx, 0.06, sz]))
  p.glow.push(xform(paint(topDisc(0.24, 0.02, 8), C.cyanDeep), [sx, 0.13, sz]))
  p.toon.push(drum(0.05, 0.74, 0.01, 6, C.steel, [sx, 0.5, sz]))
  p.toon.push(xform(paint(tapered(bbox(0.3, 0.44, 0.26, 0.07), 1.5, 1.2), C.pearl), [sx, 1.02, sz]))
  p.toon.push(block(0.2, 0.16, 0.08, 0.03, C.gun, [sx, 1.06, sz + 0.14]))
  p.glow.push(xform(paint(gem8(0.05), C.amber), [sx, 1.06, sz + 0.19]))
  for (const s of [-1, 1]) p.toon.push(block(0.2, 0.24, 0.26, 0.07, C.pearl, [sx + s * 0.35, 1.16, sz], [0, 0, s * -0.28]))
  p.toon.push(xform(paint(tapered(bbox(0.4, 0.36, 0.42, 0.1), 0.74), C.pearl), [sx, 1.47, sz]))
  p.toon.push(block(0.36, 0.13, 0.08, 0.03, C.ink, [sx, 1.44, sz + 0.185]))
  p.glow.push(plate(0.26, 0.05, 0.02, '#ffa733', [sx, 1.45, sz + 0.235], 'xXyYZ'))
  for (const s of [-1, 1]) p.toon.push(drum(0.09, 0.08, 0.02, 6, C.steelHi, [sx + s * 0.21, 1.45, sz - 0.02], [0, 0, Math.PI / 2]))
  p.plain.push(plate(0.05, 0.09, 0.26, C.amber, [sx, 1.68, sz - 0.02], 'xXYzZ'))

  // The gear locker: two doors, slits of light, a row of charged cells on top.
  const [lx, lz] = [-1.5, 0.72]
  p.toon.push(block(0.84, 1.9, 0.72, 0.05, '#4a5878', [lx, 0.95, lz]))
  for (const s of [-1, 1]) {
    p.plain.push(plate(0.34, 1.6, 0.03, '#5d6e94', [lx + s * 0.185, 0.96, lz + 0.375]))
    p.plain.push(plate(0.04, 0.3, 0.05, C.ink, [lx + s * 0.06, 0.9, lz + 0.41]))
  }
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) p.glow.push(plate(0.22, 0.04, 0.02, C.cyanDeep, [lx + s * 0.19, 1.62 - k * 0.11, lz + 0.4], 'Z'))
  for (let k = 0; k < 3; k++) {
    p.toon.push(drum(0.1, 0.1, 0.02, 6, C.gun, [lx - 0.25 + k * 0.25, 1.955, lz]))
    p.glow.push(drum(0.07, 0.24, 0.02, 6, k === 1 ? C.yellow : C.cyanDeep, [lx - 0.25 + k * 0.25, 2.11, lz]))
  }
})

/** The forge: a brick hearth with a fire in its arched mouth under an iron
 *  hood, an anvil on its stump, a quenching trough, tools on the wall and hot
 *  ingots. Its hammer arm is `forgeHammer` (it moves). */
export const buildForge = (side: -1 | 1, z: number): Parts => inNiche(side, z, (p) => {
  const BRICK = ['#7a4638', '#8a5342', '#683a30'] as const
  const x = -0.88
  // The hearth: a plinth, the firebox between two brick cheeks, the lintel.
  p.toon.push(block(1.92, 0.2, 1.56, 0.05, '#2d2b3a', [x, 0.1, 0.84]))
  p.toon.push(block(1.8, 0.62, 1.4, 0.04, BRICK[0], [x, 0.5, 0.8]))
  for (const s of [-1, 1]) p.toon.push(block(0.42, 0.88, 1.36, 0.04, BRICK[0], [x + s * 0.68, 1.24, 0.8]))
  p.toon.push(block(1.8, 0.44, 1.38, 0.04, BRICK[2], [x, 1.89, 0.8]))
  // Loose bricks standing a little proud, for a wall that was laid by hand.
  for (const [bx, by, k] of [[-0.62, 0.34, 1], [0.05, 0.34, 2], [0.6, 0.34, 1], [-0.3, 0.66, 2], [0.42, 0.67, 1], [-0.7, 1.02, 1], [0.68, 1.26, 2], [-0.68, 1.46, 2], [0.7, 0.98, 1]] as const) {
    p.plain.push(plate(0.3, 0.13, 0.05, BRICK[k], [x + bx, by, by > 0.8 ? 1.5 : 1.52]))
  }
  // The arch: seven stones round the mouth, its keystone pale.
  for (let k = 0; k < 7; k++) {
    const a = Math.PI * (0.06 + (k / 6) * 0.88)
    const key = k === 3
    p.toon.push(block(key ? 0.26 : 0.24, key ? 0.42 : 0.28, 0.24, 0.035, key ? '#b9a48e' : k & 1 ? '#8f7f74' : '#9d8d80', [x + Math.cos(a) * 0.62, 1.22 + Math.sin(a) * 0.62, 1.53], [0, 0, a - Math.PI / 2]))
  }
  // The bed of coals; the fire over it burns (`fx/forgeFire.ts`).
  for (let k = 0; k < 8; k++) {
    const a = k * 2.399
    p.glow.push(xform(paint(gem8(0.13, 0.1), ['#ff5a1a', '#ff8a2a', '#c23410'][k % 3]!), [x + Math.cos(a) * 0.3, 0.87, 0.95 + Math.sin(a) * 0.32], [0.3 * k, k, 0]))
  }
  p.toon.push(block(1.0, 0.1, 0.14, 0.03, C.gun, [x, 0.87, 1.5]))
  // The ash door, embers behind its slots.
  p.toon.push(block(0.66, 0.3, 0.08, 0.03, C.gun, [x, 0.5, 1.52]))
  for (const s of [-1, 0, 1]) p.glow.push(plate(0.13, 0.05, 0.02, '#ff8a2a', [x + s * 0.18, 0.5, 1.572], 'Z'))
  // The hood, its rim, and the chimney up through the lintel.
  p.toon.push(block(1.94, 0.16, 1.52, 0.05, C.steel, [x, 2.19, 0.82]))
  p.toon.push(xform(paint(tapered(bbox(1.72, 0.95, 1.3, 0.05), 0.42, 0.52, -0.2), C.gun), [x, 2.74, 0.8]))
  p.toon.push(drum(0.32, 1.66, 0.03, 8, C.gun, [x, 4.0, 0.6]))
  for (const y of [3.42, 4.3]) p.toon.push(drum(0.38, 0.12, 0.03, 8, C.steel, [x, y, 0.6]))
  for (const s of [-1, 0, 1]) p.glow.push(plate(0.05, 0.3, 0.02, '#ff9a34', [x + s * 0.2, 2.62, 1.375 - 0.02], 'Z', [-0.5, 0, 0]))

  // The anvil on its stump, nearer the hall.
  const [ax, az] = [0.55, 1.75]
  p.toon.push(xform(paint(tapered(bcyl(0.42, 0.55, 0.05, 8), 0.86), '#6b5040'), [ax, 0.275, az]))
  p.toon.push(xform(paint(bhoop(0.4, 0.07, 0.1, 8), C.gun), [ax, 0.3, az]))
  p.toon.push(xform(paint(tapered(bbox(0.56, 0.16, 0.38, 0.04), 0.8), '#4a5262'), [ax, 0.63, az]))
  p.toon.push(xform(paint(tapered(bbox(0.3, 0.12, 0.2, 0.03), 1.5), '#4a5262'), [ax, 0.76, az]))
  p.toon.push(block(0.86, 0.19, 0.36, 0.05, '#66718a', [ax, 0.905, az]))
  p.toon.push(xform(paint(tapered(bcyl(0.13, 0.44, 0.02, 6), 0.12), '#66718a'), [ax + 0.62, 0.93, az], [0, 0, -Math.PI / 2]))
  // The hot plate on the anvil, glowing.
  p.glow.push(block(0.42, 0.05, 0.22, 0.015, '#ff9a2e', [ax, 1.02, az]))
  // The lever hammer's frame: two cheeks and the axle its beam turns on.
  const hy = HAMMER_PIVOT_Y
  for (const s of [-1, 1]) {
    p.toon.push(xform(paint(tapered(bbox(0.09, hy + 0.26, 0.42, 0.03), 1, 0.5), C.gun), [ax + s * 0.18, (hy + 0.26) / 2, 0.35]))
    p.toon.push(drum(0.08, 0.07, 0.02, 6, C.steelHi, [ax + s * 0.25, hy, 0.35], [0, 0, Math.PI / 2]))
  }
  p.toon.push(drum(0.05, 0.44, 0.01, 6, C.steelHi, [ax, hy, 0.35], [0, 0, Math.PI / 2]))

  // The quenching trough by the wall, strapped with iron.
  const qx = 1.42
  p.toon.push(xform(paint(tapered(bbox(0.86, 0.5, 0.9, 0.05), 1.08), '#6f4d36'), [qx, 0.27, 0.62]))
  for (const y of [0.16, 0.4]) p.toon.push(block(0.94, 0.07, 0.98, 0.02, C.gun, [qx, y, 0.62]))
  p.glow.push(plate(0.74, 0.02, 0.78, '#2fa6cc', [qx, 0.545, 0.62], 'xXYZ'))
  // Ingots cooling on a low bench: two still hot.
  p.toon.push(block(0.72, 0.16, 0.6, 0.04, C.gun, [qx, 0.12, 1.52]))
  for (let k = 0; k < 3; k++) (k < 2 ? p.glow : p.plain).push(xform(paint(tapered(bbox(0.17, 0.11, 0.42, 0.02), 0.75, 0.9), ['#ffb23e', '#ff7a2a', C.steelHi][k]!), [qx - 0.22 + k * 0.22, 0.26, 1.52]))
  p.glow.push(xform(paint(tapered(bbox(0.17, 0.11, 0.42, 0.02), 0.75, 0.9), '#ffd070'), [qx - 0.11, 0.38, 1.5]))

  // The tools on their rail: tongs, a hammer, a poker with a hot end.
  p.toon.push(block(1.5, 0.12, 0.1, 0.03, '#6f4d36', [1.12, 2.62, 0.08]))
  for (const s of [-1, 1]) p.plain.push(plate(0.045, 0.74, 0.04, C.steelHi, [0.62 + s * 0.05, 2.26, 0.16 + (s > 0 ? 0.03 : 0)], 'xXyYzZ', [0, 0, s * 0.16]))
  p.plain.push(plate(0.05, 0.6, 0.05, '#8a5f3e', [1.05, 2.3, 0.17], 'xXyYzZ'))
  p.toon.push(block(0.32, 0.16, 0.16, 0.03, C.steel, [1.05, 1.98, 0.17]))
  p.plain.push(plate(0.045, 0.86, 0.045, C.steelHi, [1.45, 2.2, 0.17], 'xXyYzZ'))
  p.glow.push(block(0.07, 0.18, 0.07, 0.02, '#ff8a2a', [1.45, 1.7, 0.17]))
  p.plain.push(plate(0.05, 0.5, 0.05, '#8a5f3e', [1.74, 2.36, 0.17], 'xXyYzZ'))
  p.toon.push(xform(paint(tapered(bbox(0.2, 0.2, 0.06, 0.02), 0.5), C.steelHi), [1.74, 2.06, 0.17], [Math.PI, 0, 0]))
  // The forge's sign over them: a gear with a lit hub.
  const [gx, gy] = [1.12, 3.55]
  p.toon.push(drum(0.44, 0.12, 0.03, 8, C.steel, [gx, gy, 0.12], [Math.PI / 2, 0, 0]))
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2
    p.plain.push(plate(0.16, 0.2, 0.1, C.steel, [gx + Math.cos(a) * 0.5, gy + Math.sin(a) * 0.5, 0.1], 'xXyYZ', [0, 0, a - Math.PI / 2]))
  }
  p.glow.push(drum(0.2, 0.06, 0.02, 8, '#ff9a2e', [gx, gy, 0.2], [Math.PI / 2, 0, 0]))
})

/** The forge's anvil: where its hot plate is (the hammer's strike). */
export const forgeAnvil = (side: -1 | 1, z: number): [number, number, number] =>
  [nicheBack(side) - side * 1.75, 1.05, z + side * 0.55]

/** Where the forge's fire stands (the niche's own frame), and its middle. */
export const forgeFrame = (side: -1 | 1, z: number): { at: [number, number, number]; turn: number; fire: [number, number, number] } =>
  ({ at: [nicheBack(side), 0, z], turn: -side * Math.PI / 2, fire: [nicheBack(side) - side * 0.9, 1.2, z - side * 0.88] })

/** The lever hammer's axle: by the niche's back, in line with the anvil, at
 *  the head's own height when it rests on the plate (so the head's last
 *  stretch is straight down). */
export const forgePivot = (side: -1 | 1, z: number): [number, number, number] =>
  [nicheBack(side) - side * 0.35, HAMMER_PIVOT_Y, z + side * 0.55]
/** The beam's reach, axle to head, and the axle's height. */
export const HAMMER_ARM = 1.4
const HAMMER_PIVOT_Y = 1.37

/**
 * The forge's hammer: a lever (a helve hammer) turning on its axle (local
 * origin), the beam along +x out over the anvil, the head hung at its end,
 * a counterweight on its short tail. Raised, the beam tilts up about z; let
 * go, the head drops onto the plate from above.
 */
export const forgeHammer = (): Parts => {
  const p = newParts()
  const L = HAMMER_ARM
  p.toon.push(block(L + 0.7, 0.16, 0.14, 0.03, C.steel, [(L - 0.6) / 2, 0, 0]))
  p.toon.push(drum(0.12, 0.2, 0.03, 8, C.gun, [0, 0, 0], [Math.PI / 2, 0, 0]))
  p.toon.push(block(0.26, 0.3, 0.25, 0.05, '#4a5262', [-0.56, 0, 0]))
  // The head, the beam's end through it, and its darker striking face.
  p.toon.push(block(0.36, 0.42, 0.4, 0.06, '#4a5262', [L, -0.03, 0]))
  p.toon.push(block(0.3, 0.06, 0.34, 0.02, '#2a2f3a', [L, -0.26, 0]))
  for (const x of [0.62, 0.86]) p.glow.push(block(0.06, 0.21, 0.19, 0.03, C.amber, [L * x, 0, 0]))
  return p
}

/** The chip lab: a clean bench with a circuit board on it, a robot arm that
 *  solders, a scope, a server rack and a screen with the chip's plan. Its
 *  floating chip is the hub's own (`sim/hub.ts`). */
export const buildChipLab = (side: -1 | 1, z: number): Parts => inNiche(side, z, (p) => {
  const GREEN = '#3cff9a'
  const bz = 1.2
  // The bench: a pearl top on two drawer cabinets, a line of light under its edge.
  p.toon.push(block(3.1, 0.12, 1.14, 0.04, C.pearl, [0, 1.0, bz]))
  p.glow.push(plate(2.9, 0.035, 0.02, GREEN, [0, 0.915, bz + 0.52], 'yZ'))
  for (const s of [-1, 1]) {
    p.toon.push(block(0.82, 0.92, 0.94, 0.04, '#4a5878', [s * 1.08, 0.47, bz]))
    for (let k = 0; k < 3; k++) {
      p.plain.push(plate(0.68, 0.23, 0.04, '#62739a', [s * 1.08, 0.76 - k * 0.27, bz + 0.49]))
      p.glow.push(plate(0.24, 0.03, 0.02, k ? C.cyanDeep : GREEN, [s * 1.08, 0.8 - k * 0.27, bz + 0.52], 'Z'))
    }
  }
  p.plain.push(plate(1.3, 0.8, 0.04, C.dark, [0, 0.5, bz - 0.3], 'Z'))
  // The board: its lit traces run in to the socket the chip floats over.
  const cx = 0.3
  p.toon.push(block(1.36, 0.06, 0.84, 0.02, '#0f5a3c', [cx, 1.085, bz]))
  const trace = (x0: number, z0: number, w: number, d: number, hex: string = GREEN): void => {
    p.glow.push(plate(w, 0.012, d, hex, [cx + x0, 1.132, bz + z0], 'Y'))
  }
  for (const s of [-1, 1]) {
    for (const [k, d] of [0.24, 0.1, -0.1, -0.24].entries()) trace(s * (0.44 + (k % 2) * 0.03), d, 0.36, 0.022)
    trace(0.1 * s, 0.32, 0.022, 0.12)
    trace(0.1 * s, -0.32, 0.022, 0.12)
  }
  p.plain.push(plate(0.44, 0.05, 0.44, C.ink, [cx, 1.14, bz], 'xXYzZ'))
  p.glow.push(xform(paint(ring4(0.17, 0.025, 6), GREEN), [cx, 1.175, bz], [Math.PI / 2, 0, 0]))
  for (const [x0, z0] of [[-0.52, 0.3], [0.52, -0.3], [0.52, 0.3]] as const) p.plain.push(plate(0.16, 0.08, 0.1, C.ink, [cx + x0, 1.15, bz + z0], 'xXYzZ'))
  // The robot arm: shoulder, elbow, wrist, and a hot needle over the board.
  const [S, E, H]: Array<[number, number]> = [[-1.0, 1.3], [-0.86, 1.98], [-0.2, 1.8]]
  const az = bz - 0.12
  p.toon.push(drum(0.2, 0.12, 0.03, 8, C.gun, [S![0], 1.12, az]))
  p.toon.push(block(0.18, 0.2, 0.27, 0.04, '#ff9a3a', [S![0], 1.26, az]))
  p.toon.push(link(S!, E!, az, 0.12, 0.14, 0.03, '#ff9a3a'))
  p.toon.push(link(E!, H!, az + 0.02, 0.1, 0.11, 0.025, '#ff9a3a'))
  for (const q of [S!, E!, H!]) p.toon.push(drum(q === H ? 0.075 : 0.1, 0.24, 0.02, 8, C.gun, [q[0], q[1], az], [Math.PI / 2, 0, 0]))
  p.toon.push(xform(paint(tapered(bbox(0.11, 0.22, 0.11, 0.02), 1.4), C.steelHi), [H![0], 1.64, az]))
  p.plain.push(plate(0.025, 0.18, 0.025, C.steelHi, [H![0], 1.45, az], 'xXzZ'))
  p.glow.push(xform(paint(gem8(0.045, 0.06), '#ffe08a'), [H![0], 1.35, az]))
  // The scope at the bench's other end.
  p.toon.push(block(0.36, 0.06, 0.4, 0.02, C.gun, [1.28, 1.09, bz]))
  p.toon.push(block(0.1, 0.56, 0.12, 0.03, C.steelHi, [1.28, 1.36, bz - 0.13]))
  p.toon.push(drum(0.085, 0.42, 0.02, 6, C.pearl, [1.28, 1.52, bz + 0.05], [0.5, 0, 0]))
  p.glow.push(xform(paint(topDisc(0.07, 0.015, 6), GREEN), [1.28, 1.125, bz + 0.06]))

  // Behind: the server rack, its blades blinking.
  const rx = -1.42
  p.toon.push(block(0.92, 3.1, 0.6, 0.05, C.gun, [rx, 1.55, 0.36]))
  for (let k = 0; k < 6; k++) {
    const y = 2.86 - k * 0.27
    p.plain.push(plate(0.74, 0.2, 0.03, C.ink, [rx, y, 0.675]))
    for (let j = 0; j < 4; j++) if ((k * 7 + j * 3) % 5) p.glow.push(plate(0.07, 0.05, 0.02, (k + j) % 4 === 0 ? C.yellow : j % 2 ? C.cyanDeep : GREEN, [rx - 0.24 + j * 0.13, y, 0.705], 'Z'))
  }
  // …and the screen with the chip's plan on it.
  const [mx, my] = [0.42, 2.72]
  p.toon.push(block(2.1, 1.4, 0.14, 0.05, C.gun, [mx, my, 0.2]))
  p.glow.push(plate(1.92, 1.22, 0.02, '#08302a', [mx, my, 0.285], 'Z'))
  const draw = (x0: number, y0: number, w: number, h: number, hex: string = GREEN): void => { p.glow.push(plate(w, h, 0.01, hex, [mx + x0, my + y0, 0.315], 'Z')) }
  for (const s of [-1, 1]) {
    draw(s * 0.24, 0, 0.03, 0.51)
    draw(0, s * 0.24, 0.45, 0.03)
    for (const [k, y] of [-0.15, 0, 0.15].entries()) {
      draw(s * 0.42, y, 0.3, 0.025, C.cyanDeep)
      draw(s * (0.6 + (k === 1 ? 0.1 : 0)), y, 0.06, 0.07, k === 1 ? C.yellow : GREEN)
      draw(y, s * 0.36, 0.025, 0.18, C.cyanDeep)
    }
    draw(y0Of(s), 0.5, 0.42, 0.04, '#1d8a62')
  }
  draw(0, 0, 0.2, 0.2, C.yellow)
  // Finished chips on a shelf over the screen, each in its colour.
  p.toon.push(block(2.1, 0.07, 0.3, 0.025, C.steel, [mx, 3.62, 0.18]))
  for (const [k, hex] of [GREEN, C.cyanDeep, C.yellow, '#ff7ad8', '#ff9a3a'].entries()) {
    const x0 = mx + (k - 2) * 0.4
    p.toon.push(block(0.28, 0.28, 0.06, 0.02, C.ink, [x0, 3.8, 0.2]))
    p.glow.push(plate(0.15, 0.15, 0.02, hex, [x0, 3.8, 0.24], 'xXyYZ'))
    for (const s of [-1, 1]) for (const y of [-0.07, 0.07]) p.plain.push(plate(0.05, 0.03, 0.03, C.yellow, [x0 + s * 0.165, 3.8 + y, 0.2], 'xXyYZ'))
  }
})

/** Where the plan's two title bars stand on the chip lab's screen. */
const y0Of = (s: number): number => s * 0.62

/** The gold cup's stand: a stepped plinth between two gilded fins under an
 *  arch, the cup of light over it (`labSet.ts` trophyCup). */
export const CUP_Y = 1.3
export const buildCupStand = (side: -1 | 1, z: number): Parts => inNiche(side, z, (p) => {
  const gold = '#d8a83a'
  p.toon.push(block(1.9, 0.44, 1.2, 0.07, C.gun, [0, 0.22, 0.82]))
  p.toon.push(xform(paint(tapered(bbox(1.3, 0.4, 0.8, 0.05), 0.8), C.steel), [0, 0.63, 0.82]))
  p.toon.push(drum(0.42, 0.16, 0.05, 8, gold, [0, 0.9, 0.82]))
  p.glow.push(plate(1.2, 0.05, 0.02, C.yellow, [0, 0.22, 1.43], 'xXyYZ'))
  // The wall behind it: a dark field, gold lamps up either side.
  p.toon.push(block(2.2, 3.5, 0.24, 0.09, C.gun, [0, 2.2, 0.3]))
  p.glow.push(plate(1.7, 3.0, 0.02, '#2a2210', [0, 2.2, 0.44], 'Z'))
  for (const s of [-1, 1]) {
    p.toon.push(xform(paint(tapered(bbox(0.2, 3.6, 0.6, 0.05), 0.7, 0.5), gold), [s * 1.18, 2.1, 0.5]))
    p.glow.push(plate(0.05, 2.4, 0.02, C.yellow, [s * 0.72, 2.2, 0.47], 'xXyYZ'))
  }
})

/** The rank boards' frames on the lab's wall (`world/labBoards.ts`): a steel
 *  back a hand wider than its screen, the dark screen, two light strips and a
 *  plinth in the colour of its places (silver, gold, bronze). What they say is
 *  painted on a plane in front (`fx/labBoards.ts`). */
const BOARD_TONE = ['#c3d2ee', C.yellow, '#f5a05c'] as const
export const buildBoardFrames = (which: readonly number[]): Parts => {
  const p = newParts()
  for (const i of which) {
    const b = LAB_BOARDS[i]!
    const own = newParts()
    const tone = BOARD_TONE[i]!
    own.toon.push(block(b.w + 0.3, b.h - 0.1, 0.16, 0.06, C.gun, [0, -0.02, -0.1]))
    own.glow.push(plate(b.w - 0.06, b.h - 0.24, 0.02, '#0d1730', [0, -0.05, 0.01], 'Z'))
    for (const s of [-1, 1]) {
      own.glow.push(plate(0.05, b.h * 0.62, 0.03, tone, [s * (b.w / 2 + 0.075), -b.h * 0.1, -0.01], 'xXyYZ'))
      own.toon.push(block(0.16, 0.5, 0.3, 0.04, C.steel, [s * (b.w / 2 - 0.25), b.h / 2 - 0.16, -0.3]))
    }
    // The plinth it stands on, a lit line along its edge.
    const foot = b.y - b.h / 2
    own.toon.push(xform(paint(tapered(bbox(b.w * 0.72, foot, 0.34, 0.05), 0.86), C.steel), [0, foot / 2 - b.y, -0.12]))
    own.glow.push(plate(b.w * 0.5, 0.045, 0.02, tone, [0, 0.24 - b.y, 0.07], 'xXyYZ'))
    for (const k of ['plain', 'toon', 'glow'] as const) for (const g of own[k]) p[k].push(xform(g, [b.x, b.y, b.z], [0, b.yaw, 0]))
  }
  return p
}

/** The trophy case: two shelves of five plinths, a core on each for a Master
 *  beaten (in its colour; dark otherwise). */
export const buildTrophies = (side: -1 | 1, z: number, cores: ReadonlyArray<string | null>): Parts => inNiche(side, z, (p) => {
  p.toon.push(block(3.4, 3.2, 0.9, 0.08, C.gun, [0, 1.6, 0.52]))
  p.toon.push(block(3.6, 0.24, 1.02, 0.06, C.steel, [0, 3.24, 0.55]))
  p.glow.push(plate(3.0, 2.6, 0.02, '#0e1630', [0, 1.75, 0.995], 'Z'))
  cores.forEach((c, i) => {
    const y = 2.55 - Math.floor(i / 5) * 1.15
    const x = ((i % 5) - 2) * 0.58
    if (c) p.glow.push(plate(0.46, 0.72, 0.02, `#${new Color(c).lerp(new Color('#0e1630'), 0.75).getHexString()}`, [x, y, 1.03], 'Z'))
    p.toon.push(xform(paint(tapered(bcyl(0.2, 0.12, 0.03, 6), 0.8), C.steel), [x, y - 0.29, 1.18]))
    p.toon.push(xform(paint(bbox(0.2, 0.2, 0.2, 0.05), c ?? '#262e48'), [x, y - 0.02, 1.18], [0.62, 0, Math.PI / 4]))
  })
  // The shelves and their lit edges.
  for (const y of [2.17, 1.02]) {
    p.toon.push(block(3.1, 0.08, 0.42, 0.025, C.steel, [0, y - 0.01, 1.17]))
    p.glow.push(plate(3.0, 0.035, 0.02, C.cyan, [0, y - 0.01, 1.4], 'xXyYZ'))
  }
})

// ─── The Fortress gate ───────────────────────────────────────────────────────

/** Two pylons, a header with Vex's eye, at the mouth of the gate's niche. The
 *  leaves are `gateLeaf` (they open once the Fortress does). */
export const buildGate = (): Parts => {
  const p = newParts()
  const z = HALL_END + 0.35
  for (const s of [-1, 1]) {
    const x = s * (GATE_HALF - 0.55)
    p.toon.push(block(1.0, 6.5, 1.0, 0.14, '#2a1420', [x, 3.35, z]))
    p.toon.push(block(1.16, 0.5, 1.16, 0.12, '#43202e', [x, 0.25, z]))
    p.glow.push(plate(0.12, 5.2, 0.06, C.red, [x, 3.3, z - 0.52], 'xXyYz'))
    // Armour plates down its outer edge
    for (let k = 0; k < 3; k++) p.toon.push(block(0.2, 1.1, 0.16, 0.05, '#562230', [x + s * 0.32, 1.6 + k * 1.7, z - 0.52]))
  }
  p.toon.push(block(GATE_HALF * 2 - 0.2, 1.0, 1.1, 0.1, '#2a1420', [0, 6.62, z]))
  // Vex's eye: a red hexagon ring with its pupil.
  p.glow.push(xform(paint(ring4(0.55, 0.09, 6), C.red), [0, 6.6, z - 0.62], [0, 0, Math.PI / 6]))
  p.glow.push(xform(paint(gem8(0.2, 0.3), '#ff8a8a'), [0, 6.6, z - 0.62]))
  return p
}

/** One leaf of the gate (hinged at its outer edge, local origin): `s` its side. */
export const gateLeaf = (s: -1 | 1): Parts => {
  const p = newParts()
  const w = GATE_HALF - 1.05
  p.toon.push(block(w, 6.0, 0.3, 0.06, '#3a1a24', [-s * w / 2, 3.0, 0]))
  for (let k = 0; k < 4; k++) p.toon.push(block(w * 0.8, 0.16, 0.42, 0.04, '#562230', [-s * w / 2, 1.0 + k * 1.4, 0]))
  p.glow.push(slab(...span2(-s, w - 0.16, w - 0.1), 0.4, 5.6, -0.175, 0.175, C.red, 'xXzZ'))
  return p
}
