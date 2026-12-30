import { CircleGeometry, Color, Group, Mesh, MeshBasicMaterial, NormalBlending, type Object3D } from 'three'
import { DrawBatch } from './drawBatch'
import { glowTexture } from '../world/textures'
import { FloorRing, FloorTell, type TellKind } from './floorTell'
import { TELE_ORANGE, TELE_RED } from './teleRing'
import { PLATE_TOP } from '../sim/constants'

/**
 * Telegraph rings (over an attacking enemy: `teleRing.ts`), floor markers (where
 * a leap / shell will land), shock rings (a landing's shockwave) and the
 * enemies' blob shadows. All pooled.
 */

export { TELE_ORANGE, TELE_RED, TELE_WHITE, makeTeleRing, setTeleRing } from './teleRing'

/** A cancelled marker's fade-out (s): gone promptly, but not in a snap. */
export const MARKER_FADE = 0.18

interface Mark {
  tell: FloorTell
  t: number
  dur: number
  hold: number
  active: boolean
  owner: object | null
  fade: number
  /** The floor under it (m). */
  floor: number
  /** Drawn anew every tick by its owner (`aim`): how near the strike is, and
   *  how long it stays without a word from it (s; 0: an ordinary mark). */
  k: number
  left: number
  calm: boolean
  /** Whose strike it was as it was laid, its shape, and whether the one watched stood in it. */
  by: object | null
  r: number
  long: number
  half: number
  halfEnd: number
  held: boolean
}
/** What an aimed mark looks like: a lane (`long`, `half`, `halfEnd`) or a disc (`r`). */
export interface AimShape { long?: number; half?: number; halfEnd?: number; r?: number; kind?: TellKind; calm?: boolean }
/** An aimed mark goes when its owner has said nothing for this long (s). */
const AIM_LEFT = 0.09
/** `kind`: what the mark says (orange: `block`, else `danger`). `hold`: the
 *  strike lasts this long (s) at the end of `dur`: the mark is full by then.
 *  `blast`: a disc with arrows out of its middle. */
export interface MarkOpts { kind?: TellKind; hold?: number; blast?: boolean }

/** A mark's place in the drawing order while it lies on water or on a plate. */
const AFLOAT = 6

/** The marks where something will strike (`floorTell.ts`): discs and lanes. */
export class FloorMarkers {
  readonly root = new Group()
  /** `owner`: the machine whose wind-up it marks, while the strike is still
   *  its to cancel (null once launched, or for a hazard nobody owns).
   *  `fade` > 0: cancelled, fading out over that many seconds. */
  private pool: Mark[] = []
  /** The climb: the floor height under a marker (a ledge, a walkway). Null
   *  on a flat map, where every marker lies at y = 0. */
  floorY: ((x: number, z: number) => number) | null = null

  /** How deep water stands on the floor (height `y`) at (x, z) (m; 0: dry): a mark lies on it. */
  water: ((x: number, y: number, z: number) => number) | null = null

  /** How high a thin plate (a magnet strip, a shock panel) stands on the floor
   *  `y` anywhere in x0..x1, z0..z1 (m; 0: none): a mark lies on top of it. */
  plate: ((x0: number, z0: number, x1: number, z1: number, y: number) => number) | null = null
  /** Whom the strikes are meant for, and what to call when one he stood in
   *  comes down without him (`sim/foresight.ts`: a real dodge). */
  watched: { x: number; z: number } | null = null
  onEscaped: ((by: object) => void) | null = null

  private readonly box: [number, number, number, number] = [0, 0, 0, 0]

  constructor() {
    // One from the start: its shader is built behind the loading screen.
    this.grow()
  }

  private grow(): Mark {
    const m: Mark = { tell: new FloorTell(), t: 0, dur: 1, hold: 0, active: false, owner: null, fade: 0, floor: 0, k: 0, left: 0, calm: false, by: null, r: 0, long: 0, half: 0, halfEnd: 0, held: false }
    this.root.add(m.tell.mesh)
    this.pool.push(m)
    return m
  }

  private start(x: number, z: number, yaw: number, dur: number, owner: object | null, color: Color, o?: MarkOpts): Mark {
    const m = this.pool.find(p => !p.active) ?? this.grow()
    m.active = true
    m.owner = owner
    m.by = o?.kind === 'safe' ? null : owner
    m.held = false
    m.fade = 0
    m.t = 0
    m.dur = dur
    m.hold = o?.hold ?? 0
    m.left = 0
    m.k = 0
    m.calm = false
    // A Master's charged blast (#188) wears its element; every other, red.
    m.tell.look(o?.kind ?? (color === TELE_ORANGE ? 'block' : 'danger'), color)
    m.floor = this.floorY ? Math.max(-60, this.floorY(x, z)) : 0
    m.tell.mesh.position.set(x, m.floor + 0.03, z)
    this.lift(m)
    m.tell.mesh.rotation.y = yaw
    m.tell.set(0, 0)
    return m
  }

