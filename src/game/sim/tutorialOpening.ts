import { BufferGeometry, Group, Mesh, type Material, type Scene } from 'three'
import { ell, rbox, rcyl, rcone, sph, dome, torus, paint, xform, staticProp, type V3, type Rig } from '../models/kit'
import { toonVC, glowVC } from '../models/toon'
import { buildEnemyRig } from '../models/enemies'
import { AMBUSH_COLORS } from '../world/stages/tutorial'
import type { Particles } from '../fx/particles'
import { VexHologram } from '../fx/vexHologram'

/**
 * ─── The Wake-Up Call's first seconds (#Event-Analysis 2026-12-05) ──────────
 *
 * The Fit test lost players in the first half minute, before anything was at
 * stake. So the start pad comes alive the moment Flux lands:
 *
 *   SHIP_AT    (#223, owner 2026-12-16) Vex's ship sweeps in from ahead-left,
 *              fast, to hang in the sky in front of him (the villain, in
 *              sight) and DROPS the ambush: three small red Rotor Drones fly
 *              from its belly down into the pad (`DROP_LEN`), and where they
 *              stop the real ones take over (`Mission.revealAmbush`), one
 *              shot each. Then it steers over to the Charge room and parks
 *              above its way out (`park`), seen from the pad over the walls —
 *              looking up points the way — until the door there opens; then
 *              it flies off, and comes back only for the encore
 *   CRASH_AT   a stricken drone corkscrews down out of the sky, trailing
 *              smoke, and bursts in the air above the pad's wall: the world
 *              out there is alive
 *
 * Every path is laid out from where Flux is LOOKING when it starts, so it is
 * on screen whatever he turned to (the park spot is the map's). Pure scenery: nothing here is solid, hit
 * or known to the sim. Built hidden at mission build (the precompile shows
 * hidden objects, so no shader compiles mid-play); a resumed mission skips it.
 */

/** (Owner, 2026-12-15: landing in an empty room felt unsatisfying; #223: the
 *  ship drops the ambush) The ship is in view right after he gets control. */
export const SHIP_AT = 0.15
/** Its sweep in to the drop spot (s), the drones' flight down (s), and how
 *  long it hangs there after (s) before it steers to its park spot (s). */
export const SHIP_ARRIVE = 1.3
export const DROP_LEN = 0.9
export const DROP_HOLD = 0.9
export const SHIP_TRANSIT = 4
/** The real drones take over when the dropped ones land. */
export const AMBUSH_AT = SHIP_AT + SHIP_ARRIVE + DROP_LEN
/** The drop spot: this far beyond the drones' spots, this high over his eye (m). */
const DROP_BACK = 18
const DROP_UP = 9
/** Parked: this high over the door's floor (m), and its leaving flight (s, m/s). */
export const PARK_H = 12
const LEAVE_LEN = 4
const LEAVE_SPEED = 26
export const CRASH_AT = 5.5
/** The ship's crossing: how far ahead, how high over the eye, how wide (m), how long (s). */
const SHIP_D = 38
const SHIP_H = 13
const SHIP_W = 56
export const SHIP_LEN = 6.5
/** It enters this share of its crossing in, already in view (the left edge). */
const SHIP_FROM = 0.4
/** The warship's model scale: 10 % smaller, it filled the sky over the pad
 *  at the drop (the owner's ask, 2026-12-16). */
export const SHIP_SCALE = 0.9
/** The crash: from high up-left far ahead, diving at the pad, and bursting in
 *  the air above the wall line, where the pad's walls do not hide it (m, s).
 *  The heights are over the eye; the pad's wall top is ~2.6 m over it. */
const CRASH_D0 = 34
const CRASH_D1 = 17
const CRASH_H0 = 15
const CRASH_H1 = 6
export const CRASH_LEN = 2.6
/** The encore's ship comes this long after Flux enters its room (s). */
export const ENCORE_SHIP_IN = 0.8
/** …and its drone bursts this long after the ship comes (s). */
const ENCORE_CRASH_AFTER = 4.3
/** The encore's ship stops this share of its crossing in and hangs in the
 *  sky over the fight (owner, 2026-12-13: it was gone before the room was
 *  clear, and nobody saw it). Once the room is clear it stays until Flux has
 *  it in view (ENCORE_SEEN_HOLD more seconds) or ENCORE_LINGER has passed,
 *  then flies on as before. ENCORE_HOVER_MAX caps the wait for a room never
 *  cleared (he ran on). */
