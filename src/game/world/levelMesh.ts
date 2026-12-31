import {
  BufferGeometry, Float32BufferAttribute, Group, Mesh, Color, BackSide, MeshBasicMaterial, SphereGeometry, type Object3D
} from 'three'
import { corridorMouth, CELL, WALL_H, Cell, cellCenter, type MapData, type Door } from './levelGen'
import { leadsOn, wayOnGeo } from './wayOn'
import type { Theme } from './themes'
import { levelAtlas } from './textures'
import { toonVCMap, toonVC, glowVC, outlineMat } from '../models/toon'
import { inkMesh, wallInk, type InkWall } from './wallInk'
import { rcyl, cap, rbox, xform, paint, paintBy, merge, sph, torus } from '../models/kit'
import { bandBeam, block } from '../models/beam'
import { mulberry32 } from './rng'
import { wallPipe, wallPipeY } from './wallPipe'
import { noSlice, type Slice } from '../engine/slicer'
import { deviceTier, liteDecor } from '../engine/sceneTier'
import { perfFlag } from '@/use/perfVariants'
import { trimFits } from '../engine/trimWatch'
import { showTrimRange, postBall, postGeo, trimPick, trimRange, wallRails, wallTrim, type TrimRange } from './wallTrim'

/**
 * ─── Static level geometry ───────────────────────────────────────────────────
 *
 * One Group per ROOM (with the corridors leading out of it), each holding at
 * most four draw calls: textured floor+walls, rounded decor (pilasters, caps,
 * pipes, frames), decor outline, and glow strips. Per-room grouping gives
 * three.js an accurate bounding sphere per group for frustum culling and lets
 * the mission hide every room the player cannot see (portal culling through
 * the doors, capped by fog range).
 *
 * The walls are open to the sky — every sector is an outdoor "stage" under a
 * bright gradient sky, which reads far better on a phone than a dark ceiling.
 */

export interface LevelMeshes {
  root: Group
  rooms: Group[]
  /** A terrain map's room SHELLS, by room: the merged floors and walls alone
   *  (one draw a room), at the level root. A room seen only over a wall top
   *  draws its shell and not its group (decor, outlines, props, machines):
   *  `Mission.updateRoomCulling`, PERF-LEDGER 2026-12-17. */
  shells?: Group[]
  sky: Mesh
  /** Distance-cull info per room group: centre and radius. */
  bounds: Array<{ x: number; z: number; r: number }>
  /** Room group owning each cell (−1 = void), for portal culling. */
  owner: Int16Array
  /** A terrain map's secret false walls, by `Terrain.secrets` index (in
   *  their room's group): `ClimbRun.openSecret` hides one. */
  secretWalls?: Object3D[]
  /** A terrain map's door frames, by `MapData.doors` index: each is drawn
   *  while its door is. (The labyrinth's walls hide a frame whose rooms are
   *  both culled, so its frames share one always-visible group.) */
  doorFrames?: Object3D[]
  /** Draw the door frames whose `doorFrames` stand-ins are visible, and no
   *  others (a terrain map's frames share one set of meshes: `IndexRuns`).
   *  Call after setting their visibility; cheap when nothing changed. */
  syncFrames?: () => void
  /** Take a set-dressing prop (by `planDecor(...).props` index) out of its
   *  room's meshes: it was shot to bits (#169). */
  breakDecor?: (n: number) => void
  /** Draw a light build's wall trim, or not (`wallTrim.ts`; rooms built later
   *  follow). Absent on a full build. */
  showTrim?: (on: boolean) => void
  /** Take the frames of the conveyors along the walls away, for good (the
   *  weakest settings, found out while they stand: `engine/bareTier.ts`). */
  hideBelts?: () => void
  /** A round room's outside faces (its walls' backs and tops), drawn or not:
   *  nobody inside it sees them. */
  showOutside?: (on: boolean) => void
  /** A staged build (`buildClimbLevel`'s `hot`): the rooms not built yet. */
  pending?: Set<number>
  /** Build these rooms' meshes into their (empty) groups, time-sliced. */
  fill?: (rooms: readonly number[], slice?: Slice) => Promise<void>
}