  private shape(m: Mark, r: number, long: number, half: number, halfEnd = half): void {
    m.r = r
    m.long = Math.max(0.3, long)
    m.half = half
    m.halfEnd = halfEnd
  }

  /** Whether the one watched stands in it. */
  private holds(m: Mark): boolean {
    if (!this.watched) return false
    const p = m.tell.mesh.position
    const dx = this.watched.x - p.x
    const dz = this.watched.z - p.z
    if (m.r) return dx * dx + dz * dz < m.r * m.r
    const yaw = m.tell.mesh.rotation.y
    const along = dx * Math.sin(yaw) + dz * Math.cos(yaw)
    const f = along / m.long
    return f > 0 && f < 1 && Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) < m.half + (m.halfEnd - m.half) * f
  }

  /** Its strike came: gone past him, if he had stood in it. */
  private struck(m: Mark): void {
    if (m.by && m.held) this.onEscaped?.(m.by)
    m.by = null
  }

  /** `owner`: the machine winding up the strike it marks. If it dies or is
   *  stunned before the strike leaves (`cancelIf`), the marker fades out;
   *  `release` hands it over to the shell in flight, which still lands. */
  spawn(x: number, z: number, r: number, dur: number, owner: object | null = null, color: Color = TELE_RED, o?: MarkOpts): void {
    const m = this.start(x, z, 0, dur, owner, color, o)
    m.tell.disc(r, o?.blast)
    m.r = r
  }

  /** A lane from (x0, z0) to (x1, z1), `half` m to each side (`halfEnd` at its end). */
  lane(x0: number, z0: number, x1: number, z1: number, half: number, dur: number, owner: object | null = null, color: Color = TELE_RED, o?: MarkOpts & { halfEnd?: number }): void {
    const m = this.start((x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0), dur, owner, color, o)
    this.shape(m, 0, Math.hypot(x1 - x0, z1 - z0), half, o?.halfEnd)
    const mark = m.tell.lane(m.long, half, o?.halfEnd)
    // (It lies as high as the floor half way down it)
    mark.mesh.position.x = x0
    mark.mesh.position.z = z0
  }

  /**
   * The mark of an attack that is still being aimed, or that travels with its
   * machine: called every tick, from (x, z) along `yaw`, `k` 0 → 1 to the
   * strike. A rush's lane follows Flux until the machine goes; from then on
   * `keep` holds it where it lies, full, for as long as the run lasts.
   */
  aim(owner: object, x: number, z: number, yaw: number, k: number, s: AimShape): void {
    let m = this.pool.find(p => p.active && p.left > 0 && p.owner === owner)
    const color = s.kind === 'block' ? TELE_ORANGE : TELE_RED
    if (!m) m = this.start(x, z, yaw, 1, owner, color, { kind: s.kind ?? 'danger' })
    else {
      m.tell.look(s.kind ?? 'danger', color)
      m.floor = this.floorY ? Math.max(-60, this.floorY(x, z)) : 0
      m.tell.mesh.position.set(x, m.floor + 0.03, z)
      m.tell.mesh.rotation.y = yaw
    }
    this.shape(m, s.r ?? 0, s.long ?? 1, s.half ?? 0.5, s.halfEnd)
    if (s.r) m.tell.disc(s.r)
    else m.tell.lane(m.long, m.half, s.halfEnd)
    m.k = k
    m.left = AIM_LEFT
    m.calm = !!s.calm
  }

  /** The run is on: its aimed lane stays where it lies, full. */
  keep(owner: object): void {
    const m = this.pool.find(p => p.active && p.left > 0 && p.owner === owner)
    if (!m) return
    m.k = 1
    m.left = AIM_LEFT
  }

  /** The strike at (x, z) has left its owner (a shell launched): its marker
   *  is no longer the owner's to cancel. The owned marker nearest the spot. */
  release(owner: object, x: number, z: number): void {
    let best: Mark | null = null
    let bd = 1
    for (const m of this.pool) {
      if (!m.active || m.owner !== owner) continue
      const p = m.tell.mesh.position
      const d = Math.hypot(p.x - x, p.z - z)
      if (d < bd) { bd = d; best = m }
    }
    if (best) best.owner = null
  }

  /** Cancel the owned markers whose owner `gone` says will never strike
   *  (dead, stunned, removed): each fades out over MARKER_FADE. */
  cancelIf(gone: (owner: object) => boolean): void {
    for (const m of this.pool) {
      if (!m.active || !m.owner || m.fade > 0 || !gone(m.owner)) continue
      // (A run already on that a wall ended)
      if (m.left > 0 && m.k >= 1) this.struck(m)
      m.owner = null
      m.fade = MARKER_FADE
    }
  }

  /** Markers still showing (fading ones included): for tests. */
  get live(): number {
    return this.pool.filter(m => m.active).length
  }

  /** On the water, over the water (which hides nothing by depth); on a plate
   *  it reaches, over the plate and its own arrows. */
  private lift(m: Mark): void {
    const p = m.tell.mesh.position
    const deep = this.water?.(p.x, m.floor, p.z) ?? 0
    let up = deep > 0.01 ? deep + 0.06 : 0.03
    let over = deep > 0.01
    if (this.plate) {
      m.tell.covers(this.box)
      const h = this.plate(...this.box, m.floor)
      if (h > 0) {
        up = Math.max(up, h + 0.03)
        over = true
      }
    }
    p.y = m.floor + up
    m.tell.mesh.renderOrder = over ? AFLOAT : 1
  }

  update(dt: number, time: number): void {
    for (const m of this.pool) {
      if (!m.active) continue
      this.lift(m)
      if (m.fade > 0) m.fade -= dt
      else m.t += dt
      if (m.left > 0 && m.fade <= 0 && m.owner) {
        m.left -= dt
        // A lane that follows him holds him until it sets off
        if (m.k >= 1 && !m.held) m.held = this.holds(m)
        if (m.left > 0) m.tell.set(m.k, time, Math.min(1, 0.35 + m.t * 8), m.calm)
        else {
          if (m.k >= 1) this.struck(m)
          m.owner = null
          m.fade = MARKER_FADE
        }
        continue
      }
      if (m.by && !m.held && m.fade <= 0) m.held = this.holds(m)
      const faded = m.owner === null && m.fade < 0
      if (faded || (m.fade <= 0 && m.t >= m.dur)) {
        if (!faded && !this.holds(m)) this.struck(m)
        this.end(m)
        continue
      }
      // It opens in a blink, not in a snap
      const show = m.fade > 0 ? m.fade / MARKER_FADE : Math.min(1, 0.35 + m.t * 8)
      m.tell.set(m.k || m.t / Math.max(0.05, m.dur - m.hold), time, show)
    }
  }

  private end(m: Mark): void {
    m.active = false
    m.owner = null
    m.fade = 0
    m.tell.hide()
  }

  clear(): void {
    for (const m of this.pool) this.end(m)
  }
}

