import {
  BufferGeometry, SphereGeometry, IcosahedronGeometry, CapsuleGeometry, LatheGeometry, TorusGeometry, CylinderGeometry,
  Vector2, Vector3, Matrix4, Quaternion, Euler, Float32BufferAttribute, Uint16BufferAttribute,
  Bone, Skeleton, SkinnedMesh, Group, Color, Mesh, type Material, type Object3D
} from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { rigToon, rigGlow, outlineMat } from './toon'
import type { MeshToonMaterial, MeshBasicMaterial } from 'three'
import { deviceClass } from '@/use/deviceProfile'
import { perfFlag } from '@/use/perfVariants'

/**
 * ─── Rounded low-poly kit ────────────────────────────────────────────────────
 *
 * The art direction is "low poly but never cubey": every body part is a
 * sphere, capsule, torus or lathe at a modest segment count, with SMOOTH
 * normals so the toon ramp paints soft bands across it. Hard-edged primitives
 * (boxes, capped cylinders) are avoided on purpose — their split normals also
 * crack the inverted-hull outline at every edge.
 *
 * All helpers return indexed geometry WITHOUT uvs, so any mix of them merges.
 */

// ─── Weak-device detail ──────────────────────────────────────────────────────
//
// Measured 2026-12-04 (PERF-LEDGER): a mission frame drew ~400k triangles in
// ~65 draw calls, nearly all of it these primitives and their inverted-hull
// outlines (which share the geometry, so they shrink with it). On a weak
// device every round primitive is built with ~0.6x the segments around and
// along: roughly a third of the triangles, still round under the toon ramp.
// `?kitdetail=<0.3..1>` pins it (QA, A/B). Resolved once, on first use.

let detail: number | null = null
export const kitDetail = (): number => {
  if (detail !== null) return detail
  let d = 1
  // Test runs only: the geometry suites re-run at weak detail.
  const pinned = Number(import.meta.env.VITE_KIT_DETAIL)
  if (pinned >= 0.3 && pinned <= 1) return (detail = pinned)
  try {
    const q = Number(new URLSearchParams(window.location.search).get('kitdetail'))
    if (q >= 0.3 && q <= 1) d = q
    else if (deviceClass() === 'weak') d = 0.6
  } catch { /* no window: full detail */ }
  return (detail = d)
}
/** Build at full detail whatever the device: models whose parts were fitted
 *  face-to-face at full segments and touch in one plane when coarser. */
export const atFullDetail = <T>(build: () => T): T => {
  const was = kitDetail()
  detail = 1
  try { return build() } finally { detail = was }
}
/** Build at a given detail (never above the device's): see-through ghosts
 *  (additive, no depth writes, so no face can fight another) need no more. */
export const atDetail = <T>(d: number, build: () => T): T => {
  const was = kitDetail()
  detail = Math.min(was, d)
  try { return build() } finally { detail = was }
}
/** Test seam. */
export const setKitDetail = (d: number | null): void => { detail = d }
/** A segment count at the current detail, never below `min`. */
const sg = (n: number, min: number): number => {
  const d = kitDetail()
  return d >= 1 ? n : Math.max(Math.min(n, min), Math.round(n * d))
}
/** The same, kept even (a latitude ring on the equator, flat box sides). */
const sgEven = (n: number, min: number): number => {
  const d = kitDetail()
  return d >= 1 ? n : Math.max(Math.min(n, min), 2 * Math.round((n * d) / 2))
}

export const stripUv = <T extends BufferGeometry>(g: T): T => {
  g.deleteAttribute('uv')
  return g
}

export const sph = (r: number, ws = 14, hs = 10): BufferGeometry =>
  stripUv(new SphereGeometry(r, sg(ws, 6), sgEven(hs, 4)))

/** Ellipsoid — a sphere with per-axis radii. Normals are recomputed after the
 *  non-uniform scale so the shading stays correct. */
export const ell = (rx: number, ry: number, rz: number, ws = 14, hs = 10): BufferGeometry => {
  const g = new SphereGeometry(1, sg(ws, 6), sgEven(hs, 4))
  g.scale(rx, ry, rz)
  g.computeVertexNormals()
  return stripUv(g)
}

/** Partial sphere (dome). `thetaLen` is the polar angle covered from the top. */
export const dome = (r: number, thetaLen = Math.PI / 2, ws = 16, hs = 8): BufferGeometry =>
  stripUv(new SphereGeometry(r, sg(ws, 6), sg(hs, 3), 0, Math.PI * 2, 0, thetaLen))

/** Capsule along Y; `len` is the straight middle section. */
export const cap = (r: number, len: number, rs = 12, cs = 4): BufferGeometry =>
  stripUv(new CapsuleGeometry(r, Math.max(0.0001, len), sg(cs, 2), sg(rs, 6)))

export const torus = (R: number, r: number, rs = 8, ts = 20, arc = Math.PI * 2): BufferGeometry =>
  stripUv(new TorusGeometry(R, r, sg(rs, 4), sg(ts, 8), arc))

/** Open cylinder (no caps) — only for parts whose ends are hidden. */
export const tube = (rt: number, rb: number, h: number, rs = 14): BufferGeometry =>
  stripUv(new CylinderGeometry(rt, rb, h, sg(rs, 6), 1, true))

/** Lathe from a profile of `[radius, y]` points, bottom to top. */
export const lathe = (pts: Array<[number, number]>, segs = 16): BufferGeometry => {
  const g = new LatheGeometry(pts.map(([r, y]) => new Vector2(Math.max(0, r), y)), sg(segs, 8))
  return stripUv(g)
}

/** Arc points from angle a0 to a1 around (cx, cy), radius r, for lathe profiles. */
const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n: number): Array<[number, number]> => {
  const out: Array<[number, number]> = []
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * (i / n)
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
  }
  return out
}

/**
 * Rounded cylinder along Y: straight side with a quarter-round bevel into each
 * flat cap. The workhorse of the "machine but friendly" look — cannons, cans,
 * pads, joints. `bevel` ≤ min(r, h/2).
 */
export const rcyl = (r: number, h: number, bevel = 0.3 * r, segs = 16, bevelSteps = 3): BufferGeometry => {
  const b = Math.min(bevel, r * 0.99, h / 2 * 0.99)
  const y0 = -h / 2
  const y1 = h / 2
  const pts: Array<[number, number]> = [[0, y0]]
  const steps = sg(bevelSteps, 2)
  pts.push(...arc(r - b, y0 + b, b, -Math.PI / 2, 0, steps))
  pts.push(...arc(r - b, y1 - b, b, 0, Math.PI / 2, steps))
  pts.push([0, y1])
  return lathe(pts, segs)
}

/** Rounded cone/frustum (flared cuffs, nozzles, helmets' lower rims). */
export const rcone = (rb: number, rt: number, h: number, bevel = 0.04, segs = 16): BufferGeometry => {
  const b = Math.min(bevel, rb * 0.5, rt * 0.5 + 0.001, h / 2 * 0.9)
  const pts: Array<[number, number]> = [[0, -h / 2]]
  pts.push(...arc(rb - b, -h / 2 + b, b, -Math.PI / 2, 0, 2))
  pts.push(...arc(Math.max(b, rt - b), h / 2 - b, b, 0, Math.PI / 2, 2))
  pts.push([0, h / 2])
  return lathe(pts, segs)
}

