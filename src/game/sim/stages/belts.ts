import type { Group } from 'three'
import { CELL, cellCenter, type BeltHall, type Terrain } from '../../world/levelGen'
import {
  BELT_BACK, BELT_ON, BELT_RIDE, LAMP_SCALE, LAMP_UP, PARCEL_R, RIDER_SCALE, RIDER_UP, RUN_LOOP, RUN_RING, RidingParcels, buildBeltFloor, buildBeltLamp,
  buildBeltRider, buildParcelStacks, ringAt, type BeltFloor, type BeltLamp, type BeltRider
} from '../../models/stageProps/belts'
import type { Rail } from '../../world/nav'
import type { ClimbBody, ClimbHost } from '../climb'
import type { Shot } from '../world'
import { segNear } from '../secrets'
import { roomAt } from '../lessons'
import { PLAYER_R } from '../constants'
import type { MoveMod, StageFeature } from '../stageFeatures'

/**
 * ─── The belt hall (the Wake-Up Call, #255) ──────────────────────────────────
 *
 * Nobody has to take the belts (owner, 2026-12-31): beside them lie a deck with
 * machines and, past it, a plain way. All of this is for whoever turns left.
 *
 * Conveyor belts to walk on, not a rink to be stuck on: stick, slide and shots
 * all work, a belt only adds its own run to his step. A lane runs faster than
 * he walks, so against it there is no getting on; the ring round the lamp is a
 * stroll either way. One big lamp stands in the middle, in sight from every
 * belt, and each shot at it turns its ring and the lane in round. That lane
 * starts against him, so: shoot, ride in, round the corner, and out by a lane
 * that always runs to the door. That is all there is on the way (owner,
 * 2026-12-29: with three puzzles in a row 30 % of the players never got out).
 *
 * Off the ring lies a side way with a chest: a second loop the lamp has no say
 * over. Blue switches ride round on it, and the lane behind it runs against
 * him. A shot at any of them turns that lane his way for OPEN_T seconds.
 * Nobody already on the lane is carried back, and from the chest a belt takes
 * him to the way out.
 *
 * Nobody is held here: he may stand and look as long as he likes, nothing
 * hurts, there is nothing to fall into, and from every spot there is a way on.
 * One who does not see it gets a word from Atlas (HINT_AFTER) and then the lamp
 * turning by itself (TURN_AFTER); at the chest's lane the same (RIDE_AFTER), and
 * it stays open.
 *
 * On the ring ride parcels with bolts in them: a shot or a step bursts one.
 * Four Rotor Drones come in over it all once he has ridden in (`Enemy.lampCue`):
 * they hold no door; a lamp under the crosshair comes before a drone beside it
 * (`aimFirst`).
 */

/** A lane's run (m/s): a walk is 4.7, and a slide a lane long does not pay either. */
export const LANE_V = 8
/** The ring's: slow enough that he gets on against it even at a slant (at 3.2
 *  the bot, pushing past the lamp's block, all but stood still). */
export const RING_V = 1.9
/** The lane out's: it carries him, and he can still walk back up it to the side way. */
export const OUT_V = 3
/** The belts take this long to turn from one way to the other (s)… */
export const TURN_TIME = 0.6
/** …and the lamp takes no other shot for this long, so a burst of three turns them once. */
export const LAMP_REST = 1
/** The lamp's hit radius (m), over the shot's own. */
export const LAMP_R = 0.54 * LAMP_SCALE
/** A belt takes hold of him this fast (m/s²): a pull, not a kick. */
const GRIP = 30
/** Standing this long before a lane that runs against him (s): Atlas says
 *  how, then the lamp turns by itself. */
export const HINT_AFTER = 3
export const TURN_AFTER = 10
/** …and before the chest's lane this long, till it stays open (s): nobody has to go there. */
export const RIDE_AFTER = 24
/** He counts as on a belt this near its floor (m). */
const ON_DY = 0.4
const PARCELS = 8
/** The blue switches on the loop, their lane's time after a hit (s), and their hit radius (m). */
export const RIDERS = 3
export const OPEN_T = 7
export const RIDER_R = 0.5 * RIDER_SCALE
/** …and how wide one is to a body (m): he walks round it, not through it. (A lane
 *  is 3 m, he 1.24 across: any wider and he could not pass one.) */