export class QuadBatch {
  pos: number[] = []
  nor: number[] = []
  uv: number[] = []
  col: number[] = []
  idx: number[] = []

  quad(
    a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number],
    n: [number, number, number], uvs: UV8,
    ca: Color, cb: Color, cc: Color, cd: Color
  ) {
    const base = this.pos.length / 3
    this.pos.push(...a, ...b, ...c, ...d)
    for (let k = 0; k < 4; k++) this.nor.push(...n)
    this.uv.push(...uvs)
    for (const cl of [ca, cb, cc, cd]) this.col.push(cl.r, cl.g, cl.b)
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }

  /** Everything of `o` behind what is in here. */
  append(o: QuadBatch): void {
    const base = this.pos.length / 3
    const add = (to: number[], from: number[]): void => { for (const v of from) to.push(v) }
    add(this.pos, o.pos)
    add(this.nor, o.nor)
    add(this.uv, o.uv)
    add(this.col, o.col)
    for (const i of o.idx) this.idx.push(base + i)
  }

  build(): BufferGeometry | null {
    if (!this.idx.length) return null
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new Float32BufferAttribute(this.nor, 3))
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3))
    g.setIndex(this.idx)
    return g
  }
}

/**
 * Which room group owns each walkable cell. A corridor belongs to the room it
 * LEAVES: its door stands at the far end, on the child room's wall, so a shut
 * door cleanly separates two groups and the mission can hide the room behind
 * it (portal culling) without taking the corridor in front of it along.
 */
export const cellOwners = (map: MapData): Int16Array => {
  const owner = new Int16Array(map.w * map.h).fill(-1)
  for (let k = 0; k < owner.length; k++) owner[k] = map.room[k]!
  for (const d of map.doors) {
    // Walk back from the door along the corridor to the parent room.
    const di = d.axis === 'x' ? -d.dir : 0
    const dj = d.axis === 'z' ? -d.dir : 0
    let i = d.i
    let j = d.j
    let guard = 0
    // 40: the tutorial's hidden-way lane is 25 cells (Event-Analysis 2.1.3's
    // Perfect Block room pushed the south half of the map down).
    while (map.cell[j * map.w + i] === Cell.Corridor && guard++ < 40) {
      owner[j * map.w + i] = d.from
      i += di
      j += dj
    }
  }
  // A walkable cell no walk reached (a corridor whose door cell the next
  // room was built over: Rotor Run's) belongs to the earlier room beside it,
  // or nothing would draw its floor and its walls at all.
  for (let changed = true; changed;) {
    changed = false
    for (let k = 0; k < owner.length; k++) {
      if (owner[k]! >= 0 || map.cell[k] === Cell.Void) continue
      const i = k % map.w
      let best = -1
      for (const n of [i > 0 ? k - 1 : -1, i < map.w - 1 ? k + 1 : -1, k - map.w, k + map.w]) {
        const o = n >= 0 && n < owner.length ? owner[n]! : -1
        if (o >= 0 && (best < 0 || o < best)) best = o
      }
      if (best >= 0) {
        owner[k] = best
        changed = true
      }
    }
  }
  return owner
}

const doorKey = (i: number, j: number) => `${i},${j}`

export type UV8 = [number, number, number, number, number, number, number, number]
/** Atlas UVs: floor cell on the left half, wall cell on the right. */
export const FLOOR_UV: UV8 = [0, 0, 0, 1, 0.5, 1, 0.5, 0]
export const WALL_UV: UV8 = [0.5, 0, 0.5, 1, 1, 1, 1, 0]
/** A flat patch of the floor plate — for decals that should read as solid colour. */
export const PLAIN_UV: UV8 = [0.25, 0.5, 0.25, 0.5, 0.25, 0.5, 0.25, 0.5]

/**
 * ─── A wall's outside ────────────────────────────────────────────────────────
 *
 * A wall's face points into its own cell and is culled from behind. On a
 * terrain map the next room's walls rise over a lower room's, and from there
 * a one-sided wall was not there at all: its posts and its top rail stood
 * over a hole into the room behind it (playtest 2026-10-12, Blackout
 * Boulevard). So every wall toward the void is a slab WALL_T thick: its outer
 * face stands that far out, facing the void, with a strip over its top.
 * Same batch, same draw call; from inside the room it is a back face, culled.
 */
