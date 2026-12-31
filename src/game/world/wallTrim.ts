import type { BufferGeometry } from 'three'
import { block } from '../models/beam'
import { cap, paint, rbox, sph, tube, xform, type V3 } from '../models/kit'
import { cornerAxes, cornerKey, joinRuns, type InkWall } from './wallInk'

/**
 * ─── A light build's share of the wall decoration ────────────────────────────
 *
 * A light build (`liteDecor`) left out all of it; above 25 fps about 40 % is
 * back, cartoon outline included (owner, 2026-12-25). A share picked at random
 * would leave gap-toothed walls, so it goes by kind:
 *  - the wall tops' caps, all of them: they carry the room's outline against
 *    the sky. Joined along a wall, one piece a run and not one a cell;
 *  - posts on the true corners only, none on a straight wall's joints;
 *  - two in five of the pipes, the light strips and the wall props;
 *  - no baseboards and no storey bands (the walls' ink lines stay there);
 *  - window frames whole: a window is a rare thing.
 *
 * It is merged behind the room's other decoration, so it costs no draw call of
 * its own where there is any, and hides by draw range (`TrimRange`) when the
 * device turns out too slow (`engine/trimWatch.ts`).
 */

/** Of every 5 pipes, strips or props, this many are kept. */
export const TRIM_KEEP = 2
/** Is the n-th one (from 0) kept? Evenly spread, the first one always. */
export const trimPick = (n: number): boolean => (n * TRIM_KEEP) % 5 < TRIM_KEEP

/** The caps and corner posts of every room `keep` asks for, by room. Corners
 *  are found over ALL the walls, so a room built later gets the same ones. */
export const wallTrim = (
  walls: readonly InkWall[], keep: (owner: number) => boolean, colors: { trim: string; pilaster: string }, snowy = false
): Map<number, BufferGeometry[]> => {
  // (A round room's pieces bring their own, `climbMesh.ts`)
  walls = walls.filter(w => !w.soft)
  const out = new Map<number, BufferGeometry[]>()
  const add = (o: number, g: BufferGeometry): void => {
    const l = out.get(o)
    if (l) l.push(g)
    else out.set(o, [g])
  }
  for (const { w, len, y1 } of joinRuns(walls.filter(w => keep(w.owner)).map(w => ({ w, y0: w.top, y1: w.top })))) {
    const L = Math.hypot(w.bx - w.ax, w.bz - w.az)
    const alongX = Math.abs(w.nz) > 0.5
    const x = w.ax + (w.bx - w.ax) / L * len / 2
    const z = w.az + (w.bz - w.az) / L * len / 2
    const along: V3 = alongX ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]
    add(w.owner, xform(block(0.38, len, 0.38, 0.11, colors.trim, 'yY'), [x, y1, z], along))
    if (snowy) add(w.owner, xform(paint(rbox(0.62, 0.26, len + 0.1, 0.45, 8, 4), '#f7fcff'), [x, y1 + 0.2, z], alongX ? [0, Math.PI / 2, 0] : [0, 0, 0]))
  }
  const axes = cornerAxes(walls)
  const posts = new Map<string, { x: number; z: number; owner: number; lo: number; hi: number }>()
  for (const w of walls) {
    for (const [x, z] of [[w.ax, w.az], [w.bx, w.bz]] as const) {
      const key = cornerKey(x, z)
      if (axes.get(key) !== 3) continue
      const c = posts.get(key)
      if (!c) posts.set(key, { x, z, owner: w.owner, lo: w.low, hi: w.top })
      else { c.lo = Math.min(c.lo, w.low); c.hi = Math.max(c.hi, w.top) }
    }
  }
  for (const { x, z, owner, lo, hi } of posts.values()) {
    if (!keep(owner)) continue
    const h = hi - lo + 0.25
    // (Its ends are under the ball and in the floor: a plain tube, a tenth of the full build's.)
    add(owner, xform(paint(tube(0.3, 0.3, h, 10), colors.pilaster), [x, lo + h / 2, z]))
    add(owner, xform(block(0.66, 0.5, 0.66, 0.19, colors.trim, 'Y', 0.55), [x, hi + 0.27, z]))
  }
  return out
}