export const RIDER_BODY = 0.24
/** Up against one he slips past on the side he is on, this fast (m/s): head on he would push it for ever. */
const SLIP = 2.4
/** The last seconds of it tick. */
const TICKS = 3
/** A shot goes to a parcel within this share of the lamp's cone. */
const PARCEL_AIM = 0.35
const PARCEL_BOLTS = 3
const PARCEL_WORTH = 2

/** A quarter turn of the ring down its middle (m). */
const ARC = (CELL / 2) * (Math.PI / 2)

interface Leg { len: number; x: number; z: number; dx: number; dz: number; px?: number; pz?: number }

/** A ring down the middle of its belt, clockwise from its north-west corner. */
export const ringLegs = (h: { ring: BeltHall['ring'] }): Leg[] => {
  const { i0, j0, i1, j1 } = h.ring
  const cells: Array<[number, number]> = []
  for (let i = i0; i < i1; i++) cells.push([i, j0])
  for (let j = j0; j < j1; j++) cells.push([i1, j])
  for (let i = i1; i > i0; i--) cells.push([i, j1])
  for (let j = j1; j > j0; j--) cells.push([i0, j])
  return cells.map(([i, j]) => {
    const r = ringAt(h, i, j)!
    return r.px === undefined
      ? { len: CELL, x: cellCenter(i) - r.dx * CELL / 2, z: cellCenter(j) - r.dz * CELL / 2, dx: r.dx, dz: r.dz }
      : { len: ARC, x: 0, z: 0, dx: r.dx, dz: r.dz, px: r.px, pz: r.pz }
  })
}

/** Where a parcel `s` metres round the ring lies. */
export const ringPoint = (legs: readonly Leg[], s: number, out: { x: number; z: number; yaw: number }): void => {
  let u = s
  for (const l of legs) {
    if (u >= l.len) { u -= l.len; continue }
    if (l.px === undefined) {
      out.x = l.x + l.dx * u
      out.z = l.z + l.dz * u
      out.yaw = Math.atan2(l.dx, l.dz)
    } else {
      const a = u / (CELL / 2)
      const [c, n] = [Math.cos(a), Math.sin(a)]
      // Out from the pivot: a quarter back from its way, turning toward it
      out.x = l.px + (l.dz * c + l.dx * n) * CELL / 2
      out.z = l.pz! + (-l.dx * c + l.dz * n) * CELL / 2
      out.yaw = Math.atan2(l.dx * c - l.dz * n, l.dz * c + l.dx * n)
    }
    return
  }
}

/** How a lane runs along its own way, for the lamp's `turn` and the switches' `open` (−1 .. 1). */
const laneWay = (l: BeltHall['lanes'][number], turn: number, open: number): number => l.start * (l.own ? 1 : l.rider ? open : turn)
const laneV = (l: BeltHall['lanes'][number]): number => (l.own === 'slow' ? OUT_V : LANE_V)

/** The run of the belt under (x, z) for the lamp's way `turn` (−1 .. 1) and the
 *  chest's lane's (`open`, 1: as it first runs), m/s. */
export const beltRun = (h: BeltHall, x: number, z: number, turn: number, out: [number, number], open = 1): boolean => {
  const i = Math.floor(x / CELL)
  const j = Math.floor(z / CELL)
  for (const l of h.lanes) {
    if (i < l.i0 || i > l.i1 || j < l.j0 || j > l.j1) continue
    const v = laneV(l) * laneWay(l, turn, open)
    out[0] = l.dx * v
    out[1] = l.dz * v
    return true
  }
  const own = ringAt(h, i, j)
  const r = own ?? (h.loop && ringAt({ ring: h.loop }, i, j))
  if (!r) return false
  const v = own ? RING_V * turn : RING_V
  let { dx, dz } = r
  if (r.px !== undefined) {
    const rx = x - r.px
    const rz = z - r.pz!
    const d = Math.hypot(rx, rz)
    if (d > 0.2) { dx = -rz / d; dz = rx / d }
  }
  out[0] = dx * v
  out[1] = dz * v
  return true
}

