import { Group, Vector3, type Mesh, type Object3D } from 'three'
import type { CombatPlayer, Enemy, Shot, World } from './world'
import { CELL, type Room } from '../world/levelGen'
import { groundAt, hasLineOfSight, isSolidAt, isSolidCell, resolveCircle } from '../world/nav'
import { terrainBetween } from './leap'
import { RIM_IN, leapAt, rimLeap, rimSpot, type Rim, type RimLeap } from './crimsonExit'
import type { RoomCrane } from './roomCrane'
import { figureRig } from '../models/figureRigs'
import { buildRival, easeRival, newRivalPose, poseRival, type RivalPose } from '../models/rival'
import type { Rig } from '../models/kit'
import { buildBarrier, type BarrierFx } from '../models/barrier'
import { makeBlobShadow } from '../fx/markers'
import { ChargePlasma, Plasma, PlasmaBursts, foeLook, plasmaLook, type PlasmaKind, type PlasmaLook } from '../fx/plasma'
import { SHOT_LOOK } from '../fx/chargedShot'
import { PlasmaLasso, LASSO_COLORS } from '../fx/plasmaLasso'
import { BREATH_JET, PuffJet } from '../fx/houndFire'
import { noteHit } from '../models/motion'
import { pushHud } from '../state/hud'

/**
 * ─── The Crimson, fighting (#236, #237, #238) ───────────────────────────────
 *
 * The red hero nobody names: no machine and no target, a fighter who shares
 * the room with Flux. One body for all three of his fights; who tells him how
 * hard to hit and when to hold still is `sim/crimsonRooms.ts`.
 *
 *  - He moves between PERCHES: spots of the room's floor and the tops of its
 *    platforms. Over level ground he runs or dashes, else he leaps, his
 *    thrusters burning, now and then with a somersault.
 *  - From a perch he does one of four things: a BURST of three quick shots
 *    (now and then in mid-leap), a CHARGED shot, FLAME, and his signature, the
 *    PLASMA LASSO, about every third time: swung over his head, thrown, closed
 *    round the machine and yanked.
 *  - Every shot leaves the mouth of his cannon as he is posed that moment,
 *    flies straight at its own speed and does its damage where it lands. One
 *    that misses did none, and he still owes it.
 *  - He never deals a number of his own: `owed` is what he is due to take off
 *    the machine now, and every hit pays a share of it.
 *  - Machines may turn on him (`prey`): then he reads as "the player" to their
 *    AI. He takes it on his shield or leaps clear; he cannot be hurt.
 *  - Now and then, when asked (`overload`), and for his last blow (`finish`): the
 *    OVERLOAD. He draws it up for OVER_T seconds, runs and leaps with it, nothing
 *    makes him drop it, and the shot finds its machine.
 *  - A fireball of the hound's he meets as Flux should: he stands, waits, and
 *    raises the shield as it is on him. A perfect block: it flies back.
 */

export type CrimsonArm = 'burst' | 'charged' | 'flame' | 'lasso'

/** What his hits do to a machine (`CombatSystem.allyHit`). */
export interface AllyHit { x: number; y: number; z: number; color: string; heavy: boolean; fromX: number; fromZ: number }

export interface CrimsonOpts {
  hit(e: Enemy, dmg: number, o: AllyHit): void
  /** A spot he may not leave the sight of (the tutorial's door); none: anywhere in the room. */
  seen?(x: number, y: number, z: number): boolean
  /** Not on these cells (a door's mouth). */
  avoid?(x: number, z: number): boolean
  /** The level's room cranes: he leaves clear of them. */
  cranes?(): readonly RoomCrane[]
  rng?: () => number
  /** His body, where it is not the game's own choice (the boss lab). */
  rig?: Rig
}

export interface Perch { x: number; y: number; z: number; top: boolean }

const HEIGHT = 1.45
const RUN = 6.8
const DASH = 12.5
/** A stride's phase per metre. */
const GAIT = 2.5
/** The attacks: when each shot goes (s after he takes aim), and the end. */
export const BURST_AT = [0.2, 0.33, 0.46]
const BURST_END = 0.68
export const CHARGE_T = 0.72
const CHARGE_END = 1.1
/** The overload: drawn up this long (s), held for the right moment at most this much
 *  longer; what follows the shot (s); how large it is against his full charge. */
export const OVER_T = 1.7
export const OVER_WAIT = 1.2
const OVER_REST = 0.5
const OVER_SIZE = 1.75
export const FLAME_AIM = 0.25
export const FLAME_T = 0.95
const FLAME_TICK = 0.19
const FLAME_REACH = 5.6
/** The lasso: swung, thrown, held (two yanks), let go (s); its reach (m). */
export const LASSO_SPIN = 0.6
export const LASSO_FLY = 0.24
export const LASSO_HOLD = 0.85
const LASSO_OFF = 0.18
const LASSO_YANKS = [0.18, 0.55]
export const LASSO_REACH = 11
/** How often he picks it. */
export const LASSO_SHARE = 0.34
const BOLTS = 8
/** The shield goes up this long before a fireball is on him (s): a perfect block. */
export const PARRY_RAISE = 0.24
/** …and stays up this long after it. */
const PARRY_HOLD = 0.6
/** The fireball he sent back: its speed (m/s) and colour, and how long it reels from it (s). */
const RETURN_SPEED = 21
const RETURN_COLOR = '#ffd94a'
const RETURN_REEL = 0.75
const SPEED: Record<string, number> = { pellet: 27, charge2: 25, charge3: 23 }
/** His entrance: from this high, in this long (s). */
const DROP_H = 9
export const ENTER_T = 0.75
/** The end of it: the cannon held up (s), then he turns to the wall and crouches (s)… */
const BOW_T = 1.25
const READY_T = 0.45
/** …up on the rim he comes out of the landing, looks back (till LOOK_T), turns and goes (s). */
const RIM_UP = 0.24
const LOOK_T = 1.25
const RIM_T = 1.62
/** Off the rim: out, up, and what pulls him down behind the wall (m/s, m/s²). */
const OFF_V = 5.4
const OFF_UP = 4.4
const OFF_G = 19
/** This far under the rim, all of him, he is out of sight (m). */
const GONE = 2.3

const clamp01 = (u: number): number => Math.max(0, Math.min(1, u))
const smooth = (u: number): number => { const k = clamp01(u); return k * k * (3 - 2 * k) }
const TAU = Math.PI * 2
const wrap = (a: number): number => { let d = a % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d }

interface Bolt { fx: Plasma; kind: PlasmaKind; on: boolean; x: number; y: number; z: number; px: number; py: number; pz: number; vx: number; vy: number; vz: number; t: number; foe: Enemy | null; parts: number; /** His own shot's look; a fireball sent back has its own. */ look: PlasmaLook; back: boolean; seek: boolean }
interface Hop { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t: number; dur: number; h: number; flip: boolean }

const _v = new Vector3()
const _d = new Vector3()
const _m = new Vector3()
const _c = new Vector3()
const _at = { u: 0, h: 0 }

