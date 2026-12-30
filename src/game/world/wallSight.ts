import { CELL, Cell, WALL_H, type MapData } from './levelGen'

/**
 * ─── Is a machine wholly behind walls? ──────────────────────────────────────
 *
 * Room culling (`Mission.updateRoomCulling`) shows a room with everything in
 * it, so a machine round the corner of a shown room was drawn too, behind the
 * wall (2026-12-30: with those behind Flux's back, 26 % of all triangles of the
 * tutorial on a very weak phone). This answers it for one machine, from the
 * walls as they are drawn: the edges between a walkable cell and the void, up
 * to their real tops, and the panels of shut doors. Floors, cliffs, ledges and
 * props hide nothing here: when in doubt it is drawn.
 *
 * All that stops a line stands on the floor and runs up from it, so of the
 * lines to one upright line of the machine the one to its TOP is the last to be
 * stopped. Across its width, what shows between walls begins and ends at a
 * corner of one: a line close by each side of every corner in front of it, and
 * a few between for what shows over a wall's top, miss nothing.
 */
export interface WallGrid {
  w: number
  h: number
  /** The wall on x = c between cells c − 1 and c of row j (its top, m). */
  ex: Float32Array
  /** The wall on z = r between rows r − 1 and r of column i. */
  ez: Float32Array
  open: Uint8Array
  /** The edge each door stands on: in `ez` (or `ex`), where, its top (m). */
  doors: Array<{ z: boolean; at: number; top: number }>
  /** Where walls end or turn: x, z of each. */
  corners: Float32Array
}

/** Walls count as this much (m) lower than drawn, doors a lintel's height. */
const SLACK = 0.05
const DOOR_SLACK = 0.4
/** Lines across a machine stand at most this far apart (m). */
const STEP = 0.6
/** A line by a corner passes it this near (m). */
const BY = 0.02
/** Around a machine (m): its ink, what trembles on it. */
const ROUND = 0.2

/** Null where the walls hide nothing (islands in the open sky). */
export const wallGrid = (map: MapData): WallGrid | null => {
  const t = map.terrain
  if (t?.clouds) return null
  const { w, h } = map
  const walk = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < w && j < h && map.cell[j * w + i] !== Cell.Void
  const top = (i: number, j: number): number => {
    const k = j * w + i
    if (!t) return WALL_H - SLACK
    const r = map.room[k]!
    return (r >= 0 ? t.wallTop[r]! : t.floor[k]! + WALL_H + 0.8) - SLACK
  }
  /** Between two cells: only one of them walkable, and there is a wall. */
  const edge = (i: number, j: number, i2: number, j2: number): number => {
    const a = walk(i, j)
    if (a === walk(i2, j2)) return -Infinity
    return a ? top(i, j) : top(i2, j2)
  }
  const ex = new Float32Array((w + 1) * h)
  const ez = new Float32Array(w * (h + 1))
  for (let j = 0; j < h; j++) for (let c = 0; c <= w; c++) ex[j * (w + 1) + c] = edge(c - 1, j, c, j)
  for (let r = 0; r <= h; r++) for (let i = 0; i < w; i++) ez[r * w + i] = edge(i, r - 1, i, r)
  const open = new Uint8Array(w * h)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) open[j * w + i] = walk(i, j) ? 1 : 0
  const doors = map.doors.map((d) => {
    const y = (t ? t.floor[d.j * w + d.i]! : 0) + WALL_H - DOOR_SLACK
    return d.axis === 'x'
      ? { z: false, at: d.j * (w + 1) + d.i + (d.dir > 0 ? 1 : 0), top: y }
      : { z: true, at: (d.j + (d.dir > 0 ? 1 : 0)) * w + d.i, top: y }
  })
  // Every grid point a wall ends or turns at, or changes its height
  const corners: number[] = []
  for (let r = 0; r <= h; r++) for (let c = 0; c <= w; c++) {
    const up = r > 0 ? ex[(r - 1) * (w + 1) + c]! : -Infinity
    const down = r < h ? ex[r * (w + 1) + c]! : -Infinity
    const left = c > 0 ? ez[r * w + c - 1]! : -Infinity
    const right = c < w ? ez[r * w + c]! : -Infinity
    if (up !== down || left !== right || (up > -Infinity && left > -Infinity)) corners.push(c * CELL, r * CELL)
  }
  return { w, h, ex, ez, open, doors, corners: Float32Array.from(corners) }
}

