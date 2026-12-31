import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import type { Door } from './levelGen'

/**
 * ─── The way on: the entrance of the corridor that leads further ─────────────
 *
 * (Owner, 2026-12-31: "sometimes it's not clear where the next room is".) Where a
 * room's corridor to the next room begins stands a section of wall of its own: the
 * opening's upper corners cut off, the wall round it a shade lighter and warmer than
 * the room's, a band of signal yellow along the opening's edge. The way back has none,
 * so whoever turned round sees at once which opening is which.
 *
 * Flat faces only, 50 triangles, in the room's own mesh: no draw call more. It takes
 * no room from anybody: the opening is wider than Flux's shoulders can reach
 * (`nav`: he stays PLAYER_R off the corridor's walls).
 */

/** The opening: half as wide, as high, and how much of its corners is cut off (m). */
export const WAY_HALF = 1.24
export const WAY_HIGH = 3.25
const WAY_CUT = 0.72
/** The section round it (m): its band, the wall beyond that, its corners' cut. */
const BAND = 0.16
const HALF = 1.98
const HIGH = 3.95
const CUT = 0.78
/** It stands this far out of the wall, and reaches this far into the corridor (m). */
const FRONT = 0.37
const BACK = 0.24
export const WAY_BAND = '#ffc93a'

/** Is that door's corridor the way on? (Not a challenge's, a training room's or a shortcut's,
 *  and not the hidden way's: that one is to be found.) */
export const leadsOn = (d: Pick<Door, 'challenge' | 'training' | 'shortcut' | 'from' | 'to'>, hidden = -1): boolean =>
  !d.challenge && !d.training && !d.shortcut && d.from !== hidden && d.to !== hidden

type P = readonly [number, number]
/** From the floor on one side up, over and down to the floor on the other. */
const arch = (half: number, high: number, cut: number): P[] =>
  [[-half, -0.02], [-half, high - cut], [-half + cut * 0.82, high], [half - cut * 0.82, high], [half, high - cut], [half, -0.02]]

/** The section for a room whose walls are `wall`, at the middle of the corridor's mouth, the
 *  floor at y 0, its front looking along +z into the room. */
export const wayOnGeo = (wall: string): BufferGeometry => {
  const body = new Color(wall).lerp(new Color('#fff1c9'), 0.34)
  const dark = new Color(wall).lerp(new Color('#1a1c2a'), 0.35)
  const band = new Color(WAY_BAND)
  const pos: number[] = []
  const nor: number[] = []
  const col: number[] = []
  const idx: number[] = []
  /** a → b → c → d round the face as seen from where `n` points. */
  const quad = (a: number[], b: number[], c: number[], d: number[], n: P | readonly [number, number, number], cl: Color): void => {
    const o = pos.length / 3
    const nn = n.length === 3 ? n : [n[0], n[1], 0]
    pos.push(...a, ...b, ...c, ...d)
    for (let k = 0; k < 4; k++) { nor.push(nn[0]!, nn[1]!, nn[2]!); col.push(cl.r, cl.g, cl.b) }
    const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!]
    const v = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!]
    const f = (u[1]! * v[2]! - u[2]! * v[1]!) * nn[0]! + (u[2]! * v[0]! - u[0]! * v[2]!) * nn[1]! + (u[0]! * v[1]! - u[1]! * v[0]!) * nn[2]!
    if (f >= 0) idx.push(o, o + 1, o + 2, o, o + 2, o + 3)
    else idx.push(o, o + 2, o + 1, o, o + 3, o + 2)
  }
  const open = arch(WAY_HALF, WAY_HIGH, WAY_CUT)
  const rim = arch(WAY_HALF + BAND, WAY_HIGH + BAND, WAY_CUT)
  const out = arch(HALF, HIGH, CUT)
  for (let k = 0; k < open.length - 1; k++) {
    const [i0, i1, r0, r1, o0, o1] = [open[k]!, open[k + 1]!, rim[k]!, rim[k + 1]!, out[k]!, out[k + 1]!]
    const l = Math.hypot(i1[0] - i0[0], i1[1] - i0[1])
    // (Up the left side the opening lies to the right)
    const n: P = [(i1[1] - i0[1]) / l, -(i1[0] - i0[0]) / l]
    quad([...r0, FRONT], [...r1, FRONT], [...i1, FRONT], [...i0, FRONT], [0, 0, 1], band)
    quad([...o0, FRONT], [...o1, FRONT], [...r1, FRONT], [...r0, FRONT], [0, 0, 1], body)
    quad([...i0, FRONT], [...i1, FRONT], [...i1, -BACK], [...i0, -BACK], n, dark)
    const m = Math.hypot(o1[0] - o0[0], o1[1] - o0[1])
    quad([...o0, 0], [...o1, 0], [...o1, FRONT], [...o0, FRONT], [-(o1[1] - o0[1]) / m, (o1[0] - o0[0]) / m], body)
    quad([...i0, -BACK], [...i1, -BACK], [...o1, -BACK], [...o0, -BACK], [0, 0, -1], dark)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  return g
}
