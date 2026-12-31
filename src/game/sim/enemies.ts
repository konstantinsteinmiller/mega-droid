import { fightTwin } from './twinMasters'
import { HARMLESS, SHOTS, aimRush, arrives, freeRun, rushRing, toFlux } from './rush'
import { aimAt, aimYaw, rest } from './foresight'
import { dropFoe, stepTug } from './leap'
import { preyWorld } from './crimson'
import { buildBossRig, poseBoss, type BossId } from '../models/bosses'
import { Group } from 'three'
import type { Enemy, Shot, World } from './world'
import { ENEMIES, scaleDmg, scaleHp, type Element, type EnemyDef } from '../data/enemies'
import {
  buildEnemyRig, poseHardhat, poseTrooper, poseHeli, posePolar, poseMole, posePuffer, poseStalker, poseEmber, poseSpotter, poseHornet, poseWarden, poseMite, type WardenAct, poseGatekeeper, poseHopper, poseRoller, poseBrute, poseTurret, poseGolem,
  BASE_COLORS, SPOTTER_LENS, type EnemyKind, type EnemyColors
} from '../models/enemies'
import { poseShade, type ShadeAct } from '../models/newFoes'
import { ICE_GOLEM_COLORS, ICE_GOLEM_ELITE } from '../models/iceGolem'
import { drawIce, iceBody, iceFight, iceIdle, iceSize, newIceState } from './iceGolem'
import { poseAdd, nudge, scaleBone } from '../models/kit'
import { plantFeet } from '../models/plantFeet'
import { makeTeleRing, setTeleRing, makeBlobShadow } from '../fx/markers'
import { TELE_ORANGE } from '../fx/teleRing'
import { makeSearchBeam, aimSearchBeam, type SearchBeam } from '../fx/searchBeam'
import { hasLineOfSight, findPath, moveCircle, resolveCircle, smoothPath, floorAt, groundAt, isSolidAt, STEP_UP } from '../world/nav'
import { CELL, type MapData } from '../world/levelGen'
import { PLAYER_R, EYE_H, chill } from './constants'
import { CHARGE_L2 } from './stats'
import { pushHud } from '../state/hud'
import type { Theme } from '../world/themes'
import type { Input } from '../engine/input'
import {
  newMotion, noteShot, rand, swingA, cycleLen, runLen, hopSquash, GAIT, BOSS_GAIT, FIDGET_LEN, BOSS_FIDGET_LEN, TAU, HOP_H, ROLLER_R,
  type GaitSpec
} from '../models/motion'

/**
 * ─── Enemy AI ────────────────────────────────────────────────────────────────
 *
 * One small state machine shared by every archetype:
 *
 *   idle ──sees you──▶ alert (0.45 s "!") ──▶ engage ──cooldown──▶ tele ──▶ act ──▶ recover ──▶ engage
 *                                                ▲                                                  │
 *                                                └──────────── stun (parry / full charge) ◀─────────┘
 *
 * `engage` is where the archetypes differ (keep range, hide, orbit, hop…);
 * `tele` always shows the ring, so every attack is readable a beat ahead.
 */

/**
 * The perfect block's window (s): a block pressed at most this long before
 * the hit lands parries it. It was 0.28 s — about a human's own reaction
 * time, so a press made on the shot's white flash (it glints as the window
 * opens) came in late more often than not, and a slow orb could not be
 * parried at all (playtest 2026-10-08). +50%: a press on the flash now has
 * ~0.15 s to spare after a typical 0.25 s reaction.
 */
export const PARRY_WINDOW = 0.42
/** A touch screen's block button is a reach for the thumb, off the stick or
 *  the look pad, with no key travel to feel: +30% on top. */
export const PARRY_TOUCH_MUL = 1.3

/** The perfect block's window now (s) — the ONE home of it: the device's
 *  (touch: ×PARRY_TOUCH_MUL) over the base and the Parry skill's bonus. */
export const parryWindow = (device: Input['device'], bonus = 0): number =>
  (PARRY_WINDOW + bonus) * (device === 'touch' ? PARRY_TOUCH_MUL : 1)

let nextId = 1

const ELEMENT_TINT: Record<Exclude<Element, 'none' | 'wind'>, Partial<EnemyColors>> = {
  fire: { main: '#ff6a3d', deep: '#b8321c', accent: '#ffd23a', eye: '#fff27a' },
  ice: { main: '#7fd6ff', deep: '#2f78ad', accent: '#ffffff', eye: '#bff6ff' },
  volt: { main: '#ffe13d', deep: '#7a4fd6', accent: '#b98cff', eye: '#d3fbff' }
}

export const colorsFor = (kind: EnemyKind, element: Element, elite: boolean): EnemyColors => {
  const base = { ...BASE_COLORS[kind] }
  // A golem's colours are its sector's crate (golemColors): an element tint
  // would repaint the disguise
  if (element !== 'none' && element !== 'wind' && kind !== 'golem') Object.assign(base, ELEMENT_TINT[element])
  if (elite) base.accent = '#ffd84a'
  return base
}

/**
 * A crate golem in its sector's crate: the wood, trim and glowing nubs of
 * `buildCrate(theme)` exactly, stone limbs, iron bands (an elite's gold — on
 * the limbs only, so an elite sleeps looking like any other crate).
 */
export const golemColors = (theme: Pick<Theme, 'crate' | 'crateTrim' | 'accent'>, elite = false): EnemyColors => ({
  ...BASE_COLORS.golem,
  main: theme.crate,
  deep: theme.crateTrim,
  eye: theme.accent,
  accent: elite ? '#ffd84a' : BASE_COLORS.golem.accent
})

/**
 * PENDING USER DECISION (c): the guard an UNAWARE trooper stands with. 1 (as
 * today) = its shield is already up, so a first shot at a sleeping trooper
 * TINKs off. 0 = relaxed at rest: the shield hangs at its side AND first
 * shots land (the view draws `e.guard`, `combat.ts` tests it); engage raises
 * it at 4/s as ever. This one number is the whole switch.
 */
export const UNAWARE_TROOPER_GUARD = 1

/** A Master's echo is drawn at this share of its Master's size: all of it since #238. */
export const ECHO_SCALE = 1
/** The Warden's shutters stay open this long after it fires (s). */
export const WARDEN_OPEN = 1.7
/** Its cannon: three rounds, this far apart (s), swept across him (rad each). */
export const WARDEN_ROUNDS = 3
export const WARDEN_GAP = 0.17
const WARDEN_SWEEP = 0.17
/** Its front legs come down round it (m) after this wind-up (s); then it is
 *  spent this long (s). */
export const WARDEN_SLAM_R = 2.7
export const WARDEN_SLAM_TELE = 0.85
const WARDEN_SLAM_REST = 1.3
/** Its crawlers: this many a time, this many alive at once, this many in all,
 *  and no more than this in the whole level at once; one every so often (s). */
export const WARDEN_BROOD = 2
export const WARDEN_ALIVE = 3
export const WARDEN_MITES = 6
export const MITES_MAX = 6
const HATCH_GAP = 0.35
/** A crawler leaps from this close (m), so far through the air at most (m), in
 *  this long (s), this high (m). Two never leap within a beat (s). */
export const MITE_LEAP_R = 2.9
const MITE_LEAP = 3.1
export const MITE_AIR = 0.36
const MITE_UP = 0.55
const MITE_STAGGER = 0.3
/** Out of the shell and over its side (s, m up). */
const HATCH_AIR = 0.5
const HATCH_UP = 0.8
/** The Gatekeeper: its chest hatch stays open after a barrage (s), and its
 *  stomp's reach (m). */
export const GATE_OPEN = 2.4
export const GATE_STOMP_R = 3.2

/** The Hornet Rotor's dive speed (m/s). */
export const HORNET_DIVE = 13

/** The Glow Stalker lunges from this close (m). */
export const STALKER_LUNGE_R = 6.5

// ─── The Shade (owner, 2026-12-21) ──────────────────────────────────────────
/** It leaps at Flux from this far (m)… */
// ── The Scrapling (owner, 2026-12-21): the Scrapper's little clones ──
/** Drawn at this share of the Scrapper's rig: a Rotor Drone's size. */
export const SCRAPLING_SCALE = 0.42
/** Quick hits that put one down (a charged shot or a weapon: one). */
export const SCRAPLING_HITS = 10
/** Its hammer's reach (m, from its centre), and the swing's moment and length (s). */
export const SCRAPLING_REACH = 1.15
const SCRAPLING_HIT = 0.12
const SCRAPLING_SWING = 0.32
const SCRAPLING_RECOVER = 0.45
/** The hop out of the Scrapper's chest onto the floor (s, m). */
export const SCRAPLING_HOP_T = 0.55
const SCRAPLING_HOP_H = 1.3

/** What one hit takes off a Scrapling: all of it for a charged shot or a
 *  weapon, a tenth of its health (rounded up) for a quick one. */
export const scraplingHit = (e: Pick<Enemy, 'hp' | 'maxHp'>, charge: number, special: boolean): number =>
  charge >= 1 || special ? Math.max(1, e.hp) : Math.ceil(e.maxHp / SCRAPLING_HITS)

// ── The Voltling (owner, 2026-12-27): the Volt Master's little clones ──
/** Drawn at this share of the Volt Master's rig: about a metre tall. */
export const VOLTLING_SCALE = 0.62
/** Its orb of lightning (m/s). */
export const VOLTLING_SHOT = 10
/** At most this many wind up at once. */
export const VOLTLING_AIMING = 2
/** Flux nearer than this (m), or this long out of its sight (s): it teleports… */
export const VOLTLING_CLOSE = 5
const VOLTLING_BLIND = 1
/** …and after this many shots, but never sooner than this again (s). */
const VOLTLING_SHOTS = 2
export const VOLTLING_BLINK_CD = 2.2
/** Gone, and there again (s each). */
export const VOLTLING_FADE = 0.2
const VOLTLING_RECOVER = 0.35

export const SHADE_LEAP_MIN = 3.6
/** …to this far (m), at most every SHADE_LEAP_CD (s): it runs in between. */
export const SHADE_LEAP_MAX = 16
export const SHADE_LEAP_CD = 3.2
/** It lands this far short of him (m): in reach, not on top of him. */
export const SHADE_LAND_SHORT = 1.6
/** The crouch before the leap and the flight (s); the arc's height (m). */
export const SHADE_CROUCH = 0.28
export const SHADE_AIR = 0.55
export const SHADE_LEAP_H = 1.5
const SHADE_LEAP_TOP = 2
/** The flight for a leap of `dist` m: past 8 m it hangs longer, to be read. */
export const shadeAir = (dist: number): number => SHADE_AIR + Math.max(0, dist - 8) * 0.035
/**
 * (Owner, 2026-12-23) It comes down swinging: a weak hit (this share of its
 * slash), but a sure one. The flight follows Flux until SHADE_LAND_LOCK (s)
 * before the landing, so walking away does not save him: a slide does, and
 * a perfect block (which stuns it); a held shield takes `LIGHT_BLOCK_CUT`.
 * Its orange ring runs from the crouch and closes on the landing.
 */
export const SHADE_LAND_DMG = 0.5
export const SHADE_LAND_REACH = 2.6
export const SHADE_LAND_LOCK = 0.25
/** On its feet again this long after the landing (s). */
export const SHADE_LAND_RECOVER = 0.45
/** Its leap: under way, and the blow at its end still to come. */
export const shadeLeaping = (e: Pick<Enemy, 'kind' | 'state' | 'attack'>): boolean => e.kind === 'shade' && e.state === 'act' && e.attack === 'leap'
/** Its saber reaches this far (m, from its middle to his edge). */
export const SHADE_REACH = 2.2
/** The slash lands this far into its swing (s); the swing lasts SHADE_SLASH_T. */
export const SHADE_SLASH_HIT = 0.07
export const SHADE_SLASH_T = 0.26
/** Two slashes a run; the second's wind-up is quicker (s). */
export const SHADE_COMBO = 2
export const SHADE_TELE2 = 0.34
export const SHADE_RECOVER = 0.6

/**
 * Its dash (#235): it crouches with the saber drawn to the hip, points the
 * blade ahead and shoots down a lane, past where he stood: backing off is no way out. The
 * lane is laid once, orange (a block takes its share, a perfect one stuns it):
 * a step aside or a slide is out of it. Leap and dash take turns.
 */
export const SHADE_DASH_MIN = 4.5
export const SHADE_DASH_MAX = 12
/** How far past his spot it runs, the wind-up (s), the speed (m/s). */
const SHADE_DASH_PAST = 5.5
export const SHADE_DASH_TELE = 0.75
export const SHADE_DASH_SPEED = 20
/** The blade's tip ahead of its middle, and half the lane's width (m). */
export const SHADE_DASH_TIP = 1.7
export const SHADE_DASH_HALF = 0.55
export const SHADE_DASH_RECOVER = 0.8

export interface ShadeState {
  leapCd: number
  /** The next strike from range: a dash, else a leap. */
  dash?: boolean
  /** The dash under way: its length (m). */
  run?: number
  combo: number
  /** 0..1: the squash of a landing, springing back (view). */
  squash: number
}

// ─── The Bulwark (owner, 2026-12-21) ────────────────────────────────────────
/** Its shield parries Flux's shots back at him: half his quick shots… */
export const BULWARK_PARRY = 0.5
/** …three in four of his charged ones… */
export const BULWARK_PARRY_CHARGED = 0.75
/** …but never from closer than this (m, to Flux): no time to react — and
 *  never a special weapon's, never from behind, never mid-shot or stunned. */
export const BULWARK_CLOSE = 3.4
/** Its front: a shot from within this of where it faces (rad). */
export const BULWARK_ARC = 1.2
/** A parried shot flies back at this speed (m/s), at this share of its own
 *  damage for a charged one (its plain shot's damage for a quick one). */
export const BULWARK_RETURN_SPEED = 15
export const BULWARK_RETURN_CHARGED = 1.6
/** The shield shove that sends a shot back (s): out fast, back slower. */
export const BULWARK_PARRY_ANIM = 0.42

/** How far into its parry shove a Bulwark is: 0 at rest, 1 at full reach
 *  (a third of the way through), easing back to 0. */
export const bulwarkShove = (left: number): number => {
  if (left <= 0) return 0
  const k = 1 - left / BULWARK_PARRY_ANIM
  return k < 0.3 ? Math.sin((k / 0.3) * Math.PI / 2) : Math.cos(((k - 0.3) / 0.7) * Math.PI / 2) ** 2
}

/** Whether the Bulwark's shield parries a shot of Flux's coming from
 *  (fromX, fromZ) now. `roll` 0..1 (a random draw; tests pass their own). */
export const bulwarkParries = (e: Enemy, charge: number, special: boolean, fromX: number, fromZ: number, playerX: number, playerZ: number, roll: number): boolean => {
  if (e.kind !== 'bulwark' || special || !e.awake) return false
  if (e.state === 'stun' || e.state === 'act' || e.state === 'dead' || e.state === 'idle') return false
  if (Math.hypot(playerX - e.x, playerZ - e.z) < BULWARK_CLOSE) return false
  if (Math.abs(angDiff(Math.atan2(fromX - e.x, fromZ - e.z), e.yaw)) > BULWARK_ARC) return false
  return roll < (charge >= 1 ? BULWARK_PARRY_CHARGED : BULWARK_PARRY)
}

// ─── Searchlight Drone ────────────────────────────────────────────────────────
//
// It hovers high (over the vents and billboards) at 6–11 m and sweeps a pool
// of light over the floor after Flux — slower than he walks, faster in the
// dark. Where the pool catches him it LOCKS: the beam goes red and a red ring
// closes over it (SPOT_LOCK), the pool following him slower still; out of the
// light (SPOT_SLIP from its middle) or out of its sight, the lock is lost. A
// lock held calls a strike down on the pool: a red floor marker for
// SPOT_FUSE, then a blast there (unblockable: step out). The strike is called
// in: it lands even if the drone is stunned or shot down meanwhile. While
// it has him in its light, the machines of its room attack sooner
// (SPOT_RUSH). Its lamp is its weak spot: a shot on it puts the light out
// (SPOT_BLIND) and dazes it — no light, no lock.

/** The pool of light's radius (m). */
export const SPOT_R = 1.5
/** The pool's sweep after Flux (m/s): under his walk (4.7). In the dark ×SPOT_DARK. */
export const SPOT_SWEEP = 2.8
export const SPOT_DARK = 1.5
/** The lock (s, red), and how fast the pool follows him through it (m/s). */
export const SPOT_LOCK = 0.8
export const SPOT_TRACK = 1.2
/** Farther than this (m) from the pool's middle in the lock: lost — out of
 *  the light. With the pool creeping at SPOT_TRACK, a Flux caught dead in its
 *  middle walks out in ≈ 0.45 s, inside the lock. */
export const SPOT_SLIP = SPOT_R
/** A wind-up's floor marker (`FloorMarkers.cancelIf`): its machine will
 *  never strike now — down, dying or stunned out of the wind-up. A strike
 *  already launched was released from it and keeps its marker. */
export const markerOwnerGone = (owner: object): boolean => {
  const e = owner as Enemy
  return e.hp <= 0 || e.state === 'dead' || e.state === 'stun'
}

/** The called strike: its marker's time (s) and its reach (m). */
export const SPOT_FUSE = 0.9
export const SPOT_STRIKE_R = 2
/** A shot on the lamp: the light is out this long (s), the drone dazed this long. */
export const SPOT_BLIND = 3.5
export const SPOT_DAZE = 1.4
/** Its room-mates' attack clock runs this much faster while Flux is lit. */
export const SPOT_RUSH = 1.6
/** The pool never strays farther than this (m, in plan) from the drone. */
const SPOT_REACH = 13

export interface SpotState {
  /** The pool of light's middle (world), and where it was last tick (drawing). */
  x: number
  z: number
  y: number
  px: number
  pz: number
  /** Not yet set in front of it (the first tick does). */
  placed: boolean
  /** Flux stands in the light. */
  lit: boolean
  /** The lamp's brightness, 1 lit … 0 out; seconds it stays out (shot). */
  lamp: number
  blind: number
  /** Where Flux was last seen (the search goes on there). */
  seenX: number
  seenZ: number
  /** The strike called in, if any: where, and seconds until it lands. */
  strike: { x: number; z: number; y: number; t: number } | null
  /** The stage's darkness last tick (the beam's glare). */
  glare: number
  beam: SearchBeam
}

/** Flux in the pool of light (within `r` of its middle, on its floor). */
const inPool = (w: World, s: SpotState, r: number): boolean =>
  Math.hypot(w.player.x - s.x, w.player.z - s.z) < r && Math.abs((w.player.y ?? 0) - s.y) < 1.2

/** Is Flux in the light of a Searchlight Drone of `e`'s room? */
export const spotlit = (w: World, e: Enemy): boolean => {
  for (const o of w.enemies) if (o.spot?.lit && o !== e && o.room === e.room && o.state !== 'dead') return true
  return false
}

/**
 * The HUD's "you are in the light" level (`hudLive.spotLit`): 0 in the dark,
 * 0.5 lit by a Searchlight Drone, up to 1 while one locks on or its strike
 * is coming. The cone itself fades out round the eye (`fx/searchBeam.ts`),
 * so the screen's edge carries the warning instead.
 */
export const spotWarning = (enemies: readonly Enemy[]): number => {
  let k = 0
  for (const e of enemies) {
    const s = e.spot
    if (!s?.lit || e.state === 'dead') continue
    const lock = e.state === 'tele' ? Math.min(1, e.st / e.teleDur) : s.strike ? 1 : 0
    k = Math.max(k, 0.5 + 0.5 * lock)
  }
  return k
}

/** Move the pool toward (tx, tz) at `speed`, never farther than SPOT_REACH from the drone. */
const sweepPool = (e: Enemy, s: SpotState, tx: number, tz: number, speed: number, dt: number): void => {
  const dx = tx - s.x
  const dz = tz - s.z
  const d = Math.hypot(dx, dz)
  if (d > 1e-4) {
    const k = Math.min(d, speed * dt) / d
    s.x += dx * k
    s.z += dz * k
  }
  const ox = s.x - e.x
  const oz = s.z - e.z
  const o = Math.hypot(ox, oz)
  if (o > SPOT_REACH) {
    s.x = e.x + (ox / o) * SPOT_REACH
    s.z = e.z + (oz / o) * SPOT_REACH
  }
}

/** The called strike comes down: a blast of light on its spot. */
const landStrike = (w: World, e: Enemy, k: { x: number; z: number; y: number }): void => {
  w.shocks.spawn(k.x, k.y + 0.05, k.z, SPOT_STRIKE_R, '#ff3f9e', 0.4)
  w.fx.sparks(k.x, k.y + 0.3, k.z, '#ffd0f0', 22, 8, 0.24)
  // A column of light, straight down out of the sky
  for (let n = 0; n < 10; n++) {
    w.fx.emit({
      x: k.x + (Math.random() - 0.5) * 0.5, y: k.y + 0.3 + n * 0.55, z: k.z + (Math.random() - 0.5) * 0.5,
      vx: 0, vy: -3, vz: 0, color: n % 2 ? '#ff8fd0' : '#fff1b0', size: 0.7, sizeEnd: 0.15, life: 0.35
    })
  }
  w.sfx('explode', k.x, k.z)
  const near = Math.hypot(w.player.x - k.x, w.player.z - k.z)
  if (near < 8) w.shake(0.25)
  if (near < SPOT_STRIKE_R + PLAYER_R && Math.abs((w.player.y ?? 0) - k.y) < 1.5) {
    w.hitPlayer(e, e.dmg, { blockable: false, fromX: k.x, fromZ: k.z, kind: 'aoe', lob: true })
  }
}

/**
 * Every tick, in any state (dead too: a strike called in still lands): the
 * lamp, the called strike, the pool's sweep for the state it is in, and
 * whether Flux stands in the light. An unaware drone whose light finds him
 * wakes.
 */
const spotTick = (w: World, e: Enemy, dt: number): void => {
  const s = e.spot!
  s.px = s.x
  s.pz = s.z
  if (!s.placed) {
    s.placed = true
    s.x = s.px = e.x + Math.sin(e.yaw) * 4
    s.z = s.pz = e.z + Math.cos(e.yaw) * 4
    s.y = e.floor ?? 0
  }
  s.blind = Math.max(0, s.blind - dt)
  const want = s.blind > 0 ? 0 : 1
  s.lamp += (want - s.lamp) * Math.min(1, dt * (want ? 2.5 : 14))
  s.glare = w.gloom ?? 0
  if (s.strike) {
    s.strike.t -= dt
    if (s.strike.t <= 0) {
      landStrike(w, e, s.strike)
      s.strike = null
    }
  }
  if (e.state === 'dead') {
    s.lit = false
    return
  }
  const px = w.player.x
  const pz = w.player.z
  const sweep = SPOT_SWEEP * (1 + (SPOT_DARK - 1) * s.glare)
  if (e.state === 'idle') {
    // Unaware: it searches in front of itself, side to side
    const sy = Math.sin(e.yaw)
    const cy = Math.cos(e.yaw)
    const sway = Math.sin(e.anim * 0.55 + e.id) * 2.6
    sweepPool(e, s, e.x + sy * 4.5 + cy * sway, e.z + cy * 4.5 - sy * sway, sweep * 0.5, dt)
  } else if (e.state === 'engage' || e.state === 'alert') {
    if (seesPlayer(w, e)) {
      s.seenX = px
      s.seenZ = pz
      sweepPool(e, s, px, pz, sweep, dt)
    } else {
      // Lost him: it combs where he was last seen
      const sway = Math.sin(e.anim * 1.3) * 2
      sweepPool(e, s, s.seenX + sway, s.seenZ + Math.cos(e.anim * 0.9) * 2, sweep * 0.7, dt)
    }
  } else if (e.state === 'tele') {
    sweepPool(e, s, px, pz, SPOT_TRACK, dt)
  }
  // 'act' (the strike called), 'recover', 'stun': the pool stays put
  // It lies on whatever floor is under it (a lower roof, a lit bridge); over
  // the open air it keeps the last one
  const fy = floorAt(w.nav, s.x, s.z, (e.floor ?? 0) + e.y)
  if (fy > (e.floor ?? 0) - 7) s.y = fy
  s.lit = s.lamp > 0.5 && inPool(w, s, SPOT_R)
  if (e.state === 'idle' && s.lit && !e.hold) wake(w, e)
}

/**
 * A shot on its lamp (its weak spot): the light goes out for SPOT_BLIND and
 * it is dazed — a lock in progress is lost. Not again while the light is out.
 */
export const smashLamp = (w: World, e: Enemy): boolean => {
  const s = e.spot
  if (!s || s.blind > 0 || e.state === 'dead') return false
  s.blind = SPOT_BLIND
  s.lit = false
  const sc = e.rig.root.scale.x
  const lx = e.x + Math.sin(e.yaw) * SPOTTER_LENS.z * sc
  const lz = e.z + Math.cos(e.yaw) * SPOTTER_LENS.z * sc
  const ly = (e.floor ?? 0) + e.y + SPOTTER_LENS.y * sc
  w.fx.sparks(lx, ly, lz, '#fff1b0', 18, 6, 0.2)
  w.sfx('guardBreak', e.x, e.z)
  e.ring.visible = false
  e.stunT = SPOT_DAZE
  enterState(e, 'stun')
  return true
}

/** The Puffer Mine: it swells this close (m), and its burst's reach (m). */
export const PUFFER_SWELL_R = 4.2
export const PUFFER_RING = 4

/** The Mole Driller: how long it takes to dig in (s), how close (m) it must
 *  tunnel before it strikes, the strike's reach (m), and how long it stays
 *  out after (s, open to fire). */
export const MOLE_DIG = 0.4
export const MOLE_STRIKE = 6
export const MOLE_REACH = 1.6
export const MOLE_OUT = 1.8
/** Out of the ground, the Mole Driller LUNGES at a Flux this close (m): a
 *  short coil (s, red ring, its eyes flare), then a straight dash of a fixed
 *  run (m) at a speed (m/s) at where he stood when the coil ended — a
 *  sidestep or a slide at the flare dodges it, a perfect block parries it
 *  (stunned, bounced back). It bites lightly (a share of its damage), once a
 *  lunge, and not again for a while (s, min..max). It waits a beat after it
 *  surfaces (s), and two moles never launch within a stagger (s). */
