import {
  AdditiveBlending, BoxGeometry, BufferAttribute, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial,
  Quaternion, RingGeometry, SphereGeometry, Vector3, type BufferGeometry, type Object3D
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { FloorTell } from './floorTell'
import { buildHero, buildViewmodel, animateHeroIdle, animateHeroWalk, animateHeroHop, heroFeet, HERO_MUZZLE_X, HERO_MUZZLE_Y, type HeroColors } from '../models/hero'
import { buildEnemyRig, poseHeli, poseTrooper, poseHopper } from '../models/enemies'
import { pose, poseToward, nudge, atDetail, type Rig } from '../models/kit'
import { newMotion, cycleLen, swingA, HERO_GAIT, TAU } from '../models/motion'
import { buildChargedShot, type ChargedShotFx } from './chargedShot'
import { buildBarrier, type BarrierFx } from '../models/barrier'
import type { TrainId } from '../sim/training'
import { dashPose } from '../models/dash'
import { fluxSculpt } from '../models/figureRigs'
import type { WeaponId } from '../data/weapons'
import { buildChest, buildCrate, type PropMesh } from '../models/props'
import { THEMES, type Theme } from '../world/themes'

/** What a hologram shows: a lesson's move, or the crate and the chest rooms'
 *  (shoot the crate with a charge, shoot the chest open), or the Blaze
 *  practice wall's wall-kick (`world/climbFeature.ts`). */
export type HoloId = TrainId | 'crate' | 'chest' | 'kick'

/**
 * ─── Lesson holograms: show, don't tell ──────────────────────────────────────
 *
 * Playtests: players skipped the lesson cards' text, and the first-person
 * demo (the game taking the controls once) was over before they understood
 * it. So each lesson room has a see-through cyan Flux that does the move on a
 * loop, in third person, with the machine it is done to as a hologram too
 * where the move needs one: the charged shot popping a rotor drone, the
 * shield raised as a Trooper's shot lands and flies back to blow the
 * Trooper apart, the slide out from under a
 * Stomper's leap, the walk off a ledge that leaps a gap by itself, the Repair
 * Gel, a copied weapon. The input it uses is pinned above it and lit in
 * step with the loop (`holoGlyphAt`, the HUD's `HoloGlyph`).
 *
 * The timeline is pure (`holoGlyphAt`, `HOLO_LOOP`): tests pin that every
 * loop presses its input once, at the moment the move happens. The rendering
 * class only reads it.
 */

/** What the hologram presses: the HUD shows that input's glyph above it. */
export type HoloAct = '' | 'fire' | 'block' | 'slide' | 'tank' | 'move' | 'weapon'
export interface HoloGlyph { act: HoloAct; down: boolean }

/** Each lesson's loop (s). */
export const HOLO_LOOP: Readonly<Record<HoloId, number>> = { charge: 4.2, block: 4.2, slide: 4.2, gap: 4.6, gel: 3.6, weapon: 3.6, crate: 4.6, chest: 3.8, kick: 4.2 }

/** The moment each loop's input is down: [from, to) in loop seconds. */
export const HOLO_PRESS: Readonly<Record<HoloId, readonly [number, number]>> = {
  charge: [0.6, 1.9], block: [1.5, 2.4], slide: [0.95, 1.2], gap: [0.3, 2.3], gel: [1, 1.2], weapon: [0.3, 0.8], crate: [0.6, 1.9], chest: [0.55, 0.7], kick: [0.8, 1.0]
}
const ACT: Readonly<Record<HoloId, HoloAct>> = { charge: 'fire', block: 'block', slide: 'slide', gap: 'move', gel: 'tank', weapon: 'weapon', crate: 'fire', chest: 'fire', kick: 'slide' }

/** The last part of a loop fades out and back in, so the reset never snaps. */
export const HOLO_RESET = 0.45

/** The glyph at loop time `u` (0 ≤ u < HOLO_LOOP[id]). */
export const holoGlyphAt = (id: HoloId, u: number): HoloGlyph => {
  const [a, b] = HOLO_PRESS[id]
  return { act: ACT[id], down: u >= a && u < b }
}

/** What has been done this mission, as far as the holograms care. */
export interface HoloProgress {
  crateBroken: boolean
  chestOpen: boolean
  /** Lessons completed this mission (not the profile's old ticks). */
  learned: ReadonlySet<HoloId>
  /** A perfect block made in the room that teaches it. */
  perfect?: boolean
}

/** A hologram folds away once its move has been done this mission (the
 *  crate broken by the charge, the chest shot open, the gap leapt, the gel
 *  drunk…, a perfect block made in its own room): a loop still playing after
 *  its lesson only stood in the player's view (playtest 2026-12-25). */
export const holoRetired = (id: HoloId, p: HoloProgress): boolean =>
  id === 'block' ? !!p.perfect : id === 'crate' ? p.crateBroken : id === 'chest' ? p.chestOpen : p.learned.has(id)

/** Around the camera nothing of a hologram is drawn (m): gone at HOLO_GONE from
 *  the nearest of its bodies, whole again at HOLO_FULL. It is added light, and
 *  whoever walked into one saw only cyan, or only red (playtest 2026-12-25). */
export const HOLO_GONE = 2.6
export const HOLO_FULL = 4
export const holoNearAlpha = (d: number): number => smooth((d - HOLO_GONE) / (HOLO_FULL - HOLO_GONE))

/** The loop's own fade (0..1): out over the last HOLO_RESET, in over the first. */
export const holoLoopAlpha = (id: HoloId, u: number): number => {
  const L = HOLO_LOOP[id]
  if (u > L - HOLO_RESET) return Math.max(0, (L - u) / HOLO_RESET)
  if (u < HOLO_RESET * 0.5) return u / (HOLO_RESET * 0.5)
  return 1
}

/** The hologram's light: cyan, see-through, additive; per hologram, so it fades on its own. */
const holoMaterial = (color = '#5fe8ff'): MeshBasicMaterial =>
  new MeshBasicMaterial({ color: new Color(color), transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })

/** (Event-Analysis 2.1.3) Who is who at a glance: Flux in cyan with a cyan
 *  ring at his feet, the machine he fights in warning red with a red ring and
 *  a red chevron over its head. The key Flux presses rides over his own head
 *  (`LessonGlyph`). */
export const HOLO_FOE_COLOR = '#ff5a4a'
/** The ghosts' kit detail (`atDetail`). */
export const HOLO_DETAIL = 0.4
export const HOLO_FLUX_COLOR = '#5fe8ff'
/** The feet rings' radius (m), their lift off the floor (m: clear of it, no
 *  coplanar faces), and the chevron's height over the machine's root (m). */
export const HOLO_FEET_R = 0.62
export const HOLO_FEET_Y = 0.05
const HOLO_CHEVRON_Y: Readonly<Record<string, number>> = { heli: 0.95, trooper: 2.55, hopper: 2.25 }

/** A rig drawn in the hologram's light (every mesh one material, no outline). */
const holoRig = (rig: Rig, mat: MeshBasicMaterial): Rig => {
  rig.root.traverse((o) => {
    const m = o as Mesh
    if (m.isMesh) m.material = mat
  })
  if (rig.outline) rig.outline.visible = false
  return rig
}

/** A ring of light: three arcs, as a friendly mark's are drawn (`floorTell.ts`), round at any size. */
const lightRing = (inner: number, outer: number): BufferGeometry =>
  mergeGeometries([0, 1, 2].map(k => new RingGeometry(inner, outer, 32, 1, (k + 0.09) * TAU / 3, 0.82 * TAU / 3)))!

/** A thin ring flat over the floor, under an actor's feet. */
const feetRing = (mat: MeshBasicMaterial): Mesh => {
  const m = new Mesh(lightRing(HOLO_FEET_R * 0.86, HOLO_FEET_R), mat)
  m.rotation.x = -Math.PI / 2
  m.position.y = HOLO_FEET_Y
  return m
}

const smooth = (k: number): number => {
  const c = Math.min(1, Math.max(0, k))
  return c * c * (3 - 2 * c)
}
const span = (u: number, a: number, b: number): number => Math.min(1, Math.max(0, (u - a) / (b - a)))

/** The buster's muzzle in the right forearm's space (`models/hero.ts`). */
const MUZZLE = new Vector3(HERO_MUZZLE_X, HERO_MUZZLE_Y - 0.026, 0)
const _m = new Vector3()
const _look = new Vector3()

/** A prop drawn in the hologram's light: its body in `mat`, its lamps in
 *  `fx`, its ink outline dropped (the shape is the game's own model, so the
 *  hologram teaches the very crate and chest the player meets). */
const holoProp = (root: Object3D, mat: MeshBasicMaterial, fx: MeshBasicMaterial): void => {
  const drop: Object3D[] = []
  root.traverse((o) => {
    const m = o as Mesh
    if (!m.isMesh) return
    const was = m.material as MeshBasicMaterial & { isShaderMaterial?: boolean }
    if (was.isShaderMaterial) { drop.push(m); return }
    m.material = was.isMeshBasicMaterial ? fx : mat
  })
  for (const o of drop) o.removeFromParent()
}

/** The block lesson's Trooper: this far (m) along the hologram's line from
 *  its middle (the tutorial's real Trooper stands beside it, `sim/spawn.ts`). */
export const HOLO_TROOPER_X = 2.6

/**
 * The gap lesson's run, as the player's own edge-leap (`sim/climb.ts`): Flux
 * speeds up to a walk, runs off the lip at that speed and keeps it through
 * the air (LEAP_VY up under GRAVITY, a ballistic arc), lands on the far
 * ledge and slows to a stop. The ground speed eases in and out and never
 * changes at the take-off or the landing, so he never slides or snaps.
 */
export const HOLO_GAP = {
  /** Start and take-off x (the near ledge's lip is at −0.7). */
  from: -3.2, lip: -0.75,
  /** Walking speed (m/s; the player walks at 4.7). */
  speed: 4.4,
  /** The edge-leap's hop (m/s up) and the climb's gravity (m/s²). */
  vy: 5, gravity: 26,
  /** Loop seconds: starts walking, done speeding up, done slowing down after the landing. */
  go: 0.4, ramp: 0.5, stop: 0.65
} as const

export interface HoloGapPose {
  x: number
  y: number
  /** Ground speed (m/s). */
  vx: number
  /** The gait's `walk` (0..1) and its phase (rad, by distance). */
  walk: number
  stride: number
  /** 0..1: how far into the hop pose (the air), and the legs' tuck. */
  air: number
  tuck: number
}

/** Seconds in the air: up at `vy` and back down to the take-off height. */
export const holoGapFlight = (): number => (2 * HOLO_GAP.vy) / HOLO_GAP.gravity

/** Where the gap lesson's Flux is at loop time `u` (pure, into `out`). */
export const holoGapAt = (u: number, out: HoloGapPose): HoloGapPose => {
  const G = HOLO_GAP
  const V = G.speed
  const T = holoGapFlight()
  const walkIn = G.lip - G.from - V * G.ramp * 0.5
  const tUp = G.go + G.ramp + walkIn / V
  const tDown = tUp + T
  let x: number
  let vx: number
  let y = 0
  let air = 0
  let tuck = 0
  if (u < G.go) {
    x = G.from
    vx = 0
  } else if (u < G.go + G.ramp) {
    // Speeding up: v = V·smooth(s), x its integral.
    const s = (u - G.go) / G.ramp
    vx = V * s * s * (3 - 2 * s)
    x = G.from + V * G.ramp * (s * s * s - (s * s * s * s) / 2)
  } else if (u < tUp) {
    vx = V
    x = G.from + V * G.ramp * 0.5 + V * (u - G.go - G.ramp)
  } else if (u < tDown) {
    const a = u - tUp
    vx = V
    x = G.lip + V * a
    y = G.vy * a - 0.5 * G.gravity * a * a
    const k = a / T
    tuck = Math.sin(k * Math.PI)
    air = smooth(Math.min(k, 1 - k) / 0.2)
  } else {
    // Slowing down: v = V·(1 − smooth(s)).
    const s = Math.min(1, (u - tDown) / G.stop)
    vx = V * (1 - s * s * (3 - 2 * s))
    x = G.lip + V * T + V * G.stop * (s - s * s * s + (s * s * s * s) / 2)
  }
  const dist = x - G.from
  out.x = x
  out.y = y
  out.vx = vx
  out.walk = vx / 4.7
  out.stride = 1.3 + (dist / cycleLen(HERO_GAIT, swingA(HERO_GAIT, 1, 0))) * TAU
  out.air = air
  out.tuck = tuck
  return out
}
const _gap: HoloGapPose = { x: 0, y: 0, vx: 0, walk: 0, stride: 0, air: 0, tuck: 0 }

/** A rig's bone pose, kept to blend another toward it. */
type BonePose = Map<string, { q: Quaternion; p: Vector3 }>
const _walkPose: BonePose = new Map()
const _bq = new Quaternion()
const _bp = new Vector3()
const keepPose = (rig: Rig, into: BonePose): void => {
  for (const [k, b] of Object.entries(rig.bones)) {
    if (!b) continue
    let e = into.get(k)
    if (!e) into.set(k, (e = { q: new Quaternion(), p: new Vector3() }))
    e.q.copy(b.quaternion)
    e.p.copy(b.position)
  }
}
/** Each bone from the kept pose (w 0) to its own (w 1). */
const blendPose = (rig: Rig, from: BonePose, w: number): void => {
  for (const [k, b] of Object.entries(rig.bones)) {
    const e = b && from.get(k)
    if (!b || !e) continue
    b.quaternion.slerpQuaternions(e.q, _bq.copy(b.quaternion), w)
    b.position.lerpVectors(e.p, _bp.copy(b.position), w)
  }
}

/** Yaw that turns a rig (which faces +Z) toward +X. */
const FACE_PX = Math.PI / 2
/**
 * A lesson hologram where there is none (weak devices, `engine/leanTier.ts`): only
 * its clock, which the finger on the lesson's button keeps time by. Nothing is
 * built, posed or drawn.
 */
export class HoloClock {
  private clock = 0
  private shown = 0
  constructor(readonly id: HoloId) {}
  update(dt: number, show: boolean): void {
    this.shown = Math.min(1, Math.max(0, this.shown + (show ? dt * 2.5 : -dt * 2.5)))
    if (this.shown > 0.01) this.clock += dt
  }

  glyph(): HoloGlyph {
    return this.shown > 0.5 ? holoGlyphAt(this.id, this.clock % HOLO_LOOP[this.id]) : { act: '', down: false }
  }
}

/** The kick hologram: the wall's face this far ahead of its start (m, the
 *  hologram stands at its cell's middle), and the practice wall's top. */
export const KICK_WALL = 1.5
export const KICK_TOP = 1.5
const FACE_NX = -Math.PI / 2

export class LessonHologram {
  readonly root = new Group()
  readonly id: HoloId
  private readonly mat: MeshBasicMaterial
  /** The skinned rigs' copies of `mat` and `foeMat`, kept in step with them:
   *  one material on skinned and plain meshes switches programs at every
   *  change between them (#perf-Analysis 2026-12-19). */
  private readonly rigMat: MeshBasicMaterial
  private readonly foeRigMat: MeshBasicMaterial | null = null
  private readonly fx: MeshBasicMaterial
  private readonly flux: Rig
  private readonly foe: Rig | null
  /** The machine's own red light, its feet ring and chevron; Flux's feet ring. */
  private readonly foeMat: MeshBasicMaterial | null = null
  private readonly foeFeet: Mesh | null = null
  private readonly foeChevron: Mesh | null = null
  private readonly fluxFeet: Mesh
  private readonly chevronY: number = 0
  private readonly motion = newMotion(7)
  private readonly shot: ChargedShotFx | null
  private readonly barrier: BarrierFx | null
  private readonly orb: Mesh
  private readonly ring: Mesh
  private readonly ledges: Mesh[] = []
  /** Seconds into the loop. */
  private clock = 0
  /** How far in view (0..1): the room's own fade. */
  private shown = 0
  /** The fade near the camera (0..1), eased: a Stomper leaping at it does not blink out. */
  private near = 1

  /** The crate room's crate, and the chest room's chest (its lid on a hinge). */
  private readonly crate: PropMesh | null = null
  private readonly chips: Mesh[] = []
  private readonly chest: Group | null = null
  private readonly lid: Group | null = null
  private readonly lamp: MeshBasicMaterial | null = null

  /** The weapon lesson's three drones, its shots, its hit halos (two rings
   *  crossed at 90°, so the burst reads in 3D), Thunder Arc's bolts and Gale
   *  Guard's leaves. */
  private readonly weapon: WeaponId | null = null
  private readonly drones: Rig[] = []
  private readonly shots: Mesh[] = []
  private readonly halos: Mesh[] = []
  private readonly bolts: Mesh[] = []
  private readonly leaves: Mesh[] = []

  constructor(id: HoloId, opts: { weaponColor?: string; weapon?: WeaponId; theme?: Theme } = {}) {
    this.id = id
    this.mat = holoMaterial()
    this.fx = holoMaterial(id === 'weapon' ? opts.weaponColor ?? '#ffd84a' : id === 'slide' ? '#ff4a4a' : id === 'gel' ? '#8dff7a' : '#9ff4ff')
    // A ghost: at low detail (#perf-Analysis 2026-12-19: the full hero was 21k triangles a hologram).
    this.rigMat = this.mat.clone()
    this.flux = holoRig(fluxSculpt('fluxHolo')?.() ?? atDetail(HOLO_DETAIL, () => buildHero()), this.rigMat)
    this.root.add(this.flux.root)
    const kind = id === 'charge' ? 'heli' : id === 'block' ? 'trooper' : id === 'slide' ? 'hopper' : null
    this.foeMat = kind ? holoMaterial(HOLO_FOE_COLOR) : null
    this.foeRigMat = this.foeMat ? this.foeMat.clone() : null
    this.foe = kind && this.foeRigMat ? holoRig(atDetail(HOLO_DETAIL, () => buildEnemyRig(kind)), this.foeRigMat) : null
    if (this.foe) this.root.add(this.foe.root)
    this.fluxFeet = feetRing(this.mat)
    this.root.add(this.fluxFeet)
    if (kind && this.foeMat) {
      this.foeFeet = feetRing(this.foeMat)
      this.root.add(this.foeFeet)
      // Pointing down at it: "this one".
      this.foeChevron = new Mesh(new ConeGeometry(0.2, 0.34, 4, 1), this.foeMat)
      this.foeChevron.rotation.x = Math.PI
      this.root.add(this.foeChevron)
      this.chevronY = HOLO_CHEVRON_Y[kind] ?? 2
    }
    this.shot = id === 'charge' || id === 'crate' ? buildChargedShot('charge2') : null
    if (this.shot) this.root.add(this.shot.root)
    this.barrier = id === 'block' ? buildBarrier({ free: 0.62 }) : null
    if (this.barrier) this.root.add(this.barrier.root)
    // A shot (the Trooper's, a copied weapon's) or a flask, as one small orb.
    this.orb = new Mesh(new SphereGeometry(id === 'gel' ? 0.12 : 0.18, 12, 8), this.fx)
    this.orb.visible = false
    this.root.add(this.orb)
    // The Stomper's landing ring, the gel's heal ring.
    this.ring = new Mesh(lightRing(0.88, 1), this.fx)
    this.ring.rotation.x = -Math.PI / 2
    this.ring.visible = false
    this.root.add(this.ring)
    // The weapon lesson: three drones, as the real lesson places them.
    if (id === 'weapon') {
      this.weapon = opts.weapon ?? 'scrapBurst'
      for (let k = 0; k < 3; k++) {
        const d = holoRig(atDetail(HOLO_DETAIL, () => buildEnemyRig('heli')), this.rigMat)
        this.drones.push(d)
        this.root.add(d.root)
        const s = new Mesh(new SphereGeometry(0.16, 12, 8), this.fx)
        s.visible = false
        this.shots.push(s)
        this.root.add(s)
        for (let r = 0; r < 2; r++) {
          const h = new Mesh(lightRing(0.6, 0.7), this.fx)
          h.visible = false
          this.halos.push(h)
          this.root.add(h)
        }
        const b = new Mesh(new CylinderGeometry(0.05, 0.05, 1, 6, 1, true), this.fx)
        b.visible = false
        this.bolts.push(b)
        this.root.add(b)
      }
      if (this.weapon === 'galeGuard') {
        for (let k = 0; k < 4; k++) {
          const l = new Mesh(new BoxGeometry(0.35, 0.06, 0.18), this.fx)
          this.leaves.push(l)
          this.root.add(l)
        }
      }
    }
    // The block lesson's Trooper, after its own shot comes back: its plates
    // and its shield as pieces (a disc and boxes of a few sizes).
    if (id === 'block') {
      for (let k = 0; k < 9; k++) {
        const g = k === 0 ? new CylinderGeometry(0.45, 0.45, 0.08, 16) : new BoxGeometry(0.18 + (k % 3) * 0.1, 0.16 + (k % 2) * 0.14, 0.18 + (k % 4) * 0.05)
        const c = new Mesh(g, k === 0 ? this.mat : this.fx)
        c.visible = false
        this.chips.push(c)
        this.root.add(c)
      }
    }
    // The crate: the sector's own supply crate, which a charged shot breaks
    // into a few chips.
    const theme = opts.theme ?? THEMES.scrapyard
    if (id === 'crate') {
      this.crate = buildCrate(theme)
      holoProp(this.crate.root, this.mat, this.fx)
      this.root.add(this.crate.root)
      for (let k = 0; k < 6; k++) {
        const c = new Mesh(new BoxGeometry(0.25, 0.25, 0.25), this.fx)
        c.visible = false
        this.chips.push(c)
        this.root.add(c)
      }
    }
    // The chest: the game's own supply chest, its lid on its hinge.
    if (id === 'chest') {
      const c = buildChest(theme)
      holoProp(c.root, this.mat, this.fx)
      this.chest = c.root
      this.lid = c.lid
      this.lamp = c.lampMat
      this.root.add(this.chest)
    }
    // The gap: two ledges with a gap between, in the hologram's own light.
    if (id === 'gap') {
      for (const x of [-2.05, 2.05]) {
        const l = new Mesh(new BoxGeometry(2.7, 0.08, 1.6), this.mat)
        l.position.set(x, 0.04, 0)
        this.ledges.push(l)
        this.root.add(l)
      }
    }
  }

  /** Stand it at (x, y, z), its line of action along `yaw` (0: +X). */
  place(parent: Object3D, x: number, y: number, z: number, yaw: number): void {
    parent.add(this.root)
    this.root.position.set(x, y, z)
    this.root.rotation.y = yaw
  }

  /** The crate or the chest it shows (the game's own model), if any. */
  get prop(): Object3D | null {
    return this.crate?.root ?? this.chest
  }

  /** The loop's time now (s). */
  get u(): number {
    return this.clock % HOLO_LOOP[this.id]
  }

  /** The glyph to pin above it now; nothing while it is out of view. */
  glyph(): HoloGlyph {
    return this.shown * this.near > 0.5 ? holoGlyphAt(this.id, this.u) : { act: '', down: false }
  }

  /** Where its glyph pins: above the hologram Flux's head (world space, into `out`). */
  headAt(out: { x: number; y: number; z: number }): void {
    const p = this.flux.root.position
    const c = Math.cos(this.root.rotation.y)
    const s = Math.sin(this.root.rotation.y)
    out.x = this.root.position.x + p.x * c + p.z * s
    out.y = this.root.position.y + p.y + 2.6
    out.z = this.root.position.z - p.x * s + p.z * c
  }

  /** How far (m, over the floor) a point is from the nearest body of it (one
   *  just blown apart too: its pieces still fly there). */
  bodyDistance(x: number, z: number): number {
    const c = Math.cos(this.root.rotation.y)
    const s = Math.sin(this.root.rotation.y)
    const dx = x - this.root.position.x
    const dz = z - this.root.position.z
    // The point in the hologram's own frame.
    const lx = dx * c - dz * s
    const lz = dx * s + dz * c
    let best = Infinity
    const at = (o: Object3D | null | undefined): void => {
      if (o) best = Math.min(best, Math.hypot(o.position.x - lx, o.position.z - lz))
    }
    at(this.flux.root)
    at(this.foe?.root)
    at(this.prop)
    for (const d of this.drones) at(d.root)
    return best
  }

  /** One frame: `show` while Flux is in its room (it fades in and out);
   *  `eye`: where he looks from, for the fade close to him. */
  update(dt: number, show: boolean, eye?: { readonly x: number; readonly z: number }): void {
    const was = this.shown
    this.shown = Math.min(1, Math.max(0, this.shown + (show ? dt * 2.5 : -dt * 2.5)))
    if (this.shown <= 0.01) { this.root.visible = false; return }
    const near = eye ? holoNearAlpha(this.bodyDistance(eye.x, eye.z)) : 1
    this.near = was <= 0.01 ? near : this.near + Math.max(-dt * 6, Math.min(dt * 6, near - this.near))
    // (Out of sight its loop runs on, so the bodies it is measured by move.)
    this.root.visible = this.near > 0.01
    this.clock += dt
    const u = this.u
    const a = this.shown * this.near * holoLoopAlpha(this.id, u)
    this.mat.opacity = 0.5 * a
    this.fx.opacity = 0.75 * a
    const t = this.clock
    switch (this.id) {
      case 'charge': this.poseCharge(u, t); break
      case 'block': this.poseBlock(u, t, dt); break
      case 'slide': this.poseSlide(u, t); break
      case 'gap': this.poseGap(u, t); break
      case 'gel': this.poseGel(u, t); break
      case 'weapon': this.poseWeapon(u, t); break
      case 'crate': this.poseCrate(u, t); break
      case 'chest': this.poseChest(u, t); break
      case 'kick': this.poseKick(u, t); break
    }
    this.markActors(a, t)
    this.rigMat.opacity = this.mat.opacity
    this.rigMat.color.copy(this.mat.color)
  }

  /** The feet rings and the chevron follow their actors over the floor. */
  private markActors(a: number, t: number): void {
    const f = this.flux.root.position
    this.fluxFeet.position.set(f.x, HOLO_FEET_Y, f.z)
    const foe = this.foe
    if (!foe || !this.foeMat) return
    this.foeMat.opacity = 0.55 * a
    if (this.foeRigMat) this.foeRigMat.opacity = this.foeMat.opacity
    const e = foe.root.position
    this.foeFeet!.position.set(e.x, HOLO_FEET_Y, e.z)
    this.foeFeet!.visible = foe.root.visible
    const ch = this.foeChevron!
    ch.visible = foe.root.visible
    ch.position.set(e.x, e.y + this.chevronY + Math.sin(t * 4) * 0.08, e.z)
    ch.rotation.y = t * 1.5
  }

  dispose(): void {
    this.root.removeFromParent()
    this.mat.dispose()
    this.rigMat.dispose()
    this.fx.dispose()
    this.foeMat?.dispose()
    this.foeRigMat?.dispose()
    this.lamp?.dispose()
  }

  // ─── The loops (local space: Flux on the left, facing +X) ────────────────

  private stand(x: number, z = 0, yaw = FACE_PX): void {
    const r = this.flux.root
    r.position.set(x, 0, z)
    r.rotation.set(0, yaw, 0)
  }

  /** The buster raised at whatever is ahead. */
  private aim(k: number): void {
    pose(this.flux, 'shoulderR', -1.5 * k, 0, 0)
    pose(this.flux, 'elbowR', -0.05 * k, 0, 0)
  }

  /** Where the buster's muzzle is now, in the hologram's own space (the
   *  charge ball sits on it, shots leave from it). */
  private muzzle(): Vector3 {
    this.root.updateMatrixWorld(true)
    const b = this.flux.bones.elbowR
    if (!b) return _m.set(-1.4, 1.2, 0)
    b.localToWorld(_m.copy(MUZZLE))
    return this.root.worldToLocal(_m)
  }

  private poseCharge(u: number, t: number): void {
    this.stand(-2)
    animateHeroIdle(this.flux, t)
    this.aim(smooth(span(u, 0.2, 0.6)))
    const drone = this.foe!
    const popped = u >= 2.35 && u < 3.4
    drone.root.visible = !popped
    drone.root.position.set(2.4, 1.3 + Math.sin(t * 2.2) * 0.12, 0)
    drone.root.rotation.y = FACE_NX
    drone.root.scale.setScalar(u >= 3.4 ? smooth(span(u, 3.4, 3.8)) : 1)
    poseHeli(drone, t, 0, 1)
    // Charge 0.6–1.9 on the muzzle, the shot 1.9–2.35 from it to the drone,
    // a burst where the drone was.
    const m = this.muzzle()
    const shot = this.shot!
    if (u >= 1.9 && u < 2.35) {
      const k = span(u, 1.9, 2.35)
      shot.fly(m.x + k * (2.4 - m.x), m.y + k * (1.3 - m.y), m.z * (1 - k), 1, 0, 0, t, 1)
    } else shot.hide()
    this.orb.visible = u >= 0.6 && u < 1.9
    this.orb.position.copy(m)
    // Grows on the muzzle as the charge builds, never much wider than the cannon.
    this.orb.scale.setScalar(0.3 + 0.5 * span(u, 0.6, 1.9))
    this.ring.visible = popped && u < 2.9
    this.ring.position.set(2.4, 1.3, 0)
    this.ring.rotation.set(0, 0, 0)
    this.ring.scale.setScalar(0.3 + 1.5 * span(u, 2.35, 2.9))
  }

  private poseBlock(u: number, t: number, dt: number): void {
    this.stand(-2)
    animateHeroIdle(this.flux, t)
    const up = u >= 1.5 && u < 2.4
    const g = up ? smooth(span(u, 1.5, 1.62)) : u >= 2.4 ? 1 - smooth(span(u, 2.4, 2.6)) : 0
    pose(this.flux, 'shoulderL', -1.35 * g, 0, 0)
    pose(this.flux, 'elbowL', -0.5 * g, 0, 0)
    const b = this.barrier!
    b.root.position.set(-1.45, 1.1, 0)
    b.root.rotation.y = FACE_NX
    b.update(dt, up, 1, t)
    if (u >= 1.8 && u - dt < 1.8) b.impact('parry')
    const trooper = this.foe!
    trooper.root.position.set(HOLO_TROOPER_X, 0, 0)
    trooper.root.rotation.set(0, FACE_NX, 0)
    // The perfect block sends the shot back (1.8–2.2), bigger than it came:
    // it hits the Trooper, which bursts into pieces (#128: a block can kill),
    // and a new one beams in for the next loop (3.3–3.7).
    const dead = u >= 2.2 && u < 3.3
    trooper.root.visible = !dead
    trooper.root.scale.setScalar(u >= 3.3 ? smooth(span(u, 3.3, 3.7)) : 1)
    poseTrooper(trooper, 0, smooth(span(u, 0.4, 1.0)), t, 0)
    this.orb.visible = u >= 1.2 && u < 2.2
    const k = span(u, 1.2, 1.8)
    const back = span(u, 1.8, 2.2)
    this.orb.position.set(u < 1.8 ? 2.1 - k * 3.5 : -1.4 + back * 3.8, 1.15, 0)
    this.orb.scale.setScalar(u < 1.8 ? 1.5 : 2.1 + 0.4 * Math.sin(back * Math.PI))
    // The pieces: thrown away from Flux, tumbling, down onto the floor.
    const f = span(u, 2.2, 3.1)
    this.chips.forEach((c, n) => {
      c.visible = dead
      const a = (n / this.chips.length) * Math.PI * 2
      const y = 1.1 + (1.6 + (n % 3) * 0.5) * f - 3.6 * f * f
      c.position.set(2.6 + (0.6 + Math.cos(a) * 0.5) * 1.6 * f, Math.max(0.1, y), Math.sin(a) * 1.3 * f)
      c.rotation.set(f * 7 + n, f * 5 + n * 0.7, 0)
    })
    // The hit: a ring where it lands.
    this.ring.visible = u >= 2.2 && u < 2.7
    this.ring.position.set(2.5, 1.1, 0)
    this.ring.rotation.set(0, Math.PI / 2, 0)
    this.ring.scale.setScalar(0.3 + 1.6 * span(u, 2.2, 2.7))
  }

  private poseSlide(u: number, t: number): void {
    // Flux dashes sideways (−Z) out from under the leap: 1.0–1.35 — the
    // intro's Mega Man X dash, turned along the dash and back.
    const k = smooth(span(u, 1.0, 1.35))
    const turn = smooth(span(u, 0.85, 1.0)) * (1 - smooth(span(u, 1.5, 1.8)))
    this.stand(-1.2, -k * 2.8, FACE_PX - turn * (Math.PI / 2))
    animateHeroIdle(this.flux, t)
    // The idle leaves the knees alone: straight, for the dash to bend from.
    pose(this.flux, 'kneeL', 0, 0, 0)
    pose(this.flux, 'kneeR', 0, 0, 0)
    const d = dashPose(this.flux, u, 1.0, 1.35)
    this.flux.root.position.y = -d.drop
    this.flux.root.rotation.x = d.lean
    this.flux.root.scale.set(1, 1 - d.stretch * 0.5, 1 + d.stretch)
    const st = this.foe!
    st.root.rotation.y = FACE_NX
    if (u < 0.8) {
      st.root.position.set(2.2, 0, 0)
      poseHopper(st, -smooth(span(u, 0.3, 0.8)), t)
    } else if (u < 1.6) {
      const l = span(u, 0.8, 1.6)
      st.root.position.set(2.2 - l * 3.4, Math.sin(l * Math.PI) * 2.8, 0)
      poseHopper(st, 1, t)
    } else {
      st.root.position.set(-1.2, 0, 0)
      poseHopper(st, -0.3 * (1 - span(u, 1.6, 2)), t)
    }
    // The red landing ring: the telegraph, then the shockwave.
    this.ring.visible = u >= 0.3 && u < 2.1
    this.ring.position.set(-1.2, 0.05, 0)
    this.ring.rotation.set(-Math.PI / 2, 0, 0)
    this.ring.scale.setScalar(u < 1.6 ? 1.3 + 0.1 * Math.sin(t * 12) : 1.3 + 2.4 * span(u, 1.6, 2.1))
  }

  private poseGap(u: number, t: number): void {
    const g = holoGapAt(u, _gap)
    this.stand(g.x)
    this.flux.root.position.y = g.y
    const m = this.motion
    m.walk = g.walk
    m.phase = g.stride
    m.fwd = 1
    m.side = 0
    m.dash = 0
    animateHeroWalk(this.flux, m, t)
    if (g.air <= 0) return
    // In the air: the hop's tucked legs, blended in over the take-off and out
    // over the landing so the walking legs never snap.
    keepPose(this.flux, _walkPose)
    animateHeroHop(this.flux, 0, g.tuck, t)
    blendPose(this.flux, _walkPose, g.air)
  }

  /**
   * The wall-kick (the Blaze practice wall; the tutorial's cliff towers): a
   * wall-jump as Mega Man X does it, not a glide. Flux walks up to the REAL
   * wall before him (the hologram stands a cell in front of the tower, its
   * +X into the face, KICK_WALL m off), slides into it — the input lit at
   * the moment — and clings, feet on the face, hands high. Then the kick: he
   * pushes off (legs driving straight), arcs up and out, tucks, reaches for
   * the lip, lands on the ledge (KICK_TOP over the floor) in a crouch and
   * straightens. No wall of its own: the hologram's light never lies in the
   * tower's face.
   *
   *   0.10–0.75  walks up        0.80–1.00  slides into the wall (the glyph)
   *   1.00–1.30  clings          1.30–1.62  push-off and rise
   *   1.62–2.05  over the lip    2.05–2.40  lands, stands
   */
  private poseKick(u: number, t: number): void {
    const walk = smooth(span(u, 0.1, 0.75))
    const slide = smooth(span(u, 0.8, 1.0))
    const rise = span(u, 1.3, 1.62)
    const over = span(u, 1.62, 2.05)
    // Where his feet are: walking up to a stride off the wall, sliding in to
    // where his feet meet the face (the hips stay a body's length back),
    // pushed out an arm's length by the kick and brought back to the face at
    // its top, then a hop forward over the lip onto the ledge.
    const standX = KICK_WALL - 0.55
    const clingX = KICK_WALL - 0.5
    let x = -0.6 + (standX + 0.6) * walk + (clingX - standX) * slide
    let y = 0
    if (rise > 0) {
      const k = smooth(rise)
      x = clingX - 0.32 * Math.sin(k * Math.PI)
      y = 0.32 + (KICK_TOP + 0.38 - 0.32) * (1 - (1 - rise) * (1 - rise))
    } else if (slide > 0) y = 0.32 * smooth(span(u, 0.98, 1.08))
    if (over > 0) {
      const k = smooth(over)
      x = clingX + (KICK_WALL + 0.55 - clingX) * k
      y = KICK_TOP + 0.38 - 0.38 * k * k
    }
    this.flux.root.rotation.order = 'YXZ'
    this.stand(x)
    this.flux.root.position.y = y

    // The body: a walk, then the poses of the climb blended from one to the next.
    const m = this.motion
    m.walk = u < 0.75 ? 1 - smooth(span(u, 0.6, 0.75)) : 0
    m.phase = u * 2.2
    m.fwd = 1
    m.side = 0
    m.dash = u >= 0.8 && u < 1.0 ? 1 : 0
    if (u < 1.0) animateHeroWalk(this.flux, m, t)
    else animateHeroIdle(this.flux, t)
    // The slide into the wall: the intro's Mega Man X dash.
    const dash = dashPose(this.flux, u, 0.8, 1.0)
    const off = 1 - smooth(span(u, 1.0, 1.08))
    this.flux.root.position.y -= dash.drop * off
    this.flux.root.rotation.x = dash.lean * off
    this.flux.root.scale.set(1, 1 - dash.stretch * 0.5 * off, 1 + dash.stretch * off)
    // How far each pose has taken him: the slide's crouch, the cling, the
    // push-off, the tuck in the air, the reach for the lip, the landing.
    const cling = smooth(span(u, 0.92, 1.08)) * (1 - smooth(span(u, 1.3, 1.38)))
    const push = smooth(span(u, 1.28, 1.4)) * (1 - smooth(span(u, 1.4, 1.52)))
    const tuck = smooth(span(u, 1.42, 1.56)) * (1 - smooth(span(u, 1.62, 1.72)))
    const reach = smooth(span(u, 1.6, 1.7)) * (1 - smooth(span(u, 1.9, 2.05)))
    const crouch = smooth(span(u, 1.95, 2.08)) * (1 - smooth(span(u, 2.1, 2.4)))
    if (u >= 0.78) {
      // Clinging: knees up, feet on the face, both arms high on it, head up.
      poseToward(this.flux, 'chest', 0.22, 0, 0, cling)
      poseToward(this.flux, 'spine', 0.1, 0, 0, cling)
      poseToward(this.flux, 'head', -0.5, 0, 0, cling)
      poseToward(this.flux, 'hipL', -1.3, 0, -0.18, cling)
      poseToward(this.flux, 'hipR', -1.1, 0, 0.18, cling)
      poseToward(this.flux, 'kneeL', 1.4, 0, 0, cling)
      poseToward(this.flux, 'kneeR', 1.25, 0, 0, cling)
      poseToward(this.flux, 'shoulderL', -2.5, 0, -0.3, cling)
      poseToward(this.flux, 'shoulderR', -2.3, 0, 0.35, cling)
      poseToward(this.flux, 'elbowL', -0.3, 0, 0, cling)
      poseToward(this.flux, 'elbowR', -0.35, 0, 0, cling)
      // The push-off: the legs drive straight, the body stretches up after them.
      poseToward(this.flux, 'chest', -0.2, 0, 0, push)
      poseToward(this.flux, 'spine', -0.08, 0, 0, push)
      poseToward(this.flux, 'head', -0.35, 0, 0, push)
      poseToward(this.flux, 'hipL', -0.1, 0, -0.06, push)
      poseToward(this.flux, 'hipR', 0.12, 0, 0.06, push)
      poseToward(this.flux, 'kneeL', 0.08, 0, 0, push)
      poseToward(this.flux, 'kneeR', 0.2, 0, 0, push)
      poseToward(this.flux, 'shoulderL', -2.9, 0, -0.25, push)
      poseToward(this.flux, 'shoulderR', -2.8, 0, 0.3, push)
      poseToward(this.flux, 'elbowL', -0.12, 0, 0, push)
      poseToward(this.flux, 'elbowR', -0.15, 0, 0, push)
      // At the top of the arc: knees drawn up over the lip, arms still high.
      poseToward(this.flux, 'chest', 0.12, 0, 0, tuck)
      poseToward(this.flux, 'hipL', -1.25, 0, -0.08, tuck)
      poseToward(this.flux, 'hipR', -0.85, 0, 0.08, tuck)
      poseToward(this.flux, 'kneeL', 1.3, 0, 0, tuck)
      poseToward(this.flux, 'kneeR', 1.0, 0, 0, tuck)
      poseToward(this.flux, 'shoulderL', -2.4, 0, -0.35, tuck)
      poseToward(this.flux, 'shoulderR', -2.2, 0, 0.4, tuck)
      // Over the lip: the arms come down and out to meet the ledge.
      poseToward(this.flux, 'shoulderL', -0.9, 0, -0.5, reach)
      poseToward(this.flux, 'shoulderR', -0.8, 0, 0.55, reach)
      poseToward(this.flux, 'elbowL', -0.35, 0, 0, reach)
      poseToward(this.flux, 'elbowR', -0.4, 0, 0, reach)
      // The landing: down on bent knees, then straight.
      poseToward(this.flux, 'hipL', -0.9, 0, -0.05, crouch)
      poseToward(this.flux, 'hipR', -0.9, 0, 0.05, crouch)
      poseToward(this.flux, 'kneeL', 1.33, 0, 0, crouch)
      poseToward(this.flux, 'kneeR', 1.33, 0, 0, crouch)
      poseToward(this.flux, 'chest', 0.22, 0, 0, crouch)
      if (crouch > 0) nudge(this.flux, 'hips', 0, -0.088 * crouch, 0)
      heroFeet(this.flux, Math.max(cling, push, tuck, reach))
    }
    // The kick's sparks: a ring on the face where he hits it and where he
    // pushes off.
    const hit = u >= 0.98 && u < 1.2
    const kicking = u >= 1.3 && u < 1.55
    this.ring.visible = hit || kicking
    this.ring.position.set(KICK_WALL - 0.04, hit ? 0.5 : 0.5 + 0.9 * span(u, 1.3, 1.55), 0)
    this.ring.rotation.set(0, Math.PI / 2, 0)
    this.ring.scale.setScalar(hit ? 0.35 + 0.5 * span(u, 0.98, 1.2) : 0.4 + 0.5 * span(u, 1.3, 1.55))
  }

  private poseGel(u: number, t: number): void {
    this.stand(0)
    animateHeroIdle(this.flux, t)
    // Hurt (a red flicker), the flask up to the chest, a green ring heals him.
    this.mat.color.set(u >= 0.2 && u < 0.9 && Math.sin(t * 30) > 0 ? '#ff6a6a' : '#5fe8ff')
    const k = smooth(span(u, 0.9, 1.1)) * (1 - smooth(span(u, 1.8, 2.1)))
    pose(this.flux, 'shoulderL', -1.1 * k, 0, 0)
    pose(this.flux, 'elbowL', -1.2 * k, 0, 0)
    this.orb.visible = k > 0.05
    this.orb.position.set(0.35, 1.25, -0.2)
    this.ring.visible = u >= 1.15 && u < 1.8
    this.ring.position.set(0, 0.1, 0)
    this.ring.rotation.set(-Math.PI / 2, 0, 0)
    this.ring.scale.setScalar(0.4 + 1.6 * span(u, 1.15, 1.8))
  }

  /**
   * The weapon lesson (#109): the weapon as it really fires, at three drones
   * placed as the lesson places them — a fan, or a line down the lane for
   * the Flame Wave and the Ice Lance. Each drone pops where its shot meets it
   * (two crossed halos), and builds itself again for the next loop.
   */
  private poseWeapon(u: number, t: number): void {
    const w = this.weapon!
    this.stand(-2)
    animateHeroIdle(this.flux, t)
    const guard = w === 'galeGuard'
    this.aim(guard ? 0 : smooth(span(u, 0.1, 0.45)))
    const m = this.muzzle()
    const line = w === 'flameWave' || w === 'iceLance'
    const low = w === 'flameWave' || w === 'bubbleLance' || w === 'galeGuard'
    const dy = low ? 1.0 : 1.3
    // Where each drone hovers, and when its shot reaches it (−1: never).
    const at = (k: number): [number, number, number] => line ? [1.6 + k * 1.1, dy, 0] : [2.6, dy, (k - 1) * 1.3]
    const hitAt = [-1, -1, -1]
    for (const s of this.shots) s.visible = false
    for (const b of this.bolts) b.visible = false
    const fly = (s: Mesh, k: number, a: number, b: number, sx = 1, sy = 1, sz = 1, bend = 0): void => {
      if (u < a || u >= b) return
      const q = span(u, a, b)
      const [x, y, z] = at(k)
      s.visible = true
      s.scale.set(sx, sy, sz)
      s.position.set(m.x + q * (x - m.x), m.y + q * (y - m.y), m.z + q * (z - m.z) + Math.sin(q * Math.PI) * bend)
    }
    switch (w) {
      case 'scrapBurst':
        // Three scrap pellets fanned out, one at each drone, at once.
        for (let k = 0; k < 3; k++) { fly(this.shots[k]!, k, 0.6, 1.0); hitAt[k] = 1.0 }
        break
      case 'droneSwarm':
        // Three little drones swinging out and homing in, one each.
        for (let k = 0; k < 3; k++) { fly(this.shots[k]!, k, 0.6, 1.3, 0.8, 0.8, 0.8, (k - 1) * 1.2); hitAt[k] = 1.3 }
        break
      case 'flameWave':
      case 'bubbleLance': {
        // A low wall of fire (a slow bubble) rolling down the lane, through
        // everything in it.
        const s = this.shots[0]!
        const a = 0.6
        const b = w === 'flameWave' ? 1.6 : 1.9
        if (u >= a && u < b) {
          const q = span(u, a, b)
          s.visible = true
          if (w === 'flameWave') s.scale.set(1.2, 2.2, 4.5)
          else s.scale.setScalar(1.8 + Math.sin(t * 9) * 0.1)
          s.position.set(m.x + q * (5.2 - m.x), w === 'flameWave' ? 0.45 : 0.7, 0)
        }
        for (let k = 0; k < 3; k++) {
          const x = at(k)[0]
          if (Math.abs(at(k)[2]) < 0.3) hitAt[k] = a + ((x - m.x) / (5.2 - m.x)) * (b - a)
        }
        break
      }
      case 'iceLance': {
        // One fast lance, straight through the line.
        const s = this.shots[0]!
        if (u >= 0.6 && u < 0.95) {
          const q = span(u, 0.6, 0.95)
          s.visible = true
          s.scale.set(3, 0.5, 0.5)
          s.position.set(m.x + q * (5.2 - m.x), dy, 0)
        }
        for (let k = 0; k < 3; k++) hitAt[k] = 0.6 + ((at(k)[0] - m.x) / (5.2 - m.x)) * 0.35
        break
      }
      case 'thunderArc': {
        // A bolt from the cannon to the first drone, then jumping on.
        const from: Array<[number, number, number]> = [[m.x, m.y, m.z], at(0), at(1)]
        for (let k = 0; k < 3; k++) {
          const t0 = 0.6 + k * 0.15
          hitAt[k] = t0
          const b = this.bolts[k]!
          if (u >= t0 && u < t0 + 0.35) {
            const [ax, ay, az] = from[k]!
            const [bx, by, bz] = at(k)
            const len = Math.hypot(bx - ax, by - ay, bz - az)
            b.visible = true
            b.position.set((ax + bx) / 2, (ay + by) / 2 + Math.sin(t * 60) * 0.05, (az + bz) / 2)
            b.scale.set(1, len, 1)
            b.lookAt(this.root.localToWorld(_look.set(bx, by, bz)))
            b.rotateX(Math.PI / 2)
          }
        }
        break
      }
      case 'magnetPull':
      case 'drillBomb':
      case 'neonBlade': {
        // One shot at the middle drone: homing (the magnet pulls it in), a
        // slow lob (the drill), a short slash (the blade).
        const s = this.shots[0]!
        if (w === 'drillBomb') {
          if (u >= 0.6 && u < 1.3) {
            const q = span(u, 0.6, 1.3)
            const [x, y, z] = at(1)
            s.visible = true
            s.scale.setScalar(1.3)
            s.position.set(m.x + q * (x - m.x), m.y + q * (y - m.y) + Math.sin(q * Math.PI) * 1.2, z)
          }
          hitAt[1] = 1.3
        } else if (w === 'neonBlade') {
          fly(s, 1, 0.6, 0.9, 0.4, 1.6, 2.2)
          hitAt[1] = 0.9
        } else {
          fly(s, 1, 0.6, 1.1, 1, 1, 1, 0.6)
          hitAt[1] = 1.4
        }
        break
      }
      case 'galeGuard':
        // Leaves circle him; a drone that closes in is cut down by them.
        hitAt[1] = 1.6
        break
    }
    this.leaves.forEach((l, k) => {
      const on = u >= 0.5 && u < 3.0
      l.visible = on
      const a = t * 4 + (k / this.leaves.length) * Math.PI * 2
      l.position.set(-2 + Math.cos(a) * 1.1, 1.0 + Math.sin(t * 3 + k) * 0.1, Math.sin(a) * 1.1)
      l.rotation.set(0, -a, 0.3)
    })
    for (let k = 0; k < 3; k++) {
      const d = this.drones[k]!
      let [x, y, z] = at(k)
      // The magnet pulls its drone in before it pops; the gale's comes in.
      if (w === 'magnetPull' && k === 1 && u >= 1.1 && u < 1.4) x -= span(u, 1.1, 1.4) * 1.6
      if (w === 'galeGuard' && k === 1 && u >= 0.7 && u < 1.6) x -= smooth(span(u, 0.7, 1.6)) * 3.3
      const hit = hitAt[k]!
      const popped = hit >= 0 && u >= hit && u < 2.6
      d.root.visible = !popped
      d.root.position.set(x, y + Math.sin(t * 2.2 + k) * 0.1, z)
      d.root.rotation.y = FACE_NX
      d.root.scale.setScalar(hit >= 0 && u >= 2.6 ? smooth(span(u, 2.6, 3)) : 1)
      poseHeli(d, t + k, 0, 1)
      for (let r = 0; r < 2; r++) {
        const h = this.halos[k * 2 + r]!
        h.visible = popped && u < hit + 0.5
        if (!h.visible) continue
        h.position.set(x, y, z)
        // Two rings crossed at 90°: the burst reads in 3D, not as a flat disc.
        h.rotation.set(r ? Math.PI / 2 : 0, r ? 0 : Math.PI / 2, 0)
        h.scale.setScalar(0.4 + 1.6 * span(u, hit, hit + 0.5))
      }
    }
    this.orb.visible = false
    this.ring.visible = false
  }

  /** The crate room: the charge on the muzzle, the charged shot, the crate
   *  bursts into chips; it builds itself again for the next loop. */
  private poseCrate(u: number, t: number): void {
    this.stand(-2)
    animateHeroIdle(this.flux, t)
    this.aim(smooth(span(u, 0.2, 0.6)))
    const m = this.muzzle()
    const crate = this.crate!.root
    const broken = u >= 2.3 && u < 3.8
    crate.visible = !broken
    crate.position.set(2.4, 0, 0)
    crate.rotation.y = FACE_NX
    crate.scale.setScalar(u >= 3.8 ? smooth(span(u, 3.8, 4.1)) : 1)
    const shot = this.shot!
    if (u >= 1.9 && u < 2.3) {
      const k = span(u, 1.9, 2.3)
      shot.fly(m.x + k * (2.4 - m.x), m.y + k * (0.6 - m.y), m.z * (1 - k), 1, 0, 0, t, 1)
    } else shot.hide()
    this.orb.visible = u >= 0.6 && u < 1.9
    this.orb.position.copy(m)
    this.orb.scale.setScalar(0.3 + 0.5 * span(u, 0.6, 1.9))
    const k = span(u, 2.3, 3.2)
    this.chips.forEach((c, n) => {
      c.visible = broken && u < 3.2
      const a = (n / this.chips.length) * Math.PI * 2
      c.position.set(2.4 + Math.cos(a) * 1.2 * k, 0.5 + 2.2 * k - 3.2 * k * k, Math.sin(a) * 1.2 * k)
      c.rotation.set(k * 6 + n, k * 4, 0)
    })
    this.ring.visible = u >= 2.3 && u < 2.8
    this.ring.position.set(2.4, 0.6, 0)
    this.ring.rotation.set(0, Math.PI / 2, 0)
    this.ring.scale.setScalar(0.3 + 1.4 * span(u, 2.3, 2.8))
  }

  /** The chest room: one shot at the chest and its lid flies open; it
   *  closes again for the next loop. */
  private poseChest(u: number, t: number): void {
    this.stand(-1.8)
    animateHeroIdle(this.flux, t)
    this.aim(smooth(span(u, 0.1, 0.45)) * (1 - smooth(span(u, 1.4, 1.8))))
    const m = this.muzzle()
    this.chest!.position.set(1.8, 0, 0)
    this.chest!.rotation.y = FACE_NX
    this.orb.visible = u >= 0.6 && u < 0.9
    const k = span(u, 0.6, 0.9)
    this.orb.scale.setScalar(0.6)
    this.orb.position.set(m.x + k * (1.8 - m.x), m.y + k * (0.6 - m.y), m.z * (1 - k))
    const open = smooth(span(u, 0.9, 1.25)) * (1 - smooth(span(u, 3.0, 3.4)))
    this.lid!.rotation.x = -1.9 * open
    this.ring.visible = u >= 0.9 && u < 1.5
    this.ring.position.set(1.8, 1.25, 0)
    this.ring.rotation.set(-Math.PI / 2, 0, 0)
    this.ring.scale.setScalar(0.3 + 0.8 * span(u, 0.9, 1.5))
  }
}

/**
 * The big yellow arrow over a lesson's target (the crate the charged shot
 * breaks, the training drone, the Trooper, the Stomper): it bobs and turns
 * above the target until the lesson is done, so a player never wonders what
 * the room wants shot. One per target; the mission moves it every frame.
 */
export class TargetArrow {
  readonly root = new Group()
  private readonly mat = new MeshBasicMaterial({ color: new Color('#ffd84a'), transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false })
  private readonly glow = new MeshBasicMaterial({ color: new Color('#fff3a0'), transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false, toneMapped: false })
  private clock = Math.random() * 3
  private shown = 0

  /** `size`: bigger for a target read from far off (the cliff hall's kick shaft). */
  constructor(private readonly size = 1) {
    // Point down: a cone head under a short shaft, with a soft halo.
    const head = new Mesh(new ConeGeometry(0.42, 0.62, 20), this.mat)
    head.rotation.x = Math.PI
    head.position.y = 0.31
    const shaft = new Mesh(new CylinderGeometry(0.16, 0.16, 0.6, 14), this.mat)
    shaft.position.y = 0.9
    const halo = new Mesh(new ConeGeometry(0.62, 0.9, 20), this.glow)
    halo.rotation.x = Math.PI
    halo.position.y = 0.36
    for (const m of [head, shaft, halo]) {
      m.renderOrder = 5
      this.root.add(m)
    }
    this.root.visible = false
  }

  /** One frame: over (x, y, z) — the target's top — while `show`. */
  update(dt: number, show: boolean, x: number, y: number, z: number): void {
    this.shown = Math.min(1, Math.max(0, this.shown + (show ? dt * 4 : -dt * 4)))
    this.root.visible = this.shown > 0.01
    if (!this.root.visible) return
    this.clock += dt
    this.root.position.set(x, y + 0.35 + Math.abs(Math.sin(this.clock * 3.2)) * 0.35, z)
    this.root.rotation.y = this.clock * 1.6
    this.root.scale.setScalar(this.size * (0.4 + 0.6 * this.shown))
    this.mat.opacity = 0.95 * this.shown
    this.glow.opacity = (0.25 + 0.15 * Math.sin(this.clock * 6)) * this.shown
  }

  dispose(): void {
    this.root.removeFromParent()
    this.root.traverse((o) => { if ((o as Mesh).isMesh) (o as Mesh).geometry.dispose() })
    this.mat.dispose()
    this.glow.dispose()
  }
}

/** The weapon arm hangs this long after the boss falls (s). */
export const ARM_HOLO_FOR = 5

/**
 * The copied weapon, shown (#D26): the moment the boss falls, Flux's arm in
 * the new weapon's colours (the red flame arm for the Flame Wave) hangs in
 * front of him as a hologram, turning over its emitter, for ARM_HOLO_FOR; it
 * grows in and shrinks away. A beam-out clears it at once (`dispose`).
 */
export class ArmHologram {
  readonly root = new Group()
  private readonly arm: Group
  /** The emitter it hangs over: two marks turning against each other, and their light. */
  private readonly rings = [new FloorTell().disc(0.62), new FloorTell().disc(0.42)] as const
  private readonly beam: MeshBasicMaterial
  private t = 0

  constructor(colors: HeroColors, ringColor: string) {
    const vm = buildViewmodel(colors)
    vm.barrier.root.visible = false
    this.arm = vm.root
    // The viewmodel points along -Z; stood up and turned, life-size and more.
    this.arm.scale.setScalar(1.9)
    this.arm.rotation.set(0.35, 0, 0)
    this.root.add(this.arm)
    const c = new Color(ringColor)
    this.rings.forEach((r, k) => {
      r.look('safe', c).mesh.position.y = -0.55 - 0.03 * k
      this.root.add(r.mesh)
    })
    // Its light, gone half way up the arm
    const cone = new CylinderGeometry(0.34, 0.57, 0.6, 40, 1, true).translate(0, -0.25, 0)
    const p = cone.getAttribute('position')
    const lit = new Float32Array(p.count * 3)
    for (let k = 0; k < p.count; k++) lit.fill(p.getY(k) < -0.25 ? 1 : 0, k * 3, k * 3 + 3)
    cone.setAttribute('color', new BufferAttribute(lit, 3))
    this.beam = new MeshBasicMaterial({ color: c, vertexColors: true, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false })
    this.root.add(new Mesh(cone, this.beam))
    this.root.scale.setScalar(0.01)
  }

  /** Hang it at (x, y, z), facing a viewer standing along `yaw`. */
  place(parent: Object3D, x: number, y: number, z: number, yaw: number): void {
    parent.add(this.root)
    this.root.position.set(x, y, z)
    this.root.rotation.y = yaw
  }

  /** One frame; false once its time is up (then `dispose`). */
  update(dt: number): boolean {
    this.t += dt
    const t = this.t
    const k = t < 0.4 ? smooth(t / 0.4) : t > ARM_HOLO_FOR - 0.5 ? smooth((ARM_HOLO_FOR - t) / 0.5) : 1
    this.root.scale.setScalar(Math.max(0.01, k))
    this.arm.rotation.y = t * 1.2
    this.arm.position.y = Math.sin(t * 2) * 0.06
    this.rings[0].set(0, t * 1.4, k)
    this.rings[1].set(0, 40 - t * 2, k)
    this.beam.opacity = (0.13 + 0.03 * Math.sin(t * 6)) * k
    return t < ARM_HOLO_FOR
  }

  dispose(): void {
    this.root.removeFromParent()
    for (const r of this.rings) r.mesh.material.dispose()
    this.beam.dispose()
  }
}
