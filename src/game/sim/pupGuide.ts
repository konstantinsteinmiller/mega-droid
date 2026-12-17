import { CELL, cellCenter, corridorMouth, type Door, type MapData } from '../world/levelGen'

/**
 * ─── The scrap pup leads the way (#223, owner 2026-12-16) ───────────────────
 *
 * The playtests of 2.5.1 lost half their players in the first two rooms,
 * standing and looking, nothing telling them where to go. The scrap pup no
 * longer waits in a cage nobody understood: it stands behind the start pad's
 * door, and once the ambush is down and the door opens it runs through it to
 * a spot a few metres in front of Flux, sits there a moment, and then leads —
 * room to room along the walkthrough's path, GUIDE_LEAD metres ahead of him,
 * sitting by every door that is still shut — up to the cliff hall, where it
 * leaps the pit and waits on the far ledge. It never enters the arena.
 *
 * The way is a polyline through the walk's doors (`buildGuideRoute`): for each
 * door a WAIT point a metre inside the room before it (the pup sits there
 * while the door is shut) and a point a metre past it in the next room. The
 * pup and the player both have a place on it (`s`, metres along); the pup
 * keeps to the player's place plus the lead, never past a shut door. Pure:
 * nothing here knows a scene (tests: tests/game/pupGuide.test.ts).
 */

/** How far ahead of Flux the pup keeps (m along the way). */
export const GUIDE_LEAD = 5
/** It comes back for him only when he is this far behind its target (m). */
export const GUIDE_BACK = 7
/** The wait spot before a shut door: this far into the room, this far aside (m). */
export const GUIDE_WAIT_IN = 1.0
export const GUIDE_WAIT_SIDE = 0.7
/** A door passed: the next point is this far into the next room (m). */
export const GUIDE_PAST = 1.0
/** The cliff's leap: its arc's height over the straight line (m). */
export const GUIDE_LEAP_H = 2.2
/** Flux counts as on the way within this of it (m); farther he is off it
 *  (the hidden way, a side room) and the pup waits where it is. */
export const GUIDE_ON_WAY = 8
/** Freed into the room: its greeting spot is this far in front of Flux (m),
 *  and it sits there this long (s) before it leads. */
export const GUIDE_GREET_AHEAD = 5
export const GUIDE_GREET_SIT = 1

export interface GuidePt {
  x: number
  z: number
  /** Metres along the way. */
  s: number
  /** A wait point: the door (map id) the next leg passes; -1 for none. */
  door: number
  /** The leg from here to the next point is the cliff's leap. */
  leap: boolean
}

export interface GuideRoute {
  pts: GuidePt[]
  /** Where the pup stands first: past the start pad's door, in the next room. */
  startS: number
  /** The start pad's door (map id): it opening frees the pup. */
  firstDoor: number
  /** The way's end (the far ledge). */
  endS: number
}

const doorBetween = (map: MapData, a: number, b: number): Door | undefined =>
  map.doors.find(d => !d.challenge && !d.training && ((d.from === a && d.to === b) || (d.from === b && d.to === a)))

/** The way from the start pad through the walk's doors to the guide's room
 *  and its leap (`MapData.pupGuide`); null without one or with a gap in it. */
