import { AdditiveBlending, CircleGeometry, Color, ConeGeometry, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, SphereGeometry, Sprite, SpriteMaterial, type Object3D, type Scene, type SkinnedMesh } from 'three'
import type { Particles } from '../fx/particles'
import { CELL, WALL_H, corridorMouth, type MapData } from '../world/levelGen'
import { flareTexture } from '../world/textures'
import type { Nav } from '../world/nav'
import { floorAt, hasLineOfSight, isSolidAt } from '../world/nav'
import { staticProp, type Rig } from '../models/kit'
import { toonVC, glowVC } from '../models/toon'
import { buildCargoPod, POD_SMOKE } from '../models/cargoPod'
import { buildScrapPup, posePup, type PupRig } from '../models/scrapPup'
import { buildGuideRoute, guideAt, guideProgress, guideTarget, GUIDE_GREET_AHEAD, GUIDE_GREET_SIT, GUIDE_LEAP_H, GUIDE_ON_WAY, type GuideRoute } from './pupGuide'
import { createEnemy, wake } from './enemies'
import type { Enemy, World, PickupKind } from './world'
import { ScrapperCameo } from './scrapperCameo'
import type { CameoBody } from './cameoDuel'
import { ShadeCameo, shadeDue, shadeGate } from './shadeCameo'
import { bareTier } from '../engine/bareTier'
import type { Crate } from './objectives'
import type { AtlasLine } from './atlas'
import { roomAt } from './lessons'
import { doorCentre, peekSpot } from './roomPayoff'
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
 *            salvage bay's wall, then (#224) the Scrapper itself in the Shield
 *            hall, smashing crates by the way out; it turns, looks at Flux,
 *            scratches its head (Atlas: "It knows we're here.", `warn.stalk`)
 *            and leaps away over the wall (`sim/scrapperCameo.ts`), then its shadow sweeping over
 *            the Crossing hall with a roar.
 *   WAVES    The charge room's door opening lets a reward out: one small red
 *            drone from a vent beside it, one shot, a fountain of bolts when
 *            it falls (`WAVE_SIZES`; quick kills of any machines stamp
 *            "DOUBLE!" / "TRIPLE!").
 *   SPYCAMS  Dr. Vex watches: one tiny spy-cam drone in each of the first five
 *            rooms, perched high, darting away from the crosshair. Each shot
 *            down bursts into bolts; all five (over any number of runs) unlock
 *            a Vex-red visor paint. Five eyes ride the level track.
 *   POD      Vex's ship drops a burning cargo pod over the charge room's
 *            wall in the first seconds: a smoke column and a red beacon seen
 *            from the first rooms, and the flame capsule inside it.
 *   PUP      (#223) A scrap pup waits a few steps behind the start pad's door
 *            (PUP_WAIT_IN: by the door it seemed to stand in it). Both ambush
 *            drones down and the door open, it runs out to a spot in front of Flux,
 *            sits a moment, and leads the walk room to room, waiting by every
 *            shut door, up to the cliff hall, where it leaps the pit and waits
 *            (`sim/pupGuide.ts`). It yips at crates, secrets and spy cams,
 *            spins when a machine falls, and lives in the lab after.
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
  spawnPickup(kind: PickupKind, value: number, x: number, y: number, z: number): void
  stamp(key: string, x: number, y: number, z: number): void
  toast(key: string, params?: Record<string, string | number>, color?: string): void
  /** The world the machines act in (a drone woken at once). */
  world: World
  crates(): readonly Crate[]
  /** Is door `id` (a map door's id) open far enough to pass? The pup waits
   *  by a shut one (absent: every door is open). */
  doorOpen?(id: number): boolean
  /** The room group under a point, for scenery that portal culling should
   *  hide with its room (absent: the scene root). */
  propParent?(x: number, z: number): Object3D
  /** A profile flag (`profile.world.seen`): read, and set (saved). */
  seen(key: string): boolean
  mark(key: string): void
  /** The level track's eyes (`hud.spyCams`). */
  showCams(caught: boolean[]): void
  /** How low a crane's hanging load reaches in `room` (null: no crane): a
   *  spy cam there perches under it, never in it. */
  craneLow?(room: number): number | null
  /** The Scrapper is down for good (absent: never). */
  bossDown?(): boolean
  /** Has Vex's opening ship flown off (absent: there is none)? It, or a pad
   *  machine down, starts the Shade's pass through the pad (`ShadeCameo`). */
  shipAway?(): boolean
  /** The playtest rows (`game/playtestLog.ts`), kept out of this module so it
   *  loads without a window: a spy cam was caught (`n` of five this save). */
  onCamCaught?(n: number): void
}

// ─── Tuning ─────────────────────────────────────────────────────────────────

/** The stalker's beats by path index (the room Flux walks into). */
export const STALK_ROOMS = [1, 2, 3, 4] as const
/** The landed pod's solid circles in its own frame (x, z, r; m): the hull
 *  with its splayed fins, and the thrown lid. Flux (0.62 m) stops at the
 *  hull's mouth about 0.6 m from the capsule, inside its pick-up reach. */
export const POD_SOLID: ReadonlyArray<readonly [number, number, number]> = [[0, 0.5, 1.2], [1.45, 1.15, 0.6]]
/** The pod falls this long after landing (s: the ship crosses at 1.2). */
export const POD_DROP_AT = 3.2
export const POD_FALL = 1.8
/** Smoke puffs a second over the pod, and their life (s). */
const SMOKE_RATE = 7
/** A reward wave: drones by the walk's room (path index) whose lesson door
 *  lets them out, how far in from the door's mouth and to its side they burst
 *  out (m). (Owner, 2026-12-16: three in every room was repetitive, a reason
 *  to quit) The start pad's three come from Vex's ship; the charge room lets
 *  ONE out; no other room has a wave. */
export const WAVE_SIZES: Readonly<Record<number, number>> = { 1: 1 }
const WAVE_IN = 2.2
const WAVE_SIDE = 1.4
/** The bolt fountain: pickups, each worth this. */
const FOUNTAIN_N = 10
const FOUNTAIN_V = 2
/** Spy cams: rooms (path indices), how high they perch (m), how close to the
 *  crosshair (rad) and how near (m) before one darts, its speed (m/s). */