export const ENCORE_HOVER_U = 0.5
export const ENCORE_LINGER = 10
export const ENCORE_SEEN_HOLD = 3
export const ENCORE_HOVER_MAX = 60
/** Hanging there it climbs this much and comes this much nearer (m), over
 *  ENCORE_LIFT_S: at the crossing's height the Crossing hall's tall walls
 *  hid it from most of the floor. */
export const ENCORE_LIFT_UP = 19
export const ENCORE_LIFT_IN = 12
const ENCORE_LIFT_S = 1.6

/** The ship's parts: toon (inked) and glow lists, nose along +x. Exported for
 *  the z-fighting test. */
export const vexShipParts = (): { toon: BufferGeometry[]; glow: BufferGeometry[] } => {
  const solid = (g: BufferGeometry, hex: string, p: V3, r: V3 = [0, 0, 0], s: V3 | number = 1): BufferGeometry => xform(paint(g, hex), p, r, s)
  /** Parts laid out in a sub-frame (a wing, a nacelle), then moved as one. */
  const as = (parts: BufferGeometry[], p: V3, r: V3 = [0, 0, 0]): BufferGeometry[] => parts.map(g => xform(g, p, r))
  // Dr. Vex's colours (models/vexMk1.ts): black armour, crimson plate, bone
  // white for the skull, red light in every seam.
  const hull = '#22253a'
  const hullLt = '#343a54'
  const metal = '#5a6176'
  const crimson = '#a81d35'
  const crimsonDk = '#5c1020'
  const bone = '#e9edf5'
  const socket = '#120c14'
  const red = '#ff2a40'
  const fire = '#ff6a2a'
  const toon: BufferGeometry[] = []
  const glow: BufferGeometry[] = []
  // Along +x: local y of a cylinder or cone turned onto the ship's axis.
  const ALONG_X: V3 = [0, 0, -Math.PI / 2]
  const BACK_X: V3 = [0, 0, Math.PI / 2]

  // ── The hull: a long armoured core, a raised deck on its back, a keel ──
  toon.push(
    solid(ell(9.4, 1.9, 3.1, 20, 10), hull, [0, 0, 0]),
    solid(ell(7.2, 1.25, 2.25, 16, 8), hullLt, [-1.2, 1.3, 0]),
    solid(ell(6.5, 0.9, 1.3, 14, 6), crimsonDk, [0.4, -1.45, 0]),
    // The prow: a wedge of armour out ahead of the hull, flat and wide.
    solid(rcone(1.9, 0.18, 7, 0.1, 12), hull, [10.2, -0.15, 0], ALONG_X, [0.72, 1, 1.45]),
    solid(rcone(1.2, 0.12, 5.4, 0.08, 12), crimson, [10.6, 0.55, 0], ALONG_X, [0.5, 1, 1.1])
  )
  // The skull on the prow: a bone faceplate, two burning sockets, teeth.
  toon.push(
    solid(ell(1.9, 1.05, 1.35, 14, 8), bone, [8.6, 0.9, 0]),
    solid(ell(0.55, 0.4, 0.42, 10, 6), socket, [9.75, 1.15, 0.6]),
    solid(ell(0.55, 0.4, 0.42, 10, 6), socket, [9.75, 1.15, -0.6]),
    solid(rcone(0.22, 0.05, 0.45, 0.03, 8), socket, [10.35, 0.75, 0], ALONG_X)
  )
  for (let k = -2; k <= 2; k++) toon.push(solid(rbox(0.32, 0.42, 0.24, 0.4, 8, 6), bone, [9.95 - Math.abs(k) * 0.18, 0.18, k * 0.3]))
  glow.push(
    solid(sph(0.24, 8, 6), red, [10.05, 1.17, 0.6]),
    solid(sph(0.24, 8, 6), red, [10.05, 1.17, -0.6])
  )

  // ── The bridge: a crimson tower with a burning visor and two masts ──
  toon.push(
    solid(rbox(3.4, 1.5, 2.1, 0.3, 8, 6), crimsonDk, [-2.6, 2.55, 0]),
    solid(rbox(2.2, 0.9, 1.5, 0.3, 8, 6), hull, [-2.9, 3.45, 0]),
    solid(rcyl(0.07, 2.6, 0.02, 6), metal, [-3.6, 4.9, 0.45]),
    solid(rcyl(0.07, 1.8, 0.02, 6), metal, [-3.2, 4.5, -0.45])
  )
  glow.push(
    solid(rbox(0.3, 0.32, 1.7, 0.4, 8, 6), red, [-1.0, 2.75, 0]),
    solid(sph(0.16, 8, 6), red, [-3.6, 6.25, 0.45]),
    solid(sph(0.14, 8, 6), red, [-3.2, 5.45, -0.45])
  )

  // ── The dorsal spine: three crimson blades, raked back ──
  for (const [x, h] of [[1.8, 1.7], [-0.1, 2.2], [-5.4, 2.6]] as const) {
    toon.push(solid(rcone(0.9, 0.06, h, 0.05, 4), crimson, [x, 2.0 + h * 0.4, 0], [0, 0, 0.55], [1.4, 1, 0.22]))
  }

  // ── Side armour: crimson plates down both flanks, a red seam under each ──
  for (const s of [1, -1]) {
    toon.push(
      solid(ell(4.6, 0.85, 0.55, 12, 6), crimson, [1.2, 0.15, s * 2.72]),
      solid(ell(2.6, 0.6, 0.45, 12, 6), crimsonDk, [-4.6, 0.3, s * 2.2])
    )
    glow.push(solid(rbox(5.4, 0.12, 0.2, 0.4, 8, 6), red, [1.0, -0.55, s * 2.75]))
  }

  // ── The wings: forward blades swept back, a crimson edge, spikes along
  //    it, a weapon pod under each and a lamp ON each tip ──
  for (const s of [1, -1]) {
    const wing: BufferGeometry[] = [
      solid(rbox(5.6, 0.42, 9.2, 0.25, 8, 6), hull, [0, 0, s * 4.6]),
      solid(rbox(1.1, 0.5, 9.4, 0.3, 8, 6), crimson, [2.55, 0.03, s * 4.7]),
      solid(rbox(3.6, 0.3, 6.5, 0.25, 8, 6), hullLt, [-0.9, 0.3, s * 4.2]),
      // The tip: a spike out along the span.
      solid(rcone(0.5, 0.04, 2.4, 0.04, 8), crimson, [0.6, 0, s * 10.3], [s * Math.PI / 2, 0, 0]),
      // The weapon pod under the wing, its muzzle forward.
      solid(rcyl(0.5, 4.2, 0.15, 10, 2), metal, [0.9, -0.62, s * 5.4], ALONG_X),
      solid(rcone(0.5, 0.2, 0.9, 0.05, 10), hull, [3.4, -0.62, s * 5.4], ALONG_X)
    ]
    // Spikes along the leading edge, forward.
    for (let k = 0; k < 3; k++) wing.push(solid(rcone(0.22, 0.02, 1.1, 0.02, 6), bone, [3.4, 0.03, s * (2.6 + k * 2.4)], ALONG_X))
    const lamp = [
      solid(sph(0.3, 8, 6), red, [-1.4, 0.3, s * 8.6]),
      solid(sph(0.22, 8, 6), fire, [3.95, -0.62, s * 5.4])
    ]
    const at: V3 = [-1.6, -0.3, s * 1.8]
    const rot: V3 = [s * 0.12, -s * 0.5, 0]
    toon.push(...as(wing, at, rot))
    glow.push(...as(lamp, at, rot))
  }

  // ── The engines: two big nacelles and two under them, rings at the back,
  //    each burning red-orange ──
  for (const [y, z, r, len] of [[0.6, 2.25, 1.0, 4.6], [0.6, -2.25, 1.0, 4.6], [-1.0, 1.15, 0.7, 3.6], [-1.0, -1.15, 0.7, 3.6]] as const) {
    const x = -7.2
    toon.push(
      solid(rcyl(r, len, r * 0.25, 12, 2), hull, [x, y, z], ALONG_X),
      solid(torus(r * 0.98, r * 0.16, 5, 12), metal, [x - len / 2 + 0.15, y, z], [0, Math.PI / 2, 0]),
      solid(torus(r * 1.0, r * 0.12, 5, 12), crimson, [x + len / 2 - 0.5, y, z], [0, Math.PI / 2, 0]),
      solid(rcone(r * 0.75, r * 0.35, 0.7, 0.04, 10), metal, [x + len / 2 + 0.3, y, z], ALONG_X)
    )
    glow.push(
      solid(rcyl(r * 0.78, 0.3, 0.05, 10, 1), fire, [x - len / 2 - 0.05, y, z], BACK_X),
      solid(sph(r * 0.45, 8, 5), red, [x - len / 2 - 0.12, y, z])
    )
  }

  // ── Tail: two canted fins and a ventral blade ──
  for (const s of [1, -1]) toon.push(solid(rbox(3.0, 3.2, 0.32, 0.2, 8, 6), crimson, [-8.3, 2.3, s * 1.2], [s * 0.42, 0, 0.35]))
  toon.push(solid(rbox(2.4, 1.8, 0.28, 0.2, 8, 6), crimsonDk, [-7.6, -2.0, 0], [0, 0, -0.35]))

  // ── Under the bow: twin cannons, red-hot at the muzzle ──
  for (const s of [1, -1]) {
    toon.push(
      solid(rcyl(0.28, 5.6, 0.08, 8, 2), metal, [6.4, -1.45, s * 0.85], ALONG_X),
      solid(rcyl(0.42, 1.2, 0.12, 10, 2), hull, [4.4, -1.45, s * 0.85], ALONG_X)
    )
    glow.push(solid(torus(0.24, 0.07, 4, 10), red, [9.25, -1.45, s * 0.85], [0, Math.PI / 2, 0]))
  }

  // ── The belly projector: a ring and the red lens that casts his hologram ──
  toon.push(solid(torus(1.05, 0.22, 5, 16), metal, [-0.5, -2.05, 0], [Math.PI / 2, 0, 0]))
  glow.push(solid(dome(0.85, Math.PI / 2, 14, 5), red, [-0.5, -1.95, 0], [Math.PI, 0, 0]))
  // Running lights down the hull's flanks.
  for (const x of [5.5, 2.5, -0.5, -3.5]) for (const s of [1, -1]) glow.push(solid(sph(0.12, 6, 4), red, [x, 0.95 - Math.abs(x) * 0.04, s * (2.85 - Math.abs(x) * 0.12)]))
  return { toon, glow }
}

