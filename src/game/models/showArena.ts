import { BoxGeometry, BufferAttribute, CylinderGeometry, RingGeometry, type BufferGeometry } from 'three'
import { rbox, rcyl, rcone, torus, sph, cap, xform, paint, paintBy, stripUv } from './kit'
import { JETS, TOWER } from '../world/showFight'

/**
 * ─── The window fight's arena (#221, #222): its static pieces ───────────────
 *
 * A sealed boss arena, built round the fight (`world/showFight.ts`): a tiled
 * floor with grates for the flame jets, two towers with wall-kick holds up
 * their faces, boss-arena pillars, a back wall with
 * a reactor gate over a lava channel, banners on the side walls and a ceiling
 * that rises toward the back (so nothing of it shows over the room's wall).
 * Cool steel walls and a blue gate: the Crimson's red and the hound's orange stand
 * out on them.
 *
 * Frame: x across the window, z toward the viewer, y up from the floor. No two
 * faces share a plane: every piece sinks into or stands centimetres off what it
 * rests on (`tests/game/windowShow.test.ts`).
 */

export const ARENA_HALF_W = 10.5
/** From the stage's middle to the window's wall, and to the back wall (m). */
export const ARENA_NEAR = 3
export const ARENA_FAR = 7.2
/** The ceiling's underside at the window, and how it rises toward the back. */
const CEIL = 4.35
const CEIL_RISE = 0.14
export const ceilingAt = (z: number): number => CEIL + CEIL_RISE * (ARENA_NEAR - z)

/** The boss-arena pillars (their middles). */
export const PILLARS: ReadonlyArray<{ x: number; z: number }> = [
  { x: -3.05, z: -5.15 }, { x: 3.05, z: -5.15 }, { x: -8.9, z: -3.4 }, { x: 8.9, z: -3.4 }
]
/** The second lift, idling at the back right. */
export const SIDE_LIFT = { x: 5.1, z: -5, hw: 0.75, hd: 0.65 } as const

const C = {
  wall: '#3a4872', panel: '#4b5b90', trim: '#8493bd', dark: '#1b2140', deep: '#131830',
  tileA: '#5d6788', tileB: '#4a5271', tower: '#56648f', towerLow: '#3a466c', deck: '#9aa6b8',
  yellow: '#f2b21b', black: '#2a2a32', gold: '#e8b73c', banner: '#a01c2c', steel: '#8e9aa3',
  cyan: '#58e0ff', orange: '#ff7a2a', amber: '#ffb347', cream: '#fff0b8', red: '#ff4a3a', lava: '#ff6a1a'
}

const stripes = (per: number) => (x: number, y: number, z: number): string => (Math.floor((x + z + y) * per) & 1 ? C.yellow : C.black)

const box = (w: number, h: number, d: number, x: number, y: number, z: number): BufferGeometry =>
  xform(stripUv(new BoxGeometry(w, h, d)), [x, y, z])

/** A wall whose top follows the ceiling: a box from `y0` up to just into it. */
const underCeiling = (w: number, d: number, x: number, z: number, y0: number, hex: string, into = 0.06): BufferGeometry => {
  const g = box(w, 1, d, x, y0 + 0.5, z)
  const p = g.getAttribute('position') as BufferAttribute
  for (let i = 0; i < p.count; i++) if (p.getY(i) > y0 + 0.5) p.setY(i, ceilingAt(Math.min(ARENA_NEAR, p.getZ(i))) + into)
  g.computeVertexNormals()
  return paint(g, hex)
}

export interface ArenaParts {
  /** Lit pieces without an outline (floor, walls, ceiling). */
  flat: BufferGeometry[]
  /** Lit pieces with the ink outline (towers, pillars, rails, the gate's frame). */
  inked: BufferGeometry[]
  /** Everything lit, both lists (for the z-fighting test). */
  toon: BufferGeometry[]
  glow: BufferGeometry[]
}