export const CAM_ROOMS = [0, 1, 2, 3, 4] as const
/** (Owner, 2026-12-15: "hardly spotted by any player") A cam flies low, a
 *  metre over his eye line, not up under the wall tops (it was WALL_H - 0.9). */
export const CAM_Y = 2.5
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
/** A cam's red lens flare pulses this slowly (s a beat). */
export const CAM_BLINK = 2.4
/**
 * (Owner, 2026-12-15) Where the player cannot miss it: every CAM_SHOW_EVERY s
 * (the first CAM_SHOW_FIRST s after the cams arrive) a cam Flux is near
 * leaves its perch for the way on — into the corridor out of its room, or,
 * where there is none, over the door ledge — and hangs there CAM_SHOW_STAY s,
 * right where he is going (`camShowSpot`).
 */
export const CAM_SHOW_STAY = 5
export const CAM_SHOW_EVERY = 12
export const CAM_SHOW_FIRST = 3
const CAM_SHOW_NEAR = 32
/**
 * (Owner, 2026-12-27; playtest 2026-12-25: the Charge room lost most players,
 * one of them busy with its spy cam in a finished room) Its drones down and
 * its door open, the Charge room's cam holds nobody there: it flies ahead
 * through the open door, low enough for the lintel, waits in his way for him
 * and goes on, and hangs in the next room, a fair target (`camLeadPath`).
 */
export const CAM_LEAD_ROOM = 1
export const CAM_LEAD_Y = 1.95
/** It flies on from a stop with Flux this near (m), or after this long (s)
 *  at the first one, before the door, where it only turns to be seen. */
export const CAM_LEAD_NEAR = 9
const CAM_LEAD_TURN = 0.9
/** How far in from the room's door wall it hangs over the ledge (m), how
 *  high (over the lintel), and how fast it climbs and sinks (m/s). */
const CAM_LEDGE_IN = 1.0
export const CAM_LEDGE_Y = WALL_H + 0.1
const CAM_CLIMB = 2.5
/** A caught cam's bolt piñata. */
const PINATA_N = 8
const PINATA_V = 3
export const SPY_COLORS: EnemyColors = { main: '#1c1a26', deep: '#08060e', accent: '#c8243a', eye: '#ff3048', metal: '#4a1e2a' }
/** Where the pup greets him (owner, 2026-12-15, and #223): GUIDE_GREET_AHEAD m
 *  in front of Flux and PUP_SIDE m to one side, in his view; closer in
 *  (PUP_NEAR) where the room has no space. On his LEFT first: on the right
 *  the buster's arm hid it (the browser check, 2026-12-15). */
export const PUP_AHEAD = GUIDE_GREET_AHEAD
export const PUP_SIDE = 1.4
const PUP_NEAR = 2.4
/** Its top speed (m/s), and the slowest trot. */
const PUP_SPEED = 7.5
const PUP_TROT = 2
/** Its nose's reach (m), for crates and secrets, and for spy cams. */
const PUP_SNIFF = 7
const PUP_CAM_SNIFF = 13
const PUP_YIP_GAP = 2.6
/** The leading pup: a straight run to a point is over within this (m). */
const PUP_THERE = 0.25
/** Fell this far behind Flux along the way (the hidden way skipped rooms):
 *  it beams in ahead of him. */
const PUP_LOST = 25
/** (Owner, 2026-12-20: by the door it clipped into it) Where it waits behind
 *  the pad's door: this much farther into the next room than the way's point
 *  past the door (m along). */
export const PUP_WAIT_IN = 2.5

/** (2026-12-15: the dead-air scouts are gone — the owner: lead the player on
 *  instead; the mission's idle nudge counts the quiet, `IDLE_NUDGE`.)
 *  Dead air (pure, tests): seconds of quiet now, from the last value, whether
 *  anything is going on, and whether Flux changed rooms. */
export const quietAfter = (quiet: number, dt: number, busy: boolean, newRoom: boolean): number =>
  busy || newRoom ? 0 : quiet + dt

/**
 * Where the pup trots (pure, tests): PUP_AHEAD m in front of Flux, PUP_SIDE m
 * to the side it keeps to (`side`: 1 his right, -1 his left) — in his view.
 * Its own side first, then the other, then the same closer in; `open` says
 * whether a spot is free floor he can see. Returns the spot and its side.
 */
export const pupSpot = (
  p: { x: number; z: number; yaw: number }, side: number, open: (x: number, z: number) => boolean
): { x: number; z: number; side: number } => {
  const fx = -Math.sin(p.yaw)
  const fz = -Math.cos(p.yaw)
  const s0 = side < 0 ? -1 : 1
  const at = (ahead: number, s: number) => ({ x: p.x + fx * ahead - fz * s * PUP_SIDE, z: p.z + fz * ahead + fx * s * PUP_SIDE, side: s })
  for (const ahead of [PUP_AHEAD, PUP_NEAR]) {
    for (const s of [s0, -s0]) {
      const c = at(ahead, s)
      if (open(c.x, c.z)) return c
    }
  }
  return at(PUP_NEAR * 0.6, s0)
}

/** The flare's texture; none where there is no 2-D canvas (headless). */
const lensTexture = (): ReturnType<typeof flareTexture> | null => {
  try {
    return typeof document === 'undefined' ? null : flareTexture()
  } catch {
    return null
  }
}

/** A spy cam's lens flare: red, additive, seen through the haze (no fog). */
const flareMaterial = (): SpriteMaterial =>
  new SpriteMaterial({ map: lensTexture(), color: new Color('#ff3a52'), transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false, fog: false })

/** The profile flags. */
export const PUP_KEY = 'pup:rescued'
export const VISOR_KEY = 'paint:vexVisor'
export const camKey = (k: number): string => `spycam:${k}`

/** Chain stamp for the n-th quick kill (null for the first). */
export const chainStamp = (n: number): string | null => (n === 2 ? 'combat.double' : n === 3 ? 'combat.triple' : n >= 4 ? 'combat.mega' : null)
/** (Event-Analysis 2.3.1) Every machine of the Wake-Up Call chains, not only
 *  a reward wave's: kills this close (s) stamp DOUBLE / TRIPLE / MEGA, and
 *  from the third a small bolt burst. A stamp in the first fifteen seconds
 *  (the ambush's two drones) and on every quick pair after it. */
