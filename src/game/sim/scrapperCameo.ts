import { Group, Quaternion, type Mesh, type Object3D, type Scene } from 'three'
import { buildHoloBossRig, hasHoloRig, isHdBoss, poseBoss } from '../models/bosses'
import { dropGeometry, pose, type Rig } from '../models/kit'
import { buildCrate, type PropMesh } from '../models/props'
import { makeBlobShadow } from '../fx/markers'
import { THEMES } from '../world/themes'
import type { Particles } from '../fx/particles'
import type { PickupKind } from './world'
import { CameoGait } from './cameoGait'
import type { CameoBody } from './cameoDuel'
import { BOSS_GAIT, smoothstep } from '../models/motion'
import { BOSSES } from '../data/bosses'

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
 * It is no machine (it hits nothing, it holds no door), but Flux's shots find
 * it (`sim/cameoDuel.ts`, #249). Everything it builds it disposes.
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
  /** The room group under a point (portal culling hides it with its room);
   *  absent: the scene root. */
  propParent?(x: number, z: number): Object3D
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

const _idle = new Map<string, Quaternion>()
/** Eased into over this long (s). */
const SCRATCH_EASE = 0.22

/** Scratching its head (on top of the idle pose), `k` 0..1 of the way there.
 *  The sculpt does it with a tip of its magnet, the hammer being in the other
 *  fist: an arm pose searched on the model itself, so the tip lies on the dome
 *  and nothing goes through anything (tests/game/scrapperSculpt.test.ts). */
export const poseScratch = (rig: Rig, t: number, k = 1, sculpted = isHdBoss('scrapper') || hasHoloRig('scrapper')): void => {
  if (k < 1) for (const n in rig.bones) _idle.set(n, (_idle.get(n) ?? new Quaternion()).copy(rig.bones[n]!.quaternion))
  scratch(rig, t, sculpted)
  if (k < 1) for (const n in rig.bones) rig.bones[n]!.quaternion.slerpQuaternions(_idle.get(n)!, _q.copy(rig.bones[n]!.quaternion), k)
}
const _q = new Quaternion()

const scratch = (rig: Rig, t: number, sculpted: boolean): void => {
  if (sculpted) {
    // Away from the dome and back, never into it
    const rub = 0.5 + 0.5 * Math.sin(t * 15)
    pose(rig, 'shoulderL', -0.93 + rub * 0.13, 0.76, -1.51)
    pose(rig, 'elbowL', -2.28 + rub * 0.05, 0.46, 0)
    pose(rig, 'head', 0.06, 0.12, 0.22)
    pose(rig, 'chest', 0, 0, 0.05)
    return
  }
  pose(rig, 'shoulderR', -2.75, 0, -0.75 + Math.sin(t * 15) * 0.1)
  pose(rig, 'elbowR', -1.6 + Math.sin(t * 15 + 1) * 0.15, 0, 0)
  pose(rig, 'head', 0.08, 0, -0.28)
  pose(rig, 'chest', 0, 0, -0.06)
}

export class ScrapperCameo {
  readonly rig: Rig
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
  /** Its legs: they shuffle round as it turns to Flux (`CameoGait`). */
  private readonly gait = new CameoGait(BOSS_GAIT.scrapper!, BOSSES.scrapper.speed, 1)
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
    // (The light sculpt on every device: `cameosReady`)
    this.rig = buildHoloBossRig('scrapper')
    this.root.add(this.rig.root)
    const [bx, bz] = this.layout.boss
    this.root.position.set(bx, 0, bz)
    this.yaw = this.layout.face
    this.root.rotation.y = this.yaw
    this.gait.place(bx, bz, this.yaw)
    this.shade = makeBlobShadow(1.4)
    this.shade.position.set(bx, 0.02, bz)
    // In the hall's own room group, not the scene root: it stood there from
    // the start and was drawn from the first room on, through the walls
    // (PERF-LEDGER 2026-12-17). Built with the sector all the same, so its
    // programs link behind the loader.
    const parent = h.propParent?.(bx, bz) ?? h.scene
    parent.add(this.root, this.shade)
    for (const [x, z] of this.layout.crates) {
      const p = buildCrate(THEMES.scrapyard)
      p.root.position.set(x, 0, z)
      p.root.rotation.y = this.yaw
      parent.add(p.root)
      this.crates.push({ p, x, z, broken: false })
    }
    poseBoss(this.rig, 'scrapper', 0, 'idle', 0, this.gait.m)
  }

  /** Flux is in the room: the moment begins. */
  start(): void {
    this.started = true
  }

  /** Struck: it lights up (it fades in `update`). */
  private flash = 0
  private glow(dt: number): void {
    if (this.flash <= 0) return
    this.flash = Math.max(0, this.flash - dt * 8)
    this.rig.material.emissive.setScalar(this.flash * 0.5)
  }

  /** What a shot finds (`CameoDuel`); null once it is gone. */
  get body(): CameoBody | null {
    if (this.done) return null
    const p = this.root.position
    const b = this.found
    b.x = p.x
    b.y = p.y
    b.z = p.z
    return b
  }

  private readonly found = {
    boss: 'scrapper', x: 0, y: 0, z: 0,
    struck: () => { this.flash = 1 },
    fall: (apart: (model: Object3D) => void) => {
      if (this.done) return
      for (let n = 0; n < this.crates.length; n++) this.smash(n)
      apart(this.root)
      this.dispose()
    }
  }

  /** Where it comes down, past the wall. */
  get landing(): readonly [number, number] {
    return this.to
  }

  /** One step; `px`, `pz` where Flux is. Before `start`, it stands by its crates. */
  update(dt: number, px: number, pz: number): void {
    if (this.done) return
    this.glow(dt)
    if (!this.started) {
      this.idleT += dt
      this.gait.step(this.root.position.x, this.root.position.z, this.yaw, dt)
      poseBoss(this.rig, 'scrapper', this.idleT, 'idle', 0, this.gait.m)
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
      this.gait.step(r.position.x, r.position.z, this.yaw, dt)
      if (left) poseBoss(this.rig, 'scrapper', t, u < 0.55 ? 'tele' : 'attack', u < 0.55 ? u / 0.55 : (u - 0.55) / 0.45, this.gait.m)
      else poseBoss(this.rig, 'scrapper', t, 'idle', 0, this.gait.m)
      if (n < CAMEO_CRATES && at(n * CAMEO_SMASH_EVERY + CAMEO_SMASH_EVERY * 0.6)) this.smash(n)
    } else if (t < leapAt) {
      // He turns to Flux, and scratches his head.
      const want = Math.atan2(px - r.position.x, pz - r.position.z)
      let d = want - this.yaw
      while (d > Math.PI) d -= Math.PI * 2
      while (d < -Math.PI) d += Math.PI * 2
      this.yaw += d * Math.min(1, dt * 7)
      r.rotation.y = this.yaw
      this.gait.step(r.position.x, r.position.z, this.yaw, dt)
      poseBoss(this.rig, 'scrapper', t, 'idle', 0, this.gait.m)
      if (t - look > 0.3) poseScratch(this.rig, t, smoothstep(0, SCRATCH_EASE, t - look - 0.3))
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
        this.gait.step(r.position.x, r.position.z, this.yaw, dt)
        poseBoss(this.rig, 'scrapper', t, 'tele', s / CAMEO_CROUCH, this.gait.m)
      } else {
        if (!this.leapt) {
          this.leapt = true
          this.h.sfx('stomp', bx, bz)
          this.h.shake(0.3)
          this.h.fx.riseRing(bx, 0.1, bz, '#ffc21a', 1.6, 24)
          this.shade.visible = false
        }
        const u = Math.min(1, (s - CAMEO_CROUCH) / CAMEO_LEAP)
        this.gait.air(1, dt)
        poseBoss(this.rig, 'scrapper', t, 'air', 1, this.gait.m)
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
    dropGeometry(this.rig.root)
    this.rig.material.dispose()
    this.rig.glowMaterial.dispose()
    for (const c of this.crates) {
      c.p.root.removeFromParent()
      c.p.root.traverse(o => { if ((o as Mesh).isMesh) (o as Mesh).geometry.dispose() })
    }
  }
}