/** Door `n` (of `MapData.doors`) shut, or open even a crack. */
export const shutDoor = (g: WallGrid, n: number, shut: boolean): void => {
  const d = g.doors[n]
  if (d) (d.z ? g.ez : g.ex)[d.at] = shut ? d.top : -Infinity
}

/** Does a wall stop the line from the eye to (px, py, pz) within its first `upTo` (0..1)? */
const stopped = (g: WallGrid, x: number, y: number, z: number, px: number, py: number, pz: number, upTo: number): boolean => {
  const { w, h, ex, ez } = g
  let i = Math.floor(x / CELL)
  let j = Math.floor(z / CELL)
  const dx = px - x
  const dz = pz - z
  const si = dx > 0 ? 1 : -1
  const sj = dz > 0 ? 1 : -1
  const stepX = dx !== 0 ? CELL / Math.abs(dx) : Infinity
  const stepZ = dz !== 0 ? CELL / Math.abs(dz) : Infinity
  let nextX = dx > 0 ? ((i + 1) * CELL - x) / dx : dx < 0 ? (i * CELL - x) / dx : Infinity
  let nextZ = dz > 0 ? ((j + 1) * CELL - z) / dz : dz < 0 ? (j * CELL - z) / dz : Infinity
  for (;;) {
    const at = Math.min(nextX, nextZ)
    if (!(at < upTo)) return false
    const up = y + (py - y) * at
    if (nextX < nextZ) {
      if (j >= 0 && j < h) {
        const c = si > 0 ? i + 1 : i
        if (c >= 0 && c <= w && up < ex[j * (w + 1) + c]!) return true
      }
      i += si
      nextX += stepX
    } else {
      if (i >= 0 && i < w) {
        const r = sj > 0 ? j + 1 : j
        if (r >= 0 && r <= h && up < ez[r * w + i]!) return true
      }
      j += sj
      nextZ += stepZ
    }
  }
}

/** Is the upright drum round (x, z), `r` wide and up to `top`, wholly behind
 *  walls for an eye at (ex, ey, ez)? False whenever that is not sure. */
export const behindWalls = (g: WallGrid, ex: number, ey: number, ez: number, x: number, z: number, r: number, top: number): boolean => {
  const eye = Math.floor(ez / CELL) * g.w + Math.floor(ex / CELL)
  if (!g.open[eye] || ex < 0 || ex >= g.w * CELL) return false
  const R = r + ROUND
  const dx = x - ex
  const dz = z - ez
  const d = Math.hypot(dx, dz)
  if (d < R + 1) return false
  // Its outline as seen from the eye, on the plane through its middle
  const half = (R * d) / Math.sqrt(d * d - R * R)
  // The steepest line to its top: to its near edge from below, its far one from above
  const rise = top + ROUND - ey
  const y = ey + (rise > 0 ? rise * d / (d - R) : rise * d / (d + R))
  // (A wall counts only in front of all of it: it may stand in a doorway)
  const upTo = (d - R) / d
  const ux = dx / d
  const uz = dz / d
  /** The line to `s` metres beside its middle. */
  const free = (s: number): boolean => !stopped(g, ex, ey, ez, x - uz * s, y, z + ux * s, upTo)
  // From the middle out: what shows, mostly shows there
  const n = Math.max(1, Math.ceil(half / STEP))
  if (free(0)) return false
  for (let k = 1; k <= n; k++) if (free(half * k / n) || free(-half * k / n)) return false
  const c = g.corners
  for (let k = 0; k < c.length; k += 2) {
    const qx = c[k]! - ex
    const qz = c[k + 1]! - ez
    const along = qx * ux + qz * uz
    if (along <= 0.1 || along >= d) continue
    const side = (qz * ux - qx * uz) * d / along
    if (Math.abs(side) > half) continue
    const by = BY * d / along
    if (free(side - by) || free(side + by)) return false
  }
  return true
}