/**
 * Rounded box — a superellipsoid-ish lathe won't do for boxes, so this builds
 * a box from a sphere by pushing vertices toward the box surface. The result
 * has continuous normals (no hull cracks) and reads as "pillowy machine block".
 */
export const rbox = (w: number, h: number, d: number, round = 0.35, ws = 16, hs = 12): BufferGeometry =>
  rboxAt(w, h, d, round, sgEven(ws, 8), sgEven(hs, 6))

/** `rbox` at exactly these segment counts. */
const rboxAt = (w: number, h: number, d: number, round: number, ws: number, hs: number): BufferGeometry => {
  // Four sides: their corners must lie on the box's corners, not on the middles
  // of its faces (that drew a diamond); two rows have no side wall at all (a
  // bipyramid). Small and thin parts are asked for in exactly these counts.
  const g = new SphereGeometry(1, ws, Math.max(3, hs), ws === 4 ? Math.PI / 4 : 0)
  const pos = g.attributes.position!
  const v = new Vector3()
  // Exponent < 1 squares the sphere; `round` = 1 keeps it a sphere.
  const e = Math.max(0.12, Math.min(1, round))
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const sx = Math.sign(v.x) * Math.pow(Math.abs(v.x), e)
    const sy = Math.sign(v.y) * Math.pow(Math.abs(v.y), e)
    const sz = Math.sign(v.z) * Math.pow(Math.abs(v.z), e)
    pos.setXYZ(i, sx * w / 2, sy * h / 2, sz * d / 2)
  }
  g.computeVertexNormals()
  return stripUv(g)
}

/** A bevelled box's corners, three to each (one on every face they join, with
 *  that face's own normal), and its 44 triangles. */
const bevelled = (w: number, h: number, d: number, bevel: number): { pos: V3[]; nor: V3[]; tris: V3[] } => {
  const half = [w / 2, h / 2, d / 2]
  const b = Math.min(bevel, 0.49 * Math.min(w, h, d))
  const pos: V3[] = []
  const nor: V3[] = []
  const sign = (c: number, a: number): number => (c >> a) & 1 ? 1 : -1
  for (let c = 0; c < 8; c++) for (let f = 0; f < 3; f++) {
    pos.push([0, 1, 2].map(a => sign(c, a) * (half[a]! - (a === f ? 0 : b))) as unknown as V3)
    nor.push([0, 1, 2].map(a => a === f ? sign(c, a) : 0) as unknown as V3)
  }
  const tris: V3[] = []
  // Wound outward: away from the box's middle.
  const tri = (i: number, j: number, k: number): void => {
    const [p, q, r] = [pos[i]!, pos[j]!, pos[k]!]
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]] as const
    const v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]] as const
    const out = (u[1] * v[2] - u[2] * v[1]) * (p[0] + q[0] + r[0]) + (u[2] * v[0] - u[0] * v[2]) * (p[1] + q[1] + r[1]) + (u[0] * v[1] - u[1] * v[0]) * (p[2] + q[2] + r[2])
    tris.push(out > 0 ? [i, j, k] : [i, k, j])
  }
  const quad = (i: number, j: number, k: number, l: number): void => { tri(i, j, k); tri(i, k, l) }
  for (let a = 0; a < 3; a++) {
    const p = (a + 1) % 3
    const q = (a + 2) % 3
    for (const s of [0, 1]) {
      const at = (x: number, y: number): number => ((s << a) | (x << p) | (y << q)) * 3 + a
      quad(at(0, 0), at(1, 0), at(1, 1), at(0, 1))
    }
    // The four edges along this axis
    for (const x of [0, 1]) for (const y of [0, 1]) {
      const c0 = (x << p) | (y << q)
      const c1 = c0 | (1 << a)
      quad(c0 * 3 + p, c1 * 3 + p, c1 * 3 + q, c0 * 3 + q)
    }
  }
  for (let c = 0; c < 8; c++) tri(c * 3, c * 3 + 1, c * 3 + 2)
  return { pos, nor, tris }
}

/** The geometry of some of those triangles, without the corners they leave out. */
export const fromTris = (pos: V3[], nor: V3[], tris: V3[]): BufferGeometry => {
  const at = new Map<number, number>()
  const index = tris.flat().map((i) => {
    if (!at.has(i)) at.set(i, at.size)
    return at.get(i)!
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute([...at.keys()].flatMap(i => pos[i]!), 3))
  g.setAttribute('normal', new Float32BufferAttribute([...at.keys()].flatMap(i => nor[i]!), 3))
  g.setIndex(index)
  return g
}

/**
 * Bevelled box: six flat faces, a cut along every edge, 44 triangles on every
 * device (an `rbox` has 352, or 140). The faces shade flat and the cuts blend
 * between them; its corners are shared, so an ink hull round it has no cracks.
 */
export const bbox = (w: number, h: number, d: number, bevel = 0.1): BufferGeometry => {
  const { pos, nor, tris } = bevelled(w, h, d, bevel)
  return fromTris(pos, nor, tris)
}

/** A `bbox` in two along the lower edge of its top cuts, every corner and
 *  normal the whole one's: closed, no line shows (the crate golem's lid is
 *  invisible until it opens). `y`: the cut's height, `halfD`: half the depth
 *  there (where a back hinge goes). */
export const bboxSplit = (w: number, h: number, d: number, bevel = 0.1): { top: BufferGeometry; bottom: BufferGeometry; y: number; halfD: number } => {
  const { pos, nor, tris } = bevelled(w, h, d, bevel)
  const y = h / 2 - Math.min(bevel, 0.49 * Math.min(w, h, d))
  const up = (k: V3): boolean => k.every(i => pos[i]![1] > y - 1e-6)
  return { top: fromTris(pos, nor, tris.filter(up)), bottom: fromTris(pos, nor, tris.filter(k => !up(k))), y, halfD: d / 2 }
}

/** Bevelled drum along Y: flat ends, one cut round each rim (`segs` × 8 − 4
 *  triangles, the same on every device). */
export const bcyl = (r: number, h: number, bevel = 0.05, segs = 14): BufferGeometry => {
  const b = Math.min(bevel, r * 0.9, h * 0.49)
  const rings: Array<[number, number, number]> = [[r - b, -h / 2, -1], [r, -h / 2 + b, 0], [r, h / 2 - b, 0], [r - b, h / 2, 1]]
  const pos: V3[] = []
  const nor: V3[] = []
  for (const [q, y, up] of rings) for (let s = 0; s < segs; s++) {
    const a = (s / segs) * Math.PI * 2
    pos.push([Math.sin(a) * q, y, Math.cos(a) * q])
    nor.push(up ? [0, up, 0] : [Math.sin(a), 0, Math.cos(a)])
  }
  const tris: V3[] = []
  for (let k = 0; k < 3; k++) for (let s = 0; s < segs; s++) {
    const n = (s + 1) % segs
    const [i, j, u, v] = [k * segs + s, k * segs + n, (k + 1) * segs + s, (k + 1) * segs + n]
    tris.push([i, j, v], [i, v, u])
  }
  for (let s = 1; s < segs - 1; s++) tris.push([0, s + 1, s], [3 * segs, 3 * segs + s, 3 * segs + s + 1])
  return fromTris(pos, nor, tris)
}

/**
 * Bevelled disc on a surface at z = 0, facing +z, `t` proud of it. Its rim
 * stands a hair off the surface and its back closes on the rim's own corners:
 * the ink hull's back is then a ring round the disc, in front of the surface
 * (`segs` × 4 − 4 triangles).
 */
export const bdisc = (r: number, t: number, bevel = 0.06, segs = 14): BufferGeometry => {
  const off = 0.012
  const pos: V3[] = []
  const nor: V3[] = []
  for (const [q, z] of [[r - bevel, t], [r, off]] as const) for (let k = 0; k < segs; k++) {
    const a = (k / segs) * Math.PI * 2
    pos.push([Math.cos(a) * q, Math.sin(a) * q, z])
    nor.push(z === t ? [0, 0, 1] : [Math.cos(a), Math.sin(a), 0])
  }
  const tris: V3[] = []
  for (let k = 0; k < segs; k++) {
    const n = (k + 1) % segs
    tris.push([segs + k, segs + n, n], [segs + k, n, k])
  }
  for (let k = 1; k < segs - 1; k++) tris.push([0, k, k + 1], [segs, segs + k + 1, segs + k])
  return fromTris(pos, nor, tris)
}

/** Four-sided post along Y without its ends (both sit in something): 8
 *  triangles. */
export const openPost = (w: number, h: number, d: number): BufferGeometry =>
  stripUv(new CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, h, 4, 1, true).rotateY(Math.PI / 4).scale(w, 1, d))

