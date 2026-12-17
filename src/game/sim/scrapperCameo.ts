import { Group, type Mesh, type Scene } from 'three'
import { buildBossRig, poseBoss } from '../models/bosses'
import { pose, type Rig } from '../models/kit'
import { buildCrate, type PropMesh } from '../models/props'
import { makeBlobShadow } from '../fx/markers'
import { THEMES } from '../world/themes'
import type { Particles } from '../fx/particles'
import type { PickupKind } from './world'

/**
 * ─── #224: the Scrapper in the Shield hall ──────────────────────────────────
 *
 * The third room of the walk is where the stalker stops hiding. The Scrapper
 * stands in it from the start, like any machine of the level, by the room's
 * way out, before a stack of supply crates. The moment Flux is in, it smashes
 * them open one a swing: 40 bolts between them, a health capsule and a power
 * capsule. Two seconds after Flux came in it turns round, looks at him for a
 * second and a half, scratching its head — Atlas: "It knows we're here." —
 * then leaps up over the wall by the way out and comes down out of sight in
 * the next room, where it is gone the moment it lands (a thud through the
 * wall). A hook, to pull the player on through the level (owner, 2026-12-16).
 *
 * Pure scenery: it is no machine (nothing hits it, it hits nothing, it holds
 * no door), so it cannot be fought here. Everything it builds it disposes.
 */

/** The beats (s from Flux's first step in): the crates broken one by one,
 *  the turn and the look, the crouch and the leap. */
export const CAMEO_SMASH_EVERY = 0.62
export const CAMEO_CRATES = 3
export const CAMEO_LOOK_AT = 2
export const CAMEO_LOOK_FOR = 1.5
export const CAMEO_CROUCH = 0.3
export const CAMEO_LEAP = 1.1
/** Its leap's top at least this far over the wall's top (m), and its feet at
 *  least CLEAR over every wall it passes. */
const LEAP_OVER = 2.6
const CLEAR = 0.8
/** It stands this far in from the way out and this far to its side (m). */
const IN = 3.4
const SIDE = 2.8
/** The crates: this far from it (m), in a fan before it. */
const CRATE_R = 1.75
/** What the crates spill, crate by crate: bolt pickups (CAMEO_BOLT_V each,
 *  40 bolts in all), and the capsules. */
export const CAMEO_BOLT_V = 5
export const CAMEO_DROPS: ReadonlyArray<{ bolts: number; also?: PickupKind }> = [{ bolts: 3, also: 'hp' }, { bolts: 3 }, { bolts: 2, also: 'we' }]

export interface CameoHost {
  readonly scene: Scene
  readonly fx: Particles
  sfx(name: string, x?: number, z?: number): void
  shake(amount: number): void
  say(line: 'warn.stalk'): void
  spawnPickup(kind: PickupKind, value: number, x: number, y: number, z: number): void
}

/** Its spot and the crates' (pure, tests): `exit` the way out's mouth,
 *  `nx, nz` the unit way INTO the room from it, (`cx`, `cz`) the room's
 *  middle. It stands to the side of the way out farther from the middle.
 *  `aim`: where, past the wall, it means to come down (its caller picks the
 *  nearest hidden floor in the next room). */
export const cameoLayout = (exit: [number, number], nx: number, nz: number, cx: number, cz: number) => {
  let sx = -nz
  let sz = nx
  const ax = exit[0] + nx * IN
  const az = exit[1] + nz * IN
  // The side away from the room's middle: out of the walk from door to door.
  if ((ax + sx * SIDE - cx) ** 2 + (az + sz * SIDE - cz) ** 2 < (ax - sx * SIDE - cx) ** 2 + (az - sz * SIDE - cz) ** 2) {
    sx = -sx
    sz = -sz
  }
  const bx = ax + sx * SIDE
  const bz = az + sz * SIDE
  // It faces the corner (toward the wall and its side); the crates fan out before it.
  const fx = sx * 0.6 - nx * 0.8
  const fz = sz * 0.6 - nz * 0.8
  const fl = Math.hypot(fx, fz) || 1
  const face = Math.atan2(fx / fl, fz / fl)
  const crates: Array<[number, number]> = [-0.7, 0, 0.7].map(a => [bx + Math.sin(face + a) * CRATE_R, bz + Math.cos(face + a) * CRATE_R])
  // The leap: over the wall on its side of the way out, well beyond it.
  const aim: [number, number] = [bx - nx * (IN + 7), bz - nz * (IN + 7)]
  return { boss: [bx, bz] as [number, number], face, crates, aim }
}

