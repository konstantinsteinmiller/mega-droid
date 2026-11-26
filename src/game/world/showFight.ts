import type { HoundPose } from '../models/miniBoss/steelHound'
import type { RivalPose } from '../models/rival'

/**
 * ─── The window fight (#221, #222): a loop, as a pure function of time ──────
 *
 * Seen through the second room's window: the Crimson (Flux grown up, an arm
 * cannon) against a Steel Hound, the Blaze sector's mini-boss, in a sealed
 * boss arena with two wall-kick towers, a lift, flame jets and pillars.
 * SHOW_LEN seconds, then again, the same every time. He never closes in: he
 * fights the way Flux does, at range, always on the move, and fires from the
 * air as often as from the floor.
 *
 *    0 –  3.2  the hound howls; he charges on the left tower, somersaults off
 *              it and fires the charged shot on the way down
 *    3.2 – 5.2  it spits two fireballs; he PARRIES the first back into it,
 *              leaps the second and rakes it with buster fire from the air
 *    5.2 – 7.6  the CLASH: his beam against its fire, pushed to and fro until
 *              it blows and throws both back
 *    7.6 – 9.6  it lunges; he dashes to the tower, wall-kicks up it and
 *              freezes the hound with an Ice Lance on the way to the lift
 *    9.6 –12.4  riding the lift up, rapid fire into the ice until it shatters
 *   12.4 –14.4  it leaps onto the far tower and rains fireballs; he runs,
 *              vaults a flame jet and knocks it down with a Thunder Arc
 *   14.4 –15.9  a dash, then a Flame Wave along the floor
 *   15.9 –19.6  it breathes fire; he somersaults over it, hangs on his
 *              thrusters charging, and fires the giant shot that breaks it
 *   19.6 –24    he lands, raises the cannon to the window, hops back to his
 *              tower; the hound drops back in
 *
 * Everything is in the arena's own frame: x across the window (right +), z
 * toward the viewer, y up from the arena's floor; yaw the game's way (a
 * machine faces (sin yaw, cos yaw)).
 */

export const SHOW_LEN = 24

/** Both fighters are drawn this much over their build size, so they read from across the room. */
export const ACTOR = 1.1

// ─── The arena's pieces the fight uses (the view builds them from these) ─────

/** The two wall-kick towers: their middles (x = ±), half width, depth span, top. */
export const TOWER = { x: 6.85, hw: 1, z0: -2.3, z1: 0.15, top: 2 } as const
/** The lift in the middle back: its deck's middle and half sizes. */
export const LIFT_AT = { x: 0, z: -3.3, hw: 1.2, hd: 0.85, low: 0.22, high: 2.05 } as const
/** The flame jets' grates, along the floor between the two fighters' lanes. */
export const JETS: ReadonlyArray<{ x: number; z: number }> = [{ x: -4.3, z: -0.3 }, { x: -1.35, z: -0.3 }, { x: 2.7, z: -0.3 }]
/** When each jet burns: [jet, from, to] (s). */
export const BURNS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 0.5, 1.7], [2, 1.9, 2.8], [2, 5.9, 7.0], [1, 10.2, 11.3], [1, 13.6, 14.6], [0, 14.3, 15.2], [2, 16.9, 18.1], [0, 20.6, 21.6]
]
/** How long before a jet burns its grate glows (s). */
export const BURN_WARN = 0.6

/** Heights over an actor's feet (m): his cannon, his chest; the hound's middle, mouth, stacks. */
const MUZZLE_H = 1.45 * ACTOR
export const HOUND_MID = 1.05 * ACTOR
const MOUTH_H = 1.5 * ACTOR

// ─── Easing ──────────────────────────────────────────────────────────────────