/** A part narrowed toward its top: `kx`, `kz` the share of its width and depth
 *  left up there (a `bbox` becomes a hood, a `bcyl` a cone), leaning by `lean`
 *  (m along z at the top). */
export const tapered = (g: BufferGeometry, kx: number, kz = kx, lean = 0): BufferGeometry => {
  g.computeBoundingBox()
  const { min, max } = g.boundingBox!
  const pos = g.attributes.position!
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) - min.y) / Math.max(1e-6, max.y - min.y)
    pos.setXYZ(i, pos.getX(i) * (1 + (kx - 1) * t), pos.getY(i), pos.getZ(i) * (1 + (kz - 1) * t) + lean * t)
  }
  g.boundingBox = null
  return g
}

/** A flat hoop lying on y = 0 round Y: a slope up its outside, its top, a slope
 *  down its inside (`segs` × 6 triangles; its foot is open, on the floor). */
export const bhoop = (R: number, w: number, h: number, segs = 20, bevel = Math.min(w * 0.3, h)): BufferGeometry => {
  const rings: Array<[number, number, number, number]> = [[R + w / 2, 0, 0.8, 0.6], [R + w / 2 - bevel, h, 0.2, 1], [R - w / 2 + bevel, h, -0.2, 1], [R - w / 2, 0, -0.8, 0.6]]
  const pos: V3[] = []
  const nor: V3[] = []
  for (const [q, y, out, up] of rings) for (let k = 0; k < segs; k++) {
    const a = (k / segs) * Math.PI * 2
    const l = Math.hypot(out, up)
    pos.push([Math.sin(a) * q, y, Math.cos(a) * q])
    nor.push([Math.sin(a) * out / l, up / l, Math.cos(a) * out / l])
  }
  const tris: V3[] = []
  for (let r = 0; r < 3; r++) for (let k = 0; k < segs; k++) {
    const n = (k + 1) % segs
    const [i, j, u, v] = [r * segs + k, r * segs + n, (r + 1) * segs + k, (r + 1) * segs + n]
    tris.push([i, j, v], [i, v, u])
  }
  return fromTris(pos, nor, tris)
}

/** A ring round Z cut square (`segs` × 8 triangles over its `arc`). */
export const ring4 = (R: number, r: number, segs = 16, arc = Math.PI * 2): BufferGeometry =>
  stripUv(new TorusGeometry(R, r, 4, segs, arc))

/** A little cut stone: eight triangles. */
export const gem8 = (r: number, ry = r): BufferGeometry => {
  const pos: V3[] = [[0, ry, 0], [0, -ry, 0], [r, 0, 0], [0, 0, r], [-r, 0, 0], [0, 0, -r]]
  const tris: V3[] = []
  for (let k = 0; k < 4; k++) tris.push([0, 2 + (k + 1) % 4, 2 + k], [1, 2 + k, 2 + (k + 1) % 4])
  return fromTris(pos, pos.map(p => { const l = Math.hypot(...p); return [p[0] / l, p[1] / l, p[2] / l] as V3 }), tris)
}

/** Which faces of a box: x X the left and right, y Y the lower and upper, z Z the back and front. */
export type Faces = string

/** A sharp box spanning [x0, x1] × [y0, y1] × [z0, z1], only the faces asked
 *  for (two triangles each); `hex` its colour, or one by height. */
export const slab = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, hex: string | ((y: number) => string), faces: Faces = 'xXyYzZ'): BufferGeometry => {
  const pos: number[] = []
  const nor: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const c = new Color()
  const face = (n: V3, q: V3[]): void => {
    const o = pos.length / 3
    for (const p of q) {
      pos.push(...p)
      nor.push(...n)
      c.set(typeof hex === 'string' ? hex : hex(p[1]))
      col.push(c.r, c.g, c.b)
    }
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }
  if (faces.includes('x')) face([-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]])
  if (faces.includes('X')) face([1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]])
  if (faces.includes('y')) face([0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]])
  if (faces.includes('Y')) face([0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]])
  if (faces.includes('z')) face([0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]])
  if (faces.includes('Z')) face([0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]])
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  return g
}

/** The same by its middle and size, without its back unless asked for. */
export const plate = (w: number, h: number, d: number, hex: string, p: V3, faces: Faces = 'xXyYZ', r?: V3): BufferGeometry => {
  const g = slab(-w / 2, w / 2, -h / 2, h / 2, -d / 2, d / 2, hex, faces)
  return xform(g, p, r ?? [0, 0, 0])
}

/** A disc of light or steel lying on something: its cut rim and its top, no
 *  foot (`segs` × 3 − 2 triangles). */
export const topDisc = (r: number, h: number, segs = 16, bevel = 0.02): BufferGeometry => {
  const pos: number[] = []
  const nor: number[] = []
  const idx: number[] = []
  for (const [q, y] of [[r, 0], [r - bevel, h]] as const) for (let k = 0; k < segs; k++) {
    const a = (k / segs) * Math.PI * 2
    pos.push(Math.sin(a) * q, y, Math.cos(a) * q)
    nor.push(...(y ? [0, 1, 0] : [Math.sin(a), 0, Math.cos(a)]))
  }
  for (let k = 0; k < segs; k++) {
    const n = (k + 1) % segs
    idx.push(k, n, segs + n, k, segs + n, segs + k)
  }
  for (let k = 1; k < segs - 1; k++) idx.push(segs, segs + k, segs + k + 1)
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  g.setIndex(idx)
  return g
}

/** A geometry's index without the faces that look (nearly) straight up:
 *  for things only ever seen from below. */
export const withoutTops = (g: BufferGeometry, from = 0, count = g.index!.count): number[] => {
  const idx = g.index!
  const pos = g.attributes.position!
  const [p, q, r] = [new Vector3(), new Vector3(), new Vector3()]
  const out: number[] = []
  for (let i = from; i < from + count; i += 3) {
    const [a, b, c] = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)]
    p.fromBufferAttribute(pos, a)
    q.fromBufferAttribute(pos, b).sub(p)
    r.fromBufferAttribute(pos, c).sub(p)
    if (q.cross(r).normalize().y < 0.9) out.push(a, b, c)
  }
  return out
}

