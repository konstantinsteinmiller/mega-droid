import { CircleGeometry, ConeGeometry, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, SphereGeometry, type Scene } from 'three'
import type { Particles } from '../fx/particles'
import { CELL, WALL_H, corridorMouth, type MapData } from '../world/levelGen'
import type { Nav } from '../world/nav'
import { floorAt, hasLineOfSight, isSolidAt } from '../world/nav'
import { staticProp } from '../models/kit'
import { toonVC, glowVC } from '../models/toon'
import { cargoPodParts, POD_SMOKE } from '../models/cargoPod'
import { buildScrapPup, posePup, type PupRig } from '../models/scrapPup'
import { createEnemy, wake } from './enemies'
import type { Enemy, World } from './world'
import type { Crate } from './objectives'
import type { AtlasLine } from './atlas'
import { roomAt } from './lessons'
import { AMBUSH_COLORS } from '../world/stages/tutorial'
import type { EnemyColors } from '../models/enemies'

/**
 * ─── The Wake-Up Call comes alive (Event-Analysis 2.1.3) ────────────────────
 *
 * Five things that keep the first three minutes busy between the lessons,
 * none of them in the way:
 *
 *   STALKER  The Scrapper is out there and knows Flux is coming. Rooms 1–4:
 *            distant thuds and falling dust, then a bulge punched into the
 *            salvage bay's wall, then claws through the Shield hall's wall
 *            (Atlas: "It knows we're here.", `warn.stalk`), then its shadow sweeping over
 *            the Crossing hall with a roar.
 *   WAVES    A lesson's door opening lets a reward out: two or three small red
 *            drones from a vent beside it, one shot each, "DOUBLE!" /
 *            "TRIPLE!" stamped on a quick chain and a fountain of bolts when
 *            the last one falls.
 *   SPYCAMS  Dr. Vex watches: one tiny spy-cam drone in each of the first five
 *            rooms, perched high, darting away from the crosshair. Each shot
 *            down bursts into bolts; all five (over any number of runs) unlock
 *            a Vex-red visor paint. Five eyes ride the level track.
 *   POD      Vex's ship drops a burning cargo pod through the salvage bay's
 *            wall in the first seconds: a smoke column and a red beacon seen
 *            from the first rooms, and the flame capsule inside it.
 *   PUP      A scrap pup is shut in the salvage bay's lesson crate: its eyes
 *            peer out, it yips, the crate rattles. The charge that breaks the
 *            crate frees it: it follows Flux, yips at crates, secrets and spy
 *            cams, spins when a machine falls, and lives in the lab after.
 *
 * The mission feeds it (`LifeHost`); everything it owns it builds and disposes.
 */

export interface LifeHost {
  readonly scene: Scene
  readonly fx: Particles
  readonly map: MapData
  readonly nav: Nav
  readonly enemies: readonly Enemy[]
  readonly player: { x: number; y: number; z: number; yaw: number; pitch: number }
  readonly enemyLevel: number
  sfx(name: string, x?: number, z?: number): void
  shake(amount: number): void
  say(line: AtlasLine): void
  addEnemy(e: Enemy): void
  spawnPickup(kind: 'bolt', value: number, x: number, y: number, z: number): void
  stamp(key: string, x: number, y: number, z: number): void
  toast(key: string, params?: Record<string, string | number>, color?: string): void
  /** The world the machines act in (a drone woken at once). */
  world: World
  crates(): readonly Crate[]
  /** The salvage bay's lesson crate, once the lesson has one (the pup's cage). */
  lessonCrate(): Crate | null
  /** A profile flag (`profile.world.seen`): read, and set (saved). */
  seen(key: string): boolean
  mark(key: string): void
  /** The level track's eyes (`hud.spyCams`). */
  showCams(caught: boolean[]): void
  /** How low a crane's hanging load reaches in `room` (null: no crane): a
   *  spy cam there perches under it, never in it. */
  craneLow?(room: number): number | null
  /** The playtest rows (`game/playtestLog.ts`), kept out of this module so it
   *  loads without a window: a scout came out in `room`; a spy cam was caught
   *  (`n` of five this save). */
  onScout?(room: number): void
  onCamCaught?(n: number): void
}

// ─── Tuning ─────────────────────────────────────────────────────────────────

/** The stalker's beats by path index (the room Flux walks into). */
export const STALK_ROOMS = [1, 2, 3, 4] as const
/** The pod falls this long after landing (s: the ship crosses at 1.2). */
export const POD_DROP_AT = 3.2
export const POD_FALL = 1.8
/** Smoke puffs a second over the pod, and their life (s). */
const SMOKE_RATE = 7
/** A reward wave: drones per door (the first two doors: 2, then 3), how far in
 *  from the door's mouth and to its side they burst out (m). */
export const WAVE_SIZES = [2, 3, 3] as const
const WAVE_IN = 2.2
const WAVE_SIDE = 1.4
/** The bolt fountain: pickups, each worth this. */
const FOUNTAIN_N = 10
const FOUNTAIN_V = 2
/** Spy cams: rooms (path indices), how high they perch (m), how close to the
 *  crosshair (rad) and how near (m) before one darts, its speed (m/s). */
export const CAM_ROOMS = [0, 1, 2, 3, 4] as const
const CAM_Y = WALL_H - 0.9
/** Under a crane, a cam keeps this far below its hanging load (m): the cam's
 *  rotor and body, and a margin. */
export const CAM_UNDER_CRANE = 0.95
/** A cam's perch height in a room whose crane load hangs down to `low`
 *  (null: no crane): its usual height, or under the load. Pure (tests). */
