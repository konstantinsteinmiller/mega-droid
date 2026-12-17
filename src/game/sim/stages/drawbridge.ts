import { CELL, Cell, type DrawbridgeSpec, type Terrain } from '../../world/levelGen'
import { floorAt, type Plat } from '../../world/nav'
import { buildDrawbridge, LAMP_OFF, LAMP_ON, type DrawbridgeMesh } from '../../models/stageProps/drawbridge'
import { TRAINING_DRONE } from '../../models/props'
import { TargetArrow } from '../../fx/lessonHologram'
import type { ClimbBody, ClimbHost } from '../climb'
import { createEnemy } from '../enemies'
import type { Enemy } from '../world'
import { AtlasCue, type StageFeature } from '../stageFeatures'

/**
 * ─── Drawbridges (#215, the Wake-Up Call's cliff hall) ───────────────────────
 *
 * A pit too wide to cross, and a deck folded into a tower's side. A blue
 * Rotor Drone hovers across the gap, harmless and held in place: shoot it
 * down and the decks slide out (OUT_TIME s, the farthest section first), lock,
 * and are floor from then on (`nav.plats`, like a neon bridge). Bridges that
 * share a drone come out together. The towers need the wall-kick to climb.
 * The lessons' big yellow arrow hangs over the drone until it is shot, so
 * it reads as the thing that works the bridge.
 *
 * The drone is spawned when play begins; a resumed stage that had the bridge
 * out has it out again at once (the save is one flag per drone).
 */

/** How long the decks take to come out (s). */
export const OUT_TIME = 2.4
/** The drone's health: one quick shot takes it. */
const DRONE_HP = 1
/** The drone hovers this much over its usual height (m). */
const HOVER_UP = 1.1
/** The arrow over it: big, it is read from across the pit. */
const ARROW_SIZE = 1.7
/** The arrows over the kick shafts once the decks are out (#Event-Analysis
 *  2026-12-07: "up here"), and how long Flux may stand on the hall floor
 *  with the decks out before Atlas says the kick again (s). */
const KICK_ARROW_SIZE = 1.2
export const KICK_REMIND_AFTER = 18

interface BridgeRt {
  def: DrawbridgeSpec
  plat: Plat
  mesh: DrawbridgeMesh
  /** 0 in .. 1 out. */
  p: number
  group: number
  x: number
  z: number
}

/** A tower's kick shaft: the arrow hangs over its lip. */
interface KickRt {
  x: number
  z: number
  /** The shaft's top (m). */
  y1: number
  arrow: TargetArrow
}

interface DroneRt {
  x: number
  y: number
  z: number
  room: number
  e: Enemy | null
  /** Shot down: its bridges come out. */
  down: boolean
  /** The yellow arrow over it, and the drone's top it hangs from (m). */
  arrow: TargetArrow
  top: number
}

export class DrawbridgeFeature implements StageFeature {
  private readonly host: ClimbHost
  readonly bridges: BridgeRt[] = []
  readonly drones: DroneRt[] = []
  private readonly cues: AtlasCue[] = []
  readonly kicks: KickRt[] = []
  /** Flux has been up on a tower or a deck: the kick arrows are done. */
  climbed = false
  /** Seconds on the hall floor with the decks out (the kick reminder). */
  private stuckT = 0
  private reminded = false
  private spawned = false

