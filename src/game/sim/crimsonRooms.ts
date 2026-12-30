import type { Object3D } from 'three'
import type { Enemy, World } from './world'
import { CELL, cellCenter, type Room } from '../world/levelGen'
import { hasLineOfSight, groundAt } from '../world/nav'
import { Crimson, ENTER_T, type AllyHit, type CrimsonArm } from './crimson'
import { terrainBetween } from './leap'
import { startMiniBoss } from './miniBosses'
import type { RoomCrane } from './roomCrane'
import type { HoundMem } from './miniBoss/steelHound'

/**
 * ─── The Crimson's two fights (#236, #238) ─────────────────────────────────
 *
 *  - SHOW (the Wake-Up Call's second room): his duel with a Steel Hound is on
 *    when Flux looks in, and he wins it about SHOW_KILL seconds after Flux
 *    comes in, with the lasso and his biggest shot, sooner with Flux's help
 *    (a third of the work and more); he may as well watch. Three times it spits a
 *    fireball at him and he shows what a shield is for: a perfect block, and it
 *    flies back (SHOW_BLOCKS). The hound hunts whoever it has a grudge against.
 *  - TWINS (the Fortress's Twin hall): he drops in and gives back three
 *    quarters of Flux's damage, with the same kind of blow (a charge for a
 *    charge, fire for a weapon), on whichever Master Flux is at; now and then
 *    one of the two turns on him for DISTRACT seconds. Flux idle, he is too.
 *
 * (He fought beside Flux in the Steel Hound's challenge room as well, #237,
 * until 2026-12-29: the owner wants that one a real challenge.)
 *
 * In the second the last blow is always Flux's: he leaves a machine its last
 * point of health. The fight won, he raises his cannon, leaps onto the wall's
 * rim, looks back once and is off behind it. Nobody says who he is.
 */

export type CrimsonFight = 'show' | 'twins'

export interface CrimsonHost extends World {
  allyHit(e: Enemy, dmg: number, o: AllyHit, kill: boolean): void
  readonly roomCranes?: readonly RoomCrane[]
}

/** The duel is over this long after Flux comes in (s), about, if he only looks on. */
export const SHOW_KILL = 22
/** So long the last lasso holds the hound (s): his biggest shot loads and lands in it. */
const SHOW_BOUND = 2.9
/** What he takes off the hound a second, as a share of its health. (Owner, 2026-12-27:
 *  half of the first draft's, so Flux has a real part in it. Flux's hits come on top.) */
export const SHOW_RATE = 0.055
/** He goes for the end of it once this much is left, and his last shot takes no more than that. */
export const SHOW_LAST = 0.2
/** …of which he leaves it this much until that shot is there. */
const SHOW_KEEP = 0.06
/** When he waits for its fireballs (s after Flux came in): three perfect blocks to look at. */
export const SHOW_BLOCKS: readonly number[] = [1.8, 7, 12]
/** His last shots not before this (s after Flux came in); from then on he owes the hound all that is left. */
const SHOW_END = 18
/** This close to the next block it starts nothing else (s): a howl or a breath would put it off. */
const BLOCK_CLEAR = 1.8
/** So long he waits for one (s); then the duel goes on, and it tries again a little later. */
const BLOCK_WAIT = 5
/** Flux this close to its room and the duel is on (m). */
const SHOW_NEAR = 13
/** What he gives back of Flux's damage. */
export const TWINS_SHARE = 0.75
/** Flux has done nothing for this long (s): he holds too. */
export const IDLE_AFTER = 1.1
/** …and for this long: he keeps it busy by himself, this much of its health a second. */
const ALONE_AFTER = 4
const ALONE_RATE = 0.004
/** He drops in this long after the fight began (s). */
const DROP_IN = 1.5
/** A Master turned on him: this long (s), this often (s). */
export const DISTRACT = 3
const DISTRACT_EVERY: readonly [number, number] = [8, 12]

export class CrimsonRun {
  readonly he: Crimson
  /** Seconds since Flux came in (the show), since the fight began (the others). */
  t = -1
  private readonly hpAt = new Map<Enemy, number>()
  private idle = 0
  /** What he did to the hound so far (the show). */
  private paid = 0
  private swapT = 0
  private distractT = 0
  private nextT = 6
  private wasTele = false
  private done = false
  /** The fight is decided. */
  get over(): boolean { return this.done }
  get room(): number { return this.r.id }
  private readonly r: Room
  private readonly door: { x: number; y: number; z: number; ix: number; iz: number }
  /** Where the hound was last in sight of the doorway. */
  private lit: { x: number; z: number; y: number } | null = null