/** The rock's fracture planes: how many, how deep they cut (their distance
 *  from the middle, of 1), and how soft their edges are (the soft-min's width). */
const ROCK_CUTS = [8, 12] as const
const ROCK_CUT_AT = [0.62, 0.86] as const
const ROCK_EDGE = 0.035
/** Each fracture face's own tone (a share of the paint, ±): what makes a
 *  stylised rock read as broken stone under a two-step toon ramp. */
const ROCK_TONE = 0.26
/** Where two faces meet, the seam darkens by up to this share (an edge's
 *  line, as a painted rock has), over this band (the gap between the two
 *  nearest faces, of the radius: wider than a vertex step, or it vanishes
 *  between vertices). */
const ROCK_SEAM = 0.5
const ROCK_SEAM_W = 0.07

/**
 * A boulder (owner, 2026-12-14: the old one, a low sphere with a random bump
 * per vertex, read as crumpled paper with flaps under the outline). A real
 * stone is a broken thing: a smooth ball CUT by seeded fracture planes (8–12
 * of them, each 0.62–0.86 of the way out), the cuts' edges softened just
 * enough by a soft-min to read as weathered rock rather than a gem, a gentle
 * low-frequency unevenness over the faces and a fine grain on top, a little
 * flattened so it lies.
 *
 * The shape is a pure function of the direction from the middle: coincident
 * vertices land on the same spot, so the surface (and the outline hull pushed
 * out along its normals) cannot crack. Built on an icosphere (no pinched
 * poles), welded and indexed, smooth normals. Scaled so its mean radius is
 * `r`. Same seed, same rock. Each face carries its own tone in
 * `userData.shade` (a factor per vertex, blended over the soft edges), which
 * `paint` and `paintBy` multiply their colour by. `ws`/`hs` (the old sphere's segments) only pick
 * the detail: 9 or more, the finer one.
 */
export const rock = (r: number, seed = 1, ws = 9, _hs = 7): BufferGeometry => {
  let st = (Math.imul(seed | 0, 2654435761) >>> 0) || 1
  const rnd = (): number => {
    st = (Math.imul(st, 1664525) + 1013904223) >>> 0
    return st / 4294967296
  }
  const unit = (): Vector3 => {
    const z = rnd() * 2 - 1
    const a = rnd() * Math.PI * 2
    const q = Math.sqrt(1 - z * z)
    return new Vector3(q * Math.cos(a), z, q * Math.sin(a))
  }
  const cuts = Array.from({ length: ROCK_CUTS[0] + Math.floor(rnd() * (ROCK_CUTS[1] - ROCK_CUTS[0] + 1)) }, () => ({
    n: unit(), at: ROCK_CUT_AT[0] + rnd() * (ROCK_CUT_AT[1] - ROCK_CUT_AT[0]), tone: 1 + ROCK_TONE * (rnd() * 2 - 1)
  }))
  // Three broad swells, then five fine ripples (the grain), smaller.
  const waves = Array.from({ length: 8 }, (_, n) => ({
    m: unit(), f: n < 3 ? 2 + rnd() * 2.5 : 7 + rnd() * 5, a: n < 3 ? 0.035 : 0.012, ph: rnd() * Math.PI * 2
  }))
  const stretch = [0.9 + rnd() * 0.22, 0.8 + rnd() * 0.12, 0.9 + rnd() * 0.22]
  // The finer detail for a big rock (≥ 0.3 m) on a full-detail device (`kitDetail`): a
  // fist or a thrown stone reads the same with a quarter of the triangles.
  const g = mergeVertices(stripUv(new IcosahedronGeometry(1, kitDetail() >= 1 && ws >= 9 && r >= 0.3 ? 3 : 2)))
  const pos = g.attributes.position!
  const d = new Vector3()
  const shade = new Float32Array(pos.count)
  let sum = 0
  for (let i = 0; i < pos.count; i++) {
    d.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize()
    // The soft-min of the ball (1) and each cut's distance along d; the
    // tone is the faces' own, weighted the same way. The weights are taken
    // relative to the nearest surface so no term underflows to 0.
    let near = 1
    for (const c of cuts) {
      const k = d.dot(c.n)
      if (k > 0.05) near = Math.min(near, c.at / k)
    }
    let acc = Math.exp(-(1 - near) / ROCK_EDGE)
    // The nearest face's tone (the ball's own is 1) and the gap to the next.
    let tone = 1
    let second = 1 - near < 1e-9 ? Infinity : 1
    for (const c of cuts) {
      const k = d.dot(c.n)
      if (k <= 0.05) continue
      const t = c.at / k
      acc += Math.exp(-(t - near) / ROCK_EDGE)
      if (t === near) tone = c.tone
      else second = Math.min(second, t)
    }
    const seam = Math.max(0, 1 - (second - near) / ROCK_SEAM_W)
    shade[i] = tone * (1 - ROCK_SEAM * seam * seam)
    let rad = near - ROCK_EDGE * Math.log(acc)
    for (const w of waves) rad *= 1 + w.a * Math.cos(w.f * d.dot(w.m) + w.ph)
    pos.setXYZ(i, d.x * rad * stretch[0]!, d.y * rad * stretch[1]!, d.z * rad * stretch[2]!)
    sum += rad
  }
  // Mean radius r (the cuts take a share off the ball's).
  const k = r / (sum / pos.count)
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k)
  g.computeVertexNormals()
  g.userData.shade = shade
  return g
}

// ─── Broken stone (convex) ───────────────────────────────────────────────────

/** `stone`'s defaults: fracture planes (how many, how far out of the ball's
 *  radius), each face's tone (a share of the paint, ±). */
const STONE_CUTS = [9, 13] as const
const STONE_CUT_AT = [0.6, 0.84] as const
const STONE_TONE = 0.3

export interface StoneOpts {
  /** Fracture planes: how many (min, max). */
  cuts?: readonly [number, number]
  /** How far out each plane cuts (of the ball's radius; min, max). */
  cutAt?: readonly [number, number]
  /** A flat foot this far below the middle (of the ball's radius). */
  foot?: number
  /** Stretch (x, y, z) before the hull. Default: a little flat, as `rock`. */
  stretch?: readonly [number, number, number]
  /** The icosphere whose corners' planes make the ball's facets (default 2). */
  detail?: number
  /** Each face's tone, ±. */
  tone?: number
}

/** The crate golem's stones on a weak device (owner, 2026-12-30): the same
 *  fractures, the ball between them of fewer facets. */
export const LITE_STONE: StoneOpts = { detail: 1 }

/**
 * A broken stone (owner 2026-12-16), for every rock seen up close: the
 * golems' and the brute's, the thrown stones, the Deep Mine's boulders. A
 * ball cut by seeded fracture planes, built EXACTLY as the intersection of
 * half-spaces: the cuts, and the planes touching the ball at an icosphere's
 * corners (its small facets). Each face is its plane clipped by all the
 * others, so it is convex by construction and two faces share their corners
 * point for point (a convex-hull routine left overlapping slivers and
 * T-junctions on the flat cuts). Flat faces, each its own tone
 * (`userData.shade`, for `paint` / `paintBy`), crisp edges: a stylised stone
 * under the toon ramp, with no dent anywhere (`rock`'s soft-min creases came
 * out as a sawtooth of dents that its outline hull showed through as dark
 * spikes).
 *
 * Each face has its own vertices and its own normal (flat shading), and
 * every edge and corner between faces is closed by triangles of NO area that
 * join the faces' copies of the same point: invisible on the stone, they
 * open into bands when the outline pushes each face out along its normal,
 * so the inverted hull is closed and stands outside every face. One
 * geometry serves as a rig part and as its outline. Indexed. Scaled so its
 * corners' mean radius is `r`; same seed, same stone.
 */