interface Parcel { s: number; gone: boolean }

interface HallRt {
  def: BeltHall
  y: number
  floor: BeltFloor
  lamp: BeltLamp
  lx: number
  ly: number
  lz: number
  /** The way the lamp stands (+1 as built), and where the belts are on their way there. */
  to: 1 | -1
  turn: number
  rest: number
  flash: number
  /** How long he has stood before a lane that runs against him (s), and whether Atlas has told him. */
  stuck: number
  told: boolean
  legs: Leg[]
  round: number
  parcels: Parcel[]
  riding: RidingParcels
  stacks: Group
  /** The blue switches on the loop: how far the first has ridden, and their
   *  lane's: seconds left (Infinity: for good), its way (1 as built, −1 open). */
  riders: BeltRider[]
  posts: Rail[]
  loopLegs: Leg[]
  loopRound: number
  rode: number
  left: number
  open: number
  toldRide: boolean
  /** The lane before him waits for the lamp. */
  calls: boolean
}

/** He is at the blue switches' loop: from the lamp's they are no use, and no aim goes to them. */
const atLoop = (h: { def: BeltHall }, x: number, z: number): boolean => {
  const q = h.def.loop
  return !!q && z > (q.j0 - 1) * CELL && x > q.i0 * CELL && x < (q.i1 + 1) * CELL
}

/** The landing before the lane in: this many cells beside it, and no higher than
 *  this (m): on the podium by the door he has not turned to the belts yet. */
const LANDING = 2
const LANDING_UP = 0.2
/** A machine asleep on a way of its own (`Enemy.aloft`, `strip`) wakes with him this
 *  near its patch, across the way and along it (m)… */
const PATCH = 0.75
const PATCH_ALONG = 2 * CELL
/** …and this near its floor (m). */
const PATCH_DY = 0.6

const _run: [number, number] = [0, 0]
const _at = { x: 0, z: 0, yaw: 0 }
const _aim = { x: 0, y: 0, z: 0 }
const _call = { x: 0, y: 0, z: 0 }

export class BeltFeature implements StageFeature {
  private readonly halls: HallRt[]
  private pushX = 0
  private pushZ = 0