  constructor(
    private readonly w: CrimsonHost, scene: Object3D, readonly kind: CrimsonFight, readonly foes: Enemy[], room: Room,
    private readonly rng: () => number = Math.random
  ) {
    this.r = room
    const door = this.door = this.doorIn()
    this.he = new Crimson(w, room, scene, {
      rng,
      hit: (e, n, o) => this.pay(e, n, o),
      cranes: () => w.roomCranes ?? [],
      ...(kind === 'show' ? {
        // Never out of the sight of whoever stands in the doorway
        seen: (x: number, y: number, z: number) => this.inSight(x, y, z) && this.inSight(x, y, z, 2)
      } : {}),
      // Not in a doorway's mouth
      avoid: (x, z) => w.map.doors.some(d => Math.hypot(cellCenter(d.i) - x, cellCenter(d.j) - z) < CELL * 1.6)
    })
    for (const e of foes) this.hpAt.set(e, e.hp)
    if (foes.every(e => e.state === 'dead')) this.done = true
  }

  /** Whoever stands in the doorway (`back` m further out in it) sees one who stands here. */
  private inSight(x: number, y: number, z: number, back = 0): boolean {
    const { door: d, w } = this
    const ox = d.x - d.ix * back
    const oz = d.z - d.iz * back
    if (terrainBetween(w, ox, d.y + 0.7, oz, x, y + 0.7, z)) return false
    if (!back) return hasLineOfSight(w.nav, ox, oz, x, z)
    // From in the doorway: out through its mouth, then through the room. (In the
    // doorway itself he counts as behind the round wall: from there nothing was
    // in sight, and he fought the whole duel from one spot, 2026-12-28)
    const ahead = (x - ox) * d.ix + (z - oz) * d.iz
    if (ahead <= back) return true
    const k = back / ahead
    const mx = ox + (x - ox) * k
    const mz = oz + (z - oz) * k
    if (Math.abs((mx - ox) * d.iz) + Math.abs((mz - oz) * d.ix) > CELL * 0.45) return false
    return hasLineOfSight(w.nav, mx, mz, x, z)
  }

  /** The hound neither stalks nor stands behind a pillar or a platform. */
  private keepLit(e: Enemy): void {
    if (e.leap || e.state === 'dead') return
    const y = e.floor ?? 0
    if (this.inSight(e.x, y, e.z)) this.lit = { x: e.x, z: e.z, y }
    else if (this.lit && Math.abs(this.lit.y - y) < 0.1 && Math.hypot(this.lit.x - e.x, this.lit.z - e.z) < 1) {
      e.x = this.lit.x
      e.z = this.lit.z
    }
  }

  /** The way in: just inside the room's first door. */
  private doorIn(): { x: number; y: number; z: number; ix: number; iz: number } {
    const m = this.w.map
    const d = m.doors.find(q => q.to === this.r.id) ?? m.doors[0]!
    const cx = (this.r.x0 + this.r.w / 2) * CELL
    const cz = (this.r.z0 + this.r.h / 2) * CELL
    const x = cellCenter(d.i)
    const z = cellCenter(d.j)
    const di = d.axis === 'x' ? Math.sign(cx - x) : 0
    const dj = d.axis === 'z' ? Math.sign(cz - z) : 0
    const px = x + di * CELL * 0.9
    const pz = z + dj * CELL * 0.9
    return { x: px, y: Math.max(0, groundAt(m, x, z)), z: pz, ix: di, iz: dj }
  }

  private pay(e: Enemy, n: number, o: AllyHit): void {
    const was = e.hp
    this.w.allyHit(e, n, o, this.kind === 'show' && this.he.finish)
    this.paid += was - e.hp
    // What he did is not Flux's
    this.hpAt.set(e, (this.hpAt.get(e) ?? was) - (was - e.hp))
  }

  private get live(): Enemy[] { return this.foes.filter(e => e.state !== 'dead') }

  /** Flux's own damage since the last tick, by machine: what he struck it with goes on to `cue`. */
  private fluxDealt(): number {
    let sum = 0
    for (const e of this.foes) {
      const was = this.hpAt.get(e) ?? e.hp
      const n = was - e.hp
      this.hpAt.set(e, e.hp)
      if (n <= 0) continue
      sum += n
      this.he.cue = this.answer(e)
      if (e.state !== 'dead' && this.he.foe !== e && !this.he.arm) { this.he.foe = e; this.swapT = 0 }
    }
    return sum
  }

  private answer(e: Enemy): CrimsonArm | null {
    if (e.lastWeapon) return 'flame'
    return (e.lastCharge ?? 0) >= 1 ? 'charged' : null
  }