export class Crimson {
  readonly rig: Rig
  readonly group = new Group()
  /** 'away': not here (before he comes, after he left). */
  mode: 'away' | 'stand' | 'run' | 'hop' | 'land' | 'bow' | 'up' | 'rim' | 'off' = 'away'
  x = 0
  y = 0
  z = 0
  yaw = 0
  /** Whom he fights now. */
  foe: Enemy | null = null
  /** The damage he is due to do to `foe`, paid as his hits land. */
  owed = 0
  /** His next attack must be this one (Flux just did the like). */
  cue: CrimsonArm | null = null
  /** He holds his fire (Flux does nothing): he stands, breathes, looks. */
  hold = false
  /** He fights on with nothing owed: a duel for show. */
  spar = false
  /** The end of it: he draws up the overload at once, wherever he is, and that shot is his last. */
  finish = false
  /** His next attack is an overload, for show. */
  overload = false
  /** The overload stays in the cannon a little longer (up to OVER_WAIT). */
  keep = false
  /** He stands his ground and waits for a fireball (`crimsonRooms.ts`). */
  brace = false
  /** His perfect blocks so far. */
  parries = 0
  arm: CrimsonArm | null = null
  /** Attacks begun, by kind (tests, and the mix). */
  readonly tally: Record<CrimsonArm, number> = { burst: 0, charged: 0, flame: 0, lasso: 0 }
  readonly perches: Perch[]
  /** What a machine that hunts him reads as the player. */
  readonly body: World['player']
  readonly vitals: CombatPlayer
  private at = -1
  private last = -1
  private to = -1
  private px = 0
  private py = 0
  private pz = 0
  private t = 0
  private wait = 0
  private hop: Hop | null = null
  private armT = 0
  private fired = 0
  /** What he is at is the overload; when he let go of it (s into it). */
  private giga = false
  private shotAt = 0
  private airShots = 0
  private load = 0
  private vx = 0
  private vz = 0
  private guardT = 0
  private recoil = 0
  private phase = 0
  private spin = 0
  private readonly pose: RivalPose = newRivalPose()
  private readonly bolts: Bolt[] = []
  private readonly bursts = new PlasmaBursts()
  private readonly charge = new ChargePlasma()
  private readonly lasso = new PlasmaLasso()
  private readonly jet = new PuffJet(BREATH_JET, 0.8, 23)
  private readonly shield: BarrierFx
  private readonly shade: Mesh
  private readonly rng: () => number
  private readonly base: number

  constructor(private readonly w: World, readonly room: Room, scene: Object3D, private readonly o: CrimsonOpts) {
    this.rng = o.rng ?? Math.random
    this.rig = o.rig ?? figureRig('crimson') ?? buildRival()
    this.shade = makeBlobShadow(0.55)
    this.shield = buildBarrier({ free: 0.85 })
    this.group.add(this.rig.root, this.shade, this.shield.root, this.charge.root, this.lasso.root, this.jet.points, this.bursts.root)
    for (let k = 0; k < BOLTS; k++) {
      const fx = new Plasma()
      fx.dress(plasmaLook('pellet'), SHOT_LOOK.pellet!.r)
      fx.root.visible = false
      this.group.add(fx.root)
      this.bolts.push({ fx, kind: 'pellet', on: false, x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, t: 0, foe: null, parts: 1, look: plasmaLook('pellet'), back: false, seek: false })
    }
    this.base = this.floorOf(room)
    this.perches = this.findPerches()
    this.body = { x: 0, z: 0, yaw: 0, pitch: 0, y: 0 }
    this.vitals = new Proxy(w.combat, {
      get: (t, k) => (k === 'iframes' || k === 'slideT' ? 0 : k === 'blocking' ? false : Reflect.get(t, k) as unknown),
      set: () => true
    })
    scene.add(this.group)
    this.show(false)
  }

  private floorOf(r: Room): number {
    let y = Infinity
    for (let j = r.z0; j < r.z0 + r.h; j++) for (let i = r.x0; i < r.x0 + r.w; i++) {
      const g = groundAt(this.w.map, (i + 0.5) * CELL, (j + 0.5) * CELL)
      if (g > -50 && g < y) y = g
    }
    return Number.isFinite(y) ? y : 0
  }

  /** Every cell of the room he can stand in the middle of, up or down. */
  private findPerches(): Perch[] {
    const { map, nav } = this.w
    const r = this.room
    const out: Perch[] = []
    for (let j = r.z0; j < r.z0 + r.h; j++) {
      for (let i = r.x0; i < r.x0 + r.w; i++) {
        const x = (i + 0.5) * CELL
        const z = (j + 0.5) * CELL
        if (isSolidCell(nav, i, j) || map.room[j * map.w + i] !== r.id || this.o.avoid?.(x, z)) continue
        const y = groundAt(map, x, z)
        if (y < this.base - 0.6) continue
        const at = resolveCircle(nav, x, z, 0.5)
        if (Math.hypot(at[0] - x, at[1] - z) > 0.05) continue
        out.push({ x, y, z, top: y > this.base + 0.6 })
      }
    }
    return out
  }

  private show(on: boolean): void {
    this.rig.root.visible = this.shade.visible = on
    if (on) return
    this.charge.hide()
    this.lasso.hide()
    this.jet.points.visible = false
    this.shield.root.visible = false
  }

  get here(): boolean { return this.mode !== 'away' }
  /** He is drawing up the overload, or holds it. */
  get charging(): boolean { return this.giga && this.arm === 'charged' && !this.fired }
  /** The overload is in the air. */
  get loosed(): boolean { return this.bolts.some(b => b.on && b.seek) }
  /** In the air (nothing on the floor reaches him). */
  get air(): boolean { return this.mode === 'hop' || this.gone }
  /** On his way out, over the floor for good. */
  private get gone(): boolean { return this.mode === 'up' || this.mode === 'rim' || this.mode === 'off' }

  /** He comes down out of the sky onto the perch nearest (x, z). */
  enter(x: number, z: number): void {
    const n = this.nearest(x, z)
    const p = this.perches[n]
    if (!p) return
    this.stand(n)
    this.mode = 'hop'
    this.to = n
    this.hop = { x0: p.x, y0: p.y + DROP_H, z0: p.z, x1: p.x, y1: p.y, z1: p.z, t: 0, dur: ENTER_T, h: 0, flip: false }
    this.x = this.px = p.x
    this.y = this.py = p.y + DROP_H
    this.z = this.pz = p.z
    this.show(true)
    this.w.sfx('dash', p.x, p.z)
  }

  /** On his spot at once (the show, already going when Flux looks in). */
  stand(n: number): void {
    const p = this.perches[n]
    if (!p) return
    this.at = this.to = n
    this.x = this.px = p.x
    this.y = this.py = p.y
    this.z = this.pz = p.z
    this.mode = 'stand'
    this.wait = 0.2
    this.arm = null
    this.leaving = false
    this.rim = this.leap = null
    this.show(true)
  }

  nearest(x: number, z: number): number {
    let best = -1
    let bd = Infinity
    for (const [n, p] of this.perches.entries()) {
      const d = Math.hypot(p.x - x, p.z - z) + (this.o.seen && !this.o.seen(p.x, p.y, p.z) ? 50 : 0)
      if (d < bd) { bd = d; best = n }
    }
    return best
  }