export const arenaParts = (): ArenaParts => {
  const flat: BufferGeometry[] = []
  const inked: BufferGeometry[] = []
  const glow: BufferGeometry[] = []
  const depth = ARENA_NEAR + ARENA_FAR
  const mid = (ARENA_NEAR - ARENA_FAR) / 2
  const W = ARENA_HALF_W
  const back = -ARENA_FAR

  // ── Floor: a slab, tiles sunk into it, a hazard sill at the window, the lava channel at the back ──
  flat.push(paint(box(2 * W + 0.56, 0.4, depth - 0.03, 0, -0.32, mid - 0.085), C.deep))
  const lavaEdge = back + 1.15
  const NX = 10
  const NZ = 5
  const tw = (2 * W) / NX
  const td = (ARENA_NEAR - 0.55 - lavaEdge) / NZ
  for (let i = 0; i < NX; i++) {
    for (let j = 0; j < NZ; j++) {
      flat.push(paint(box(tw - 0.06, 0.12, td - 0.06, -W + tw * (i + 0.5), -0.06, lavaEdge + td * (j + 0.5)), (i + j) & 1 ? C.tileA : C.tileB))
    }
  }
  flat.push(paintBy(box(2 * W - 0.1, 0.12, 0.42, 0, -0.035, ARENA_NEAR - 0.3), stripes(1.6)))
  glow.push(paint(box(2 * W - 0.1, 0.1, 1.0, 0, -0.1, back + 0.55), C.lava))
  inked.push(paint(box(2 * W - 0.2, 0.2, 0.16, 0, 0.0, lavaEdge - 0.04), C.steel))
  // The jets' grates: a dark ring with bars, standing a little proud of the tiles.
  for (const j of JETS) {
    flat.push(paint(xform(stripUv(new CylinderGeometry(0.5, 0.54, 0.1, 20)), [j.x, -0.015, j.z]), C.black))
    inked.push(paint(xform(torus(0.47, 0.05, 6, 24), [j.x, 0.045, j.z], [Math.PI / 2, 0, 0]), C.steel))
    for (const dx of [-0.2, 0, 0.2]) flat.push(paint(xform(cap(0.035, 0.62, 6, 2), [j.x + dx, 0.05, j.z], [Math.PI / 2, 0, 0]), C.steel))
  }
  // The ring in the floor's middle.
  glow.push(paint(xform(torus(1.5, 0.028, 4, 64), [0.8, 0.02, -1.5], [Math.PI / 2, 0, 0]), C.cyan))

  // ── The two towers: a body, a deck with a hazard lip, wall-kick holds up the face ──
  for (const s of [-1, 1]) {
    const x = s * TOWER.x
    const d = TOWER.z1 - TOWER.z0
    const z = (TOWER.z0 + TOWER.z1) / 2
    inked.push(paintBy(xform(rbox(TOWER.hw * 2, TOWER.top - 0.1, d, 0.14, 28, 18), [x, (TOWER.top - 0.1) / 2 - 0.04, z]), (_x, y) => (y < 0.34 ? C.towerLow : C.tower)))
    inked.push(paint(xform(rbox(TOWER.hw * 2 + 0.28, 0.2, d + 0.28, 0.16, 24, 12), [x, TOWER.top - 0.1, z]), C.deck))
    inked.push(paintBy(xform(rbox(TOWER.hw * 2 + 0.16, 0.14, d + 0.16, 0.16, 24, 12), [x, TOWER.top - 0.3, z]), stripes(2.4)))
    // The holds, as the game's wall-kick shafts have them: a block of trim with a lit lip.
    for (const y of [0.62, 1.32]) {
      inked.push(paint(xform(rbox(0.8, 0.18, 0.2, 0.3), [x, y, TOWER.z1 + 0.13]), C.gold))
      glow.push(paint(xform(rbox(0.6, 0.05, 0.05, 0.3), [x, y + 0.16, TOWER.z1 + 0.2]), C.cyan))
    }
    for (const dx of [-0.66, 0.66]) glow.push(paint(xform(cap(0.035, TOWER.top - 0.75, 6, 2), [x + dx, 0.92, TOWER.z1 + 0.09]), C.cyan))
    for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      glow.push(paint(xform(sph(0.09, 8, 6), [x + cx * (TOWER.hw + 0.02), TOWER.top + 0.05, z + cz * (d / 2 + 0.02)]), s < 0 ? C.cyan : C.orange))
    }
  }

  // ── Boss-arena pillars: a post, trim bands, a footing, a lamp ring ──
  for (const p of PILLARS) {
    const h = ceilingAt(p.z) + 0.15
    inked.push(paint(xform(rcyl(0.42, h, 0.14, 16), [p.x, h / 2 - 0.11, p.z]), C.tower))
    inked.push(paint(xform(rbox(1.1, 0.34, 1.1, 0.14, 12, 8), [p.x, 0.12, p.z]), C.trim))
    for (const y of [1.1, 3.1]) inked.push(paint(xform(torus(0.43, 0.09, 6, 18), [p.x, y, p.z], [Math.PI / 2, 0, 0]), C.trim))
    glow.push(paint(xform(torus(0.435, 0.055, 6, 22), [p.x, 2.55, p.z], [Math.PI / 2, 0, 0]), C.amber))
  }

  // ── The back wall: panels, pipes, the reactor gate ──
  flat.push(underCeiling(2 * W + 0.74, 0.4, 0, back - 0.2, -0.47, C.wall))
  for (let i = 0; i < 8; i++) {
    const x = -W + 1.3 + i * ((2 * W - 2.6) / 7)
    if (Math.abs(x) < 2.9) continue
    flat.push(paint(xform(rbox(2.2, 2.0, 0.16, 0.14, 16, 12), [x, 1.5, back + 0.04]), C.panel))
    flat.push(paint(xform(rbox(2.2, 1.7, 0.16, 0.14, 16, 12), [x, 4.0, back + 0.04]), C.panel))
    glow.push(paint(box(1.1, 0.09, 0.05, x, 2.2, back + 0.16), i < 4 ? C.cyan : C.orange))
  }
  for (const [y, r] of [[2.78, 0.13], [3.05, 0.07]] as const) {
    for (const s of [-1, 1]) inked.push(paint(xform(cap(r, W - 3.4, 10, 3), [s * (W / 2 + 1.55), y, back + 0.3], [0, 0, Math.PI / 2]), C.steel))
  }
  const gate = (r0: number, r1: number, hex: string): void => {
    glow.push(paint(xform(stripUv(new RingGeometry(r0, r1, 56)), [0, 2.75, back + 0.1]), hex))
  }
  gate(0, 0.6, '#d6fbff')
  gate(0.6, 1.15, '#58d4f4')
  gate(1.15, 1.75, '#2487c4')
  gate(1.75, 2.15, '#1c4f92')
  inked.push(paint(xform(torus(2.3, 0.2, 8, 56), [0, 2.75, back + 0.2]), C.gold))
  inked.push(paint(xform(torus(2.68, 0.11, 6, 56), [0, 2.75, back + 0.12]), C.trim))
  for (let n = 0; n < 8; n++) {
    const a = (n * Math.PI) / 4 + Math.PI / 8
    inked.push(paint(xform(rbox(0.14, 1.55, 0.1, 0.3), [Math.sin(a) * 1.38, 2.75 + Math.cos(a) * 1.38, back + 0.22], [0, 0, -a]), C.dark))
  }
  inked.push(paint(xform(torus(0.62, 0.1, 6, 32), [0, 2.75, back + 0.26]), C.dark))

  // ── The side walls: light slits, a banner with a hex on it, a skirting beam ──
  for (const s of [-1, 1]) {
    flat.push(underCeiling(0.4, depth - 0.12, s * (W + 0.2), mid - 0.1, -0.43, C.wall, 0.11))
    for (let n = 0; n < 4; n++) glow.push(paint(box(0.05, 2.4, 0.14, s * (W - 0.04), 2.4, back + 1.8 + n * 2.2), C.red))
    flat.push(paint(box(0.3, 0.34, depth - 0.7, s * (W - 0.1), 0.14, mid - 0.1), C.trim))
    flat.push(paint(box(0.07, 2.9, 1.5, s * (W - 0.12), 2.45, -1.1), C.banner))
    for (const y of [3.96, 0.94]) inked.push(paint(xform(cap(0.07, 1.6, 8, 2), [s * (W - 0.16), y, -1.1], [Math.PI / 2, 0, 0]), C.gold))
    glow.push(paint(xform(torus(0.42, 0.055, 4, 6), [s * (W - 0.21), 2.5, -1.1], [0, Math.PI / 2, 0]), C.yellow))
  }

  // ── The ceiling (sloped), its beams and lamp bars ──
  const tilt = Math.atan(CEIL_RISE)
  const slab = box(2 * W + 0.66, 0.16, (depth - 0.14) / Math.cos(tilt), 0, 0, 0)
  flat.push(paint(xform(slab, [0, ceilingAt(mid - 0.07) + 0.08, mid - 0.07], [tilt, 0, 0]), C.dark))
  for (let n = 0; n < 4; n++) {
    const z = ARENA_NEAR - 1.2 - n * 2.4
    const y = ceilingAt(z)
    flat.push(paint(box(2 * W - 0.3, 0.22, 0.3, 0, y - 0.06, z), C.deep))
    for (const x of [-5.4, 0, 5.4]) glow.push(paint(box(2.4, 0.06, 0.18, x, y - 0.2, z), C.cream))
  }
  // Chains with hooks off the beams, near the back.
  for (const [x, len] of [[-6.4, 1.2], [-1.9, 0.8], [2.1, 1.0], [7.2, 1.35]] as const) {
    const z = ARENA_NEAR - 1.2 - 2 * 2.4
    const top = ceilingAt(z) - 0.1
    for (let k = 0; k < len / 0.2; k++) inked.push(paint(xform(torus(0.09, 0.028, 4, 10), [x, top - k * 0.19, z], [0, k & 1 ? Math.PI / 2 : 0, 0]), C.steel))
    inked.push(paint(xform(rcone(0.14, 0.03, 0.3, 0.02, 8), [x, top - len - 0.12, z], [Math.PI, 0, 0]), C.gold))
  }
  return { flat, inked, toon: [...flat, ...inked], glow }
}