export const WALL_T = 0.2

/**
 * How far a wall's outer face runs past (+) or stops short of (−) one end of
 * its edge: `walled(i, j)` is a cell whose edges toward the void are walls;
 * (i, j) the wall's cell, (di, dj) toward the void, (px, pz) the end. Around
 * an outside corner it runs on WALL_T to meet the next outer face; in an
 * inside one (the void's next cell is walled too) it stops WALL_T short of it.
 */
export const outerEnd = (
  walled: (i: number, j: number) => boolean, walk: (i: number, j: number) => boolean,
  i: number, j: number, di: number, dj: number, px: number, pz: number
): number => {
  const si = di ? 0 : Math.sign(px - (i + 0.5) * CELL)
  const sj = dj ? 0 : Math.sign(pz - (j + 0.5) * CELL)
  if (walled(i + di + si, j + dj + sj)) return -WALL_T
  return walk(i + si, j + sj) ? 0 : WALL_T
}

/**
 * The outer face of the wall on the line a–b (either order), facing `m` (into
 * the void), from y0 to y1, in bands of about WALL_H; `ea`/`eb` how far it
 * runs past a/b (`outerEnd`). Over its top a strip from the wall line out:
 * an along-x wall's runs past its ends like the face, an along-z wall's
 * stops at them, so two strips meeting in a corner never overlap. `under`:
 * a strip under its foot too (an island over open sky, seen from below).
 */
export const outerWall = (
  b: QuadBatch, ax: number, az: number, bx: number, bz: number, m: [number, number, number],
  y0: number, y1: number, ea: number, eb: number, lo: Color, hi: Color, under = false
): void => {
  if (y1 - y0 < 0.02) return
  const len = Math.hypot(bx - ax, bz - az)
  const ux = (bx - ax) / len
  const uz = (bz - az) / len
  const ox = m[0] * WALL_T
  const oz = m[2] * WALL_T
  let p0: [number, number] = [ax - ux * ea + ox, az - uz * ea + oz]
  let p1: [number, number] = [bx + ux * eb + ox, bz + uz * eb + oz]
  // Wound toward m: up × (p1 − p0) ∥ m.
  if ((p1[1] - p0[1]) * m[0] - (p1[0] - p0[0]) * m[2] < 0) [p0, p1] = [p1, p0]
  const bands = Math.max(1, Math.ceil((y1 - y0) / WALL_H - 0.05))
  for (let n = 0; n < bands; n++) {
    const ya = y0 + (y1 - y0) * n / bands
    const yb = y0 + (y1 - y0) * (n + 1) / bands
    b.quad([p0[0], ya, p0[1]], [p0[0], yb, p0[1]], [p1[0], yb, p1[1]], [p1[0], ya, p1[1]], m, WALL_UV, lo, hi, hi, lo)
  }
  const alongX = Math.abs(ux) > 0.5
  const sa = alongX ? ea : 0
  const sb = alongX ? eb : 0
  const strip = (y: number, ny: 1 | -1, c: Color) => {
    const q0: [number, number, number] = [ax - ux * sa, y, az - uz * sa]
    const q1: [number, number, number] = [bx + ux * sb, y, bz + uz * sb]
    const q2: [number, number, number] = [q1[0] + ox, y, q1[2] + oz]
    const q3: [number, number, number] = [q0[0] + ox, y, q0[2] + oz]
    // (q1 − q0) × (q3 − q0) points along ±Y by the winding.
    const cy = (q1[2] - q0[2]) * (q3[0] - q0[0]) - (q1[0] - q0[0]) * (q3[2] - q0[2])
    if (cy * ny > 0) b.quad(q0, q1, q2, q3, [0, ny, 0], PLAIN_UV, c, c, c, c)
    else b.quad(q0, q3, q2, q1, [0, ny, 0], PLAIN_UV, c, c, c, c)
  }
  strip(y1, 1, hi)
  if (under) strip(y0, -1, lo)
}