/** Where the opening's ship parks (the map's: over the Charge room's way out). */
export interface ShipPark { x: number; y: number; z: number }

interface Ctx {
  /** The parked ship's door is open: it flies off. */
  leave?: boolean
  /** The encore's room is clear of machines (the ship lingers until it is). */
  cleared?: boolean
  /** Is this point on screen (the ship, seen)? */
  inView?(x: number, y: number, z: number): boolean
  /** Flux: eye position and view yaw. */
  x: number
  y: number
  z: number
  yaw: number
}

export class TutorialOpening {
  private readonly ship = new Group()
  private readonly drone: Rig
  /** The dropped drones (scenery; the real ones take over where they land). */
  private readonly drops: Rig[] = []
  private dropTo: Array<[number, number, number]> = []
  private dropFrom = { x: 0, y: 0, z: 0 }
  /** The opening's flight: 'in' to the drop spot, 'hold', 'transit' to the
   *  park spot, 'park', 'leave', then 'gone' (the encore uses the crossing). */
  private flight: 'wait' | 'in' | 'hold' | 'transit' | 'park' | 'leave' | 'gone' = 'wait'
  private flightT = 0
  private readonly from = { x: 0, y: 0, z: 0 }
  private readonly dropAt = { x: 0, y: 0, z: 0 }
  private readonly vel = { x: 0, y: 0, z: 0 }
  private heading = 0
  /** The mission's ambush spots are wanted now (`planDrop`). */
  needsDrop = false
  private readonly junk: Array<Material | BufferGeometry> = []
  private t = 0
  /** Laid out when each piece starts: [origin, forward, right]. */
  private shipFrame: number[] | null = null
  private crashFrame: number[] | null = null
  private crashed = false
  ambushDue = false
  private ambushSent = false
  /** When the ship and the crash start (s): the opening's, then an encore's. */
  private shipAt = SHIP_AT
  private crashAt = CRASH_AT
  /** The encore has been asked for (`encore`): once a mission. */
  encored = false
  /** How far along its crossing the ship is (s): it stands still while the
   *  encore's ship hangs over the fight. */
  private shipS = 0
  /** The encore's ship: hanging in the sky (`ENCORE_HOVER_U`), since when,
   *  since when the room was clear, since when Flux saw it, and done waiting. */
  private hovering = false
  private hoverT = 0
  private clearT = -1
  private seenT = -1
  private hoverDone = false
  /** 0–1: how far it has climbed into its hanging spot. */
  private lift = 0
  /** Vex himself, projected under the hanging ship (built the first time). */
  private holo: VexHologram | null = null