  /** Flux stands in this room. */
  private inside(): boolean {
    const p = this.w.player
    const m = this.w.map
    const i = Math.floor(p.x / CELL)
    const j = Math.floor(p.z / CELL)
    return i >= 0 && j >= 0 && i < m.w && j < m.h && m.room[j * m.w + i] === this.r.id
  }

  /** `pose`: this is the slice of the step that is seen (his joints are set then). */
  update(dt: number, playing: boolean, pose = true): void {
    this.stepDt = dt
    const he = this.he
    if (!this.done) {
      if (this.kind === 'show') this.show(dt)
      else this.beside(dt, playing)
      if (!this.done && this.t >= 0 && !this.live.length) {
        this.done = true
        for (const e of this.foes) e.prey = null
        he.bow()
        // Those who stood by and waited for the end of the duel
        if (this.kind === 'show') for (const e of this.w.enemies) if (e.room === this.r.id) e.hold = false
      }
    }
    he.update(dt, pose)
  }

  // ─── The duel in the tutorial ───────────────────────────────────────────────

  private started = false
  /** Waiting for a fireball so long (s; −1: not now), and not before this again. */
  private blockT = -1
  private nextBlock = SHOW_BLOCKS[0]!

  /** Three times: he stands there, it spits, he blocks. */
  private lesson(e: Enemy, dt: number): boolean {
    const he = this.he
    const m = e.challenge?.mem as HoundMem | undefined
    if (!m || he.parries >= SHOW_BLOCKS.length) { he.brace = false; return false }
    if (this.blockT < 0) {
      if (this.t > this.nextBlock - BLOCK_CLEAR && e.state === 'engage') e.cd = Math.max(e.cd, 0.3)
      if (this.t < this.nextBlock || he.arm || e.leap) return false
      this.blockT = 0
      this.seen = he.parries
    }
    this.blockT += dt
    he.brace = true
    if (he.parries > this.seen || this.blockT > BLOCK_WAIT) {
      this.nextBlock = he.parries > this.seen ? Math.max(this.t + 2.5, SHOW_BLOCKS[he.parries] ?? Infinity) : this.t + 1
      this.blockT = -1
      he.brace = false
      return false
    }
    // Its next one is that, and for him: it begins no other meanwhile
    if (e.state === 'engage') e.cd = Math.max(e.cd, 0.5)
    // (One ball at a time, and from near enough that he need not wait for it)
    if (e.state === 'engage' && he.mode === 'stand' && !he.ballComing() && Math.hypot(e.x - he.x, e.z - he.z) < 12) {
      m.want = 'fireball'
      e.prey = he
    }
    return true
  }

  private seen = 0

  private show(dt: number): void {
    const e = this.foes[0]!
    const p = this.w.player
    const he = this.he
    if (!this.started) {
      const dx = Math.max(this.r.x0 * CELL - p.x, 0, p.x - (this.r.x0 + this.r.w) * CELL)
      const dz = Math.max(this.r.z0 * CELL - p.z, 0, p.z - (this.r.z0 + this.r.h) * CELL)
      if (Math.hypot(dx, dz) > SHOW_NEAR) return
      this.started = true
      startMiniBoss(e)
      const m = e.challenge?.mem as HoundMem | undefined
      if (m) m.scripted = true
      e.state = 'engage'
      e.st = 0
      e.cd = 0.6
      e.prey = he
      he.stand(he.nearest(e.x + 6, e.z - 4))
      he.foe = e
      he.spar = true
      return
    }
    if (this.t < 0 && this.inside()) this.t = 0
    this.keepLit(e)
    const hurt = this.fluxDealt()
    he.foe = e
    he.cue = null
    // Whoever it has a grudge against: him, mostly; Flux if he shot it, or came too close
    if (hurt > 0) this.idle = 0
    else this.idle += dt
    if (this.blockT < 0) this.turnOn(e, () => (this.idle < 3 || Math.hypot(p.x - e.x, p.z - e.z) < 5 ? 0.45 : 0.85), 1.4)
    if (this.t < 0) return
    this.t += dt
    // He keeps at it until it is down: no clock ends the duel, only what is left of the hound
    this.lesson(e, dt)
    // (Not to its end before all three are shown)
    const left = SHOW_BLOCKS.length - he.parries
    const spare = left > 0 || this.t < SHOW_END ? Math.max(0, e.hp - e.maxHp * (SHOW_LAST + 0.02)) : Infinity
    const due = Math.min(spare, this.t > SHOW_END ? e.hp : Math.max(0, e.maxHp * SHOW_RATE * this.t - this.paid))
    if (he.finish || e.hp <= e.maxHp * SHOW_LAST) {
      he.finish = true
      // The lasso, then his biggest shot: that one ends it
      he.owed = he.giga ? Math.min(e.hp, e.maxHp * SHOW_LAST) : Math.min(due, e.maxHp * SHOW_LAST, Math.max(0, e.hp - e.maxHp * SHOW_KEEP))
      // Bound by the last lasso: it reels where it stands until that shot is there
      if (he.bound && e.hp > 0 && e.state !== 'dead' && e.state !== 'stun' && !e.leap) {
        e.state = 'stun'
        e.st = 0
        e.stunT = SHOW_BOUND
        e.stunAge = 0
      }
    } else he.owed = Math.min(due, e.maxHp * SHOW_LAST)
  }