const clamp01 = (u: number): number => Math.max(0, Math.min(1, u))
const smooth = (u: number): number => u * u * (3 - 2 * u)
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u
const bell = (t: number, a: number, b: number): number => (t > a && t < b ? Math.sin(Math.PI * (t - a) / (b - a)) : 0)
/** 1 between `a` and `b`, ramping up over `up` before `a` and down over `down` after `b`. */
const win = (t: number, a: number, b: number, up = 0.18, down = up): number => clamp01((t - (a - up)) / up) * (1 - clamp01((t - b) / down))
const most = (t: number, spans: ReadonlyArray<readonly [number, number]>, up: number, down = up): number => {
  let k = 0
  for (const [a, b] of spans) k = Math.max(k, win(t, a, b, up, down))
  return k
}
const wrap = (time: number): number => ((time % SHOW_LEN) + SHOW_LEN) % SHOW_LEN
/** The short way round from `a` to `b`. */
const turn = (a: number, b: number, k: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k

// ─── The paths ───────────────────────────────────────────────────────────────

type Move = 'still' | 'run' | 'dash' | 'leap' | 'kick' | 'ride' | 'hover' | 'skid'
/** Be at (x, y, z) at `t`, having got there by `move`, rising `arc` over the straight line. */
export interface Mark { t: number; x: number; y: number; z: number; move: Move; arc: number }

const at = (t: number, x: number, y: number, z: number, move: Move = 'still', arc = 0): Mark => ({ t, x, y, z, move, arc })

/** The lift's deck over the floor at `t` (s). */
export const liftY = (time: number): number => {
  const t = wrap(time)
  const up = smooth(clamp01((t - 9.7) / 1.6))
  const down = smooth(clamp01((t - 12.4) / 1.4))
  return lerp(LIFT_AT.low, LIFT_AT.high, up * (1 - down))
}
/** The second, idle lift at the back (three trips a loop). */
export const sideLiftY = (time: number): number => 0.35 + 1.7 * (0.5 - 0.5 * Math.cos((wrap(time) / SHOW_LEN) * Math.PI * 6))

const LZ = LIFT_AT.z
export const RIVAL_PATH: readonly Mark[] = [
  at(0, -6.85, 2, -0.6),
  at(1.9, -6.85, 2, -0.6),
  at(3.15, -3.5, 0, 0.7, 'leap', 1.15),
  at(4.45, -3.5, 0, 0.7),
  at(5.2, -2.2, 0, 0.7, 'leap', 1.25),
  at(5.6, -2.2, 0, 0.7),
  at(7.05, -2.55, 0, 0.7, 'skid'),
  at(7.55, -4.1, 0, 0.9, 'leap', 0.45),
  at(7.75, -4.1, 0, 0.9),
  at(8.2, -6.55, 0, 1.22, 'dash'),
  at(8.5, -7.0, 1.05, 1.05, 'kick', 0.15),
  at(8.82, -6.5, 2.15, 1.05, 'kick', 0.15),
  at(9.7, 0, LIFT_AT.low, LZ, 'leap', 1.25),
  at(11.95, 0, LIFT_AT.high, LZ, 'ride'),
  at(12.75, -3.1, 0, 0.7, 'leap', 0.7),
  at(13.12, -4.55, 0, 0.7, 'run'),
  at(13.45, -3.4, 0, 0.7, 'run'),
  at(14.45, 0.7, 0, 0.7, 'leap', 1.9),
  at(14.9, -1.35, 0, 0.7, 'skid'),
  at(16.05, -1.35, 0, 0.7),
  at(17.1, -1.5, 2.25, 0.35, 'leap', 0.35),
  at(18.75, -1.7, 2.35, 0.35, 'hover'),
  at(19.8, -0.8, 0, 0.7, 'hover'),
  at(21.9, -0.8, 0, 0.7),
  at(22.65, -3.6, 0, 0.7, 'leap', 0.9),
  at(22.85, -3.6, 0, 0.7),
  at(23.75, -6.85, 2, -0.6, 'leap', 1.1),
  at(24, -6.85, 2, -0.6)
]

export const HOUND_PATH: readonly Mark[] = [
  at(0, 2.95, 0, -1.1),
  at(3.05, 2.95, 0, -1.1),
  at(3.45, 3.45, 0, -1.1, 'leap', 0.35),
  at(4.5, 3.45, 0, -1.1),
  at(5.2, 2.9, 0, -1.1, 'run'),
  at(7.05, 2.9, 0, -1.1),
  at(7.55, 3.45, 0, -1.1, 'leap', 0.5),
  at(8.05, 3.45, 0, -1.1),
  at(8.75, -3.6, 0, -0.55, 'leap', 0.75),
  at(11.35, -3.6, 0, -0.55),
  at(12.15, TOWER.x, TOWER.top, -1.1, 'leap', 1.1),
  at(13.97, TOWER.x, TOWER.top, -1.1),
  at(14.55, 3.1, 0, -1.1, 'leap', 0.55),
  at(15.5, 3.1, 0, -1.1),
  at(15.85, 3.45, 0, -1.1, 'skid'),
  at(18.8, 3.45, 0, -1.1),
  at(19.5, 3.5, 0, -1.1, 'skid'),
  at(21.7, 3.5, 0, -1.1),
  // Rebuilt out of sight over its spot, and dropped back in.
  at(21.75, 2.95, 2.4, -1.1, 'still'),
  at(22.35, 2.95, 0, -1.1, 'skid'),
  at(24, 2.95, 0, -1.1)
]

interface Spot { x: number; y: number; z: number; move: Move; u: number; n: number }

const along = (path: readonly Mark[], t: number): Spot => {
  let n = 1
  while (n < path.length - 1 && t > path[n]!.t) n++
  const a = path[n - 1]!
  const b = path[n]!
  const u = clamp01((t - a.t) / (b.t - a.t || 1))
  // A leap flies its arc at a steady pace across; a dash starts fast; the rest ease.
  const k = b.move === 'leap' || b.move === 'run' ? u : b.move === 'dash' ? 1 - (1 - u) * (1 - u) : smooth(u)
  const ride = b.move === 'ride'
  return {
    x: lerp(a.x, b.x, k),
    y: ride ? liftY(t) : lerp(a.y, b.y, b.move === 'leap' ? u : k) + b.arc * 4 * u * (1 - u),
    z: lerp(a.z, b.z, k),
    move: b.move, u, n
  }
}

/** Distance walked on foot by `t`, for a gait that never slides. */
const STEP = 0.02
const strides = (path: readonly Mark[]): number[] => {
  const out = [0]
  let p = along(path, 0)
  for (let t = STEP; t <= SHOW_LEN + STEP; t += STEP) {
    const q = along(path, t)
    out.push(out[out.length - 1]! + (q.move === 'run' ? Math.hypot(q.x - p.x, q.z - p.z) : 0))
    p = q
  }
  return out
}
const RIVAL_STRIDE = strides(RIVAL_PATH)
const walked = (path: readonly number[], t: number): number => {
  const f = Math.max(0, t) / STEP
  const i = Math.min(path.length - 2, Math.floor(f))
  return path[i]! + (path[i + 1]! - path[i]!) * (f - i)
}

// ─── Shots and beams ─────────────────────────────────────────────────────────

export type ShotKind = 'buster' | 'charged' | 'flame' | 'ice' | 'thunder' | 'giga' | 'fireball' | 'reflect'

/** Where a shot is bound: the hound, his shield, or a spot of the floor. */
type Aim = 'hound' | 'shield' | { x: number; y: number; z: number }

export interface ShotSpec {
  kind: ShotKind
  by: 'rival' | 'hound'
  /** When it leaves, and how long it flies (s). */
  t: number
  fly: number
  to: Aim
  /** How high its path bows (m): a lobbed fireball. */
  arc?: number
}

const floor = (x: number): Aim => ({ x, y: 0.15, z: 0.7 })

/** The Flame Wave leaves the cannon, tipped down this far (rad), and is on
 *  the floor this far into its flight (0..1), where it runs on as a wave. */
const FLAME_PITCH = -0.45
export const FLAME_DIVE = 0.4

/** Every shot of the loop, in order of leaving. */
export const SHOTS: readonly ShotSpec[] = [
  { kind: 'charged', by: 'rival', t: 2.7, fly: 0.32, to: 'hound' },
  { kind: 'fireball', by: 'hound', t: 3.62, fly: 0.55, to: 'shield', arc: 0.5 },
  { kind: 'fireball', by: 'hound', t: 3.95, fly: 0.68, to: floor(-3.5), arc: 1.1 },
  { kind: 'reflect', by: 'rival', t: 4.17, fly: 0.3, to: 'hound' },
  { kind: 'buster', by: 'rival', t: 4.72, fly: 0.24, to: 'hound' },
  { kind: 'buster', by: 'rival', t: 4.86, fly: 0.24, to: 'hound' },
  { kind: 'buster', by: 'rival', t: 5.0, fly: 0.24, to: 'hound' },
  { kind: 'ice', by: 'rival', t: 9.05, fly: 0.26, to: 'hound' },
  { kind: 'buster', by: 'rival', t: 10.0, fly: 0.24, to: 'hound' },
  { kind: 'buster', by: 'rival', t: 10.22, fly: 0.24, to: 'hound' },
  { kind: 'buster', by: 'rival', t: 10.44, fly: 0.24, to: 'hound' },
  { kind: 'buster', by: 'rival', t: 10.66, fly: 0.24, to: 'hound' },
  { kind: 'buster', by: 'rival', t: 10.88, fly: 0.24, to: 'hound' },
  { kind: 'fireball', by: 'hound', t: 12.75, fly: 0.62, to: floor(-4.55), arc: 0.9 },
  { kind: 'fireball', by: 'hound', t: 13.05, fly: 0.62, to: floor(-4.0), arc: 1.2 },
  { kind: 'fireball', by: 'hound', t: 13.35, fly: 0.62, to: floor(-3.1), arc: 1.5 },
  { kind: 'thunder', by: 'rival', t: 13.85, fly: 0.12, to: 'hound' },
  { kind: 'flame', by: 'rival', t: 15.0, fly: 0.5, to: 'hound' },
  { kind: 'giga', by: 'rival', t: 18.42, fly: 0.38, to: 'hound' }
]

/** The clash: his beam against its fire, from `from` until it blows at `to` (s). */
export const CLASH: readonly [number, number] = [5.7, 7.05]
/** The shield raised, and the moment it sends the fireball back (s). */
export const GUARD: readonly [number, number] = [3.9, 4.45]
export const PARRY_AT = 4.17
/** The hound frozen solid, from the lance's strike to the shatter (s). */
export const FROZEN: readonly [number, number] = [9.31, 11.15]
export const BURST_AT = 19.5
/** The hound back in the arena (s). */
export const REBORN_AT = 21.75
/** The hound's fire breath (s). */
export const BREATH: readonly [number, number] = [15.95, 17.3]
/** The cannon's charges: held from, fired at. */
export const CHARGES: ReadonlyArray<readonly [number, number]> = [[0.6, 2.7], [5.2, 5.7], [16.3, 18.42]]
/** Standing victorious, toward the window. */
export const TRIUMPH: readonly [number, number] = [20.2, 21.6]

/** When the cannon is up (s). */
const AIMS: ReadonlyArray<readonly [number, number]> = [
  [0.8, 2.95], [4.62, 5.12], [5.4, 7.05], [9.0, 9.35], [9.85, 11.0], [13.75, 14.1], [14.95, 15.5], [16.3, 18.9]
]
/** Somersaults: [from, to]. */
export const FLIPS: ReadonlyArray<readonly [number, number]> = [[2.0, 2.55], [16.15, 16.75], [22.9, 23.5]]

export interface ShowActor {
  x: number
  y: number
  z: number
  yaw: number
}

export interface ShotFx {
  kind: ShotKind
  by: 'rival' | 'hound'
  /** Its place in `SHOTS` (a view keeps one thing per shot). */
  id: number
  x: number
  y: number
  z: number
  /** Which way it flies (unit). */
  dx: number
  dy: number
  dz: number
  /** How far along its flight, 0..1. */
  u: number
}

type V = { x: number; y: number; z: number }

export interface ShowFrame {
  rival: ShowActor & { pose: RivalPose }
  hound: ShowActor & { pose: HoundPose; scale: number; frozen: number; flash: number }
  /** The charge held in the cannon, 0..1. */
  charge: number
  /** The shield's up. */
  guard: boolean
  shots: ShotFx[]
  /** The beams at odds: both ends, where they meet, and how hard (0..1). */
  clash: { from: V; to: V; meet: V; k: number } | null
  lift: number
  sideLift: number
  /** Each jet: how hard it burns, and how close it is to burning (0..1). */
  jets: Array<{ burn: number; warn: number }>
  breath: number
}

// ─── Where things are ────────────────────────────────────────────────────────

const houndSpot = (t: number): Spot => along(HOUND_PATH, t)

/** Which way the hound faces: its side of the stage, turned as the fight moves. */
const HOUND_FACE: ReadonlyArray<readonly [number, number]> = [
  [0, -1], [8.75, -1], [9.1, 1], [12.15, 1], [12.5, -1], [24, -1]
]
const houndYaw = (t: number): number => {
  let n = 1
  while (n < HOUND_FACE.length - 1 && t > HOUND_FACE[n]![0]) n++
  const [t0, d0] = HOUND_FACE[n - 1]!
  const [t1, d1] = HOUND_FACE[n]!
  const k = smooth(clamp01((t - t0) / (t1 - t0 || 1)))
  // Turned a little to the near side, never end on to the window.
  return turn(d0 * 1.38, d1 * 1.38, k)
}

const mouthOf = (t: number): V => {
  const h = houndSpot(t)
  const yaw = houndYaw(t)
  return { x: h.x + Math.sin(yaw) * 1.75, y: h.y + MOUTH_H, z: h.z + Math.cos(yaw) * 1.75 }
}

/** Facing the hound from where he stands at `t`. */
const atHound = (t: number): number => {
  const r = along(RIVAL_PATH, t)
  const h = houndSpot(t)
  return Math.atan2(h.x - r.x, h.z - r.z)
}

/** His facing at `t`: at the hound, except where his own moves take it. Every
 *  turn goes round by way of the window (a plain blend through 0), so it is
 *  his face the player sees, never his back. */
const rivalYaw = (t: number): number => {
  let yaw = atHound(t)
  // Flying over the hound off the tower, he swings round once, smoothly.
  if (t > 9.15 && t < 9.8) yaw = lerp(atHound(9.15), atHound(9.8), smooth((t - 9.15) / 0.65))
  // Running and dashing to the left, he looks where he goes.
  const left = Math.max(win(t, 7.9, 8.12, 0.2, 0.2), win(t, 12.92, 13.1, 0.18, 0.2), win(t, 22.15, 23.4, 0.22, 0.3))
  yaw = lerp(yaw, -1.4, left)
  // His back to the tower for the kicks; to the window for the salute.
  return lerp(yaw, 0, Math.max(win(t, 8.34, 8.8, 0.16, 0.18), win(t, TRIUMPH[0], TRIUMPH[1], 0.35)))
}

/** The cannon's mouth when he stands as at `t`, aiming `yaw` (the cannon rides his right). */
const muzzleOf = (r: V, yaw: number, pitch: number): V => {
  const f = 0.98 * ACTOR * Math.cos(pitch)
  return {
    x: r.x + Math.sin(yaw) * f - Math.cos(yaw) * 0.32,
    y: r.y + MUZZLE_H + 0.98 * ACTOR * Math.sin(pitch),
    z: r.z + Math.cos(yaw) * f + Math.sin(yaw) * 0.32
  }
}

const shieldOf = (t: number): V => {
  const r = along(RIVAL_PATH, t)
  const yaw = rivalYaw(t)
  return { x: r.x + Math.sin(yaw) * 0.86, y: r.y + 1.43, z: r.z + Math.cos(yaw) * 0.86 }
}

const targetOf = (s: ShotSpec): V => {
  const end = s.t + s.fly
  if (s.to === 'shield') return shieldOf(end)
  if (s.to !== 'hound') return s.to
  const h = houndSpot(end)
  return { x: h.x, y: h.y + (s.kind === 'flame' ? 0.4 : HOUND_MID), z: h.z }
}

/** Where a shot leaves from (as the fight reckons it; the view starts it at the real muzzle). */
export const originOf = (s: ShotSpec): V => {
  if (s.by === 'hound') {
    const h = houndSpot(s.t)
    const yaw = houndYaw(s.t)
    return { x: h.x + Math.sin(yaw) * 0.45, y: h.y + 2.2, z: h.z + Math.cos(yaw) * 0.45 }
  }
  if (s.kind === 'reflect') return shieldOf(s.t)
  const r = along(RIVAL_PATH, s.t)
  const to = targetOf(s)
  const yaw = rivalYaw(s.t)
  if (s.kind === 'flame') return muzzleOf(r, yaw, FLAME_PITCH)
  const o = muzzleOf(r, yaw, 0)
  return muzzleOf(r, yaw, Math.atan2(to.y - o.y, Math.hypot(to.x - r.x, to.z - r.z)))
}

const flight = SHOTS.map(s => ({ from: originOf(s), to: targetOf(s) }))
/** Where each shot goes off (the hound's flank, his shield, the floor). */
export const IMPACTS: ReadonlyArray<{ t: number; kind: ShotKind; by: 'rival' | 'hound'; to: V; onHound: boolean }> =
  SHOTS.map((s, n) => ({ t: s.t + s.fly, kind: s.kind, by: s.by, to: flight[n]!.to, onHound: s.to === 'hound' }))
/** When the hound is hit (s). */
export const HITS: readonly number[] = IMPACTS.filter(i => i.onHound).map(i => i.t)

/** The show at `time` seconds (any time: it loops). */
export const showAt = (time: number): ShowFrame => {
  const t = wrap(time)
  const r = along(RIVAL_PATH, t)
  const h = houndSpot(t)
  const frozen = t >= FROZEN[0] && t < FROZEN[1]
  const yaw = rivalYaw(t)
  const hyaw = houndYaw(t)

  // ── The Crimson's channels ──
  const aim = most(t, AIMS, 0.2)
  let charge = 0
  for (const [a, b] of CHARGES) if (t > a && t < b) charge = smooth((t - a) / (b - a))
  const clashing = t >= CLASH[0] && t < CLASH[1]
  if (clashing) charge = 0.75 + 0.2 * Math.sin(t * 31)
  let recoil = clashing ? 0.45 + 0.15 * Math.sin(t * 47) : 0
  for (const s of SHOTS) {
    if (s.by !== 'rival' || s.kind === 'reflect' || t < s.t) continue
    recoil = Math.max(recoil, Math.exp(-(t - s.t) / 0.14) * (s.kind === 'giga' ? 1.3 : s.kind === 'charged' ? 1 : s.kind === 'buster' ? 0.45 : 0.7))
  }
  // Airborne (a leap, a kick, the hover), with the crouch before and after.
  let jump = 0
  let crouch = 0
  let thrust = 0
  for (let n = 1; n < RIVAL_PATH.length; n++) {
    const a = RIVAL_PATH[n - 1]!
    const b = RIVAL_PATH[n]!
    if (b.move !== 'leap') continue
    const len = b.t - a.t
    jump = Math.max(jump, Math.min(1, 1.6 * bell(t, a.t, b.t)))
    thrust = Math.max(thrust, bell(t, a.t - 0.06, a.t + len * 0.65))
    // No crouch to leap off a wall or out of a hover.
    if (a.move !== 'kick' && a.move !== 'ride') crouch = Math.max(crouch, 0.65 * bell(t, a.t - 0.24, a.t + 0.08))
    crouch = Math.max(crouch, 0.85 * bell(t, b.t - 0.06, b.t + 0.3))
  }
  const hover = most(t, [[17.1, 19.45]], 0.2, 0.3)
  jump = Math.max(jump, hover * 0.75)
  thrust = Math.max(thrust, hover * (0.75 + 0.25 * charge))
  if (r.move === 'hover') crouch = 0
  crouch = Math.max(crouch, 0.85 * bell(t, 19.74, 20.15))
  const wall = win(t, 8.24, 8.8, 0.1, 0.12)
  const dash = win(t, 7.82, 8.16, 0.08, 0.1)
  let flip = 0
  for (const [a, b] of FLIPS) if (t > a && t < b) flip = Math.PI * 2 * smooth((t - a) / (b - a))
  const run = r.move === 'run' ? Math.min(1, 3 * Math.min(r.u, 1 - r.u) + 0.35) : 0
  const guard = win(t, GUARD[0], GUARD[1], 0.14, 0.14)
  const triumph = win(t, TRIUMPH[0], TRIUMPH[1], 0.35)
  // The cannon pitches at what it aims at.
  let pitch = Math.atan2(h.y + HOUND_MID - (r.y + MUZZLE_H), Math.max(1, Math.hypot(h.x - r.x, h.z - r.z)))
  if (clashing) pitch = Math.atan2(mouthOf(t).y - (r.y + MUZZLE_H), Math.hypot(mouthOf(t).x - r.x, mouthOf(t).z - r.z))
  // Down at the floor for the Flame Wave, where its fire pours to.
  pitch = lerp(pitch, FLAME_PITCH, win(t, 14.95, 15.3, 0.2, 0.2))
  pitch = Math.max(-0.9, Math.min(0.9, pitch))
  const pose: RivalPose = {
    run, phase: walked(RIVAL_STRIDE, t) * 3.3, jump: Math.min(1, jump), crouch: crouch * (1 - jump * 0.8), aim, pitch, charge, recoil,
    thrust, guard, wall, dash, flip, triumph, time: t
  }

  // ── The hound's channels ──
  const pt = frozen ? FROZEN[0] : t
  const hv = (houndSpot(t + 0.03).x - houndSpot(Math.max(0, t - 0.03)).x) / 0.06
  const lunge = Math.max(bell(pt, 8.05, 8.8), bell(pt, 11.4, 12.15), 0.5 * bell(pt, 3.05, 3.45), 0.5 * bell(pt, 13.97, 14.55))
  const crouchH = Math.max(win(pt, 7.8, 8.05, 0.2, 0.08), win(pt, 11.25, 11.4, 0.1, 0.08), bell(pt, 12.1, 12.45))
  const inhale = Math.max(bell(pt, 3.25, 3.65), win(pt, 5.45, 5.7, 0.25, 0.1), win(pt, 15.75, 15.95, 0.2, 0.1))
  const breath = Math.max(win(t, CLASH[0], CLASH[1], 0.12), win(t, BREATH[0], BREATH[1], 0.15, 0.2))
  const howl = Math.max(bell(t, 0.4, 1.9), bell(t, 11.15, 11.4), bell(t, 22.4, 23.6))
  let flash = 0
  for (const hit of HITS) if (t >= hit && t < hit + 0.24) flash = Math.max(flash, 1 - (t - hit) / 0.24)
  const dying = t < BURST_AT ? clamp01((t - 18.8) / (BURST_AT - 18.8)) : 0
  const tell = Math.max(crouchH, inhale, frozen ? 0 : flash)
  const scale = t >= BURST_AT && t < REBORN_AT ? 0.0001 : t >= REBORN_AT ? Math.max(0.0001, smooth(clamp01((t - REBORN_AT) / 0.35))) : 1
  const houndPose: HoundPose = {
    run: lunge > 0 || h.move !== 'run' ? 0 : clamp01(Math.abs(hv) / 2.5), phase: pt * 9, crouch: crouchH, lunge,
    inhale, breath, howl, heat: 1 + 1.4 * Math.max(tell, breath), dying, time: pt
  }

  // ── What is in the air ──
  const shots: ShotFx[] = []
  for (const [id, s] of SHOTS.entries()) {
    if (t < s.t || t >= s.t + s.fly + (s.kind === 'thunder' ? 0.26 : 0)) continue
    const { from, to } = flight[id]!
    const u = Math.min(1, (t - s.t) / s.fly)
    const bow = (s.arc ?? 0) * 4 * u * (1 - u)
    const dy = to.y - from.y + (s.arc ?? 0) * 4 * (1 - 2 * u)
    const l = Math.hypot(to.x - from.x, dy, to.z - from.z) || 1
    const beam = s.kind === 'thunder'
    shots.push({
      kind: s.kind, by: s.by, id, u,
      x: beam ? to.x : lerp(from.x, to.x, u),
      y: beam ? to.y : s.kind === 'flame' ? lerp(from.y, to.y, smooth(clamp01(u / FLAME_DIVE))) : lerp(from.y, to.y, u) + bow,
      z: beam ? to.z : lerp(from.z, to.z, u),
      dx: (to.x - from.x) / l, dy: dy / l, dz: (to.z - from.z) / l
    })
  }
  let clash: ShowFrame['clash'] = null
  if (clashing) {
    const from = muzzleOf(r, yaw, pitch)
    const to = mouthOf(t)
    const u = (t - CLASH[0]) / (CLASH[1] - CLASH[0])
    // They meet in the middle, shove each other to and fro, and his wins a little.
    const m = 0.5 + 0.2 * Math.sin(u * Math.PI * 3.5) * (1 - u) + 0.16 * smooth(clamp01((u - 0.6) / 0.4))
    clash = { from, to, meet: { x: lerp(from.x, to.x, m), y: lerp(from.y, to.y, m), z: lerp(from.z, to.z, m) }, k: clamp01(Math.min(u / 0.12, 1)) }
  }

  const jets = JETS.map((_, n) => {
    let burn = 0
    let warn = 0
    for (const [j, a, b] of BURNS) {
      if (j !== n) continue
      burn = Math.max(burn, win(t, a + 0.12, b - 0.16, 0.12, 0.16))
      if (t >= a - BURN_WARN && t < a) warn = Math.max(warn, (t - (a - BURN_WARN)) / BURN_WARN)
    }
    return { burn, warn }
  })

  return {
    rival: { x: r.x, y: r.y, z: r.z, yaw, pose },
    hound: { x: h.x, y: h.y, z: h.z, yaw: hyaw, pose: houndPose, scale, frozen: frozen ? clamp01((t - FROZEN[0]) / 0.12) : 0, flash },
    charge,
    guard: t >= GUARD[0] && t < GUARD[1],
    shots,
    clash,
    lift: liftY(t),
    sideLift: sideLiftY(t),
    jets,
    breath: t >= BREATH[0] && t < BREATH[1] ? breath : 0
  }
}