export const buildGuideRoute = (map: MapData, path: readonly number[]): GuideRoute | null => {
  const g = map.pupGuide
  if (!g || path.length < 2 || !path.includes(g.room)) return null
  const pts: Array<Omit<GuidePt, 's'>> = []
  let firstDoor = -1
  let startK = -1
  for (let k = 0; k + 1 < path.length; k++) {
    const a = path[k]!
    const b = path[k + 1]!
    const d = doorBetween(map, a, b)
    if (!d) return null
    // The corridor's two ends: the parent room's wall (`corridorMouth`, `n`
    // back into the parent) and the child room's (the door's own cell is the
    // last before the child, `dir` on into it).
    const m = corridorMouth(map, d)
    const ax = d.axis === 'x' ? 1 : 0
    const az = d.axis === 'z' ? 1 : 0
    const farX = cellCenter(d.i) + ax * d.dir * CELL / 2
    const farZ = cellCenter(d.j) + az * d.dir * CELL / 2
    const fwd = d.from === a
    // Into room a from its wall, and into room b from its wall (signs along the axis).
    const nearX = fwd ? m.x : farX
    const nearZ = fwd ? m.z : farZ
    const inA = fwd ? m.n : d.dir
    const endX = fwd ? farX : m.x
    const endZ = fwd ? farZ : m.z
    const inB = fwd ? d.dir : m.n
    // The wait spot: a metre back into room a, a step aside (never in the doorway).
    pts.push({ x: nearX + ax * inA * GUIDE_WAIT_IN + az * GUIDE_WAIT_SIDE, z: nearZ + az * inA * GUIDE_WAIT_IN + ax * GUIDE_WAIT_SIDE, door: d.id, leap: false })
    pts.push({ x: endX + ax * inB * GUIDE_PAST, z: endZ + az * inB * GUIDE_PAST, door: -1, leap: false })
    if (k === 0) {
      firstDoor = d.id
      startK = pts.length - 1
    }
    if (b === g.room) break
  }
  const [x0, z0, x1, z1] = g.leap
  pts.push({ x: x0, z: z0, door: -1, leap: true }, { x: x1, z: z1, door: -1, leap: false })
  let s = 0
  const out: GuidePt[] = []
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) s += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.z - pts[i - 1]!.z)
    out.push({ ...pts[i]!, s })
  }
  return { pts: out, startS: out[startK]!.s, firstDoor, endS: s }
}

/** A place on the way (written into `o`): its point, and how far into the
 *  cliff's leap it is (0..1; -1 on the ground). */
export const guideAt = (r: GuideRoute, s: number, o: { x: number; z: number; leap: number }): { x: number; z: number; leap: number } => {
  const p = r.pts
  const v = Math.max(0, Math.min(r.endS, s))
  for (let i = 1; i < p.length; i++) {
    const b = p[i]!
    if (v > b.s && i < p.length - 1) continue
    const a = p[i - 1]!
    const L = b.s - a.s
    const u = L > 1e-6 ? Math.min(1, Math.max(0, (v - a.s) / L)) : 1
    o.x = a.x + (b.x - a.x) * u
    o.z = a.z + (b.z - a.z) * u
    o.leap = a.leap ? u : -1
    return o
  }
  o.x = p[0]!.x
  o.z = p[0]!.z
  o.leap = -1
  return o
}

/** Where on the way Flux is (m along it), with how far off it he stands:
 *  the nearest point of a leg, among those within `win` metres of `last`
 *  (the rows of the level run back and forth: a leg one row over is near in
 *  space and far along the way). `win` Infinity: the whole way. */
export const guideProgress = (r: GuideRoute, x: number, z: number, last: number, win = 30): { s: number; d: number } => {
  let best = Infinity
  let bs = last
  const p = r.pts
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1]!
    const b = p[i]!
    if (b.s < last - win || a.s > last + win) continue
    const sx = b.x - a.x
    const sz = b.z - a.z
    const L2 = sx * sx + sz * sz
    const u = L2 > 1e-9 ? Math.max(0, Math.min(1, ((x - a.x) * sx + (z - a.z) * sz) / L2)) : 0
    const d = Math.hypot(a.x + sx * u - x, a.z + sz * u - z)
    if (d < best) {
      best = d
      bs = a.s + (b.s - a.s) * u
    }
  }
  return { s: bs, d: best }
}

/** The first shut door's wait point at or past `from` (m along), or the end. */
export const guideBlock = (r: GuideRoute, from: number, open: (door: number) => boolean): number => {
  for (const q of r.pts) {
    if (q.door >= 0 && q.s >= from - 0.05 && !open(q.door)) return q.s
  }
  return r.endS
}

/** Where the pup heads (m along): the lead ahead of Flux, never past the
 *  first shut door ahead of the pup (one it is already beyond does not pull
 *  it back), never past the end. */
export const guideTarget = (r: GuideRoute, playerS: number, pupS: number, open: (door: number) => boolean): number => {
  const t = Math.min(playerS + GUIDE_LEAD, guideBlock(r, pupS, open), r.endS)
  // Never a stop in mid-air: a target over the pit takes the whole leap (it
  // waits for him on the far ledge), and a leap begun is finished.
  for (let i = 0; i + 1 < r.pts.length; i++) {
    const a = r.pts[i]!
    if (!a.leap) continue
    const b = r.pts[i + 1]!
    if (t > a.s + 0.01 || (pupS > a.s + 0.01 && pupS < b.s - 0.01)) return Math.max(t, b.s)
  }
  return t
}