export const camPerchY = (low: number | null | undefined): number =>
  low === null || low === undefined ? CAM_Y : Math.min(CAM_Y, low - CAM_UNDER_CRANE)
export const CAM_FLEE_ANGLE = 0.16
const CAM_FLEE_NEAR = 24
const CAM_SPEED = 9
/** (Event-Analysis 2.3.1) Darts before a cam tires, and how long (s) it then
 *  hangs dazed on its perch, sparking, before it can dart again: on a phone
 *  the crosshair is dragged onto a cam, and one that fled every time it was
 *  looked at could not be caught. */
export const CAM_DARTS = 2
export const CAM_DAZED = 3
/** A cam's red lamp blinks this often (s). */
export const CAM_BLINK = 1.1
/** A caught cam's bolt piñata. */
const PINATA_N = 8
const PINATA_V = 3
export const SPY_COLORS: EnemyColors = { main: '#1c1a26', deep: '#08060e', accent: '#c8243a', eye: '#ff3048', metal: '#4a1e2a' }
/** The pup: how far behind and beside Flux it trots (m), its top speed, how
 *  far it may lag before it beams to him, and its sniffing range. */
const PUP_BEHIND = 1.7
const PUP_SIDE = 0.9
const PUP_SPEED = 6.5
const PUP_LEASH = 9
const PUP_SNIFF = 7
const PUP_CAM_SNIFF = 13
const PUP_YIP_GAP = 2.6

/** (Event-Analysis 2.3.1) Dead air: this long (s) in one room of the walk
 *  with no machine awake near Flux and no kill, and one of Vex's scouts — a
 *  small red one-shot drone — bursts out of a vent in front of him. Never in
 *  the first SCOUT_FROM s, at most SCOUT_MAX a run, SCOUT_GAP apart. A bonus:
 *  no door or lesson waits on it. The Fit test lost 11–19 % in each of the
 *  first four rooms, about a minute each, and least where something fought. */
export const SCOUT_QUIET = 14
export const SCOUT_FROM = 10
export const SCOUT_MAX = 4
export const SCOUT_GAP = 25
/** A machine awake this near (m) is no dead air. */
const SCOUT_BUSY_R = 20
/** It comes out this far in front of Flux (m), tried from the first. */
const SCOUT_AHEAD = [6, 4.5, 8, 3.5] as const
/** …and this far either side of his line (rad). */
const SCOUT_FAN = [0, 0.45, -0.45, 0.9, -0.9] as const

/** Dead air (pure, tests): seconds of quiet now, from the last value, whether
 *  anything is going on, and whether Flux changed rooms. */
export const quietAfter = (quiet: number, dt: number, busy: boolean, newRoom: boolean): number =>
  busy || newRoom ? 0 : quiet + dt

/** The profile flags. */
export const PUP_KEY = 'pup:rescued'
export const VISOR_KEY = 'paint:vexVisor'
export const camKey = (k: number): string => `spycam:${k}`

/** Chain stamp for the n-th quick kill (null for the first). */
export const chainStamp = (n: number): string | null => (n === 2 ? 'combat.double' : n === 3 ? 'combat.triple' : n >= 4 ? 'combat.mega' : null)
/** (Event-Analysis 2.3.1) Every machine of the Wake-Up Call chains, not only
 *  a reward wave's: kills this close (s) stamp DOUBLE / TRIPLE / MEGA, and
 *  from the third a small bolt burst. A stamp in the first fifteen seconds
 *  (the ambush's three drones) and on every quick pair after it. */
export const KILL_CHAIN_GAP = 2.4
const CHAIN_BURST_N = 4
const CHAIN_BURST_V = 2

/** The perch a cam darts to: of the room's high corners, the one farthest
 *  from the line Flux looks along. */
export const nextPerch = (perches: ReadonlyArray<readonly [number, number]>, at: number, px: number, pz: number, fx: number, fz: number): number => {
  let best = at
  let bestD = -1
  for (let k = 0; k < perches.length; k++) {
    if (k === at) continue
    const [x, z] = perches[k]!
    const dx = x - px
    const dz = z - pz
    const along = dx * fx + dz * fz
    const off = Math.abs(dx * fz - dz * fx) - Math.min(0, along)
    if (off > bestD) { bestD = off; best = k }
  }
  return best
}

/** The corner a cam starts in: of the room's high corners ahead of where Flux
 *  comes in (at `ex`, `ez`, looking along `fx`, `fz`), the one nearest his
 *  line of sight, so he can spot it from the doorway (owner, 2026-12-13: the
 *  corner farthest from the door was off screen on a phone). */
export const firstPerch = (perches: ReadonlyArray<readonly [number, number]>, ex: number, ez: number, fx: number, fz: number): number => {
  let best = 0
  let bestA = Infinity
  for (let k = 0; k < perches.length; k++) {
    const [x, z] = perches[k]!
    const dx = x - ex
    const dz = z - ez
    const a = Math.abs(Math.atan2(dx * fz - dz * fx, dx * fx + dz * fz))
    if (a < bestA) { bestA = a; best = k }
  }
  return best
}

interface Cam { k: number; e: Enemy; perches: Array<[number, number]>; at: number; to: number; caught: boolean; blink: number; darts: number; dazed: number }
interface Wave { left: Enemy[] }