  constructor(private readonly host: ClimbHost, t: Terrain) {
    const map = host.map
    this.halls = (t.belts ?? []).map(def => {
      const { ring } = def
      const y = t.floor[ring.j0 * map.w + ring.i0]!
      const lx = ((ring.i0 + ring.i1 + 1) / 2) * CELL
      const lz = ((ring.j0 + ring.j1 + 1) / 2) * CELL
      const block = t.floor[(ring.j0 + 1) * map.w + ring.i0 + 1]!
      const parent = host.propParent(lx, lz)
      const floor = buildBeltFloor(def, y)
      const lamp = buildBeltLamp()
      lamp.root.position.set(lx, block, lz)
      parent.add(floor.mesh, lamp.root)
      // Parcels on every third block beside the belts (raised cells round the ring)
      const r = map.rooms[def.room]!
      // (None between the way in and the lamp: he sees it from the door)
      const d = map.doors.find(q => q.to === def.room)
      const [ax, az] = d ? [cellCenter(d.i), cellCenter(d.j)] : [lx, lz]
      const inWay = (x: number, z: number): boolean => {
        const u = Math.max(0, Math.min(1, ((x - ax) * (lx - ax) + (z - az) * (lz - az)) / ((lx - ax) ** 2 + (lz - az) ** 2 || 1)))
        return Math.hypot(ax + (lx - ax) * u - x, az + (lz - az) * u - z) < 3.4
      }
      const stacks: Array<{ x: number; y: number; z: number }> = []
      for (let j = r.z0; j < r.z0 + r.h; j++) {
        for (let i = r.x0; i < r.x0 + r.w; i++) {
          const k = j * map.w + i
          if (map.room[k] === def.room && t.floor[k] === block && (2 * i + j) % 3 === 0 && !inWay(cellCenter(i), cellCenter(j)) && (i < ring.i0 + 1 || i > ring.i1 - 1 || j < ring.j0 || j > ring.j1)) {
            stacks.push({ x: cellCenter(i), y: block, z: cellCenter(j) })
          }
        }
      }
      const pile = buildParcelStacks(stacks)
      parent.add(pile)
      const legs = ringLegs(def)
      const round = legs.reduce((n, l) => n + l.len, 0)
      const parcels = Array.from({ length: PARCELS }, (_, n): Parcel => {
        return { s: (n + 0.35) * round / PARCELS, gone: false }
      })
      const riding = new RidingParcels(PARCELS, lx, y, lz, Math.hypot(ring.i1 - ring.i0, ring.j1 - ring.j0) * CELL / 2 + CELL)
      parent.add(riding.root)
      const loopLegs = def.loop ? ringLegs({ ring: def.loop }) : []
      const riders = def.loop ? Array.from({ length: RIDERS }, buildBeltRider) : []
      for (const q of riders) parent.add(q.root)
      const posts = riders.map((): Rail => ({ x0: 0, z0: 0, x1: 0, z1: 0, y0: y, y1: y + RIDER_UP + RIDER_R, on: true, r: RIDER_BODY }))
      host.nav.rails?.push(...posts)
      const h: HallRt = {
        def, y, floor, lamp, lx, ly: block + LAMP_UP, lz, to: 1, turn: 1, rest: 0, flash: 0, stuck: 0, told: false, legs, round, parcels, riding, stacks: pile,
        riders, posts, loopLegs, loopRound: loopLegs.reduce((n, l) => n + l.len, 0), rode: 0, left: 0, open: 1, toldRide: false, calls: false
      }
      this.pose(h, 0, 0, null)
      return h
    })
  }

  /** Hall `n`'s way now: +1 as built, −1 turned round. */
  wayOf(n = 0): number {
    return this.halls[n]?.to ?? 0
  }

  /** The height of hall `n`'s lamp (m). */
  lampY(n = 0): number {
    return this.halls[n]?.ly ?? 0
  }

  /** Seconds hall `n`'s chest lane still runs his way (Infinity: for good). */
  openFor(n = 0): number {
    return this.halls[n]?.left ?? 0
  }

  /** Where blue switch `k` of hall `n` is now (its plate). */
  riderAt(k: number, n = 0): { x: number; y: number; z: number } {
    const h = this.halls[n]!
    this.rider(h, k)
    return { x: _at.x, y: h.y + RIDER_UP, z: _at.z }
  }

