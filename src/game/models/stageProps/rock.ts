import { BoxGeometry, Color, Group, Matrix4, Mesh, Vector3, type BufferGeometry } from 'three'
import { rbox, rcone, rock, xform, paint, paintBy, merge, stripUv } from '../kit'
import { toonVC, glowVC, outlineMat } from '../toon'

/**
 * The Deep Mine's rock (`world/stages/drill.ts`), the Glacier's ice pillars
 * and icicles in stone (`sim/stages/icePillars.ts`, `icicles.ts` pick these
 * on the drill theme):
 *
 *  - a boulder filling its cell: one broken stone (one silhouette, so no
 *    outline crosses inside it), darker at its foot, faintly bedded like mine
 *    rock, loose scree round its base; a cracked one has glowing amber
 *    fissures running over its faces and gives way to a full charge or a
 *    Drill Bomb (owner 2026-12-14: three stacked lumps whose outlines cut
 *    through one another read as garbage);
 *  - a stalactite hanging from the cave roof, tip down, that drops.
 */

const STONE = '#7a6650'
const STONE_DARK = '#5a4a3a'
const STONE_LIGHT = '#9a8468'
const SEAM = '#ffb12a'

/** The boulder: its mean radius before the stretch, its height share, the
 *  widest it may reach from its cell's middle (m; the cell is 3 m, its walls
 *  must not take it in), and how far its foot sinks into the floor (m). */
const BOULDER_R = 1.2
const BOULDER_TALL = 1.2
const BOULDER_REACH = 1.3
const BOULDER_SINK = 0.03
/** The scree at its foot: how many stones, their radii (m). */
const SCREE = 5
const SCREE_R = [0.14, 0.26] as const
/** A cracked boulder's fissures: how many, their steps over the surface, a
 *  fissure's glowing width and depth (m), how far its middle sits out of the
 *  face (a few cm of it stand out); then the scorch painted into
 *  the stone along it (the vertices on it, and their neighbours by half). */
const FISSURES = 5
const FISSURE_STEPS = [6, 10] as const
const FISSURE_W = 0.15
const FISSURE_D = 0.1
const FISSURE_OUT = 0.025
const SCORCH = 0.62

let whole: Body | null = null
let cracked: Body | null = null

interface Body {
  stone: BufferGeometry
  /** The cracked one's glowing fissures. */
  seams: BufferGeometry | null
}

/** Moves a geometry so its lowest point is at y (m). */
const footAt = (g: BufferGeometry, y: number): BufferGeometry => {
  g.computeBoundingBox()
  return g.translate(0, y - g.boundingBox!.min.y, 0)
}