export const MOLE_LUNGE_R = 4.6
export const MOLE_LUNGE_TELE = 0.35
export const MOLE_LUNGE_DIST = 4
export const MOLE_LUNGE_SPEED = 20
export const MOLE_LUNGE_DMG = 0.65
export const MOLE_LUNGE_CD: readonly [number, number] = [2.5, 3.8]
export const MOLE_LUNGE_SETTLE = 0.3
export const MOLE_LUNGE_STAGGER = 0.15
/** How long it lands and gathers itself after a lunge (s). */
export const MOLE_LUNGE_RECOVER = 0.55
/** Its bite reaches this far round its middle (m, plus Flux's radius). */
export const MOLE_LUNGE_HIT = 0.6

/** The Polar Pup's shell: shut this long (shots TINK), then open (s). */
export const POLAR_SHUT = 2.6
export const POLAR_OPEN = 1.8

/** A swarm machine's (#219) share of its kind's hit points, and its size. */
export const WEAK_HP = 0.4
export const WEAK_SCALE = 0.78
/** A small red Rotor Drone — every swarm drone (the tutorial's ambushes, a
 *  stage's hidden run, the swarms): half the size of a normal one, so it
 *  reads as the one-shot pest it is (Event-Analysis 2.1.3 follow-up). Its
 *  hit radius stays its kind's: as easy to hit as ever. Spy cams keep the
 *  swarm size (`small: false`). */
export const SMALL_DRONE_SCALE = 0.5

/**
 * ─── The Burst Drone (Event-Analysis 2.1.3) ─────────────────────────────────
 *
 * A violet Rotor Drone that never rams: it keeps its distance (BURST_DEF's
 * band, backing off when Flux closes in), rises a little to aim and fires a
 * three-round burst of scrap at him, blockable like a Trooper's. Something new
 * after the first lessons, and in the Blaze to Tide stages beside the plain
 * drone. It is a Rotor Drone underneath (`kind: 'heli'`, `burst: true`): its
 * rig, sounds and wreck are the drone's, in its own colours.
 */
export const BURST_COLORS: EnemyColors = { main: '#8a4dff', deep: '#4a2391', accent: '#e0c4ff', eye: '#ff5ce6', metal: '#7f8ba3' }
export const BURST_DEF: EnemyDef = {
  ...ENEMIES.heli, hp: 32, speed: 3.0, range: [8, 13], aggro: 18, xp: 18, bolts: [5, 8], cooldown: 2.6, tele: 0.75
}
/** Seconds between the burst's rounds, and its rounds' speed (m/s). */
export const BURST_GAP = 0.16
export const BURST_SPEED = 12
/** Closer than this (m) it backs off before anything else. */
export const BURST_TOO_CLOSE = 6
/** How fast a called-down Burst Drone sinks to its height (m/s). */
export const BURST_SINK = 3.2

/**
 * ─── The Armour Drone and the Repair Drone (Event-Analysis 2.1.3 follow-up) ──
 *
 * Two more Rotor Drones (`kind: 'heli'` underneath, like the Burst Drone):
 * the blue Armour Drone never attacks (2026-12-15: blue is the game's
 * shooting dummy, `harmless`), and its plating TINKs a quick shot off (the
 * charge room's blue lesson); any charged shot gets through. The green Repair Drone never attacks: it keeps away from
 * Flux, and when a drone of its room falls it flies to the wreck and rebuilds
 * it, one every REPAIR_TIME s (`sim/repairDrones.ts`) — take it out first.
 * Never more than one in a room (but for the belt hall's: one over the belts, two
 * on the easy way, each for the wrecks within its own leash).
 */
export const ARMOR_COLORS: EnemyColors = { main: '#2f6fe0', deep: '#173a8a', accent: '#cfe0ff', eye: '#ffd84a', metal: '#9fb0cc' }
export const ARMOR_DEF: EnemyDef = { ...ENEMIES.heli, hp: 30, xp: 18, bolts: [5, 8] }
export const REPAIR_COLORS: EnemyColors = { main: '#6cc94a', deep: '#2f6e24', accent: '#ffd23a', eye: '#d8ff6a', metal: '#8f9aa8' }
export const REPAIR_DEF: EnemyDef = {
  ...ENEMIES.heli, hp: 26, dmg: 0, speed: 3.8, range: [8, 12], aggro: 18, xp: 22, bolts: [6, 9], cooldown: 99
}
/** A Repair Drone backs off from Flux inside this (m). */
export const REPAIR_TOO_CLOSE = 7
/** A champion's share of its kind's health (and of its pay). */
export const CHAMPION_HP = 1.5

export const createEnemy = (
  kind: EnemyKind, level: number, x: number, z: number, room: number,
  opts: { elite?: boolean; weak?: boolean; small?: boolean; champion?: boolean; element?: Element; theme?: Pick<Theme, 'crate' | 'crateTrim' | 'accent'>; echo?: BossId; colors?: EnemyColors; burst?: boolean; armored?: boolean; repair?: boolean; harmless?: boolean; hpMul?: number; dmgMul?: number } = {}
): Enemy => {
  const golem = kind === 'golem'
  const burst = kind === 'heli' && !!opts.burst
  if (burst && !opts.colors) opts = { ...opts, colors: BURST_COLORS }
  const armored = kind === 'heli' && !burst && !!opts.armored
  const repair = kind === 'heli' && !burst && !armored && !!opts.repair
  if (armored && !opts.colors) opts = { ...opts, colors: ARMOR_COLORS }
  if (repair && !opts.colors) opts = { ...opts, colors: REPAIR_COLORS }
  // A golem's own copy: its hit volume shrinks to a crate's while it sleeps
  const def = golem ? { ...ENEMIES.golem, aimY: GOLEM_SLEEP_AIM, hitR: GOLEM_SLEEP_HIT } : burst ? BURST_DEF : armored ? ARMOR_DEF : repair ? REPAIR_DEF : ENEMIES[kind]
  const elite = !!opts.elite
  // (An Ice Golem is ice, whatever its room's machines are coated in)
  const icy = kind === 'iceGolem'
  const element = golem ? 'none' : icy ? 'ice' : opts.element ?? 'none'
  if (icy && !opts.colors) opts = { ...opts, colors: elite ? ICE_GOLEM_ELITE : ICE_GOLEM_COLORS }
  // A Master's echo wears its Master's rig.
  const echo = kind === 'echo' ? opts.echo ?? 'blazeMaster' : undefined
  const rig = echo ? buildBossRig(echo) : buildEnemyRig(kind, opts.colors ?? (golem && opts.theme ? golemColors(opts.theme, elite) : colorsFor(kind, element, elite)))
  const root = new Group()
  root.add(rig.root)
  // A swarm machine (#219) is a smaller, frailer copy: one or two shots.
  const weak = !!opts.weak && !elite
  const scale = elite ? 1.18 : weak ? (kind === 'heli' && opts.small !== false ? SMALL_DRONE_SCALE : WEAK_SCALE) : 1
  // An elite golem sleeps crate-sized and grows as it unfolds (syncEnemyVisual)
  rig.root.scale.setScalar(golem ? 1 : echo ? ECHO_SCALE : kind === 'scrapling' ? SCRAPLING_SCALE : kind === 'voltling' ? VOLTLING_SCALE : icy ? iceSize(elite) : scale)
  const champion = !!opts.champion && !elite && !weak
  const hp = Math.max(1, Math.round(scaleHp(def.hp, level) * (elite ? 2.5 : weak ? WEAK_HP : champion ? CHAMPION_HP : 1) * (opts.hpMul ?? 1)))
  const id = nextId++
  const e: Enemy = {
    id, kind, def, level, elite, boss: false, element,
    nameKey: `enemy.${kind}`,
    x, z, y: def.fly, px: x, pz: z, py: def.fly, yaw: Math.random() * Math.PI * 2, vx: 0, vz: 0,
    hp, maxHp: hp, dmg: Math.round(scaleDmg(def.dmg, level) * (elite ? 1.3 : 1) * (opts.dmgMul ?? 1)),
    room, awake: false, state: 'idle', st: 0, cd: 0.6 + Math.random() * 1.2, attack: '', step: 0,
    teleDur: def.tele, teleRed: def.unblockable, guard: kind === 'hardhat' ? 1 : kind === 'trooper' ? UNAWARE_TROOPER_GUARD : 0, aim: 0,
    stunT: 0, stunN: 0, stunAge: 99, stunImmune: 0, flash: 0, path: null, pathT: 0, walk: 0, anim: Math.random() * 10, mo: newMotion(id, kind), a: 0, b: 0,
    tx: 0, tz: 0, sx: 0, sz: 0, hitPlayer: false,
    rig, root, shadow: makeBlobShadow(def.radius * 1.1 * scale), ring: makeTeleRing(), deathT: 0,
    guardBreakT: 0, hurtAt: -10, bossId: null, phase2: false, burnT: 0, burnDps: 0, frozenT: 0, lastWeapon: ''
  }
  // A Mole Driller waits half dug in until it wakes and digs under.
  if (kind === 'mole') {
    e.a = 0.75
    // Its lunge clock starts a little apart from its warren-mates'.
    e.b = Math.random() * 0.6
  }
  // A Searchlight Drone's beam hangs under its root (drawn and culled with it).
  if (kind === 'spotter') {
    const beam = makeSearchBeam()
    root.add(beam.root)
    e.spot = { x, z, y: 0, px: x, pz: z, placed: false, lit: false, lamp: 1, blind: 0, seenX: x, seenZ: z, strike: null, glare: 0, beam }
  }
  // The Fortress's armour starts shut.
  if (kind === 'warden' || kind === 'gatekeeper') e.guard = 1
  // The Bulwark stands behind its shield; the Shade waits on its toes.
  if (kind === 'bulwark') e.guard = 1
  if (kind === 'shade') e.shade = { leapCd: 0.8, combo: 0, squash: 0 }
  if (burst) {
    e.burst = true
    e.nameKey = 'enemy.burstHeli'
  }
  if (armored) {
    e.armored = true
    e.nameKey = 'enemy.armorHeli'
  }
  // (Owner, 2026-12-15) A blue Rotor Drone never attacks, anywhere: blue is
  // the game's shooting dummy (training drones, Armour Drones). A red one
  // attacks; a green one only repairs.
  if (armored || opts.harmless) e.harmless = true
  if (repair) {
    e.repair = true
    e.repairTo = null
    e.repairT = 0
    e.nameKey = 'enemy.repairHeli'
  }
  if (champion) e.champion = true
  if (icy) e.iceFoe = newIceState(e, iceSize(elite))
  if (weak) e.weak = true
  if (echo) {
    e.echoOf = echo
    e.nameKey = `boss.${echo}`
  }
  if (golem) {
    // Asleep as a crate; `hold` keeps gunfire from waking it (mission.makeNoise)
    // and puts it last on the objective trail, like a lesson's sleeping drone
    e.dormant = true
    e.hold = true
    const c = golemColors(opts.theme ?? { crate: BASE_COLORS.golem.main, crateTrim: BASE_COLORS.golem.deep, accent: BASE_COLORS.golem.eye })
    e.golem = { wood: c.main, trim: c.deep, navIdx: -1, unfold: 0, dodgeCd: 0, throws: 0, side: id % 2 ? 1 : -1, hopSide: 1, aimT: 0 }
  }
  return e
}

// ─── Helpers ────────────────────────────────────────────────────────────────