  constructor(
    private readonly scene: Scene, private readonly fx: Particles, private readonly sfx: (name: string, x?: number, z?: number) => void,
    /** Dr. Vex's laugh as his ship comes back over the Crossing hall. */
    private readonly laugh: () => void = () => {},
    /** Where it parks after the drop; none: it hangs at the drop spot. */
    private readonly park: ShipPark | null = null
  ) {
    const parts = vexShipParts()
    const g = staticProp(parts.toon, parts.glow, toonVC(), glowVC(), 0.06)
    g.traverse(o => { if (o instanceof Mesh) this.junk.push(o.geometry) })
    this.ship.add(g)
    // On the outer group: the hologram's lens (ship-local) shrinks with it.
    this.ship.scale.setScalar(SHIP_SCALE)
    this.ship.visible = false
    this.scene.add(this.ship)
    this.drone = buildEnemyRig('heli', { main: '#6d7486', deep: '#3b4152', accent: '#ff9a3a', eye: '#ff6a3a', metal: '#7f8ba3' })
    this.drone.root.visible = false
    this.scene.add(this.drone.root)
    for (let k = 0; k < 3; k++) {
      const r = buildEnemyRig('heli', AMBUSH_COLORS)
      r.root.visible = false
      this.scene.add(r.root)
      this.drops.push(r)
    }
  }