  /** The fight is won: the cannon raised, then up and away over the walls. */
  bow(): void {
    if (this.mode === 'away' || this.mode === 'bow' || this.gone) return
    this.drop()
    if (this.mode !== 'hop') { this.mode = 'bow'; this.t = 0 }
    this.foe = null
    this.owed = 0
    this.finish = this.overload = this.keep = false
    this.leaving = true
  }

  private leaving = false

  /** Whatever he was at is off (he leaps clear, the fight is over). */
  private drop(): void {
    this.arm = null
    this.giga = false
    this.charge.hide()
    this.lasso.hide()
  }

  /** An attack of a machine that hunts him reached him: his shield takes it. */
  struck(e: Enemy | null, kind: 'melee' | 'aoe' | 'shot', fromX: number, fromZ: number): 'block' | 'miss' {
    if (!this.here || this.mode === 'bow' || this.gone || (this.air && kind !== 'shot')) return 'miss'
    if (this.guardT <= 0.1) this.shield.impact('block')
    this.guardT = 0.5
    if (!this.charging) this.drop()
    this.yaw = Math.atan2(fromX - this.x, fromZ - this.z)
    this.w.sfx('block', this.x, this.z)
    this.w.fx.sparks(this.x + Math.sin(this.yaw) * 0.6, this.y + 1.1, this.z + Math.cos(this.yaw) * 0.6, '#7ff4ff', 9, 5)
    // A body blow throws him back: a leap clear
    if (kind === 'melee' && e && this.mode === 'stand') this.wait = 0
    return 'block'
  }

  /** A fireball met at the last moment: gold, and back where it came from. */
  private parry(s: Shot): void {
    const e = s.source!
    this.parries++
    this.shield.impact('parry')
    this.guardT = PARRY_HOLD
    if (!this.charging) this.drop()
    this.yaw = Math.atan2(e.x - this.x, e.z - this.z)
    const x = this.x + Math.sin(this.yaw) * 0.7
    const y = this.y + 1.2
    const z = this.z + Math.cos(this.yaw) * 0.7
    this.w.sfx('parry', this.x, this.z)
    this.w.fx.flash(x, y, z, RETURN_COLOR, 2, 0.18)
    this.w.fx.sparks(x, y, z, '#fff2a0', 16, 7, 0.18)
    pushHud({ t: 'text', x: this.x, y: this.y + 2.5, z: this.z, key: 'combat.parry', color: RETURN_COLOR })
    const b = this.launch('charge2', x, y, z, e, RETURN_SPEED, 1)
    b.look = foeLook('reflect', RETURN_COLOR)
    b.back = true
    b.fx.dress(b.look, 0.24)
    if (this.mode === 'stand') this.wait = 0.45
  }

  /** His shield is up. */
  get guarding(): boolean {
    return this.guardT > 0
  }

  /** A ball of fire is on its way to him. */
  ballComing(): boolean {
    return ((this.w.shots ?? []) as Shot[]).some(s => s.active && s.owner === 'enemy' && s.source?.prey === this && s.source.attack === 'fireball')
  }

  /** Hostile shots of a machine that hunts him end on his shield. */
  private catchShots(): void {
    if (!this.here || !this.w.shots) return
    for (const s of this.w.shots as Shot[]) {
      if (!s.active || s.owner !== 'enemy' || s.source?.prey !== this || s.kind === 'shell') continue
      const d = Math.hypot(s.x - this.x, s.z - this.z)
      const ball = s.source?.challenge?.spec.id === 'steelHound' && !this.air
      if (ball && d < 0.75 + Math.hypot(s.vx, s.vz) * PARRY_RAISE && !this.arm) this.guardT = Math.max(this.guardT, 0.2)
      if (d > 0.75 || Math.abs(s.y - this.y - 1.1) > 1.3) continue
      s.active = false
      s.sprite.visible = false
      if (s.core) s.core.visible = false
      if (ball) this.parry(s)
      else this.struck(s.source, 'shot', s.x - s.vx, s.z - s.vz)
    }
  }

  /** Time his joints have not been set for (s). */
  private poseT = 0

  /** `pose`: set his joints now; else the time is made up for the next time. */
  update(dt: number, pose = true): void {
    this.px = this.x
    this.py = this.y
    this.pz = this.z
    this.flyBolts(dt)
    this.bursts.update(dt)
    if (!this.here) return
    const foe = this.foe && this.foe.state !== 'dead' && !this.foe.offstage ? this.foe : null
    this.t += dt
    this.guardT = Math.max(0, this.guardT - dt)
    this.recoil = Math.max(0, this.recoil - dt * 6.5)
    this.catchShots()
    if (this.finish && foe && !this.giga && !this.gone && this.mode !== 'bow' && !this.loosed) {
      this.drop()
      this.begin(foe)
    }
    switch (this.mode) {
      case 'stand': this.standing(foe, dt); break
      case 'run': this.running(foe, dt); break
      case 'hop': this.hopping(foe, dt); break
      case 'land':
        this.face(foe, 9, dt)
        if (this.t >= 0.16) { this.mode = 'stand'; this.t = 0 }
        break
      case 'bow':
        this.bowing(dt)
        break
      case 'up': this.rising(dt); break
      case 'rim': this.onRim(dt); break
      case 'off': this.dropping(dt); break
    }
    if (this.arm) this.attack(foe, dt)
    this.vx = (this.x - this.px) / Math.max(1e-4, dt)
    this.vz = (this.z - this.pz) / Math.max(1e-4, dt)
    const b = this.body
    b.x = this.x
    b.z = this.z
    b.y = this.y
    // (Flux looks along −z at yaw 0, he along +z)
    b.yaw = this.yaw + Math.PI
    this.poseT += dt
    if (!pose) return
    this.posed(foe, Math.min(0.12, this.poseT))
    this.poseT = 0
  }

  private face(e: Enemy | null, rate: number, dt: number): void {
    if (e) this.turn(Math.atan2(e.x - this.x, e.z - this.z), rate, dt)
  }

  private turn(want: number, rate: number, dt: number): void {
    const d = wrap(want - this.yaw)
    this.yaw = wrap(this.yaw + Math.max(-rate * dt, Math.min(rate * dt, d)))
  }

  // ─── Where he goes ──────────────────────────────────────────────────────────

  private standing(foe: Enemy | null, dt: number): void {
    this.face(foe, 8, dt)
    if (this.leaving) { this.mode = 'bow'; this.t = 0; return }
    if (this.arm) {
      // (Full, and the machine out of his sight: on with it to where he has it)
      if (foe && this.charging && this.armT >= OVER_T && !this.canHit(this.x, this.y, this.z, foe)) this.go(foe, false)
      return
    }
    this.wait -= dt
    if (this.brace && foe) {
      // In its sight, far enough off to see the fireball come; there he waits for it
      const d = Math.hypot(foe.x - this.x, foe.z - this.z)
      if (this.guardT <= 0 && this.wait <= 0 && (d < foe.def.radius + 2.4 || !this.canHit(this.x, this.y, this.z, foe))) this.go(foe, false)
      return
    }
    const danger = foe ? this.threatened(foe) : false
    if (!foe) return
    if (danger) { this.go(foe, true); return }
    if (this.hold && !this.finish) {
      // Flux does nothing: he stands and looks, and now and then shifts his ground
      if (this.t > 1.25 + this.rng() * 0.25) { this.go(foe, false); this.t = 0 }
      return
    }
    if (this.wait > 0) return
    const clear = this.canHit(this.x, this.y, this.z, foe)
    if (clear && (this.owed >= 1 || this.spar) && this.since !== this.at) this.begin(foe)
    else this.go(foe, false)
  }