export const KILL_CHAIN_GAP = 2.4
const CHAIN_BURST_N = 4
const CHAIN_BURST_V = 2

/** (Owner, 2026-12-14) A cam perches this far in from the walls (m): at
 *  0.9 m it hugged the wall, dark on a dark wall, and a playtester never saw
 *  it. */
export const CAM_INSET = 1.6
/** …only in the half of its room toward the way out (`aheadPerches`), and it
 *  darts only to a perch at least this far in front of Flux (m): a cam that
 *  fled behind him, to the wall he came in by, was never looked at again —
 *  he walked on to the door (a playtest video, 2026-12-14). */
export const CAM_AHEAD_MIN = 1.5

/** A cam's perches in a room (x0, z0, x1, z1 in m): the corners and wall
 *  middles, CAM_INSET in from the walls, of the half of the room ahead of a
 *  player who comes in at (`ex`, `ez`) and walks along (`ux`, `uz`) to the
 *  way out — at least three. Pure (tests). */
export const aheadPerches = (x0: number, z0: number, x1: number, z1: number, ex: number, ez: number, ux: number, uz: number): Array<[number, number]> => {
  const xs = [x0 + CAM_INSET, (x0 + x1) / 2, x1 - CAM_INSET]
  const zs = [z0 + CAM_INSET, (z0 + z1) / 2, z1 - CAM_INSET]
  const all: Array<{ p: [number, number]; d: number }> = []
  for (let a = 0; a < 3; a++) {
    for (let b = 0; b < 3; b++) {
      if (a === 1 && b === 1) continue
      const p: [number, number] = [xs[a]!, zs[b]!]
      all.push({ p, d: (p[0] - ex) * ux + (p[1] - ez) * uz })
    }
  }
  all.sort((m, n) => n.d - m.d)
  const top = all[0]!.d
  const far = all.filter(c => c.d >= top * 0.5)
  return (far.length >= 3 ? far : all.slice(0, 3)).map(c => c.p)
}

/** Where the walk leaves the `k`-th room of `path`: the mouth, on the room's
 *  wall, of the corridor to the next room (null: the last room). */
export const wayOut = (map: MapData, path: readonly number[], k: number): [number, number] | null => {
  const room = path[k]
  const next = path[k + 1]
  if (room === undefined || next === undefined) return null
  const d = map.doors.find(o => (o.from === room && o.to === next) || (o.to === room && o.from === next))
  if (!d) return null
  if (d.from !== room) return [(d.i + 0.5) * CELL, (d.j + 0.5) * CELL]
  const m = corridorMouth(map, d)
  return [m.x, m.z]
}

/**
 * #224: where the Scrapper comes down past the Shield hall's wall (pure,
 * tests): of room `next`'s floor cells (a cell in from its walls), the one
 * nearest the aim (`ax`, `az`) that cannot be seen from `eye` (just inside
 * the hall's way out), so it lands, and goes, behind the walls. Its middle if
 * none is hidden.
 */
export const hiddenLanding = (map: MapData, nav: Nav, next: number, eye: readonly [number, number], ax: number, az: number): [number, number] => {
  const n = map.rooms[next]!
  let best: [number, number] = [(n.x0 + n.w / 2) * CELL, (n.z0 + n.h / 2) * CELL]
  let bd = Infinity
  for (let i = n.x0 + 1; i < n.x0 + n.w - 1; i++) {
    for (let j = n.z0 + 1; j < n.z0 + n.h - 1; j++) {
      const x = (i + 0.5) * CELL
      const z = (j + 0.5) * CELL
      if (roomAt(map, x, z) !== next || isSolidAt(nav, x, z) || hasLineOfSight(nav, eye[0], eye[1], x, z)) continue
      const d = (x - ax) ** 2 + (z - az) ** 2
      if (d < bd) {
        bd = d
        best = [x, z]
      }
    }
  }
  return best
}

/**
 * Where a cam shows itself on the way on (pure, tests): of the walk's room
 * `k`, its way to the next room. A corridor leaving the room (the start pad's):
 * a way into it — half its length, at most 1.5 cells — at the cam's height.
 * Else the door in the room's own wall: over its ledge, CAM_LEDGE_IN in from
 * the wall, over the lintel. Null at the walk's end.
 */
export const camShowSpot = (map: MapData, path: readonly number[], k: number): { x: number; z: number; y: number; corridor: boolean } | null => {
  const room = path[k]
  const next = path[k + 1]
  if (room === undefined || next === undefined) return null
  const d = map.doors.find(o => (o.from === room && o.to === next) || (o.to === room && o.from === next))
  if (!d) return null
  const ax = d.axis === 'x' ? 1 : 0
  const az = d.axis === 'z' ? 1 : 0
  if (d.from === room) {
    const m = corridorMouth(map, d)
    const dx = (d.i + 0.5) * CELL - m.x
    const dz = (d.j + 0.5) * CELL - m.z
    const L = Math.hypot(dx, dz)
    if (L >= CELL) {
      const go = Math.min(L * 0.5, CELL * 1.5)
      return { x: m.x + (dx / L) * go, z: m.z + (dz / L) * go, y: CAM_Y, corridor: true }
    }
  }
  // The door frame (`levelMesh.doorFramePos`), then in toward this room: the
  // room the corridor leaves is behind the frame (-dir), the one it enters in
  // front of it (+dir).
  const fx = (d.i + 0.5) * CELL + ax * d.dir * CELL / 2
  const fz = (d.j + 0.5) * CELL + az * d.dir * CELL / 2
  const s = d.to === room ? d.dir : -d.dir
  return { x: fx + ax * s * CAM_LEDGE_IN, z: fz + az * s * CAM_LEDGE_IN, y: CAM_LEDGE_Y, corridor: false }
}

/** The stops of a cam leading out of room `k` of the walk (pure, tests): before
 *  the door, in it, and just inside the next room. Empty at the walk's end, or
 *  with no open floor beyond the door. */
