import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, Vector3 } from 'three'
import { rbox, rcone, xform, paint, paintBy, merge, stone } from '../kit'
import { toonVC, glowVC, outlineMat } from '../toon'

/**
 * The Deep Mine's rock (`world/stages/drill.ts`), the Glacier's ice pillars
 * and icicles in stone (`sim/stages/icePillars.ts`, `icicles.ts` pick these
 * on the drill theme):
 *
 *  - a boulder filling its cell: one broken stone (kit `stone`: a ball cut
 *    by seeded fracture planes), flat-bottomed where it
 *    sits. Flat broken faces, each in its own tone, crisp edges between them,
 *    darker at its foot and faintly bedded like mine rock. Convex, and its
 *    outline hull watertight and outside every face, so it can never show
 *    through it (owner 2026-12-16:
 *    the soft-min rock's creases came out as a sawtooth of dents up to 16 cm
 *    deep on a coarse mesh, and its outline showed through them as dark
 *    spikes; owner 2026-12-14: three stacked lumps whose outlines cut
 *    through one another read as garbage). Loose scree round its base, the
 *    same kind of stone, a gap clear of it and with an outline of its own (a
 *    stone sunk in the boulder drew its outline as slivers across its face).
 *    A cracked one has glowing amber fissures lying ON its faces (ribbons
 *    following the surface, sunk at their edges) and gives way to a full
 *    charge or a Drill Bomb;
 *  - a stalactite hanging from the cave roof, tip down, that drops.
 */

const STONE = '#7a6650'
const STONE_DARK = '#5a4a3a'
const STONE_LIGHT = '#9a8468'
const SEAM = '#ffb12a'

/** The boulder: its mean radius (m) and stretch before the cuts' hull, the
 *  widest it may reach from its cell's middle (m; the cell is 3 m, its walls
 *  must not take it in), and how far its flat foot sinks into the floor (m). */
const BOULDER_R = 1.2
const BOULDER_STRETCH = [1, 1.18, 0.92] as const
const BOULDER_REACH = 1.3
const BOULDER_SINK = 0.05
/** Its fracture planes: how many, and where its flat foot is cut (of the
 *  ball's radius). */
const CUTS = [11, 15] as const
const FOOT_AT = 0.68
/** The scree at its foot: how many stones, their radii (m), the gap kept
 *  between a stone and the boulder (m: clear of both outlines), and the
 *  farthest a stone may reach from the cell's middle (m; the cell is 3 m). */
const SCREE = 5
const SCREE_R = [0.15, 0.27] as const
const SCREE_GAP = 0.09
const SCREE_EDGE = 1.47
/** A cracked boulder's fissures: how many, their length (m), the step a
 *  ribbon is laid in (m: short, so it bends over an edge rather than cutting
 *  under it), how far a fissure wanders per step (rad), its glowing width
 *  (m), how far its top stands off the face (under the outline's 3.5 cm,
 *  never in the face's plane) and how deep its sides sink into the stone (m). */
const FISSURES = 5
const FISSURE_LEN = [0.8, 1.35] as const
const FISSURE_STEP = 0.06
const FISSURE_WANDER = 0.35
const FISSURE_W = 0.12
const FISSURE_OUT = 0.014
const FISSURE_SINK = 0.05

let whole: Body | null = null
let cracked: Body | null = null

interface Body {
  /** The stone (and its outline: kit `stone` closes its hull itself). */
  stone: BufferGeometry
  /** The loose stones round its foot, clear of it. */
  scree: BufferGeometry
  /** The cracked one's glowing fissures. */
  seams: BufferGeometry | null
}

const seeded = (seed: number): (() => number) => {
  let st = (Math.imul(seed | 0, 2654435761) >>> 0) || 1
  return () => {
    st = (Math.imul(st, 1664525) + 1013904223) >>> 0
    return st / 4294967296
  }
}

/** A face plane of a convex stone: n·p = d (n outward, unit). */
interface Plane { n: Vector3; d: number }

/** A broken stone, convex, and its face planes. */
interface Stone {
  geo: BufferGeometry
  planes: Plane[]
}