  /** The perch he last attacked from: one attack a perch, then he moves on. */
  private since = -1

  /** The machine is about to strike where he stands. */
  private threatened(e: Enemy): boolean {
    if (this.brace || e.prey !== this || e.state !== 'tele' || e.attack === 'fireball' || e.teleDur - e.st > 0.34) return false
    return e.teleRed || this.rng() < 0.03
  }

  private canHit(x: number, y: number, z: number, e: Enemy): boolean {
    return hasLineOfSight(this.w.nav, x, z, e.x, e.z) && !terrainBetween(this.w, x, y + 0.4, z, e.x, (e.floor ?? 0) + e.y + 0.4, e.z)
  }

  private pick(foe: Enemy, far: boolean): number {
    const p = this.w.player
    let best = -1
    let bc = Infinity
    const want = this.cue === 'flame' ? 4.4 : 6.2
    for (const [n, q] of this.perches.entries()) {
      if (n === this.at) continue
      const go = Math.hypot(q.x - this.x, q.z - this.z)
      if (go > 14 || (this.o.seen && !this.o.seen(q.x, q.y, q.z))) continue
      const d = Math.hypot(q.x - foe.x, q.z - foe.z)
      if (d < foe.def.radius + 1.6) continue
      let c = Math.abs(d - want) * (far ? 0.4 : 0.9) + this.rng() * 3.2
      if (far) c -= Math.min(4, d * 0.6)
      if (!this.canHit(q.x, q.y, q.z, foe)) c += 6
      if (Math.hypot(q.x - p.x, q.z - p.z) < 2.6 && Math.abs(q.y - (p.y ?? 0)) < 2) c += 7
      if (n === this.last) c += 3
      if (go < 3.2) c += 1.2
      if (q.top) c -= 1.6
      // Not in Flux's line to the machine
      const vx = foe.x - p.x
      const vz = foe.z - p.z
      const l = Math.hypot(vx, vz) || 1
      const s = ((q.x - p.x) * vx + (q.z - p.z) * vz) / l
      if (s > 0 && s < l && Math.abs((q.x - p.x) * vz - (q.z - p.z) * vx) / l < 1.1) c += 2.5
      if (c < bc && this.way(q)) { bc = c; best = n }
    }
    return best
  }

  /** He gets there: over level floor, or an arc nothing stands in. */
  private way(q: Perch): 'run' | 'hop' | null {
    const { nav, map } = this.w
    const d = Math.hypot(q.x - this.x, q.z - this.z)
    if (!hasLineOfSight(nav, this.x, this.z, q.x, q.z)) return null
    const n = Math.max(2, Math.ceil(d / 0.5))
    let flat = Math.abs(q.y - this.y) < 0.1
    const h = this.rise(d, q.y - this.y)
    for (let k = 1; k < n; k++) {
      const u = k / n
      const x = this.x + (q.x - this.x) * u
      const z = this.z + (q.z - this.z) * u
      const g = groundAt(map, x, z)
      if (Math.abs(g - this.y) > 0.1) flat = false
      if (g > this.y + (q.y - this.y) * u + 4 * h * u * (1 - u) - 0.05) return null
      if (isSolidAt(nav, x, z)) return null
      const at = resolveCircle(nav, x, z, 0.35)
      if (Math.hypot(at[0] - x, at[1] - z) > 0.12) return null
    }
    return flat ? 'run' : 'hop'
  }

  private rise(d: number, up: number): number {
    return 0.9 + d * 0.13 + Math.abs(up) * 0.72
  }

  private go(foe: Enemy, dodge: boolean): void {
    const n = this.pick(foe, dodge)
    const q = this.perches[n]
    this.since = -1
    if (!q) { this.wait = 0.2; return }
    const d = Math.hypot(q.x - this.x, q.z - this.z)
    if (!this.charging) this.drop()
    this.last = this.at
    this.to = n
    this.t = 0
    if (!dodge && this.way(q) === 'run' && (d < 5 || this.rng() < 0.45)) {
      this.mode = 'run'
      this.dash = d > 5
      if (this.dash) this.w.sfx('dash', this.x, this.z)
      return
    }
    this.mode = 'hop'
    this.hop = {
      x0: this.x, y0: this.y, z0: this.z, x1: q.x, y1: q.y, z1: q.z, t: 0, dur: Math.max(0.5, Math.min(0.92, 0.36 + d * 0.052 + Math.abs(q.y - this.y) * 0.04)),
      h: this.rise(d, q.y - this.y), flip: d > 4 && this.rng() < 0.3
    }
    // Now and then he shoots on the way
    this.airShots = !this.arm && !this.hop.flip && !dodge && !this.brace && !this.hold && (this.owed >= 1 || this.spar) && d > 4 && !this.cue && this.rng() < 0.4 ? 2 : 0
    this.w.sfx('jump', this.x, this.z)
    this.dust(0.7)
  }

  private dash = false

  private running(foe: Enemy | null, dt: number): void {
    const q = this.perches[this.to]!
    const dx = q.x - this.x
    const dz = q.z - this.z
    const d = Math.hypot(dx, dz)
    const step = (this.dash ? DASH : RUN) * dt
    this.phase += Math.min(step, d) * GAIT
    this.turn(Math.atan2(dx, dz), 14, dt)
    if (d <= step) {
      this.x = q.x
      this.z = q.z
      this.at = this.to
      this.mode = 'stand'
      this.t = 0
      this.wait = 0.06
      return
    }
    this.x += (dx / d) * step
    this.z += (dz / d) * step
    if (foe && this.threatened(foe)) { this.at = -1; this.go(foe, true) }
  }

  private hopping(foe: Enemy | null, dt: number): void {
    const h = this.hop!
    h.t = Math.min(h.dur, h.t + dt)
    const u = h.t / h.dur
    this.x = h.x0 + (h.x1 - h.x0) * u
    this.z = h.z0 + (h.z1 - h.z0) * u
    this.y = h.y0 + (h.y1 - h.y0) * (h.h ? u : u * u) + 4 * h.h * u * (1 - u)
    if (!h.flip) this.face(foe, u > 0.25 ? 12 : 4, dt)
    if (u < 0.5 || !h.h) this.jets(h.h ? 1 - u : 1)
    if (this.airShots && foe && u > 0.6 - 0.22 * this.airShots + 0.12) {
      this.airShots--
      this.shoot('pellet', foe, 3)
    }
    if (u < 1) return
    this.hop = null
    this.at = this.to
    this.mode = 'land'
    this.t = 0
    this.wait = 0.05
    this.dust(1)
    if (!h.h) {
      // Out of the sky: the floor rings
      this.w.shocks.spawn(this.x, this.y + 0.06, this.z, 2.4, '#e0488f', 0.45)
      this.w.shake(0.18)
      this.w.sfx('stomp', this.x, this.z)
    }
  }