  update(dt: number, time: number, p: ClimbBody, playing: boolean): void {
    const here = roomAt(this.host.map, p.x, p.z)
    let [wx, wz] = [0, 0]
    for (const h of this.halls) {
      if (this.host.farOff?.(h.lx, h.lz)) continue
      const way = h.turn
      h.turn += Math.max(-2 * dt / TURN_TIME, Math.min(2 * dt / TURN_TIME, h.to - h.turn))
      h.rest = Math.max(0, h.rest - dt)
      h.flash = Math.max(0, h.flash - dt)
      const wasOpen = h.open
      if (playing) this.count(h, p, dt)
      h.open += Math.max(-2 * dt / TURN_TIME, Math.min(2 * dt / TURN_TIME, (h.left > 0 ? -1 : 1) - h.open))
      // (Neither the podium by the door, nor the deck, nor the easy way beside it)
      const low = here === h.def.room && p.y < h.y + 1.2 && this.atBelts(h, p)
      if (here === h.def.room && Math.abs(p.y - h.y) < ON_DY && beltRun(h.def, p.x, p.z, h.turn, _run, h.open)) [wx, wz] = _run
      const ahead = low ? this.laneAhead(h, p) : null
      const against = !!ahead && ahead.start * (ahead.rider ? (h.left > 0 ? -1 : 1) : h.to) < 0
      const ride = !!ahead?.rider
      if (playing) {
        // (At the chest's lane his tries count on: it opens for a while each time)
        h.stuck = against ? h.stuck + dt : ride ? h.stuck : 0
        if (h.stuck > HINT_AFTER && !(ride ? h.toldRide : h.told)) {
          if (ride) h.toldRide = true
          else h.told = true
          this.host.say(ride ? 'hint.scrapyard.riders' : 'hint.scrapyard.belts')
        }
        if (h.stuck > (ride ? RIDE_AFTER : TURN_AFTER)) {
          if (ride) this.unlock(h, Infinity)
          else this.flip(h)
        }
        if (low) this.stepOn(h, p)
        if (low && h.to < 0 && p.z > h.def.ring.j0 * CELL) this.callDrones(h)
      }
      // (The mean of the way over the step: the belts' marks run as far as he is carried)
      const mean = (way + h.turn) / 2
      const run = h.floor.run
      h.def.lanes.forEach((l, n) => { run[n] = wrap(run[n]! + laneV(l) * dt * laneWay(l, mean, (wasOpen + h.open) / 2)) })
      run[RUN_RING] = wrap(run[RUN_RING]! + RING_V * dt * mean)
      run[RUN_LOOP] = wrap(run[RUN_LOOP]! + RING_V * dt)
      if (h.riders.length) h.rode = (h.rode + RING_V * dt) % h.loopRound
      for (const c of h.parcels) c.s = (((c.s + RING_V * dt * mean) % h.round) + h.round) % h.round
      // The machines of a way sleep until he has taken it: the deck's until he is
      // up there with them, the easy way's until he is down on it
      if (here === h.def.room) for (const e of this.host.enemies ?? []) {
        const b = e.leash
        if (!e.hold || !(e.aloft || e.strip) || !b || e.room !== here || Math.abs(p.y - (e.floor ?? 0)) > PATCH_DY) continue
        if (p.x > b[0] - PATCH && p.x < b[2] + PATCH && p.z > b[1] - PATCH_ALONG && p.z < b[3] + PATCH_ALONG) e.hold = false
      }
      h.calls = against && !ride
      this.pose(h, time, !against ? 0 : ride ? 2 : 1, p)
    }
    const dx = wx - this.pushX
    const dz = wz - this.pushZ
    const d = Math.hypot(dx, dz)
    const k = d > GRIP * dt ? GRIP * dt / d : 1
    this.pushX += dx * k
    this.pushZ += dz * k
  }

  move(p: ClimbBody, out: MoveMod): void {
    if (!this.pushX && !this.pushZ) return
    const here = roomAt(this.host.map, p.x, p.z)
    // (Beamed away, or up on the deck: nothing left of it)
    if (!this.halls.some(h => h.def.room === here && p.y < h.y + 1.2)) { this.pushX = this.pushZ = 0; return }
    out.pushX += this.pushX
    out.pushZ += this.pushZ
    const v = Math.hypot(this.pushX, this.pushZ)
    for (const h of this.halls) for (const b of h.posts) {
      const [dx, dz] = [p.x - b.x0, p.z - b.z0]
      if (Math.hypot(dx, dz) > PLAYER_R + RIDER_BODY + 0.06) continue
      const k = (dx * this.pushZ - dz * this.pushX < 0 ? -SLIP : SLIP) / v
      out.pushX += this.pushZ * k
      out.pushZ -= this.pushX * k
    }
  }