const angDiff = (a: number, b: number): number => {
  let d = a - b
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

const faceTo = (e: Enemy, x: number, z: number, rate: number, dt: number): void => {
  const want = Math.atan2(x - e.x, z - e.z)
  const d = angDiff(want, e.yaw)
  e.yaw += Math.max(-rate * dt, Math.min(rate * dt, d))
}

const distToPlayer = (w: World, e: Enemy): number => Math.hypot(w.player.x - e.x, w.player.z - e.z)

const seesPlayer = (w: World, e: Enemy): boolean =>
  hasLineOfSight(w.nav, e.x, e.z, w.player.x, w.player.z)

/** Flux stands in this machine's own room. */
const inMyRoom = (w: World, e: Enemy): boolean => {
  const m = w.map
  const i = Math.floor(w.player.x / CELL)
  const j = Math.floor(w.player.z / CELL)
  if (e.room < 0 || i < 0 || j < 0 || i >= m.w || j >= m.h) return false
  return m.room[j * m.w + i] === e.room
}
/** Beyond this nothing fires, its room or not (m). */
export const ROOM_REACH = 32
/**
 * Close enough to shoot: within the machine's own range, or anywhere in its
 * room (a playtest note: machines in a big room watched Flux shoot them from
 * just past their range and never answered). The caller has the sight line.
 */
export const inReach = (w: World, e: Enemy, d: number, range: number): boolean =>
  d < range || (d < ROOM_REACH && inMyRoom(w, e))

const _out: [number, number] = [0, 0]

/** Move with collision, frozen at half the pace (`chill`); returns the fraction of the intended move achieved. */
const step = (w: World, e: Enemy, dx: number, dz: number): number => {
  const k = chill(e)
  return leapTo(w, e, dx * k, dz * k)
}
/** The same for a jump's arc, which no ice slows. */
const leapTo = (w: World, e: Enemy, dx: number, dz: number): number => {
  const want = Math.hypot(dx, dz)
  if (want < 1e-5) return 1
  if (e.rooted) return 0
  moveCircle(w.nav, e.x, e.z, dx, dz, e.def.radius, _out)
  const got = Math.hypot(_out[0] - e.x, _out[1] - e.z)
  e.x = _out[0]
  e.z = _out[1]
  return got / want
}

/** How much of its radius a body's footprint test reaches out to: its rim,
 *  a little inside, so a post at a cell's middle never reads a neighbour. */
const RIM = 0.75

/** The highest ground under a body of radius `r` at (x, z): its middle and
 *  four points on its rim. A drone half over a raised deck is over the deck
 *  (−∞ where all of it is over a pit or the void). */
export const groundUnder = (map: MapData, x: number, z: number, r: number): number => {
  const d = r * RIM
  return Math.max(
    groundAt(map, x, z),
    groundAt(map, x + d, z), groundAt(map, x - d, z),
    groundAt(map, x, z + d), groundAt(map, x, z - d),
  )
}

/** Ground under (x, z) taller than the machine's body can step onto: a
 *  raised block of a climb's terrain (the 2-D wall test only knows walls). */
export const tooTallFor = (map: MapData, e: Enemy, x: number, z: number): boolean => {
  const f = e.floor ?? 0
  // A flyer is held to its whole footprint and to the underside of its body:
  // a Polar drone hovering at 1.9 m with its middle passed over a 2 m locker
  // block and sat half sunk into its top (Polarity Works). A walker's feet
  // are at its middle, and it steps up what it can.
  if (e.hover || e.def.fly > 0) {
    const g = groundUnder(map, x, z, e.def.radius)
    return g > f + STEP_UP && g > f + Math.max(0, e.y) - e.def.radius
  }
  const g = groundAt(map, x, z)
  const body = f + Math.max(0, e.y) - 0.25
  return g > body + STEP_UP && g > f + STEP_UP
}

/** An unmoved machine's wall test runs at most this often (s), 15 Hz. */
export const KEEP_CLEAR_IDLE = 1 / 15
const markClear = (w: World, e: Enemy): void => {
  e.clearX = e.x
  e.clearY = e.y
  e.clearZ = e.z
  e.clearT = w.time
}

/**
 * After every update, whatever moved the machine (its walk, a strafe, the
 * pack's spacing, a pull, a knockback, its spawn): out of any wall its body
 * overlaps, and back off a raised block it does not clear to the last spot
 * that did. A flyer placed over a block with no such spot rises over it.
 */
export const keepClear = (w: World, e: Enemy): void => {
  // Unmoved since the last check, and checked within KEEP_CLEAR_IDLE: still
  // clear (2026-12-21: the wall test on every machine every step was 0.15 s
  // of a 20 s profile). A moved machine is checked the same step, and a door
  // shutting on a still one is caught within KEEP_CLEAR_IDLE.
  if (e.x === e.clearX && e.z === e.clearZ && e.y === e.clearY && e.clearT !== undefined &&
      w.time >= e.clearT && w.time - e.clearT < KEEP_CLEAR_IDLE) return
  settle(w, e)
  if (!w.map.terrain || e.offstage || e.buried) {
    if (!e.offstage && !e.buried) markClear(w, e)
    return
  }
  if (!tooTallFor(w.map, e, e.x, e.z)) {
    e.safeX = e.x
    e.safeZ = e.z
    markClear(w, e)
    return
  }
  if (e.safeX !== undefined && !tooTallFor(w.map, e, e.safeX, e.safeZ!)) {
    e.x = e.safeX
    e.z = e.safeZ!
  } else if (e.hover || e.def.fly > 0) {
    e.floor = Math.max(e.floor ?? 0, groundUnder(w.map, e.x, e.z, e.def.radius))
  }
}

/**
 * A push from outside the machine's own walk (a hit's knockback): through the
 * wall test like a step, and dropped when it would end on a block taller than
 * the machine. A shot lands before the machines update, so an unchecked push
 * became the spot the climb's undo returned to — inside the block (playtest
 * 2026-10-12, a machine in a Magnet stage locker). Dead or alive.
 */
export const shove = (w: World, e: Enemy, dx: number, dz: number): void => {
  if (e.rooted || e.def.speed <= 0 || Math.hypot(dx, dz) < 1e-5) return
  moveCircle(w.nav, e.x, e.z, dx, dz, e.def.radius, _out)
  if (tooTallFor(w.map, e, _out[0], _out[1])) return
  e.x = _out[0]
  e.z = _out[1]
}

/** Out of any wall it overlaps, whatever moved it there: a mini-boss's
 *  blink, dive, bounce or burst-up lands on a spot of its room, which may be
 *  a cover pillar's cell. Not while buried or offstage. */
export const settle = (w: World, e: Enemy): void => {
  // (A crate golem up on a slide puzzle's block keeps its spot there)
  if (e.offstage || e.buried || (e.golem && e.rooted)) return
  const [x, z] = resolveCircle(w.nav, e.x, e.z, e.def.radius)
  e.x = x
  e.z = z
}

const _pOut: [number, number] = [0, 0]

/**
 * Off Flux's body (#148): a machine on the floor — a boss, a mini-boss, a
 * sleeping crate — never stands inside him. Playtests saw a Master's leap
 * land on his spot and stay there (distance 0 has no "away", so the old
 * push skipped it) with the camera inside its mesh for 15 s. It steps out to
 * the rim, the way it came (else behind its own facing), through the wall
 * test; what a wall, a root or its sleep leaves of the overlap moves Flux,
 * never into a wall, onto a block taller than his step or off a ledge (the
 * Core ring's lava pit). Where both are pinned across the line between them
 * (a walkway as wide as the machine), they part along it instead. Contact
 * attacks reach past the rim, so they still land.
 *
 * A boss that hovers counts too: Dr. Vex's pod hangs at Flux's eye height,
 * and skipping every flier let him sit on Flux's spot on the Core ring for
 * seconds and be walked through in his entrance (playtest 2026-10-13). Small
 * drones fly over his head and are left alone.
 */
export const keepOffPlayer = (w: World, e: Enemy): void => {
  if ((e.def.fly !== 0 && !e.boss) || e.state === 'dead' || e.offstage || e.hang !== undefined) return
  // (Up on a wall or a ceiling it is in nobody's way)
  if (e.challenge && e.y >= 1.6) return
  const p = w.player
  const rr = e.def.radius + PLAYER_R
  let dx = e.x - p.x
  let dz = e.z - p.z
  let d = Math.hypot(dx, dz)
  if (d >= rr) return
  if (d < 1e-4) {
    dx = e.px - p.x
    dz = e.pz - p.z
    const l = Math.hypot(dx, dz)
    if (l > 1e-4) {
      dx /= l
      dz /= l
    } else {
      dx = -Math.sin(e.yaw)
      dz = -Math.cos(e.yaw)
    }
    d = 0
  } else {
    dx /= d
    dz /= d
  }
  if (partAlong(w, e, dx, dz, rr)) return
  // Pinned across: along the walkway, either way.
  if (partAlong(w, e, -dz, dx, rr)) return
  partAlong(w, e, dz, -dx, rr)
}

/**
 * The big bodies last (a boss, a challenge mini-boss): once every machine
 * has moved. One ticked after the boss (an add, a drone, a crate) pushes
 * Flux off itself and can push him into the boss, which already took its
 * turn: a playtest sampled the Frost Master 1.19 m off him mid-dash, under
 * its 1.52 m rim. The step ends with them held off him again.
 */
export const keepBigOffPlayer = (w: World, enemies: readonly Enemy[]): void => {
  for (const e of enemies) if (e.boss || e.challenge) keepOffPlayer(w, e)
}

/** Part the machine and Flux along (ux, uz) — it +u, then he −u with what
 *  is left — until they are `rr` apart. True once they are. */
const partAlong = (w: World, e: Enemy, ux: number, uz: number, rr: number): boolean => {
  const p = w.player
  for (let k = 0; k < 2; k++) {
    // How far along u the machine must go from Flux to stand on the rim.
    const ox = e.x - p.x
    const oz = e.z - p.z
    const a = ox * ux + oz * uz
    const m = Math.sqrt(Math.max(0, a * a - (ox * ox + oz * oz) + rr * rr)) - a
    if (m < 0.01) return true
    if (k === 0) {
      if (!e.dormant) shove(w, e, ux * m, uz * m)
      continue
    }
    moveCircle(w.nav, p.x, p.z, -ux * m, -uz * m, PLAYER_R, _pOut)
    const feet = p.y ?? 0
    if (groundAt(w.map, _pOut[0], _pOut[1]) > feet + STEP_UP) return false
    if (floorAt(w.nav, _pOut[0], _pOut[1], feet) < floorAt(w.nav, p.x, p.z, feet) - STEP_UP) return false
    p.x = _pOut[0]
    p.z = _pOut[1]
  }
  return Math.hypot(e.x - p.x, e.z - p.z) >= rr - 0.01
}

/** Steer toward (tx, tz) at `speed`: straight when visible, A* otherwise. */
const seek = (w: World, e: Enemy, tx: number, tz: number, speed: number, dt: number): void => {
  let gx = tx
  let gz = tz
  if (!hasLineOfSight(w.nav, e.x, e.z, tx, tz)) {
    e.pathT -= dt
    // (No way there: it asks again as seldom. A machine that could not reach Flux
    // searched the whole map every step: nineteen of them, 5 fps, 2026-12-29)
    if (e.pathT <= 0) {
      const raw = findPath(w.nav, e.x, e.z, tx, tz, 700)
      e.path = raw ? smoothPath(w.nav, e.x, e.z, raw, e.def.radius) : null
      e.pathT = 0.7
    }
    if (e.path && e.path.length) {
      const [wx, wz] = e.path[0]!
      if (Math.hypot(wx - e.x, wz - e.z) < 0.5) e.path.shift()
      if (e.path.length) [gx, gz] = e.path[0]!
    }
  } else {
    e.path = null
    e.pathT = 0
  }
  const dx = gx - e.x
  const dz = gz - e.z
  const d = Math.hypot(dx, dz)
  if (d < 0.05) return
  const sp = Math.min(speed, d / dt)
  step(w, e, (dx / d) * sp * dt, (dz / d) * sp * dt)
}

/** Hold the preferred distance band; strafe a little inside it. */
/** The Burst Drone's turn (`BURST_DEF`): hold the band, aim, three rounds, pull away. */
/**
 * The Repair Drone's flight: to the wreck it was sent to (`e.repairTo`, set by
 * `sim/repairDrones.ts`), hovering low over it while it works; else away from
 * Flux, keeping its range. It never attacks: no tele, no swoop.
 */
const stepRepairDrone = (w: World, e: Enemy, dt: number, d: number, px: number, pz: number, baseY: number): void => {
  const def = e.def
  if (e.state !== 'engage') enterState(e, 'engage')
  const to = e.repairTo
  if (to) {
    const dd = Math.hypot(to.x - e.x, to.z - e.z)
    // Over the wreck it sinks a little and looks down at its work.
    e.y += ((dd < 1.2 ? baseY - 0.5 : baseY) - e.y) * Math.min(1, dt * 3)
    if (dd > 0.25) {
      faceTo(e, to.x, to.z, 6, dt)
      seek(w, e, to.x, to.z, def.speed * 1.2, dt)
    }
    return
  }
  e.y += (baseY - e.y) * Math.min(1, dt * 3)
  faceTo(e, px, pz, 4, dt)
  if (d < REPAIR_TOO_CLOSE) {
    const dx = (e.x - px) / (d || 1)
    const dz = (e.z - pz) / (d || 1)
    step(w, e, dx * def.speed * dt, dz * def.speed * dt)
  } else keepRange(w, e, dt, 0.7)
}

const stepBurstDrone = (
  w: World, e: Enemy, dt: number, d: number, px: number, pz: number, baseY: number, canAttack: boolean, cooldown: () => number
): void => {
  const def = e.def
  // Called down from high over the room: it sinks to its height first, its eye
  // on him, and fights from there.
  if (e.sinking) {
    faceTo(e, px, pz, 4, dt)
    e.y = Math.max(baseY, e.y - BURST_SINK * dt)
    if (e.y <= baseY + 0.05) e.sinking = false
    return
  }
  if (e.state === 'engage') {
    e.y += (baseY - e.y) * Math.min(1, dt * 3)
    faceTo(e, px, pz, 5, dt)
    if (d < BURST_TOO_CLOSE) {
      // Too close: straight back out, faster than it strafes.
      const dx = (e.x - px) / (d || 1)
      const dz = (e.z - pz) / (d || 1)
      step(w, e, dx * def.speed * dt, dz * def.speed * dt)
    } else keepRange(w, e, dt, 0.9)
    if (canAttack && inReach(w, e, d, def.range[1] + 3)) startTele(e, 'burst', def.tele, false)
  } else if (e.state === 'tele') {
    // Up a little to aim over the floor's clutter, the eye on him.
    e.y += (def.fly + 0.5 - e.y) * Math.min(1, dt * 4)
    faceTo(e, px, pz, 8, dt)
    if (e.st >= e.teleDur) {
      e.step = 0
      enterState(e, 'act')
    }
  } else if (e.state === 'act') {
    faceTo(e, px, pz, 6, dt)
    if (e.step < 3 && e.st >= e.step * BURST_GAP) {
      const a = aimYaw(w, e, BURST_SPEED, e.x, e.z, true) + (Math.random() - 0.5) * 0.08
      const hd = Math.max(1, d)
      const ox = e.x + Math.sin(e.yaw) * 0.45
      const oz = e.z + Math.cos(e.yaw) * 0.45
      const oy = e.y - 0.15
      w.fireEnemyShot(e, ox, oy, oz, Math.sin(a), (1.05 - oy) / hd, Math.cos(a), BURST_SPEED, e.dmg)
      w.sfx('enemyShot', e.x, e.z)
      e.step++
    }
    if (e.st > BURST_GAP * 3 + 0.25) enterState(e, 'recover')
  } else if (e.state === 'recover') {
    e.y += (baseY - e.y) * Math.min(1, dt * 3)
    keepRange(w, e, dt, 0.9)
    if (e.st > 0.6) {
      e.cd = cooldown()
      enterState(e, 'engage')
    }
  }
}

/** The small red drone in a corridor (`Enemy.sentry`): it hangs where it is, its eye on
 *  Flux, and shoots one slow pellet at a time. */
const SENTRY_SPEED = 9.5
const SENTRY_REACH = 19
const SENTRY_PAUSE = 1.5
const stepSentry = (w: World, e: Enemy, dt: number, d: number, px: number, pz: number, baseY: number, canAttack: boolean): void => {
  e.y += (baseY - e.y) * Math.min(1, dt * 3)
  faceTo(e, px, pz, 7, dt)
  if (e.state === 'engage') {
    if (canAttack && d < SENTRY_REACH) startTele(e, 'burst', e.def.tele, false)
  } else if (e.state === 'tele') {
    if (e.st < e.teleDur) return
    const a = aimYaw(w, e, SENTRY_SPEED, e.x, e.z, true)
    const oy = e.y - 0.1
    w.fireEnemyShot(e, e.x + Math.sin(a) * 0.35, oy, e.z + Math.cos(a) * 0.35, Math.sin(a), (1.05 - oy) / Math.max(1, d), Math.cos(a), SENTRY_SPEED, e.dmg)
    w.sfx('enemyShot', e.x, e.z)
    e.cd = SENTRY_PAUSE
    enterState(e, 'recover')
  } else if (e.st > 0.3) enterState(e, 'engage')
}

/** Where a Voltling goes: in its room, on its floor, at its distance from Flux
 *  with a clear line to him, and not beside another machine. */
const voltlingSpot = (w: World, e: Enemy): [number, number] | null => {
  const p = w.player
  const [lo, hi] = e.def.range
  const fy = e.floor ?? 0
  const box = e.leash
  for (let k = 0; k < 24; k++) {
    // (A small arena: nearer will do, but never close)
    const r = (k < 16 ? lo : VOLTLING_CLOSE + 0.5) + Math.random() * (hi - lo)
    const a = Math.random() * Math.PI * 2
    const x = p.x + Math.sin(a) * r
    const z = p.z + Math.cos(a) * r
    if (box && (x < box[0] || x > box[2] || z < box[1] || z > box[3])) continue
    if (e.room >= 0 && w.map.room[Math.floor(z / CELL) * w.map.w + Math.floor(x / CELL)] !== e.room) continue
    if (isSolidAt(w.nav, x, z) || Math.abs(groundUnder(w.map, x, z, e.def.radius) - fy) > 0.3 || Math.abs(groundAt(w.map, x, z) - fy) > 0.3) continue
    const at = resolveCircle(w.nav, x, z, e.def.radius)
    if (Math.hypot(at[0] - x, at[1] - z) > 0.05 || !hasLineOfSight(w.nav, x, z, p.x, p.z)) continue
    if (w.enemies.some(o => o !== e && o.state !== 'dead' && !o.offstage && Math.hypot(o.x - x, o.z - z) < o.def.radius + 1.6)) continue
    return [x, z]
  }
  return null
}

/** The Voltling: at a distance, one small orb at a time, then somewhere else.
 *  `a`: until it may teleport again, `b`: how long it has not seen him,
 *  `step`: its shots since the last time. */
const stepVoltling = (w: World, e: Enemy, dt: number, d: number, px: number, pz: number, canAttack: boolean, cooldown: () => number): void => {
  e.a = Math.max(0, e.a - dt)
  if (e.state === 'engage' || e.state === 'recover') {
    e.b = seesPlayer(w, e) ? 0 : e.b + dt
    if (e.a <= 0 && (d < VOLTLING_CLOSE || e.b > VOLTLING_BLIND || e.step >= VOLTLING_SHOTS)) {
      e.attack = 'blink'
      e.hitPlayer = false
      enterState(e, 'act')
      return
    }
  }
  if (e.state === 'engage') {
    faceTo(e, px, pz, 6, dt)
    keepRange(w, e, dt, 0.7)
    if (canAttack && d > 2 && w.enemies.filter(o => o.kind === 'voltling' && o.state === 'tele').length < VOLTLING_AIMING) startTele(e, 'shot', e.def.tele, false)
  } else if (e.state === 'tele') {
    faceTo(e, px, pz, 8, dt)
    if (e.st < e.teleDur) return
    const a = aimYaw(w, e, VOLTLING_SHOT, e.x, e.z, true)
    const oy = 0.75
    w.fireEnemyShot(e, e.x + Math.sin(a) * 0.45, oy, e.z + Math.cos(a) * 0.45, Math.sin(a), (1.05 - oy) / Math.max(1, d), Math.cos(a), VOLTLING_SHOT, e.dmg)
    w.sfx('enemyShot', e.x, e.z)
    e.step++
    enterState(e, 'recover')
  } else if (e.state === 'recover') {
    if (e.st > VOLTLING_RECOVER) {
      e.cd = cooldown()
      enterState(e, 'engage')
    }
  } else if (e.state === 'act') {
    // Gone (`hitPlayer`: the swap is made) and there again; the first time only there
    const there = e.attack === 'arrive'
    if (!there && !e.hitPlayer && e.st >= VOLTLING_FADE) {
      e.hitPlayer = true
      const to = voltlingSpot(w, e)
      const fy = e.floor ?? 0
      w.fx.riseRing(e.x, fy + 0.15, e.z, '#a8ecff', 0.45, 8)
      if (to) {
        e.x = e.px = to[0]
        e.z = e.pz = to[1]
        e.yaw = e.mo.pyaw = Math.atan2(px - e.x, pz - e.z)
        e.path = null
        e.pathT = 0
        w.fx.riseRing(e.x, fy + 0.15, e.z, '#a8ecff', 0.45, 8)
      }
      w.sfx('beamIn', e.x, e.z)
    }
    if (e.st >= VOLTLING_FADE * (there ? 1 : 2)) {
      e.hitPlayer = false
      e.step = 0
      e.b = 0
      e.a = there ? 0.4 : VOLTLING_BLINK_CD
      e.cd = Math.max(e.cd, 0.35)
      enterState(e, 'engage')
    }
  }
}

/** How much of it is gone, 0 to 1, on its way from one place to the next. */
export const voltlingFade = (e: Pick<Enemy, 'state' | 'attack' | 'st'>): number => {
  if (e.state !== 'act') return 0
  const k = e.st / VOLTLING_FADE
  return Math.max(0, Math.min(1, e.attack === 'arrive' ? 1 - k : k <= 1 ? k : 2 - k))
}

const keepRange = (w: World, e: Enemy, dt: number, strafe = 0.6): void => {
  const d = distToPlayer(w, e)
  const [lo, hi] = e.def.range
  const sp = e.def.speed
  if (e.post && !inMyRoom(w, e)) {
    // Flux is not in its room: back to its post, never into the doorway.
    if (Math.hypot(e.post.x - e.x, e.post.z - e.z) > 0.4) seek(w, e, e.post.x, e.post.z, sp, dt)
  } else if (d > hi || !seesPlayer(w, e)) {
    seek(w, e, w.player.x, w.player.z, sp, dt)
  } else if (d < lo) {
    const dx = (e.x - w.player.x) / (d || 1)
    const dz = (e.z - w.player.z) / (d || 1)
    step(w, e, dx * sp * 0.8 * dt, dz * sp * 0.8 * dt)
  } else if (strafe > 0) {
    const s = Math.sin(w.time * 0.9 + e.id * 1.7)
    const dx = (e.z - w.player.z) / (d || 1)
    const dz = -(e.x - w.player.x) / (d || 1)
    step(w, e, dx * s * sp * strafe * dt, dz * s * sp * strafe * dt)
  }
}

/** Keep enemies from stacking on each other (and off the player). */
const separate = (w: World, e: Enemy): void => {
  for (const o of w.enemies) {
    if (o === e || o.state === 'dead' || o.offstage) continue
    // A crawler runs under a Warden, between its legs: pushed off it, it stood
    // pressed against the one between it and Flux for good (2026-12-24).
    if ((e.kind === 'mite' && o.kind === 'warden') || (e.kind === 'warden' && o.kind === 'mite')) continue
    const dx = e.x - o.x
    const dz = e.z - o.z
    const rr = e.def.radius + o.def.radius
    const d2 = dx * dx + dz * dz
    if (d2 < rr * rr && d2 > 1e-6) {
      const d = Math.sqrt(d2)
      const push = (rr - d) * 0.5
      e.x += (dx / d) * push
      e.z += (dz / d) * push
    }
  }
  keepOffPlayer(w, e)
  const [rx, rz] = resolveCircle(w.nav, e.x, e.z, e.def.radius)
  e.x = rx
  e.z = rz
}

const enterState = (e: Enemy, s: Enemy['state']): void => {
  e.state = s
  e.st = 0
}

/** The Guardroid's rush: from this far (m)… */
export const BRUTE_RUSH_MIN = 5
/** …to this far (m), for at most this long (s). */
export const BRUTE_RUSH_MAX = 12
export const BRUTE_RUSH_TIME = 0.95
/** Rushing into a wall staggers it this long (s). */
export const BRUTE_WALL_STUN = 1.3
/** An elite Guardroid's arm-cannon volley reaches this far (m). */
export const BRUTE_VOLLEY_MAX = 16
/** The Scrapper's moves, borrowed (#164) so a Guardroid is a threat from
 *  any range, not a target that only walks at Flux: a scrap toss (three
 *  shells marked on the floor) out to this far (m)… */
export const BRUTE_TOSS_MAX = 18
/** …and a leaping stomp onto Flux's spot from this band (m). */
export const BRUTE_STOMP_MIN = 3.4
export const BRUTE_STOMP_MAX = 9
/** Their damage, a little under the Scrapper's own (0.9 / 1.3 of its 14 at
 *  level 1 against the Guardroid's 20). */
export const BRUTE_TOSS_DMG = 0.55
export const BRUTE_STOMP_DMG = 0.8
const BRUTE_STOMP_T = 0.8
const BRUTE_STOMP_H = 3.2
const BRUTE_STOMP_R = 2.6

/** The Stomper's leap (#182): it used to land at most 7 m off and wind up
 *  from 8 m, so it had to hop right up to Flux before it was any threat, and
 *  the slide lesson's Stomper was shot down before it ever leapt. Now it
 *  winds up from this far (m)… */
export const HOPPER_LEAP_R = 26
/** …and lands at most this far from where it took off (m), its ring (2.6 m)
 *  still over Flux at the edge of the wind-up range. */
export const HOPPER_LEAP_MAX = 24
/** The landing ring's radius (m). */
export const HOPPER_LEAP_RING = 2.6
/** Time in the air (s) for a leap of `dist` m: a long one hangs a little, so
 *  its ring is readable and a slide out of it is fair. */
export const hopperLeapTime = (dist: number): number => 0.6 + Math.min(HOPPER_LEAP_MAX, dist) * 0.035
/** Its arc's top (m): higher the further it goes (no roofs: open sky). */
export const hopperLeapApex = (dist: number): number => Math.min(4.4, 2.2 + dist * 0.09)
/** The crouch before a long leap is a beat longer (s, on top of its tele)… */
const hopperWindup = (dist: number): number => Math.min(0.45, dist * 0.02)
/** …and the landing leaves it open a beat longer too (s). */
const hopperRecover = (dist: number): number => 0.9 + Math.min(HOPPER_LEAP_MAX, dist) * 0.02

/** The slide lesson's pounce: the crouch before it (s), and its flat arc's
 *  top (m): low enough to come through a doorway under its lintel. */
export const POUNCE_TELE = 0.2
export const POUNCE_APEX = 1.6

/**
 * The slide lesson's Stomper goes for Flux NOW: whatever it was doing (asleep,
 * waking, standing), a short crouch and one long flat leap to where he is
 * (or to (px, pz), where the caller can place it better). False while it
 * cannot (dead, stunned, already leaping, no line there).
 */
export const pounce = (w: World, e: Enemy, px = w.player.x, pz = w.player.z): boolean => {
  if (e.state === 'dead' || e.state === 'stun' || e.state === 'tele' || e.state === 'act') return false
  const at = hopperLanding(w, e, px, pz, _land)
  if (!at) return false
  wake(w, e)
  e.pounce = false
  e.leapApex = POUNCE_APEX
  e.tx = at[0]
  e.tz = at[1]
  e.yaw = Math.atan2(e.tx - e.x, e.tz - e.z)
  startTele(e, 'leap', POUNCE_TELE, true)
  w.markers.spawn(e.tx, e.tz, HOPPER_LEAP_RING, POUNCE_TELE + hopperLeapTime(Math.hypot(e.tx - e.x, e.tz - e.z)), e)
  return true
}

/**
 * Where a leap from the Stomper at (e.x, e.z) toward Flux at (px, pz) can
 * land: his spot clamped to HOPPER_LEAP_MAX, pulled back toward the Stomper
 * until the arc's line is clear of walls, the spot is free for its body and
 * no ledge or pit lies between its ground and the take-off's. Null: nowhere
 * worth a leap (a wall right in front). Writes `out`.
 */
export const hopperLanding = (w: World, e: Enemy, px: number, pz: number, out: [number, number]): [number, number] | null => {
  const dx = px - e.x
  const dz = pz - e.z
  const dd = Math.hypot(dx, dz) || 1
  const ux = dx / dd
  const uz = dz / dd
  const g0 = groundAt(w.map, e.x, e.z)
  const r = e.def.radius
  // Flux pressed against it (their bodies keep ~1.2 m apart) is a leap of
  // that length: a floor of 1.5 m left it "boxed in" for good, never leaping
  // — and the slide lesson's Stomper, unhittable until its first leap, with it.
  for (let reach = Math.min(dd, HOPPER_LEAP_MAX), floor = Math.min(dd, 1.5); reach >= floor; reach -= 0.5) {
    const x = e.x + ux * reach
    const z = e.z + uz * reach
    if (isSolidAt(w.nav, x, z) || !hasLineOfSight(w.nav, e.x, e.z, x, z)) continue
    const [cx, cz] = resolveCircle(w.nav, x, z, r)
    if (Math.hypot(cx - x, cz - z) > 0.05) continue // a wall too close for its body
    if (Math.abs(groundAt(w.map, x, z) - g0) > STEP_UP) continue // a ledge or a pit
    out[0] = x
    out[1] = z
    return out
  }
  return null
}
const _land: [number, number] = [0, 0]

/** The Gear Roller's lunge: from this far (m)… */
export const ROLLER_LUNGE_MIN = 2.2
/** …to this far (m); its wind-up (s), burst (s), top speed (m/s), hop (m)
 *  and the off-balance beat after it lands (s). */
export const ROLLER_LUNGE_MAX = 6.5
export const ROLLER_LUNGE_TELE = 0.5
export const ROLLER_LUNGE_TIME = 0.5
export const ROLLER_LUNGE_SPEED = 15
/** How far it gets (m): the ramp of `rollerLunge` summed up. */
const ROLLER_LUNGE_RUN = ROLLER_LUNGE_SPEED * ROLLER_LUNGE_TIME * (0.25 + 0.75 * (1 - 1 / 4.4))
export const ROLLER_LUNGE_HOP = 0.45
export const ROLLER_LUNGE_RECOVER = 0.85

/**
 * One tick of the lunge: the speed ramps from a roll to a burst (most of
 * the reach comes late, so the start reads slow), the body on a low hop
 * arc. Through the wall test like a step, and never onto a block or off a
 * ledge the body could not walk to: such a move is undone (the hop only
 * looks airborne, it climbs nothing). Returns the fraction moved.
 */
const rollerLunge = (w: World, e: Enemy, dt: number): number => {
  const k = Math.min(1, e.st / ROLLER_LUNGE_TIME)
  const sp = ROLLER_LUNGE_SPEED * (0.25 + 0.75 * Math.min(1, k * 2.2))
  const ox = e.x
  const oz = e.z
  const frac = step(w, e, e.tx * sp * dt, e.tz * sp * dt)
  if (w.map.terrain) {
    const y = e.y
    e.y = 0
    const f = e.floor ?? 0
    const blocked = tooTallFor(w.map, e, e.x, e.z) || groundAt(w.map, e.x, e.z) < f - STEP_UP
    e.y = y
    if (blocked) {
      e.x = ox
      e.z = oz
      return 0
    }
  }
  e.y = ROLLER_LUNGE_HOP * Math.sin(Math.PI * k)
  return frac
}

/** Another Mole Driller just began its lunge's coil: this one waits a beat,
 *  so a warren never launches on the same frame. */
const moleLaunching = (w: World, e: Enemy): boolean => {
  for (const o of w.enemies) {
    if (o !== e && o.kind === 'mole' && o.state === 'tele' && o.attack === 'lunge' && o.st < MOLE_LUNGE_STAGGER) return true
  }
  return false
}

const startTele = (e: Enemy, attack: string, dur: number, red: boolean): void => {
  e.attack = attack
  e.teleDur = dur
  e.teleRed = red
  enterState(e, 'tele')
}

/** The small machines' rushes: how fast (m/s), how long at most (s), how far
 *  round the body they hit (m). The lane on the floor reads the same numbers. */
const SWOOP_V = 11
const SWOOP_T = 0.9
const SWOOP_HIT = 1
const ROLLER_CHARGE_V = 12
const ROLLER_CHARGE_T = 1.5
const HORNET_DIVE_T = 1.1
const HORNET_HIT = 0.95
const STALKER_V = 13
const STALKER_T = 0.32
const STALKER_HIT = 1
const MITE_HIT = 0.5
const bruteRushV = (e: Enemy): number => (e.elite ? 12 : 10)

/** The Rotor Drone's swoop goes after Flux: its lane ends at his feet, or
 *  where its time (`left` s) runs out. */
const aimSwoop = (w: World, e: Enemy, d: number, left: number, k: number): void =>
  aimRush(w, e, toFlux(w, e), Math.min(Math.max(0.2, d - SWOOP_HIT), SWOOP_V * left), SWOOP_HIT, k, true)

/** Seconds until a rush a block takes is there, once it goes (null: no such rush). */
const rushEta = (e: Enemy, d: number): number | null => {
  if (e.state !== 'tele' && e.state !== 'act') return null
  if (e.kind === 'heli' && e.attack === 'swoop') return arrives(d, SWOOP_HIT, SWOOP_V)
  if (e.kind === 'hornet' && e.attack === 'dive') return arrives(d, HORNET_HIT, HORNET_DIVE)
  if ((e.kind === 'stalker' || e.kind === 'ember') && e.attack === 'lunge') return arrives(d, STALKER_HIT, STALKER_V)
  if (e.kind === 'mite' && e.attack === 'bite') return arrives(d, MITE_HIT, Math.max(1, Math.min(MITE_LEAP, d + 0.4)) / MITE_AIR)
  return null
}

/** The Shade lays its lane and winds up; false when the way is not free. */
const shadeDash = (w: World, e: Enemy, d: number): boolean => {
  const yaw = aimYaw(w, e, d / (SHADE_DASH_TELE + d / SHADE_DASH_SPEED))
  const dx = Math.sin(yaw)
  const dz = Math.cos(yaw)
  const run = freeRun(w, e, dx, dz, d + SHADE_DASH_PAST)
  if (run + SHADE_DASH_TIP < d) return false
  e.tx = dx
  e.tz = dz
  e.sx = e.x
  e.sz = e.z
  e.shade!.run = run
  startTele(e, 'dash', SHADE_DASH_TELE, false)
  const t = run / SHADE_DASH_SPEED
  const end = run + SHADE_DASH_TIP
  w.markers.lane(e.x + dx * 0.5, e.z + dz * 0.5, e.x + dx * end, e.z + dz * end, SHADE_DASH_HALF, SHADE_DASH_TELE + t, e, TELE_ORANGE, { kind: 'block', hold: t })
  w.sfx('alert', e.x, e.z)
  return true
}

/** Wake an enemy (and, a beat later, its room-mates). A machine asleep in
 *  disguise sleeps through all of it: only a hit wakes it (`wakeGolem`). */
export const wake = (w: World, e: Enemy, chain = true): void => {
  if (e.awake || e.state === 'dead' || e.offstage || e.dormant || e.sky || e.fixture) return
  e.awake = true
  e.hold = false
  enterState(e, 'alert')
  e.cd = Math.max(e.cd, 0.8 + Math.random() * 0.6)
  if (chain) {
    for (const o of w.enemies) {
      // (Not those asleep on a way of their own beside his: `Enemy.aloft`, `strip`)
      if (o !== e && !o.awake && o.room === e.room && o.state !== 'dead' && !o.offstage && !o.dormant && !(o.hold && (o.aloft || o.strip))) {
        o.awake = true
        enterState(o, 'alert')
        o.st = -0.15 - Math.random() * 0.35
        o.cd = Math.max(o.cd, 1.2 + Math.random() * 1.2)
      }
    }
  }
  w.sfx('alert', e.x, e.z)
}

/** An awake machine this far from Flux (m, past `ROOM_REACH`)… */
export const DROWSE_R = 45
/** …and out of his sight this long (s) goes back to sleep (`drowse`). */
export const DROWSE_AFTER = 4

/**
 * Left far behind, a machine goes back to sleep where it stands (#161).
 * Awake, it chases Flux wherever he goes: a few rooms away its A* runs out of
 * budget and fails, from scratch every 0.7 s, on top of sight rays across the
 * map — so every room woken and left made each frame dearer (a playtest:
 * 17 → 36 ms after five rooms of Magnet). Asleep it costs a distance check,
 * and it wakes as ever once Flux is back in its aggro, or in its room in sight.
 * Plain machines mid-chase only: never a golem (its crate sleep is its own) or
 * a Searchlight Drone, and bosses and mini-bosses run their own updates.
 * The mission calls it before `updateEnemy`. True: it fell asleep.
 */
export const drowse = (w: World, e: Enemy, dt: number): boolean => {
  if (!e.awake || e.state === 'dead' || e.boss || e.challenge || e.golem || e.spot || e.offstage
    || distToPlayer(w, e) < DROWSE_R) {
    e.drowseT = 0
    return false
  }
  e.drowseT = (e.drowseT ?? 0) + dt
  // It dozes off between moves, never out of a telegraph, a strike or a stun.
  if (e.drowseT < DROWSE_AFTER || e.state !== 'engage' || seesPlayer(w, e)) return false
  doze(e)
  return true
}

/** Back to sleep where it stands. */
const doze = (e: Enemy): void => {
  e.awake = false
  enterState(e, 'idle')
  e.drowseT = 0
  e.path = null
  e.pathT = 0
  e.farT = 0
  // A mole sleeps on the floor, never as a buried mine.
  if (e.buried) e.buried = false
  e.ring.visible = false
}

// ─── Crate golem ──────────────────────────────────────────────────────────────
//
// Asleep it is a supply crate against a wall: solid like one, silent, never
// noticed or locked on to, and no hit hurts it — the first one (a pellet, a
// charge, a copied weapon, a blast) only wakes it, with a TINK. It unfolds
// (GOLEM_UNFOLD, still untouchable), then keeps 6–12 m from Flux, backing off
// faster than it closes, and throws rocks it pulls out of itself: two quick
// throws (orange: block, parry them back), then a boulder lobbed at where he
// stands (red, a floor marker: step out). A charged shot it can see coming,
// fired from beyond GOLEM_DODGE_MIN, it hops out of the way of — sideways off
// the shot's line, its preferred side alternating so the hop can be read, with
// a cooldown (the moment to fire the second charge), never while it winds up
// a throw (committed), and never when walls leave it no room. Pellets it
// ignores. So the answer is to get close — or corner it, or bait the hop.

/** The unfold, crate to golem (s); it takes no damage until it is done. */
export const GOLEM_UNFOLD = 0.8
/** Flux nearer than this (m): a charged shot arrives before it can react. */
export const GOLEM_DODGE_MIN = 5
/** Seconds between hops, [min, max]: long enough to punish, short enough to matter. */
export const GOLEM_DODGE_CD: readonly [number, number] = [1.2, 1.6]
/** The hop: duration (s), sideways reach (m), height (m). */
export const GOLEM_DODGE_T = 0.34
export const GOLEM_DODGE_DIST = 2.6
const GOLEM_HOP_H = 0.45
/** It notices a shot whose closest pass is this near in time (s). */
const GOLEM_SEE_T = 0.8
/** Asleep, its hit volume is the crate's (awake: ENEMIES.golem). */
export const GOLEM_SLEEP_AIM = 0.6
export const GOLEM_SLEEP_HIT = 0.72
/** Its crate's solid on the nav while asleep (objectives.ts gives crates 0.62). */
const GOLEM_PROP_R = 0.62
/** Rocks fall at this (m/s²) — combat.ts flies them on it too. */
export const ROCK_G = 10
/** The thrown rock's ground speed (m/s): a readable arc, not a bullet. */
const GOLEM_THROW_SPEED = 13
/** The ram (#281): Flux nearer than this (m), and not on top of it, it
 *  charges him instead of throwing — a red line along its lane for
 *  GOLEM_RAM_TELE, then a dash of GOLEM_RAM_SPEED for GOLEM_RAM_TIME. A block
 *  takes the blow at a quarter, a slide's dodge lets it pass, a perfect block
 *  stuns it (it is melee). */
export const GOLEM_RAM_R = 5
export const GOLEM_RAM_TELE = 0.5
export const GOLEM_RAM_SPEED = 9
export const GOLEM_RAM_TIME = 0.6
/** The boulder lob: wind-up (s, red ring) and flight (s). */
const GOLEM_LOB_TELE = 1.0
const GOLEM_LOB_DUR = 1.15
/** Where the rock leaves the fist (golem-local, rig units): the fist at the
 *  top of the wind-up (models/enemies.ts GOLEM_WOUND), high beside the lid. */
const GOLEM_RELEASE = { x: 0.85, y: 1.8, z: -0.2 } as const

export interface GolemState {
  /** Its crate's wood and trim (its debris and death burst). */
  wood: string
  trim: string
  /** Its crate-sized solid in `nav.props` while asleep; −1 until placed. */
  navIdx: number
  /** 0 asleep … 1 unfolded, on its own clock from the wake (a stun mid-unfold
   *  does not stall it). Below 1 no hit hurts it. */
  unfold: number
  /** Seconds until it can hop again. */
  dodgeCd: number
  /** Throws since its last lob: two throws, then the boulder. */
  throws: number
  /** The side its next hop prefers (they alternate). */
  side: 1 | -1
  /** The side of the hop under way (the lean). */
  hopSide: 1 | -1
  /** Seconds a full charge has been held on it from out of reach (the brace). */
  aimT: number
}

/** No damage lands: still asleep, or still unfolding. */
export const golemShielded = (e: Enemy): boolean => !!e.golem && (!!e.dormant || e.golem.unfold < 1)

/** The first hit on a sleeping golem: it wakes (no damage — see combat.ts). */
export const wakeGolem = (w: World, e: Enemy): void => {
  const g = e.golem
  if (!g || !e.dormant || e.state === 'dead') return
  e.dormant = false
  // Its crate's solid goes: it is a body now (separate() takes over)
  const prop = g.navIdx >= 0 ? w.nav.props[g.navIdx] : undefined
  if (prop) prop.active = false
  wake(w, e)
  // Its first throw waits for the unfold and a beat to look at you
  e.cd = Math.max(e.cd, GOLEM_UNFOLD + 0.5 + Math.random() * 0.4)
  // A puff of dust off the floor all round, and the grind of opening up
  const fy = e.floor ?? 0
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2
    w.fx.emit({
      x: e.x + Math.cos(a) * 0.55, y: fy + 0.1, z: e.z + Math.sin(a) * 0.55,
      vx: Math.cos(a) * 2.4, vy: 0.5 + Math.random() * 0.6, vz: Math.sin(a) * 2.4,
      color: '#a8987f', size: 0.5, sizeEnd: 1.25, life: 0.6, drag: 3
    })
  }
  w.sfx('door', e.x, e.z)
}