export const camLeadPath = (nav: Nav, map: MapData, path: readonly number[], k: number): Array<[number, number]> => {
  const room = path[k]
  const next = path[k + 1]
  if (room === undefined || next === undefined) return []
  const d = map.doors.find(o => (o.from === room && o.to === next) || (o.to === room && o.from === next))
  if (!d) return []
  const on = d.from === room ? d : { ...d, dir: (d.dir === 1 ? -1 : 1) as typeof d.dir }
  const spot = peekSpot(nav, map, on, next)
  if (!spot) return []
  const [cx, cz] = doorCentre(d)
  // The way in to the door: the corridor's mouth, or a cell before a door in the room's own wall.
  const m = corridorMouth(map, d)
  const before: [number, number] = d.from === room && Math.hypot(m.x - cx, m.z - cz) >= CELL
    ? [m.x, m.z]
    : d.axis === 'x' ? [cx - on.dir * CELL, cz] : [cx, cz - on.dir * CELL]
  return [before, [cx, cz], spot]
}

/** A cam's leash grown to reach its show spot (pure, tests): a corridor
 *  visit lies outside its room's rectangle. */
export const camLeash = (l: readonly [number, number, number, number], x: number, z: number): [number, number, number, number] =>
  [Math.min(l[0], x - 0.5), Math.min(l[1], z - 0.5), Math.max(l[2], x + 0.5), Math.max(l[3], z + 0.5)]

/** The perch a cam darts to: of the perches in front of Flux (CAM_AHEAD_MIN
 *  along his look), the one farthest off the line he looks along — never
 *  one behind him. `at` (it stays, a fair target) when there is none. */