/** The widest a geometry reaches from the y axis (m). */
const reachOf = (g: BufferGeometry): number => {
  const pos = g.attributes.position!
  let m = 0
  for (let i = 0; i < pos.count; i++) m = Math.max(m, Math.hypot(pos.getX(i), pos.getZ(i)))
  return m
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
 * Glowing fissures over a stone: walks over its mesh from vertex to
 * neighbouring vertex, so each crack lies on the faces it crosses, and lays
 * a bar along every step, mostly sunk in the stone (crossing its faces at
 * an angle: never coplanar with them). Each crack forks once. Returns the
 * bars and the scorch per vertex (1 on a crack, ½ beside one). Seeded.
 */
const fissures = (g: BufferGeometry, seed: number): { glow: BufferGeometry; scorch: Float32Array } => {
  let st = (Math.imul(seed | 0, 2654435761) >>> 0) || 1
  const rnd = (): number => {
    st = (Math.imul(st, 1664525) + 1013904223) >>> 0
    return st / 4294967296
  }
  const pos = g.attributes.position!
  const nor = g.attributes.normal!
  const idx = g.index!
  const near: Array<Set<number>> = Array.from({ length: pos.count }, () => new Set())
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i)
    const b = idx.getX(i + 1)
    const c = idx.getX(i + 2)
    near[a]!.add(b).add(c)
    near[b]!.add(a).add(c)
    near[c]!.add(a).add(b)
  }
  const P = (i: number): Vector3 => new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i))
  const N = (i: number): Vector3 => new Vector3(nor.getX(i), nor.getY(i), nor.getZ(i))
  g.computeBoundingBox()
  const top = g.boundingBox!.max.y
  const parts: BufferGeometry[] = []
  const scorch = new Float32Array(pos.count)
  const burn = (i: number): void => {
    scorch[i] = 1
    for (const j of near[i]!) scorch[j] = Math.max(scorch[j]!, 0.5)
  }
  const bar = (i: number, j: number, w: number): void => {
    const p = P(i)
    const q = P(j)
    const n = N(i).add(N(j)).normalize()
    const t = q.clone().sub(p)
    const len = t.length()
    t.normalize()
    const side = new Vector3().crossVectors(n, t).normalize()
    const up = new Vector3().crossVectors(t, side)
    const m = new Matrix4().makeBasis(t, up, side)
    m.setPosition(p.add(q).multiplyScalar(0.5).addScaledVector(up, FISSURE_OUT))
    parts.push(paint(stripUv(new BoxGeometry(len + w * 0.3, FISSURE_D, w)).applyMatrix4(m), SEAM))
    burn(i)
    burn(j)
  }
  /** One crack from vertex `at`, `steps` long, along `heading` (wandering). */
  const crack = (at: number, heading: Vector3, steps: number, w: number): number[] => {
    const path = [at]
    const seen = new Set([at])
    for (let s = 0; s < steps; s++) {
      const from = P(at)
      let next = -1
      let score = -Infinity
      for (const j of near[at]!) {
        if (seen.has(j)) continue
        const d = P(j).sub(from).normalize()
        const k = d.dot(heading) + (rnd() - 0.5) * 0.9
        if (k > score) { score = k; next = j }
      }
      // Stop at the foot (dust, not fire, down there).
      if (next < 0 || pos.getY(next) < top * 0.08) break
      bar(at, next, w)
      seen.add(next)
      path.push(next)
      at = next
    }
    return path
  }
  const mid = new Vector3(0, top * 0.5, 0)
  for (let f = 0; f < FISSURES; f++) {
    // Start on its upper half (seen from its middle), round the stone; run
    // across it and down.
    const a = (f / FISSURES + rnd() * 0.15) * Math.PI * 2
    const want = new Vector3(Math.cos(a), 0.3 + rnd() * 0.4, Math.sin(a)).normalize()
    let at = 0
    let best = -Infinity
    for (let i = 0; i < pos.count; i++) {
      const k = P(i).sub(mid).normalize().dot(want)
      if (k > best) { best = k; at = i }
    }
    const turn = rnd() < 0.5 ? 1 : -1
    const heading = new Vector3(-Math.sin(a) * turn, -0.55, Math.cos(a) * turn).normalize()
    const steps = FISSURE_STEPS[0] + Math.floor(rnd() * (FISSURE_STEPS[1] - FISSURE_STEPS[0] + 1))
    const path = crack(at, heading, steps, FISSURE_W)
    // A fork from its middle, thinner, the other way down.
    if (path.length > 3) {
      const fork = new Vector3(Math.sin(a) * turn, -0.7, -Math.cos(a) * turn).normalize()
      crack(path[Math.floor(path.length / 2)]!, fork, Math.ceil(steps / 2), FISSURE_W * 0.7)
    }
  }
  return { glow: merge(parts), scorch }
}

const bodyOf = (seed: number, withSeams: boolean): Body => {
  const main = xform(rock(BOULDER_R, seed, 11, 8), [0, 0, 0], [0, seed, 0], [1, BOULDER_TALL, 1])
  main.computeVertexNormals()
  const k = Math.min(1, BOULDER_REACH / reachOf(main))
  main.scale(k, 1, k)
  main.computeVertexNormals()
  footAt(main, -BOULDER_SINK)
  main.computeBoundingBox()
  const top = main.boundingBox!.max.y
  const cracks = withSeams ? fissures(main, seed + 11) : null
  // The scree: loose stones round its foot, each resting on the floor.
  const scree: BufferGeometry[] = []
  for (let n = 0; n < SCREE; n++) {
    const a = (n / SCREE) * Math.PI * 2 + seed
    const r = SCREE_R[0] + ((n * 7 + seed) % 5) / 4 * (SCREE_R[1] - SCREE_R[0])
    const d = BOULDER_REACH - r * 0.9
    const s = xform(rock(r, seed * 13 + n, 7, 5), [Math.cos(a) * d, 0, Math.sin(a) * d], [0, a, 0])
    scree.push(stonePaint(footAt(s, -BOULDER_SINK), top))
  }
  stonePaint(main, top)
  if (cracks) {
    const col = main.attributes.color!
    for (let i = 0; i < col.count; i++) {
      const k = 1 - SCORCH * cracks.scorch[i]!
      col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k)
    }
  }
  return { stone: merge([main, ...scree]), seams: cracks?.glow ?? null }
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
