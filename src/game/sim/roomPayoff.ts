import { CELL, cellCenter, type Door, type MapData } from '../world/levelGen'
import { floorAt, type Nav } from '../world/nav'
import { tossableTo } from './pickupToss'
import type { Enemy } from './world'

/**
 * ─── An early tutorial room's payoff (Event-Analysis 2.8.3) ─────────────────
 *
 * The 2.8.3 Fit test lost 9–15 % of the players in each of the first six
 * tutorial rooms, and the idle nudge fired in 58–77 % of their visits: the
 * room was done and nothing was left in it but an empty floor and a door.
 * Every build changed what is IN those rooms; none changed how they end. Now,
 * in the walkthrough's first rooms (`PAYOFF_ROOMS`):
 *
 *   1. the last machine down raises a ROOM CLEARED card (half the boss's,
 *      `banner.roomCleared`);
 *   2. its bolts spill as a TRAIL toward the way on (`trailSpots`), and the
 *      usual pickup magnet pulls each one in as Flux walks past it: walking
 *      on is collecting. The after-fight vacuum leaves them lying;
 *   3. as the door opens, a small red Rotor Drone beams into the corridor
 *      before it (`sentryPost`), at the first SENTRY_ROOMS connections: it hangs
 *      there without moving and shoots at Flux, so he looks where the way goes
 *      on (owner, 2026-12-31; before that a machine of the next room peeked out
 *      of its doorway). It holds nothing up, and folds away once he is past it.
 *
 * No room was shortened and no path changed. Pure planning; the mission feeds it.
 */

/** The walkthrough's first rooms (by their place on its path) that pay off. */
export const PAYOFF_ROOMS = 5
/** The trail's spacing and length (m, bolts). */
export const TRAIL_STEP = 1.3
export const TRAIL_MAX = 9
/** The trail starts this far from the wreck and stops this far short of the door's cell centre (m). */
const TRAIL_FROM = 1.1
const TRAIL_SHORT = 1.4

/** One of room `room`'s own machines still stands: not a spy cam, a bonus,
 *  an optional one, a puzzle's fixture, a boss or a sleeping crate golem. */
export const ownStanding = (enemies: readonly Enemy[], room: number): boolean =>
  enemies.some(e => e.room === room && e.state !== 'dead' && !e.boss && !e.fixture && !e.bonus && !e.optional && !e.spyCam && !e.dormant && !e.sky)

/** The door's cell centre. */
export const doorCentre = (d: Door): [number, number] => [cellCenter(d.i), cellCenter(d.j)]

/**
 * The spots of a trail from (sx, sz) in room `room` toward door `d`: every
 * TRAIL_STEP along the straight line, each on open floor of the room with a
 * clear throw from the wreck. Empty when the wreck lies at the door already.
 */
export const trailSpots = (nav: Nav, sx: number, sz: number, room: number, d: Door): Array<[number, number]> => {
  const [tx, tz] = doorCentre(d)
  const len = Math.hypot(tx - sx, tz - sz)
  const out: Array<[number, number]> = []
  if (len < TRAIL_FROM + TRAIL_SHORT) return out
  const ref = floorAt(nav, sx, sz)
  if (ref === -Infinity) return out
  const ux = (tx - sx) / len
  const uz = (tz - sz) / len
  for (let s = TRAIL_FROM; s <= len - TRAIL_SHORT && out.length < TRAIL_MAX; s += TRAIL_STEP) {
    const x = sx + ux * s
    const z = sz + uz * s
    if (tossableTo(nav, sx, sz, x, z, ref, room)) out.push([x, z])
  }
  return out
}

// ─── The drone in the corridor ──────────────────────────────────────────────

/** This many connections, from the pad on, have one. */
export const SENTRY_ROOMS = 4
/** What a hit of it does: a nudge, no fight. */
export const SENTRY_DMG = 4

/** Where it hangs: in the corridor of door `d`, before the door, in the middle. */
export const sentryPost = (d: Door): [number, number] => doorCentre(d)

/** Cells into the next room along the door's line, the first open one of which counts. */
const PEEK_CELLS = [1.5, 2.5, 3.5]
/** The spot just inside the next room on door `d`'s line, open to walk on. */
export const peekSpot = (nav: Nav, map: MapData, d: Door, next: number): [number, number] | null => {
  const [cx, cz] = doorCentre(d)
  for (const n of PEEK_CELLS) {
    const x = d.axis === 'x' ? cx + d.dir * n * CELL : cx
    const z = d.axis === 'z' ? cz + d.dir * n * CELL : cz
    const i = Math.floor(x / CELL)
    const j = Math.floor(z / CELL)
    if (i < 0 || j < 0 || i >= map.w || j >= map.h) continue
    if (map.room[j * map.w + i] !== next || nav.solid[j * map.w + i]) continue
    return [x, z]
  }
  return null
}