export const nextPerch = (perches: ReadonlyArray<readonly [number, number]>, at: number, px: number, pz: number, fx: number, fz: number): number => {
  let best = at
  let bestA = -1
  for (let k = 0; k < perches.length; k++) {
    if (k === at) continue
    const [x, z] = perches[k]!
    const dx = x - px
    const dz = z - pz
    const along = dx * fx + dz * fz
    if (along < CAM_AHEAD_MIN) continue
    const off = Math.abs(Math.atan2(dx * fz - dz * fx, along))
    if (off > bestA) { bestA = off; best = k }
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

interface Cam {
  k: number; e: Enemy; perches: Array<[number, number]>; at: number; to: number; caught: boolean; blink: number; darts: number; dazed: number
  /** Its perch height; where it shows itself (`camShowSpot`), the clock to
   *  its next visit there and the time left on it (> 0: going or there). */
  y: number
  show: { x: number; z: number; y: number } | null
  showT: number
  stay: number
  /** Leading the way on (`camLeadPath`): its stops, the one it is at or going to, and the time there. */
  lead: { path: Array<[number, number]>; i: number; t: number } | null
  /** Its red lens flare. */
  flare: Sprite | null
}
interface Wave { left: Enemy[] }

export class TutorialLife {
  private t = 0
  private readonly path: number[]
  private readonly own: Array<{ dispose(): void }> = []
  // Stalker
  private stalked = new Set<number>()
  private beat: { kind: number; t: number; x: number; z: number; nx: number; nz: number } | null = null
  private bulge: Mesh | null = null
  private cameo: ScrapperCameo | null = null
  /** The Shade's pass through the start pad, and the pad's machines down so far. */
  private shadeIn: ShadeCameo | null = null
  private padKills = 0
  private shadow: Mesh | null = null
  // Waves
  private waves: Wave[] = []
  /** The walk's rooms (path indices) whose wave is out. */
  private readonly waved = new Set<number>()
  /** The kill chain (`KILL_CHAIN_GAP`): its length and its last kill's time. */
  private chain = 0
  private chainAt = -99
  // Spy cams
  private cams: Cam[] = []
  /** The Charge room's door is open: its cam leads on once the room is quiet. */
  private leadDue = false
  private camsSpawned = false
  // Pod
  private pod: Group | null = null
  private beacon: Mesh | null = null
  private podState: 'wait' | 'fall' | 'down' = 'wait'
  /** The pod's solid circles in the nav (on once it is down). */
  private podProps: Array<{ x: number; z: number; r: number; active: boolean }> = []
  private smokeAcc = 0
  private podFrom = { x: 0, y: 0, z: 0 }
  // Pup (#223: the guide)
  private pup: PupRig | null = null
  private readonly route: GuideRoute | null
  /** 'behind' its door, 'out' to its greeting spot, 'sit' there, 'join' the
   *  way, 'lead' along it. */
  private pupMode: 'behind' | 'out' | 'sit' | 'join' | 'lead' = 'behind'
  private pupX = 0
  private pupZ = 0
  private pupY = 0
  private pupYaw = 0
  private pupSpeed = 0
  /** Its place on the way (m along), and Flux's. */
  private pupS = 0
  private playerS = -1
  /** Straight-run waypoints (the greeting, the join), and how long it has sat. */
  private runTo: Array<[number, number]> = []
  private sitT = 0
  private sitting = 0
  private readonly at = { x: 0, z: 0, leap: -1 }
  private spinT = 0
  private yipT = 0
  private tilt = 0
  private sniffed = new Set<unknown>()

  constructor(private readonly h: LifeHost, path: number[], resumed: boolean) {
    this.path = path
    this.buildPod(resumed)
    this.route = buildGuideRoute(h.map, path)
    if (this.route) this.buildPup(resumed)
    this.buildCameo()
    if (!resumed && !bareTier()) {
      const g = shadeGate(h.map, h.nav, path)
      if (g && path[0] !== undefined) this.shadeIn = new ShadeCameo(h, g, path[0])
    }
    this.warmFlare()
  }

  /** The cams spawn on the first live frame, and their flare's program (an
   *  unfogged sprite) is the only one in the sector nothing else uses: it
   *  linked as play began, a ~1 s freeze (the browser check, 2026-12-16).
   *  A hidden twin from the start: the loader's precompile shows hidden
   *  props for its compile call, so the program links behind the loader. */
  private warmFlare(): void {
    const m = flareMaterial()
    const s = new Sprite(m)
    s.visible = false
    this.h.scene.add(s)
    this.own.push({ dispose: () => { s.removeFromParent(); m.dispose() } })
    // The same for the beats' own materials, made as each beat starts: the
    // wall bulge's Lambert linked in room 2 and the sweeping shadow's basic
    // program in rooms 4–5, mid-play (the tutorial perf run, 2026-12-17).
    const twins = [
      new Mesh(new SphereGeometry(0.1, 4, 3), new MeshLambertMaterial({ color: '#5a6170' })),
      new Mesh(new CircleGeometry(0.1, 4), new MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }))
    ]
    for (const t of twins) {
      t.visible = false
      this.h.scene.add(t)
      this.own.push({ dispose: () => { t.removeFromParent(); t.geometry.dispose(); (t.material as MeshBasicMaterial).dispose() } })
    }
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
    // The Scrapper stands by its crates until Flux walks in; past its hall
    // (a checkpoint farther on) it is not waiting any more.
    // (Nor when he is beaten already: a resume after Flux brought him down here.)
    if (this.cameo && !this.cameo.started && (k > 3 || this.h.bossDown?.())) this.cameo.dispose()
    if (this.cameo && !this.cameo.started) this.cameo.update(dt, this.h.player.x, this.h.player.z)
    this.stepBeat(dt)
    this.stepCams(dt)
    this.stepPup(dt)
    this.stepShadeIn(dt, k)
  }

  /** The Shade's pass (`ShadeCameo`): once the ship is off or a pad machine
   *  is down, with Flux still in the pad; past the pad, it never comes. */
  private stepShadeIn(dt: number, k: number): void {
    const s = this.shadeIn
    if (!s || s.done) return
    const p = this.h.player
    if (!s.started) {
      // (Nor on the weakest settings: `engine/bareTier.ts`)
      if (k > 0 || bareTier()) {
        s.finish()
        return
      }
      if (!shadeDue(this.padKills, this.h.shipAway?.() ?? false) || !s.canStart(this.h.map, p.x, p.z)) return
      s.start(this.h.map, this.h.nav, p.x, p.z)
    }
    s.update(dt, p.x, p.z)
  }

  /** A walkthrough door opened: a lesson's lets a reward wave out. */
  onGatePassed(room: number, steps: readonly string[], door: number): void {
    if (this.path[CAM_LEAD_ROOM] === room) this.leadDue = true
    if (!steps.some(s => s === 'charge' || s === 'crate' || s === 'slide' || s === 'chest')) return
    const k = this.path.indexOf(room)
    const n = WAVE_SIZES[k] ?? 0
    if (n <= 0 || this.waved.has(k)) return
    this.waved.add(k)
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
    if (e.room === this.path[0] && !e.spyCam) this.padKills++
    // The pup spins for every fall it sees.
    if (this.pup && Math.hypot(e.x - this.pupX, e.z - this.pupZ) < 16) this.spinT = 0.55
    const cam = this.cams.find(c => c.e === e)
    if (cam && !cam.caught) this.catchCam(cam)
    // The chain: any machine (a spy cam is a catch, not a kill).
    if (!e.spyCam) {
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
    const props = this.h.nav.props
    for (const p of this.podProps) { const i = props.indexOf(p); if (i >= 0) props.splice(i, 1) }
    for (const m of [this.bulge, this.shadow]) m?.removeFromParent()
    this.cameo?.dispose()
    this.shadeIn?.dispose()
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
    if (k === 3) this.cameo?.start()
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
        // #224: the Scrapper itself, by the way out (`ScrapperCameo`).
        const c = this.cameo
        if (c) c.update(dt, p.x, p.z)
        if (!c || c.done) this.beat = null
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

  /** The Scrapper on show, for Flux's shots (`sim/cameoDuel.ts`). */
  get cameoBody(): CameoBody | null {
    return this.cameo?.body ?? null
  }

  /** The bodies of the two, for what is out of view (`Mission.hideUnseen`). */
  get cameoRig(): Rig | null {
    return this.cameo?.rig ?? null
  }
  get pupBody(): { mesh: SkinnedMesh; outline: SkinnedMesh | null } | null {
    const r = this.pup?.root
    const [mesh, outline] = r?.visible ? r.children as SkinnedMesh[] : []
    // (Drawn in code it has no joints: three culls its parts itself)
    return mesh?.isSkinnedMesh ? { mesh, outline: outline?.isSkinnedMesh ? outline : null } : null
  }

  /** #224: the Scrapper by the Shield hall's way out (`ScrapperCameo`),
   *  there from the start; it comes down in the next room's floor nearest its
   *  aim that cannot be seen from the hall's way out. */
  private buildCameo(): void {
    const map = this.h.map
    const nav = this.h.nav
    const room = this.path[3]
    const next = this.path[4]
    const r = room === undefined ? undefined : map.rooms[room]
    const exit = wayOut(map, this.path, 3)
    if (!r || !exit || next === undefined) return
    const cx = (r.x0 + r.w / 2) * CELL
    const cz = (r.z0 + r.h / 2) * CELL
    // Into the room from the way out, along the wall's normal.
    const dx = cx - exit[0]
    const dz = cz - exit[1]
    const [nx, nz] = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)]
    const eye: [number, number] = [exit[0] + nx * CELL, exit[1] + nz * CELL]
    const land = (ax: number, az: number) => hiddenLanding(map, nav, next, eye, ax, az)
    this.cameo = new ScrapperCameo(this.h, exit, nx, nz, cx, cz, land, (x, z) => isSolidAt(nav, x, z), WALL_H)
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
      // It starts at the perch nearest his line of sight as he comes in:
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
      // Its perches: the half of the room toward the way out (the door on to
      // the next room of the walk), so it is ahead of him all the way there.
      const out = wayOut(this.h.map, this.path, k)
      const ox = out ? out[0] - ex : ix
      const oz = out ? out[1] - ez : iz
      const ol = Math.hypot(ox, oz) || 1
      const perches = aheadPerches(r.x0 * CELL, r.z0 * CELL, (r.x0 + r.w) * CELL, (r.z0 + r.h) * CELL, ex, ez, ox / ol, oz / ol)
      const at = firstPerch(perches, ex, ez, ix / il, iz / il)
      const [px, pz] = perches[at]!
      const e = createEnemy('heli', this.h.enemyLevel, px, pz, room!, { weak: true, small: false, colors: SPY_COLORS })
      e.hp = e.maxHp = 1
      e.hold = true
      e.fixture = true
      e.spyCam = true
      e.nameKey = 'enemy.spyCam'
      // Under a crane's hanging crate, never through it (a playtest ask).
      const low = this.h.craneLow?.(room!)
      const y = camPerchY(low)
      e.floor = y - e.def.fly
      e.leash = [r.x0 * CELL, r.z0 * CELL, (r.x0 + r.w) * CELL, (r.z0 + r.h) * CELL]
      this.h.addEnemy(e)
      // Its visits to the way on: never up into a crane's load either.
      const sp = camShowSpot(this.h.map, this.path, k)
      const show = sp ? { x: sp.x, z: sp.z, y: sp.corridor ? y : Math.min(sp.y, low == null ? sp.y : low - CAM_UNDER_CRANE) } : null
      // Its leash (the room) reaches out to that spot: the start pad's cam
      // hung at the room's edge, held there by its leash, never in the
      // corridor (the browser check, 2026-12-15).
      if (show && e.leash) e.leash = camLeash(e.leash, show.x, show.z)
      this.cams.push({ k, e, perches, at, to: at, caught: false, blink: k * 0.37, darts: 0, dazed: 0, y, show, showT: CAM_SHOW_FIRST + k * 0.8, stay: 0, lead: null, flare: this.camFlare() })
    }
  }

  /** A cam's lens flare: a red additive sprite over its lens, pulsing slowly
   *  (`poseFlare`), seen across a room and through the haze (no canvas, no
   *  texture: headless). */
  private camFlare(): Sprite | null {
    const m = flareMaterial()
    const s = new Sprite(m)
    s.renderOrder = 6
    this.h.scene.add(s)
    this.own.push({ dispose: () => { s.removeFromParent(); m.dispose() } })
    return s
  }

  /** The flare on the lens (the cam faces Flux): a slow red breath, CAM_BLINK
   *  s a beat; a quick stutter while it hangs dazed. */
  private poseFlare(c: Cam): void {
    const f = c.flare
    if (!f) return
    const e = c.e
    if (c.caught || e.state === 'dead') { f.visible = false; return }
    f.visible = true
    const fy = Math.sin(e.yaw)
    const fz = Math.cos(e.yaw)
    f.position.set(e.x + fy * 0.46, (e.floor ?? 0) + e.y + 0.04, e.z + fz * 0.46)
    const beat = 0.5 - 0.5 * Math.cos((this.t + c.k * 0.37) * Math.PI * 2 / CAM_BLINK)
    const k = c.dazed > 0 ? (Math.floor(this.t * 14) & 1 ? 0.2 : 0.7) : beat
    f.scale.setScalar(0.75 + 1.05 * k)
    ;(f.material as SpriteMaterial).opacity = 0.3 + 0.7 * k
  }

  /** The Charge room is done with: its cam, still up, sets off for the next room. */
  private startLead(): void {
    if (!this.leadDue) return
    const room = this.path[CAM_LEAD_ROOM]!
    if (this.h.enemies.some(e => e.room === room && e.state !== 'dead' && !e.spyCam && !e.fixture && !e.sky && !e.optional && !e.dormant)) return
    this.leadDue = false
    const c = this.cams.find(o => o.k === CAM_LEAD_ROOM)
    // (Only for a player still in the room it leads out of.)
    if (!c || c.caught || c.e.state === 'dead' || roomAt(this.h.map, this.h.player.x, this.h.player.z) !== room) return
    const path = camLeadPath(this.h.nav, this.h.map, this.path, CAM_LEAD_ROOM)
    if (!path.length) return
    c.lead = { path, i: 0, t: 0 }
    c.stay = c.dazed = c.darts = 0
    for (const [x, z] of path) if (c.e.leash) c.e.leash = camLeash(c.e.leash, x, z)
    this.h.sfx('droneHumHi', c.e.x, c.e.z)
  }

  /** One step of a cam leading on: to its stop, there until Flux is near (its
   *  lens on him), then the next; the last one is its perch from then on. */
  private stepLead(c: Cam, dt: number): void {
    const l = c.lead!
    const e = c.e
    const [x, z] = l.path[l.i]!
    const f = CAM_LEAD_Y - e.def.fly
    const f0 = e.floor ?? f
    e.floor = f0 + Math.max(-CAM_CLIMB * dt, Math.min(CAM_CLIMB * dt, f - f0))
    const dx = x - e.x
    const dz = z - e.z
    const d = Math.hypot(dx, dz)
    if (d > 0.05) {
      const s = Math.min(d, CAM_SPEED * dt)
      e.x += (dx / d) * s
      e.z += (dz / d) * s
      return
    }
    l.t += dt
    const last = l.i === l.path.length - 1
    // Before the door: down to its height, a turn to be seen, then through.
    if (l.i === 0 && (l.t < CAM_LEAD_TURN || Math.abs(e.floor - f) > 0.05)) return
    if (last) {
      if (Math.hypot(e.x - this.h.player.x, e.z - this.h.player.z) > CAM_LEAD_NEAR) return
      // He has followed: it hangs here, a fair target.
      c.lead = null
      c.perches = [[x, z]]
      c.at = c.to = 0
      c.y = CAM_LEAD_Y
      c.show = null
      return
    }
    l.i++
    l.t = 0
    if (l.i === 1) this.h.sfx('droneHumHi', e.x, e.z)
  }

  private stepCams(dt: number): void {
    this.startLead()
    const p = this.h.player
    const fx = -Math.sin(p.yaw)
    const fz = -Math.cos(p.yaw)
    for (const c of this.cams) {
      const e = c.e
      if (c.caught || e.state === 'dead') { this.poseFlare(c); continue }
      // Its lens on him.
      e.yaw = Math.atan2(p.x - e.x, p.z - e.z)
      this.poseFlare(c)
      if (c.lead) { this.stepLead(c, dt); continue }
      const going = c.stay > 0 && !!c.show
      const [tx, tz] = going ? [c.show!.x, c.show!.z] : c.perches[c.to]!
      // Up or down to the height it is going to (a perch, a ledge).
      const wantF = (going ? c.show!.y : c.y) - e.def.fly
      const f0 = e.floor ?? wantF
      e.floor = f0 + Math.max(-CAM_CLIMB * dt, Math.min(CAM_CLIMB * dt, wantF - f0))
      const dx = tx - e.x
      const dz = tz - e.z
      const d = Math.hypot(dx, dz)
      if (d > 0.05) {
        const s = Math.min(d, CAM_SPEED * dt)
        e.x += (dx / d) * s
        e.z += (dz / d) * s
        continue
      }
      if (going) {
        // Hanging on the way on: then home to its perch.
        c.stay -= dt
        if (c.stay <= 0) { c.stay = 0; c.showT = CAM_SHOW_EVERY }
      } else c.at = c.to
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
      const ex = e.x - p.x
      const ez = e.z - p.z
      const dist = Math.hypot(ex, ez)
      // Now and then, with Flux about, off to show itself on the way on.
      if (!going && c.show) {
        if (dist < CAM_SHOW_NEAR) c.showT -= dt
        if (c.showT <= 0) {
          c.stay = CAM_SHOW_STAY
          this.h.sfx('droneHumHi', e.x, e.z)
          continue
        }
      }
      // Looked at, near and in sight: it darts to the corner farthest off his aim.
      if (dist > CAM_FLEE_NEAR || dist < 0.5) continue
      const cos = (ex * fx + ez * fz) / dist
      if (cos < Math.cos(CAM_FLEE_ANGLE)) continue
      if (!hasLineOfSight(this.h.nav, p.x, p.z, e.x, e.z)) continue
      const to = nextPerch(c.perches, going ? -1 : c.at, p.x, p.z, fx, fz)
      // Nowhere ahead of him to go: it holds still, a fair target.
      if (to < 0 || (!going && to === c.at)) continue
      c.to = to
      c.stay = 0
      c.showT = CAM_SHOW_EVERY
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
    const bm = new MeshBasicMaterial({ color: '#ff3048', toneMapped: false })
    this.own.push(bm)
    const { root: g, beacon } = buildCargoPod(toonVC(), glowVC(), bm)
    this.beacon = beacon
    g.traverse(o => { if (o instanceof Mesh) this.own.push(o.geometry) })
    g.position.set(spec.x, 0, spec.z)
    g.rotation.y = spec.yaw
    this.h.scene.add(g)
    this.pod = g
    // (Owner, 2026-12-16: Flux walked right into the hull) Solid once it has
    // landed: the hull with its fins, and the lid on the floor beside it. The
    // capsule in its mouth stays in reach (`POD_SOLID`).
    const cs = Math.cos(spec.yaw)
    const sn = Math.sin(spec.yaw)
    this.podProps = POD_SOLID.map(([lx, lz, r]) => ({ x: spec.x + lx * cs + lz * sn, z: spec.z - lx * sn + lz * cs, r, active: resumed }))
    for (const p of this.podProps) this.h.nav.props.push(p)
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
        for (const p of this.podProps) p.active = true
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

  // ─── PUP (#223: the guide) ─────────────────────────────────────────────

  /** The way's point at `s` m along (`this.at`). */
  private wayAt(s: number): { x: number; z: number; leap: number } {
    return guideAt(this.route!, s, this.at)
  }

  private doorOpen(id: number): boolean {
    return this.h.doorOpen?.(id) ?? true
  }

  /** Built behind the start pad's door, facing it (a resume: on the way, ahead of him). */
  private buildPup(resumed: boolean): void {
    const r = this.route!
    this.pup = buildScrapPup()
    this.h.scene.add(this.pup.root)
    this.pupS = resumed ? r.startS : r.startS + PUP_WAIT_IN
    // (wayAt hands back one shared point: copy it before the next call.
    // Read after, the spot was the door's own line and the pup stood in the
    // shut door, owner 2026-12-20.)
    const a = this.wayAt(this.pupS)
    this.pupX = a.x
    this.pupZ = a.z
    const b = this.wayAt(r.startS - 1)
    this.pupYaw = Math.atan2(b.x - this.pupX, b.z - this.pupZ)
    this.sitting = 1
    if (resumed) {
      this.pupMode = 'lead'
      this.playerS = -1
    }
    this.place(0)
  }

  private stepPup(dt: number): void {
    const r = this.route
    if (!this.pup || !r) return
    const p = this.h.player
    // Where Flux is along the way: near his last place (the rows of the level
    // run back and forth), or anywhere once he turns up far from it (#220's
    // hidden way comes out in the cliff hall).
    const first = this.playerS < 0
    let pr = guideProgress(r, p.x, p.z, first ? 0 : this.playerS, first ? Infinity : 30)
    if (pr.d > GUIDE_ON_WAY) {
      const far = guideProgress(r, p.x, p.z, 0, Infinity)
      if (far.d < 3) pr = far
    }
    const onWay = pr.d <= GUIDE_ON_WAY
    if (onWay || first) this.playerS = pr.s
    let moving = false
    let tx = this.pupX
    let tz = this.pupZ
    switch (this.pupMode) {
      case 'behind':
        // (Owner, 2026-12-20) One drone down opens the door, but the pup
        // waits for both: then out it runs, to a spot in his view. Gone
        // through the door with one still up, he finds it leading.
        if (!this.doorOpen(r.firstDoor)) break
        if (this.playerS > r.pts[0]!.s + 1.5) {
          this.pupMode = 'lead'
          this.h.sfx('pipChirp', this.pupX, this.pupZ)
          if (!this.h.seen(PUP_KEY)) this.h.mark(PUP_KEY)
          break
        }
        if (!this.h.enemies.some(e => e.ambush && e.state !== 'dead')) {
          const past = this.wayAt(r.startS)
          const px = past.x
          const pz = past.z
          const way = this.wayAt(r.pts[0]!.s)
          const nav = this.h.nav
          const room = this.path[0]!
          const open = (x: number, z: number): boolean =>
            !isSolidAt(nav, x, z) && hasLineOfSight(nav, p.x, p.z, x, z) && roomAt(this.h.map, x, z) === room
          const spot = pupSpot(p, -1, open)
          // To the door, back along the corridor to the pad's side of it, then to the spot.
          this.runTo = [[px, pz], [way.x, way.z], [spot.x, spot.z]]
          this.pupMode = 'out'
          this.h.sfx('pipChirp', this.pupX, this.pupZ)
          if (!this.h.seen(PUP_KEY)) this.h.mark(PUP_KEY)
        }
        break
      case 'out':
      case 'join': {
        const w = this.runTo[0]
        if (!w) {
          if (this.pupMode === 'out') {
            this.pupMode = 'sit'
            this.sitT = 0
            this.spinT = 0.8
            this.h.fx.riseRing(this.pupX, this.pupY + 0.1, this.pupZ, '#7ff4ff', 0.8, 16)
            this.h.stamp('walk.yip', this.pupX, this.pupY + 0.9, this.pupZ)
          } else {
            this.pupMode = 'lead'
            this.pupS = r.pts[0]!.s
          }
          break
        }
        moving = this.runToward(w[0], w[1], dt)
        tx = w[0]
        tz = w[1]
        if (!moving) this.runTo.shift()
        break
      }
      case 'sit':
        // Its greeting: in his view a moment, then it leads (#223: "sits down
        // there for 1 second and then starts leading").
        if ((this.sitT += dt) >= GUIDE_GREET_SIT) {
          const w = this.wayAt(r.pts[0]!.s)
          this.runTo = [[w.x, w.z]]
          this.pupMode = 'join'
        }
        break
      case 'lead': {
        if (this.playerS < 0) this.playerS = 0
        // A resume, or the hidden way: it beams in ahead of him.
        if (first || (onWay && this.playerS - this.pupS > PUP_LOST)) {
          const s = guideTarget(r, this.playerS, this.playerS, (d) => this.doorOpen(d))
          this.pupS = Math.max(0, s)
          const a = this.wayAt(this.pupS)
          this.pupX = a.x
          this.pupZ = a.z
          if (!first) this.h.fx.riseRing(a.x, Math.max(0, floorAt(this.h.nav, a.x, a.z)) + 0.1, a.z, '#7ff4ff', 0.5, 10)
        }
        const target = guideTarget(r, this.playerS, this.pupS, (d) => this.doorOpen(d))
        // On ahead to the target, never back: he walked back, it waits for him
        // where it is, looking at him (owner, 2026-12-21).
        const ahead = target - this.pupS
        if (ahead > 0.15) {
          const want = Math.min(PUP_SPEED, Math.max(PUP_TROT, Math.abs(ahead) * 2.5))
          this.pupSpeed += (want - this.pupSpeed) * Math.min(1, dt * 6)
          const step = Math.min(Math.abs(ahead), this.pupSpeed * dt) * Math.sign(ahead)
          const from = this.wayAt(this.pupS)
          const fx0 = from.x
          const fz0 = from.z
          this.pupS += step
          const a = this.wayAt(this.pupS)
          this.pupX = a.x
          this.pupZ = a.z
          tx = a.x + (a.x - fx0) * 10
          tz = a.z + (a.z - fz0) * 10
          moving = Math.abs(step) > 1e-4
        } else {
          this.pupSpeed += (0 - this.pupSpeed) * Math.min(1, dt * 8)
        }
        break
      }
    }
    if (!moving && this.pupMode !== 'out' && this.pupMode !== 'join') this.pupSpeed += (0 - this.pupSpeed) * Math.min(1, dt * 8)
    // It sits where it waits (behind its door, its greeting, a shut door).
    this.sitting += ((moving ? 0 : 1) - this.sitting) * Math.min(1, dt * 6)
    // It faces where it goes; waiting, what caught its nose, else Flux.
    let lx = p.x
    let lz = p.z
    if (this.pupMode === 'behind') {
      const b = this.wayAt(r.startS - 1)
      lx = b.x
      lz = b.z
    } else {
      const sniff = moving ? null : this.sniff(dt)
      if (sniff) { lx = sniff[0]; lz = sniff[1] }
      this.tilt += ((sniff ? 1 : 0) - this.tilt) * Math.min(1, dt * 4)
    }
    const face = moving ? Math.atan2(tx - this.pupX, tz - this.pupZ) : Math.atan2(lx - this.pupX, lz - this.pupZ)
    let dy = face - this.pupYaw
    while (dy > Math.PI) dy -= Math.PI * 2
    while (dy < -Math.PI) dy += Math.PI * 2
    this.pupYaw += dy * Math.min(1, dt * 8)
    this.spinT -= dt
    this.place(dt)
  }

  /** A straight run toward (x, z) this step; false once it is there. */
  private runToward(x: number, z: number, dt: number): boolean {
    const dx = x - this.pupX
    const dz = z - this.pupZ
    const d = Math.hypot(dx, dz)
    if (d < PUP_THERE) return false
    const want = Math.min(PUP_SPEED, Math.max(PUP_TROT * 1.5, d * 3))
    this.pupSpeed += (want - this.pupSpeed) * Math.min(1, dt * 6)
    const k = Math.min(d, this.pupSpeed * dt) / d
    this.pupX += dx * k
    this.pupZ += dz * k
    return true
  }

  /** The rig where the pup is: on the floor, or on the cliff's leap arc. */
  private place(dt: number): void {
    const r = this.pup!
    const nav = this.h.nav
    let y = Math.max(0, floorAt(nav, this.pupX, this.pupZ))
    if (this.pupMode === 'lead' && this.route) {
      const a = this.wayAt(this.pupS)
      if (a.leap >= 0) {
        // Over the pit: an arc from lip to lip (the floor under it is the pit's).
        const q = this.route.pts.find(o => o.leap)!
        const i = this.route.pts.indexOf(q)
        const b = this.route.pts[i + 1]!
        const y0 = Math.max(0, floorAt(nav, q.x, q.z))
        const y1 = Math.max(0, floorAt(nav, b.x, b.z))
        y = y0 + (y1 - y0) * a.leap + Math.sin(a.leap * Math.PI) * GUIDE_LEAP_H
      }
    }
    this.pupY = y
    r.root.position.set(this.pupX, y, this.pupZ)
    r.root.rotation.y = this.pupYaw
    posePup(r, this.t, this.pupSpeed, this.spinT > 0 ? 1 - this.spinT / 0.55 : 0, this.tilt, this.sitting)
    void dt
  }

  /** Something worth a yip near the pup: an intact crate, a secret's panel, a
   *  spy cam. Each yipped at once; returns where to look while it sniffs. */
  private sniff(dt: number): [number, number] | null {
    this.yipT -= dt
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