/** Kit `stone`'s face planes (its no-area seams left out). */
const planesOf = (g: BufferGeometry): Plane[] => {
  const pos = g.attributes.position!
  const idx = g.index!
  const out: Plane[] = []
  const a = new Vector3()
  const b = new Vector3()
  const c = new Vector3()
  for (let i = 0; i < idx.count; i += 3) {
    a.fromBufferAttribute(pos, idx.getX(i))
    b.fromBufferAttribute(pos, idx.getX(i + 1))
    c.fromBufferAttribute(pos, idx.getX(i + 2))
    const n = b.clone().sub(a).cross(c.clone().sub(a))
    if (n.lengthSq() < 1e-12) continue
    n.normalize()
    const d = n.dot(a)
    if (!out.some(p => p.n.dot(n) > 0.99999 && Math.abs(p.d - d) < 1e-4)) out.push({ n, d })
  }
  return out
}

/** The boulder's stone (its middle at the origin), its reach held. */
const boulderStone = (seed: number): Stone => {
  const geo = stone(BOULDER_R, seed, { cuts: CUTS, foot: FOOT_AT, stretch: BOULDER_STRETCH, detail: 3 })
  const pos = geo.attributes.position!
  let far = 0
  for (let i = 0; i < pos.count; i++) far = Math.max(far, Math.hypot(pos.getX(i), pos.getZ(i)))
  const k = Math.min(1, BOULDER_REACH / far)
  geo.scale(k, 1, k)
  return { geo, planes: planesOf(geo) }
}

/** Where the ray from the stone's middle along `dir` leaves it, and the face's
 *  normal there (the stone is convex: the nearest plane it crosses). */
const surface = (st: Stone, dir: Vector3): { p: Vector3; n: Vector3 } => {
  let t = Infinity
  let n = st.planes[0]!.n
  for (const pl of st.planes) {
    const k = dir.dot(pl.n)
    if (k <= 1e-6) continue
    const u = pl.d / k
    if (u < t) { t = u; n = pl.n }
  }
  return { p: dir.clone().multiplyScalar(t), n: n.clone() }
}

/** Stone colour by height: dark and dusty at the foot, lighter up top, in
 *  faint beds (the mine's strata). `paintBy` keeps the faces' own tones. */
const stonePaint = (g: BufferGeometry, top: number): BufferGeometry => {
  const low = new Color(STONE_DARK)
  const mid = new Color(STONE)
  const high = new Color(STONE_LIGHT)
  const c = new Color()
  return paintBy(g, (x, y, z) => {
    const h = Math.min(1, Math.max(0, y / top))
    if (h < 0.35) c.copy(low).lerp(mid, h / 0.35)
    else c.copy(mid).lerp(high, (h - 0.35) / 0.65 * 0.7)
    const bed = Math.sin(y * 9 + Math.sin(x * 1.7 + z * 1.3) * 0.8)
    return c.multiplyScalar(1 + bed * 0.05)
  })
}

/**
 * Glowing fissures over a stone (its own space: the middle at the origin):
 * each runs from its upper half across it and down, wandering, in short
 * steps projected onto its faces, and is laid as a ribbon: its top a little
 * off the faces (every corner projected onto the face under it), its sides
 * sunk into the stone, its ends tapered. Each forks once. Seeded.
 */