  shot(s: Shot): boolean {
    for (const h of this.halls) {
      if (segNear(s.px, s.py, s.pz, s.x, s.y, s.z, h.lx, h.ly, h.lz, LAMP_R + s.radius)) {
        if (h.rest <= 0) this.flip(h)
        return true
      }
      for (let k = 0; k < h.riders.length; k++) {
        this.rider(h, k)
        if (!segNear(s.px, s.py, s.pz, s.x, s.y, s.z, _at.x, h.y + RIDER_UP, _at.z, RIDER_R + s.radius)) continue
        this.unlock(h, OPEN_T, k)
        return true
      }
      for (const c of h.parcels) {
        if (c.gone) continue
        ringPoint(h.legs, c.s, _at)
        if (!segNear(s.px, s.py, s.pz, s.x, s.y, s.z, _at.x, h.y + 0.32, _at.z, PARCEL_R + 0.08 + s.radius)) continue
        this.burst(h, c)
        return true
      }
    }
    return false
  }

  /** The lamp or the parcel nearest the view from the eye along (vx, vy, vz),
   *  within `cone` (rad) of it (a parcel: nearly dead on, the lamp is what
   *  the room is about), for one in the hall and on its floor. */
  aimAt(x: number, y: number, z: number, vx: number, vy: number, vz: number, cone: number): { x: number; y: number; z: number } | null {
    const here = roomAt(this.host.map, x, z)
    const wide = Math.cos(cone)
    const tight = Math.cos(cone * PARCEL_AIM)
    let best = -1
    let hit = false
    const look = (tx: number, ty: number, tz: number, min: number): void => {
      const [dx, dy, dz] = [tx - x, ty - y, tz - z]
      const c = (dx * vx + dy * vy + dz * vz) / (Math.hypot(dx, dy, dz) || 1)
      if (c < min || c < best) return
      best = c
      hit = true
      _aim.x = tx
      _aim.y = ty
      _aim.z = tz
    }
    for (const h of this.halls) {
      if (here !== h.def.room || y > h.y + 2.5) continue
      look(h.lx, h.ly, h.lz, wide)
      for (let k = 0; k < h.riders.length && atLoop(h, x, z); k++) {
        this.rider(h, k)
        look(_at.x, h.y + RIDER_UP, _at.z, wide)
      }
      for (const c of h.parcels) {
        if (c.gone) continue
        ringPoint(h.legs, c.s, _at)
        look(_at.x, h.y + 0.32, _at.z, tight)
      }
    }
    return hit ? _aim : null
  }

  /** The lamp, or a blue switch, within `cone` (rad) of the view, for one on the hall's floor:
   *  it comes before a machine further off the crosshair (`StageFeature.aimFirst`). */
  aimFirst(x: number, y: number, z: number, vx: number, vy: number, vz: number, cone: number): { x: number; y: number; z: number } | null {
    const here = roomAt(this.host.map, x, z)
    for (const h of this.halls) {
      if (here !== h.def.room || y > h.y + 2.5) continue
      let best = Math.cos(cone)
      let hit = false
      const look = (tx: number, ty: number, tz: number): void => {
        const [dx, dy, dz] = [tx - x, ty - y, tz - z]
        const c = (dx * vx + dy * vy + dz * vz) / (Math.hypot(dx, dy, dz) || 1)
        if (c < best) return
        best = c
        hit = true
        _aim.x = tx
        _aim.y = ty
        _aim.z = tz
      }
      look(h.lx, h.ly, h.lz)
      for (let k = 0; k < h.riders.length && atLoop(h, x, z); k++) {
        this.rider(h, k)
        look(_at.x, h.y + RIDER_UP, _at.z)
      }
      if (hit) return _aim
    }
    return null
  }

  save(): unknown {
    return this.halls.map(h => ({ to: h.to, told: h.told ? 1 : 0, ride: h.toldRide ? 1 : 0, open: h.left === Infinity ? 1 : 0, gone: h.parcels.map(c => (c.gone ? 1 : 0)) }))
  }

  restore(s: unknown): void {
    if (!Array.isArray(s)) return
    this.halls.forEach((h, n) => {
      const o = s[n] as { to?: unknown; told?: unknown; gone?: unknown; ride?: unknown; open?: unknown } | undefined
      if (!o || typeof o !== 'object') return
      h.to = o.to === -1 ? -1 : 1
      h.turn = h.to
      h.told = o.told === 1
      h.toldRide = o.ride === 1
      h.left = o.open === 1 ? Infinity : 0
      h.open = h.left ? -1 : 1
      if (Array.isArray(o.gone)) h.parcels.forEach((c, k) => { c.gone = (o.gone as unknown[])[k] === 1 })
      this.pose(h, 0, 0, null)
    })
  }