/**
 * Build a sector's static geometry. Async and time-sliced (`slice`, see
 * `engine/slicer.ts`): it is the heaviest part of a mission build, so it hands
 * the thread back between rows and rooms and the loading bar keeps moving.
 */
export const buildLevel = async (
  map: MapData, theme: Theme, slice: Slice = noSlice, onProgress: (f01: number) => void = () => {}
): Promise<LevelMeshes> => {
  const rng = mulberry32(map.seed ^ 0x5eed)
  /** Lighter scenes (`engine/sceneTier.ts`): no purely decorative parts. */
  const LITE = liteDecor()
  /** …but for the share of the walls' it has above 25 fps (`wallTrim.ts`). */
  const TRIM = LITE && trimFits()
  // The same rounded pieces (wall caps, baseboards, pilasters…) repeat
  // hundreds of times. Generate each shape once, painted, and clone it per
  // placement: a copy of a few arrays instead of a fresh lathe every time.
  const templates = new Map<string, BufferGeometry>()
  const piece = (key: string, make: () => BufferGeometry): BufferGeometry => {
    let t = templates.get(key)
    if (!t) {
      t = make()
      templates.set(key, t)
    }
    return t.clone()
  }
  const owner = cellOwners(map)
  const nRooms = map.rooms.length
  const batches = Array.from({ length: nRooms }, () => new QuadBatch())
  const decor: BufferGeometry[][] = Array.from({ length: nRooms }, () => [])
  const glows: BufferGeometry[][] = Array.from({ length: nRooms }, () => [])
  /** A light build's walls: their ink lines alone (`wallInk.ts`). */
  const inkWalls: InkWall[] = []
  const trim: BufferGeometry[][] = Array.from({ length: nRooms }, () => [])
  const trimGlow: BufferGeometry[][] = Array.from({ length: nRooms }, () => [])
  const hung = new Array<number>(nRooms).fill(0)
  /** Where a pipe or a light strip of room `o` goes: a light build keeps some. */
  const some = (o: number, to: BufferGeometry[][], lite: BufferGeometry[][]): BufferGeometry[] | null =>
    !LITE ? to[o]! : TRIM && trimPick(hung[o]!++) ? lite[o]! : null

  const cFloor = new Color(theme.floor)
  const cFloorAlt = new Color(theme.floorAlt)
  const cCorr = new Color(theme.corridor)
  const cWall = new Color(theme.wall)
  const cWallLow = new Color(theme.wallLow)
  const cHaz = new Color(theme.hazard)

  const W = map.w
  const walk = (i: number, j: number) => i >= 0 && j >= 0 && i < W && j < map.h && map.cell[j * W + i] !== Cell.Void

  const doorCells = new Map<string, Door>()
  for (const d of map.doors) doorCells.set(doorKey(d.i, d.j), d)

  // Corner pilasters, deduplicated across the rooms that share them.
  const corners = new Map<string, { x: number; z: number; owner: number }>()
  const addCorner = (x: number, z: number, o: number) => {
    const k = `${Math.round(x * 10)},${Math.round(z * 10)}`
    if (!corners.has(k)) corners.set(k, { x, z, owner: o })
  }

  for (let j = 0; j < map.h; j++) {
    for (let i = 0; i < W; i++) {
      const k = j * W + i
      const c = map.cell[k]
      if (c === Cell.Void) continue
      const o = owner[k]!
      if (o < 0) continue
      const b = batches[o]!
      const x0 = i * CELL
      const z0 = j * CELL
      const x1 = x0 + CELL
      const z1 = z0 + CELL
      // Floor: checker the two floor tones in rooms, plain in corridors.
      const fc = c === Cell.Corridor ? cCorr : ((i + j) & 1 ? cFloor : cFloorAlt)
      b.quad([x0, 0, z0], [x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [0, 1, 0], FLOOR_UV, fc, fc, fc, fc)

      // Walls on every edge that faces the void.
      const edges: Array<{ ni: number; nj: number; a: [number, number]; bb: [number, number]; n: [number, number, number] }> = [
        { ni: i - 1, nj: j, a: [x0, z1], bb: [x0, z0], n: [1, 0, 0] },
        { ni: i + 1, nj: j, a: [x1, z0], bb: [x1, z1], n: [-1, 0, 0] },
        { ni: i, nj: j - 1, a: [x0, z0], bb: [x1, z0], n: [0, 0, 1] },
        { ni: i, nj: j + 1, a: [x1, z1], bb: [x0, z1], n: [0, 0, -1] }
      ]
      for (const e of edges) {
        if (walk(e.ni, e.nj)) continue
        const [ax, az] = e.a
        const [bx, bz] = e.bb
        // Wound b→a so the face points along `e.n` (into the walkable cell).
        b.quad(
          [bx, 0, bz], [bx, WALL_H, bz], [ax, WALL_H, az], [ax, 0, az], e.n,
          WALL_UV, cWallLow, cWall, cWall, cWallLow
        )
        // Its outside, seen from over the walls (a cinematic, the beam-in).
        const vi = e.ni - i
        const vj = e.nj - j
        outerWall(b, ax, az, bx, bz, [-e.n[0], 0, -e.n[2]], 0, WALL_H,
          outerEnd(walk, walk, i, j, vi, vj, ax, az), outerEnd(walk, walk, i, j, vi, vj, bx, bz), cWallLow, cWall)
        addCorner(ax, az, o)
        addCorner(bx, bz, o)
        const mx = (ax + bx) / 2
        const mz = (az + bz) / 2
        const alongX = Math.abs(bx - ax) > 0.1
        inkWalls.push({ owner: o, ax, az, bx, bz, nx: e.n[0], nz: e.n[2], low: 0, top: WALL_H, foot: 0 })
        // Light strips in rooms, pipes now and then.
        if (c === Cell.Room && rng() < 0.45) {
          some(o, glows, trimGlow)?.push(xform(piece('strip', () => paint(cap(0.07, 1.1, 6, 2), theme.accent)), [mx + e.n[0] * 0.12, 2.95, mz + e.n[2] * 0.12], alongX ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]))
        } else if (rng() < 0.25) {
          // Over head height, both ends back in the wall (`wallPipe.ts`).
          const py = wallPipeY(0, WALL_H, rng())
          if (py !== null) some(o, decor, trim)?.push(...wallPipe(mx, mz, e.n, py, alongX, theme.pipe, theme.pilaster))
        }
      }
      await slice()
    }
    onProgress((j + 1) / map.h * 0.7)
  }

  // Rounded top caps and baseboards (the "no hard edges" rule for walls).
  if (!LITE) for (const [o, gs] of wallRails(inkWalls, () => true, theme)) decor[o]!.push(...gs)

  // Pilasters on every wall corner.
  for (const { x, z, owner: o } of LITE ? [] : corners.values()) {
    decor[o]!.push(xform(piece('pilaster', () => paint(wallPilasterGeo(), theme.pilaster)), [x, (WALL_H + 0.25) / 2, z]))
    decor[o]!.push(xform(piece('pilasterCap', () => paint(postBall(), theme.trim)), [x, WALL_H + 0.25, z]))
    await slice()
  }

  // Door frames: a cut-cornered lintel with hazard stripes across the doorway.
  // A frame is seen from BOTH rooms, so it belongs to neither: all frames
  // share one always-visible group, which portal culling never hides.
  const doorDecor: BufferGeometry[] = []
  const doorBatch = new QuadBatch()
  // The entrance of every corridor that leads on (`wayOn.ts`), in the room it leaves.
  for (const d of map.doors) {
    if (!leadsOn(d, map.hiddenWay)) continue
    const m = corridorMouth(map, d)
    decor[d.from]!.push(xform(wayOnGeo(theme.wall), [m.x, 0, m.z], [0, m.axis === 'z' ? (m.n > 0 ? 0 : Math.PI) : (m.n * Math.PI) / 2, 0]))
  }
  for (const d of map.doors) {
    const [fx, fz] = doorFramePos(d)
    const along = d.axis === 'x' ? 'z' : 'x'
    for (const g of bandBeam(CELL + 0.4, 0.7, 0.8, 7, theme.crateTrim, theme.hazard, along)) doorDecor.push(xform(g, [fx, WALL_H - 0.55, fz]))
    for (const s of [-1, 1]) {
      const px = along === 'x' ? fx + s * (CELL / 2) : fx
      const pz = along === 'z' ? fz + s * (CELL / 2) : fz
      doorDecor.push(xform(doorPost(d.boss ? theme.trim : theme.pilaster), [px, WALL_H / 2, pz]))
    }
    // Hazard stripes on the floor under the door.
    doorStripe(doorBatch, d, fx, fz, 0, cHaz)
  }

  // Pillars (static obstacles in big rooms).
  for (const p of map.pillars) {
    const o = map.room[Math.floor(p.z / CELL) * W + Math.floor(p.x / CELL)]!
    if (o < 0) continue
    decor[o]!.push(xform(paint(rcyl(p.r, 2.6, 0.2, 16), theme.pilaster), [p.x, 1.3, p.z]))
    decor[o]!.push(xform(paint(torus(p.r * 0.95, 0.09, 6, 16), theme.trim), [p.x, 2.2, p.z], [Math.PI / 2, 0, 0]))
    glows[o]!.push(xform(paint(sph(p.r * 0.55, 14, 8), theme.accent), [p.x, 2.75, p.z]))
  }

  // ── Assemble ─────────────────────────────────────────────────────────────
  const root = new Group()
  const rooms: Group[] = []
  const bounds: LevelMeshes['bounds'] = []
  const floorMat = toonVCMap(levelAtlas())
  const ink = wallInk(LITE ? inkWalls : [], () => true)
  if (TRIM) for (const [o, gs] of wallTrim(inkWalls, () => true, theme)) trim[o]!.push(...gs)
  const trims: TrimRange[] = []
  for (let r = 0; r < nRooms; r++) {
    const g = new Group()
    const geo = batches[r]!.build()
    if (geo) {
      geo.computeBoundingSphere()
      g.add(new Mesh(geo, floorMat))
      const bs = geo.boundingSphere!
      bounds.push({ x: bs.center.x, z: bs.center.z, r: bs.radius })
    } else {
      bounds.push({ x: 0, z: 0, r: 0 })
    }
    await slice()
    if (decor[r]!.length + trim[r]!.length) {
      const dg = merge([...decor[r]!, ...trim[r]!])
      if (trim[r]!.length) trims.push(trimRange(dg, decor[r]!))
      dg.computeBoundingSphere()
      g.add(new Mesh(dg, toonVC()))
      const ol = new Mesh(dg, outlineMat(0.035))
      ol.renderOrder = -1
      g.add(ol)
    }
    await slice()
    if (glows[r]!.length + trimGlow[r]!.length) {
      const gg = merge([...glows[r]!, ...trimGlow[r]!])
      if (trimGlow[r]!.length) trims.push(trimRange(gg, glows[r]!))
      g.add(new Mesh(gg, glowVC()))
    }
    const lines = ink.get(r)
    if (lines) g.add(inkMesh(lines))
    rooms.push(g)
    root.add(g)
    onProgress(0.75 + ((r + 1) / nRooms) * 0.25)
    await slice()
  }

  if (doorDecor.length) {
    const doorsGroup = new Group()
    const dgeo = doorBatch.build()
    if (dgeo) doorsGroup.add(new Mesh(dgeo, floorMat))
    const dd = merge(doorDecor)
    doorsGroup.add(new Mesh(dd, toonVC()))
    const dol = new Mesh(dd, outlineMat(0.035))
    dol.renderOrder = -1
    doorsGroup.add(dol)
    root.add(doorsGroup)
  }

  const sky = buildSky(theme)
  const out: LevelMeshes = { root, rooms, sky, bounds, owner }
  if (LITE) out.showTrim = (on) => { for (const x of trims) showTrimRange(x, on) }
  return out
}