  // ─── The way out: a leap onto the wall's rim, a look back, off it on the far side (`sim/crimsonExit.ts`) ───

  private rim: Rim | null = null
  private leap: RimLeap | null = null
  private readonly from = { x: 0, y: 0, z: 0 }
  /** His speed up, off the rim (m/s). */
  private vUp = 0

  /** Toward Flux while the cannon is up, then to the wall he goes over, and into the crouch. */
  private bowing(dt: number): void {
    if (this.t < BOW_T) { this.turn(Math.atan2(this.w.player.x - this.x, this.w.player.z - this.z), 7, dt); return }
    if (!this.leap) {
      this.rim = rimSpot(this.w, this.room, this.x, this.y, this.z, this.o.cranes?.() ?? [])
      const r = this.rim
      // (No wall to land on: straight up, and out of sight)
      this.leap = r ? rimLeap(r.y - this.y, r.d) : { up: 1.4, g: 30, v: 42, dur: 1.1, pow: 1 }
    }
    const r = this.rim
    if (r) this.turn(Math.atan2(r.nx, r.nz), 10, dt)
    if (this.t > BOW_T + READY_T * 0.55) this.jets(0.8)
    if (this.t < BOW_T + READY_T) return
    this.from.x = this.x
    this.from.y = this.y
    this.from.z = this.z
    this.goTo('up')
    this.w.sfx('liftOff', this.x, this.z)
    this.dust(1.6)
  }

  private goTo(mode: 'up' | 'rim' | 'off' | 'away'): void {
    this.mode = mode
    this.t = 0
    if (mode !== 'away') return
    this.leaving = false
    this.rim = this.leap = null
    this.show(false)
  }

  private rising(dt: number): void {
    const l = this.leap!
    const r = this.rim
    leapAt(l, Math.min(l.dur, this.t), _at)
    this.y = this.from.y + _at.h
    if (r) {
      this.x = this.from.x + (r.x - this.from.x) * _at.u
      this.z = this.from.z + (r.z - this.from.z) * _at.u
      this.turn(Math.atan2(r.nx, r.nz), 10, dt)
    }
    if (this.t < l.up * 0.8) { this.jets(1); this.jets(1) }
    if (this.t < l.dur) return
    if (!r) { this.goTo('away'); return }
    this.x = r.x
    this.y = r.y
    this.z = r.z
    this.goTo('rim')
    this.dust(0.6)
    this.w.sfx('stomp', this.x, this.z)
  }

  private onRim(dt: number): void {
    const r = this.rim!
    const p = this.w.player
    if (this.t > RIM_UP && this.t < LOOK_T) this.turn(Math.atan2(p.x - this.x, p.z - this.z), 8, dt)
    else if (this.t >= LOOK_T) this.turn(Math.atan2(r.nx, r.nz), 11, dt)
    if (this.t < RIM_T) return
    this.goTo('off')
    this.vUp = OFF_UP
    this.w.sfx('jump', this.x, this.z)
    this.dust(0.6)
  }

  private dropping(dt: number): void {
    const r = this.rim!
    this.vUp -= OFF_G * dt
    this.x += r.nx * OFF_V * dt
    this.z += r.nz * OFF_V * dt
    this.y += this.vUp * dt
    this.turn(Math.atan2(r.nx, r.nz), 11, dt)
    if (this.vUp > 0) this.jets(0.7)
    if (this.y < r.y - GONE) this.goTo('away')
  }

  // ─── What he does ───────────────────────────────────────────────────────────

  /** The next attack: Flux's own kind if he asked for one, else his mix. */
  private choose(foe: Enemy): CrimsonArm {
    const d = Math.hypot(foe.x - this.x, foe.z - this.z)
    const lasso = d < LASSO_REACH && (foe.def.fly ?? 0) === 0
    const total = this.tally.burst + this.tally.charged + this.tally.flame + this.tally.lasso
    const cue = this.cue
    this.cue = null
    if (cue && (cue !== 'flame' || d < FLAME_REACH + foe.def.radius)) return cue
    // Held near a third of all he does, and never twice running
    if (lasso && !this.lassoed && this.rng() < (this.tally.lasso < total * LASSO_SHARE ? 0.62 : 0.2)) return 'lasso'
    const r = this.rng()
    if (d < FLAME_REACH && r < 0.4) return 'flame'
    return r < 0.72 ? 'burst' : 'charged'
  }

  /** His last attack was the lasso. */
  lassoed = false

  /** Start one (`as`: this one, for the boss lab and the tests). */
  begin(foe: Enemy, as?: CrimsonArm): void {
    this.giga = this.finish || this.overload
    this.overload = false
    this.arm = this.giga ? 'charged' : as ?? this.choose(foe)
    this.lassoed = this.arm === 'lasso'
    this.tally[this.arm]++
    this.armT = 0
    this.fired = 0
    this.since = this.finish ? -1 : this.at
    this.load = this.owed
    if (this.arm === 'charged') this.w.sfx('charge1', this.x, this.z)
    if (this.arm === 'lasso') this.w.sfx('lassoSpin', this.x, this.z)
  }

  private attack(foe: Enemy | null, dt: number): void {
    this.armT += dt
    const t = this.armT
    const end = (rest: number): void => { this.drop(); this.wait = rest }
    if (!foe && !(this.arm === 'lasso' && t > LASSO_SPIN)) { end(0.3); return }
    if (this.arm === 'burst') {
      if (this.fired < BURST_AT.length && t >= BURST_AT[this.fired]!) { this.fired++; this.shoot('pellet', foe!, BURST_AT.length - this.fired + 1) }
      if (t >= BURST_END) end(0.08)
    } else if (this.arm === 'charged') {
      if (!this.fired && t >= (this.giga ? OVER_T : CHARGE_T) && (!this.giga || this.mayLoose(foe!))) {
        this.fired = 1
        this.shotAt = t
        this.charge.hide()
        this.shoot(this.giga ? 'charge3' : 'charge2', foe!, 1)
      }
      if (this.fired && t >= this.shotAt + (this.giga ? OVER_REST : CHARGE_END - CHARGE_T)) end(0.12)
    } else if (this.arm === 'flame') {
      if (!this.fired && t >= FLAME_AIM) this.w.sfx('flameJet', this.x, this.z)
      const n = Math.floor((t - FLAME_AIM) / FLAME_TICK)
      const all = Math.round(FLAME_T / FLAME_TICK)
      while (t >= FLAME_AIM && this.fired <= n && this.fired < all) {
        this.fired++
        if (Math.hypot(foe!.x - this.x, foe!.z - this.z) < FLAME_REACH + foe!.def.radius + 0.8) {
          this.aimAt(foe!, _c)
          this.pay(foe!, all - this.fired + 1, _c.x, _c.y, _c.z, '#ff9a3a', false)
        }
      }
      if (t >= FLAME_AIM + FLAME_T + 0.2) end(0.1)
    } else if (this.arm === 'lasso') {
      const thrown = LASSO_SPIN + LASSO_FLY
      if (this.fired === 0 && t >= LASSO_SPIN) { this.fired = 1; this.recoil = 0.6; this.w.sfx('lassoThrow', this.x, this.z) }
      for (const [n, at] of LASSO_YANKS.entries()) {
        if (this.fired !== n + 1 || t < thrown + at || !foe) continue
        this.fired++
        this.recoil = 1
        this.aimAt(foe, _c)
        this.pay(foe, LASSO_YANKS.length - n, _c.x, _c.y, _c.z, LASSO_COLORS.glow, true)
        noteHit(foe.mo, foe.anim, 1, foe.x, foe.z, foe.yaw, this.x, this.z, false)
        this.w.sfx('lassoYank', foe.x, foe.z)
        this.w.shake(0.12)
        this.pull(foe)
      }
      if (t >= thrown + LASSO_HOLD + LASSO_OFF) end(0.1)
    }
  }