  /**
   * The ambush's spots (the mission's: in front of him, each [x, hover y, z])
   * as the ship sets off: it flies to hang beyond them, and drops a drone to
   * each. No spots (none fit): the drones beam in as before (`ambushDue`).
   */
  planDrop(spots: ReadonlyArray<readonly [number, number, number]>, c: Ctx): void {
    this.needsDrop = false
    this.dropTo = spots.map(s => [s[0], s[1], s[2]] as [number, number, number])
    const fx = -Math.sin(c.yaw)
    const fz = -Math.cos(c.yaw)
    let cx = c.x + fx * 6
    let cz = c.z + fz * 6
    if (this.dropTo.length) {
      cx = cz = 0
      for (const s of this.dropTo) { cx += s[0]; cz += s[2] }
      cx /= this.dropTo.length
      cz /= this.dropTo.length
    }
    // Beyond the spots, along his view, up where the pad's walls do not hide it.
    this.dropAt.x = cx + fx * DROP_BACK
    this.dropAt.y = c.y + DROP_UP
    this.dropAt.z = cz + fz * DROP_BACK
    // In from ahead-left, far and high: the crossing's own first point.
    const f = frame(c)
    const p = shipPoint(f, 0)
    this.from.x = p.x
    this.from.y = p.y
    this.from.z = p.z
    this.flight = 'in'
    this.flightT = 0
    this.ship.position.set(p.x, p.y, p.z)
    this.ship.visible = true
    this.heading = Math.atan2(-(this.dropAt.z - p.z), this.dropAt.x - p.x)
    if (!this.dropTo.length) this.ambushDue = true
  }

  /** The ambush has been revealed (the mission's part). */
  ambushDone(): void {
    this.ambushDue = false
    this.ambushSent = true
  }

  get over(): boolean {
    return this.t > CRASH_AT + CRASH_LEN + 1 && this.ambushSent
  }

  /**
   * The encore (#Event-Analysis 2026-12-07: the Fit test lost players steadily
   * through the lesson rooms; the sky's show was over in the first ten
   * seconds): as Flux walks into the Crossing hall, ~3 min in, Vex's ship
   * crosses again and another stricken drone bursts in the air, laid out from
   * where he looks then. No ambush with it. Once a mission.
   */
  encore(): void {
    if (this.encored) return
    this.encored = true
    this.shipFrame = null
    this.crashFrame = null
    this.crashed = false
    this.shipAt = this.t + ENCORE_SHIP_IN
    this.crashAt = this.shipAt + ENCORE_CRASH_AFTER
    // The opening's ship is long gone; were it not, the crossing takes it over.
    this.flight = 'gone'
  }

  /** Each play step from the landing on. */
  update(dt: number, c: Ctx): void {
    const t0 = this.t
    this.t += dt
    const t = this.t
    // The opening's ship (#223): its own flight, the drop, the park.
    if (!this.encored && t0 < SHIP_AT && t >= SHIP_AT) {
      this.needsDrop = true
      this.sfx('vexGlitch')
    }
    if (this.flight !== 'wait' && this.flight !== 'gone') this.stepFlight(dt, c)
    // Never an ambush that does not come: no drop asked for in time, they beam in.
    if (!this.ambushSent && !this.ambushDue && t >= AMBUSH_AT + 1.5) this.ambushDue = true
    if (this.encored && t0 < this.shipAt && t >= this.shipAt) {
      this.shipFrame = frame(c)
      this.ship.visible = true
      this.shipS = t - this.shipAt
      this.sfx('vexGlitch')
      // Back over the burst drones' hall: Vex laughs at him.
      if (this.encored) this.laugh()
    } else if (this.shipFrame) {
      this.shipS += this.hold(dt, c) ? 0 : dt
      const up = this.hovering && !this.hoverDone ? 1 : 0
      this.lift += Math.max(-dt / ENCORE_LIFT_S, Math.min(dt / ENCORE_LIFT_S, up - this.lift))
    }
    if (t0 < this.crashAt && t >= this.crashAt) {
      this.crashFrame = frame(c)
      this.drone.root.visible = true
      this.sfx('alert')
    }
    if (this.shipFrame) this.stepShip(this.shipS)
    // Hanging there, the ship casts Vex below it, mocking Flux.
    const show = this.encored && this.shipFrame ? this.lift * this.lift * (3 - 2 * this.lift) : 0
    if (show > 0.01 && !this.holo) this.holo = new VexHologram(this.scene)
    this.holo?.step(dt, this.ship, show, c.x, c.y, c.z)
    if (this.crashFrame && !this.crashed) this.stepCrash(t - this.crashAt)
  }