/** World position of a door's frame: on the child room's wall line. */
export const doorFramePos = (d: Door): [number, number] => {
  const x = cellCenter(d.i) + (d.axis === 'x' ? d.dir * CELL / 2 : 0)
  const z = cellCenter(d.j) + (d.axis === 'z' ? d.dir * CELL / 2 : 0)
  return [x, z]
}

/** A wall-corner pilaster (centred on its height, WALL_H + 0.25). */
export const wallPilasterGeo = (): BufferGeometry => postGeo(WALL_H + 0.25)
/** A wall's baseboard along its edge (centred, along Y before turning):
 *  both rounded ends tuck inside the corner pilasters. */
export const baseboardGeo = (): BufferGeometry => cap(0.13, CELL - 0.3, 8, 1)

/** A door post's radius and bevel (m). */
export const DOOR_POST_R = 0.4
export const DOOR_POST_BEVEL = 0.15
/** The post itself: a square one with cut edges, its corners at that radius,
 *  its foot in the floor. */
export const doorPost = (hex: string): BufferGeometry => block(DOOR_POST_R * 1.85, WALL_H, DOOR_POST_R * 1.85, DOOR_POST_R * 0.54, hex, 'Y')
/** The hazard stripe under a door: its half-width across the doorway and
 *  its lift off the floor (m). Its ends sit on the post centres, so its
 *  corners must stay inside the post's round foot at that lift (a bevelled
 *  post is narrower at the floor than its radius): a stripe 1 m wide used to
 *  poke yellow corners out from under both round posts. */