  /** The overload goes: his feet on the ground, the machine before him, and not too soon (`keep`). */
  private mayLoose(foe: Enemy): boolean {
    return this.mode === 'stand' && (!this.keep || this.armT >= OVER_T + OVER_WAIT) && this.canHit(this.x, this.y, this.z, foe)
  }

  /** The overload lands: the floor rings with it. */
  private burstOf(e: Enemy): void {
    const y = (e.floor ?? 0) + 0.06
    this.w.shocks.spawn(e.x, y, e.z, 5.2, '#b46cff', 0.55)
    this.w.shocks.spawn(e.x, y + 0.02, e.z, 3, '#ffffff', 0.35)
    this.w.fx.flash(_c.x, _c.y, _c.z, '#e3c8ff', 4.2, 0.22)
    this.w.fx.sparks(_c.x, _c.y, _c.z, '#c98bff', 26, 10, 0.26)
    this.w.sfx('explode', e.x, e.z)
    noteHit(e.mo, e.anim, 1, e.x, e.z, e.yaw, this.x, this.z, false)
    this.w.shake(0.55)
  }

  /** Its own fireball in its face: it reels a moment. */
  private reel(e: Enemy): void {
    noteHit(e.mo, e.anim, 1, e.x, e.z, e.yaw, this.x, this.z, false)
    if (e.leap || e.state === 'dead' || e.state === 'alert' || e.state === 'stun') return
    this.w.markers.cancelIf(o => o === e)
    e.ring.visible = false
    e.state = 'stun'
    e.st = 0
    e.stunT = RETURN_REEL
    e.stunAge = 0
  }

  /** A yank: the machine dragged a hand's width his way. */
  private pull(e: Enemy): void {
    if (e.rooted || e.leap || e.state === 'act') return
    const d = Math.hypot(this.x - e.x, this.z - e.z)
    if (d < e.def.radius + 2) return
    e.tug = { x: (this.x - e.x) / d, z: (this.z - e.z) / d, t: 0.16 }
  }

  /** A share of what he owes, landed: `left` hits of this attack still to come, this one among them. */
  private pay(e: Enemy, left: number, x: number, y: number, z: number, color: string, heavy: boolean, over = false): void {
    // (At the end of it nothing of his counts but the overload)
    const n = this.finish && !over ? 0 : Math.min(this.owed, Math.ceil(this.owed / Math.max(1, left)))
    const d = Math.hypot(e.x - this.x, e.z - this.z) || 1
    const r = Math.min(0.7, e.def.hitR * 0.6)
    const o: AllyHit = { x: x + ((this.x - e.x) / d) * r, y, z: z + ((this.z - e.z) / d) * r, color, heavy, fromX: this.x, fromZ: this.z }
    if (n >= 1) this.owed -= n
    this.o.hit(e, n >= 1 ? n : 0, o)
  }

  private aimAt(e: Enemy, out: Vector3): Vector3 {
    return out.set(e.x, (e.floor ?? 0) + e.y + e.def.aimY, e.z)
  }

  /** The mouth of his cannon in the world, as he stands posed now. */
  muzzle(out: Vector3): Vector3 {
    this.rig.root.position.set(this.x, this.y, this.z)
    this.rig.root.rotation.y = this.yaw
    this.rig.root.updateWorldMatrix(true, true)
    return this.rig.bones.muzzle!.getWorldPosition(out)
  }

  private shoot(kind: 'pellet' | 'charge2' | 'charge3', foe: Enemy, parts: number): void {
    this.muzzle(_m)
    const b = this.launch(kind, _m.x, _m.y, _m.z, foe, SPEED[kind]!, parts)
    b.seek = this.giga
    b.fx.dress(b.look, SHOT_LOOK[kind]!.r * (kind === 'pellet' ? 1.15 : b.seek ? OVER_SIZE : 1))
    this.recoil = kind === 'pellet' ? 0.55 : 1
    this.bursts.spawn(plasmaLook(kind), _m.x, _m.y, _m.z, kind === 'pellet' ? 0.7 : 0.55, 0.1)
    this.w.sfx(kind === 'pellet' ? 'shoot' : kind === 'charge2' ? 'chargeShot' : 'chargeShotBig', this.x, this.z)
    if (kind !== 'pellet') this.w.fx.sparks(_m.x, _m.y, _m.z, kind === 'charge3' ? '#c98bff' : '#8df0ff', 10, 6, 0.16)
  }

  /** A bolt of his on its way from (x, y, z) to where the machine will be. */
  private launch(kind: PlasmaKind, x: number, y: number, z: number, foe: Enemy, v: number, parts: number): Bolt {
    const b = this.bolts.find(q => !q.on) ?? this.bolts[0]!
    _m.set(x, y, z)
    this.aimAt(foe, _c)
    // Where it will be when the shot is there
    const t = _m.distanceTo(_c) / v
    const lead = foe.state === 'dead' ? 0 : 60 * t
    _c.x += (foe.x - foe.px) * lead
    _c.z += (foe.z - foe.pz) * lead
    _d.subVectors(_c, _m).normalize()
    b.on = true
    b.kind = kind
    b.look = plasmaLook(kind)
    b.back = b.seek = false
    b.x = b.px = _m.x
    b.y = b.py = _m.y
    b.z = b.pz = _m.z
    b.vx = _d.x * v
    b.vy = _d.y * v
    b.vz = _d.z * v
    b.t = 0
    b.foe = foe
    b.parts = parts
    return b
  }