export class TutorialLife {
  private t = 0
  private readonly path: number[]
  private readonly own: Array<{ dispose(): void }> = []
  // Stalker
  private stalked = new Set<number>()
  private beat: { kind: number; t: number; x: number; z: number; nx: number; nz: number } | null = null
  private bulge: Mesh | null = null
  private claws: Group | null = null
  private hole: Mesh | null = null
  private shadow: Mesh | null = null
  // Waves
  private waves: Wave[] = []
  private waveN = 0
  /** The kill chain (`KILL_CHAIN_GAP`): its length and its last kill's time. */
  private chain = 0
  private chainAt = -99
  // Scouts (dead air)
  private quiet = 0
  private quietRoom = -2
  private scouts = 0
  private scoutAt = -99
  // Spy cams
  private cams: Cam[] = []
  private camsSpawned = false
  // Pod
  private pod: Group | null = null
  private beacon: Mesh | null = null
  private podState: 'wait' | 'fall' | 'down' = 'wait'
  private smokeAcc = 0
  private podFrom = { x: 0, y: 0, z: 0 }
  // Pup
  private pup: PupRig | null = null
  private pupFree = false
  private cage: Group | null = null
  private cageCrate: Crate | null = null
  private pupX = 0
  private pupZ = 0
  private pupYaw = 0
  private pupSpeed = 0
  private spinT = 0
  private yipT = 0
  private tilt = 0
  private sniffed = new Set<unknown>()

  constructor(private readonly h: LifeHost, path: number[], resumed: boolean) {
    this.path = path
    this.buildPod(resumed)
  }

  /** The ids of the machines this owns (none of the walkthrough's to count). */
  get spyCams(): readonly Enemy[] {
    return this.cams.map(c => c.e)
  }

  // ─── The mission's hooks ──────────────────────────────────────────────────

  update(dt: number, playing: boolean): void {
    this.t += dt
    this.stepPod(dt)
    if (!playing) return
    if (!this.camsSpawned) this.spawnCams()
    const here = roomAt(this.h.map, this.h.player.x, this.h.player.z)
    const k = this.path.indexOf(here)
    if (k >= 0 && (STALK_ROOMS as readonly number[]).includes(k) && !this.stalked.has(k)) {
      this.stalked.add(k)
      this.startBeat(k, here)
    }
    this.stepScout(dt, here, k)
    this.stepBeat(dt)
    this.stepCams(dt)
    this.stepCage(dt)
    this.stepPup(dt)
  }