const fissures = (st: Stone, bottom: number, seed: number): BufferGeometry => {
  const rnd = seeded(seed)
  const parts: BufferGeometry[] = []
  /** A point on the stone near `q` (radially), lifted `out` off its face. */
  const onto = (q: Vector3, out: number): Vector3 => {
    const s = surface(st, q.clone().normalize())
    return s.p.addScaledVector(s.n, out)
  }
  const ribbon = (path: Array<{ p: Vector3; n: Vector3 }>, w: number): void => {
    if (path.length < 2) return
    const v: number[] = []
    const ix: number[] = []
    const at = (p: Vector3): number => { v.push(p.x, p.y, p.z); return v.length / 3 - 1 }
    const V = (i: number): Vector3 => new Vector3(v[i * 3], v[i * 3 + 1], v[i * 3 + 2])
    /** A triangle wound to face `out`. */
    const tri = (a: number, b: number, c: number, out: Vector3): void => {
      const A = V(a)
      if (V(b).sub(A).cross(V(c).sub(A)).dot(out) >= 0) ix.push(a, b, c)
      else ix.push(a, c, b)
    }
    const last = path.length - 1
    const rows = path.map(({ p, n }, k) => {
      const t = path[Math.min(last, k + 1)]!.p.clone().sub(path[Math.max(0, k - 1)]!.p)
      t.addScaledVector(n, -t.dot(n)).normalize()
      const s = new Vector3().crossVectors(n, t).normalize()
      // Tapered ends: a crack runs out to a hairline.
      const hw = w * 0.5 * (k === 0 || k === last ? 0.25 : 1)
      return {
        tl: at(onto(p.clone().addScaledVector(s, hw), FISSURE_OUT)),
        tm: at(p.clone().addScaledVector(n, FISSURE_OUT)),
        tr: at(onto(p.clone().addScaledVector(s, -hw), FISSURE_OUT)),
        bl: at(p.clone().addScaledVector(s, hw * 0.6).addScaledVector(n, -FISSURE_SINK)),
        br: at(p.clone().addScaledVector(s, -hw * 0.6).addScaledVector(n, -FISSURE_SINK)),
        n, s, t
      }
    })
    for (let k = 0; k < last; k++) {
      const a = rows[k]!
      const b = rows[k + 1]!
      const n = a.n.clone().add(b.n)
      tri(a.tl, a.tm, b.tm, n); tri(a.tl, b.tm, b.tl, n)
      tri(a.tm, a.tr, b.tr, n); tri(a.tm, b.tr, b.tm, n)
      const s = a.s.clone().add(b.s)
      tri(a.tl, b.tl, b.bl, s); tri(a.tl, b.bl, a.bl, s)
      s.negate()
      tri(a.tr, b.br, b.tr, s); tri(a.tr, a.br, b.br, s)
    }
    for (const [e, out] of [[rows[0]!, rows[0]!.t.clone().negate()], [rows[last]!, rows[last]!.t]] as const) {
      tri(e.tl, e.tm, e.bl, out); tri(e.tm, e.br, e.bl, out); tri(e.tm, e.tr, e.br, out)
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(v, 3))
    geo.setIndex(ix)
    geo.computeVertexNormals()
    parts.push(paint(geo, SEAM))
  }
  /** One crack from `from` along `heading` (tangent), `len` m, wandering;
   *  it stops short of the foot (dust, not fire, down there). */
  const crack = (from: Vector3, heading: Vector3, len: number): Array<{ p: Vector3; n: Vector3 }> => {
    let cur = surface(st, from.clone().normalize())
    const path = [cur]
    const h = heading.clone()
    let turn = 0
    for (let l = 0; l < len; l += FISSURE_STEP) {
      turn += (rnd() - 0.5) * FISSURE_WANDER
      turn *= 0.8
      h.addScaledVector(h.clone().cross(cur.n), turn * 0.5)
      h.addScaledVector(cur.n, -h.dot(cur.n)).normalize()
      const next = surface(st, cur.p.clone().addScaledVector(h, FISSURE_STEP).normalize())
      if (next.p.y < bottom) break
      path.push(next)
      cur = next
    }
    return path
  }
  for (let f = 0; f < FISSURES; f++) {
    // Start on its upper half, round the stone; run across it and down.
    const a = (f / FISSURES + rnd() * 0.15) * Math.PI * 2
    const want = new Vector3(Math.cos(a), 0.25 + rnd() * 0.45, Math.sin(a)).normalize()
    const start = surface(st, want)
    const side = rnd() < 0.5 ? 1 : -1
    const heading = new Vector3(-Math.sin(a) * side, -0.6, Math.cos(a) * side)
    heading.addScaledVector(start.n, -heading.dot(start.n)).normalize()
    const len = FISSURE_LEN[0] + rnd() * (FISSURE_LEN[1] - FISSURE_LEN[0])
    const path = crack(start.p, heading, len)
    ribbon(path, FISSURE_W)
    // A fork from its middle, thinner, the other way down.
    if (path.length > 6) {
      const mid = path[Math.floor(path.length / 2)]!
      const fork = new Vector3(Math.sin(a) * side, -0.7, -Math.cos(a) * side)
      fork.addScaledVector(mid.n, -fork.dot(mid.n)).normalize()
      ribbon(crack(mid.p, fork, len * 0.45), FISSURE_W * 0.65)
    }
  }
  return merge(parts)
}

/** How far the stone reaches from the y axis toward `a` (rad) up to height
 *  `h` (m, its foot at 0), and a little either side: rays out to its faces. */
const reachToward = (st: Stone, lift: number, a: number, h: number): number => {
  let m = 0
  const o = new Vector3()
  const dir = new Vector3()
  for (let y = 0; y <= h; y += 0.05) {
    for (const da of [-0.3, -0.15, 0, 0.15, 0.3]) {
      o.set(0, y - lift, 0)
      dir.set(Math.cos(a + da), 0, Math.sin(a + da))
      let t = Infinity
      for (const pl of st.planes) {
        const k = dir.dot(pl.n)
        if (k > 1e-6) t = Math.min(t, (pl.d - pl.n.dot(o)) / k)
      }
      if (t < Infinity && t > 0) m = Math.max(m, t)
    }
  }
  return m
}