/** Asleep: a crate stands still. Whatever tried to move it (a revive's
 *  shove-back, a freeze) is undone, and it is solid like the crate it is. */
const golemSleep = (w: World, e: Enemy): void => {
  const g = e.golem!
  e.state = 'idle'
  e.st = 0
  e.stunT = 0
  e.frozenT = 0
  e.burnT = 0
  // Held up by a crane (#114): it hangs there, and has no body on the floor yet.
  e.y = e.hang ?? 0
  e.ring.visible = false
  if (e.hang !== undefined) return
  if (g.navIdx < 0) {
    g.navIdx = w.nav.props.length
    w.nav.props.push({ x: e.x, z: e.z, r: GOLEM_PROP_R, active: true })
  }
}

const isChargeShot = (s: Shot): boolean => s.kind === 'charge1' || s.kind === 'charge2' || s.kind === 'charge3'

/**
 * A charged shot on a collision course, soon enough to matter: its closest
 * pass (in plan) comes within GOLEM_SEE_T and within its body plus the shot's
 * size — or it homes on this golem, which is a collision course by definition.
 */
export const shotThreatens = (e: Enemy, s: Shot): boolean => {
  const rx = e.x - s.x
  const rz = e.z - s.z
  const vv = s.vx * s.vx + s.vz * s.vz
  if (vv < 1e-6) return false
  const tca = (rx * s.vx + rz * s.vz) / vv
  if (tca < 0 || tca > GOLEM_SEE_T) return false
  if (s.homing === e) return true
  const cx = rx - s.vx * tca
  const cz = rz - s.vz * tca
  const rr = e.def.hitR * (e.elite ? 1.18 : 1) + s.radius + 0.35
  return cx * cx + cz * cz < rr * rr
}

const _probe: [number, number] = [0, 0]
/** How much of a hop along (dx, dz) the walls and props allow (0..1). */
const hopRoom = (w: World, e: Enemy, dx: number, dz: number): number => {
  moveCircle(w.nav, e.x, e.z, dx * GOLEM_DODGE_DIST, dz * GOLEM_DODGE_DIST, e.def.radius, _probe)
  return Math.hypot(_probe[0] - e.x, _probe[1] - e.z) / GOLEM_DODGE_DIST
}

/** Hop out of a charged shot's line, if one is coming and there is room. */
const golemTryDodge = (w: World, e: Enemy, d: number): boolean => {
  const g = e.golem!
  const shots = w.shots
  // (One on a slide puzzle's block has nowhere to hop to)
  if (!shots || e.rooted || g.dodgeCd > 0 || g.unfold < 1 || d <= GOLEM_DODGE_MIN) return false
  let threat: Shot | null = null
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i]!
    if (s.active && s.owner === 'player' && isChargeShot(s) && shotThreatens(e, s)) { threat = s; break }
  }
  if (!threat) return false
  const l = Math.hypot(threat.vx, threat.vz) || 1
  // Off the line, square to it: the preferred side first, the other if walled in
  const nx = -threat.vz / l
  const nz = threat.vx / l
  let side = g.side
  let room = hopRoom(w, e, nx * side, nz * side)
  if (room < 0.6) {
    const other = hopRoom(w, e, -nx * side, -nz * side)
    if (other > room) {
      side = side === 1 ? -1 : 1
      room = other
    }
  }
  // Cornered: no room to hop, so the shot lands
  if (room < 0.5) return false
  e.sx = e.x
  e.sz = e.z
  e.tx = e.x + nx * side * GOLEM_DODGE_DIST * room
  e.tz = e.z + nz * side * GOLEM_DODGE_DIST * room
  g.hopSide = side
  g.side = side === 1 ? -1 : 1
  g.dodgeCd = GOLEM_DODGE_CD[0] + Math.random() * (GOLEM_DODGE_CD[1] - GOLEM_DODGE_CD[0])
  // It slips the lock: every charge homing on it flies on where it was going
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i]!
    if (s.active && s.homing === e) s.homing = null
  }
  e.attack = 'dodge'
  enterState(e, 'act')
  e.ring.visible = false
  const fy = e.floor ?? 0
  for (let k = 0; k < 8; k++) {
    w.fx.emit({
      x: e.x + (Math.random() - 0.5) * 0.9, y: fy + 0.12, z: e.z + (Math.random() - 0.5) * 0.9,
      vx: -nx * side * (1 + Math.random() * 2), vy: 0.6 + Math.random(), vz: -nz * side * (1 + Math.random() * 2),
      color: '#a8987f', size: 0.45, sizeEnd: 1.1, life: 0.45, drag: 3
    })
  }
  pushHud({ t: 'text', x: e.x, y: fy + e.y + 2.1, z: e.z, key: 'combat.dodge', color: '#e8dcc4' })
  w.sfx('dash', e.x, e.z)
  w.sfx('jump', e.x, e.z)
  return true
}

/** One tick of the hop: most of the distance early (so it really clears the
 *  line), an arc in the air, dust where it lands. */
const golemHop = (w: World, e: Enemy, dt: number): void => {
  const k = Math.min(1, e.st / GOLEM_DODGE_T)
  const ease = 1 - (1 - k) * (1 - k)
  leapTo(w, e, e.sx + (e.tx - e.sx) * ease - e.x, e.sz + (e.tz - e.sz) * ease - e.z)
  e.y = Math.sin(k * Math.PI) * GOLEM_HOP_H
  faceTo(e, w.player.x, w.player.z, 6, dt)
  if (k >= 1) {
    e.y = 0
    const fy = e.floor ?? 0
    w.shocks.spawn(e.x, fy + 0.05, e.z, 1.4, '#c9b89a', 0.3)
    w.fx.sparks(e.x, fy + 0.15, e.z, '#b3a386', 8, 3, 0.2)
    w.sfx('punch', e.x, e.z)
    enterState(e, 'recover')
  }
}

/** The thrown rock: from the fist high over the lid, on an arc that meets
 *  Flux's chest where he stands now (combat.ts flies it under ROCK_G). */
/** The ram's dash: along its locked lane until it meets Flux (a melee
 *  blow: blockable, parryable), a wall, or its time. */
const golemRam = (w: World, e: Enemy, dt: number): void => {
  const frac = step(w, e, e.tx * GOLEM_RAM_SPEED * dt, e.tz * GOLEM_RAM_SPEED * dt)
  if (Math.random() < 0.5) w.fx.sparks(e.x - e.tx * 0.6, 0.15, e.z - e.tz * 0.6, '#c9b79a', 2, 2, 0.14)
  if (!e.hitPlayer && Math.hypot(w.player.x - e.x, w.player.z - e.z) < e.def.radius + PLAYER_R + 0.25) {
    e.hitPlayer = true
    w.hitPlayer(e, Math.round(e.dmg * 1.2), { blockable: true, fromX: e.x, fromZ: e.z, kind: 'melee' })
    enterState(e, 'recover')
  } else if ((frac < 0.4 && e.st > 0.08) || e.st > GOLEM_RAM_TIME) enterState(e, 'recover')
}

const golemThrow = (w: World, e: Enemy): void => {
  const sy = Math.sin(e.yaw)
  const cy = Math.cos(e.yaw)
  const sc = e.rig.root.scale.x
  const R = GOLEM_RELEASE
  const ox = e.x + (sy * R.z + cy * R.x) * sc
  const oz = e.z + (cy * R.z - sy * R.x) * sc
  // World heights: the climb's floors under it and under Flux (0 on a flat map)
  const oy = (e.floor ?? 0) + e.y + R.y * sc
  const { x: tx, z: tz } = aimAt(w, e, Math.hypot(w.player.x - ox, w.player.z - oz) / GOLEM_THROW_SPEED)
  const T = Math.max(0.22, Math.hypot(tx - ox, tz - oz) / GOLEM_THROW_SPEED)
  const vx = (tx - ox) / T
  const vz = (tz - oz) / T
  const vy = ((w.player.y ?? 0) + EYE_H - 0.45 - oy) / T + 0.5 * ROCK_G * T
  w.fireEnemyShot(e, ox, oy, oz, vx, vy, vz, Math.hypot(vx, vy, vz), e.dmg, true)
  w.sfx('lob', e.x, e.z)
}

/** Hold 6–12 m: close in when far or out of sight, back off (faster than it
 *  closes, sliding along a wall it backs into), idle-strafe in the band. */
const golemRange = (w: World, e: Enemy, dt: number, d: number): void => {
  const [lo, hi] = e.def.range
  const sp = e.def.speed
  const px = w.player.x
  const pz = w.player.z
  if (d > hi || !seesPlayer(w, e)) {
    seek(w, e, px, pz, sp, dt)
  } else if (d < lo) {
    const bx = (e.x - px) / (d || 1)
    const bz = (e.z - pz) / (d || 1)
    const k = sp * (d < lo - 2 ? 1.3 : 1.1) * dt
    if (step(w, e, bx * k, bz * k) < 0.4) {
      // Backed into a wall: slide along it, away from where Flux looks
      const g = e.golem!
      step(w, e, -bz * k * g.side, bx * k * g.side)
    }
  } else {
    const s = Math.sin(w.time * 0.8 + e.id * 1.7)
    step(w, e, ((e.z - pz) / d) * s * sp * 0.45 * dt, (-(e.x - px) / d) * s * sp * 0.45 * dt)
  }
}

/** Is Flux holding a full charge on it from out of reach? */
const fullChargeOn = (w: World, e: Enemy, d: number): boolean => {
  const c = w.combat
  if (!c?.charging || d <= GOLEM_DODGE_MIN) return false
  if (c.charge < CHARGE_L2 * (w.stats?.chargeTimeMul ?? 1)) return false
  const p = w.player
  return Math.abs(angDiff(Math.atan2(-(e.x - p.x), -(e.z - p.z)), p.yaw)) < 0.22
}

/** Every awake tick: the unfold and its beats, the hop cooldown, the brace
 *  tell, its hit volume growing to its full size, and back to the floor after
 *  a hop cut short (a stun in the air). */
const golemTick = (w: World, e: Enemy, dt: number, d: number): void => {
  const g = e.golem!
  const was = g.unfold
  g.unfold = Math.min(1, g.unfold + dt / GOLEM_UNFOLD)
  const fy = e.floor ?? 0
  if (was < 0.42 && g.unfold >= 0.42) {
    // The legs slam down: the box jumps up on them
    w.shocks.spawn(e.x, fy + 0.05, e.z, 1.6, '#c9b89a', 0.35)
    w.fx.sparks(e.x, fy + 0.15, e.z, '#b3a386', 10, 3.5, 0.22)
    w.sfx('stomp', e.x, e.z)
    if (d < 9) w.shake(0.12)
  } else if (was < 0.9 && g.unfold >= 0.9) {
    // The fists clack together in front of it: ready
    const sy = Math.sin(e.yaw)
    const cy = Math.cos(e.yaw)
    w.fx.sparks(e.x + sy * 0.6, fy + 1.2, e.z + cy * 0.6, '#fff1c8', 10, 4, 0.16)
    w.sfx('punch', e.x, e.z)
  }
  const k = g.unfold
  e.def.aimY = GOLEM_SLEEP_AIM + (ENEMIES.golem.aimY - GOLEM_SLEEP_AIM) * k
  e.def.hitR = GOLEM_SLEEP_HIT + (ENEMIES.golem.hitR - GOLEM_SLEEP_HIT) * k
  g.dodgeCd = Math.max(0, g.dodgeCd - dt)
  g.aimT = fullChargeOn(w, e, d) ? g.aimT + dt : 0
  if (!(e.state === 'act' && e.attack === 'dodge') && e.state !== 'stun' && e.y > 0) e.y = Math.max(0, e.y - dt * 7)
}

/** A stunned machine's fall (m/s²)… */
export const STUN_FALL_G = 24
/** …from above this height (m); lower than that it only settles. */
const STUN_AIR = 0.25
/** Down with a thud, it stays dazed at least this long (s). */
const STUN_LANDED = 0.25

/**
 * Stunned in the air (a leap, a stomp, a hop, a lunge): it drops, whatever
 * kind it is. Everything that walks goes through here, so a new leaper can
 * never be left hanging. Returns whether it is still in the air: the stun
 * holds that long, or it would think and strike from up there.
 */
const fallStunned = (w: World, e: Enemy, dt: number): boolean => {
  if (e.def.fly !== 0) return false
  // The broken-off leap's own height is not the next one's
  e.leapApex = undefined
  if (e.y <= 0) {
    e.fallV = 0
    return false
  }
  if (!e.fallV && e.y <= STUN_AIR) {
    e.y = Math.max(0, e.y - dt * 7)
    return false
  }
  e.fallV = (e.fallV ?? 0) + STUN_FALL_G * dt
  e.y = Math.max(0, e.y - e.fallV * dt)
  if (e.y > 0) return true
  e.fallV = 0
  e.stunT = Math.max(e.stunT, STUN_LANDED)
  const fy = (e.floor ?? 0) + 0.05
  w.shocks.spawn(e.x, fy, e.z, e.def.radius * 2, '#c9b89a', 0.35)
  w.fx.sparks(e.x, fy + 0.1, e.z, '#b3a386', 8, 3, 0.2)
  w.sfx('punch', e.x, e.z)
  return false
}

// ─── Main update ─────────────────────────────────────────────────────────────

/**
 * ─── Stun diminishing returns ───────────────────────────────────────────────
 *
 * A machine shot with charged shots from a distance used to spend the whole
 * fight stunned: every full charge interrupted it again before it could act
 * (playtest: a Guardroid on a ledge, stunlocked forever — "feels like a
 * cheat"). Now each stun the PLAYER's weapons cause within STUN_CHAIN of the
 * last one lasts half as long, and the one after STUN_CHAIN_MAX stuns in a
 * row does not land: the machine shrugs it off (a shield flash) and is
 * immune for STUN_IMMUNE. Parries and a machine's own blunders (a Gear Roller
 * into a wall) are not part of it — those are earned or free.
 */
export const STUN_CHAIN = 6
export const STUN_CHAIN_MAX = 3
export const STUN_IMMUNE = 3

/** Stun `e` for `dur` seconds, diminished by its chain. Returns the stun
 *  given (0: immune, or the chain just ran out — `resisted` then). */
export const tryStun = (e: Enemy, dur: number): { dur: number; resisted: boolean } => {
  if (steady(e)) return { dur: 0, resisted: true }
  if (e.stunImmune > 0) return { dur: 0, resisted: false }
  e.stunN = e.stunAge < STUN_CHAIN ? e.stunN + 1 : 1
  e.stunAge = 0
  if (e.stunN > STUN_CHAIN_MAX) {
    e.stunN = 0
    e.stunImmune = STUN_IMMUNE
    return { dur: 0, resisted: true }
  }
  const d = dur * Math.pow(0.5, e.stunN - 1)
  const cur = e.state === 'stun' ? e.stunT : 0
  e.state = 'stun'
  e.st = 0
  e.stunT = Math.max(cur, d)
  e.ring.visible = false
  return { dur: d, resisted: false }
}

/** A mini-boss in a move nothing stuns it out of (`MiniBossBehaviour.steady`). */
export const steady = (e: Enemy): boolean => !!e.challenge?.spec.behaviour.steady?.(e, e.challenge.mem)

/**
 * ─── Slow thinking for machines nobody sees (#perf-Analysis round three) ────
 *
 * On a weak device a machine that is not drawn and stands outside Flux's room
 * thinks AI_SLOW_STEP apart instead of every step: its walk, its path, its
 * motion channels and its wall checks run 12 times a second on the time saved
 * up. Bosses, mini-bosses, a machine under the floor or offstage (both hidden
 * while they act on Flux) and the dying always run every step. The moment it
 * is drawn, or Flux walks into its room, it is back on every step.
 */
export const AI_SLOW_STEP = 1 / 12

/** `e` may think at the slow rate: hidden, alive, and not in Flux's room. */
export const slowAi = (e: Enemy, fluxRoom: number, room: number): boolean =>
  !e.boss && !e.challenge && !e.sky && !e.offstage && !e.buried && e.state !== 'dead'
  && !e.root.visible && fluxRoom >= 0 && room !== fluxRoom

/** The step to think this tick: 0 skips it; otherwise the time saved up. */
export const aiStep = (e: Enemy, dt: number, slow: boolean, step = AI_SLOW_STEP): number => {
  if (slow) {
    // A first slow tick starts anywhere in the period, so a room's machines
    // do not all think on the same step.
    const acc = (e.aiAcc ?? Math.random() * step) + dt
    if (acc < step) {
      e.aiAcc = acc
      return 0
    }
    e.aiAcc = 0
    return acc
  }
  if (!e.aiAcc) return dt
  const d = dt + e.aiAcc
  e.aiAcc = 0
  return d
}

/**
 * ─── The weak tier's two further steps (2026-12-29) ─────────────────────────
 *
 * Only on weak devices (and the weakest settings, `engine/bareTier.ts`):
 *
 * - Asleep, not drawn and far past the reach of its eyes, a machine has
 *   nothing to decide: three times a second (`napping`). Whatever wakes it
 *   (a hit, a room-mate, Flux coming near) takes it off that at once.
 * - Drawn, but FAR_SEEN m and more away and not attacking: ten times a second
 *   (`farSeen`). The picture runs on between two thoughts (`farAlpha`), a
 *   tenth of a second behind; the moment it winds up, is hit, is locked on or
 *   comes near, it goes on from where the player saw it (`farEnd`).
 */
export const NAP_STEP = 1 / 3
export const FAR_STEP = 1 / 10
export const FAR_SEEN = 14
/** Past its eyes by this much (m): more than Flux covers in a NAP_STEP. */
const NAP_CLEAR = 8

/** Hidden and out of Flux's room (`slowAi`), asleep and too far off to notice him. */
export const napping = (e: Enemy, dist: number): boolean =>
  !e.awake && e.state === 'idle' && !e.spot && !e.frozenT && !e.burnT
  && dist > e.def.aggro + NAP_CLEAR

/** Drawn, far off, and only walking or waiting. */
export const farSeen = (e: Enemy, dist: number, locked: boolean): boolean =>
  dist >= FAR_SEEN && !locked && (e.state === 'engage' || e.state === 'idle') && e.root.visible
  && !e.boss && !e.challenge && !e.golem && !e.iceFoe && !e.sky && !e.offstage && !e.buried
  && !e.leap && !e.tug && !e.spot && !e.sinking
  && e.flash <= 0 && e.frozenT <= 0 && e.burnT <= 0

/** The step a far-seen machine thinks this tick (0: none). */
export const farStep = (e: Enemy, dt: number): number => {
  const acc = (e.aiAcc ?? 0) + dt
  // (The first one at once: the picture has nothing to run on yet)
  if (e.paceT && acc < FAR_STEP - 1e-6) {
    e.aiAcc = acc
    return 0
  }
  e.aiAcc = 0
  e.paceT = acc
  e.pfloor = e.floor
  return acc
}

/** How far its picture is from px to x: `alpha` of the running step `dt`. */
export const farAlpha = (e: Enemy, alpha: number, dt: number): number =>
  e.paceT ? Math.min(1, ((e.aiAcc ?? 0) + alpha * dt) / FAR_STEP) : alpha

/** Back on every step (`dt`: the last one's length), from where it was last
 *  drawn: no jump. */
export const farEnd = (e: Enemy, dt: number): void => {
  const k = farAlpha(e, 1, dt)
  e.x = e.px + (e.x - e.px) * k
  e.y = e.py + (e.y - e.py) * k
  e.z = e.pz + (e.z - e.pz) * k
  e.yaw = e.mo.pyaw + angDiff(e.yaw, e.mo.pyaw) * k
  e.mo.stride = e.mo.pstride + (e.mo.stride - e.mo.pstride) * k
  if (e.floor !== undefined && e.pfloor !== undefined) e.floor = e.pfloor + (e.floor - e.pfloor) * k
  e.anim -= e.paceT! * (1 - k)
  e.paceT = 0
  e.aiAcc = 0
}

/**
 * ─── More than a room away: stopped (owner, 2026-12-29) ─────────────────────
 *
 * On every device but a strong one a machine two rooms and more from Flux
 * neither moves nor thinks (a corridor belongs to the room before its door,
 * as in `levelMesh.cellOwners`): from there it could not notice him, and one
 * that chased him gives up after DROWSE_AFTER. In view it stands and breathes.
 * Not stopped: bosses and mini-bosses, whatever a script moves, a strike, a
 * stun or a leap under way (it ends first), the machine he is locked on to,
 * one hit within FAR_HOT s (it fights back), one nearer than FAR_SEEN in view.
 */
export const STOP_ROOMS = 2
export const FAR_HOT = 6

export const mayStop = (e: Enemy, dist: number, locked: boolean): boolean =>
  (e.state === 'idle' || e.state === 'engage') && !locked
  && !(e.root.visible && dist < FAR_SEEN)
  && !e.boss && !e.challenge && !e.offstage && !e.sky && !e.buried && !e.pounce
  && !e.leap && !e.tug && !e.spot && !e.sinking
  && e.flash <= 0 && e.frozenT <= 0 && e.burnT <= 0 && !(e.hotT && e.hotT > 0)

/** One step of a stopped machine. */
export const stopStep = (e: Enemy, dt: number): void => {
  if (e.paceT) farEnd(e, dt)
  e.aiAcc = 0
  if (e.awake && !e.golem) {
    e.drowseT = (e.drowseT ?? 0) + dt
    if (e.drowseT >= DROWSE_AFTER && e.state === 'engage') doze(e)
  }
  e.px = e.x
  e.py = e.y
  e.pz = e.z
  e.mo.pyaw = e.yaw
  if (!e.root.visible) return
  e.anim += dt
  // Its legs come to rest; then only the breath is left.
  if (e.mo.walk > 0 || e.mo.speed > 0) stepMotion(e, dt)
  else e.mo.pstride = e.mo.stride
}

export const updateEnemy = (w: World, e: Enemy, dt: number): void => {
  e.px = e.x
  e.pz = e.z
  e.py = e.y
  e.mo.pyaw = e.yaw
  e.st += dt
  e.anim += dt
  e.flash = Math.max(0, e.flash - dt * 8)
  e.guardBreakT = Math.max(0, e.guardBreakT - dt)
  e.stunAge += dt
  e.stunImmune = Math.max(0, e.stunImmune - dt)
  if (e.hazardCd) e.hazardCd = Math.max(0, e.hazardCd - dt)
  // Its light (and a strike it called, which lands even after it falls)
  if (e.spot) spotTick(w, e, dt)

  // A leap between floors cut short (`sim/leap.ts`): it falls to what is under it
  const drops = !!e.leap && (e.state === 'dead' || e.state === 'stun') && dropFoe(w, e, dt)
  if (e.tug) stepTug(w, e, dt)
  if (e.state === 'dead') {
    e.deathT += dt
    if (e.iceFoe) iceIdle(w, e, dt)
    return
  }
  // A sky shoot's drone flies the ring (`sim/skyShoot.ts`), nothing else.
  if (e.sky) return
  // Asleep as a crate: no perception, no motion, nothing to animate
  if (e.dormant) {
    golemSleep(w, e)
    keepOffPlayer(w, e)
    return
  }

  const d = distToPlayer(w, e)
  const def = e.def
  if (e.golem) golemTick(w, e, dt, d)

  switch (e.state) {
    case 'idle': {
      // Idle bob / patrol-in-place; perception tick.
      // Within its aggro radius, or anywhere in its own room: it sees him, it comes.
      if (!e.hold && (d < def.aggro || (d < ROOM_REACH && inMyRoom(w, e))) && seesPlayer(w, e)) wake(w, e)
      break
    }
    case 'alert': {
      // A golem's alert is its unfold: it turns to look while it opens up
      faceTo(e, w.player.x, w.player.z, e.golem ? 3 : 7, dt)
      if (e.st > (e.golem ? GOLEM_UNFOLD : 0.45)) enterState(e, 'engage')
      break
    }
    case 'stun': {
      e.stunT -= dt
      if (e.iceFoe) iceIdle(w, e, dt)
      if (e.kind === 'heli' || e.kind === 'polar' || e.kind === 'puffer' || e.kind === 'hornet') e.y = Math.max(0.45, e.y - dt * 6)
      // A dazed Searchlight Drone sags, but stays over the cover
      else if (e.kind === 'spotter') e.y = Math.max(e.def.fly - 0.9, e.y - dt * 3)
      const falling = drops || (!e.leap && fallStunned(w, e, dt))
      if (e.stunT <= 0 && !falling) {
        e.cd = Math.max(e.cd, 0.6)
        enterState(e, 'engage')
      }
      break
    }
    default:
      runArchetype(w, e, dt, d)
  }

  if (e.state !== 'tele' && !shadeLeaping(e)) e.ring.visible = false
  // An idle machine that has not moved this step (most of a level's, waiting
  // in their rooms) is pushed off Flux only: the all-against-all spacing and
  // the wall check are for what moves (#perf-Analysis 2026-12-19: ~5 % of a
  // weak phone's main thread).
  if (e.state === 'idle' && e.x === e.px && e.z === e.pz) {
    keepOffPlayer(w, e)
    if (e.x !== e.px || e.z !== e.pz) {
      const [rx, rz] = resolveCircle(w.nav, e.x, e.z, e.def.radius)
      e.x = rx
      e.z = rz
    }
  } else if (!e.leap) separate(w, e)
  if (e.post && e.leash) {
    e.x = Math.max(e.leash[0], Math.min(e.leash[2], e.x))
    e.z = Math.max(e.leash[1], Math.min(e.leash[3], e.z))
  }
  stepMotion(e, dt)
  if (e.iceFoe) iceBody(e, dt)
}

