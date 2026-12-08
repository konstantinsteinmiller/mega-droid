import { BufferGeometry, Group, Mesh, type Material, type Scene } from 'three'
import { ell, rbox, rcyl, sph, paint, xform, staticProp, type V3, type Rig } from '../models/kit'
import { toonVC, glowVC } from '../models/toon'
import { buildEnemyRig } from '../models/enemies'
import type { Particles } from '../fx/particles'

/**
 * ─── The Wake-Up Call's first seconds (#Event-Analysis 2026-12-05) ──────────
 *
 * The Fit test lost players in the first half minute, before anything was at
 * stake. So the start pad comes alive the moment Flux lands:
 *
 *   SHIP_AT    Vex's ship crosses the sky in front of him, left to right, low
 *              enough to read above the pad's walls (the villain, in sight)
 *   AMBUSH_AT  the ambush: three small red Rotor Drones beam in (the mission
 *              reveals them, `Mission.revealAmbush`), one shot each
 *   CRASH_AT   a stricken drone corkscrews down out of the sky, trailing
 *              smoke, and bursts in the air above the pad's wall: the world
 *              out there is alive
 *
 * Every path is laid out from where Flux is LOOKING when it starts, so it is
 * on screen whatever he turned to. Pure scenery: nothing here is solid, hit
 * or known to the sim. Built hidden at mission build (the precompile shows
 * hidden objects, so no shader compiles mid-play); a resumed mission skips it.
 */

export const SHIP_AT = 1.2
export const AMBUSH_AT = 2.4
export const CRASH_AT = 5.5
/** The ship's crossing: how far ahead, how high over the eye, how wide (m), how long (s). */
const SHIP_D = 38
const SHIP_H = 13
const SHIP_W = 56
export const SHIP_LEN = 6.5
/** It enters this share of its crossing in, already in view (the left edge). */
const SHIP_FROM = 0.4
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

/** The ship's parts: toon (inked) and glow lists, nose along +x. Exported for
 *  the z-fighting test. */
export const vexShipParts = (): { toon: BufferGeometry[]; glow: BufferGeometry[] } => {
  const solid = (g: BufferGeometry, hex: string, p: V3, r: V3 = [0, 0, 0], s: V3 | number = 1): BufferGeometry => xform(paint(g, hex), p, r, s)
  const hull = '#2a2f45'
  const plate = '#4a1e2a'
  const red = '#c8243a'
  return {
    toon: [
      // The hull: a long dark lozenge, a red-plated spine sunk into its back.
      solid(ell(9, 2.2, 3.4, 18, 10), hull, [0, 0, 0]),
      solid(ell(5.2, 1.1, 1.6, 14, 8), plate, [-0.6, 1.55, 0]),
      // Swept wings through the hull, and the tail fins.
      solid(rbox(6.4, 0.5, 15.5, 0.2), red, [-2.4, -0.35, 0], [0, 0.32, 0]),
      solid(rbox(3.2, 3.4, 0.45, 0.15), hull, [-7.4, 1.7, 1.6], [0.3, 0, 0]),
      solid(rbox(3.2, 3.4, 0.45, 0.15), hull, [-7.4, 1.7, -1.6], [-0.3, 0, 0]),
      // The engine pods under the wings.
      ...[5.6, -5.6].map(z => solid(rcyl(1.05, 4.6, 0.2, 14), '#3a4060', [-3.3, -0.9, z], [0, 0, Math.PI / 2]))
    ],
    glow: [
      // Vex's red eye on the nose, the engines' hot rings, the wing-tip lamps.
      solid(sph(0.75, 12, 8), '#ff3048', [8.35, 0.35, 0]),
      ...[5.6, -5.6].map(z => solid(rcyl(0.8, 0.3, 0.05, 14), '#ff6a3a', [-5.8, -0.9, z], [0, 0, Math.PI / 2])),
      ...[7.8, -7.8].map(z => solid(sph(0.3, 8, 6), '#ff3048', [-4.6, -0.3, z]))
    ]
  }
}

interface Ctx {
  /** Flux: eye position and view yaw. */
  x: number
  y: number
  z: number
  yaw: number
}

export class TutorialOpening {
  private readonly ship = new Group()
  private readonly drone: Rig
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

  constructor(private readonly scene: Scene, private readonly fx: Particles, private readonly sfx: (name: string, x?: number, z?: number) => void) {
    const parts = vexShipParts()
    const g = staticProp(parts.toon, parts.glow, toonVC(), glowVC(), 0.06)
    g.traverse(o => { if (o instanceof Mesh) this.junk.push(o.geometry) })
    this.ship.add(g)
    this.ship.visible = false
    this.scene.add(this.ship)
    this.drone = buildEnemyRig('heli', { main: '#6d7486', deep: '#3b4152', accent: '#ff9a3a', eye: '#ff6a3a', metal: '#7f8ba3' })
    this.drone.root.visible = false
    this.scene.add(this.drone.root)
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
    this.crashAt = this.shipAt + (CRASH_AT - SHIP_AT)
  }

  /** Each play step from the landing on. */
  update(dt: number, c: Ctx): void {
    const t0 = this.t
    this.t += dt
    const t = this.t
    if (t0 < AMBUSH_AT && t >= AMBUSH_AT && !this.ambushSent) this.ambushDue = true
    if (t0 < this.shipAt && t >= this.shipAt) {
      this.shipFrame = frame(c)
      this.ship.visible = true
      this.sfx('vexGlitch')
    }
    if (t0 < this.crashAt && t >= this.crashAt) {
      this.crashFrame = frame(c)
      this.drone.root.visible = true
      this.sfx('alert')
    }
    if (this.shipFrame) this.stepShip(t - this.shipAt)
    if (this.crashFrame && !this.crashed) this.stepCrash(t - this.crashAt)
  }

  private stepShip(s: number): void {
    const f = this.shipFrame!
    const u = s / SHIP_LEN
    if (u >= 1) {
      this.ship.visible = false
      this.shipFrame = null
      return
    }
    const [, , , , , rx, rz] = f as [number, number, number, number, number, number, number]
    const { x, y, z } = shipPoint(f, s)
    this.ship.position.set(x, y, z)
    // Nose (+x) along its way (the view's right), a slow bank.
    this.ship.rotation.set(0, Math.atan2(-rz, rx), Math.sin(s * 1.3) * 0.05)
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
    this.drone.root.removeFromParent()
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