/**
 * A full build's rails, every device's walls (owner, 2026-12-26: 240,000
 * triangles in one view, 97,000 of them the trim of two rooms): the cap along
 * the top, the skirting along the foot and, with `storey`, a rail at every
 * storey. One piece a wall, not one a cell with its two round ends (140
 * triangles every 3 m for the cap alone). The ends stand in the corner posts.
 */
export const wallRails = (
  walls: readonly InkWall[], keep: (owner: number) => boolean,
  colors: { trim: string; pilaster: string; wallLow: string }, storey: number | null = null, snowy = false
): Map<number, BufferGeometry[]> => {
  const mine = walls.filter(w => !w.soft && keep(w.owner))
  const out = new Map<number, BufferGeometry[]>()
  /** Rails along the walls `at` gives heights for, `off` m into the room. */
  const lay = (at: (w: InkWall) => number[], off: number, make: (len: number) => BufferGeometry, turn = true): void => {
    for (const { w, len, y0 } of joinRuns(mine.flatMap(w => at(w).map(y => ({ w, y0: y, y1: y }))))) {
      const L = Math.hypot(w.bx - w.ax, w.bz - w.az)
      const alongX = Math.abs(w.nz) > 0.5
      const x = w.ax + (w.bx - w.ax) / L * len / 2 + w.nx * off
      const z = w.az + (w.bz - w.az) / L * len / 2 + w.nz * off
      const r: V3 = turn ? (alongX ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]) : (alongX ? [0, Math.PI / 2, 0] : [0, 0, 0])
      const l = out.get(w.owner) ?? []
      l.push(xform(make(len), [x, y0, z], r))
      out.set(w.owner, l)
    }
  }
  lay(w => [w.top], 0, len => paint(cap(0.2, len - 0.4, 10, 1), colors.trim))
  if (snowy) lay(w => [w.top + 0.2], 0, len => paint(rbox(0.62, 0.26, len + 0.1, 0.45, 8, 4), '#f7fcff'), false)
  lay(w => (w.foot === null ? [] : [w.foot + 0.14]), 0.06, len => paint(cap(0.13, len - 0.3, 8, 1), colors.wallLow))
  if (storey) {
    lay(w => {
      const n = Math.max(1, Math.ceil((w.top - w.low) / storey - 0.05))
      return Array.from({ length: n - 1 }, (_, m) => w.low + (w.top - w.low) * (m + 1) / n)
    }, 0.08, len => paint(cap(0.1, len - 0.3, 8, 1), colors.pilaster))
  }
  return out
}

/** A corner post `h` m tall (centred) and its ball. The post is an open tube:
 *  its ends are in the floor and in the ball. (One stands every 3 m, each drawn
 *  twice with its outline: the ball is 60 triangles, not 120, 2026-12-31.) */
export const postGeo = (h: number): BufferGeometry => tube(0.3, 0.3, h, 12)
export const postBall = (): BufferGeometry => sph(0.34, 10, 4)

/** A merged mesh whose tail, from index `from` on, is a light build's trim. */
export interface TrimRange { geo: BufferGeometry; from: number }

const indices = (g: BufferGeometry): number => g.index ? g.index.count : g.getAttribute('position').count
/** Where the trim starts in a mesh merged from `base` and then the trim. */
export const trimRange = (geo: BufferGeometry, base: readonly BufferGeometry[]): TrimRange =>
  ({ geo, from: base.reduce((a, g) => a + indices(g), 0) })
/** Draw it with its trim, or without. */
export const showTrimRange = ({ geo, from }: TrimRange, on: boolean): void => { geo.setDrawRange(0, on ? Infinity : from) }