  /** The opening's ship, a step of its flight. */
  private stepFlight(dt: number, c: Ctx): void {
    const f0 = this.flight
    this.flightT += dt
    const ft = this.flightT
    const sh = this.ship.position
    const px = sh.x
    const pz = sh.z
    const ease = (u: number): number => u * u * (3 - 2 * u)
    if (f0 === 'in') {
      // A fast sweep that slows into its spot.
      const u = Math.min(1, ft / SHIP_ARRIVE)
      const k = 1 - (1 - u) * (1 - u)
      sh.set(
        this.from.x + (this.dropAt.x - this.from.x) * k,
        this.from.y + (this.dropAt.y - this.from.y) * k + Math.sin(u * Math.PI) * 1.2,
        this.from.z + (this.dropAt.z - this.from.z) * k
      )
      if (u >= 1) this.startDrop()
    } else if (f0 === 'hold') {
      const bob = Math.sin(ft * 1.6) * 0.4
      sh.set(this.dropAt.x, this.dropAt.y + bob, this.dropAt.z)
      this.stepDrop()
      if (ft >= DROP_LEN + DROP_HOLD) {
        if (this.park) {
          this.flight = 'transit'
          this.flightT = 0
          this.from.x = sh.x
          this.from.y = sh.y
          this.from.z = sh.z
        }
      }
    } else if (f0 === 'transit' && this.park) {
      const u = Math.min(1, ft / SHIP_TRANSIT)
      const k = ease(u)
      sh.set(
        this.from.x + (this.park.x - this.from.x) * k,
        this.from.y + (this.park.y - this.from.y) * k + Math.sin(u * Math.PI) * 2,
        this.from.z + (this.park.z - this.from.z) * k
      )
      if (u >= 1) {
        this.flight = 'park'
        this.flightT = 0
      }
    } else if (f0 === 'park' && this.park) {
      // Parked: a slow bob and sway, its skull turning to watch him.
      sh.set(this.park.x + Math.sin(ft * 0.7) * 0.8, this.park.y + Math.sin(ft * 1.6) * 0.5, this.park.z + Math.cos(ft * 0.6) * 0.6)
      if (c.leave) {
        this.flight = 'leave'
        this.flightT = 0
        // Off and away from him, climbing: the way it came is his way on.
        const dx = sh.x - c.x
        const dz = sh.z - c.z
        const L = Math.hypot(dx, dz) || 1
        this.vel.x = (dx / L) * LEAVE_SPEED
        this.vel.y = LEAVE_SPEED * 0.35
        this.vel.z = (dz / L) * LEAVE_SPEED
        this.sfx('vexGlitch')
      }
    } else if (f0 === 'leave') {
      const k = Math.min(1, ft / 1.2)
      sh.set(sh.x + this.vel.x * k * dt, sh.y + this.vel.y * k * dt, sh.z + this.vel.z * k * dt)
      if (ft >= LEAVE_LEN) {
        this.flight = 'gone'
        this.ship.visible = false
        return
      }
    }
    // Nose (+x) along its way while it moves; parked or hanging, toward him.
    const vx = sh.x - px
    const vz = sh.z - pz
    const moving = Math.hypot(vx, vz) > dt * 1.5
    const want = moving && this.flight !== 'park' && this.flight !== 'hold'
      ? Math.atan2(-vz, vx)
      : Math.atan2(-(c.z - sh.z), c.x - sh.x)
    let d = want - this.heading
    while (d > Math.PI) d -= Math.PI * 2
    while (d < -Math.PI) d += Math.PI * 2
    this.heading += d * Math.min(1, dt * 2.5)
    this.ship.rotation.set(0, this.heading, Math.sin(this.t * 1.3) * 0.05 - Math.max(-0.25, Math.min(0.25, d * 0.3)))
    // The engines' wake, behind it.
    if (moving && Math.random() < 0.7) {
      const nx = Math.cos(this.heading)
      const nz = -Math.sin(this.heading)
      this.fx.emit({ x: sh.x - nx * 6, y: sh.y - 0.9, z: sh.z - nz * 6, vx: -nx * 3, vy: 0.2, vz: -nz * 3, color: '#ff7a3a', size: 1.1, sizeEnd: 0.2, life: 0.5 })
    }
  }