export const DOOR_STRIPE_HW = 0.26
export const DOOR_STRIPE_Y = 0.02

/** The hazard stripe under door `d` (frame at fx, fz), on the floor at `y`. */
export const doorStripe = (batch: QuadBatch, d: Door, fx: number, fz: number, y: number, c: Color): void => {
  const hw = DOOR_STRIPE_HW
  const yy = y + DOOR_STRIPE_Y
  if (d.axis === 'x') {
    batch.quad([fx - hw, yy, fz - CELL / 2], [fx - hw, yy, fz + CELL / 2], [fx + hw, yy, fz + CELL / 2], [fx + hw, yy, fz - CELL / 2], [0, 1, 0], PLAIN_UV, c, c, c, c)
  } else {
    batch.quad([fx - CELL / 2, yy, fz - hw], [fx - CELL / 2, yy, fz + hw], [fx + CELL / 2, yy, fz + hw], [fx + CELL / 2, yy, fz - hw], [0, 1, 0], PLAIN_UV, c, c, c, c)
  }
}

/**
 * One cell of wall as its own mesh, looking like the walls beside it (the
 * same textured face, cap and baseboard): a way on that is a wall until the
 * run time takes it away (the tutorial's first, `sim/mission.ts`). Local
 * origin: the foot of its middle. `axis` is the way through it, `n` the side
 * it is seen from, `h` the height of the walls it stands between (a tall one
 * is built in bands of about WALL_H, as a stage's walls are).
 */