export const stone = (r: number, seed = 1, o: StoneOpts = {}): BufferGeometry => {
  let st = (Math.imul(seed | 0, 2654435761) >>> 0) || 1
  const rnd = (): number => {
    st = (Math.imul(st, 1664525) + 1013904223) >>> 0
    return st / 4294967296
  }
  const unit = (): Vector3 => {
    const z = rnd() * 2 - 1
    const a = rnd() * Math.PI * 2
    const q = Math.sqrt(1 - z * z)
    return new Vector3(q * Math.cos(a), z, q * Math.sin(a))
  }
  const [c0, c1] = o.cuts ?? STONE_CUTS
  const [a0, a1] = o.cutAt ?? STONE_CUT_AT
  const toneW = o.tone ?? STONE_TONE
  const cuts = Array.from({ length: c0 + Math.floor(rnd() * (c1 - c0 + 1)) }, () => ({
    n: unit(), at: a0 + rnd() * (a1 - a0), tone: 1 + toneW * (rnd() * 2 - 1)
  }))
  if (o.foot !== undefined) cuts.push({ n: new Vector3(0, -1, 0), at: o.foot, tone: 0.8 })
  const str = o.stretch ?? [0.9 + rnd() * 0.22, 0.8 + rnd() * 0.12, 0.9 + rnd() * 0.22]
  // The ball is the planes touching it at an icosphere's corners (its own
  // small facets, tone 1); with the cuts, every face of the stone is a plane
  // n·p = at, clipped by all the others: its polygon, exact.
  const ico = mergeVertices(new IcosahedronGeometry(1, o.detail ?? 2).deleteAttribute('normal').deleteAttribute('uv'))
  const ip = ico.attributes.position!
  const hs: Array<{ n: Vector3; at: number; tone: number }> = [...cuts]
  for (let i = 0; i < ip.count; i++) hs.push({ n: new Vector3().fromBufferAttribute(ip, i).normalize(), at: 1, tone: 1 })
  // Corners welded across faces (each face computes its own copy of a
  // shared corner): a spatial hash, cells of `weld`.
  const weld = 1e-6
  const corner: Vector3[] = []
  const cells = new Map<string, number[]>()
  const idAt = (p: Vector3): number => {
    const cx = Math.round(p.x / (weld * 10))
    const cy = Math.round(p.y / (weld * 10))
    const cz = Math.round(p.z / (weld * 10))
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      for (const id of cells.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []) if (corner[id]!.distanceTo(p) < weld) return id
    }
    const id = corner.length
    corner.push(p.clone())
    const key = `${cx},${cy},${cz}`
    const l = cells.get(key)
    if (l) l.push(id)
    else cells.set(key, [id])
    return id
  }
  const polys: Array<{ f: number; ring: number[] }> = []
  hs.forEach((h, f) => {
    // A big square in the plane, anticlockwise seen from outside.
    const u = Math.abs(h.n.y) < 0.9 ? new Vector3(0, 1, 0).cross(h.n).normalize() : new Vector3(1, 0, 0).cross(h.n).normalize()
    const w = new Vector3().crossVectors(h.n, u)
    const o0 = h.n.clone().multiplyScalar(h.at)
    let poly = [[-4, -4], [4, -4], [4, 4], [-4, 4]].map(([x, y]) => o0.clone().addScaledVector(u, x!).addScaledVector(w, y!))
    for (let g = 0; g < hs.length && poly.length >= 3; g++) {
      if (g === f) continue
      const c = hs[g]!
      const out: Vector3[] = []
      for (let q = 0; q < poly.length; q++) {
        const p0 = poly[q]!
        const p1 = poly[(q + 1) % poly.length]!
        const d0 = c.n.dot(p0) - c.at
        const d1 = c.n.dot(p1) - c.at
        if (d0 <= 0) out.push(p0)
        if ((d0 < 0 && d1 > 0) || (d0 > 0 && d1 < 0)) out.push(p0.clone().lerp(p1, d0 / (d0 - d1)))
      }
      poly = out
    }
    if (poly.length < 3) return
    const ring: number[] = []
    for (const p of poly) {
      const id = idAt(p)
      if (ring[ring.length - 1] !== id && ring[0] !== id) ring.push(id)
    }
    if (ring.length >= 3) polys.push({ f, ring })
  })
  // Stretch, and scale to a mean radius of r (of the corners).
  let sum = 0
  for (const p of corner) { p.set(p.x * str[0]!, p.y * str[1]!, p.z * str[2]!); sum += p.length() }
  const k = r / (sum / corner.length)
  for (const p of corner) p.multiplyScalar(k)
  const faces = polys.map(({ f }) => ({
    n: new Vector3(hs[f]!.n.x / str[0]!, hs[f]!.n.y / str[1]!, hs[f]!.n.z / str[2]!).normalize(),
    tone: hs[f]!.tone
  }))
  // One copy of a corner per face it lies on.
  const copy = new Map<number, number>()
  const pos: number[] = []
  const nor: number[] = []
  const shade: number[] = []
  const copyOf = (v: number, f: number): number => {
    const key = v * 8192 + f
    let i = copy.get(key)
    if (i === undefined) {
      i = pos.length / 3
      copy.set(key, i)
      const p = corner[v]!
      const n = faces[f]!.n
      pos.push(p.x, p.y, p.z)
      nor.push(n.x, n.y, n.z)
      shade.push(faces[f]!.tone)
    }
    return i
  }
  const index: number[] = []
  const edgeFace = new Map<string, number>()
  // (The faces first, all that has no area after them: `facesOf`)
  polys.forEach(({ ring }, fi) => {
    for (let q = 1; q + 1 < ring.length; q++) index.push(copyOf(ring[0]!, fi), copyOf(ring[q]!, fi), copyOf(ring[q + 1]!, fi))
    for (let q = 0; q < ring.length; q++) edgeFace.set(`${ring[q]},${ring[(q + 1) % ring.length]}`, fi)
  })
  const faces3 = index.length
  // Every edge between two faces: a band of no area, wound against both
  // faces' own edges (u→v on face f, v→u on face g) so the surface closes.
  // Each band leaves an open edge at either end, between two copies of a
  // corner; a corner's fan closes those.
  const open = new Map<number, Map<number, number>>()
  const leave = (v: number, from: number, to: number): void => {
    let m = open.get(v)
    if (!m) open.set(v, (m = new Map()))
    // The fan needs the reverse of the band's open edge.
    m.set(to, from)
  }
  for (const [key, f] of edgeFace) {
    const [u, v] = key.split(',').map(Number) as [number, number]
    if (u > v) continue
    const g = edgeFace.get(`${v},${u}`)
    if (g === undefined || g === f) continue
    const uP = copyOf(u, f)
    const vP = copyOf(v, f)
    const uQ = copyOf(u, g)
    const vQ = copyOf(v, g)
    index.push(vP, uP, uQ, vP, uQ, vQ)
    leave(u, uP, uQ)
    leave(v, vQ, vP)
  }
  // Every corner: its fan, walking the loop of open edges round it.
  for (const m of open.values()) {
    if (m.size < 3) continue
    const start = m.keys().next().value as number
    const loop = [start]
    for (let q = m.get(start); q !== undefined && q !== start && loop.length <= m.size; q = m.get(q)) loop.push(q)
    for (let q = 1; q + 1 < loop.length; q++) index.push(loop[0]!, loop[q]!, loop[q + 1]!)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  g.setIndex(index)
  g.userData.shade = new Float32Array(shade)
  g.userData.faces = faces3
  return g
}