  constructor(host: ClimbHost, t: Terrain) {
    this.host = host
    const nav = host.nav
    const map = host.map
    for (const d of t.drawbridges ?? []) {
      let group = this.drones.findIndex(q => Math.abs(q.x - d.drone.x) < 0.01 && Math.abs(q.z - d.drone.z) < 0.01)
      if (group < 0) {
        group = this.drones.length
        const arrow = new TargetArrow(ARROW_SIZE)
        host.propParent(d.drone.x, d.drone.z).add(arrow.root)
        this.drones.push({ x: d.drone.x, y: d.drone.y, z: d.drone.z, room: d.room, e: null, down: false, arrow, top: 0 })
      }
      // The deck's footprint: its cells along (di, dj), one wide.
      const x0 = Math.min(d.i, d.i + d.di * (d.n - 1)) * CELL
      const z0 = Math.min(d.j, d.j + d.dj * (d.n - 1)) * CELL
      const x1 = x0 + (d.di ? d.n : 1) * CELL
      const z1 = z0 + (d.dj ? d.n : 1) * CELL
      const plat: Plat = { x0, z0, x1, z1, top: -1e4, dx: 0, dz: 0 }
      nav.plats!.push(plat)
      // The lamp stands on the wall's side: the way across (local z) that has no floor.
      const px = -d.dj
      const pz = d.di
      const wall = map.cell[(d.j - d.dj + pz) * map.w + d.i - d.di + px] === Cell.Void
      const mesh = buildDrawbridge(d.n, CELL, wall ? 1 : -1)
      // The hinge line: the near edge of the first cell, level with its top.
      const hx = d.di > 0 ? d.i * CELL : d.di < 0 ? (d.i + 1) * CELL : (d.i + 0.5) * CELL
      const hz = d.dj > 0 ? d.j * CELL : d.dj < 0 ? (d.j + 1) * CELL : (d.j + 0.5) * CELL
      for (const g of [mesh.root, mesh.deck]) {
        g.position.set(hx, d.y, hz)
        // Local +x runs along (di, dj): a turn about y takes +x to (cos, −sin).
        g.rotation.y = Math.atan2(-d.dj, d.di)
        host.propParent(hx, hz).add(g)
      }
      this.bridges.push({ def: d, plat, mesh, p: 0, group, x: hx, z: hz })
      // Atlas: one line at the foot of the first bridge's tower.
      if (!this.cues.length) {
        const cx = hx - d.di * CELL * 2.5
        const cz = hz - d.dj * CELL * 2.5
        this.cues.push(new AtlasCue(host, 'hint.scrapyard.bridge', cx, cz, floorAt(nav, cx, cz), 8, 3))
      }
    }
    // The way up once the decks are out: each tower's kick shaft in the
    // drones' rooms (the hall's climbs), an arrow over its lip.
    const rooms = new Set(this.drones.map(d => d.room))
    for (const c of t.climbs ?? []) {
      const L = rooms.has(c.room) ? t.ladders[c.ladders[0]!] : undefined
      if (!L?.kick) continue
      const x = L.di ? (L.di > 0 ? (L.i + 1) * CELL : L.i * CELL) : (L.i + 0.5) * CELL
      const z = L.dj ? (L.dj > 0 ? (L.j + 1) * CELL : L.j * CELL) : (L.j + 0.5) * CELL
      const arrow = new TargetArrow(KICK_ARROW_SIZE)
      host.propParent(x, z).add(arrow.root)
      this.kicks.push({ x, z, y1: L.y1, arrow })
    }
  }

  update(dt: number, _time: number, p: ClimbBody, playing: boolean): void {
    if (!this.spawned && playing) this.spawn()
    for (const d of this.drones) if (!d.down && d.e && d.e.state === 'dead') this.shotDown(d)
    // A machine named to work the bridges fell in a drone's hall (the tutorial's
    // Hardhat on the near side, Event-Analysis 2.1.3): the decks come out too.
    const es = this.host.enemies
    if (es) for (const d of this.drones) if (!d.down && es.some(e => e.opensBridge && e.room === d.room && e.state === 'dead')) this.shotDown(d)
    for (const d of this.drones) this.point(d, dt)
    for (const b of this.bridges) {
      const open = this.drones[b.group]!.down
      const to = open ? 1 : 0
      if (b.p === to) continue
      b.p = open ? Math.min(1, b.p + dt / OUT_TIME) : 0
      b.mesh.set(b.p)
      // Floor only once it has locked.
      b.plat.top = b.p >= 1 ? b.def.y : -1e4
      if (b.p >= 1) {
        b.mesh.lamp.color.set(LAMP_ON)
        this.host.sfx('door', b.x, b.z)
        this.host.shake(0.25)
      }
    }
    // "Bridges locked" only while they are: the drone (or the Hardhat) down,
    // the line is stale (a tester heard it with the decks already out).
    for (const c of this.cues) {
      if (this.drones.every(d => d.down)) c.said = true
      c.update(p, playing)
    }
    this.pointKicks(dt, p, playing)
  }