/** Its leap's top (m): LEAP_OVER over the walls, and high enough that its
 *  feet clear every wall cell under the arc (`solid`) by CLEAR. */
export const leapTop = (from: [number, number], to: [number, number], wallH: number, solid: (x: number, z: number) => boolean): number => {
  let top = wallH + LEAP_OVER
  for (let k = 1; k < 64; k++) {
    const u = k / 64
    if (solid(from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u)) top = Math.max(top, (wallH + CLEAR) / (4 * u * (1 - u)))
  }
  return top
}

/** Its free hand scratching its head (on top of the idle pose). */
export const poseScratch = (rig: Rig, t: number): void => {
  pose(rig, 'shoulderR', -2.75, 0, -0.75 + Math.sin(t * 15) * 0.1)
  pose(rig, 'elbowR', -1.6 + Math.sin(t * 15 + 1) * 0.15, 0, 0)
  pose(rig, 'head', 0.08, 0, -0.28)
  pose(rig, 'chest', 0, 0, -0.06)
}

export class ScrapperCameo {
  private readonly rig: Rig
  private readonly root = new Group()
  private readonly shade: Mesh
  private readonly crates: Array<{ p: PropMesh; x: number; z: number; broken: boolean }> = []
  private readonly layout: ReturnType<typeof cameoLayout>
  private readonly to: [number, number]
  private readonly top: number
  private t = 0
  private idleT = 0
  private yaw: number
  private said = false
  private leapt = false
  /** Flux is in: the crates go (`start`). */
  started = false
  /** It has left (and its pieces are gone). */
  done = false

  /** `land`: the floor past the wall it comes down on, for an aim;
   *  `solid`: the walls its arc must clear. */
  constructor(
    private readonly h: CameoHost,
    exit: [number, number], nx: number, nz: number, cx: number, cz: number,
    land: (x: number, z: number) => [number, number],
    solid: (x: number, z: number) => boolean,
    wallH: number
  ) {
    this.layout = cameoLayout(exit, nx, nz, cx, cz)
    this.to = land(this.layout.aim[0], this.layout.aim[1])
    this.top = leapTop(this.layout.boss, this.to, wallH, solid)
    this.rig = buildBossRig('scrapper')
    this.root.add(this.rig.root)
    const [bx, bz] = this.layout.boss
    this.root.position.set(bx, 0, bz)
    this.yaw = this.layout.face
    this.root.rotation.y = this.yaw
    this.shade = makeBlobShadow(1.4)
    this.shade.position.set(bx, 0.02, bz)
    h.scene.add(this.root, this.shade)
    for (const [x, z] of this.layout.crates) {
      const p = buildCrate(THEMES.scrapyard)
      p.root.position.set(x, 0, z)
      p.root.rotation.y = this.yaw
      h.scene.add(p.root)
      this.crates.push({ p, x, z, broken: false })
    }
    poseBoss(this.rig, 'scrapper', 0, 'idle', 0)
  }

  /** Flux is in the room: the moment begins. */
  start(): void {
    this.started = true
  }

  /** Where it comes down, past the wall. */
  get landing(): readonly [number, number] {
    return this.to
  }