  /** At its spot: the belly opens and the drones go. */
  private startDrop(): void {
    this.flight = 'hold'
    this.flightT = 0
    const sh = this.ship.position
    this.dropFrom.x = sh.x
    this.dropFrom.y = sh.y - 2.1 * SHIP_SCALE
    this.dropFrom.z = sh.z
    for (let k = 0; k < this.drops.length; k++) this.drops[k]!.root.visible = k < this.dropTo.length
    this.fx.flash(this.dropFrom.x, this.dropFrom.y, this.dropFrom.z, '#ff2a40', 3, 0.3)
    this.sfx('alert')
  }

  /** The dropped drones, out of the belly and down to their spots. */
  private stepDrop(): void {
    const u = Math.min(1, this.flightT / DROP_LEN)
    if (this.ambushSent) return
    const k = 1 - (1 - u) * (1 - u)
    for (let n = 0; n < this.dropTo.length; n++) {
      const r = this.drops[n]!.root
      const [tx, ty, tz] = this.dropTo[n]!
      // Fanned out of the belly, a little arc over the pad's wall.
      const lag = Math.max(0, Math.min(1, k * 1.15 - n * 0.05))
      r.position.set(
        this.dropFrom.x + (tx - this.dropFrom.x) * lag,
        this.dropFrom.y + (ty - this.dropFrom.y) * lag + Math.sin(lag * Math.PI) * 1.5,
        this.dropFrom.z + (tz - this.dropFrom.z) * lag
      )
      r.rotation.set(0, Math.atan2(tx - this.dropFrom.x, tz - this.dropFrom.z), 0)
      if (Math.random() < 0.35) this.fx.emit({ x: r.position.x, y: r.position.y + 0.2, z: r.position.z, vx: 0, vy: 0.4, vz: 0, color: '#ff6a6a', size: 0.35, sizeEnd: 0.05, life: 0.35 })
    }
    if (u >= 1) {
      // Landed where the real ones stand: they take over.
      for (const d of this.drops) d.root.visible = false
      this.ambushDue = true
    }
  }

  /** The encore's ship holds still this step: it has reached its spot over
   *  the fight and the room is not clear, or Flux has not seen it yet (up to
   *  ENCORE_LINGER), or he saw it under ENCORE_SEEN_HOLD ago. */
  private hold(dt: number, c: Ctx): boolean {
    if (!this.encored || this.hoverDone) return false
    if (!this.hovering) {
      if (this.shipS + dt < ENCORE_HOVER_U * SHIP_LEN) return false
      this.hovering = true
    }
    this.hoverT += dt
    if (c.cleared && this.clearT < 0) this.clearT = this.hoverT
    if (this.clearT >= 0 && this.seenT < 0) {
      const p = this.ship.position
      if (c.inView?.(p.x, p.y, p.z)) this.seenT = this.hoverT
    }
    const go = this.hoverT >= ENCORE_HOVER_MAX ||
      (this.clearT >= 0 && this.hoverT - this.clearT >= ENCORE_LINGER) ||
      (this.seenT >= 0 && this.hoverT - this.seenT >= ENCORE_SEEN_HOLD)
    if (go) this.hoverDone = true
    return !go
  }