/** The Mole Driller's lunge pose (`poseMole`'s `lunge`): -1 coiled … 0 rest
 *  … 1 stretched. The coil eases in (anticipation), the dash is a full
 *  stretch, the landing a squash that settles back to rest. */
const moleLungePose = (e: Enemy): number => {
  if (e.attack !== 'lunge') return 0
  if (e.state === 'tele') {
    const k = Math.min(1, e.st / e.teleDur)
    return -(1 - (1 - k) * (1 - k))
  }
  if (e.state === 'act') return 1
  if (e.state === 'recover') {
    const k = Math.min(1, e.st / MOLE_LUNGE_RECOVER)
    return -0.7 * (1 - k) * (1 - k)
  }
  return 0
}

// ─── Motion channels (models/motion.ts), one tick ─────────────────────────────

/** Below this share of top speed, a body is standing (separation jitter). */
const WALK_DEAD = 0.05

/** The legs a body walks on: a machine's by kind, a boss's by id (bosses
 *  carry kind 'brute' but have their own proportions; Dr. Vex hovers). */
const gaitOf = (e: Enemy): GaitSpec | undefined =>
  e.boss ? (e.bossId ? BOSS_GAIT[e.bossId] : undefined) : GAIT[e.kind]

/**
 * Advance the animation channels one tick. Runs at the END of `updateEnemy`
 * (and of `updateBoss`), after the AI moved and `separate` nudged the body, so
 * `walk` and `stride` are what the body actually covered this tick — a strafe
 * walks, a standing machine never does. Knockback lands later (combat), so a
 * hit never plays as walking.
 */
export const stepMotion = (e: Enemy, dt: number): void => {
  const m = e.mo
  const def = e.def
  const dx = e.x - e.px
  const dz = e.z - e.pz
  const ds = Math.hypot(dx, dz)
  const sy = Math.sin(e.yaw)
  const cy = Math.cos(e.yaw)
  const fd = dx * sy + dz * cy
  const sd = dx * cy - dz * sy
  const dyaw = angDiff(e.yaw, m.pyaw)
  const g = gaitOf(e)
  // Gait and wheel sizes are in rig units; the rig is drawn scaled (an elite
  // ×1.18, a Master ×1.35), so a metre on the floor is fewer rig units
  const scale = e.rig.root.scale.x
  // ── Locomotion, measured ──
  const spd = dt > 1e-6 ? ds / dt : 0
  // Turning on the spot shuffles the feet of a gaited kind (half weight)
  const turnSpd = g && dt > 1e-6 ? (0.5 * Math.abs(dyaw) * g.hipW * scale) / dt : 0
  const want = def.speed > 0 ? Math.max(0, Math.min(1, (Math.max(spd, turnSpd) / def.speed - WALK_DEAD) / (1 - WALK_DEAD))) : 0
  m.walk += (want - m.walk) * Math.min(1, dt * 8)
  if (want === 0 && m.walk < 1e-3) m.walk = 0
  e.walk = m.walk
  if (ds > 1e-5) {
    // (A boss turning round in his walk: barely moving, his legs do not flip
    // to the new way in a tick; they come round as he gets going)
    const k = Math.min(1, dt * 10) * (e.boss && def.speed > 0 ? Math.min(1, spd / (def.speed * 0.5)) : 1)
    m.fwd += (fd / ds - m.fwd) * k
    m.side += (sd / ds - m.side) * k
  }
  m.turn += ((dt > 1e-6 ? dyaw / dt : 0) - m.turn) * Math.min(1, dt * 6)
  // Stride phase from DISTANCE (+ the turn shuffle), never from the clock.
  // Integrated from the smoothed ground speed: the same total distance over
  // any walk (planted feet), but a single-tick burst — the AI hopping over
  // its range-band edge — cannot jump the legs.
  // The feet cover the translation or, turning on the spot, the arc their
  // stance sweeps — the larger, never the sum (a boss circling the player)
  const inst = dt > 1e-6 ? Math.max(ds, g ? Math.abs(dyaw) * g.hipW * scale : 0) / dt : 0
  m.speed += (inst - m.speed) * Math.min(1, dt * 20)
  if (inst === 0 && m.speed < 1e-3) m.speed = 0
  // A dash / charge (far past the walk): the legs fold still, not strobe
  const dash = def.speed > 0 && spd > def.speed * 1.8 ? 1 : 0
  m.dash += (dash - m.dash) * Math.min(1, dt * 15)
  m.pstride = m.stride
  if (g) {
    // The same swing the pose draws (models/gait.ts gaitLegs): shortened for
    // side-steps and while the smoothed direction turns round. Capped per
    // tick (≈5 steps a second) so nothing can outrun the frame rate.
    const mag = Math.hypot(m.fwd, m.side)
    const a = swingA(g, m.walk, mag > 1e-6 ? m.side / mag : 0) * Math.min(1, mag)
    m.stride += Math.min(0.55 * dt * 60, (TAU * m.speed * dt) / ((cycleLen(g, a) + (runLen(g) - cycleLen(g, a)) * m.run) * scale))
  }
  if (e.boss) stepBossMotion(e, dt)
  else stepMachineMotion(e, dt, ds, fd, sd, scale)
}

/**
 * A humanoid boss's channels. It is never "unaware" on screen (offstage until
 * its entrance, then always in the fight), so its calm is the stand in
 * `recover` after an attack, and that is the only place a taunt may start:
 * never in the entrance (the name card's pose), a telegraph or an attack —
 * leaving `recover`/`engage` cuts a taunt, and walking fades it. No glances
 * (a boss keeps its eyes on the player; the head leads its turns instead).
 */
const stepBossMotion = (e: Enemy, dt: number): void => {
  const m = e.mo
  const lens = e.bossId ? BOSS_FIDGET_LEN[e.bossId] : []
  const standing = e.state === 'recover' || (e.state === 'engage' && m.walk < 0.1)
  const calm = standing ? 1 : 0
  m.calm += (calm - m.calm) * Math.min(1, dt * (calm < m.calm ? 6 : 8))
  m.startle = 0
  m.look -= m.look * Math.min(1, dt * 2.5)
  if (e.state === 'recover' && e.st === 0 && m.fid === 0) {
    // A taunt after roughly half the attacks, once the strike has returned
    m.fidCd = lens.length && rand(m) < 0.6 ? 0.08 : 99
  }
  if (m.fid === 0) {
    if (e.state === 'recover' && lens.length) {
      m.fidCd -= dt
      if (m.fidCd <= 0) {
        m.fid = 1 + Math.min(lens.length - 1, Math.floor(rand(m) * lens.length))
        m.fidT = 0
        m.fidCd = 99
      }
    }
  } else {
    m.fidT += dt * m.tempo
    if (m.fidT >= lens[m.fid - 1]! || m.calm < 0.01 || (e.state !== 'recover' && e.state !== 'engage')) {
      m.fid = 0
      m.fidT = 0
    }
  }
  // Eased act weights (airborne, dizzy); the telegraph and strike weights are
  // exact functions of the state's clock (syncBossVisual → poseBoss)
  const air = e.state === 'act' && e.y > e.def.fly + 0.5 ? 1 : 0
  m.air += (air - m.air) * Math.min(1, dt * 5)
  const daze = e.state === 'stun' ? 1 : 0
  m.daze += (daze - m.daze) * Math.min(1, dt * 10)
}

/** A machine's kind-specific channels, its idle layer and attack channels. */
const stepMachineMotion = (e: Enemy, dt: number, ds: number, fd: number, sd: number, scale: number): void => {
  const m = e.mo
  if (e.kind === 'roller') {
    // The wheel steers into the travel (the driver keeps facing the player)
    // and rolls by distance; backing off, it rolls backward. Only a real
    // roll steers it: standing (a wind-up, the pack's spacing nudging it a
    // few mm a tick) the wheel holds straight under the body, else that
    // jitter's direction flipped the steer ±90° and the roll back and forth
    // every frame. Of the two ways to roll a line (forward, or backward with
    // the wheel turned round) it keeps the one nearer its present steer, so
    // a strafe straight across never flips between them either.
    let psi = 0
    let dir = 1
    const rolling = e.state !== 'tele' && dt > 1e-6 && ds / dt > e.def.speed * WALK_DEAD
    if (rolling) {
      psi = Math.atan2(sd, fd)
      const back = psi > 0 ? psi - Math.PI : psi + Math.PI
      if (Math.abs(back - m.heading) < Math.abs(psi - m.heading)) {
        psi = back
        dir = -1
      }
    }
    const head = rolling ? psi * Math.min(1, m.walk / 0.2) : 0
    m.heading += (head - m.heading) * Math.min(1, dt * 6)
    if (rolling) m.roll += (dir * ds) / (ROLLER_R * scale)
  } else if (e.kind === 'heli') {
    m.roll += dt * 14 * m.walk // the rotor spins up with airspeed
  } else if (e.kind === 'hopper') {
    // The engage hop arc (view-only), on the AI's own hop clock: it moves
    // only while b < 0.45, so the feet are off the floor for every metre.
    // Out of engage the clock reads "not hopping", so the next run of hops
    // restarts from the ground; a leap or stun mid-hop lands it eased.
    if (e.state !== 'engage') e.b = 1
    const want = e.state === 'engage' && e.b < 0.45 ? HOP_H * Math.sin((Math.PI * e.b) / 0.45) : 0
    m.hop = Math.abs(want - m.hop) < 0.05 ? want : m.hop + (want - m.hop) * Math.min(1, dt * 10)
    // Squash: the leap's take-off (act) and landing (recover) snap on
    // purpose; everything else follows its curve, eased where it jumps
    let sq = 0
    if (e.state === 'tele') sq = -Math.min(1, e.st / 0.3)
    else if (e.state === 'act') sq = 0.8
    else if (e.state === 'recover') sq = -0.6 * Math.max(0, 1 - e.st * 3)
    else if (e.state === 'engage' && e.b < 1) sq = hopSquash(e.b)
    m.squash = e.state === 'act' || e.state === 'recover' || Math.abs(sq - m.squash) < 0.08
      ? sq
      : m.squash + (sq - m.squash) * Math.min(1, dt * 12)
  }
  // ── Idle ──
  const calm = e.state === 'idle' ? 1 : 0
  m.calm += (calm - m.calm) * Math.min(1, dt * (calm < m.calm ? 5 : 0.7))
  m.startle = e.state === 'alert' ? Math.sin(Math.PI * Math.min(1, Math.max(0, e.st) / 0.3)) : 0
  m.lookT -= dt
  if (m.lookT <= 0) {
    m.lookTo = rand(m) * 2 - 1
    m.lookT = 1.8 + rand(m) * 3.2
  }
  m.look += ((m.calm > 0.5 ? m.lookTo : 0) - m.look) * Math.min(1, dt * 2.5)
  const lens = FIDGET_LEN[e.kind]
  if (m.fid === 0) {
    if (m.calm > 0.95 && m.walk < 0.05) {
      m.fidCd -= dt
      if (m.fidCd <= 0) {
        m.fid = 1 + Math.min(lens.length - 1, Math.floor(rand(m) * lens.length))
        m.fidT = 0
      }
    }
  } else {
    // The envelope ends every fidget at exactly zero; woken, calm fades it out
    m.fidT += dt * m.tempo
    if (m.fidT >= lens[m.fid - 1]! || m.calm < 0.01) {
      m.fid = 0
      m.fidT = 0
      m.fidCd = 2.5 + rand(m) * 4.5
    }
  }
  // ── Attack channels: strikes follow their target, returns are eased ──
  if (e.kind === 'heli') {
    const want = e.state === 'act' ? 0.45 : e.state === 'tele' ? -0.25 : 0.08 + 0.3 * m.fwd * m.walk
    m.tilt += (want - m.tilt) * Math.min(1, dt * 12)
  } else if (e.kind === 'roller') {
    const want = e.state === 'act' ? 1 : e.state === 'tele' ? -0.5 : 0.2 + 0.25 * m.fwd * m.walk
    m.tilt += (want - m.tilt) * Math.min(1, dt * 10)
  } else if (e.kind === 'golem') {
    stepGolemMotion(e, dt)
  } else if (e.kind === 'brute') {
    let wantL = 0
    let wantR = 0
    let wantS = 0
    const striking = e.state === 'tele' || e.state === 'act'
    if (striking && e.attack === 'combo') {
      // Wind-up exactly as before; the throw now starts FROM the wind-up
      // (it used to restart at 0: a one-frame jump) and reaches it in 0.08 s
      const k = e.state === 'tele' ? -Math.min(1, e.st / e.teleDur) : -1 + 2 * Math.min(1, e.st / 0.08)
      if (e.step === 0) wantR = k
      else wantL = k
    } else if (striking && (e.attack === 'slam' || e.attack === 'stomp')) {
      wantS = e.state === 'tele' ? -0.4 * Math.min(1, e.st / e.teleDur) : -0.4 + 1.4 * Math.min(1, e.st / 0.1)
    } else if (striking && e.attack === 'rush') {
      // Both fists drawn back for the wind-up, thrown forward for the charge.
      const k = e.state === 'tele' ? -0.8 * Math.min(1, e.st / e.teleDur) : 0.7
      wantL = k
      wantR = k
    } else if (striking && (e.attack === 'volley' || e.attack === 'scrapToss')) {
      // The cannon arm raised to aim, kicking back with each fan.
      wantR = e.state === 'tele' ? 0.55 * Math.min(1, e.st / 0.25) : 0.55 - 0.35 * Math.max(0, 1 - ((e.st % 0.35) / 0.12))
    }
    // Returns: ≈0.4 s for a fist, ≈0.45 s for the slam (≤ 0.25 rad per tick)
    const back = Math.min(1, dt * 6)
    m.armL = wantL !== 0 ? wantL : m.armL * (1 - back)
    m.armR = wantR !== 0 ? wantR : m.armR * (1 - back)
    m.slam = wantS !== 0 ? wantS : m.slam * (1 - Math.min(1, dt * 5))
  }
}

/**
 * The crate golem's channels. The throw's wind-up follows the telegraph
 * clock (the hand up over the lid and into the crate), the release is a
 * strike (0.1 s), the return eases — and the path's blend (`armL`) stays full
 * through tele and act, so the release whips on over the top instead of
 * swinging back through the rest pose. The lob heaves the boulder up the
 * front across the red wind-up and brings it down the front at the release.
 * The rock and the boulder show only while held; the hop leans into its side.
 */
const stepGolemMotion = (e: Enemy, dt: number): void => {
  const m = e.mo
  const g = e.golem!
  const back = Math.min(1, dt * 6)
  if (e.attack === 'throw' && e.state === 'tele') {
    m.armL = 1
    m.armR = -Math.min(1, e.st / (e.teleDur * 0.8))
  } else if (e.attack === 'throw' && e.state === 'act') {
    m.armL = 1
    m.armR = Math.max(0.01, Math.min(1, e.st / 0.1))
  } else {
    m.armL -= m.armL * back
    if (m.armL < 1e-3) {
      m.armL = 0
      m.armR = 0
    }
  }
  if (e.attack === 'lob' && e.state === 'tele') m.slam = Math.min(1, e.st / (e.teleDur * 0.85))
  else if (e.attack === 'lob' && e.state === 'act') m.slam = 1 - 0.65 * Math.min(1, e.st / 0.12)
  else m.slam -= m.slam * back
  m.grip = e.state === 'tele' && e.attack === 'throw' && m.armR < -0.5 ? Math.min(1, m.grip + dt * 10) : 0
  m.boulder = e.state === 'tele' && e.attack === 'lob' ? Math.min(1, m.boulder + dt * 4) : 0
  const hop = e.state === 'act' && e.attack === 'dodge' ? g.hopSide * Math.sin(Math.PI * Math.min(1, e.st / GOLEM_DODGE_T)) : 0
  m.tilt += (hop - m.tilt) * Math.min(1, dt * 20)
  m.brace += ((g.aimT > 0.15 ? 1 : 0) - m.brace) * Math.min(1, dt * 6)
}

/**
 * ─── The ranged fallback ─────────────────────────────────────────────────────
 *
 * A melee machine that cannot reach Flux — he stands on another ledge, it is
 * leashed to its platform, a gap is between them — used to pace at the edge
 * while he shot it at leisure. Now, after FAR_AFTER seconds engaged, in
 * sight and farther than FAR_MIN without getting closer, it lobs a scrap
 * shell at where he stands: telegraphed (its red ring, then the red landing
 * marker), not blockable (a lobbed shell never is, `shotBlockable`: step
 * out of the marker), weaker than its melee, and a charged shot can still
 * interrupt the wind-up — within the stun chain's limits (`tryStun`).
 */
const FALLBACK_KINDS: ReadonlySet<string> = new Set(['hopper', 'roller', 'brute'])
const FAR_MIN = 6
const FAR_AFTER = 2
/** Closing in by this much (m) per FAR_CHECK (s) counts as progress. */
const FAR_PROGRESS = 0.6
const FAR_CHECK = 1.5
const FALLBACK_TELE = 0.9
const FALLBACK_FLIGHT = 1.15
const FALLBACK_DMG = 0.6

/** The fallback's own beats; true when it took this step. */
const fallbackTick = (w: World, e: Enemy, dt: number, d: number): boolean => {
  if (!FALLBACK_KINDS.has(e.kind) || e.boss || e.golem || e.pounce) return false
  const px = w.player.x
  const pz = w.player.z
  if (e.attack === 'lobFallback') {
    if (e.state === 'tele') {
      faceTo(e, px, pz, 8, dt)
      if (e.st >= e.teleDur) {
        const at = aimAt(w, e, FALLBACK_FLIGHT)
        w.lobShell(e, at.x, at.z, FALLBACK_FLIGHT, Math.max(1, Math.round(e.dmg * FALLBACK_DMG)))
        w.sfx('lob', e.x, e.z)
        enterState(e, 'recover')
      }
      return true
    }
    if (e.state === 'recover') {
      if (e.st > 0.7) {
        e.attack = ''
        e.cd = e.def.cooldown * 1.5
        enterState(e, 'engage')
      }
      return true
    }
  }
  if (e.state !== 'engage') {
    e.farT = 0
    return false
  }
  // Getting closer? Checked every FAR_CHECK against where it stood.
  e.farCheck = (e.farCheck ?? 0) + dt
  if (e.farCheck >= FAR_CHECK) {
    const moved = Math.hypot((e.farX ?? e.x) - px, (e.farZ ?? e.z) - pz) - d
    if (moved > FAR_PROGRESS) e.farT = 0
    e.farCheck = 0
    e.farX = e.x
    e.farZ = e.z
  }
  const high = Math.abs((w.player.y ?? 0) - (e.floor ?? 0)) > 1.2
  if (d > FAR_MIN && seesPlayer(w, e)) e.farT = (e.farT ?? 0) + dt * (high ? 1.6 : 1)
  else e.farT = 0
  if ((e.farT ?? 0) >= FAR_AFTER && e.cd <= 0) {
    e.farT = 0
    startTele(e, 'lobFallback', FALLBACK_TELE, true)
    return true
  }
  return false
}

/** The Warden's crawlers still on their legs. */
const broodUp = (e: Enemy): number => (e.brood ?? []).reduce((n, o) => n + (o.state !== 'dead' ? 1 : 0), 0)
const mayHatch = (w: World, e: Enemy): boolean =>
  !!w.addEnemy && broodUp(e) < WARDEN_ALIVE && (e.hatched ?? 0) < WARDEN_MITES &&
  w.enemies.reduce((n, o) => n + (o.kind === 'mite' && o.state !== 'dead' ? 1 : 0), 0) < MITES_MAX

/** It keeps to its own room and is no target outside it (the Store room's
 *  drones). A Warden's crawler holds no door either, but goes after Flux. */
export const keepsHome = (e: Pick<Enemy, 'optional' | 'kind'>): boolean => !!e.optional && e.kind !== 'mite' && e.kind !== 'miniboss'

/** One crawler out of the shell on its back, over its `side`, down ahead of it. */
const hatch = (w: World, e: Enemy, side: 1 | -1): void => {
  const [s, c] = [Math.sin(e.yaw), Math.cos(e.yaw)]
  const [x, z] = [e.x - s * 0.35, e.z - c * 0.35]
  const o = createEnemy('mite', e.level, x, z, e.room, { element: e.element })
  // (Where the floor is: never over an edge or into a wall)
  moveCircle(w.nav, e.x, e.z, c * side * 1.35 + s * 0.7, -s * side * 1.35 + c * 0.7, o.def.radius, _out)
  o.floor = e.floor
  o.leash = e.leash
  o.roam = e.roam
  // It holds no door and pays nothing
  o.optional = true
  o.rebuilt = true
  o.awake = true
  o.yaw = Math.atan2(_out[0] - x, _out[1] - z)
  o.hopY = 1.15
  o.y = o.py = 1.15
  o.sx = x
  o.sz = z
  o.tx = _out[0]
  o.tz = _out[1]
  o.attack = 'hop'
  enterState(o, 'act')
  ;(e.brood ??= []).push(o)
  e.hatched = (e.hatched ?? 0) + 1
  w.addEnemy!(o)
  w.fx.sparks(x, 1.4, z, '#ff5a4a', 8, 3.5, 0.13)
  w.sfx('droneArrive', e.x, e.z)
}