  /** A walkthrough door opened: a lesson's lets a reward wave out. */
  onGatePassed(room: number, steps: readonly string[], door: number): void {
    if (!steps.some(s => s === 'charge' || s === 'crate' || s === 'slide' || s === 'chest')) return
    if (this.waveN >= WAVE_SIZES.length) return
    const n = WAVE_SIZES[this.waveN++]!
    const d = this.h.map.doors[door]
    if (!d) return
    const m = corridorMouth(this.h.map, d)
    // Into the room the door leaves (`n` points back into it), off to one side.
    const ix = m.axis === 'x' ? m.n : 0
    const iz = m.axis === 'z' ? m.n : 0
    const sx = -iz
    const sz = ix
    const vx = m.x + ix * WAVE_IN + sx * WAVE_SIDE
    const vz = m.z + iz * WAVE_IN + sz * WAVE_SIDE
    const fy = Math.max(0, floorAt(this.h.nav, vx, vz))
    // The vent bursts: grey puff, sparks, a clang.
    for (let k = 0; k < 10; k++) this.h.fx.emit({ x: vx, y: fy + 2.4, z: vz, vx: (Math.random() - 0.5) * 3, vy: Math.random() * 2, vz: (Math.random() - 0.5) * 3, color: '#8a8f9e', size: 0.7, sizeEnd: 1.6, life: 0.9 })
    this.h.fx.sparks(vx, fy + 2.4, vz, '#ffb050', 14, 6, 0.16)
    this.h.sfx('hitHeavy', vx, vz)
    const wave: Wave = { left: [] }
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2
      const e = createEnemy('heli', this.h.enemyLevel, vx + Math.cos(a) * 1.1, vz + Math.sin(a) * 1.1, room, { weak: true, colors: AMBUSH_COLORS })
      e.hp = e.maxHp = 1
      e.bonus = true
      e.floor = fy
      e.leash = [vx - 9, vz - 9, vx + 9, vz + 9]
      this.h.addEnemy(e)
      wake(this.h.world, e)
      wave.left.push(e)
    }
    this.waves.push(wave)
    this.h.sfx('alarm')
  }

  /** A machine fell (`Mission.onEnemyKilled`). */
  onKill(e: Enemy): void {
    // The pup spins for every fall it sees.
    if (this.pupFree && Math.hypot(e.x - this.pupX, e.z - this.pupZ) < 16) this.spinT = 0.55
    const cam = this.cams.find(c => c.e === e)
    if (cam && !cam.caught) this.catchCam(cam)
    // The chain: any machine (a spy cam is a catch, not a kill).
    if (!e.spyCam) {
      this.quiet = 0
      const now = this.t
      this.chain = now - this.chainAt <= KILL_CHAIN_GAP ? this.chain + 1 : 1
      this.chainAt = now
      const st = chainStamp(this.chain)
      const y = e.y + (e.floor ?? 0)
      if (st) this.h.stamp(st, e.x, y + 0.6, e.z)
      if (this.chain >= 3) {
        for (let k = 0; k < CHAIN_BURST_N; k++) this.h.spawnPickup('bolt', CHAIN_BURST_V, e.x, y + 0.6, e.z)
        this.h.fx.sparks(e.x, y + 0.5, e.z, '#ffd84a', 14, 7, 0.16)
      }
    }
    for (const w of this.waves) {
      const i = w.left.indexOf(e)
      if (i < 0) continue
      w.left.splice(i, 1)
      if (!w.left.length) this.fountain(e.x, (e.floor ?? 0) + e.y, e.z, FOUNTAIN_N, FOUNTAIN_V)
    }
  }

  dispose(): void {
    for (const o of this.own) o.dispose()
    this.pup?.dispose()
    this.pod?.removeFromParent()
    this.cage?.removeFromParent()
    for (const m of [this.bulge, this.hole, this.shadow]) m?.removeFromParent()
    this.claws?.removeFromParent()
  }

  // ─── STALKER ──────────────────────────────────────────────────────────────

  /** A beat: its spot on the room's north wall (the side away from the doors). */
  private startBeat(k: number, room: number): void {
    const r = this.h.map.rooms[room]
    if (!r) return
    const x = (r.x0 + r.w / 2) * CELL
    const z = r.z0 * CELL
    this.beat = { kind: k, t: 0, x, z, nx: 0, nz: 1 }
    if (k === 2) this.buildBulge(x, z)
    if (k === 3) this.buildClaws(x, z)
    if (k === 4) this.buildShadow(r.x0 * CELL, r.z0 * CELL, (r.x0 + r.w) * CELL, (r.z0 + r.h) * CELL)
  }

  private stepBeat(dt: number): void {
    const b = this.beat
    if (!b) return
    const t0 = b.t
    b.t += dt
    const t = b.t
    const at = (s: number) => t0 < s && t >= s
    const p = this.h.player
    switch (b.kind) {
      case 1: {
        // Three far thuds, dust from the ceiling round Flux.
        for (const s of [0.6, 1.3, 2.0]) {
          if (!at(s)) continue
          this.h.sfx('stomp', b.x, b.z - 30)
          this.h.shake(0.18)
          this.dust(p.x, p.z, 10)
        }
        if (t > 2.4) this.beat = null
        break
      }
      case 2: {
        // The wall bulges in under a blow, twice, and settles.
        const m = this.bulge
        if (m) {
          const hit = (s: number, len: number) => Math.max(0, Math.sin(Math.min(1, Math.max(0, (t - s) / len)) * Math.PI))
          m.scale.z = 0.02 + 0.5 * hit(0.5, 0.5) + 0.75 * hit(1.4, 0.6)
          m.visible = t > 0.45 && t < 2.1
        }
        for (const s of [0.5, 1.4]) {
          if (!at(s)) continue
          this.h.sfx('punch', b.x, b.z)
          this.h.shake(0.32)
          this.dust(b.x, b.z + 0.6, 14)
        }
        if (t > 2.2) this.beat = null
        break
      }
      case 3: {
        // Claws stab through the wall, rake, pull back: a hole is left.
        const c = this.claws
        if (c) {
          const out = t < 0.8 ? 0 : t < 0.95 ? (t - 0.8) / 0.15 : t < 1.9 ? 1 : Math.max(0, 1 - (t - 1.9) / 0.4)
          c.visible = out > 0
          c.position.z = b.z - 0.9 + out * 1.2
          c.rotation.z = t > 0.95 && t < 1.9 ? Math.sin((t - 0.95) * 9) * 0.12 : 0
        }
        if (at(0.3)) { this.h.sfx('stomp', b.x, b.z); this.h.shake(0.2) }
        if (at(0.8)) {
          this.h.sfx('hitHeavy', b.x, b.z)
          this.h.sfx('explode', b.x, b.z)
          this.h.shake(0.55)
          if (this.hole) this.hole.visible = true
          this.h.fx.sparks(b.x, 2.2, b.z + 0.3, '#ffd27a', 24, 8, 0.2)
          this.dust(b.x, b.z + 0.8, 22)
        }
        if (at(1.2)) this.h.say('warn.stalk')
        if (t > 2.4) this.beat = null
        break
      }
      case 4: {
        // Its shadow sweeps the floor from wall to wall; a roar, the floor shakes.
        const s = this.shadow
        if (s) {
          const u = Math.min(1, t / 2.4)
          const [x0, z0, x1, z1] = s.userData.box as [number, number, number, number]
          s.position.set(x0 + (x1 - x0) * (0.2 + 0.6 * u), 0.06, z0 - 3 + (z1 - z0 + 6) * u)
          ;(s.material as MeshBasicMaterial).opacity = 0.5 * Math.sin(u * Math.PI)
          s.visible = u < 1
        }
        if (at(0.4)) this.h.sfx('howl')
        for (const st of [0.9, 1.6]) if (at(st)) { this.h.sfx('stomp'); this.h.shake(0.25) }
        if (t > 2.6) this.beat = null
        break
      }
    }
  }

  private dust(x: number, z: number, n: number): void {
    for (let k = 0; k < n; k++) {
      this.h.fx.emit({
        x: x + (Math.random() - 0.5) * 5, y: WALL_H - 0.2, z: z + (Math.random() - 0.5) * 5,
        vx: 0, vy: -0.4, vz: 0, color: '#b8a98f', size: 0.12, sizeEnd: 0.06, life: 2.2, gravity: 2.5, drag: 1.5
      })
    }
  }

  private buildBulge(x: number, z: number): void {
    const mat = new MeshLambertMaterial({ color: '#5a6170' })
    this.own.push(mat)
    const m = new Mesh(new SphereGeometry(0.9, 18, 12), mat)
    this.own.push(m.geometry)
    // Its centre ON the wall face: the wall hides its back half, its front
    // pushes into the room as it is scaled out (never a coplanar face).
    m.position.set(x + 1.2, 2.1, z)
    m.scale.set(1.3, 1, 0.02)
    m.visible = false
    this.h.scene.add(m)
    this.bulge = m
  }

  private buildClaws(x: number, z: number): void {
    const g = new Group()
    const mat = new MeshLambertMaterial({ color: '#c9cfda' })
    this.own.push(mat)
    for (let k = 0; k < 3; k++) {
      const c = new Mesh(new ConeGeometry(0.11, 1.3, 6), mat)
      this.own.push(c.geometry)
      c.rotation.x = Math.PI / 2
      c.position.set((k - 1) * 0.36, 0.1 * Math.abs(k - 1), 0)
      g.add(c)
    }
    g.position.set(x - 1.5, 2.2, z - 0.9)
    g.visible = false
    this.h.scene.add(g)
    this.claws = g
    // The hole left: a dark disc a hand off the wall's face.
    const hm = new MeshBasicMaterial({ color: '#0b0d14', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    this.own.push(hm)
    const hole = new Mesh(new CircleGeometry(0.75, 9), hm)
    this.own.push(hole.geometry)
    hole.position.set(x - 1.5, 2.2, z + 0.04)
    hole.visible = false
    this.h.scene.add(hole)
    this.hole = hole
  }

  private buildShadow(x0: number, z0: number, x1: number, z1: number): void {
    const mat = new MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
    this.own.push(mat)
    const m = new Mesh(new CircleGeometry(4.5, 28), mat)
    this.own.push(m.geometry)
    m.rotation.x = -Math.PI / 2
    m.scale.set(1.6, 1, 1)
    m.userData.box = [x0, z0, x1, z1]
    m.visible = false
    this.h.scene.add(m)
    this.shadow = m
  }

  // ─── SCOUTS ───────────────────────────────────────────────────────────────

  /** Dead air on the walk: a scout once it has lasted SCOUT_QUIET. */
  private stepScout(dt: number, here: number, k: number): void {
    const newRoom = here !== this.quietRoom
    this.quietRoom = here
    const p = this.h.player
    const busy = k < 0 || this.h.enemies.some(e => e.awake && e.state !== 'dead' && !e.spyCam && !e.fixture && !e.sky && !e.offstage &&
      Math.hypot(e.x - p.x, e.z - p.z) < SCOUT_BUSY_R)
    this.quiet = quietAfter(this.quiet, dt, busy, newRoom)
    if (this.quiet < SCOUT_QUIET || this.scouts >= SCOUT_MAX || this.t < SCOUT_FROM || this.t - this.scoutAt < SCOUT_GAP) return
    const spot = this.scoutSpot(here)
    if (!spot) { this.quiet = SCOUT_QUIET - 2; return }
    this.quiet = 0
    this.scouts++
    this.scoutAt = this.t
    const [vx, vz] = spot
    const fy = Math.max(0, floorAt(this.h.nav, vx, vz))
    for (let n = 0; n < 8; n++) this.h.fx.emit({ x: vx, y: fy + 2.4, z: vz, vx: (Math.random() - 0.5) * 3, vy: Math.random() * 2, vz: (Math.random() - 0.5) * 3, color: '#8a8f9e', size: 0.6, sizeEnd: 1.4, life: 0.8 })
    this.h.fx.sparks(vx, fy + 2.4, vz, '#ff5a4a', 12, 6, 0.16)
    const e = createEnemy('heli', this.h.enemyLevel, vx, vz, here, { weak: true, colors: AMBUSH_COLORS })
    e.hp = e.maxHp = 1
    e.bonus = true
    e.floor = fy
    e.leash = [vx - 9, vz - 9, vx + 9, vz + 9]
    this.h.addEnemy(e)
    wake(this.h.world, e)
    this.h.sfx('droneArrive', vx, vz)
    this.h.onScout?.(here)
  }

  /** A free spot in `room` in front of Flux, in his sight (null: none). */
  private scoutSpot(room: number): [number, number] | null {
    const p = this.h.player
    for (const d of SCOUT_AHEAD) {
      for (const a of SCOUT_FAN) {
        const yaw = p.yaw + a
        const x = p.x - Math.sin(yaw) * d
        const z = p.z - Math.cos(yaw) * d
        if (roomAt(this.h.map, x, z) !== room || isSolidAt(this.h.nav, x, z)) continue
        if (!hasLineOfSight(this.h.nav, p.x, p.z, x, z)) continue
        return [x, z]
      }
    }
    return null
  }

  // ─── WAVES ────────────────────────────────────────────────────────────────

  private fountain(x: number, y: number, z: number, n: number, v: number): void {
    for (let k = 0; k < n; k++) this.h.spawnPickup('bolt', v, x, y + 0.6, z)
    this.h.fx.sparks(x, y + 0.5, z, '#ffd84a', 26, 9, 0.2)
    this.h.sfx('bolt', x, z)
  }

  // ─── SPY CAMS ─────────────────────────────────────────────────────────────

  private spawnCams(): void {
    this.camsSpawned = true
    const caught = CAM_ROOMS.map(k => this.h.seen(camKey(k)))
    this.h.showCams(caught)
    for (const k of CAM_ROOMS) {
      if (caught[k]) continue
      const room = this.path[k]
      const r = room !== undefined ? this.h.map.rooms[room] : undefined
      if (!r) continue
      const inset = 0.9
      const x0 = r.x0 * CELL + inset
      const z0 = r.z0 * CELL + inset
      const x1 = (r.x0 + r.w) * CELL - inset
      const z1 = (r.z0 + r.h) * CELL - inset
      const perches: Array<[number, number]> = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
      // It starts in the corner nearest his line of sight as he comes in:
      // from the room's door looking in, or (the start pad) from where he
      // lands, the way he faces.
      const d = this.h.map.doors[r.door]
      const s = this.h.map.start
      const cx = (r.x0 + r.w / 2) * CELL
      const cz = (r.z0 + r.h / 2) * CELL
      const ex = d ? (d.i + 0.5) * CELL : s.x
      const ez = d ? (d.j + 0.5) * CELL : s.z
      const ix = d ? cx - ex : -Math.sin(s.yaw)
      const iz = d ? cz - ez : -Math.cos(s.yaw)
      const il = Math.hypot(ix, iz) || 1
      const at = firstPerch(perches, ex, ez, ix / il, iz / il)
      const [px, pz] = perches[at]!
      const e = createEnemy('heli', this.h.enemyLevel, px, pz, room!, { weak: true, small: false, colors: SPY_COLORS })
      e.hp = e.maxHp = 1
      e.hold = true
      e.fixture = true
      e.spyCam = true
      e.nameKey = 'enemy.spyCam'
      // Under a crane's hanging crate, never through it (a playtest ask).
      const y = camPerchY(this.h.craneLow?.(room!))
      e.floor = y - e.def.fly
      e.hover = [y, y]
      e.leash = [r.x0 * CELL, r.z0 * CELL, (r.x0 + r.w) * CELL, (r.z0 + r.h) * CELL]
      this.h.addEnemy(e)
      this.cams.push({ k, e, perches, at, to: at, caught: false, blink: k * 0.37, darts: 0, dazed: 0 })
    }
  }

  private stepCams(dt: number): void {
    const p = this.h.player
    const fx = -Math.sin(p.yaw)
    const fz = -Math.cos(p.yaw)
    for (const c of this.cams) {
      const e = c.e
      if (c.caught || e.state === 'dead') continue
      // Its lens on him.
      e.yaw = Math.atan2(p.x - e.x, p.z - e.z)
      // A red lamp blinking on top: a dark cam high in a corner, easy to miss.
      c.blink -= dt
      if (c.blink <= 0) {
        c.blink += CAM_BLINK
        this.h.fx.emit({ x: e.x, y: (e.floor ?? 0) + e.y + 0.3, z: e.z, vx: 0, vy: 0, vz: 0, color: '#ff3048', size: 0.7, sizeEnd: 0.15, life: 0.4 })
      }
      const [tx, tz] = c.perches[c.to]!
      const dx = tx - e.x
      const dz = tz - e.z
      const d = Math.hypot(dx, dz)
      if (d > 0.05) {
        const s = Math.min(d, CAM_SPEED * dt)
        e.x += (dx / d) * s
        e.z += (dz / d) * s
        continue
      }
      c.at = c.to
      // Tired out: it hangs where it is, dazed and sparking, a fair target.
      if (c.dazed > 0) {
        const was = c.dazed
        c.dazed = Math.max(0, c.dazed - dt)
        if (Math.floor(was / 0.3) !== Math.floor(c.dazed / 0.3)) this.h.fx.sparks(e.x, (e.floor ?? 0) + e.y + 0.35, e.z, '#ffe14d', 4, 2.5, 0.1)
        continue
      }
      if (c.darts >= CAM_DARTS) {
        c.darts = 0
        c.dazed = CAM_DAZED
        this.h.sfx('fumble', e.x, e.z)
        continue
      }
      // Looked at, near and in sight: it darts to the corner farthest off his aim.
      const ex = e.x - p.x
      const ez = e.z - p.z
      const dist = Math.hypot(ex, ez)
      if (dist > CAM_FLEE_NEAR || dist < 0.5) continue
      const cos = (ex * fx + ez * fz) / dist
      if (cos < Math.cos(CAM_FLEE_ANGLE)) continue
      if (!hasLineOfSight(this.h.nav, p.x, p.z, e.x, e.z)) continue
      c.to = nextPerch(c.perches, c.at, p.x, p.z, fx, fz)
      c.darts++
      this.h.sfx('droneHumHi', e.x, e.z)
    }
  }

  private catchCam(c: Cam): void {
    c.caught = true
    this.h.mark(camKey(c.k))
    const e = c.e
    this.fountain(e.x, (e.floor ?? 0) + e.y - 0.6, e.z, PINATA_N, PINATA_V)
    const caught = CAM_ROOMS.map(k => this.h.seen(camKey(k)))
    const n = caught.filter(Boolean).length
    this.h.showCams(caught)
    this.h.toast('walk.spyCam', { n, of: CAM_ROOMS.length }, '#ff5a6a')
    this.h.onCamCaught?.(n)
    if (n === CAM_ROOMS.length && !this.h.seen(VISOR_KEY)) {
      this.h.mark(VISOR_KEY)
      this.h.toast('walk.visorUnlocked', {}, '#ff3048')
      this.h.sfx('loot')
    }
  }

  // ─── POD ──────────────────────────────────────────────────────────────────

  private buildPod(resumed: boolean): void {
    const spec = this.h.map.cargoPod
    if (!spec) return
    const parts = cargoPodParts()
    const g = new Group()
    const body = staticProp(parts.toon, parts.glow, toonVC(), glowVC(), 0.03)
    g.add(body)
    const bm = new MeshBasicMaterial({ color: '#ff3048', toneMapped: false })
    this.own.push(bm)
    const beacon = new Mesh(parts.beacon, bm)
    g.add(beacon)
    this.beacon = beacon
    g.traverse(o => { if (o instanceof Mesh) this.own.push(o.geometry) })
    g.position.set(spec.x, 0, spec.z)
    g.rotation.y = spec.yaw
    this.h.scene.add(g)
    this.pod = g
    if (resumed) this.podState = 'down'
    else {
      g.visible = false
      // From high over the room, out of the sky the ship crosses.
      this.podFrom = { x: spec.x - 18, y: 42, z: spec.z - 26 }
    }
  }

  private stepPod(dt: number): void {
    const g = this.pod
    const spec = this.h.map.cargoPod
    if (!g || !spec) return
    if (this.podState === 'wait' && this.t >= POD_DROP_AT) {
      this.podState = 'fall'
      g.visible = true
    }
    if (this.podState === 'fall') {
      const u = Math.min(1, (this.t - POD_DROP_AT) / POD_FALL)
      const f = this.podFrom
      const x = f.x + (spec.x - f.x) * u
      const y = f.y * (1 - u * u)
      const z = f.z + (spec.z - f.z) * u
      g.position.set(x, y, z)
      g.rotation.set(-0.6 * (1 - u), spec.yaw, 0)
      this.h.fx.emit({ x, y: y + 1.2, z, vx: 0, vy: 0.5, vz: 0, color: '#ff7a2a', size: 1.6, sizeEnd: 0.3, life: 0.5 })
      this.h.fx.emit({ x, y: y + 1.4, z, vx: 0, vy: 0.8, vz: 0, color: '#3a3d46', size: 1.4, sizeEnd: 3.5, life: 2.4 })
      if (u >= 1) {
        this.podState = 'down'
        g.position.set(spec.x, 0, spec.z)
        g.rotation.set(0, spec.yaw, 0)
        this.h.fx.flash(spec.x, 1.5, spec.z, '#ffb050', 8, 0.35)
        this.h.fx.orbBurst(spec.x, 1.5, spec.z, '#ff7a2a', 2.4)
        this.h.fx.sparks(spec.x, 1.5, spec.z, '#ffd27a', 30, 10, 0.3)
        this.h.sfx('explode', spec.x, spec.z)
        this.h.shake(0.45)
      }
    }
    if (this.podState !== 'down') return
    // The beacon blinks; smoke climbs from it, seen over the walls.
    if (this.beacon) this.beacon.visible = Math.sin(this.t * 6) > -0.2
    this.smokeAcc += dt * SMOKE_RATE
    const c = Math.cos(spec.yaw)
    const s = Math.sin(spec.yaw)
    const sx = spec.x + POD_SMOKE[0] * c + POD_SMOKE[2] * s
    const sz = spec.z - POD_SMOKE[0] * s + POD_SMOKE[2] * c
    while (this.smokeAcc >= 1) {
      this.smokeAcc -= 1
      this.h.fx.emit({ x: sx + (Math.random() - 0.5) * 0.6, y: POD_SMOKE[1], z: sz + (Math.random() - 0.5) * 0.6, vx: 0.3, vy: 3.2 + Math.random(), vz: 0.15, color: '#33363f', size: 1.0, sizeEnd: 4.2, life: 6, drag: 0.05 })
      if (Math.random() < 0.35) this.h.fx.emit({ x: sx, y: POD_SMOKE[1] - 0.3, z: sz, vx: 0, vy: 1.5, vz: 0, color: '#ff7a2a', size: 0.6, sizeEnd: 0.1, life: 0.6 })
    }
  }

  // ─── PUP ──────────────────────────────────────────────────────────────────

  /** The cage: the lesson crate's barred sides with the pup's eyes peering out. */
  private stepCage(dt: number): void {
    // (A pup rescued on an earlier run waits in the crate again: every run frees it.)
    if (this.pupFree) return
    const c = this.h.lessonCrate()
    if (!c) return
    if (!this.cage) this.buildCage(c)
    if (c.broken) {
      this.freePup(c)
      return
    }
    // A yip and a rattle now and then while Flux is near.
    this.yipT -= dt
    const p = this.h.player
    const near = Math.hypot(p.x - c.x, p.z - c.z) < 12
    if (near && this.yipT <= 0) {
      this.yipT = 2.2 + Math.random() * 1.5
      this.h.sfx('pipChirp', c.x, c.z)
      this.h.stamp('walk.yip', c.x, c.y + 1.5, c.z)
      this.spinT = 0.4
    }
    const r = Math.max(0, this.spinT) * 0.25
    this.spinT -= dt
    c.mesh.root.rotation.z = Math.sin(this.t * 40) * r
    if (this.cage) this.cage.rotation.z = c.mesh.root.rotation.z
  }

  private buildCage(c: Crate): void {
    this.cageCrate = c
    const g = new Group()
    const bar = new MeshLambertMaterial({ color: '#9aa3b5' })
    const eye = new MeshBasicMaterial({ color: '#7ff4ff', toneMapped: false })
    this.own.push(bar, eye)
    // Bars a hand off both side faces (the crate's are at ±0.575 m), its eyes
    // between, sunk into the face (never one plane with it).
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const b = new Mesh(new SphereGeometry(1, 6, 4), bar)
        b.scale.set(0.03, 0.4, 0.03)
        b.position.set(sx * 0.66, 0.6, -0.33 + k * 0.22)
        this.own.push(b.geometry)
        g.add(b)
      }
      for (const ez of [-0.09, 0.09]) {
        const e = new Mesh(new SphereGeometry(0.045, 8, 6), eye)
        e.position.set(sx * 0.585, 0.72, ez)
        this.own.push(e.geometry)
        g.add(e)
      }
    }
    g.position.set(c.x, c.y, c.z)
    this.h.scene.add(g)
    this.cage = g
  }

  private freePup(c: Crate): void {
    this.cage?.removeFromParent()
    this.cage = null
    this.pupFree = true
    this.pup = buildScrapPup()
    this.pupX = c.x
    this.pupZ = c.z
    this.pup.root.position.set(c.x, c.y, c.z)
    this.h.scene.add(this.pup.root)
    this.spinT = 0.8
    this.h.fx.riseRing(c.x, c.y + 0.1, c.z, '#7ff4ff', 0.8, 16)
    this.h.sfx('pipChirp', c.x, c.z)
    this.h.toast('walk.pupFreed', {}, '#ffd84a')
    if (!this.h.seen(PUP_KEY)) this.h.mark(PUP_KEY)
  }

  private stepPup(dt: number): void {
    const r = this.pup
    if (!r) return
    const p = this.h.player
    const fx = -Math.sin(p.yaw)
    const fz = -Math.cos(p.yaw)
    // Behind him and a little to his right.
    const tx = p.x - fx * PUP_BEHIND + -fz * PUP_SIDE
    const tz = p.z - fz * PUP_BEHIND + fx * PUP_SIDE
    let dx = tx - this.pupX
    let dz = tz - this.pupZ
    let d = Math.hypot(dx, dz)
    const far = Math.hypot(p.x - this.pupX, p.z - this.pupZ)
    if (far > PUP_LEASH || !hasLineOfSight(this.h.nav, p.x, p.z, this.pupX, this.pupZ) && far > 4) {
      // Lost behind a wall or left behind: it beams to him.
      this.pupX = tx
      this.pupZ = tz
      this.h.fx.riseRing(tx, Math.max(0, floorAt(this.h.nav, tx, tz)) + 0.1, tz, '#7ff4ff', 0.5, 10)
      dx = dz = d = 0
    }
    const want = d > 0.3 ? Math.min(PUP_SPEED, d * 3) : 0
    this.pupSpeed += (want - this.pupSpeed) * Math.min(1, dt * 6)
    if (d > 0.01) {
      this.pupX += (dx / d) * this.pupSpeed * dt
      this.pupZ += (dz / d) * this.pupSpeed * dt
    }
    // It faces where it goes, else what caught its nose, else Flux.
    let lx = p.x
    let lz = p.z
    const sniff = this.sniff()
    if (sniff) { lx = sniff[0]; lz = sniff[1] }
    const face = this.pupSpeed > 0.5 ? Math.atan2(dx, dz) : Math.atan2(lx - this.pupX, lz - this.pupZ)
    let dy = face - this.pupYaw
    while (dy > Math.PI) dy -= Math.PI * 2
    while (dy < -Math.PI) dy += Math.PI * 2
    this.pupYaw += dy * Math.min(1, dt * 8)
    this.tilt += ((sniff ? 1 : 0) - this.tilt) * Math.min(1, dt * 4)
    this.spinT -= dt
    const y = Math.max(0, floorAt(this.h.nav, this.pupX, this.pupZ))
    r.root.position.set(this.pupX, y, this.pupZ)
    r.root.rotation.y = this.pupYaw
    posePup(r, this.t, this.pupSpeed, this.spinT > 0 ? 1 - this.spinT / 0.55 : 0, this.tilt)
  }

  /** Something worth a yip near the pup: an intact crate, a secret's panel, a
   *  spy cam. Each yipped at once; returns where to look while it sniffs. */
  private sniff(): [number, number] | null {
    this.yipT -= 1 / 60
    let target: { key: unknown; x: number; y: number; z: number } | null = null
    for (const c of this.h.crates()) {
      if (c.broken || this.sniffed.has(c) || Math.hypot(c.x - this.pupX, c.z - this.pupZ) > PUP_SNIFF) continue
      target = { key: c, x: c.x, y: c.y + 1.4, z: c.z }
      break
    }
    if (!target) {
      for (const s of this.h.map.terrain?.secrets ?? []) {
        if (this.sniffed.has(s) || Math.hypot(s.panel.x - this.pupX, s.panel.z - this.pupZ) > PUP_SNIFF) continue
        target = { key: s, x: s.panel.x, y: s.panel.y + 0.5, z: s.panel.z }
        break
      }
    }
    if (!target) {
      for (const c of this.cams) {
        if (c.caught || this.sniffed.has(c) || Math.hypot(c.e.x - this.pupX, c.e.z - this.pupZ) > PUP_CAM_SNIFF) continue
        target = { key: c, x: c.e.x, y: (c.e.floor ?? 0) + c.e.y + 0.4, z: c.e.z }
        break
      }
    }
    if (!target) return null
    if (this.yipT <= 0) {
      this.yipT = PUP_YIP_GAP
      this.sniffed.add(target.key)
      this.h.sfx('pipChirp', this.pupX, this.pupZ)
      this.h.stamp('walk.yip', this.pupX, Math.max(0, floorAt(this.h.nav, this.pupX, this.pupZ)) + 0.9, this.pupZ)
    }
    return [target.x, target.z]
  }
}