  /** Each attack anew: is it for him or for Flux? `him`: the chance of it.
   *  Flux gone up onto a platform for `up` s: Flux, whatever the dice say. */
  private aloft = 0
  /** This step's length (60 or 30 a second, `engine/paceWatch.ts`). */
  private stepDt = 1 / 60
  private turnOn(e: Enemy, him: () => number, up = 0): void {
    const p = this.w.player
    const high = (p.y ?? 0) > (e.floor ?? 0) + 0.8 && this.inside()
    this.aloft = high ? this.aloft + this.stepDt : 0
    const busy = e.state === 'tele' || e.state === 'act'
    if (!busy && (this.wasTele || !this.inside() !== !!e.lone)) e.prey = !this.inside() || this.rng() < him() ? this.he : null
    // (A camper on a platform: hunted there every other time at least)
    if (!busy && this.inside() && this.aloft > up && e.prey && this.wasTele && this.rng() < 0.6) e.prey = null
    e.lone = !this.inside()
    this.wasTele = busy
    if (!this.he.here) e.prey = null
  }

  // ─── Beside Flux ────────────────────────────────────────────────────────────

  private beside(dt: number, playing: boolean): void {
    const he = this.he
    if (this.t < 0) {
      const on = this.live.filter(e => e.awake && !e.offstage)
      if (!on.length) return
      this.t = 0
      for (const e of this.foes) this.hpAt.set(e, e.hp)
    }
    this.t += dt
    if (!he.here) {
      if (this.t >= DROP_IN && playing) this.dropIn()
      this.fluxDealt()
      return
    }
    const live = this.live
    const got = this.fluxDealt()
    if (got > 0) {
      he.owed += got * TWINS_SHARE
      this.idle = 0
    } else this.idle += dt
    he.hold = this.idle > IDLE_AFTER && he.owed < 1
    if (!he.foe || he.foe.state === 'dead') he.foe = live[0] ?? null
    if (this.idle > ALONE_AFTER && he.foe) he.owed += he.foe.maxHp * ALONE_RATE * dt
    // The Masters: he takes the other one on now and then, and one of them him
    this.swapT += dt
    if (live.length > 1 && this.swapT > 7 && !he.arm) {
      this.swapT = 0
      he.foe = live.find(e => e !== he.foe) ?? he.foe
    }
    if (this.distractT > 0) {
      this.distractT -= dt
      if (this.distractT <= 0 || live.length < 2) {
        for (const e of live) if (e.prey) e.prey = null
        this.distractT = 0
        this.nextT = DISTRACT_EVERY[0] + this.rng() * (DISTRACT_EVERY[1] - DISTRACT_EVERY[0])
      }
    } else if (live.length > 1 && (this.nextT -= dt) <= 0) {
      const e = live.find(q => q.state === 'engage' && !q.leap && q === he.foe) ?? live.find(q => q.state === 'engage' && !q.leap)
      if (e) {
        e.prey = he
        e.cd = Math.min(e.cd, 0.25)
        this.distractT = DISTRACT
      }
    }
  }

  /** Down out of the sky beside the machine, where Flux sees him land. */
  private dropIn(): void {
    const p = this.w.player
    const e = this.live[0]
    if (!e) return
    const dx = e.x - p.x
    const dz = e.z - p.z
    const l = Math.hypot(dx, dz) || 1
    const side = this.rng() < 0.5 ? 1 : -1
    const x = p.x + dx * 0.62 - (dz / l) * 4 * side
    const z = p.z + dz * 0.62 + (dx / l) * 4 * side
    this.he.enter(x, z)
    this.he.foe = e
  }

  sync(alpha: number, dt: number, time: number): void {
    this.he.sync(alpha, dt, time)
  }

  cull(on: boolean): void {
    this.he.cull(on)
  }

  dispose(): void {
    for (const e of this.foes) e.prey = null
    this.he.dispose()
  }
}

export { ENTER_T }