const runArchetype = (w: World, e: Enemy, dt: number, d: number): void => {
  if (e.iceFoe) {
    iceFight(w, e, dt)
    return
  }
  if (fallbackTick(w, e, dt, d)) return
  const def = e.def
  const px = w.player.x
  const pz = w.player.z
  // Flux in a Searchlight Drone's light: the rest of its room comes sooner
  if (e.state === 'engage') e.cd -= e.kind !== 'spotter' && spotlit(w, e) ? dt * SPOT_RUSH : dt
  const canAttack = e.state === 'engage' && e.cd <= 0 && seesPlayer(w, e)
  const cooldown = () => def.cooldown * (0.7 + Math.random() * 0.6)

  switch (e.kind) {
    // ── Hardhat: hide, peek, spread, hide ────────────────────────────────
    case 'hardhat': {
      if (e.state === 'engage') {
        e.guard = Math.min(1, e.guard + dt * 5)
        faceTo(e, px, pz, 3, dt)
        if (d > 7) seek(w, e, px, pz, def.speed, dt)
        if (canAttack && inReach(w, e, d, 13)) startTele(e, 'spread', def.tele + 0.2, false)
      } else if (e.state === 'tele') {
        e.guard = Math.max(0, 1 - e.st / 0.22)
        faceTo(e, px, pz, 8, dt)
        if (e.st >= e.teleDur) {
          // Only at a Flux it still sees: one who stepped behind cover during
          // the wind-up is not hit through the wall (playtest 2026-10-06).
          if (seesPlayer(w, e)) {
            const ang = aimYaw(w, e, 10)
            for (const off of [-0.26, 0, 0.26]) {
              const a = ang + off
              w.fireEnemyShot(e, e.x + Math.sin(a) * 0.35, 0.42, e.z + Math.cos(a) * 0.35, Math.sin(a), 0.03, Math.cos(a), 10, e.dmg)
            }
            w.sfx('enemyShot', e.x, e.z)
          }
          enterState(e, 'recover')
        }
      } else if (e.state === 'recover') {
        e.guard = e.st < 0.75 ? 0 : Math.min(1, (e.st - 0.75) / 0.2)
        if (e.st > 0.95) {
          e.cd = cooldown()
          enterState(e, 'engage')
        }
      }
      break
    }

    // ── Shield trooper: guard, lower shield, 3-round burst ───────────────
    case 'trooper': {
      if (e.state === 'engage') {
        e.guard = Math.min(1, e.guard + dt * 4)
        e.aim = Math.max(0, e.aim - dt * 4)
        faceTo(e, px, pz, 5, dt)
        keepRange(w, e, dt, 0.7)
        if (canAttack && inReach(w, e, d, 16)) startTele(e, 'burst', def.tele, false)
      } else if (e.state === 'tele') {
        e.guard = Math.max(0, e.guard - dt * 5)
        e.aim = Math.min(1, e.aim + dt * 5)
        faceTo(e, px, pz, 8, dt)
        if (e.st >= e.teleDur) {
          e.step = 0
          enterState(e, 'act')
        }
      } else if (e.state === 'act') {
        const due = e.step * 0.16
        if (e.step < 3 && e.st >= due) {
          const a = aimYaw(w, e, 12.5, e.x, e.z, true) + (Math.random() - 0.5) * 0.06
          const ox = e.x + Math.sin(e.yaw) * 0.3 + Math.cos(e.yaw) * 0.32
          const oz = e.z + Math.cos(e.yaw) * 0.3 - Math.sin(e.yaw) * 0.32
          const dy = (1.1 - 1.08) / Math.max(1, d)
          w.fireEnemyShot(e, ox, 1.08, oz, Math.sin(a), dy, Math.cos(a), 12.5, e.dmg)
          w.sfx('enemyShot', e.x, e.z)
          noteShot(e.mo, e.anim)
          e.step++
        }
        if (e.st > 0.55) enterState(e, 'recover')
      } else if (e.state === 'recover') {
        e.aim = Math.max(0, e.aim - dt * 3)
        e.guard = Math.min(1, e.guard + dt * 3)
        if (e.st > 0.45) {
          e.cd = cooldown()
          enterState(e, 'engage')
        }
      }
      break
    }

    // ── Bulwark: the Trooper's guard and range, ONE shot an attack; its
    //    shield parries his shots back (`bulwarkParries`, in combat) ──
    case 'bulwark': {
      e.parryAnim = Math.max(0, (e.parryAnim ?? 0) - dt)
      if (e.state === 'engage') {
        e.guard = Math.min(1, e.guard + dt * 4)
        e.aim = Math.max(0, e.aim - dt * 4)
        faceTo(e, px, pz, 5, dt)
        keepRange(w, e, dt, 0.5)
        if (canAttack && inReach(w, e, d, 16)) startTele(e, 'shot', def.tele, false)
      } else if (e.state === 'tele') {
        // The gun comes up; the shield stays (half lowered) in front.
        e.guard = Math.max(0.6, e.guard - dt * 2)
        e.aim = Math.min(1, e.aim + dt * 5)
        faceTo(e, px, pz, 8, dt)
        if (e.st >= e.teleDur) {
          if (seesPlayer(w, e)) {
            const a = aimYaw(w, e, 13)
            const ox = e.x + Math.sin(e.yaw) * 0.3 + Math.cos(e.yaw) * 0.32
            const oz = e.z + Math.cos(e.yaw) * 0.3 - Math.sin(e.yaw) * 0.32
            w.fireEnemyShot(e, ox, 1.08, oz, Math.sin(a), 0, Math.cos(a), 13, e.dmg)
            w.sfx('enemyShot', e.x, e.z)
            noteShot(e.mo, e.anim)
          }
          enterState(e, 'act')
        }
      } else if (e.state === 'act') {
        // The shot's kick: the one moment its shield is not up to parry.
        if (e.st > 0.3) enterState(e, 'recover')
      } else if (e.state === 'recover') {
        e.aim = Math.max(0, e.aim - dt * 3)
        e.guard = Math.min(1, e.guard + dt * 3)
        if (e.st > 0.4) {
          e.cd = cooldown()
          enterState(e, 'engage')
        }
      }
      break
    }

    // ── The Voltling: an orb of lightning from a distance, then teleports ──
    case 'voltling':
      stepVoltling(w, e, dt, d, px, pz, canAttack, cooldown)
      break

    // ── Shade: runs in, LEAPS at Flux from range, then two saber slashes;
    //    a perfect block parries a slash and stuns it (`Mission.hitPlayer`) ──
    // ── The Scrapling: hops out of the Scrapper, runs in, swings its hammer ──
    case 'scrapling': {
      if (e.state === 'act' && e.attack === 'hop') {
        const k = Math.min(1, e.st / SCRAPLING_HOP_T)
        leapTo(w, e, e.sx + (e.tx - e.sx) * k - e.x, e.sz + (e.tz - e.sz) * k - e.z)
        // From the Scrapper's chest (its start height) down in an arc.
        e.y = (1 - k) * (e.hopY ?? 0) + Math.sin(k * Math.PI) * SCRAPLING_HOP_H
        faceTo(e, px, pz, 6, dt)
        if (k >= 1) {
          e.y = 0
          w.fx.sparks(e.x, 0.12, e.z, '#ffc21a', 6, 3, 0.14)
          w.sfx('deckLand', e.x, e.z)
          e.cd = Math.max(e.cd, 0.35)
          enterState(e, 'engage')
        }
        break
      }
      if (e.state === 'engage') {
        faceTo(e, px, pz, 8, dt)
        if (d > SCRAPLING_REACH * 0.8) seek(w, e, px, pz, def.speed, dt)
        if (canAttack && d < SCRAPLING_REACH + 0.35) startTele(e, 'swing', def.tele, false)
      } else if (e.state === 'tele') {
        faceTo(e, px, pz, 9, dt)
        if (d > SCRAPLING_REACH * 0.7) seek(w, e, px, pz, def.speed * 0.6, dt)
        if (e.st >= e.teleDur) {
          e.hitPlayer = false
          enterState(e, 'act')
          w.sfx('bladeWhoosh', e.x, e.z)
        }
      } else if (e.state === 'act') {
        faceTo(e, px, pz, 4, dt)
        if (!e.hitPlayer && e.st >= SCRAPLING_HIT) {
          e.hitPlayer = true
          const off = Math.abs(angDiff(Math.atan2(px - e.x, pz - e.z), e.yaw))
          if (d < SCRAPLING_REACH + PLAYER_R && off < 1.2) {
            const r = w.hitPlayer(e, e.dmg, { blockable: true, fromX: e.x, fromZ: e.z, kind: 'melee' })
            if (r === 'parry') break
          }
        }
        if (e.st >= SCRAPLING_SWING) enterState(e, 'recover')
      } else if (e.state === 'recover') {
        if (e.st > SCRAPLING_RECOVER) {
          e.cd = cooldown()
          enterState(e, 'engage')
        }
      }
      break
    }

    case 'shade': {
      const s = e.shade!
      s.leapCd = Math.max(0, s.leapCd - dt)
      s.squash = Math.max(0, s.squash - dt * 3.2)
      if (e.state === 'engage') {
        faceTo(e, px, pz, 7, dt)
        if (d > SHADE_REACH * 0.8) seek(w, e, px, pz, def.speed, dt)
        if (s.leapCd <= 0 && s.dash && d > SHADE_DASH_MIN && d < SHADE_DASH_MAX && seesPlayer(w, e) && Math.abs((w.player.y ?? 0) - groundAt(w.map, e.x, e.z)) < STEP_UP && shadeDash(w, e, d)) {
          s.dash = false
          s.leapCd = SHADE_LEAP_CD * rest(e)
        } else if (s.leapCd <= 0 && d > SHADE_LEAP_MIN && d < SHADE_LEAP_MAX && seesPlayer(w, e)) {
          const to = aimAt(w, e, SHADE_CROUCH + shadeAir(d))
          const l = Math.hypot(to.x - e.x, to.z - e.z) || 1
          const at = hopperLanding(w, e, to.x - (to.x - e.x) / l * SHADE_LAND_SHORT, to.z - (to.z - e.z) / l * SHADE_LAND_SHORT, _land)
          if (at) {
            e.tx = at[0]
            e.tz = at[1]
            e.sx = e.x
            e.sz = e.z
            e.attack = 'leap'
            // The ring's clock: crouch and flight, closing on the landing.
            e.teleDur = SHADE_CROUCH + shadeAir(Math.hypot(e.tx - e.sx, e.tz - e.sz))
            e.teleRed = false
            e.hitPlayer = false
            w.sfx('alert', e.x, e.z)
            s.leapCd = SHADE_LEAP_CD * rest(e)
            s.dash = true
            enterState(e, 'act')
          } else s.leapCd = 0.5
        } else if (canAttack && d < SHADE_REACH + 0.5) {
          s.combo = 0
          startTele(e, 'slash', def.tele, false)
          w.sfx('alert', e.x, e.z)
        }
      } else if (e.state === 'tele' && e.attack === 'dash') {
        faceTo(e, e.x + e.tx, e.z + e.tz, 12, dt)
        if (e.st >= e.teleDur) {
          e.hitPlayer = false
          e.yaw = Math.atan2(e.tx, e.tz)
          enterState(e, 'act')
          w.sfx('dash', e.x, e.z)
          w.sfx('bladeWhoosh', e.x, e.z)
        }
      } else if (e.state === 'act' && e.attack === 'dash') {
        // Down the lane, blade first: whoever stands in it is run through.
        // (Its way goes by its clock, through him if need be: frozen, that runs slower.)
        e.st -= dt * (1 - chill(e))
        const ran = Math.min(s.run ?? 0, e.st * SHADE_DASH_SPEED)
        const got = leapTo(w, e, e.sx + e.tx * ran - e.x, e.sz + e.tz * ran - e.z)
        w.fx.sparks(e.x - e.tx * 0.4, 0.5, e.z - e.tz * 0.4, '#ff5a66', 2, 2, 0.12)
        if (!e.hitPlayer) {
          const rx = px - e.x
          const rz = pz - e.z
          const along = rx * e.tx + rz * e.tz
          const off = Math.abs(rx * e.tz - rz * e.tx)
          if (along > -0.3 && along < SHADE_DASH_TIP + PLAYER_R && off < SHADE_DASH_HALF + PLAYER_R * 0.6) {
            e.hitPlayer = true
            const r = w.hitPlayer(e, e.dmg, { blockable: true, fromX: e.x, fromZ: e.z, kind: 'melee' })
            // Parried: the shield's own answer has stunned it.
            if (r === 'parry') break
          }
        }
        if (ran >= (s.run ?? 0) || got < 0.2) {
          s.squash = 0.5
          enterState(e, 'recover')
        }
      } else if (e.state === 'tele') {
        faceTo(e, px, pz, 9, dt)
        if (d > SHADE_REACH * 0.7) seek(w, e, px, pz, def.speed * 0.8, dt)
        if (e.st >= e.teleDur) {
          e.hitPlayer = false
          enterState(e, 'act')
          w.sfx('bladeWhoosh', e.x, e.z)
        }
      } else if (e.state === 'act' && e.attack === 'leap') {
        // A squashy crouch, then the arc (never through a wall: `step`).
        if (e.st < SHADE_CROUCH) {
          faceTo(e, e.tx, e.tz, 10, dt)
          if (e.st + dt >= SHADE_CROUCH) w.sfx('jump', e.x, e.z)
          break
        }
        const k = Math.min(1, (e.st - SHADE_CROUCH) / (e.teleDur - SHADE_CROUCH))
        // After him in the air, until just before it lands.
        if (e.teleDur - e.st > SHADE_LAND_LOCK) {
          const to = aimAt(w, e, e.teleDur - e.st, true)
          const lx = to.x - e.sx
          const lz = to.z - e.sz
          const l = Math.hypot(lx, lz) || 1
          const f = Math.max(0, l - SHADE_LAND_SHORT) / l
          const o = groundAt(w.map, e.sx, e.sz)
          const nx = e.sx + lx * f
          const nz = e.sz + lz * f
          if (l < SHADE_LEAP_MAX + 4 && !isSolidAt(w.nav, nx, nz) && hasLineOfSight(w.nav, e.x, e.z, nx, nz) && Math.abs(groundAt(w.map, nx, nz) - o) <= STEP_UP) {
            e.tx = nx
            e.tz = nz
          }
        }
        const dist = Math.hypot(e.tx - e.sx, e.tz - e.sz)
        leapTo(w, e, e.sx + (e.tx - e.sx) * k - e.x, e.sz + (e.tz - e.sz) * k - e.z)
        e.y = Math.sin(k * Math.PI) * Math.min(SHADE_LEAP_TOP, SHADE_LEAP_H + dist * 0.05)
        faceTo(e, px, pz, 6, dt)
        if (k >= 1) {
          e.y = 0
          s.squash = 1
          w.fx.sparks(e.x, 0.15, e.z, '#ff8a90', 8, 4, 0.18)
          w.sfx('deckLand', e.x, e.z)
          w.sfx('bladeWhoosh', e.x, e.z)
          if (Math.hypot(px - e.x, pz - e.z) < SHADE_LAND_REACH + PLAYER_R) {
            const r = w.hitPlayer(e, e.dmg * SHADE_LAND_DMG, { blockable: true, light: true, fromX: e.x, fromZ: e.z, kind: 'melee' })
            // Parried: the shield's own answer has stunned it.
            if (r === 'parry') break
          }
          e.cd = Math.min(e.cd, 0.12)
          enterState(e, 'recover')
        }
      } else if (e.state === 'act') {
        faceTo(e, px, pz, 4, dt)
        if (!e.hitPlayer && e.st >= SHADE_SLASH_HIT) {
          e.hitPlayer = true
          const off = Math.abs(angDiff(Math.atan2(px - e.x, pz - e.z), e.yaw))
          if (d < SHADE_REACH + PLAYER_R && off < 1.3) {
            const r = w.hitPlayer(e, e.dmg, { blockable: true, fromX: e.x, fromZ: e.z, kind: 'melee' })
            // Parried: the shield's own answer has stunned it.
            if (r === 'parry') break
          }
        }
        if (e.st >= SHADE_SLASH_T) {
          s.combo++
          if (s.combo < SHADE_COMBO && d < SHADE_REACH + 0.8) startTele(e, 'slash', SHADE_TELE2, false)
          else enterState(e, 'recover')
        }
      } else if (e.state === 'recover') {
        // Up from a landing it goes on to its slashes (`cd` set there).
        const landed = e.attack === 'leap'
        if (e.st > (landed ? SHADE_LAND_RECOVER : e.attack === 'dash' ? SHADE_DASH_RECOVER : SHADE_RECOVER)) {
          if (!landed) e.cd = cooldown()
          enterState(e, 'engage')
        }
      }
      break
    }

    // ── Rotor drone: orbit, rise, swoop (parryable melee) ────────────────
    case 'heli': {
      const baseY = def.fly + Math.sin(e.anim * 2.2) * 0.12
      if (e.burst) {
        stepBurstDrone(w, e, dt, d, px, pz, baseY, canAttack, cooldown)
        break
      }
      if (e.sentry) {
        stepSentry(w, e, dt, d, px, pz, baseY, canAttack)
        break
      }
      if (e.repair) {
        stepRepairDrone(w, e, dt, d, px, pz, baseY)
        break
      }
      if (e.state === 'engage') {
        e.y += (baseY - e.y) * Math.min(1, dt * 3)
        faceTo(e, px, pz, 5, dt)
        // Orbit at the preferred band
        e.a += dt * 0.6 * (e.id % 2 ? 1 : -1)
        const r = (def.range[0] + def.range[1]) / 2
        const ox = px + Math.cos(e.a) * r
        const oz = pz + Math.sin(e.a) * r
        seek(w, e, ox, oz, def.speed * 0.8, dt)
        if (canAttack && d < 11 && !e.harmless) startTele(e, 'swoop', def.tele, false)
      } else if (e.state === 'tele') {
        aimSwoop(w, e, d, SWOOP_T, e.st / e.teleDur)
        e.y += (def.fly + 0.7 - e.y) * Math.min(1, dt * 4)
        faceTo(e, px, pz, 8, dt)
        if (e.st >= e.teleDur) {
          e.tx = px
          e.tz = pz
          e.hitPlayer = false
          enterState(e, 'act')
        }
      } else if (e.state === 'act') {
        // Dive at the player's head height
        const dx = w.player.x - e.x
        const dz = w.player.z - e.z
        const dd = Math.hypot(dx, dz)
        const sp = SWOOP_V
        aimSwoop(w, e, dd, SWOOP_T - e.st, 1)
        if (dd > 0.05) step(w, e, (dx / dd) * sp * dt, (dz / dd) * sp * dt)
        e.y += (1.25 - e.y) * Math.min(1, dt * 7)
        if (!e.hitPlayer && dd < SWOOP_HIT + PLAYER_R) {
          e.hitPlayer = true
          const r = w.hitPlayer(e, e.dmg, { blockable: true, fromX: e.x, fromZ: e.z, kind: 'melee' })
          if (r === 'parry') {
            e.stunT = 2.2
            enterState(e, 'stun')
            break
          }
          enterState(e, 'recover')
        } else if (e.st > SWOOP_T) {
          enterState(e, 'recover')
        }
      } else if (e.state === 'recover') {
        // Pull back out and up
        const dx = e.x - px
        const dz = e.z - pz
        const dd = Math.hypot(dx, dz) || 1
        step(w, e, (dx / dd) * 5 * dt, (dz / dd) * 5 * dt)
        e.y += (baseY - e.y) * Math.min(1, dt * 3)
        if (e.st > 0.8) {
          e.cd = cooldown()
          enterState(e, 'engage')
        }
      }
      break
    }

    // ── Stomper: hop closer, crouch (red), leap, shockwave ───────────────
    case 'hopper': {
      // Waiting to pounce (the slide lesson): it only watches him.
      if (e.state === 'engage' && e.pounce) {
        faceTo(e, px, pz, 4, dt)
        e.b = 1
      } else if (e.state === 'engage') {
        faceTo(e, px, pz, 4, dt)
        // Small hops toward the player on a rhythm. `e.b` is the hop clock
        // (airborne while < 0.45) and 1 while not hopping; a new run of hops
        // starts its clock from the ground, so the view's hop arc never
        // begins in mid-air after a leap or a pause.
        if (d > 3.5 && e.b >= 1) e.a = 0
        e.a += dt
        if (d > 3.5) {
          const phase = (e.a % 0.95) / 0.95
          if (phase < 0.45) seek(w, e, px, pz, def.speed * 2.2, dt)
          e.b = phase
        } else e.b = 1
        if (canAttack && d < HOPPER_LEAP_R) {
          // Where it will land: Flux's spot, as far as the leap reaches and
          // the room lets it (never through a wall, off a ledge or into a pit)
          const to = aimAt(w, e, def.tele + hopperWindup(d) + hopperLeapTime(d))
          const at = hopperLanding(w, e, to.x, to.z, _land)
          if (at) {
            e.tx = at[0]
            e.tz = at[1]
            const dist = Math.hypot(e.tx - e.x, e.tz - e.z)
            const tele = def.tele + hopperWindup(dist)
            startTele(e, 'leap', tele, true)
            w.markers.spawn(e.tx, e.tz, HOPPER_LEAP_RING, tele + hopperLeapTime(dist), e)
          } else e.cd = 0.5 // boxed in: look again shortly
        }
      } else if (e.state === 'tele') {
        faceTo(e, e.tx, e.tz, 6, dt)
        if (e.st >= e.teleDur) {
          e.sx = e.x
          e.sz = e.z
          enterState(e, 'act')
          w.sfx('jump', e.x, e.z)
        }
      } else if (e.state === 'act') {
        const dist = Math.hypot(e.tx - e.sx, e.tz - e.sz)
        const dur = hopperLeapTime(dist)
        const k = Math.min(1, e.st / dur)
        const nx = e.sx + (e.tx - e.sx) * k
        const nz = e.sz + (e.tz - e.sz) * k
        leapTo(w, e, nx - e.x, nz - e.z)
        e.y = Math.sin(k * Math.PI) * (e.leapApex ?? hopperLeapApex(dist))
        if (k >= 1) {
          e.y = 0
          e.leapApex = undefined
          w.shocks.spawn(e.x, 0.05, e.z, HOPPER_LEAP_RING + 0.2, '#ff5a3a', 0.45)
          w.fx.sparks(e.x, 0.3, e.z, '#ffd9a0', 18, 7, 0.22)
          w.shake(0.45)
          w.sfx('stomp', e.x, e.z)
          if (Math.hypot(w.player.x - e.x, w.player.z - e.z) < HOPPER_LEAP_RING + PLAYER_R) {
            w.hitPlayer(e, Math.round(e.dmg * 1.3), { blockable: false, fromX: e.x, fromZ: e.z, kind: 'aoe' })
          }
          enterState(e, 'recover')
        }
      } else if (e.state === 'recover') {
        if (e.st > hopperRecover(Math.hypot(e.tx - e.sx, e.tz - e.sz))) {
          e.cd = cooldown()
          enterState(e, 'engage')
        }
      }
      break
    }

    // ── Gear roller: rev (red), charge in a line, dizzy on a wall; up close
    // a LUNGE (red): a short back-rev, then a hop-launched burst at Flux ──
    case 'roller': {
      // Knocked out of a lunge mid-hop (a stun, a parry): back onto the floor
      if (e.state !== 'act' && e.y > 0) e.y = Math.max(0, e.y - dt * 4)
      if (e.state === 'engage') {
        faceTo(e, px, pz, 3.5, dt)
        keepRange(w, e, dt, 0.4)
        // On its post it does not charge out through the doorway.
        if (e.post && !inMyRoom(w, e)) break
        if (canAttack && d > ROLLER_LUNGE_MIN && d < ROLLER_LUNGE_MAX && Math.random() < 0.55) {
          startTele(e, 'lunge', ROLLER_LUNGE_TELE, true)
        } else if (canAttack && d < 14 && d > 3) startTele(e, 'charge', def.tele, true)
      } else if (e.state === 'tele') {
        faceTo(e, px, pz, 6, dt)
        const k = Math.min(1, e.st / e.teleDur)
        // The charge revs up smoothly; the lunge rocks back on a slow back-rev
        e.a += e.attack === 'lunge' ? -dt * 3 : dt * 30 * k
        const yaw = aimYaw(w, e, e.attack === 'lunge' ? ROLLER_LUNGE_SPEED * 0.75 : ROLLER_CHARGE_V, e.x, e.z, true)
        if (e.attack === 'lunge') aimRush(w, e, yaw, ROLLER_LUNGE_RUN, def.radius + 0.2, k)
        else aimRush(w, e, yaw, ROLLER_CHARGE_V * ROLLER_CHARGE_T, def.radius + 0.15, k)
        if (e.st >= e.teleDur) {
          e.tx = Math.sin(yaw)
          e.tz = Math.cos(yaw)
          e.hitPlayer = false
          enterState(e, 'act')
          w.sfx('dash', e.x, e.z)
        }
      } else if (e.state === 'act' && e.attack === 'lunge') {
        const frac = rollerLunge(w, e, dt)
        w.markers.keep(e)
        e.a += dt * 40
        if (!e.hitPlayer && Math.hypot(w.player.x - e.x, w.player.z - e.z) < e.def.radius + PLAYER_R + 0.2) {
          e.hitPlayer = true
          // A perfect block stops it cold: the parry stuns it (#189).
          if (w.hitPlayer(e, e.dmg, { blockable: false, parryable: true, fromX: e.x, fromZ: e.z, kind: 'melee' }) === 'parry') break
        }
        if (frac < 0.4 && e.st > 0.06) {
          // Into a wall or a ledge: it drops short and shakes it off
          w.sfx('bonk', e.x, e.z)
          e.y = 0
          e.stunT = 0.8
          enterState(e, 'stun')
        } else if (e.st >= ROLLER_LUNGE_TIME) {
          e.y = 0
          w.fx.sparks(e.x, 0.1, e.z, '#ffd9a0', 8, 4, 0.18)
          enterState(e, 'recover')
        }
      } else if (e.state === 'act') {
        const sp = ROLLER_CHARGE_V
        const frac = step(w, e, e.tx * sp * dt, e.tz * sp * dt)
        w.markers.keep(e)
        e.a += dt * 40
        if (!e.hitPlayer && Math.hypot(w.player.x - e.x, w.player.z - e.z) < e.def.radius + PLAYER_R + 0.15) {
          e.hitPlayer = true
          // A perfect block stops it cold: the parry stuns it (#189).
          if (w.hitPlayer(e, e.dmg, { blockable: false, parryable: true, fromX: e.x, fromZ: e.z, kind: 'melee' }) === 'parry') break
        }
        if (frac < 0.4 && e.st > 0.1) {
          // Hit a wall: dizzy
          w.fx.sparks(e.x + e.tx * 0.7, 0.8, e.z + e.tz * 0.7, '#ffe07a', 14, 6)
          w.shake(0.15)
          w.sfx('bonk', e.x, e.z)
          e.stunT = 1.4
          enterState(e, 'stun')
        } else if (e.st > ROLLER_CHARGE_T) {
          enterState(e, 'recover')
        }
      } else if (e.state === 'recover') {
        // A lunge lands it off balance a beat longer: the punish window
        if (e.st > (e.attack === 'lunge' ? ROLLER_LUNGE_RECOVER : 0.5)) {
          e.cd = cooldown()
          enterState(e, 'engage')
        }
      }
      break
    }

    // ── Guardroid: two-punch combo (orange) or overhead slam (red) up close;
    // from further off a shoulder RUSH (red: slide or step aside — into a
    // wall it staggers), and an elite also fires its arm cannon (orange: two
    // fans of heavy shots). It used to only walk at a Flux who outpaces it:
    // nothing to fear from two steps away. ─────────────────────────────────
    case 'brute': {
      if (e.state === 'engage') {
        faceTo(e, px, pz, 3, dt)
        if (d > 2.3) seek(w, e, px, pz, def.speed, dt)
        if (canAttack) {
          if (d < 3.2) {
            if (Math.random() < 0.35) startTele(e, 'slam', 1.1, true)
            else {
              e.step = 0
              startTele(e, 'combo', def.tele, false)
            }
          } else if (d > BRUTE_STOMP_MIN && d < BRUTE_STOMP_MAX && Math.random() < 0.3) {
            // Aimed now: the leap commits to where Flux stood at the wind-up.
            const to = aimAt(w, e, 0.8 + BRUTE_STOMP_T)
            e.tx = to.x
            e.tz = to.z
            startTele(e, 'stomp', 0.8, true)
            w.markers.spawn(e.tx, e.tz, BRUTE_STOMP_R, 0.8 + BRUTE_STOMP_T, e)
          } else if (d > BRUTE_RUSH_MIN && d < BRUTE_RUSH_MAX && Math.random() < (e.elite ? 0.45 : 0.5)) {
            startTele(e, 'rush', e.elite ? 0.6 : 0.8, true)
          } else if (d > BRUTE_RUSH_MIN && d < BRUTE_TOSS_MAX && (!e.elite || Math.random() < 0.5)) {
            e.step = 0
            startTele(e, 'scrapToss', 0.7, true)
          } else if (e.elite && d < BRUTE_VOLLEY_MAX) {
            e.step = 0
            startTele(e, 'volley', 0.7, false)
          } else {
            e.cd = 0.5 // nothing this time: look again shortly
          }
        }
      } else if (e.state === 'tele') {
        faceTo(e, px, pz, e.attack === 'slam' ? 2 : e.attack === 'rush' ? 6 : 4, dt)
        const rushYaw = e.attack === 'rush' ? aimYaw(w, e, bruteRushV(e), e.x, e.z, true) : 0
        if (e.attack === 'rush') aimRush(w, e, rushYaw, bruteRushV(e) * BRUTE_RUSH_TIME, def.radius + 0.2, e.st / e.teleDur)
        if (e.st >= e.teleDur) {
          if (e.attack === 'rush') {
            // The line is locked here: a step aside at the last moment is the dodge.
            e.tx = Math.sin(rushYaw)
            e.tz = Math.cos(rushYaw)
            e.hitPlayer = false
            w.sfx('dash', e.x, e.z)
          }
          if (e.attack === 'stomp') {
            e.sx = e.x
            e.sz = e.z
          }
          enterState(e, 'act')
        }
      } else if (e.state === 'act' && e.attack === 'stomp') {
        // The Scrapper's stomp: up and onto the marked spot, a shock ring on landing.
        const k = Math.min(1, e.st / BRUTE_STOMP_T)
        leapTo(w, e, e.sx + (e.tx - e.sx) * k - e.x, e.sz + (e.tz - e.sz) * k - e.z)
        e.y = Math.sin(k * Math.PI) * BRUTE_STOMP_H
        if (k >= 1) {
          e.y = 0
          w.shocks.spawn(e.x, 0.05, e.z, 3.2, '#ff8a3a', 0.45)
          w.fx.sparks(e.x, 0.3, e.z, '#ffd9a0', 20, 8, 0.24)
          w.shake(0.45)
          w.sfx('stomp', e.x, e.z)
          if (Math.hypot(px - e.x, pz - e.z) < BRUTE_STOMP_R + PLAYER_R) {
            w.hitPlayer(e, Math.round(e.dmg * BRUTE_STOMP_DMG), { blockable: false, fromX: e.x, fromZ: e.z, kind: 'aoe' })
          }
          enterState(e, 'recover')
        }
      } else if (e.state === 'act' && e.attack === 'scrapToss') {
        // The Scrapper's scrap toss: three shells across Flux's spot, each marked.
        if (e.step < 3 && e.st >= e.step * 0.15) {
          const ang = Math.atan2(px - e.x, pz - e.z) + Math.PI / 2
          const off = (e.step - 1) * 2.2
          const to = aimAt(w, e, 1, true)
          const tx = to.x + Math.sin(ang) * off
          const tz = to.z + Math.cos(ang) * off
          w.markers.spawn(tx, tz, 1.9, 1.05)
          w.lobShell(e, tx, tz, 1.0, Math.max(1, Math.round(e.dmg * BRUTE_TOSS_DMG)))
          w.sfx('lob', e.x, e.z)
          e.step++
        }
        if (e.st > 0.75) enterState(e, 'recover')
      } else if (e.state === 'act' && e.attack === 'rush') {
        const sp = bruteRushV(e)
        const frac = step(w, e, e.tx * sp * dt, e.tz * sp * dt)
        w.markers.keep(e)
        if (Math.random() < 0.5) w.fx.sparks(e.x - e.tx * 0.6, 0.15, e.z - e.tz * 0.6, '#c9b79a', 2, 2, 0.14)
        if (!e.hitPlayer && Math.hypot(w.player.x - e.x, w.player.z - e.z) < def.radius + PLAYER_R + 0.2) {
          e.hitPlayer = true
          w.shake(0.35)
          // A perfect block stops the rush cold: the parry stuns it (#189).
          if (w.hitPlayer(e, Math.round(e.dmg * 1.1), { blockable: false, parryable: true, fromX: e.x, fromZ: e.z, kind: 'melee' }) === 'parry') break
          enterState(e, 'recover')
        } else if (frac < 0.4 && e.st > 0.08) {
          // Into a wall: it staggers — the opening for dodging it well.
          w.fx.sparks(e.x + e.tx * 0.9, 1.0, e.z + e.tz * 0.9, '#ffe07a', 18, 7)
          w.shake(0.3)
          w.sfx('bonk', e.x, e.z)
          e.stunT = BRUTE_WALL_STUN
          enterState(e, 'stun')
        } else if (e.st > BRUTE_RUSH_TIME) {
          // An elite that ends its rush next to Flux goes straight into the slam.
          if (e.elite && d < 3.4) startTele(e, 'slam', 0.9, true)
          else enterState(e, 'recover')
        }
      } else if (e.state === 'act' && e.attack === 'volley') {
        const due = e.step * 0.35
        if (e.step < 2 && e.st >= due) {
          // The right arm is the cannon: a fan of three from its muzzle, aimed at the chest.
          const ox = e.x + Math.sin(e.yaw) * 0.9 + Math.cos(e.yaw) * 0.55
          const oz = e.z + Math.cos(e.yaw) * 0.9 - Math.sin(e.yaw) * 0.55
          const a0 = aimYaw(w, e, 11, ox, oz)
          const dy = (1.0 - 1.35) / Math.max(1, d)
          for (const off of [-0.2, 0, 0.2]) {
            w.fireEnemyShot(e, ox, 1.35, oz, Math.sin(a0 + off), dy, Math.cos(a0 + off), 11, Math.round(e.dmg * 0.55))
          }
          w.sfx('enemyShot', e.x, e.z)
          e.step++
        }
        if (e.st > 0.8) enterState(e, 'recover')
      } else if (e.state === 'act') {
        if (e.attack === 'combo') {
          // The punch lands on entering 'act'
          if (e.st <= dt * 1.5) {
            const reach = 3.0 + PLAYER_R
            const ang = Math.abs(angDiff(Math.atan2(px - e.x, pz - e.z), e.yaw))
            w.sfx('punch', e.x, e.z)
            if (d < reach && ang < 1.1) {
              w.hitPlayer(e, e.dmg, { blockable: true, fromX: e.x, fromZ: e.z, kind: 'melee' })
            }
            if (e.state !== 'act') break // parried → stunned
          }
          if (e.st > 0.25) {
            if (e.step === 0) {
              e.step = 1
              startTele(e, 'combo', 0.45, false)
            } else {
              enterState(e, 'recover')
            }
          }
        } else {
          if (e.st <= dt * 1.5) {
            w.shocks.spawn(e.x + Math.sin(e.yaw) * 1.2, 0.05, e.z + Math.cos(e.yaw) * 1.2, 3.4, '#ff5a3a', 0.5)
            w.fx.sparks(e.x + Math.sin(e.yaw) * 1.2, 0.3, e.z + Math.cos(e.yaw) * 1.2, '#ffd9a0', 22, 8, 0.24)
            w.shake(0.55)
            w.sfx('stomp', e.x, e.z)
            const sx = e.x + Math.sin(e.yaw) * 1.2
            const sz = e.z + Math.cos(e.yaw) * 1.2
            if (Math.hypot(px - sx, pz - sz) < 3.2 + PLAYER_R) {
              w.hitPlayer(e, Math.round(e.dmg * 1.5), { blockable: false, fromX: e.x, fromZ: e.z, kind: 'aoe' })
            }
          }
          if (e.st > 0.4) enterState(e, 'recover')
        }
      } else if (e.state === 'recover') {
        if (e.y > 0) e.y = Math.max(0, e.y - dt * 7)
        if (e.st > (e.attack === 'slam' || e.attack === 'stomp' ? 1.2 : e.attack === 'rush' ? 0.8 : 0.9)) {
          e.cd = cooldown()
          enterState(e, 'engage')
        }
      }
      break
    }

    // ── Wall cannon: aim, lob a shell at your feet (red marker) ──────────
    case 'turret': {
      if (e.state === 'engage') {
        faceTo(e, px, pz, 2.5, dt)
        if (canAttack && inReach(w, e, d, 20)) {
          startTele(e, 'lob', def.tele, true)
          const to = aimAt(w, e, def.tele + 1.1)
          e.tx = to.x
          e.tz = to.z
          w.markers.spawn(e.tx, e.tz, 1.9, def.tele + 1.1, e)
        }
      } else if (e.state === 'tele') {
        faceTo(e, e.tx, e.tz, 4, dt)
        if (e.st >= e.teleDur) {
          w.lobShell(e, e.tx, e.tz, 1.1, e.dmg)
          w.sfx('lob', e.x, e.z)
          e.a = 1 // recoil
          enterState(e, 'recover')
        }
      } else if (e.state === 'recover') {
        if (e.st > 0.35) {
          e.cd = cooldown()
          enterState(e, 'engage')
        }
      }
      e.a = Math.max(0, e.a - dt * 4)
      break
    }

    // ── Polar Pup: shell shut (blue, shots TINK) / open (red): it fires
    //    only while open, a pair of slow magnet orbs ──
    case 'polar': {
      // The shell's clock: POLAR_SHUT s shut, POLAR_OPEN s open, its own
      // phase per machine; a broken shell stays open.
      const cycle = POLAR_SHUT + POLAR_OPEN
      const u = (e.anim + e.id * 0.7) % cycle
      const open = e.guardBreakT > 0 || e.state === 'tele' || e.state === 'act' || u >= POLAR_SHUT
      e.guard += ((open ? 0 : 1) - e.guard) * Math.min(1, dt * 7)
      const baseY = def.fly + Math.sin(e.anim * 1.7) * 0.1
      if (e.state === 'engage') {
        e.y += (baseY - e.y) * Math.min(1, dt * 3)
        faceTo(e, px, pz, 4, dt)
        // A slow drift round the player at range.
        e.a += dt * 0.35 * (e.id % 2 ? 1 : -1)
        const r = (def.range[0] + def.range[1]) / 2
        seek(w, e, px + Math.cos(e.a) * r, pz + Math.sin(e.a) * r, def.speed * 0.7, dt)
        if (canAttack && open && inReach(w, e, d, 14)) startTele(e, 'pulse', def.tele, false)
      } else if (e.state === 'tele') {
        faceTo(e, px, pz, 6, dt)
        if (e.st >= e.teleDur) {
          const a = Math.atan2(px - e.x, pz - e.z)
          for (const s of [-1, 1]) {
            w.fireOrb(e, e.x + Math.sin(a + s * 0.6) * 0.5, e.y + (e.floor ?? 0), e.z + Math.cos(a + s * 0.6) * 0.5, 4.2, e.dmg)
          }
          w.sfx('enemyShot', e.x, e.z)
          enterState(e, 'recover')
        }
      } else if (e.state === 'recover') {
        if (e.st > 0.5) {
          e.cd = cooldown()
          enterState(e, 'engage')
        }
      }
      break
    }

    // ── Warden: turns on its six legs, comes closer when he is far. Its
    //    cannon (the core glows through the seams) sweeps three rounds across
    //    him; up close its front legs come down round it; and its shell opens
    //    to let its crawlers out. After each its shutters stay open a while ──
    case 'warden': {
      if (e.state === 'engage') {
        faceTo(e, px, pz, 2, dt)
        e.guard += (1 - e.guard) * Math.min(1, dt * 6)
        e.b = Math.max(0, e.b - dt * 3)
        if (d > 10 && seesPlayer(w, e)) seek(w, e, px, pz, def.speed, dt)
        if (canAttack && d < WARDEN_SLAM_R + PLAYER_R - 0.2) {
          startTele(e, 'slam', WARDEN_SLAM_TELE, true)
          w.markers.spawn(e.x, e.z, WARDEN_SLAM_R, WARDEN_SLAM_TELE + 0.05, e)
          w.sfx('alert', e.x, e.z)
        } else if (canAttack && inReach(w, e, d, 18)) {
          if (e.step % 3 === 1 && mayHatch(w, e)) {
            startTele(e, 'brood', 0.8, false)
            w.sfx('trapClick', e.x, e.z)
          } else startTele(e, 'cannon', def.tele, false)
        }
      } else if (e.state === 'tele') {
        const k = Math.min(1, e.st / e.teleDur)
        if (e.attack !== 'slam') faceTo(e, px, pz, 3, dt)
        if (e.attack === 'cannon') {
          e.b = k
          // Embers drawn into the muzzle
          if (Math.random() < 14 * dt) {
            const a = e.yaw + (Math.random() - 0.5) * 2
            w.fx.emit({ x: e.x + Math.sin(a) * 1.5, y: 1 + Math.random() * 0.8, z: e.z + Math.cos(a) * 1.5, vx: -Math.sin(a) * 2.6, vz: -Math.cos(a) * 2.6, color: '#ff5a3a', size: 0.12, sizeEnd: 0.03, life: 0.32 })
          }
        } else if (e.attack === 'brood') {
          e.b = 0.5 * k
          if (Math.random() < 10 * dt) w.fx.emit({ x: e.x - Math.sin(e.yaw) * 0.4, y: 1.35, z: e.z - Math.cos(e.yaw) * 0.4, vy: 1, color: '#ff5a4a', size: 0.22, sizeEnd: 0.05, life: 0.4 })
        }
        if (e.st >= e.teleDur) {
          e.a = 0
          e.step++
          // Where he stands now is what the rounds sweep across
          e.tx = aimYaw(w, e, 12)
          e.tz = Math.random() < 0.5 ? -1 : 1
          if (e.attack === 'slam') {
            const y0 = 0.06
            w.shocks.spawn(e.x, (e.floor ?? 0) + y0, e.z, WARDEN_SLAM_R, '#ff3f5f', 0.35)
            for (let k = 0; k < 14; k++) {
              const a = (k / 14) * Math.PI * 2
              w.fx.emit({ x: e.x + Math.sin(a) * 0.9, y: 0.15, z: e.z + Math.cos(a) * 0.9, vx: Math.sin(a) * 4.5, vy: 0.8 + Math.random(), vz: Math.cos(a) * 4.5, color: '#6d7080', size: 0.35, sizeEnd: 0.8, life: 0.5 })
            }
            for (const s of [-0.45, 0.45]) w.fx.sparks(e.x + Math.sin(e.yaw + s) * 1.4, 0.12, e.z + Math.cos(e.yaw + s) * 1.4, '#ffb24a', 9, 5, 0.16)
            w.shake(0.35)
            w.sfx('stomp', e.x, e.z)
            if (d < WARDEN_SLAM_R + PLAYER_R) w.hitPlayer(e, e.dmg, { blockable: false, fromX: e.x, fromZ: e.z, kind: 'aoe' })
          }
          enterState(e, 'act')
        }
      } else if (e.state === 'act') {
        let busy = 0
        if (e.attack === 'cannon') {
          busy = (WARDEN_ROUNDS - 1) * WARDEN_GAP
          while (e.a < WARDEN_ROUNDS && e.st >= e.a * WARDEN_GAP) {
            const a = e.tx + (e.a - (WARDEN_ROUNDS - 1) / 2) * WARDEN_SWEEP * e.tz
            const [sx, cz] = [Math.sin(a), Math.cos(a)]
            w.fireEnemyShot(e, e.x + sx * 0.75, 1.25, e.z + cz * 0.75, sx, 0, cz, 12, Math.round(e.dmg * 0.7))
            w.fx.flash(e.x + sx * 0.85, 1.27, e.z + cz * 0.85, '#ff7a3a', 0.9, 0.09)
            for (let k = 0; k < 3; k++) w.fx.emit({ x: e.x + sx * 0.8, y: 1.27, z: e.z + cz * 0.8, vx: sx * 2 + (Math.random() - 0.5) * 2, vy: Math.random() * 1.2, vz: cz * 2 + (Math.random() - 0.5) * 2, color: '#6d7080', size: 0.2, sizeEnd: 0.55, life: 0.45 })
            w.sfx('enemyShot', e.x, e.z)
            e.a++
          }
          faceTo(e, e.x + Math.sin(e.tx + (Math.min(e.a, WARDEN_ROUNDS) - 2) * WARDEN_SWEEP * e.tz), e.z + Math.cos(e.tx + (Math.min(e.a, WARDEN_ROUNDS) - 2) * WARDEN_SWEEP * e.tz), e.st < busy ? 6 : 0, dt)
        } else if (e.attack === 'brood') {
          busy = WARDEN_BROOD * HATCH_GAP
          while (e.a < WARDEN_BROOD && e.st >= e.a * HATCH_GAP) {
            if (mayHatch(w, e)) hatch(w, e, e.a % 2 ? 1 : -1)
            e.a++
          }
        }
        // Spent: the shutters open, the core bare.
        if (e.st >= busy || e.attack === 'brood') e.guard += (0 - e.guard) * Math.min(1, dt * 10)
        e.b = Math.max(0, e.b - dt * 2)
        if (e.st > (e.attack === 'slam' ? WARDEN_SLAM_REST : busy + WARDEN_OPEN)) {
          e.cd = cooldown()
          enterState(e, 'engage')
        }
      }
      break
    }

    // ── The Warden's crawler: over its mother's side, zigzags at him, gathers
    //    itself (its eye flares) and leaps where he stood; a block turns it,
    //    a perfect one leaves it on its back ──
    case 'mite': {
      if (e.state === 'act' && e.attack === 'hop') {
        const k = Math.min(1, e.st / (e.hopT ?? HATCH_AIR))
        leapTo(w, e, e.sx + (e.tx - e.sx) * k - e.x, e.sz + (e.tz - e.sz) * k - e.z)
        e.y = (1 - k) * (e.hopY ?? 0) + (e.hopT ? 0 : Math.sin(k * Math.PI) * HATCH_UP)
        if (k >= 1) {
          e.y = 0
          e.hopT = undefined
          w.fx.sparks(e.x, (e.floor ?? 0) + 0.1, e.z, '#ff5a4a', 4, 2.5, 0.1)
          e.cd = 0.3
          enterState(e, 'engage')
        }
        break
      }
      if (e.state === 'engage') {
        e.y = Math.max(0, e.y - dt * 6)
        // From side to side, the straighter the nearer
        const side = Math.sin(e.anim * 3.4 + e.id) * Math.min(1.3, d * 0.22)
        const l = d || 1
        seek(w, e, px + ((pz - e.z) / l) * side, pz - ((px - e.x) / l) * side, d > 1.2 ? def.speed : 0, dt)
        faceTo(e, px, pz, 9, dt)
        if (canAttack && d < MITE_LEAP_R && !w.enemies.some(o => o !== e && o.kind === 'mite' && o.state === 'tele' && o.st < MITE_STAGGER)) {
          startTele(e, 'bite', def.tele, false)
          w.sfx('alert', e.x, e.z)
        }
      } else if (e.state === 'tele') {
        faceTo(e, px, pz, 8, dt)
        aimRush(w, e, toFlux(w, e), Math.min(MITE_LEAP, d + 0.4), MITE_HIT, e.st / e.teleDur, true)
        if (e.st >= e.teleDur) {
          const l = d || 1
          const far = Math.min(MITE_LEAP, d + 0.4)
          e.sx = (px - e.x) / l * far / MITE_AIR
          e.sz = (pz - e.z) / l * far / MITE_AIR
          e.hitPlayer = false
          enterState(e, 'act')
        }
      } else if (e.state === 'act') {
        leapTo(w, e, e.sx * dt, e.sz * dt)
        w.markers.keep(e)
        e.y = Math.sin(Math.min(1, e.st / MITE_AIR) * Math.PI) * MITE_UP
        if (!e.hitPlayer && Math.hypot(px - e.x, pz - e.z) < MITE_HIT + PLAYER_R) {
          e.hitPlayer = true
          if (w.hitPlayer(e, e.dmg, { blockable: true, fromX: e.x, fromZ: e.z, kind: 'melee' }) === 'parry') {
            e.stunT = 2.2
            enterState(e, 'stun')
            break
          }
        }
        if (e.st >= MITE_AIR) {
          e.y = 0
          enterState(e, 'recover')
        }
      } else if (e.state === 'recover' && e.st > 0.6) {
        e.cd = cooldown()
        enterState(e, 'engage')
      }
      break
    }

    // ── Gatekeeper (mini-boss): walks in, a shell barrage (then its chest
    //    hatch opens), a twin-cannon volley, a stomp when close ──
    case 'gatekeeper': {
      if (e.state === 'engage') {
        faceTo(e, px, pz, 1.4, dt)
        e.guard += (1 - e.guard) * Math.min(1, dt * 4)
        const [lo, hi] = def.range
        if (d > hi) seek(w, e, px, pz, def.speed, dt)
        else if (d < lo) seek(w, e, e.x + (e.x - px), e.z + (e.z - pz), def.speed * 0.6, dt)
        if (canAttack) {
          // The stomp only where its ring lands on him (#180); else the guns.
          const move = d < GATE_STOMP_R + PLAYER_R ? 'stomp' : e.step % 2 === 0 ? 'barrage' : 'cannon'
          startTele(e, move, move === 'stomp' ? 0.8 : def.tele, move !== 'cannon')
          if (move === 'stomp') w.markers.spawn(e.x, e.z, GATE_STOMP_R, 1.0, e)
        }
      } else if (e.state === 'tele') {
        faceTo(e, px, pz, 2, dt)
        if (e.st >= e.teleDur) {
          if (e.attack === 'barrage') {
            const { x: ax, z: az } = aimAt(w, e, 1.1)
            for (let k = 0; k < 4; k++) {
              const a = Math.random() * Math.PI * 2
              const r = k === 0 ? 0 : 1.6 + Math.random() * 2.4
              const tx = ax + Math.cos(a) * r
              const tz = az + Math.sin(a) * r
              w.markers.spawn(tx, tz, 1.8, 1.15)
              w.lobShell(e, tx, tz, 1.1, Math.round(e.dmg * 0.8))
            }
            w.sfx('lob', e.x, e.z)
          } else if (e.attack === 'cannon') {
            const ang = aimYaw(w, e, 13)
            for (const off of [-0.3, -0.15, 0, 0.15, 0.3]) {
              const a = ang + off
              w.fireEnemyShot(e, e.x + Math.sin(a) * 1.4, 1.9, e.z + Math.cos(a) * 1.4, Math.sin(a), 0, Math.cos(a), 13, Math.round(e.dmg * 0.6))
            }
            w.sfx('enemyShot', e.x, e.z)
          } else {
            w.shocks.spawn(e.x, (e.floor ?? 0) + 0.05, e.z, GATE_STOMP_R, '#ff3f5f', 0.4)
            w.shake(0.5)
            w.sfx('stomp', e.x, e.z)
            if (d < GATE_STOMP_R + PLAYER_R) w.hitPlayer(e, Math.round(e.dmg * 1.2), { blockable: false, fromX: e.x, fromZ: e.z, kind: 'aoe' })
          }
          e.step++
          enterState(e, 'act')
        }
      } else if (e.state === 'act') {
        // After a barrage the chest hatch opens a while; else a short beat.
        const window = e.attack === 'barrage' ? GATE_OPEN : 0.5
        if (e.attack === 'barrage') e.guard += (0 - e.guard) * Math.min(1, dt * 6)
        if (e.st > window) {
          e.cd = cooldown()
          enterState(e, 'engage')
        }
      }
      e.b += dt * (e.state === 'engage' && d > def.range[1] ? 1.2 : 0)
      break
    }

    // ── The Twin Masters (`sim/twinMasters.ts`)
    case 'echo': {
      const at = e.prey ? (e.preyWorld ??= preyWorld(w, e.prey)) : w
      fightTwin(at, e, dt, seesPlayer(at, e))
      break
    }

    // ── Hornet Rotor: hovers at range, spins up red, dives straight
    //    through where Flux stood (it does not turn); a parry crashes it ──
    case 'hornet': {
      const baseY = def.fly + Math.sin(e.anim * 2.6) * 0.15
      if (e.state === 'engage') {
        e.y += (baseY - e.y) * Math.min(1, dt * 3)
        faceTo(e, px, pz, 5, dt)
        e.a += dt * 0.8 * (e.id % 2 ? 1 : -1)
        const r = (def.range[0] + def.range[1]) / 2
        seek(w, e, px + Math.cos(e.a) * r, pz + Math.sin(e.a) * r, def.speed, dt)
        e.b = Math.max(0, e.b - dt * 3)
        if (canAttack && d < 14) {
          startTele(e, 'dive', def.tele, false)
          // The line is set now: where Flux stands at the spin-up.
          const yaw = aimYaw(w, e, d / (def.tele + d / HORNET_DIVE))
          e.tx = Math.sin(yaw)
          e.tz = Math.cos(yaw)
          w.sfx('alert', e.x, e.z)
        }
      } else if (e.state === 'tele') {
        e.b = Math.min(1, e.st / e.teleDur)
        e.yaw = Math.atan2(e.tx, e.tz)
        aimRush(w, e, e.yaw, HORNET_DIVE * HORNET_DIVE_T, HORNET_HIT, e.b, true)
        if (e.st >= e.teleDur) {
          e.hitPlayer = false
          enterState(e, 'act')
        }
      } else if (e.state === 'act') {
        // Straight on at head height; it cannot turn.
        const frac = step(w, e, e.tx * HORNET_DIVE * dt, e.tz * HORNET_DIVE * dt)
        e.y += (1.25 - e.y) * Math.min(1, dt * 6)
        w.markers.keep(e)
        if (!e.hitPlayer && Math.hypot(px - e.x, pz - e.z) < HORNET_HIT + PLAYER_R) {
          e.hitPlayer = true
          const r = w.hitPlayer(e, e.dmg, { blockable: true, fromX: e.x, fromZ: e.z, kind: 'melee' })
          if (r === 'parry') {
            e.stunT = 2.4
            enterState(e, 'stun')
            break
          }
        }
        if (e.st > HORNET_DIVE_T || frac < 0.3) enterState(e, 'recover')
      } else if (e.state === 'recover') {
        e.b = Math.max(0, e.b - dt * 2)
        e.y += (baseY - e.y) * Math.min(1, dt * 2)
        if (e.st > 0.9) {
          e.cd = cooldown()
          enterState(e, 'engage')
        }
      }
      break
    }

    // ── Glow Stalker: closes in, whines (its seams flare), lunges; a
    //    parry stops it cold ──
    case 'ember':
    case 'stalker': {
      if (e.state === 'engage') {
        faceTo(e, px, pz, 6, dt)
        if (d > 2.6) seek(w, e, px, pz, def.speed, dt)
        e.b = Math.max(0, e.b - dt * 3)
        if (canAttack && d < STALKER_LUNGE_R) {
          startTele(e, 'lunge', def.tele, false)
          w.sfx('alert', e.x, e.z)
        }
      } else if (e.state === 'tele') {
        faceTo(e, px, pz, 8, dt)
        e.b = Math.min(1, e.st / e.teleDur)
        const yaw = aimYaw(w, e, STALKER_V, e.x, e.z, true)
        aimRush(w, e, yaw, STALKER_V * STALKER_T, STALKER_HIT, e.b, true)
        if (e.st >= e.teleDur) {
          e.tx = Math.sin(yaw)
          e.tz = Math.cos(yaw)
          e.hitPlayer = false
          enterState(e, 'act')
        }
      } else if (e.state === 'act') {
        // The lunge: fast and straight; it can be parried.
        step(w, e, e.tx * STALKER_V * dt, e.tz * STALKER_V * dt)
        w.markers.keep(e)
        if (!e.hitPlayer && Math.hypot(px - e.x, pz - e.z) < STALKER_HIT + PLAYER_R) {
          e.hitPlayer = true
          const r = w.hitPlayer(e, e.dmg, { blockable: true, fromX: e.x, fromZ: e.z, kind: 'melee' })
          if (r === 'parry') {
            e.stunT = 2.2
            enterState(e, 'stun')
            break
          }
        }
        if (e.st > STALKER_T) enterState(e, 'recover')
      } else if (e.state === 'recover') {
        e.b = Math.max(0, e.b - dt * 3)
        if (e.st > 0.7) {
          e.cd = cooldown()
          enterState(e, 'engage')
        }
      }
      break
    }

    // ── Searchlight Drone: hovers at range, sweeps its light after Flux;
    //    caught, it locks (red), then calls a strike on the spot ──
    case 'spotter': {
      const s = e.spot!
      const baseY = def.fly + Math.sin(e.anim * 2.1) * 0.12
      e.y += (baseY - e.y) * Math.min(1, dt * 3)
      // It faces its light: the lamp under its nose shines where it looks
      faceTo(e, s.x, s.z, e.state === 'tele' ? 7 : 4, dt)
      if (e.state === 'engage') {
        // A slow drift round Flux at range
        e.a += dt * 0.4 * (e.id % 2 ? 1 : -1)
        const r = (def.range[0] + def.range[1]) / 2
        seek(w, e, px + Math.cos(e.a) * r, pz + Math.sin(e.a) * r, def.speed * 0.7, dt)
        if (canAttack && s.blind <= 0 && !s.strike && inPool(w, s, SPOT_R * 0.8)) {
          startTele(e, 'lock', SPOT_LOCK, true)
          w.sfx('locate', e.x, e.z)
        }
      } else if (e.state === 'tele') {
        if (!inPool(w, s, SPOT_SLIP) || !seesPlayer(w, e)) {
          // Out of the light (or out of sight): the lock is lost
          pushHud({ t: 'text', x: px, y: (w.player.y ?? 0) + 2, z: pz, key: 'combat.dodge', color: '#fff1b0' })
          w.sfx('trapClick', e.x, e.z)
          e.attack = 'lost'
          enterState(e, 'recover')
        } else if (e.st >= e.teleDur) {
          // The lock holds: a strike is called down on the light
          s.strike = { x: s.x, z: s.z, y: s.y, t: SPOT_FUSE }
          w.markers.spawn(s.x, s.z, SPOT_STRIKE_R, SPOT_FUSE)
          w.sfx('lob', s.x, s.z)
          enterState(e, 'act')
        }
      } else if (e.state === 'act') {
        // Holding its light on the spot until the strike lands
        if (!s.strike) enterState(e, 'recover')
      } else if (e.state === 'recover') {
        if (e.st > (e.attack === 'lost' ? 0.5 : 0.7)) {
          e.cd = e.attack === 'lost' ? 0.9 : cooldown()
          enterState(e, 'engage')
        }
      }
      break
    }

    // ── Puffer Mine: drifts at Flux, swells (red: get away or pop it),
    //    bursts in a ring of water and is gone ──
    case 'puffer': {
      const baseY = def.fly + Math.sin(e.anim * 1.9) * 0.12
      e.y += (baseY - e.y) * Math.min(1, dt * 3)
      if (e.state === 'engage') {
        faceTo(e, px, pz, 4, dt)
        seek(w, e, px, pz, def.speed, dt)
        e.b = Math.max(0, e.b - dt * 2)
        if (e.cd <= 0 && d < PUFFER_SWELL_R) startTele(e, 'swell', def.tele, true)
      } else if (e.state === 'tele') {
        // Swelling: slower, spikes out, a hiss.
        seek(w, e, px, pz, def.speed * 0.35, dt)
        e.b = Math.min(1, e.st / e.teleDur)
        // As far as its wave will run, and it goes where the mine goes
        w.markers.aim(e, e.x, e.z, 0, e.b, { r: PUFFER_RING })
        if (e.st >= e.teleDur) {
          w.spawnRing(e, e.x, e.z, 7, PUFFER_RING, e.dmg, '#5fd2ff')
          w.fx.sparks(e.x, e.y + (e.floor ?? 0), e.z, '#bff0ff', 22, 7, 0.24)
          w.sfx('explode', e.x, e.z)
          w.shake(0.2)
          // It is spent: gone with its burst (no bolts: it popped itself).
          e.hp = 0
          e.state = 'dead'
          e.deathT = 0
          e.st = 0
        }
      }
      break
    }

    // ── Mole Driller: travels under the floor (a dust trail), bursts up
    //    under Flux on a red marker, stays out a while (open to fire),
    //    digs back in ──
    case 'mole': {
      // e.b: the lunge's own cooldown (s)
      e.b = Math.max(0, e.b - dt)
      if (e.state === 'engage') {
        if (!e.buried) {
          // Just woken, or back from a surfacing: dig in.
          e.a = Math.max(0, e.a - dt / MOLE_DIG)
          faceTo(e, px, pz, 4, dt)
          if (e.a <= 0) e.buried = true
          break
        }
        // Under the floor: chase, kicking up a trail of dust.
        seek(w, e, px, pz, def.speed, dt)
        if (Math.random() < dt * 30) {
          w.fx.emit({ x: e.x + (Math.random() - 0.5) * 0.6, y: (e.floor ?? 0) + 0.1, z: e.z + (Math.random() - 0.5) * 0.6, vx: (Math.random() - 0.5) * 1.5, vy: 1 + Math.random(), vz: (Math.random() - 0.5) * 1.5, color: Math.random() < 0.5 ? '#8a6a52' : '#b8a088', size: 0.35, sizeEnd: 0.08, life: 0.5, gravity: 3 })
        }
        if (e.cd <= 0 && d < MOLE_STRIKE) {
          startTele(e, 'erupt', def.tele, true)
          const to = aimAt(w, e, def.tele)
          e.tx = to.x
          e.tz = to.z
          w.markers.spawn(e.tx, e.tz, MOLE_REACH, def.tele + 0.25, e)
          w.sfx('alert', e.x, e.z)
        }
      } else if (e.state === 'tele' && e.attack === 'lunge') {
        // The coil: it rears back, tracking him; the aim locks as it ends.
        faceTo(e, px, pz, 9, dt)
        const yaw = aimYaw(w, e, MOLE_LUNGE_SPEED, e.x, e.z, true)
        aimRush(w, e, yaw, MOLE_LUNGE_DIST, MOLE_LUNGE_HIT, e.st / e.teleDur)
        if (e.st >= e.teleDur) {
          e.tx = Math.sin(yaw)
          e.tz = Math.cos(yaw)
          e.yaw = Math.atan2(e.tx, e.tz)
          e.hitPlayer = false
          enterState(e, 'act')
          w.sfx('dash', e.x, e.z)
        }
      } else if (e.state === 'act' && e.attack === 'lunge') {
        // The lunge: very fast, straight, a fixed run; a wall stops it.
        const frac = step(w, e, e.tx * MOLE_LUNGE_SPEED * dt, e.tz * MOLE_LUNGE_SPEED * dt)
        w.markers.keep(e)
        if (!e.hitPlayer && Math.hypot(px - e.x, pz - e.z) < MOLE_LUNGE_HIT + PLAYER_R) {
          e.hitPlayer = true
          // A perfect block stops it cold: the parry stuns and bounces it (#189).
          if (w.hitPlayer(e, Math.max(1, Math.round(e.dmg * MOLE_LUNGE_DMG)), { blockable: false, parryable: true, fromX: e.x, fromZ: e.z, kind: 'melee' }) === 'parry') break
        }
        if (frac < 0.4 && e.st > 0.02) {
          // Nose into a wall: it bonks and shakes it off
          w.fx.sparks(e.x + e.tx * 0.6, (e.floor ?? 0) + 0.5, e.z + e.tz * 0.6, '#ffe07a', 10, 5)
          w.sfx('bonk', e.x, e.z)
          e.stunT = 0.6
          enterState(e, 'stun')
        } else if (e.st * MOLE_LUNGE_SPEED >= MOLE_LUNGE_DIST) {
          w.fx.sparks(e.x, (e.floor ?? 0) + 0.1, e.z, '#b8a088', 8, 4, 0.18)
          enterState(e, 'recover')
        }
      } else if (e.state === 'recover') {
        // Landed: squashed flat, then up again — open to fire — and digs in.
        faceTo(e, px, pz, 3, dt)
        if (e.st > MOLE_LUNGE_RECOVER) {
          e.attack = ''
          e.cd = cooldown()
          enterState(e, 'engage')
        }
      } else if (e.state === 'tele') {
        // Tunnels in under the marked spot.
        seek(w, e, e.tx, e.tz, def.speed * 2, dt)
        if (Math.random() < dt * 40) w.fx.emit({ x: e.tx + (Math.random() - 0.5) * 1.6, y: (e.floor ?? 0) + 0.1, z: e.tz + (Math.random() - 0.5) * 1.6, vy: 1.5 + Math.random(), color: '#8a6a52', size: 0.3, sizeEnd: 0.05, life: 0.45, gravity: 4 })
        if (e.st >= e.teleDur) {
          e.x = e.px = e.tx
          e.z = e.pz = e.tz
          e.buried = false
          e.hitPlayer = false
          w.fx.sparks(e.x, (e.floor ?? 0) + 0.4, e.z, '#ffd23a', 14, 7, 0.22)
          w.shocks.spawn(e.x, (e.floor ?? 0) + 0.05, e.z, MOLE_REACH, '#ff7a3a', 0.3)
          w.sfx('stomp', e.x, e.z)
          w.shake(0.2)
          if (Math.hypot(px - e.x, pz - e.z) < MOLE_REACH + PLAYER_R) {
            w.hitPlayer(e, e.dmg, { blockable: false, fromX: e.x, fromZ: e.z, kind: 'aoe' })
          }
          enterState(e, 'act')
        }
      } else if (e.state === 'act') {
        // Out of the ground, drill spinning: the window to hit it.
        e.a = Math.min(1, e.a + dt / 0.25)
        faceTo(e, px, pz, 5, dt)
        if (e.st > MOLE_LUNGE_SETTLE && e.b <= 0 && d < MOLE_LUNGE_R && seesPlayer(w, e) && !moleLaunching(w, e)) {
          e.b = (MOLE_LUNGE_CD[0] + Math.random() * (MOLE_LUNGE_CD[1] - MOLE_LUNGE_CD[0])) * rest(e)
          startTele(e, 'lunge', MOLE_LUNGE_TELE, true)
          // Its eyes flare and it chitters; a small red patch under it.
          w.fx.sparks(e.x + Math.sin(e.yaw) * 0.36, (e.floor ?? 0) + 0.58, e.z + Math.cos(e.yaw) * 0.36, '#ff6a2a', 8, 3, 0.16)
          w.markers.spawn(e.x, e.z, 0.9, MOLE_LUNGE_TELE, e)
          w.sfx('alert', e.x, e.z)
        } else if (e.st > MOLE_OUT) {
          e.cd = cooldown()
          enterState(e, 'engage')
        }
      }
      break
    }

    // ── Crate golem: keep its distance, throw, throw, lob; hop a charge ──
    case 'golem': {
      const g = e.golem!
      if (e.state === 'engage') {
        faceTo(e, px, pz, 4, dt)
        golemRange(w, e, dt, d)
        if (golemTryDodge(w, e, d)) break
        if (canAttack && !e.rooted && d < GOLEM_RAM_R && d > 1.4) {
          // Up close it charges: its lane is drawn on the floor in red first.
          const yaw = aimYaw(w, e, d / (GOLEM_RAM_TELE + d / GOLEM_RAM_SPEED))
          e.tx = Math.sin(yaw)
          e.tz = Math.cos(yaw)
          startTele(e, 'ram', GOLEM_RAM_TELE, true)
          const reach = GOLEM_RAM_SPEED * GOLEM_RAM_TIME
          w.markers.lane(e.x + e.tx * 0.6, e.z + e.tz * 0.6, e.x + e.tx * (reach + 0.5), e.z + e.tz * (reach + 0.5), 0.6, GOLEM_RAM_TELE + 0.1, e, undefined, { hold: 0.1 })
        } else if (canAttack && inReach(w, e, d, 16)) {
          if (g.throws >= 2) {
            // The boulder, at where Flux stands now (red: step out)
            g.throws = 0
            startTele(e, 'lob', GOLEM_LOB_TELE, true)
            const to = aimAt(w, e, GOLEM_LOB_TELE + GOLEM_LOB_DUR)
            e.tx = to.x
            e.tz = to.z
            w.markers.spawn(e.tx, e.tz, 1.9, GOLEM_LOB_TELE + GOLEM_LOB_DUR, e)
          } else {
            g.throws++
            startTele(e, 'throw', def.tele, false)
          }
        }
      } else if (e.state === 'tele') {
        // Committed: no hop while it winds up (the other opening)
        if (e.attack === 'lob') faceTo(e, e.tx, e.tz, 4, dt)
        else if (e.attack === 'ram') faceTo(e, e.x + e.tx, e.z + e.tz, 10, dt)
        else faceTo(e, px, pz, 8, dt)
        if (e.st >= e.teleDur) {
          if (e.attack === 'ram') {
            // The lane was locked when it was drawn: a step aside is the dodge.
            e.hitPlayer = false
            w.sfx('dash', e.x, e.z)
          } else if (e.attack === 'lob') {
            w.lobShell(e, e.tx, e.tz, GOLEM_LOB_DUR, Math.round(e.dmg * 1.35))
            w.sfx('lob', e.x, e.z)
          } else golemThrow(w, e)
          enterState(e, 'act')
        }
      } else if (e.state === 'act') {
        if (e.attack === 'dodge') golemHop(w, e, dt)
        else if (e.attack === 'ram') golemRam(w, e, dt)
        else if (e.st > (e.attack === 'lob' ? 0.35 : 0.25)) enterState(e, 'recover')
      } else if (e.state === 'recover') {
        faceTo(e, px, pz, 4, dt)
        if (golemTryDodge(w, e, d)) break
        if (e.st > (e.attack === 'dodge' ? 0.3 : e.attack === 'lob' || e.attack === 'ram' ? 0.7 : 0.5)) {
          // A hop leaves the attack clock alone: it may throw right after landing
          if (e.attack !== 'dodge') e.cd = cooldown()
          enterState(e, 'engage')
        }
      }
      break
    }
  }

  // Telegraph ring (the Shade's leap keeps its own through the flight)
  // (A rush a block takes closes as its body arrives: `rush.ts`)
  const size = 0.9 + e.def.radius * 0.6
  const eta = rushEta(e, Math.hypot(w.player.x - e.x, w.player.z - e.z))
  if (eta !== null) rushRing(e, eta, PARRY_WINDOW, size)
  else if (e.state === 'tele' && HARMLESS.has(e.attack) && !e.teleRed) e.ring.visible = false
  else if (e.state === 'tele' || shadeLeaping(e)) {
    setTeleRing(e.ring, e.st / e.teleDur, e.teleRed, SHOTS.has(e.attack) ? 0 : Math.min(0.5, PARRY_WINDOW / e.teleDur), size)
  }
}