  private stepShip(s: number): void {
    const f = this.shipFrame!
    const u = s / SHIP_LEN
    if (u >= 1) {
      this.ship.visible = false
      this.shipFrame = null
      return
    }
    const [, , , fx, fz, rx, rz] = f as [number, number, number, number, number, number, number]
    const { x, y, z } = shipPoint(f, s)
    // Climbed and nearer while it hangs there (eased).
    const k = this.lift * this.lift * (3 - 2 * this.lift)
    // Hanging over the fight: a slow bob and sway, so it reads as alive.
    const h = this.hovering && !this.hoverDone ? this.hoverT : 0
    const bob = Math.sin(h * 1.6) * 0.6
    const sway = Math.sin(h * 0.7) * 1.2
    this.ship.position.set(x + rx * sway - fx * ENCORE_LIFT_IN * k, y + bob + ENCORE_LIFT_UP * k, z + rz * sway - fz * ENCORE_LIFT_IN * k)
    // Nose (+x) along its way (the view's right), a slow bank.
    this.ship.rotation.set(0, Math.atan2(-rz, rx), Math.sin((s + h) * 1.3) * 0.05)
    // The engines' wake.
    if (Math.random() < 0.7) {
      const bx = x - rx * 6
      const bz = z - rz * 6
      this.fx.emit({ x: bx, y: y - 0.9, z: bz, vx: -rx * 3, vy: 0.2, vz: -rz * 3, color: '#ff7a3a', size: 1.1, sizeEnd: 0.2, life: 0.5 })
    }
  }

  private stepCrash(s: number): void {
    const f = this.crashFrame!
    const u = Math.min(1, s / CRASH_LEN)
    const { x, y, z } = crashPoint(f, s)
    const r = this.drone.root
    r.position.set(x, y, z)
    r.rotation.set(Math.sin(s * 5) * 0.6, s * 9, 0.5 + u * 0.6)
    // Smoke and sparks behind it.
    this.fx.emit({ x, y, z, vx: 0, vy: 0.6, vz: 0, color: '#3a3d46', size: 0.9, sizeEnd: 2.2, life: 1.4 })
    if (Math.random() < 0.5) this.fx.sparks(x, y, z, '#ffb050', 2, 3, 0.16)
    if (u < 1) return
    // It bursts in the air, in sight: a flash, a fireball, sparks, smoke.
    this.crashed = true
    r.visible = false
    this.fx.flash(x, y, z, '#ffb050', 7, 0.35)
    this.fx.orbBurst(x, y, z, '#ff7a2a', 2.6)
    this.fx.sparks(x, y, z, '#ffd27a', 28, 11, 0.3)
    for (let k = 0; k < 12; k++) {
      this.fx.emit({ x: x + (Math.random() - 0.5) * 3, y: y + (Math.random() - 0.5) * 2, z: z + (Math.random() - 0.5) * 3, vx: 0, vy: 0.8 + Math.random(), vz: 0, color: '#2e3038', size: 2, sizeEnd: 4.5, life: 2.6 })
    }
    this.sfx('explode', x, z)
  }

  dispose(): void {
    this.ship.removeFromParent()
    this.holo?.dispose()
    this.holo = null
    this.drone.root.removeFromParent()
    for (const d of this.drops) {
      d.root.removeFromParent()
      d.mesh.geometry.dispose()
      d.material.dispose()
      d.glowMaterial.dispose()
    }
    for (const j of this.junk) j.dispose()
    this.drone.mesh.geometry.dispose()
    this.drone.material.dispose()
    this.drone.glowMaterial.dispose()
  }
}

type P3 = { x: number; y: number; z: number }

/** The ship, `s` seconds into its crossing of `f` (`frame`). */
export const shipPoint = (f: number[], s: number): P3 => {
  const [ox, oy, oz, fx, fz, rx, rz] = f as [number, number, number, number, number, number, number]
  const u = s / SHIP_LEN
  const side = (u - SHIP_FROM) * SHIP_W
  return { x: ox + fx * SHIP_D + rx * side, y: oy + SHIP_H + Math.sin(u * Math.PI) * 1.5, z: oz + fz * SHIP_D + rz * side }
}

/** The falling drone, `s` seconds into its dive (it bursts at CRASH_LEN). */
export const crashPoint = (f: number[], s: number): P3 => {
  const [ox, oy, oz, fx, fz, rx, rz] = f as [number, number, number, number, number, number, number]
  const u = Math.min(1, s / CRASH_LEN)
  // From up-left far ahead, corkscrewing down towards the pad.
  const side = -14 + u * 16
  const d = CRASH_D0 + (CRASH_D1 - CRASH_D0) * u
  return {
    x: ox + fx * d + rx * side + Math.cos(s * 7) * 1.2 * (1 - u),
    y: oy + CRASH_H0 + (CRASH_H1 - CRASH_H0) * u * u,
    z: oz + fz * d + rz * side + Math.sin(s * 7) * 1.2 * (1 - u)
  }
}

/** [eye x, y, z, forward x, z, right x, z] from where Flux looks (yaw 0 faces −z). */
export const frame = (c: Ctx): number[] => {
  const fx = -Math.sin(c.yaw)
  const fz = -Math.cos(c.yaw)
  return [c.x, c.y, c.z, fx, fz, -fz, fx]
}