/** A stone as its body is drawn: without the triangles of no area that close
 *  its outline (two of three, and nobody sees them; 2026-12-30). It shares
 *  the stone's vertices. Anything else comes back as it is. */
export const facesOf = (g: BufferGeometry): BufferGeometry => {
  const n = g.userData.faces as number | undefined
  if (n === undefined || !g.index || n >= g.index.count) return g
  const out = new BufferGeometry()
  for (const name in g.attributes) out.setAttribute(name, g.attributes[name]!)
  out.setIndex(Array.from(g.index.array.slice(0, n)))
  return out
}

// ─── Transform helpers ───────────────────────────────────────────────────────

export type V3 = [number, number, number]

const _m = new Matrix4()
const _q = new Quaternion()
const _e = new Euler()
const _p = new Vector3()
const _s = new Vector3()

/**
 * A template kept for cloning, as a plain BufferGeometry. `clone()` is
 * `new this.constructor().copy(this)`: on a SphereGeometry (Capsule, Lathe,
 * Torus…) that first BUILDS a default shape, then throws it away. Cloning a
 * cached sphere cost a whole 32×16 sphere every time: most of a room build's
 * time, a 0.5 s freeze as the tutorial streamed its rooms in (2026-12-16).
 */
export const asPlain = (g: BufferGeometry): BufferGeometry =>
  g.constructor === BufferGeometry ? g : new BufferGeometry().copy(g)

export const xform = (g: BufferGeometry, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 | number = 1): BufferGeometry => {
  _e.set(r[0], r[1], r[2])
  _q.setFromEuler(_e)
  _p.set(p[0], p[1], p[2])
  if (typeof s === 'number') _s.set(s, s, s)
  else _s.set(s[0], s[1], s[2])
  _m.compose(_p, _q, _s)
  g.applyMatrix4(_m)
  return g
}

/** A geometry's per-vertex tone (`rock`'s faces), if it still matches its vertices. */
const shadeOf = (g: BufferGeometry, n: number): Float32Array | null => {
  const s = g.userData.shade as Float32Array | undefined
  return s && s.length === n ? s : null
}

/** Paint a whole geometry one colour (linear-space vertex colours; a rock's
 *  faces keep their tones). */
export const paint = (g: BufferGeometry, hex: string | Color): BufferGeometry => {
  const c = typeof hex === 'string' ? new Color(hex) : hex
  const n = g.attributes.position!.count
  const arr = new Float32Array(n * 3)
  const shade = shadeOf(g, n)
  for (let i = 0; i < n; i++) {
    const k = shade ? shade[i]! : 1
    arr[i * 3] = c.r * k
    arr[i * 3 + 1] = c.g * k
    arr[i * 3 + 2] = c.b * k
  }
  g.setAttribute('color', new Float32BufferAttribute(arr, 3))
  return g
}

/** Paint by a per-vertex function of the (already transformed) position. */
export const paintBy = (g: BufferGeometry, fn: (x: number, y: number, z: number) => string | Color): BufferGeometry => {
  const pos = g.attributes.position!
  const n = pos.count
  const arr = new Float32Array(n * 3)
  const cache = new Map<string, Color>()
  const shade = shadeOf(g, n)
  for (let i = 0; i < n; i++) {
    const r = fn(pos.getX(i), pos.getY(i), pos.getZ(i))
    let c: Color
    if (typeof r === 'string') {
      c = cache.get(r) ?? new Color(r)
      cache.set(r, c)
    } else c = r
    const k = shade ? shade[i]! : 1
    arr[i * 3] = c.r * k
    arr[i * 3 + 1] = c.g * k
    arr[i * 3 + 2] = c.b * k
  }
  g.setAttribute('color', new Float32BufferAttribute(arr, 3))
  return g
}

/** Merge painted geometries (all must share attribute sets). */
export const merge = (geos: BufferGeometry[], groups = false): BufferGeometry => {
  const out = mergeGeometries(geos, groups)
  if (!out) throw new Error('[kit] mergeGeometries failed — attribute mismatch')
  // three's merge drops the flag: relative morph offsets (a door's halves
  // sliding apart, `partMorph`) would then be read as absolute positions and
  // the halves shrank toward the floor as they parted (2026-12-21).
  if (geos.length && geos.every(g => g.morphTargetsRelative)) out.morphTargetsRelative = true
  return out
}

// ─── The outline's pull ──────────────────────────────────────────────────────
//
// The inverted hull's visible rim is its BACK faces, which sit on the far side
// of the part. Anything that reaches into the part's back half — a shin into
// its boot cuff, an eye socket set into a round head, a foot into the floor —
// is nearer than that rim and covers it, so the line broke exactly where two
// parts meet (playtest #140). Each hull vertex therefore slides toward the eye
// by most of half the part's LOCAL thickness there (`outlinePull`): far enough
// to win over what pokes in from behind, never so far it covers the part's own
// face or anything in front of the part's middle. Local, because one number
// per part fails a hollow cuff (wide, but a thin wall) and an L-shaped boot.
// The cap at `PULL_CAP·sqrt(half·thickness)` keeps the rim of a big round part
// from thickening inward, where its near and far faces converge.

const PULL_CAP = 1.4
/** Short of the part's middle: a slide of the full half-thickness lands a rim
 *  vertex level with the part's own nearest face, and the two flicker. */
const PULL_DEPTH = 0.7

/**
 * Half the part's thickness at each vertex: straight in, against its normal,
 * to the nearest vertex of the same part on the far side (one within a cone
 * of that line). 0 where nothing lies opposite (an open sheet).
 */