// ─── Visual sync (called per rendered frame) ─────────────────────────────────

const _act: WardenAct = { rear: 0, slam: 0, sac: 0, kick: 0 }
/** What the Warden's body does in this moment of its attack. */
const wardenAct = (e: Enemy): WardenAct => {
  _act.rear = _act.slam = _act.sac = _act.kick = 0
  const [tele, act] = [e.state === 'tele', e.state === 'act']
  const ease = (u: number): number => { const k = Math.max(0, Math.min(1, u)); return k * k * (3 - 2 * k) }
  if (e.attack === 'slam') {
    // Up slowly, down in a blink, then off its front legs again
    if (tele) {
      const down = ease((e.st - e.teleDur + 0.12) / 0.12)
      _act.rear = ease(e.st / (e.teleDur * 0.65)) * (1 - down)
      _act.slam = down
    } else if (act) _act.slam = 1 - ease((e.st - 0.35) / 0.55)
  } else if (e.attack === 'brood') {
    if (tele) _act.sac = ease(e.st / e.teleDur)
    else if (act) _act.sac = 1 - ease((e.st - WARDEN_BROOD * HATCH_GAP - 0.5) / 0.5)
  } else if (e.attack === 'cannon' && act) {
    const since = e.st - Math.min(WARDEN_ROUNDS - 1, Math.floor(e.st / WARDEN_GAP)) * WARDEN_GAP
    _act.kick = Math.exp(-since / 0.07)
  }
  return _act
}