  private flyBolts(dt: number): void {
    for (const b of this.bolts) {
      if (!b.on) continue
      b.px = b.x
      b.py = b.y
      b.pz = b.z
      b.t += dt
      if (b.seek && b.foe && b.foe.state !== 'dead') {
        this.aimAt(b.foe, _c)
        const k = Math.hypot(b.vx, b.vy, b.vz) / (Math.hypot(_c.x - b.x, _c.y - b.y, _c.z - b.z) || 1)
        b.vx = (_c.x - b.x) * k
        b.vy = (_c.y - b.y) * k
        b.vz = (_c.z - b.z) * k
      }
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.z += b.vz * dt
      const e = b.foe
      if (e && e.state !== 'dead' && !e.offstage) {
        this.aimAt(e, _c)
        const r = e.def.hitR + 0.25
        // Along this step: it is fast
        _d.set(b.x - b.px, b.y - b.py, b.z - b.pz)
        const l2 = _d.lengthSq() || 1
        const u = clamp01(((_c.x - b.px) * _d.x + (_c.y - b.py) * _d.y + (_c.z - b.pz) * _d.z) / l2)
        const hx = b.px + _d.x * u
        const hy = b.py + _d.y * u
        const hz = b.pz + _d.z * u
        if ((hx - _c.x) ** 2 + (hy - _c.y) ** 2 + (hz - _c.z) ** 2 < r * r) {
          b.on = false
          this.bursts.spawn(b.look, hx, hy, hz, b.kind === 'pellet' ? 1 : b.seek ? 2 : 1.1)
          if (b.back) this.reel(e)
          if (b.seek) this.burstOf(e)
          this.pay(e, b.parts, _c.x, _c.y, _c.z, b.kind === 'pellet' || b.back ? '#ffd94a' : b.kind === 'charge2' ? '#5fe0ff' : '#b46cff', b.kind !== 'pellet', b.seek)
          if (b.kind !== 'pellet') this.w.shake(b.kind === 'charge3' ? 0.35 : 0.12)
          continue
        }
      }
      if (b.t > 1.4 || isSolidAt(this.w.nav, b.x, b.z) || b.y < groundAt(this.w.map, b.x, b.z)) {
        b.on = false
        if (b.t <= 1.4) this.bursts.spawn(b.look, b.px, b.py, b.pz, 0.6, 0.5, true)
      }
    }
  }

  // ─── How he looks ───────────────────────────────────────────────────────────

  private dust(k: number): void {
    for (let n = 0; n < 10 * k; n++) {
      const a = (n / (10 * k)) * TAU
      this.w.fx.emit({ x: this.x, y: this.y + 0.1, z: this.z, vx: Math.cos(a) * 2.4, vy: 0.5, vz: Math.sin(a) * 2.4, color: '#c8d4f0', size: 0.24, sizeEnd: 0.5, life: 0.32, drag: 3 })
    }
  }

  private jets(k: number): void {
    if (this.rng() > 0.55 * k + 0.1) return
    this.w.fx.emit({
      x: this.x - Math.sin(this.yaw) * 0.24, y: this.y + 1.05, z: this.z - Math.cos(this.yaw) * 0.24, vx: this.vx * 0.2, vy: -3.6, vz: this.vz * 0.2,
      color: this.rng() < 0.5 ? '#ffb040' : '#ff6a2a', size: 0.22, sizeEnd: 0.04, life: 0.24
    })
  }

  private posed(foe: Enemy | null, dt: number): void {
    const p = this.pose
    const ease = (v: number, to: number, r: number): number => v + (to - v) * Math.min(1, r * dt)
    const t = this.armT
    const a = this.arm
    const run = this.mode === 'run'
    const h = this.hop
    const u = h ? h.t / h.dur : 0
    let aim = 0
    let charge = 0
    let triumph = 0
    if (a === 'burst') aim = 1
    else if (a === 'charged') { aim = 1; charge = this.fired ? 0 : clamp01(t / (this.giga ? OVER_T : CHARGE_T)) }
    else if (a === 'flame') { aim = 1; charge = t < FLAME_AIM + FLAME_T ? 0.35 : 0 }
    else if (a === 'lasso') {
      // The arm goes up with the noose and comes down with the throw
      triumph = t < LASSO_SPIN - 0.05 ? 0.92 : 0
      aim = t < LASSO_SPIN - 0.05 ? 0 : 1
    } else if (this.airShots || (h && this.recoil > 0)) aim = 1
    const bow = this.mode === 'bow'
    if (bow) triumph = smooth((this.t - 0.15) / 0.4) * (1 - smooth((this.t - BOW_T + 0.2) / 0.25))
    // Out over the wall: legs drawn up in the rise, reaching for the rim; the landing taken in the knees
    const up = this.mode === 'up' ? clamp01(this.t / this.leap!.dur) : 0
    const flight = this.mode === 'up' ? (up < 0.86 ? 0.35 + 0.65 * smooth(up / 0.45) : 0.35) : this.mode === 'off' ? 0.85 : 0
    const squat = bow ? smooth((this.t - BOW_T - 0.12) / 0.22) : this.mode === 'up' ? (up > 0.9 ? 0.5 : 0)
      : this.mode === 'rim' ? (this.t < RIM_UP ? 1 : this.t > RIM_T - 0.2 ? 0.8 : 0) : 0
    const push = bow ? 0.7 * smooth((this.t - BOW_T - 0.2) / 0.2) : this.mode === 'up' ? (this.t < this.leap!.up * 0.8 ? 1 : 0.25) : this.mode === 'off' && this.vUp > 0 ? 0.8 : 0
    if (this.hold && !a && this.mode === 'stand') aim = 0
    else if (this.mode === 'stand' && !a && foe && !this.leaving) aim = 0.55
    p.run = ease(p.run, run && !this.dash ? 1 : 0, 14)
    p.dash = ease(p.dash, run && this.dash ? 1 : 0, 16)
    p.phase = this.phase
    p.jump = ease(p.jump, h ? Math.min(1, 1.25 * Math.sin(Math.PI * Math.min(1, u + 0.1)) + (h.h ? 0 : 0.5)) : flight, 18)
    p.crouch = ease(p.crouch, this.mode === 'land' ? 0.85 : h && u < 0.1 ? 0.5 : squat, 20)
    p.thrust = ease(p.thrust, h && (u < 0.55 || !h.h) ? 1 : run && this.dash ? 0.8 : push, 16)
    p.flip = h?.flip ? TAU * smooth((u - 0.12) / 0.7) : 0
    p.aim = ease(p.aim, aim, 18)
    p.charge = ease(p.charge, charge, 16)
    p.recoil = this.recoil
    p.guard = ease(p.guard, this.guardT > 0 ? 1 : 0, 22)
    p.triumph = ease(p.triumph, triumph, 13)
    if (foe) {
      this.aimAt(foe, _c)
      p.pitch = ease(p.pitch, Math.atan2(_c.y - this.y - HEIGHT, Math.max(1, Math.hypot(_c.x - this.x, _c.z - this.z))), 14)
    }
    p.time += dt
    poseRival(this.rig, p)
    easeRival(this.rig, dt)
    this.weapons(foe, dt, p.time)
  }

