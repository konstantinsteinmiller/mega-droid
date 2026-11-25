import type { HoundPose } from '../models/miniBoss/steelHound'
import type { RivalPose } from '../models/rival'

/**
 * ─── The window fight (#221): a loop, as a pure function of time ────────────
 *
 * Seen through the second room's window: the Crimson (a grown-up, red-armoured
 * Flux-alike) against a Steel Hound, the mini-boss of the Blaze sector, in a
 * sealed arena. SHOW_LEN seconds, then again, the same every time. Actors
 * move along x (across the window) in the arena's own frame — x right, z
 * toward the viewer, origin at the middle of the floor; yaw the game's way
 * (a machine faces (sin yaw, cos yaw)).
 *
 *    0 – 2.5   the hound howls, the Crimson waits on guard
 *  2.5 – 4.0   the hound charges; the Crimson leaps clean over it
 *  4.0 – 6.0   he lands behind it and cuts it, it staggers back
 *  6.0 – 8.0   it coils and lunges; he steps aside and counters
 *  8.0 – 10.5  it breathes fire; he springs back out of it
 * 10.5 – 13.4  he runs in and cuts three times; it sags and bursts
 * 13.4 – 16   he raises the saber, walks back; the hound is rebuilt
 */

export const SHOW_LEN = 16

type Key = [number, number]

const smooth = (u: number): number => u * u * (3 - 2 * u)
const clamp01 = (u: number): number => Math.max(0, Math.min(1, u))

/** A value through keyframes [time, value], eased between them. */
const track = (t: number, keys: readonly Key[]): number => {
  if (t <= keys[0]![0]) return keys[0]![1]
  for (let n = 1; n < keys.length; n++) {
    const [t1, v1] = keys[n]!
    if (t <= t1) {
      const [t0, v0] = keys[n - 1]!
      return v0 + (v1 - v0) * smooth(clamp01((t - t0) / (t1 - t0 || 1)))
    }
  }
  return keys[keys.length - 1]![1]
}

/** Where each actor stands along x. */
const RIVAL_X: readonly Key[] = [
  [0, -4], [3.3, -4], [4.0, 1.2], [4.2, 1.2], [4.5, 0.3], [7.0, 0.3], [7.5, 1.6], [9.0, 1.6], [9.35, 3.5], [10.5, 3.5],
  [11.2, -0.3], [14.5, -0.3], [16, -4]
]
const HOUND_X: readonly Key[] = [
  [0, 4], [2.5, 4], [4.0, -1.5], [4.7, -1.2], [5.0, -2.2], [6.6, -2.3], [7.1, 0.6], [7.3, 0.3], [7.8, -0.8], [11.2, -0.8],
  [12.0, -1.4], [13.4, -1.6], [13.5, 4], [16, 4]
]
const HALF = Math.PI / 2
/** Facing: toward +x is +π/2, toward −x is −π/2. */
const RIVAL_YAW: readonly Key[] = [[0, HALF], [3.5, HALF], [3.9, -HALF], [15.2, -HALF], [15.8, HALF], [16, HALF]]
const HOUND_YAW: readonly Key[] = [[0, -HALF], [3.9, -HALF], [4.4, HALF], [13.4, HALF], [13.5, -HALF], [16, -HALF]]

/** When he cuts (the cut's middle, s), and when it lands (s). */
export const SLASHES: readonly number[] = [4.55, 7.2, 11.25, 11.65, 12.05]
/** The moments a cut lands on the hound (sparks), then the burst. */
export const HITS: readonly number[] = [4.7, 7.3, 11.35, 11.75, 12.15]
export const BURST_AT = 13.4
/** The hound's fire breath, s. */
export const BREATH: readonly [number, number] = [9.0, 10.0]
/** He leaps (s): two arcs. */
const LEAPS: readonly [number, number][] = [[3.35, 4.0], [9.15, 9.9]]

export interface ShowActor {
  x: number
  z: number
  /** Height over the floor (m): a leap's arc. */
  y: number
  yaw: number
}

export interface ShowFrame {
  rival: ShowActor & { pose: RivalPose }
  hound: ShowActor & { pose: HoundPose; scale: number }
  /** The cut in the air, 0..1 (its crescent's brightness), and its side: −1 wound up, +1 through. */
  cut: number
  /** The hound's flash when a cut lands, 0..1. */
  hit: number
  /** The burst's age (s) after it goes, else −1. */
  burst: number
  /** The breath on, 0..1. */
  breath: number
}