  /** One step; `px`, `pz` where Flux is. Before `start`, it stands by its crates. */
  update(dt: number, px: number, pz: number): void {
    if (this.done) return
    if (!this.started) {
      this.idleT += dt
      poseBoss(this.rig, 'scrapper', this.idleT, 'idle', 0)
      return
    }
    const t0 = this.t
    this.t += dt
    const t = this.t
    const at = (s: number) => t0 < s && t >= s
    const r = this.root
    const look = CAMEO_LOOK_AT
    const leapAt = look + CAMEO_LOOK_FOR
    if (t < look) {
      // Smashing the crates, one a swing.
      const u = (t % CAMEO_SMASH_EVERY) / CAMEO_SMASH_EVERY
      const n = Math.floor(t / CAMEO_SMASH_EVERY)
      const left = this.crates.some(c => !c.broken)
      if (left) poseBoss(this.rig, 'scrapper', t, u < 0.55 ? 'tele' : 'attack', u < 0.55 ? u / 0.55 : (u - 0.55) / 0.45)
      else poseBoss(this.rig, 'scrapper', t, 'idle', 0)
      if (n < CAMEO_CRATES && at(n * CAMEO_SMASH_EVERY + CAMEO_SMASH_EVERY * 0.6)) this.smash(n)
    } else if (t < leapAt) {
      // He turns to Flux, and scratches his head.
      const want = Math.atan2(px - r.position.x, pz - r.position.z)
      let d = want - this.yaw
      while (d > Math.PI) d -= Math.PI * 2
      while (d < -Math.PI) d += Math.PI * 2
      this.yaw += d * Math.min(1, dt * 7)
      r.rotation.y = this.yaw
      poseBoss(this.rig, 'scrapper', t, 'idle', 0)
      if (t - look > 0.3) poseScratch(this.rig, t)
      if (!this.said && t - look > 0.25) {
        this.said = true
        this.h.say('warn.stalk')
      }
    } else {
      // The crouch, then up and over the wall by the way out.
      const [bx, bz] = this.layout.boss
      const [tx, tz] = this.to
      const want = Math.atan2(tx - bx, tz - bz)
      let d = want - this.yaw
      while (d > Math.PI) d -= Math.PI * 2
      while (d < -Math.PI) d += Math.PI * 2
      this.yaw += d * Math.min(1, dt * 10)
      r.rotation.y = this.yaw
      const s = t - leapAt
      if (s < CAMEO_CROUCH) {
        poseBoss(this.rig, 'scrapper', t, 'tele', s / CAMEO_CROUCH)
      } else {
        if (!this.leapt) {
          this.leapt = true
          this.h.sfx('stomp', bx, bz)
          this.h.shake(0.3)
          this.h.fx.riseRing(bx, 0.1, bz, '#ffc21a', 1.6, 24)
          this.shade.visible = false
        }
        const u = Math.min(1, (s - CAMEO_CROUCH) / CAMEO_LEAP)
        poseBoss(this.rig, 'scrapper', t, 'air', 0)
        // Up over the wall and down past it, out of sight; gone as it lands.
        r.position.set(bx + (tx - bx) * u, this.top * 4 * u * (1 - u), bz + (tz - bz) * u)
        if (u >= 1) this.land()
      }
    }
  }

  private smash(n: number): void {
    const c = this.crates[n]
    if (!c || c.broken) return
    c.broken = true
    c.p.root.visible = false
    const h = this.h
    h.fx.sparks(c.x, 0.7, c.z, '#ffd27a', 18, 7, 0.2)
    h.fx.orbBurst(c.x, 0.6, c.z, '#c68a3e', 1)
    for (let k = 0; k < 8; k++) h.fx.emit({ x: c.x, y: 0.6, z: c.z, vx: (Math.random() - 0.5) * 5, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.5) * 5, color: '#8a5b3a', size: 0.28, sizeEnd: 0.1, life: 0.9, gravity: 9 })
    h.sfx('hitHeavy', c.x, c.z)
    h.shake(0.2)
    const d = CAMEO_DROPS[n]
    if (!d) return
    for (let k = 0; k < d.bolts; k++) h.spawnPickup('bolt', CAMEO_BOLT_V, c.x, 0.6, c.z)
    if (d.also) h.spawnPickup(d.also, 0, c.x, 0.6, c.z)
  }

  /** Down behind the walls: a thud Flux hears through them, and it is gone. */
  private land(): void {
    const [x, z] = this.to
    this.h.sfx('stomp', x, z)
    this.h.shake(0.35)
    this.dispose()
  }

  dispose(): void {
    if (this.done) return
    this.done = true
    this.root.removeFromParent()
    this.shade.removeFromParent()
    this.shade.geometry.dispose()
    this.rig.root.traverse(o => { if ((o as Mesh).isMesh) (o as Mesh).geometry.dispose() })
    this.rig.material.dispose()
    this.rig.glowMaterial.dispose()
    for (const c of this.crates) {
      c.p.root.removeFromParent()
      c.p.root.traverse(o => { if ((o as Mesh).isMesh) (o as Mesh).geometry.dispose() })
    }
  }
}