export const buildWallPlug = (theme: Theme, axis: 'x' | 'z', n: 1 | -1, h = WALL_H): Group => {
  const half = CELL / 2
  const lo = new Color(theme.wallLow)
  const hi = new Color(theme.wall)
  const b = new QuadBatch()
  // Wound so the face points along `n`, as `buildLevel` winds its walls.
  const bands = Math.max(1, Math.ceil(h / WALL_H - 0.05))
  for (let m = 0; m < bands; m++) {
    const y0 = h * m / bands
    const y1 = h * (m + 1) / bands
    if (axis === 'x') {
      b.quad([0, y0, -half * n], [0, y1, -half * n], [0, y1, half * n], [0, y0, half * n], [n, 0, 0], WALL_UV, lo, hi, hi, lo)
    } else {
      b.quad([half * n, y0, 0], [half * n, y1, 0], [-half * n, y1, 0], [-half * n, y0, 0], [0, 0, n], WALL_UV, lo, hi, hi, lo)
    }
  }
  // Its back, toward the corridor it shuts (seen from over the walls).
  if (axis === 'x') outerWall(b, 0, -half, 0, half, [-n, 0, 0], 0, h, 0, 0, lo, hi)
  else outerWall(b, -half, 0, half, 0, [0, 0, -n], 0, h, 0, 0, lo, hi)
  const alongX = axis === 'z'
  const rot: [number, number, number] = alongX ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]
  const out = (d: number, y: number): [number, number, number] => [axis === 'x' ? d * n : 0, y, axis === 'z' ? d * n : 0]
  const parts = [
    xform(paint(cap(0.2, CELL - 0.4, 10, 1), theme.trim), [0, h, 0], rot),
    xform(paint(baseboardGeo(), theme.wallLow), out(0.06, 0.14), rot)
  ]
  // The rail between two bands, as on a stage's tall walls.
  for (let m = 1; m < bands; m++) parts.push(xform(paint(cap(0.1, CELL - 0.3, 8, 1), theme.pilaster), out(0.08, h * m / bands), rot))
  const decor = merge(parts)
  const g = new Group()
  g.add(new Mesh(b.build()!, toonVCMap(levelAtlas())))
  g.add(new Mesh(decor, toonVC()))
  const ol = new Mesh(decor, outlineMat(0.035))
  ol.renderOrder = -1
  g.add(ol)
  return g
}