  /** The hall's step for the objective card: the drone while the decks are
   *  in, the wall-kick once they are out, nothing once Flux is up. */
  objective(p: ClimbBody): string | null {
    const map = this.host.map
    const here = map.room[Math.floor(p.z / CELL) * map.w + Math.floor(p.x / CELL)]
    if (this.climbed || !this.drones.some(d => d.room === here)) return null
    return this.drones.some(d => !d.down) ? 'bridge' : this.kicks.length ? 'kick' : null
  }

  /**
   * The decks are out and Flux is still on the hall floor: an arrow over each
   * kick shaft, and after KICK_REMIND_AFTER there Atlas says the kick once
   * more. Up on a tower or a deck once, and both are done.
   */
  private pointKicks(dt: number, p: ClimbBody, playing: boolean): void {
    if (!this.kicks.length) return
    const map = this.host.map
    const here = map.room[Math.floor(p.z / CELL) * map.w + Math.floor(p.x / CELL)]
    const inHall = this.drones.some(d => d.room === here)
    const out = this.bridges.some(b => b.p >= 1)
    if (out && inHall && p.y > this.kicks[0]!.y1 - 0.3) this.climbed = true
    const show = out && inHall && !this.climbed
    for (const k of this.kicks) k.arrow.update(dt, show, k.x, k.y1, k.z)
    if (!show || !playing || p.ladder >= 0) return
    this.stuckT += dt
    if (!this.reminded && this.stuckT >= KICK_REMIND_AFTER) {
      this.reminded = true
      this.host.say('hint.neon.kick')
    }
  }

  private spawn(): void {
    this.spawned = true
    const host = this.host
    for (const d of this.drones) {
      if (d.down) continue
      const e = createEnemy('heli', host.enemyLevel, d.x, d.z, d.room, { colors: TRAINING_DRONE, harmless: true })
      // Held where it hovers: it never wakes, never shoots, and one hit takes it.
      e.hold = true
      e.fixture = true
      // A key of its room (`walkthrough.roomEmpty`): down, the shutter opens too.
      e.opensBridge = true
      e.hp = e.maxHp = DRONE_HP
      // A metre higher than a drone usually hovers: it must read against the sky.
      e.floor = d.y + HOVER_UP
      e.hover = [d.y + HOVER_UP, d.y + HOVER_UP]
      e.leash = [d.x - 1, d.z - 1, d.x + 1, d.z + 1]
      host.addEnemy(e)
      d.e = e
      host.fx.riseRing(d.x, d.y, d.z, '#3c8dff', 0.8, 14)
    }
  }

  /** The arrow over a drone still up; it fades where the drone was shot. */
  private point(d: DroneRt, dt: number): void {
    const e = d.down ? null : d.e
    if (e) d.top = e.y + (e.floor ?? 0) + e.def.aimY + e.def.hitR
    d.arrow.update(dt, !!e, e ? e.x : d.x, d.top, e ? e.z : d.z)
  }

  /** The drone fell: its bridges start to come out. */
  private shotDown(d: DroneRt): void {
    d.down = true
    this.host.sfx('energy', d.x, d.z)
  }

  dispose(): void {
    for (const d of this.drones) d.arrow.dispose()
    for (const k of this.kicks) k.arrow.dispose()
  }

  save(): unknown {
    return { down: this.drones.map(d => (d.down ? 1 : 0)), cues: this.cues.map(c => (c.said ? 1 : 0)) }
  }

  restore(s: unknown): void {
    const o = s as { down?: unknown; cues?: unknown } | null
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o.down)) {
      this.drones.forEach((d, i) => { d.down = (o.down as unknown[])[i] === 1 })
      // Out already: out at once, locked. Not yet: the drone is made again.
      for (const b of this.bridges) {
        const out = this.drones[b.group]!.down
        b.p = out ? 1 : 0
        b.mesh.set(b.p)
        b.plat.top = out ? b.def.y : -1e4
        b.mesh.lamp.color.set(out ? LAMP_ON : LAMP_OFF)
      }
      this.spawned = false
      for (const d of this.drones) d.e = null
    }
    if (Array.isArray(o.cues)) this.cues.forEach((c, i) => { c.said = (o.cues as unknown[])[i] === 1 })
  }
}