export const halfThickness = (geo: BufferGeometry): Float32Array => {
  const pos = geo.attributes.position!
  const nor = geo.attributes.normal
  const n = pos.count
  const out = new Float32Array(n)
  if (!nor) return out
  // Unique positions only: the seams of a merged part repeat them. (Plain
  // arrays: the double loop below is a tenth of a level's whole build.)
  const P = new Float64Array(n * 3)
  const N = new Float64Array(n * 3)
  for (let i = 0; i < n; i++) {
    P[i * 3] = pos.getX(i)
    P[i * 3 + 1] = pos.getY(i)
    P[i * 3 + 2] = pos.getZ(i)
    N[i * 3] = nor.getX(i)
    N[i * 3 + 1] = nor.getY(i)
    N[i * 3 + 2] = nor.getZ(i)
  }
  const at = new Int32Array(n)
  const U = new Float64Array(n * 3)
  const keyOf = new Map<string, number>()
  let m = 0
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(P[i * 3]! * 1e4)},${Math.round(P[i * 3 + 1]! * 1e4)},${Math.round(P[i * 3 + 2]! * 1e4)}`
    let q = keyOf.get(k)
    if (q === undefined) {
      q = m++
      keyOf.set(k, q)
      U[q * 3] = P[i * 3]!
      U[q * 3 + 1] = P[i * 3 + 1]!
      U[q * 3 + 2] = P[i * 3 + 2]!
    }
    at[i] = q
  }
  const end = m * 3
  // Copies of one position (a seam) must slide alike, or the hull cracks open
  // along the seam: each takes the thinnest of them.
  const thin = new Float32Array(m).fill(Infinity)
  for (let i = 0; i < n; i++) {
    const px = P[i * 3]!
    const py = P[i * 3 + 1]!
    const pz = P[i * 3 + 2]!
    const nx = N[i * 3]!
    const ny = N[i * 3 + 1]!
    const nz = N[i * 3 + 2]!
    let best = Infinity
    for (let j = 0; j < end; j += 3) {
      const dx = px - U[j]!
      const dy = py - U[j + 1]!
      const dz = pz - U[j + 2]!
      const along = dx * nx + dy * ny + dz * nz
      if (along <= 1e-5 || along >= best) continue
      // Within a cone of ~35° around the inward line.
      if (dx * dx + dy * dy + dz * dz <= along * along * 1.5) best = along
    }
    const h = best < Infinity ? best / 2 : 0
    const q = at[i]!
    if (h < thin[q]!) thin[q] = h
  }
  for (let i = 0; i < n; i++) out[i] = thin[at[i]!]!
  return out
}

/** How far a hull vertex slides toward the eye, for a hull `thickness` thick. */
export const pullFor = (half: number, thickness: number): number =>
  Math.max(0, Math.min(PULL_DEPTH * half, PULL_CAP * Math.sqrt(half * thickness)))

/**
 * Measured halves by part SHAPE. Every spawn of an enemy builds the same parts
 * afresh, and the measure is quadratic in a part's vertices (4–12 ms a rig),
 * so a mid-fight spawn would hitch on a phone: the shape (positions + normals,
 * hashed) finds the measure of the last one. Bounded; cleared when full.
 */
const halfCache = new Map<string, Float32Array>()
const HALF_CACHE_MAX = 4096
const shapeKey = (geo: BufferGeometry): string => {
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  const bits = new Uint32Array(1)
  const f = new Float32Array(bits.buffer)
  for (const name of ['position', 'normal']) {
    const a = geo.attributes[name]
    if (!a) continue
    const arr = a.array
    for (let i = 0; i < arr.length; i++) {
      f[0] = arr[i]!
      h1 = Math.imul(h1 ^ bits[0]!, 0x01000193)
      h2 = Math.imul(h2 + bits[0]!, 0x5bd1e995) ^ (h2 >>> 15)
    }
  }
  return `${geo.attributes.position!.count}:${h1 >>> 0}:${h2 >>> 0}`
}

/** Tag every vertex of `geo` with its pull (see above). */
export const tagOutlinePull = (geo: BufferGeometry, thickness: number): BufferGeometry => {
  const key = shapeKey(geo)
  let half = halfCache.get(key)
  if (!half) {
    half = halfThickness(geo)
    if (halfCache.size >= HALF_CACHE_MAX) halfCache.clear()
    halfCache.set(key, half)
  }
  const pull = new Float32Array(half.length)
  for (let i = 0; i < half.length; i++) pull[i] = pullFor(half[i]!, thickness)
  geo.setAttribute('outlinePull', new Float32BufferAttribute(pull, 1))
  return geo
}

// ─── Rig builder: one skinned mesh per character ─────────────────────────────
//
// Parts are authored in their BONE's local space. `build()` bakes every part
// into the rig's bind pose, tags each vertex with its bone (rigid skinning,
// weight 1) and merges the lot into ONE SkinnedMesh with two material groups
// (toon, glow) plus ONE outline SkinnedMesh bound to the same skeleton. A whole
// android is therefore 3 draw calls however many parts it has, and every part
// still animates independently by rotating its bone.

interface PartSpec {
  bone: number
  geo: BufferGeometry
  glow: boolean
  outline: boolean
}

export interface Rig {
  root: Group
  mesh: SkinnedMesh
  outline: SkinnedMesh | null
  bones: Record<string, Bone>
  rest: Record<string, { p: Vector3; q: Quaternion }>
  material: MeshToonMaterial
  glowMaterial: MeshBasicMaterial
  height: number
  /** How far it stands over `height` at the top (a sculpt's burning hair):
   *  what hangs over its head goes up by this. */
  crown?: number
}

export class RigBuilder {
  private bones: Bone[] = []
  private byName = new Map<string, number>()
  private parts: PartSpec[] = []

  bone(name: string, parent: string | null, p: V3, r: V3 = [0, 0, 0]): this {
    const b = new Bone()
    b.name = name
    b.position.set(p[0], p[1], p[2])
    b.rotation.set(r[0], r[1], r[2])
    if (parent !== null) {
      const pi = this.byName.get(parent)
      if (pi === undefined) throw new Error(`[rig] unknown parent bone ${parent}`)
      this.bones[pi]!.add(b)
    }
    this.byName.set(name, this.bones.length)
    this.bones.push(b)
    return this
  }

  /** Add a part (geometry in bone space) painted one colour. */
  part(bone: string, geo: BufferGeometry, hex: string, opts: { p?: V3; r?: V3; s?: V3 | number; glow?: boolean; outline?: boolean } = {}): this {
    const bi = this.byName.get(bone)
    if (bi === undefined) throw new Error(`[rig] unknown bone ${bone}`)
    xform(geo, opts.p, opts.r, opts.s ?? 1)
    if (!geo.attributes.color) paint(geo, hex)
    this.parts.push({ bone: bi, geo, glow: !!opts.glow, outline: opts.outline !== false })
    return this
  }

  /** Add a pre-painted geometry (use `paintBy` for gradients / stripes). */
  painted(bone: string, geo: BufferGeometry, opts: { p?: V3; r?: V3; s?: V3 | number; glow?: boolean; outline?: boolean } = {}): this {
    return this.part(bone, geo, '#ffffff', opts)
  }

  /** Each part's geometry, in model space once `build` has run (a part is
   *  moved into its bone's place there): the z-fighting tests read them. */
  get partGeometries(): BufferGeometry[] {
    return this.parts.map(p => p.geo)
  }

  /** Mirror helper: calls `fn` for side = -1 (left) and +1 (right). */
  mirror(fn: (side: -1 | 1, tag: 'L' | 'R') => void): this {
    fn(-1, 'L')
    fn(1, 'R')
    return this
  }

  build(opts: { outline?: number; height?: number } = {}): Rig {
    const root = this.bones[0]
    if (!root) throw new Error('[rig] no bones')
    root.updateMatrixWorld(true)

    const toonGeos: BufferGeometry[] = []
    const glowGeos: BufferGeometry[] = []
    const outlineGeos: BufferGeometry[] = []
    const thickness = opts.outline ?? 0.025
    for (const part of this.parts) {
      const g = part.geo
      g.applyMatrix4(this.bones[part.bone]!.matrixWorld)
      // Every part (glow too: one merged geometry needs one attribute set).
      tagOutlinePull(g, thickness)
      const n = g.attributes.position!.count
      const idx = new Uint16Array(n * 4)
      const w = new Float32Array(n * 4)
      for (let i = 0; i < n; i++) {
        idx[i * 4] = part.bone
        w[i * 4] = 1
      }
      g.setAttribute('skinIndex', new Uint16BufferAttribute(idx, 4))
      g.setAttribute('skinWeight', new Float32BufferAttribute(w, 4))
      ;(part.glow ? glowGeos : toonGeos).push(facesOf(g))
      if (part.outline) outlineGeos.push(g)
    }

    const material = rigToon()
    const glowMaterial = rigGlow()
    let geometry: BufferGeometry
    let mats: Material | Material[]
    if (glowGeos.length > 0 && toonGeos.length > 0) {
      geometry = merge([merge(toonGeos), merge(glowGeos)], true)
      mats = [material, glowMaterial]
    } else if (glowGeos.length > 0) {
      geometry = merge(glowGeos)
      mats = glowMaterial
    } else {
      geometry = merge(toonGeos)
      mats = material
    }

    const skeleton = new Skeleton(this.bones)
    const mesh = new SkinnedMesh(geometry, mats)
    mesh.add(root)
    mesh.bind(skeleton)
    mesh.frustumCulled = false

    let outline: SkinnedMesh | null = null
    if (thickness > 0 && outlineGeos.length > 0) {
      const og = outlineGeos.length === this.parts.length && glowGeos.length === 0 && outlineGeos.every((g, i) => g === toonGeos[i])
        ? geometry
        : merge(outlineGeos)
      outline = new SkinnedMesh(og, outlineMat(thickness, undefined, true))
      outline.bind(skeleton, mesh.bindMatrix)
      outline.frustumCulled = false
      outline.renderOrder = -1
    }

    const group = new Group()
    group.add(mesh)
    if (outline) group.add(outline)

    const bones: Record<string, Bone> = {}
    const rest: Record<string, { p: Vector3; q: Quaternion }> = {}
    for (const b of this.bones) {
      bones[b.name] = b
      rest[b.name] = { p: b.position.clone(), q: b.quaternion.clone() }
    }
    return { root: group, mesh, outline, bones, rest, material, glowMaterial, height: opts.height ?? 1.5 }
  }
}

/**
 * Another of the same: its geometry shared, bones and materials of its own (the
 * Glitch Stalker's holograms are it, whichever model it wears). No outline.
 */
export const twinRig = (of: Rig): Rig => {
  const from = of.mesh.skeleton.bones
  const bones: Record<string, Bone> = {}
  const list = from.map((q) => {
    const b = new Bone()
    b.name = q.name
    const at = of.rest[q.name]
    b.position.copy(at?.p ?? q.position)
    b.quaternion.copy(at?.q ?? q.quaternion)
    if (q.name) bones[q.name] = b
    return b
  })
  from.forEach((q, i) => {
    const up = from.indexOf(q.parent as Bone)
    if (up >= 0) list[up]!.add(list[i]!)
  })
  const material = rigToon()
  const glowMaterial = rigGlow()
  const mesh = new SkinnedMesh(of.mesh.geometry, of.mesh.geometry.groups.length === 2 ? [material, glowMaterial] : of.glowMaterial === (of.mesh.material as unknown) ? glowMaterial : material)
  mesh.add(list[0]!)
  mesh.bind(new Skeleton(list, of.mesh.skeleton.boneInverses), of.mesh.bindMatrix)
  mesh.frustumCulled = false
  const root = new Group()
  root.scale.copy(of.root.scale)
  root.add(mesh)
  return { root, mesh, outline: null, bones, rest: of.rest, material, glowMaterial, height: of.height }
}

// ─── Pose helpers ────────────────────────────────────────────────────────────

const _pq = new Quaternion()
const _pe = new Euler()

/** Set a bone to its rest rotation plus an euler offset (radians). */
export const pose = (rig: Rig, name: string, rx = 0, ry = 0, rz = 0): void => {
  const b = rig.bones[name]
  const r = rig.rest[name]
  if (!b || !r) return
  _pe.set(rx, ry, rz)
  _pq.setFromEuler(_pe)
  b.quaternion.copy(r.q).multiply(_pq)
}

const _pt = new Quaternion()
/**
 * `pose`, weighted: the bone turns from wherever the layers before put it
 * (a gait, an idle) toward the target by `w` 0..1. A layer laid on with
 * `pose(rig, b, k * x)` starts from REST the moment `k` leaves 0, so the
 * joint jumps from the layer below; this one starts from where it is.
 */
export const poseToward = (rig: Rig, name: string, rx: number, ry: number, rz: number, w: number): void => {
  if (w === 0) return
  const b = rig.bones[name]
  const r = rig.rest[name]
  if (!b || !r) return
  _pe.set(rx, ry, rz)
  _pt.copy(r.q).multiply(_pq.setFromEuler(_pe))
  // A weight past 1 (a spring overshooting) carries the joint past its target
  // along the same arc, one below 0 back past where it started (#183).
  if (w === 1) b.quaternion.copy(_pt)
  else b.quaternion.slerp(_pt, w)
}

/** Turn a bone by an extra euler rotation in its own frame, on top of what
 *  the layers before set: a recoil, a flinch, a glance (#183). */
export const poseAdd = (rig: Rig, name: string, rx: number, ry: number, rz: number): void => {
  if (rx === 0 && ry === 0 && rz === 0) return
  const b = rig.bones[name]
  if (!b) return
  _pe.set(rx, ry, rz)
  b.quaternion.multiply(_pq.setFromEuler(_pe))
}

/** Offset a bone from its rest position (units, bone-parent space). */
export const nudge = (rig: Rig, name: string, dx = 0, dy = 0, dz = 0): void => {
  const b = rig.bones[name]
  const r = rig.rest[name]
  if (!b || !r) return
  b.position.set(r.p.x + dx, r.p.y + dy, r.p.z + dz)
}

export const scaleBone = (rig: Rig, name: string, sx: number, sy = sx, sz = sx): void => {
  const b = rig.bones[name]
  if (b) b.scale.set(sx, sy, sz)
}

/** Static (non-skinned) merged prop mesh + optional outline, as one Group. */
export const staticProp = (toonGeos: BufferGeometry[], glowGeos: BufferGeometry[], material: Material, glowMaterial: Material, outline = 0.02): Group => {
  const g = new Group()
  if (toonGeos.length) {
    if (outline > 0) for (const t of toonGeos) tagOutlinePull(t, outline)
    const geo = merge(toonGeos)
    g.add(new Mesh(geo, material))
    if (outline > 0) {
      const o = new Mesh(geo, outlineMat(outline))
      o.renderOrder = -1
      g.add(o)
    }
  }
  if (glowGeos.length) g.add(new Mesh(merge(glowGeos), glowMaterial))
  return g
}

/** Baseline arm (`engine/compileAhead.ts`). */
const FREE_SHARED = perfFlag('bosswarm-legacy')
/** Free the geometry under a rig that is done with, except a sculpt's
 *  (`sculpted.ts`): that one is shared with every other rig of the same machine.
 *  A cameo's or a portrait's rig freeing it took the boss waiting in his room
 *  off the graphics card (2026-12-24). A mission that ends frees them all. */
export const dropGeometry = (root: Object3D): void => {
  root.traverse((o) => {
    const g = (o as Mesh).geometry as BufferGeometry | undefined
    if (g && (!g.userData.shared || FREE_SHARED)) g.dispose()
  })
}