  /** What hangs on his cannon this moment: the charge, the flame, the lasso. */
  private weapons(foe: Enemy | null, dt: number, time: number): void {
    const a = this.arm
    const t = this.armT
    if (a) this.muzzle(_m)
    const flaming = a === 'flame' && t >= FLAME_AIM && t < FLAME_AIM + FLAME_T && !!foe
    if (flaming) {
      this.aimAt(foe!, _c)
      _d.subVectors(_c, _m).normalize()
    }
    this.jet.update(dt, _m, _d, flaming ? 1 : 0, this.y)
    if (a === 'charged' && !this.fired) {
      const k = clamp01(t / (this.giga ? OVER_T : CHARGE_T))
      const lvl = this.giga ? (k > 0.66 ? 3 : k > 0.35 ? 2 : k > 0.12 ? 1 : 0) : k > 0.7 ? 2 : k > 0.2 ? 1 : 0
      this.charge.pose({ level: lvl, toL1: clamp01(k / 0.2), toL2: clamp01((k - 0.2) / 0.5), toL3: this.giga ? clamp01((k - 0.35) / 0.31) : 0, perfect: false, late: false }, dt, this.giga ? 2.6 + 2.2 * k : 2.6)
      if (this.giga && this.rng() < dt * 45) this.drawIn(k)
      this.charge.root.position.copy(_m)
      this.charge.root.rotation.y = this.yaw
    } else this.charge.root.visible = false
    if (a !== 'lasso') { this.lasso.hide(); return }
    const thrown = LASSO_SPIN + LASSO_FLY
    if (t < LASSO_SPIN) this.lasso.spin(_m, smooth(t / (LASSO_SPIN * 0.7)), time)
    else if (foe) {
      this.aimAt(foe, _c)
      _c.y -= foe.def.aimY * 0.2
      const girth = foe.def.radius * 1.02
      if (t < thrown) {
        const k = (t - LASSO_SPIN) / LASSO_FLY
        _v.set(_m.x, _m.y + 0.85, _m.z).lerp(_c, k)
        _v.y += Math.sin(Math.PI * k) * 0.9
        this.lasso.fly(_m, _v, 1.05 + (girth * 1.35 - 1.05) * k, k, time)
      } else {
        const s = t - thrown
        const tug = LASSO_YANKS.some(y => s >= y - 0.04 && s < y + 0.16) ? 1 : 0.45
        this.lasso.hold(_m, _c, girth * (1.35 - 0.35 * smooth(s / 0.12)), tug, 1 - clamp01((s - LASSO_HOLD) / LASSO_OFF), time)
        if (s < LASSO_HOLD && this.rng() < dt * 40) {
          const q = this.rng() * TAU
          this.w.fx.emit({ x: _c.x + Math.cos(q) * girth, y: _c.y, z: _c.z + Math.sin(q) * girth, vx: Math.cos(q) * 2, vy: 1.6, vz: Math.sin(q) * 2, color: this.rng() < 0.4 ? LASSO_COLORS.bead : LASSO_COLORS.glow, size: 0.16, sizeEnd: 0.03, life: 0.25 })
        }
      }
    } else this.lasso.hide()
  }

  /** A spark drawn into the mouth of the cannon (at `_m`). */
  private drawIn(k: number): void {
    const a = this.rng() * TAU
    const up = (this.rng() - 0.35) * 1.6
    const r = 0.9 + 0.8 * k
    this.w.fx.emit({
      x: _m.x + Math.cos(a) * r, y: _m.y + up * r, z: _m.z + Math.sin(a) * r, vx: -Math.cos(a) * r * 3.4, vy: -up * r * 3.4, vz: -Math.sin(a) * r * 3.4,
      color: this.rng() < 0.4 ? '#ffffff' : '#c98bff', size: 0.16, sizeEnd: 0.05, life: 0.28
    })
  }

  sync(alpha: number, dt: number, time: number): void {
    for (const b of this.bolts) {
      b.fx.root.visible = b.on
      if (b.on) b.fx.pose(b.px + (b.x - b.px) * alpha, b.py + (b.y - b.py) * alpha, b.pz + (b.z - b.pz) * alpha, b.vx, b.vy, b.vz, Math.min(1, 0.45 + b.t * 9), time)
    }
    if (!this.here) return
    const x = this.px + (this.x - this.px) * alpha
    const y = this.py + (this.y - this.py) * alpha
    const z = this.pz + (this.z - this.pz) * alpha
    this.rig.root.position.set(x, y, z)
    this.rig.root.rotation.y = this.yaw
    // (Past the wall's face the ground is its top)
    const r = this.gone ? this.rim : null
    const g = r && (x - r.x) * r.nx + (z - r.z) * r.nz > -RIM_IN ? r.y : groundAt(this.w.map, x, z)
    const high = Math.max(0, y - g)
    this.shade.visible = g > -50 && high < 6 && this.mode !== 'off'
    this.shade.position.set(x, g + 0.03, z)
    this.shade.scale.setScalar(0.55 * (1 - Math.min(0.6, high * 0.15)))
    // The shield, before his off hand
    const up = this.guardT > 0
    this.shield.root.position.set(x + Math.sin(this.yaw) * 0.45, y + 1.15, z + Math.cos(this.yaw) * 0.45)
    this.shield.root.rotation.y = this.yaw + Math.PI
    this.shield.update(dt, up, 1, time)
  }

  /** Drawn at all (his room is in view). */
  cull(on: boolean): void {
    this.group.visible = on
  }

  /** He is in the picture, as far as his room goes. */
  get drawn(): boolean {
    return this.group.visible && this.rig.root.visible
  }

  dispose(): void {
    for (const b of this.bolts) b.fx.dispose()
    this.lasso.dispose()
    this.jet.dispose()
    this.group.removeFromParent()
    this.rig.mesh.geometry.dispose()
    this.rig.material.dispose()
    this.rig.glowMaterial.dispose()
  }
}

/**
 * The world as a machine that hunts him sees it: he is the player there. Its
 * attacks look for him, land on his shield, and its shots fly at his height;
 * all else is the real world's.
 */
export const preyWorld = (w: World, c: Crimson): World => {
  const bound = new Map<PropertyKey, unknown>()
  return new Proxy(w, {
    get: (t, k) => {
      if (k === 'player') return c.body
      if (k === 'combat') return c.vitals
      if (k === 'hitPlayer') return (e: Enemy | null, _n: number, o: { kind: 'melee' | 'aoe' | 'shot'; fromX: number; fromZ: number }) => c.struck(e, o.kind, o.fromX, o.fromZ)
      if (k === 'fireEnemyShot') {
        return (e: Enemy, x: number, y: number, z: number, dx: number, _dy: number, dz: number, speed: number, dmg: number) => {
          const y0 = y + (e.floor ?? 0)
          const d = Math.max(1, Math.hypot(c.x - x, c.z - z))
          const l = Math.hypot(dx, dz) || 1
          const rise = (c.y + 1.1 - y0) / d
          const n = Math.hypot(1, rise)
          t.fireEnemyShot(e, x, y0, z, dx / l / n, rise / n, dz / l / n, speed, dmg, true)
        }
      }
      const v = Reflect.get(t, k, t) as unknown
      if (typeof v !== 'function') return v
      let f = bound.get(k)
      if (!f) bound.set(k, f = (v as (...a: unknown[]) => unknown).bind(t))
      return f
    },
    set: (t, k, v) => Reflect.set(t, k, v, t)
  })
}