export class ShockRings {
  readonly root = new Group()
  private pool: Array<{ ring: FloorRing; t: number; dur: number; r: number; active: boolean; linear: boolean }> = []

  constructor() {
    // One from the start: its shader is built behind the loading screen, not
    // by the first ring of a fight.
    this.grow()
  }

  private grow(): (typeof this.pool)[number] {
    const m = { ring: new FloorRing(), t: 0, dur: 0, r: 0, active: false, linear: false }
    this.root.add(m.ring.mesh)
    this.pool.push(m)
    return m
  }

  spawn(x: number, y: number, z: number, r: number, color: string, dur = 0.45, linear = false): void {
    const m = this.pool.find(p => !p.active) ?? this.grow()
    m.ring.look(color, linear)
    m.active = true
    m.linear = linear
    m.t = 0
    m.dur = dur
    m.r = r
    m.ring.mesh.position.set(x, y, z)
    m.ring.set(0.2, 0)
    m.ring.mesh.visible = true
  }

  /** A ring that expands at a CONSTANT speed — drawn exactly where the boss
   *  hazard it represents is, so dodging reads truthfully. */
  spawnLinear(x: number, z: number, speed: number, maxR: number, color: string): void {
    // (Over the magnet strips and shock panels too)
    this.spawn(x, PLATE_TOP + 0.03, z, maxR, color, maxR / speed, true)
  }

  update(dt: number): void {
    for (const m of this.pool) {
      if (!m.active) continue
      m.t += dt
      const k = m.t / m.dur
      if (k >= 1) {
        m.active = false
        m.ring.mesh.visible = false
        continue
      }
      m.ring.set(m.r * (m.linear ? k : 1 - Math.pow(1 - k, 2)) + (m.linear ? 0 : 0.2), k)
    }
  }
}

let shadowMat: MeshBasicMaterial | null = null
let manyMat: MeshBasicMaterial | null = null
let shadowGeo: CircleGeometry | null = null
/** Soft blob shadow under a character (no shadow maps anywhere). */
export const makeBlobShadow = (r: number): Mesh => {
  if (!shadowMat) {
    shadowMat = new MeshBasicMaterial({
      map: glowTexture(), color: new Color('#000000'), transparent: true, opacity: 0.32,
      depthWrite: false, blending: NormalBlending, toneMapped: false
    })
    shadowGeo = new CircleGeometry(1, 20)
  }
  const m = new Mesh(shadowGeo!, shadowMat)
  m.rotation.x = -Math.PI / 2
  m.position.y = 0.02
  m.scale.setScalar(r)
  m.renderOrder = 1
  return m
}
/** The same for many at once (`drawBatch.ts`). */
export const shadowBatch = (parent: Object3D): DrawBatch => {
  makeBlobShadow(1)
  return new DrawBatch(parent, shadowGeo!, manyMat ??= shadowMat!.clone(), 48, 1)
}