/** The swing's value at `t` for a cut centred on `c`: wound up, through, back to guard. */
const swingAt = (t: number, c: number): number => {
  const a = t - (c - 0.07)
  if (a < -0.2) return 0
  if (a < 0) return -((a + 0.2) / 0.2)
  if (a < 0.14) return -1 + 2 * (a / 0.14)
  if (a < 0.5) return 1 - (a - 0.14) / 0.36
  return 0
}

const swing = (t: number): number => {
  let s = 0
  for (const c of SLASHES) {
    const v = swingAt(t, c)
    if (Math.abs(v) > Math.abs(s)) s = v
  }
  return s
}

const bell = (t: number, t0: number, t1: number): number => (t > t0 && t < t1 ? Math.sin(Math.PI * (t - t0) / (t1 - t0)) : 0)

/** The show at `t` seconds (any t: it loops). */
export const showAt = (time: number): ShowFrame => {
  const t = ((time % SHOW_LEN) + SHOW_LEN) % SHOW_LEN
  const rx = track(t, RIVAL_X)
  const hx = track(t, HOUND_X)
  const rv = (track(t + 0.03, RIVAL_X) - track(t - 0.03, RIVAL_X)) / 0.06
  const hv = (track(t + 0.03, HOUND_X) - track(t - 0.03, HOUND_X)) / 0.06
  const leap = Math.max(...LEAPS.map(([a, b]) => bell(t, a, b)))
  const crouchR = Math.max(bell(t, 3.1, 3.4) * 0.8, bell(t, 8.95, 9.2) * 0.8)
  const triumph = clamp01((t - 13.5) / 0.4) * (1 - clamp01((t - 15.0) / 0.4))
  const sw = swing(t)
  const runR = leap > 0 ? 0 : clamp01(Math.abs(rv) / 4.2)
  const dyingK = clamp01((t - 12.05) / (BURST_AT - 12.05))
  const gone = t >= BURST_AT && t < 15.6
  const rebuild = t >= 15.6 ? smooth(clamp01((t - 15.6) / 0.4)) : t < BURST_AT ? 1 : 0
  // The hound's channels.
  const crouch = bell(t, 6.0, 6.6) * (t < 6.6 ? 1 : 0)
  const lunge = bell(t, 6.6, 7.1)
  const inhale = t >= 8.2 && t < 9.0 ? smooth((t - 8.2) / 0.8) : 0
  const breath = t >= BREATH[0] && t < BREATH[1] + 0.2 ? clamp01(Math.min((t - BREATH[0]) / 0.15, (BREATH[1] + 0.2 - t) / 0.2)) : 0
  const howl = bell(t, 0.5, 2.0)
  const houndRun = t >= 2.5 && t < 4.4 ? clamp01(Math.abs(hv) / 3) : lunge > 0 ? 0 : t < 0.1 ? 0 : clamp01(Math.abs(hv) / 3) * 0.6
  const hitK = Math.max(0, ...HITS.map(h => (t >= h && t < h + 0.25 ? 1 - (t - h) / 0.25 : 0)))
  const tell = Math.max(crouch, inhale, hitK)
  const rivalPose: RivalPose = {
    run: runR, phase: t * 13, jump: leap, crouch: crouchR, swing: sw, triumph, time: t
  }
  const houndPose: HoundPose = {
    run: houndRun, phase: t * 14, crouch, lunge, inhale, breath, howl, heat: 1 + 1.4 * tell, dying: dyingK, time: t
  }
  const cutAt = Math.max(0, ...SLASHES.map(c => bell(t, c - 0.02, c + 0.2)))
  return {
    rival: { x: rx, z: 0.2, y: 1.5 * leap, yaw: track(t, RIVAL_YAW), pose: rivalPose },
    hound: { x: hx, z: -0.1, y: 0, yaw: track(t, HOUND_YAW), pose: houndPose, scale: gone ? 0.0001 : Math.max(0.0001, rebuild) },
    cut: cutAt,
    hit: hitK,
    burst: t >= BURST_AT && t < BURST_AT + 1.2 ? t - BURST_AT : -1,
    breath
  }
}