const bodyOf = (seed: number, withSeams: boolean): Body => {
  const st = boulderStone(seed)
  st.geo.computeBoundingBox()
  const lift = -st.geo.boundingBox!.min.y - BOULDER_SINK
  const seams = withSeams ? fissures(st, -lift + 0.25, seed + 11)?.translate(0, lift, 0) : null
  const main = st.geo.translate(0, lift, 0)
  main.computeBoundingBox()
  const top = main.boundingBox!.max.y
  stonePaint(main, top)
  // The scree: loose stones round its foot, each on its flat foot, a gap
  // clear of the boulder and inside the cell. A stone with no room is left out.
  const scree: BufferGeometry[] = []
  for (let n = 0; n < SCREE; n++) {
    const a = (n / SCREE) * Math.PI * 2 + seed
    const r = SCREE_R[0] + ((n * 7 + seed) % 5) / 4 * (SCREE_R[1] - SCREE_R[0])
    const s = stone(1, seed * 13 + n, { foot: 0.5, stretch: [1, 0.75, 0.9], detail: 2 })
    s.computeBoundingBox()
    let reach = 0
    const sp = s.attributes.position!
    for (let i = 0; i < sp.count; i++) reach = Math.max(reach, Math.hypot(sp.getX(i), sp.getZ(i)))
    const tall = (s.boundingBox!.max.y - s.boundingBox!.min.y)
    // The boulder's reach that way, up to a little over the stone's height.
    const foot = reachToward(st, lift, a, tall * r + 0.15)
    const k = Math.min(r, (SCREE_EDGE - foot - SCREE_GAP) / (2 * reach))
    if (k < SCREE_R[0] * 0.75) continue
    const d = foot + SCREE_GAP + reach * k
    xform(s, [0, 0, 0], [0, 0, 0], k)
    s.computeBoundingBox()
    xform(s, [Math.cos(a) * d, -s.boundingBox!.min.y - BOULDER_SINK, Math.sin(a) * d], [0, a * 2.3, 0])
    scree.push(stonePaint(s, top))
  }
  return { stone: main, scree: merge(scree), seams }
}

/** A boulder over the group's origin (its cell's floor). */
export const buildBoulder = (isCracked: boolean): Group => {
  if (!whole) whole = bodyOf(5, false)
  if (!cracked) cracked = bodyOf(9, true)
  const body = isCracked ? cracked : whole
  const root = new Group()
  root.add(new Mesh(body.stone, toonVC()))
  const o = new Mesh(body.stone, outlineMat(0.035))
  o.renderOrder = -1
  root.add(o)
  root.add(new Mesh(body.scree, toonVC()))
  const so = new Mesh(body.scree, outlineMat(0.025))
  so.renderOrder = -1
  root.add(so)
  if (body.seams) root.add(new Mesh(body.seams, glowVC()))
  return root
}

let stalGeo: BufferGeometry | null = null
/** Its mount's top over the origin (m), at scale 1. */
export const STALACTITE_MOUNT = 0.18

/** A stalactite hanging from the group's origin (its root at the roof),
 *  tip down, about 1.6 m long, with two smaller ones beside it. */
export const buildStalactite = (): Group => {
  if (!stalGeo) {
    stalGeo = merge([
      xform(paint(rcone(0.36, 0.03, 1.6, 0.03, 7), STONE), [0, -0.8, 0], [Math.PI, 0, 0]),
      xform(paint(rcone(0.2, 0.03, 0.8, 0.03, 6), STONE_DARK), [0.38, -0.4, 0.1], [Math.PI, 0, 0]),
      xform(paint(rcone(0.17, 0.03, 0.7, 0.03, 6), STONE_LIGHT), [-0.32, -0.35, -0.16], [Math.PI, 0, 0]),
      xform(paint(rbox(1.1, 0.24, 0.9, 0.4), STONE_DARK), [0, 0.06, 0])
    ])
  }
  const root = new Group()
  root.add(new Mesh(stalGeo, toonVC()))
  const o = new Mesh(stalGeo, outlineMat(0.025))
  o.renderOrder = -1
  root.add(o)
  return root
}