/** The sky dome's radius (m). It follows the camera, so only the far plane
 *  (`SKY_FAR`) must clear it; both reach well past the tallest landmark top
 *  (the tether, 225 m up in the far ring) seen from any corner of the level. */
export const SKY_R = 900
/** Drawn after every solid thing, before the see-through ones. */
export const SKY_ORDER = 10
/** The mission camera's far plane: just past the sky dome. */
export const SKY_FAR = SKY_R + 100

/** Baseline arm (`?perf=sky-legacy`): the full dome on weak devices too. */
const SKY_LEGACY = perfFlag('sky-legacy')
/** A weak device's dome (owner, 2026-12-30): this many sides, and rows only
 *  where the colour changes (under -22.5 degrees it is the fog's alone). 200
 *  triangles instead of 720, no pixel more than 2 of 255 off in any level; at
 *  8 sides corners show overhead, with fewer rows bands do. */
const LEAN_SKY_SIDES = 10
const LEAN_SKY_ROWS = [90, 78.75, 67.5, 56.25, 45, 33.75, 22.5, 11.25, 0, -11.25, -22.5, -90].map(d => d * Math.PI / 180)

export const buildSky = (theme: Theme): Mesh => {
  const lean = deviceTier() === 'weak' && !SKY_LEGACY
  const g = lean ? new SphereGeometry(SKY_R, LEAN_SKY_SIDES, LEAN_SKY_ROWS.length - 1) : new SphereGeometry(SKY_R, 24, 16)
  const top = new Color(theme.skyTop)
  const bot = new Color(theme.skyBottom)
  const fog = new Color(theme.fog)
  const pos = g.attributes.position!
  const col = new Float32Array(pos.count * 3)
  const c = new Color()
  // A flat side stands nearer in its middle, so a row is seen a little higher
  // there than at its corners: it takes the colour from between the two.
  const flat = (1 + Math.cos(Math.PI / LEAN_SKY_SIDES)) / 2
  for (let i = 0; i < pos.count; i++) {
    let y = pos.getY(i) / SKY_R
    if (lean) {
      const row = LEAN_SKY_ROWS[Math.floor(i / (LEAN_SKY_SIDES + 1))]!
      const a = i % (LEAN_SKY_SIDES + 1) / LEAN_SKY_SIDES * Math.PI * 2
      const r = Math.cos(row) * SKY_R
      pos.setXYZ(i, -Math.cos(a) * r, Math.sin(row) * SKY_R, Math.sin(a) * r)
      y = Math.sin(Math.atan2(Math.sin(row), Math.cos(row) * flat))
    }
    if (y > 0) c.copy(bot).lerp(top, Math.pow(y, 0.6))
    else c.copy(bot).lerp(fog, Math.min(1, -y * 4))
    col[i * 3] = c.r
    col[i * 3 + 1] = c.g
    col[i * 3 + 2] = c.b
  }
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  const m = new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false, toneMapped: false })
  const mesh = new Mesh(g, m)
  // Last of the solid things: only where nothing stands before it is it painted
  // (it was painted first, under everything: a sixth of a picture's fill on a
  // weak phone, 2026-12-30). It writes no depth, and nothing solid that writes
  // none either may be drawn before it (`tests/bot/oneStep.test.ts`).
  mesh.renderOrder = SKY_ORDER
  mesh.frustumCulled = false
  return mesh
}