  /** What has to be shot now for the way on: the lamp, while the lane in runs
   *  against him (`StageFeature.call`; the objective, its marker and arrow). */
  call(): { x: number; y: number; z: number } | null {
    for (const h of this.halls) {
      if (!h.calls) continue
      _call.x = h.lx
      _call.y = h.ly
      _call.z = h.lz
      return _call
    }
    return null
  }

  /** On the belts' side: before the lane in, or on past it. */
  private atBelts(h: HallRt, p: ClimbBody): boolean {
    const { ring, lanes } = h.def
    const a = lanes[0]!
    return p.z < (a.j1 + 1) * CELL
      ? p.y < h.y + LANDING_UP && p.x > (a.i0 - LANDING) * CELL && p.x < (a.i1 + 1 + LANDING) * CELL
      : p.x > ring.i0 * CELL && p.x < (ring.i1 + 1) * CELL
  }

  /** The hall's drones come in, over the belts he has just ridden onto. */
  private callDrones(h: HallRt): void {
    let any = false
    for (const e of this.host.enemies ?? []) {
      if (!e.lampCue || !e.offstage || e.room !== h.def.room || e.state === 'dead') continue
      e.offstage = false
      any = true
      this.host.fx.sparks(e.x, h.y + 2.4, e.z, '#ff6a6a', 10, 5, 0.18)
    }
    if (any) this.host.sfx('beamIn', h.lx, h.lz)
  }

  /** The lane he has still to take: the lamp's before the ring, the chest's
   *  while he is at the switches. (The others run his way by themselves.) */
  private laneAhead(h: HallRt, p: ClimbBody): BeltHall['lanes'][number] | null {
    for (const l of h.def.lanes) {
      if (l.own || p.z > (l.j1 + 1) * CELL) continue
      if (!l.rider || atLoop(h, p.x, p.z)) return l
    }
    return null
  }

  private flip(h: HallRt): void {
    h.to = h.to > 0 ? -1 : 1
    h.rest = LAMP_REST
    h.flash = 0.35
    h.stuck = 0
    const { host } = this
    host.sfx('uiClick', h.lx, h.lz)
    host.sfx('energy', h.lx, h.lz)
    host.fx.sparks(h.lx, h.ly, h.lz, '#ffe9a8', 14, 6, 0.2)
    host.fx.riseRing(h.lx, h.y + BLOCK_RING, h.lz, BELT_ON, 1.3, 18)
  }

  /** Blue switch `k`'s place on its loop, into `_at`. */
  private rider(h: HallRt, k: number): void {
    ringPoint(h.loopLegs, (h.rode + (k * h.loopRound) / h.riders.length) % h.loopRound, _at)
  }

  /** The chest's lane his way for `t` s (switch `k` hit). */
  private unlock(h: HallRt, t: number, k = -1): void {
    const { host } = this
    if (h.left < t) h.left = t
    const l = h.def.lanes.find(q => q.rider)
    if (l) host.fx.riseRing((l.i0 + l.i1 + 1) / 2 * CELL, h.y + 0.1, cellCenter(l.j0), BELT_ON, 1.6, 18)
    if (k < 0) return
    this.rider(h, k)
    host.sfx('uiClick', _at.x, _at.z)
    host.sfx('energy', _at.x, _at.z)
    host.fx.sparks(_at.x, h.y + RIDER_UP, _at.z, '#bfe2ff', 14, 6, 0.2)
  }