export const syncEnemyVisual = (e: Enemy, alpha: number, time: number): void => {
  const x = e.px + (e.x - e.px) * alpha
  const z = e.pz + (e.z - e.pz) * alpha
  const y = e.py + (e.y - e.py) * alpha
  e.root.position.set(x, y, z)
  e.root.rotation.y = e.paceT ? e.mo.pyaw + angDiff(e.yaw, e.mo.pyaw) * alpha : e.yaw
  e.shadow.position.set(x, 0.02, z)
  const sh = e.def.radius * 1.1 * (e.elite ? 1.18 : 1) * Math.max(0.45, 1 - y * 0.15)
  e.shadow.scale.setScalar(sh)
  const r = e.rig
  const t = e.paceT ? e.anim - e.paceT * (1 - alpha) : e.anim
  // Hit flash (white emissive pulse) + stun wobble
  r.material.emissive.setScalar(e.flash * 0.85)
  const stunned = e.state === 'stun'
  if (e.state === 'dead') {
    // Pop: squash and vanish
    const k = Math.min(1, e.deathT / 0.14)
    e.root.scale.setScalar(Math.max(0.001, 1 + k * 0.25))
    e.root.visible = !e.shattered && e.deathT < 0.14
    e.shadow.visible = e.root.visible
    e.ring.visible = false
    // (The spikes it raised and its frost go on a moment without it)
    if (e.iceFoe) drawIce(e, time)
    return
  }
  // The motion layer (models/motion.ts): the gait phase interpolated to this
  // frame like the position, and every pose gets `m` as its last argument.
  const m = e.mo
  m.phase = m.pstride + (m.stride - m.pstride) * alpha
  switch (e.kind) {
    case 'hardhat':
      poseHardhat(r, 1 - e.guard, t, m.walk, m)
      break
    case 'trooper': {
      const g = e.guardBreakT > 0 ? 0 : e.guard
      poseTrooper(r, g, e.aim, t, m.walk, m)
      break
    }
    case 'polar':
      posePolar(r, 1 - e.guard, t, m)
      break
    case 'puffer':
      posePuffer(r, e.b, t, m)
      break
    case 'hornet':
      poseHornet(r, e.b, e.state === 'act' ? 1 : 0, t, m)
      break
    case 'warden':
      poseWarden(r, 1 - e.guard, e.b, t, m, wardenAct(e))
      break
    case 'mite':
      poseMite(r, e.state === 'tele' ? Math.min(1, e.st / (e.teleDur * 0.7)) : 0, e.state === 'act' ? 1 : 0, t, m)
      break
    case 'gatekeeper':
      poseGatekeeper(r, 1 - e.guard, e.state === 'tele' ? Math.min(1, e.st / e.teleDur) : 0, e.b, t, m)
      break
    case 'scrapling': {
      // The Scrapper's own poses: its hammer drawn back in the wind-up, swung.
      const hop = e.state === 'act' && e.attack === 'hop'
      const act = hop ? 'air' : e.state === 'tele' ? 'tele' : e.state === 'act' || e.state === 'recover' ? 'attack' : e.state === 'stun' ? 'stun' : m.walk > 0.2 ? 'walk' : 'idle'
      const k = e.state === 'tele' ? Math.min(1, e.st / e.teleDur) : e.state === 'recover' ? Math.min(1, e.st / 0.25) : 0
      poseBoss(r, 'scrapper', t, act, k, m)
      break
    }
    case 'voltling': {
      const act = e.state === 'tele' ? 'tele' : e.state === 'recover' ? 'attack' : e.state === 'stun' ? 'stun' : m.walk > 0.2 ? 'walk' : 'idle'
      poseBoss(r, 'voltMaster', t, act, e.state === 'tele' ? Math.min(1, e.st / e.teleDur) : e.state === 'recover' ? Math.min(1, e.st / 0.25) : 0, m)
      // Thinned to a line of light and gone for the swap, as its Master is (`bosses.ts` `placeRoot`)
      const f = voltlingFade(e)
      const wide = 1 - 0.94 * f
      e.root.scale.set(wide, 1 + 0.35 * f, wide)
      r.root.visible = f < 0.97
      if (f > 0) {
        r.material.emissive.setScalar(Math.max(e.flash * 0.5, f * 0.9))
        e.shadow.scale.multiplyScalar(Math.max(0.05, 1 - f))
      }
      break
    }
    case 'echo': {
      const act = e.leap ? 'air' : e.state === 'tele' ? 'tele' : e.state === 'act' || e.state === 'recover' ? 'attack' : e.state === 'stun' ? 'stun' : m.walk > 0.2 ? 'walk' : 'idle'
      const k = e.leap ? e.leap.t / e.leap.dur : e.state === 'tele' ? Math.min(1, e.st / e.teleDur) : e.state === 'recover' ? Math.min(1, e.st / 0.25) : 0
      poseBoss(r, e.echoOf ?? 'blazeMaster', t, act, k, m)
      break
    }
    case 'stalker':
      poseStalker(r, e.b, e.state === 'act' ? 1 : 0, t, m)
      break
    case 'bulwark': {
      const g = e.guardBreakT > 0 ? 0 : e.guard
      poseTrooper(r, g, e.aim, t, m.walk, m)
      // A shot parried back: the shield shoved out at it, the body twisting
      // in behind it, then settling back.
      const sh = bulwarkShove(e.parryAnim ?? 0)
      if (sh > 0) {
        poseAdd(r, 'shoulderL', -0.7 * sh, -0.3 * sh, 0.25 * sh)
        poseAdd(r, 'elbowL', 0.55 * sh, 0, 0)
        poseAdd(r, 'chest', -0.1 * sh, 0.45 * sh, 0)
        poseAdd(r, 'head', 0.05 * sh, -0.2 * sh, 0)
        nudge(r, 'hips', 0, -0.04 * sh, 0.06 * sh)
      }
      // (The sculpted one's: its pane swells at the shot, its boots stay flat)
      scaleBone(r, 'pane', 1 + 0.1 * sh, 1 + 0.1 * sh, 1)
      plantFeet(r, 1, 0.05 * m.startle)
      break
    }
    case 'shade': {
      const s = e.shade!
      const leap = shadeLeaping(e)
      const act: ShadeAct = leap ? (e.st < SHADE_CROUCH ? 'crouch' : 'strike')
        : e.attack === 'dash' && e.state === 'tele' ? 'draw' : e.attack === 'dash' && e.state === 'act' ? 'dash'
        : e.state === 'tele' ? 'windup' : e.state === 'act' ? 'slash' : e.state === 'recover' ? 'recover' : 'idle'
      const k = leap ? (e.st < SHADE_CROUCH ? e.st / SHADE_CROUCH : (e.st - SHADE_CROUCH) / (e.teleDur - SHADE_CROUCH))
        : e.state === 'tele' ? e.st / e.teleDur : e.state === 'act' ? e.st / SHADE_SLASH_T : e.state === 'recover' ? e.st / (e.attack === 'leap' ? SHADE_LAND_RECOVER : SHADE_RECOVER) : 0
      // The crouch squashes it too; a landing springs it back.
      const sq = Math.max(s.squash, act === 'crouch' ? 0.7 * Math.min(1, k) : 0)
      poseShade(r, act, Math.min(1, Math.max(0, k)), sq, e.elite ? 1.18 : 1, t, m)
      break
    }
    case 'ember':
      poseEmber(r, e.b, e.state === 'act' ? 1 : 0, t, m)
      break
    case 'spotter': {
      // The pool in the root's frame (the root stands at the body, turned to
      // its yaw; the mission lifts it by its floor after this)
      const s = e.spot!
      const sc = r.root.scale.x
      const sx = s.px + (s.x - s.px) * alpha - x
      const sz = s.pz + (s.z - s.pz) * alpha - z
      const cy = Math.cos(e.yaw)
      const sy = Math.sin(e.yaw)
      const lx = sx * cy - sz * sy
      const lz = sx * sy + sz * cy
      const ly = s.y - (y + (e.floor ?? 0))
      const lampY = SPOTTER_LENS.y * sc
      const lampZ = SPOTTER_LENS.z * sc
      const lock = e.state === 'tele' ? Math.min(1, e.st / e.teleDur) : s.strike ? 1 : 0
      poseSpotter(r, Math.atan2(lampY - ly, Math.max(0.2, lz - lampZ)), lock, s.lamp, t, m)
      aimSearchBeam(s.beam, 0, lampY, lampZ, lx, ly, lz, SPOT_R, lock, s.lamp, s.glare)
      break
    }
    case 'mole':
      poseMole(r, e.buried ? 0 : e.state === 'idle' || e.state === 'alert' ? 0.75 : e.a, t * (e.state === 'act' ? 28 : 8), t, m, moleLungePose(e))
      break
    case 'heli':
      // m.tilt: the state's tilt, eased (no pops at tele/act), plus airspeed
      poseHeli(r, t, m.tilt, t * (stunned ? 4 : 28) + m.roll, m)
      break
    case 'hopper':
      // Attack squashes as before, engage hops on the AI's own hop clock
      // (m.squash, eased into a telegraph that starts mid-hop)
      poseHopper(r, m.squash, t, m)
      break
    case 'roller':
      // Wheel = telegraph revs (e.a) + distance rolled (m.roll); eased lean
      poseRoller(r, e.a, t, m.tilt, m)
      break
    case 'iceGolem':
      drawIce(e, time)
      break
    case 'brute':
      // Punches per arm and the slam come eased from m (armL / armR / slam)
      poseBrute(r, t, m.walk, 0, 0, m.slam, m)
      break
    case 'turret':
      poseTurret(r, 0.35, e.a, m)
      break
    case 'golem': {
      const k = e.golem!.unfold
      poseGolem(r, k, m.armR, m.slam, m.tilt, t, m)
      // Asleep it is crate-sized and casts no blob (a crate has none); both
      // grow in as it unfolds
      if (e.elite) r.root.scale.setScalar(1 + 0.18 * k)
      // …unless a crane holds it: its shadow shows where it will come down.
      if (e.hang !== undefined) e.shadow.scale.setScalar(sh * 1.5)
      else if (k < 0.02) e.shadow.visible = false
      else e.shadow.scale.setScalar(sh * Math.min(1, k * 1.5))
      break
    }
  }
  if (stunned) {
    // Eased in and out: the wobble never switches on or off in one frame
    const k = Math.min(1, e.st / 0.1) * Math.min(1, Math.max(0, e.stunT) / 0.1)
    e.root.rotation.z = Math.sin(time * 18) * 0.08 * k
  } else {
    e.root.rotation.z = 0
  }
  // Ring position above the enemy
  if (e.ring.visible) e.ring.position.set(x, y + (e.rig.height + (e.rig.crown ?? 0) * 0.5) * (e.elite ? 1.18 : 1) + 0.45, z)
}