  /** That lane's time runs down, ticking at the end; nobody on it is carried back. */
  private count(h: HallRt, p: ClimbBody, dt: number): void {
    if (h.left <= 0 || h.left === Infinity) return
    const was = Math.ceil(h.left)
    const l = h.def.lanes.find(q => q.rider)!
    const on = p.x > l.i0 * CELL && p.x < (l.i1 + 1) * CELL && p.z > l.j0 * CELL - 0.3 && p.z < (l.j1 + 1) * CELL
    h.left = Math.max(on ? 0.05 : 0, h.left - dt)
    const now = Math.ceil(h.left)
    if (now !== was && now <= TICKS && !on) this.host.sfx('uiClick', cellCenter(l.i0), cellCenter(l.j0))
  }

  private stepOn(h: HallRt, p: ClimbBody): void {
    for (const c of h.parcels) {
      if (c.gone) continue
      ringPoint(h.legs, c.s, _at)
      if (Math.hypot(_at.x - p.x, _at.z - p.z) < PARCEL_R + 0.62) this.burst(h, c)
    }
  }

  private burst(h: HallRt, c: Parcel): void {
    c.gone = true
    ringPoint(h.legs, c.s, _at)
    const { host } = this
    host.fx.sparks(_at.x, h.y + 0.5, _at.z, '#ffd27a', 14, 6, 0.2)
    host.sfx('bolt', _at.x, _at.z)
    for (let k = 0; k < PARCEL_BOLTS; k++) host.spawnPickup?.('bolt', PARCEL_WORTH, _at.x, h.y + 0.6, _at.z)
  }

  private pose(h: HallRt, time: number, call: number, p: ClimbBody | null): void {
    const w = h.floor.way
    // (The belt home from the chest is amber to one who stands at its far end)
    h.def.lanes.forEach((l, n) => { w[n] = l.own === 'fast' && p && p.x * l.dx > (l.dx < 0 ? -l.i0 : l.i1 + 1) * CELL - 0.2 ? 2 : laneWay(l, h.turn, h.open) })
    w[RUN_RING] = h.turn
    w[RUN_LOOP] = 1
    h.riding.begin()
    for (const c of h.parcels) {
      if (c.gone) continue
      ringPoint(h.legs, c.s, _at)
      h.riding.put(_at.x, h.y, _at.z, _at.yaw)
    }
    h.riding.end()
    const { head, ring } = h.lamp
    if (p) head.rotation.y = Math.atan2(p.x - h.lx, p.z - h.lz)
    // Its two arrows go round once as the belts do
    head.rotation.z = (1 - h.turn) * Math.PI / 2
    // Amber and beating while it has something to do for him, green when the way is open
    const beat = call === 1 ? 0.5 + 0.5 * Math.sin(time * 4.2) : 0
    head.scale.setScalar(1 + 0.05 * beat + 0.35 * h.flash)
    ring.color.set(call === 1 ? BELT_BACK : BELT_ON).multiplyScalar(0.95 + 0.35 * beat + 2.5 * h.flash)
    // The blue switches: beating while their lane waits for one, green while
    // it runs his way, blinking faster as its time goes
    const ridden = call === 2 ? 0.5 + 0.5 * Math.sin(time * 4.2) : 0
    const off = h.left > 0 && h.left < TICKS && Math.sin(time * (h.left < 1.2 ? 26 : 14)) < -0.2
    for (let k = 0; k < h.riders.length; k++) {
      const q = h.riders[k]!
      this.rider(h, k)
      q.root.position.set(_at.x, h.y, _at.z)
      const b = h.posts[k]!
      b.x0 = b.x1 = _at.x
      b.z0 = b.z1 = _at.z
      if (p) q.head.rotation.y = Math.atan2(p.x - _at.x, p.z - _at.z)
      q.head.scale.setScalar(1 + 0.08 * ridden)
      q.ring.color.set(h.left > 0 && !off ? BELT_ON : BELT_RIDE).multiplyScalar(0.95 + 0.4 * ridden)
    }
  }
}

/** The lamp's ring of light rises from this high over the belts (m). */
const BLOCK_RING = 1
/** Every pattern on a belt repeats within this many metres. */
const WRAP = 1500
const wrap = (v: number): number => ((v % WRAP) + WRAP) % WRAP
