import { NG_FOLLOW_CD } from './ngPlus'
import { bossCanStart } from './attackReach'
import { AdditiveBlending, Color, Group, Mesh, MeshBasicMaterial, SphereGeometry } from 'three'
import type { Enemy, World } from './world'
import { BOSSES, type BossDef } from '../data/bosses'
import { buildBossRig, poseBoss, type BossId } from '../models/bosses'
import { newMotion } from '../models/motion'
import { newBossAnim, stepBossAnim } from '../models/bossAnim'
import { makeTeleRing, setTeleRing, makeBlobShadow } from '../fx/markers'
import { scaleDmg, scaleHp } from '../data/enemies'
import { moveCircle, hasLineOfSight, isSolidAt } from '../world/nav'
import type { Pillar } from '../world/levelGen'
import { cellCenter, type Room } from '../world/levelGen'
import { PARRY_WINDOW, stepMotion, keepOffPlayer } from './enemies'
import { PLAYER_R, EYE_H } from './constants'
import { pushHud } from '../state/hud'

/**
 * ─── Core Master AI ──────────────────────────────────────────────────────────
 *
 * Bosses share the enemy record but run their own loop: an intro (drop in,
 * name card, the energy bar filling segment by segment), then a pattern
 * picker — never the same pattern twice in a row — over a small set of attack
 * primitives (volleys, lobs, leaps, dashes, floor waves, shock rings, homing
 * orbs, blinks, beams). At half health the master roars (invulnerable for a
 * beat, a shock ring bursts out) and unlocks its phase-2 patterns and a
 * shorter cooldown.
 */

/** A Core Master's entrance (s): untouchable until it ends, the name card up
 *  until then (`hud.titleHeld`). 2.4 until 2026-12-14: the card had gone at
 *  2.2 s of real time and a shot let go as it went TINKed off. */
export const BOSS_INTRO_T = 2

let nextBossId = 100000

export const createBoss = (id: BossId, level: number, x: number, z: number, room: number): Enemy => {
  const def = BOSSES[id]
  const rig = buildBossRig(id)
  const root = new Group()
  root.add(rig.root)
  rig.root.scale.setScalar(def.scale)
  const hp = scaleHp(def.hp, level)
  const eid = nextBossId++
  return {
    id: eid, kind: 'brute', def, level, elite: false, boss: true, element: def.element,
    // Animation channels: advanced after every tick (`updateBoss`), read by
    // `poseBoss` (the humanoid bosses' idle, gait and eased acts)
    mo: newMotion(eid),
    nameKey: `boss.${id}`,
    x, z, y: 0, px: x, pz: z, py: 0, yaw: 0, vx: 0, vz: 0,
    hp, maxHp: hp, dmg: scaleDmg(def.dmg, level), room, awake: false, state: 'idle', st: 0, cd: 1.2,
    attack: '', step: 0, teleDur: def.tele, teleRed: false, guard: 0, aim: 0, stunT: 0, stunN: 0, stunAge: 99, stunImmune: 0, flash: 0,
    path: null, pathT: 0, walk: 0, anim: 0, a: 0, b: 0, tx: 0, tz: 0, sx: 0, sz: 0, hitPlayer: false,
    rig, root, shadow: makeBlobShadow(def.radius * 1.2), ring: makeTeleRing(), deathT: 0,
    guardBreakT: 0, hurtAt: -10, bossId: id, phase2: false, burnT: 0, burnDps: 0, frozenT: 0, lastWeapon: '',
    // Not in the arena until its entrance: seen through the open shutter,
    // it stood on the floor, then snapped up and dropped in.
    offstage: true
  }
}

const bdef = (e: Enemy): BossDef => e.def as BossDef

const angDiff = (a: number, b: number): number => {
  let d = a - b
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

const faceTo = (e: Enemy, x: number, z: number, rate: number, dt: number): void => {
  const want = Math.atan2(x - e.x, z - e.z)
  e.yaw += Math.max(-rate * dt, Math.min(rate * dt, angDiff(want, e.yaw)))
}

const _o: [number, number] = [0, 0]
const step = (w: World, e: Enemy, dx: number, dz: number): number => {
  const want = Math.hypot(dx, dz)
  if (want < 1e-6) return 1
  moveCircle(w.nav, e.x, e.z, dx, dz, e.def.radius, _o)
  const got = Math.hypot(_o[0] - e.x, _o[1] - e.z)
  e.x = _o[0]
  e.z = _o[1]
  return got / want
}

/** Pattern metadata: telegraph length and whether the ring is red. */
const PATTERN: Record<string, { tele: number; red: boolean }> = {
  charge: { tele: 0.9, red: true },
  scrapToss: { tele: 0.7, red: true },
  stomp: { tele: 0.8, red: true },
  magnetPunch: { tele: 1.0, red: false },
  fireWave: { tele: 0.7, red: true },
  flameBurst: { tele: 0.6, red: false },
  leapSlam: { tele: 0.8, red: true },
  flameRing: { tele: 1.0, red: true },
  iceVolley: { tele: 0.55, red: false },
  iceVolleyBig: { tele: 0.6, red: false },
  freezeFloor: { tele: 0.6, red: true },
  dashSlash: { tele: 0.55, red: false },
  chainBolt: { tele: 0.9, red: false },
  orbStorm: { tele: 0.8, red: false },
  blink: { tele: 0.35, red: false },
  voltRing: { tele: 0.9, red: true },
  featherFan: { tele: 0.6, red: false },
  tornado: { tele: 0.8, red: true },
  dive: { tele: 0.9, red: false },
  featherStorm: { tele: 0.8, red: false },
  lobBarrage: { tele: 0.8, red: true },
  magnetMissiles: { tele: 0.7, red: false },
  polePull: { tele: 0.9, red: true },
  polarStorm: { tele: 0.8, red: false },
  burrow: { tele: 0.6, red: true },
  drillBombs: { tele: 0.7, red: true },
  quake: { tele: 0.9, red: true },
  tidalWave: { tele: 0.8, red: true },
  bubbleVolley: { tele: 0.6, red: false },
  whirlpool: { tele: 1.0, red: true },
  bladeBoomerang: { tele: 0.6, red: false },
  neonVolley: { tele: 0.55, red: false },
  laserGrid: { tele: 0.9, red: true },
  droneSwarm: { tele: 0.6, red: false },
  downdraft: { tele: 0.8, red: true },
  rotorStorm: { tele: 0.8, red: false },
  // #188 Every Master's two charged attacks (`bossSpecial`)
  chargedBlast: { tele: 0.35, red: true },
  homingSalvo: { tele: 0.7, red: false },
  // #211 Each Master's second-stage attack
  whirlwind: { tele: 0.9, red: true },
  fireTornado: { tele: 0.9, red: true },
  absoluteZero: { tele: 0.9, red: true },
  shortCircuit: { tele: 0.7, red: false },
  razorCyclone: { tele: 0.8, red: false },
  scrapStorm: { tele: 0.9, red: false },
  decoyBurrow: { tele: 0.6, red: true },
  floodRise: { tele: 1.2, red: true },
  afterimage: { tele: 0.9, red: false },
  carpetBomb: { tele: 1.0, red: true },
  medley: { tele: 0.9, red: false },
  coreSweep: { tele: 1.2, red: true }
}

/**
 * #188 The charged blast: the Master stops in a shield bubble (untouchable,
 * shots TINK off it) for BLAST_CHARGE s while the ring on the floor fills —
 * then it bursts, BLAST_DMG × its damage on anyone inside its `blast.r`.
 * Neither the shield nor a slide takes it: only running clear does. The
 * tutorial's Master charges BLAST_ONBOARD × longer.
 */
export const BLAST_CHARGE = 3
export const BLAST_ONBOARD = 1.5
export const BLAST_DMG = 1.8
/** The homing salvo's missiles: their spacing (s) and damage (× the Master's). */
const SALVO_GAP = 0.22
/** The share of the widest launch its turn can still bring onto him
 *  (an arc of its turning radius through him) that a salvo goes out at. */
const SALVO_ARC = 0.8
const SALVO_DMG = 0.9

/**
 * #188 Which charged attack the Master's `n`-th attack is (counting from 1),
 * or null for one of its own patterns: the blast every `blast.every`-th, the
 * homing salvo every `homing.every`-th (from the third on; on a clash the
 * blast wins). Every Master's homing cadence is slower than any one of its
 * own patterns comes up, so the cone volleys stay the common shot. The
 * tutorial's Master (`onboard`) keeps both for phase 2.
 */
/** #188 The blast is only committed with Flux this far into its ring
 *  (× `blast.r`): no blast is ever started that cannot reach him. */
export const BLAST_COMMIT = 0.85
export const blastCommitR = (def: BossDef): number => def.blast.r * BLAST_COMMIT
export const blastReaches = (def: BossDef, d: number): boolean => d <= blastCommitR(def)

export const bossSpecial = (def: BossDef, n: number, phase2: boolean, onboard: boolean): 'chargedBlast' | 'homingSalvo' | null => {
  if (onboard && !phase2) return null
  if (n % def.blast.every === 0) return 'chargedBlast'
  if (n % def.homing.every === 3) return 'homingSalvo'
  return null
}

/** The Rotor Master's downdraft: it blows Flux away (m/s, s). */
const DOWNDRAFT_S = 4.4
const DOWNDRAFT_T = 1.6

/** The Tide Master's whirlpool: its pull (m/s, s) and the ring at its end. */
const WHIRL_S = 3.8
const WHIRL_T = 2.2

/** The Drill Master's burrow: how long it tunnels after Flux (s), how fast
 *  (m/s), the warning before it bursts up (s, the marker) and its reach (m). */
const BURROW_T = 1.5
const BURROW_SPEED = 6.5
const BURROW_WARN = 0.7
const BURROW_R = 2.3

/** The Magnet Master's Pole Pull: how long it drags, how hard (m/s — under
 *  Flux's walk, so walking away holds him and a slide breaks free), and the
 *  reach of its clamp at the end. */
const POLE_PULL_T = 1.8
const POLE_PULL_S = 3.4
const POLE_CLAMP_R = 2.4

// ─── #211: each Master's second-stage attack ────────────────────────────────

/** Below half health the new attack takes this share of the picks (the first
 *  after the roar is always it), never twice in a row. */
const FRESH_SHARE = 0.4
/** After the roar (or a landing), the new attack starts within this long (s). */
const FRESH_FIRST_CD = 0.25
/** Seconds before an attack may come again (Absolute Zero is rare by design). */
const FRESH_COOLDOWN: Record<string, number> = { absoluteZero: 20 }
const lastUse = new WeakMap<Enemy, Record<string, number>>()

/** The Scrapper's whirlwind: its speed (m/s; faster than a walk), how fast it
 *  can turn after Flux (rad/s), the blades' reach and how long it hunts (s). */
const WIND_V = 5.5
const WIND_TURN = 1.5
const WIND_R = 2.4
const WIND_T = 4
/** The Blaze Master's fire tornado: the climb, the whirl and a burst's gap (s), its drift (m/s). */
const TORNADO_RISE = 0.6
const TORNADO_SPIN = 4.8
const TORNADO_TICK = 0.6
const TORNADO_DRIFT = 2.2
/** Absolute Zero: how long it freezes Flux (s). */
const FREEZE_S = 3
/** The Volt Master's short circuit: hops, their gap (s) and how near it lands (m). */
const HOPS = 3
const HOP_GAP = 0.45
const HOP_NEAR = 3.2
/** The Tide Master's flood: the wait (s) and how long it stands (s), Flux's walk in it. */
const FLOOD_WAIT = 1.0
const FLOOD_S = 4
const FLOOD_SLOW = 0.6
/** The Neon Master's afterimages: dashes, their gap (s), the blink's distance (m). */
const GHOSTS = 3
const GHOST_GAP = 0.6
const GHOST_FROM = 7
/** The Rotor Master's carpet: bombs a strip, spacing (m), strips' offset (m). */
const CARPET_N = 8
const CARPET_STEP = 2.6
const CARPET_LANE = 5.5
/** Vex's Core sweep: its turn (s) and the beam's length (m). */
const SWEEP_T = 3.5
const SWEEP_LEN = 14

const _dry = new Color('#9dffc2')

/** The cover pillar standing between (ax, az) and (bx, bz), if any. */
const pillarBetween = (w: World, ax: number, az: number, bx: number, bz: number): Pillar | null => {
  const dx = bx - ax
  const dz = bz - az
  const l2 = dx * dx + dz * dz || 1
  for (const c of w.map.pillars) {
    if (c.gone) continue
    const t = Math.max(0, Math.min(1, ((c.x - ax) * dx + (c.z - az) * dz) / l2))
    if (Math.hypot(ax + dx * t - c.x, az + dz * t - c.z) < c.r + 0.35) return c
  }
  return null
}

/** Whether (x, z) is inside `room`'s cells. */
const inRoom = (room: Room | null, x: number, z: number): boolean =>
  !room || (x >= room.x0 * 3 && x < (room.x0 + room.w) * 3 && z >= room.z0 * 3 && z < (room.z0 + room.h) * 3)

/** A free spot `r` m from Flux, near bearing `a` (from him), in the room. */
const spotNear = (w: World, room: Room | null, a: number, r: number): [number, number] | null => {
  const p = w.player
  for (let k = 0; k < 9; k++) {
    const aa = a + Math.ceil(k / 2) * 0.45 * (k % 2 ? 1 : -1)
    const x = p.x + Math.sin(aa) * r
    const z = p.z + Math.cos(aa) * r
    if (inRoom(room, x, z) && !isSolidAt(w.nav, x, z)) return [x, z]
  }
  return null
}

/** The scrap the Magnet Master flings: where each piece starts. */
const scrapQ = new WeakMap<Enemy, Array<{ x: number; y: number; z: number }>>()
/** The Drill Master's decoy trails. */
const decoyQ = new WeakMap<Enemy, Array<{ x: number; z: number }>>()
/** Vex's medley: the attacks still to run (`n` the one running, `gap` the pause before the next). */
const medleyQ = new WeakMap<Enemy, { ids: string[]; n: number; gap: number }>()
/** What the Medley may chain: quick, no stun on the user, none that needs cover or a long wait. */
const MEDLEY_POOL = ['shortCircuit', 'razorCyclone', 'carpetBomb', 'afterimage', 'scrapStorm']

/** The attack that is new in this stage (#211), whether or not it can start now.
 *  (The tutorial's Scrapper has it too: it is the same Master, and the first
 *  fight is where a player meets it.) */
const freshId = (e: Enemy): string | null => {
  const stage = e.bossStage ?? 0
  return e.bossId === 'vexMk1' ? (stage === 1 ? 'medley' : stage >= 2 ? 'coreSweep' : null) : e.phase2 ? bdef(e).stage2 : null
}

/** The attack that is new in this stage (#211), when it can start now. */
const freshAttack = (w: World, e: Enemy, d: number): string | null => {
  const id = freshId(e)
  if (!id || !bossCanStart(w, e.x, e.z, id, d)) return null
  const cd = FRESH_COOLDOWN[id]
  if (cd && w.time - (lastUse.get(e)?.[id] ?? -999) < cd) return null
  return id
}

// ─── Intro / phase control (called by the mission) ──────────────────────────

/** How far above its own height (a flyer's hover) a boss starts its entrance:
 *  above the 4.2 m walls, out of a player's view from the door. */
const DROP_H = 9

/** The entrance: the boss arrives from above the walls (its first appearance)
 *  and lands with a shock ring. The previous pose is the top too, so the
 *  first drawn frame does not blend up from the floor. */
export const startBossIntro = (e: Enemy): void => {
  e.offstage = false
  e.awake = true
  e.state = 'alert'
  e.st = 0
  e.y = bdef(e).fly + DROP_H
  e.py = e.y
  e.px = e.x
  e.pz = e.z
}

/** One boss tick: the AI, then the motion channels (models/motion.ts) from
 *  what the body actually did — the AI below has many early returns — and
 *  the motion layer's springs (models/bossAnim.ts), which only read it. */
export const updateBoss = (w: World, e: Enemy, dt: number, room: Room | null): void => {
  e.mo.pyaw = e.yaw
  bossTick(w, e, dt, room)
  const a = (e.mo.boss ??= newBossAnim(e.id))
  const def = bdef(e)
  const headH = e.rig.height * def.scale * 0.85
  if (e.state === 'dead') {
    // Its death throes: it buckles, folds over, its servos jerking
    stepBossAnim(a, e, e.mo, def.fly, headH, w.player.x, w.player.z, dt)
    return
  }
  // Out of Flux's body, whatever moved it (a leap landing on his spot)
  keepOffPlayer(w, e)
  stepMotion(e, dt)
  stepBossAnim(a, e, e.mo, def.fly, headH, w.player.x, w.player.z, dt)
}

/** Dust kicked out round a landing (deterministic: no dice, so the fight
 *  that follows rolls the same). */
const landDust = (w: World, x: number, z: number, r: number): void => {
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + 0.26
    const sp = 3.2 + (k % 3) * 0.9
    w.fx.emit({
      x: x + Math.sin(a) * r, y: 0.15, z: z + Math.cos(a) * r, vx: Math.sin(a) * sp, vy: 0.9 + (k % 2) * 0.6, vz: Math.cos(a) * sp,
      color: k % 2 ? '#b9a993' : '#8f8375', size: 0.75, sizeEnd: 1.5, life: 0.55, drag: 2.4
    })
  }
}

const bossTick = (w: World, e: Enemy, dt: number, room: Room | null): void => {
  e.px = e.x
  e.pz = e.z
  e.py = e.y
  e.st += dt
  e.anim += dt
  e.flash = Math.max(0, e.flash - dt * 8)
  if (e.state === 'dead') {
    e.deathT += dt
    // A ripple of explosions across the body before the big pop
    if (e.deathT < 1.6 && Math.random() < dt * 14) {
      const s = bdef(e).scale
      w.fx.orbBurst(e.x + (Math.random() - 0.5) * 1.4 * s, e.y + Math.random() * 2 * s, e.z + (Math.random() - 0.5) * 1.4 * s, bdef(e).color, 0.6)
      w.shake(0.12)
    }
    return
  }
  const d = Math.hypot(w.player.x - e.x, w.player.z - e.z)
  const def = bdef(e)
  const fly = def.fly

  if (e.state === 'idle') return
  if (e.state === 'alert') {
    // Intro: drop in from above, land with a shock ring.
    const k = Math.min(1, e.st / 0.8)
    e.y = fly + (1 - k * k) * DROP_H
    if (k >= 1 && e.a === 0) {
      e.a = 1
      w.shocks.spawn(e.x, 0.05, e.z, 4, def.color, 0.5)
      w.fx.sparks(e.x, 0.3, e.z, def.color, 24, 8, 0.24)
      if (fly === 0) landDust(w, e.x, e.z, 0.9 * def.scale)
      w.shake(0.5)
      w.sfx('stomp', e.x, e.z)
    }
    faceTo(e, w.player.x, w.player.z, 6, dt)
    if (e.st >= BOSS_INTRO_T + (e.beatHold ?? 0)) {
      e.beatHold = 0
      e.state = 'engage'
      e.st = 0
      e.a = 0
      e.cd = 0.8
    }
    return
  }
  // The bubble only ever holds through its own charge (#188)
  if (e.bossShield && (e.state !== 'act' || e.attack !== 'chargedBlast')) e.bossShield = 0
  e.stunAge += dt
  e.stunImmune = Math.max(0, e.stunImmune - dt)
  if (e.state === 'stun') {
    e.stunT -= dt
    e.y += (fly - e.y) * Math.min(1, dt * 6)
    if (e.stunT <= 0) {
      e.state = 'engage'
      e.st = 0
      e.cd = Math.max(e.cd, 0.4)
    }
    return
  }
  // Phase 2: roar (invulnerable beat) + ring burst
  if (!e.phase2 && e.hp < e.maxHp * 0.5 && (e.state === 'engage' || e.state === 'recover')) {
    e.phase2 = true
    e.newSeen = false
    e.state = 'act'
    e.attack = 'roar'
    e.st = 0
    e.ring.visible = false
    pushHud({ t: 'flash', color: def.color, strength: 0.35 })
    w.sfx('bossIntro', e.x, e.z)
    return
  }

  switch (e.state) {
    case 'engage': {
      e.y += (fly + Math.sin(e.anim * 2) * (fly > 0 ? 0.25 : 0) - e.y) * Math.min(1, dt * 4)
      faceTo(e, w.player.x, w.player.z, 5, dt)
      // The next attack is its charged blast (#188): it walks in until Flux
      // is well inside the ring before it commits (`blastReaches`).
      const next = bossSpecial(def, (e.bossN ?? 0) + 1, e.phase2, !!e.onboard)
      const blastDue = next === 'chargedBlast'
      // Hold mid range with a lazy strafe (closer while its blast waits)
      const lo = blastDue ? 0 : def.range[0]
      const hi = blastDue ? Math.min(def.range[1], blastCommitR(def) * 0.8) : def.range[1]
      const px = w.player.x
      const pz = w.player.z
      const nx = (e.x - px) / (d || 1)
      const nz = (e.z - pz) / (d || 1)
      let mx = 0
      let mz = 0
      if (d > hi) { mx -= nx; mz -= nz }
      else if (d < lo) { mx += nx; mz += nz }
      const s = Math.sin(e.anim * 0.7 + e.id) > 0 ? 1 : -1
      mx += -nz * s * 0.7
      mz += nx * s * 0.7
      const ml = Math.hypot(mx, mz)
      if (ml > 0.01) {
        step(w, e, (mx / ml) * def.speed * dt, (mz / ml) * def.speed * dt)
      }
      e.cd -= dt
      // Every few attacks a charged one (#188). A blast only when he is
      // inside its ring: out of it, it stays due (the count waits) and an
      // ordinary pattern comes meanwhile, which does not count either.
      const blastWaits = blastDue && !blastReaches(def, d)
      const special = e.cd <= 0 && !blastWaits ? next : null
      // Only a pattern that reaches him from here (#180): none does, and it
      // keeps closing in (the strafe above walks it into its band).
      const pool = e.cd <= 0 && !special ? (e.phase2 ? [...def.patterns, ...def.patterns2] : def.patterns).filter(a => bossCanStart(w, e.x, e.z, a, d)) : []
      // #211 The attack new to this stage: first after the roar, then often.
      const fresh = !special && e.cd <= 0 ? freshAttack(w, e, d) : null
      const wantFresh = !!fresh && (!e.newSeen || (Math.random() < FRESH_SHARE && e.attack !== fresh))
      if (special || wantFresh || pool.length) {
        let pick = special ?? (wantFresh ? fresh! : pool[Math.floor(Math.random() * pool.length)]!)
        if (!special && !wantFresh && pick === e.attack && pool.length > 1) pick = pool[(pool.indexOf(pick) + 1) % pool.length]!
        if (pick === fresh) {
          e.newSeen = true
          const u = lastUse.get(e) ?? {}
          u[pick] = w.time
          lastUse.set(e, u)
        }
        if (!blastWaits) e.bossN = (e.bossN ?? 0) + 1
        const meta = PATTERN[pick] ?? { tele: 0.8, red: false }
        e.attack = pick
        e.teleDur = meta.tele * (e.phase2 ? 0.85 : 1) * (e.tempo ?? 1)
        e.teleRed = meta.red
        e.state = 'tele'
        e.st = 0
        e.step = 0
        e.hitPlayer = false
        // Aim now: leaps/lobs commit to where the player stood at the wind-up
        e.tx = w.player.x
        e.tz = w.player.z
        if (pick === 'stomp' || pick === 'leapSlam') w.markers.spawn(e.tx, e.tz, 2.8, e.teleDur + 0.75, e)
      }
      break
    }
    case 'tele': {
      faceTo(e, w.player.x, w.player.z, e.attack === 'charge' || e.attack === 'dashSlash' ? 3 : 7, dt)
      if (e.attack === 'dive' || e.attack === 'carpetBomb') e.y += (4 - e.y) * Math.min(1, dt * 3)
      const pw = Math.min(0.5, PARRY_WINDOW / e.teleDur)
      setTeleRing(e.ring, e.st / e.teleDur, e.teleRed, pw, 1.4 * def.scale)
      if (e.st >= e.teleDur) {
        e.state = 'act'
        e.st = 0
        e.step = 0
        e.a = 0
        e.b = 0
        e.sx = e.x
        e.sz = e.z
        e.ring.visible = false
      }
      break
    }
    case 'act':
      if (runPattern(w, e, dt, d, room)) {
        e.state = 'recover'
        e.st = 0
      }
      break
    case 'recover': {
      e.y += (fly - e.y) * Math.min(1, dt * 5)
      faceTo(e, w.player.x, w.player.z, 4, dt)
      if (e.st > (e.phase2 ? 0.45 : 0.7)) {
        e.state = 'engage'
        e.st = 0
        e.cd = def.cooldown * (e.phase2 ? 0.7 : 1) * (0.8 + Math.random() * 0.4) * (e.tempo ?? 1)
        // New Game+: now and then the next attack comes straight away.
        if (e.followUp && Math.random() < e.followUp) e.cd = Math.min(e.cd, NG_FOLLOW_CD)
        // The roar is over and the new attack has not been seen: it comes now.
        if (!e.newSeen && freshId(e)) e.cd = Math.min(e.cd, FRESH_FIRST_CD)
      }
      break
    }
  }
  if (e.state !== 'tele') e.ring.visible = false
}

// ─── Patterns ────────────────────────────────────────────────────────────────

/** Fire a fan of `n` shots over `spread` radians toward the player. */
const volley = (w: World, e: Enemy, n: number, spread: number, speed: number, dmgMul: number, y = 1.2): void => {
  const base = Math.atan2(w.player.x - e.x, w.player.z - e.z)
  const s = bdef(e).scale
  for (let k = 0; k < n; k++) {
    const a = base + (n === 1 ? 0 : (k / (n - 1) - 0.5) * spread)
    w.fireEnemyShot(e, e.x + Math.sin(a) * 0.8 * s, y * s, e.z + Math.cos(a) * 0.8 * s, Math.sin(a), (EYE_H - 0.45 - y * s) / 14, Math.cos(a), speed, Math.round(e.dmg * dmgMul))
  }
  w.sfx('enemyShot', e.x, e.z)
}

/** Leap to (tx, tz) over `dur`; returns true on landing (with ring + AoE). */
const leap = (w: World, e: Enemy, dur: number, height: number, color: string): boolean => {
  const k = Math.min(1, e.st / dur)
  const nx = e.sx + (e.tx - e.sx) * k
  const nz = e.sz + (e.tz - e.sz) * k
  step(w, e, nx - e.x, nz - e.z)
  e.y = Math.sin(k * Math.PI) * height + bdef(e).fly
  if (k >= 1) {
    w.shocks.spawn(e.x, 0.05, e.z, 3.2, color, 0.45)
    w.fx.sparks(e.x, 0.3, e.z, color, 20, 8, 0.24)
    landDust(w, e.x, e.z, 0.8 * bdef(e).scale)
    w.shake(0.5)
    w.sfx('stomp', e.x, e.z)
    if (Math.hypot(w.player.x - e.x, w.player.z - e.z) < 2.8 + PLAYER_R) {
      w.hitPlayer(e, Math.round(e.dmg * 1.3), { blockable: false, fromX: e.x, fromZ: e.z, kind: 'aoe' })
    }
    return true
  }
  return false
}

const melee = (w: World, e: Enemy, reach: number, dmgMul: number): void => {
  const d = Math.hypot(w.player.x - e.x, w.player.z - e.z)
  const ang = Math.abs(angDiff(Math.atan2(w.player.x - e.x, w.player.z - e.z), e.yaw))
  w.sfx('punch', e.x, e.z)
  if (d < reach + PLAYER_R && ang < 1.2) {
    w.hitPlayer(e, Math.round(e.dmg * dmgMul), { blockable: true, fromX: e.x, fromZ: e.z, kind: 'melee' })
  }
}

/** Scratch for the blast ring's colour (no allocation per blast). */
const _blastCol = new Color()

const lightning = (w: World, ax: number, ay: number, az: number, bx: number, by: number, bz: number, color: string): void => {
  const n = Math.max(6, Math.round(Math.hypot(bx - ax, bz - az) * 2.5))
  for (let k = 0; k <= n; k++) {
    const t = k / n
    const j = k === 0 || k === n ? 0 : 0.35
    w.fx.emit({
      x: ax + (bx - ax) * t + (Math.random() - 0.5) * j, y: ay + (by - ay) * t + (Math.random() - 0.5) * j,
      z: az + (bz - az) * t + (Math.random() - 0.5) * j, color, size: 0.35, sizeEnd: 0.1, life: 0.2
    })
  }
}

/** Run the current pattern; return true when it is finished. Vex's medley
 *  (#211) runs two others one after the other under its own name. */
const runPattern = (w: World, e: Enemy, dt: number, d: number, room: Room | null): boolean => {
  const q = medleyQ.get(e)
  // A medley cut short (stunned, parried) leaves its queue behind: another attack now owns the boss.
  if (q && e.attack !== 'medley' && !q.ids.includes(e.attack)) medleyQ.delete(e)
  if (!q || !medleyQ.has(e)) return runOne(w, e, dt, d, room)
  if (q.gap > 0) {
    q.gap -= dt
    if (q.gap <= 0) {
      e.attack = q.ids[q.n]!
      e.st = 0
      e.step = 0
      e.a = 0
      e.b = 0
      e.hitPlayer = false
    }
    return false
  }
  if (!runOne(w, e, dt, d, room)) return false
  q.n++
  if (q.n >= q.ids.length) {
    medleyQ.delete(e)
    e.attack = 'medley'
    return true
  }
  q.gap = 0.6
  return false
}

const runOne = (w: World, e: Enemy, dt: number, d: number, room: Room | null): boolean => {
  const def = bdef(e)
  const s = def.scale
  const p = w.player
  switch (e.attack) {
    case 'roar': {
      if (e.step === 0) {
        e.step = 1
        w.spawnRing(e, e.x, e.z, 10, 12, Math.round(e.dmg * 0.9), def.color)
        w.shake(0.6)
      }
      e.flash = 0.6 + Math.sin(e.st * 30) * 0.4
      const over = e.st > 1.3 + (e.beatHold ?? 0)
      if (over) e.beatHold = 0
      return over
    }
    case 'charge': {
      if (e.step === 0) {
        const dx = p.x - e.x
        const dz = p.z - e.z
        const l = Math.hypot(dx, dz) || 1
        e.tx = dx / l
        e.tz = dz / l
        e.step = 1
        w.sfx('dash', e.x, e.z)
      }
      const frac = step(w, e, e.tx * 13 * dt, e.tz * 13 * dt)
      if (!e.hitPlayer && d < e.def.radius + PLAYER_R + 0.2) {
        e.hitPlayer = true
        // A perfect block stops the charge cold: the parry stuns the boss (#172).
        if (w.hitPlayer(e, Math.round(e.dmg * 1.2), { blockable: false, parryable: true, fromX: e.x, fromZ: e.z, kind: 'melee' }) === 'parry') return false
      }
      if (frac < 0.4 && e.st > 0.1) {
        w.fx.sparks(e.x + e.tx, 1, e.z + e.tz, '#ffe07a', 20, 7)
        w.shake(0.35)
        w.sfx('bonk', e.x, e.z)
        e.state = 'stun'
        e.stunT = 1.7
        e.st = 0
        pushHud({ t: 'text', x: e.x, y: 2.8, z: e.z, key: 'combat.dizzy', color: '#ffe07a' })
        return false
      }
      return e.st > 1.6
    }
    case 'scrapToss':
    case 'lobBarrage': {
      const n = e.attack === 'lobBarrage' ? 5 : 3
      const due = e.step * 0.15
      if (e.step < n && e.st >= due) {
        const ang = Math.atan2(p.x - e.x, p.z - e.z) + Math.PI / 2
        const off = (e.step - (n - 1) / 2) * 2.2
        const tx = p.x + Math.sin(ang) * off
        const tz = p.z + Math.cos(ang) * off
        w.markers.spawn(tx, tz, 1.9, 1.05)
        w.lobShell(e, tx, tz, 1.0, Math.round(e.dmg * 0.9))
        w.sfx('lob', e.x, e.z)
        e.step++
      }
      return e.st > n * 0.15 + 0.3
    }
    case 'stomp':
      return leap(w, e, 0.75, 3.8, def.color)
    case 'leapSlam': {
      if (e.step === 0 && leap(w, e, 0.7, 3.4, def.color)) {
        e.step = 1
        w.spawnRing(e, e.x, e.z, 8, 8, Math.round(e.dmg * 0.8), def.color)
      }
      return e.step === 1 && e.st > 0.9
    }
    case 'magnetPunch': {
      if (e.step === 0) {
        // Lunge in, then swing
        const dx = p.x - e.x
        const dz = p.z - e.z
        const l = Math.hypot(dx, dz) || 1
        if (l > 2.6) step(w, e, (dx / l) * 10 * dt, (dz / l) * 10 * dt)
        if (l <= 2.6 || e.st > 0.5) {
          e.step = 1
          melee(w, e, 3.2, 1.4)
        }
        return false
      }
      return e.st > 0.8
    }
    case 'droneSwarm':
    case 'rotorStorm': {
      // Little drones that home on Flux: five (a storm: two waves and a ring).
      const storm = e.attack === 'rotorStorm'
      const n = storm ? 10 : 5
      if (e.step < n && e.st >= e.step * 0.12 + (storm && e.step >= 5 ? 0.6 : 0)) {
        const a = Math.atan2(p.x - e.x, p.z - e.z) + ((e.step % 5) - 2) * 0.5
        w.fireOrb(e, e.x + Math.sin(a) * s, 1.8 * s, e.z + Math.cos(a) * s, 5.8, Math.round(e.dmg * 0.65))
        if (storm && e.step === 4) w.spawnRing(e, e.x, e.z, 8, 9, Math.round(e.dmg * 0.8), '#b8ff5a')
        e.step++
      }
      return e.st > n * 0.12 + (storm ? 1.1 : 0.4)
    }
    case 'downdraft': {
      // The fans roar: Flux is blown back across the arena, a gust wave
      // with him to slide under.
      if (e.step === 0) {
        e.step = 1
        w.pull?.(e.x, e.z, -DOWNDRAFT_S, DOWNDRAFT_T)
        const a = Math.atan2(p.x - e.x, p.z - e.z)
        w.spawnWave(e, e.x + Math.sin(a), e.z + Math.cos(a), Math.sin(a), Math.cos(a), 8, 1.2, 22, Math.round(e.dmg * 0.9), '#ffe9a0')
        w.sfx('gust', e.x, e.z)
      }
      if (Math.random() < 0.7) {
        const a = Math.atan2(p.x - e.x, p.z - e.z) + (Math.random() - 0.5)
        w.fx.emit({ x: e.x + Math.sin(a) * 1.5, y: 0.4 + Math.random() * 1.8, z: e.z + Math.cos(a) * 1.5, vx: Math.sin(a) * 9, vz: Math.cos(a) * 9, color: '#ffffff', size: 0.3, sizeEnd: 0.05, life: 0.45 })
      }
      return e.st > DOWNDRAFT_T
    }
    case 'bladeBoomerang': {
      // Out past Flux, and back the same way: dodge it twice (or block).
      if (e.step === 0) {
        e.step = 1
        const dx = p.x - e.x
        const dz = p.z - e.z
        const l = Math.hypot(dx, dz) || 1
        e.tx = e.x + (dx / l) * (l + 4)
        e.tz = e.z + (dz / l) * (l + 4)
        w.fireEnemyShot(e, e.x + (dx / l) * s, 1.2 * s, e.z + (dz / l) * s, dx / l, 0, dz / l, 15, Math.round(e.dmg * 0.85))
        w.sfx('dash', e.x, e.z)
      }
      if (e.step === 1 && e.st >= 0.75) {
        e.step = 2
        const dx = e.x - e.tx
        const dz = e.z - e.tz
        const l = Math.hypot(dx, dz) || 1
        w.fireEnemyShot(e, e.tx, 1.2 * s, e.tz, dx / l, 0, dz / l, 15, Math.round(e.dmg * 0.85))
      }
      return e.st > 1.3
    }
    case 'neonVolley':
      if (e.step < 2 && e.st >= e.step * 0.35) {
        volley(w, e, 5, 1.1, 13, 0.7)
        e.step++
      }
      return e.st > 0.9
    case 'laserGrid': {
      // Rings out from the Master, and a cross of waves along the floor.
      if (e.step < 3 && e.st >= e.step * 0.5) {
        if (e.step === 1) {
          for (let k = 0; k < 4; k++) {
            const a = (k * Math.PI) / 2 + Math.atan2(p.x - e.x, p.z - e.z)
            w.spawnWave(e, e.x + Math.sin(a), e.z + Math.cos(a), Math.sin(a), Math.cos(a), 7, 1.0, 20, Math.round(e.dmg * 0.9), '#ff3fd2')
          }
        } else w.spawnRing(e, e.x, e.z, 8, 10, Math.round(e.dmg * 0.85), '#3ff4ff')
        e.step++
      }
      return e.st > 1.6
    }
    case 'tidalWave': {
      // Two walls of water along the floor, a beat apart: slide under.
      if (e.step < 2 && e.st >= e.step * 0.6) {
        const a = Math.atan2(p.x - e.x, p.z - e.z) + (e.step === 0 ? -0.12 : 0.12)
        w.spawnWave(e, e.x + Math.sin(a) * 1.2, e.z + Math.cos(a) * 1.2, Math.sin(a), Math.cos(a), 7.5, 1.3, 24, Math.round(e.dmg * 1.05), '#5fd2ff')
        w.sfx('dash', e.x, e.z)
        e.step++
      }
      return e.st > 1.5
    }
    case 'bubbleVolley': {
      // Slow bubbles that drift after Flux: four, a fan.
      if (e.step < 4 && e.st >= e.step * 0.14) {
        const a = Math.atan2(p.x - e.x, p.z - e.z) + (e.step - 1.5) * 0.4
        w.fireOrb(e, e.x + Math.sin(a) * s, 1.4 * s, e.z + Math.cos(a) * s, 4.6, Math.round(e.dmg * 0.75))
        e.step++
      }
      return e.st > 0.9
    }
    case 'whirlpool': {
      // The arena swirls round the Master: Flux is drawn in; at the end a
      // ring bursts out from it.
      if (e.step === 0) {
        e.step = 1
        w.pull?.(e.x, e.z, WHIRL_S, WHIRL_T)
        w.sfx('alert', e.x, e.z)
      }
      if (Math.random() < 0.7) {
        const a = e.st * 6 + Math.random() * 6.28
        const r = 1.5 + Math.random() * 4
        w.fx.emit({ x: e.x + Math.cos(a) * r, y: 0.2, z: e.z + Math.sin(a) * r, vx: -Math.sin(a) * 3, vz: Math.cos(a) * 3, color: Math.random() < 0.5 ? '#5fd2ff' : '#bff0ff', size: 0.35, sizeEnd: 0.05, life: 0.5 })
      }
      if (e.step === 1 && e.st >= WHIRL_T) {
        e.step = 2
        w.spawnRing(e, e.x, e.z, 9, 9, Math.round(e.dmg * 0.9), '#5fd2ff')
      }
      return e.st > WHIRL_T + 0.5
    }
    case 'fireWave':
    case 'tornado': {
      const n = e.attack === 'fireWave' ? (e.phase2 ? 3 : 1) : 2
      const due = e.step * (e.attack === 'tornado' ? 0.55 : 0.12)
      if (e.step < n && e.st >= due) {
        const base = Math.atan2(p.x - e.x, p.z - e.z)
        const a = e.attack === 'tornado' ? base + (e.step === 0 ? -0.15 : 0.15) : base + (n === 1 ? 0 : (e.step - 1) * 0.45)
        const color = e.attack === 'fireWave' ? '#ff7a2a' : '#bffff2'
        w.spawnWave(e, e.x + Math.sin(a) * 1.2, e.z + Math.cos(a) * 1.2, Math.sin(a), Math.cos(a),
          e.attack === 'fireWave' ? 9 : 6.5, e.attack === 'fireWave' ? 1.4 : 0.95, 24, Math.round(e.dmg * 1.1), color)
        w.sfx('dash', e.x, e.z)
        e.step++
      }
      return e.st > n * 0.5 + 0.2
    }
    case 'flameBurst':
      if (e.step === 0) { volley(w, e, 5, 1.0, 11, 0.8); e.step = 1 }
      return e.st > 0.4
    case 'flameRing': {
      const due = e.step * 0.55
      if (e.step < 2 && e.st >= due) {
        w.spawnRing(e, e.x, e.z, 7, 9, Math.round(e.dmg * 0.9), '#ff7a2a')
        e.step++
      }
      return e.st > 1.3
    }
    case 'iceVolley':
    case 'iceVolleyBig': {
      const n = e.attack === 'iceVolley' ? 3 : 5
      if (e.step < n && e.st >= e.step * 0.12) {
        volley(w, e, 1, 0, 17, 0.75)
        e.step++
      }
      return e.st > n * 0.12 + 0.2
    }
    case 'freezeFloor': {
      if (e.step === 0) {
        e.step = 1
        const pts: Array<[number, number]> = [[p.x, p.z], [p.x + 2.4, p.z + 1.2], [p.x - 2.2, p.z - 1.4]]
        for (const [x, z] of pts) {
          w.markers.spawn(x, z, 1.6, 1.0)
          w.lobShell(e, x, z, 0.95, Math.round(e.dmg * 0.9))
        }
      }
      return e.st > 1.1
    }
    case 'dashSlash': {
      if (e.step === 0) {
        const dx = p.x - e.x
        const dz = p.z - e.z
        const l = Math.hypot(dx, dz) || 1
        if (l > 1.9) step(w, e, (dx / l) * 17 * dt, (dz / l) * 17 * dt)
        if (Math.random() < 0.7) w.fx.emit({ x: e.x, y: 0.8 * s, z: e.z, color: def.color, size: 0.9, sizeEnd: 0.1, life: 0.25 })
        if (l <= 1.9 || e.st > 0.55) {
          e.step = 1
          melee(w, e, 2.6, 1.1)
        }
        return false
      }
      return e.st > 0.7
    }
    case 'chainBolt': {
      if (e.step === 0) {
        e.step = 1
        lightning(w, e.x, e.y + def.aimY * s, e.z, p.x, EYE_H - 0.4, p.z, '#fff27a')
        w.sfx('crit', e.x, e.z)
        if (hasLineOfSight(w.nav, e.x, e.z, p.x, p.z)) {
          w.hitPlayer(e, Math.round(e.dmg * 1.1), { blockable: true, fromX: e.x, fromZ: e.z, kind: 'shot' })
        }
      }
      return e.st > 0.35
    }
    case 'orbStorm': {
      if (e.step < 4 && e.st >= e.step * 0.15) {
        const a = Math.atan2(p.x - e.x, p.z - e.z) + (e.step - 1.5) * 0.5
        w.fireOrb(e, e.x + Math.sin(a) * s, 1.6 * s, e.z + Math.cos(a) * s, 5.5, Math.round(e.dmg * 0.8))
        e.step++
      }
      return e.st > 0.8
    }
    case 'blink': {
      if (e.step === 0) {
        e.step = 1
        w.fx.riseRing(e.x, 0.2, e.z, def.color, 0.9, 16)
        // Reappear somewhere in the room 5–9 m from the player
        if (room) {
          for (let tries = 0; tries < 12; tries++) {
            const i = room.x0 + Math.floor(Math.random() * room.w)
            const j = room.z0 + Math.floor(Math.random() * room.h)
            const x = cellCenter(i)
            const z = cellCenter(j)
            const dd = Math.hypot(x - p.x, z - p.z)
            if (dd > 5 && dd < 10 && !isSolidAt(w.nav, x, z)) {
              e.x = e.px = x
              e.z = e.pz = z
              break
            }
          }
        }
        w.fx.riseRing(e.x, 0.2, e.z, def.color, 0.9, 16)
        w.sfx('beamIn', e.x, e.z)
        e.cd = 0.15
      }
      return e.st > 0.25
    }
    case 'voltRing': {
      const due = e.step * 0.6
      if (e.step < 2 && e.st >= due) {
        w.spawnRing(e, e.x, e.z, 8, 10, Math.round(e.dmg * 0.9), '#fff27a')
        e.step++
      }
      return e.st > 1.4
    }
    case 'featherFan':
      if (e.step === 0) { volley(w, e, 7, 1.4, 12, 0.7); e.step = 1 }
      return e.st > 0.4
    case 'featherStorm': {
      if (e.step < 3 && e.st >= e.step * 0.3) {
        volley(w, e, 5, 1.2, 12, 0.65)
        e.step++
      }
      return e.st > 1.0
    }
    case 'magnetMissiles':
    case 'polarStorm': {
      // Horseshoes that home: three (a storm: two rounds of four with a
      // ring between).
      const storm = e.attack === 'polarStorm'
      const n = storm ? 8 : 3
      const gap = 0.18
      if (e.step < n && e.st >= e.step * gap + (storm && e.step >= 4 ? 0.5 : 0)) {
        const a = Math.atan2(p.x - e.x, p.z - e.z) + ((e.step % 4) - 1.5) * 0.45
        w.fireOrb(e, e.x + Math.sin(a) * s, 1.5 * s, e.z + Math.cos(a) * s, 6.2, Math.round(e.dmg * 0.8))
        if (storm && e.step === 3) w.spawnRing(e, e.x, e.z, 8, 9, Math.round(e.dmg * 0.8), '#5a8cff')
        e.step++
      }
      return e.st > n * gap + (storm ? 0.9 : 0.3)
    }
    case 'polePull': {
      // The poles light, the floor between hums: Flux is dragged in. At the
      // end the clamp shuts on whoever is close.
      if (e.step === 0) {
        e.step = 1
        w.pull?.(e.x, e.z, POLE_PULL_S, POLE_PULL_T)
        w.sfx('alert', e.x, e.z)
      }
      if (Math.random() < 0.6) {
        const k = Math.random()
        const red = Math.random() < 0.5
        w.fx.emit({ x: e.x + (p.x - e.x) * k, y: 0.3 + Math.random() * 1.6, z: e.z + (p.z - e.z) * k, vx: (e.x - p.x) * 0.6, vz: (e.z - p.z) * 0.6, color: red ? '#ff4a5e' : '#5a8cff', size: 0.25, sizeEnd: 0.04, life: 0.35 })
      }
      if (e.step === 1 && e.st >= POLE_PULL_T) {
        e.step = 2
        w.shocks.spawn(e.x, 0.05, e.z, POLE_CLAMP_R, def.color, 0.35)
        w.sfx('punch', e.x, e.z)
        if (d < POLE_CLAMP_R + PLAYER_R) w.hitPlayer(e, Math.round(e.dmg * 1.3), { blockable: true, fromX: e.x, fromZ: e.z, kind: 'melee' })
      }
      return e.st > POLE_PULL_T + 0.35
    }
    case 'burrow':
    case 'decoyBurrow': {
      // #211 The decoy burrow: two false dust trails run after Flux from the same spot; only the real one bursts up (its ring marks it).
      const decoy = e.attack === 'decoyBurrow'
      const BT = decoy ? BURROW_T + 0.5 : BURROW_T
      // Down into the floor (untouchable), a dust trail chasing Flux; the
      // marker shows where it will burst up, then it does.
      if (e.step === 0) {
        e.step = 1
        e.a = 0
        e.buried = true
        w.fx.sparks(e.x, 0.3, e.z, '#8a6a52', 20, 6, 0.3)
        w.sfx('stomp', e.x, e.z)
        if (decoy) decoyQ.set(e, [{ x: e.x, z: e.z }, { x: e.x, z: e.z }])
      }
      if (e.step === 1) {
        const fakes = decoy ? decoyQ.get(e) : undefined
        if (fakes) {
          for (let k = 0; k < fakes.length; k++) {
            const f = fakes[k]!
            const a = k * 2.4 + 1.1 + e.st * 1.2
            const gx = p.x + Math.cos(a) * 3.5 - f.x
            const gz = p.z + Math.sin(a) * 3.5 - f.z
            const gl = Math.hypot(gx, gz) || 1
            f.x += (gx / gl) * BURROW_SPEED * dt
            f.z += (gz / gl) * BURROW_SPEED * dt
            if (Math.random() < 0.7) w.fx.emit({ x: f.x + (Math.random() - 0.5) * 1.2, y: 0.1, z: f.z + (Math.random() - 0.5) * 1.2, vy: 1.5 + Math.random() * 1.5, color: Math.random() < 0.5 ? '#8a6a52' : '#c9b08a', size: 0.5, sizeEnd: 0.1, life: 0.55, gravity: 3 })
          }
        }
        const dx = p.x - e.x
        const dz = p.z - e.z
        const l = Math.hypot(dx, dz)
        if (l > 0.3) step(w, e, (dx / l) * BURROW_SPEED * dt, (dz / l) * BURROW_SPEED * dt)
        if (Math.random() < 0.7) w.fx.emit({ x: e.x + (Math.random() - 0.5) * 1.2, y: 0.1, z: e.z + (Math.random() - 0.5) * 1.2, vy: 1.5 + Math.random() * 1.5, color: Math.random() < 0.5 ? '#8a6a52' : '#c9b08a', size: 0.5, sizeEnd: 0.1, life: 0.55, gravity: 3 })
        if (e.st >= BT - BURROW_WARN && e.a === 0) {
          e.a = 1
          w.markers.spawn(e.x, e.z, BURROW_R, BURROW_WARN + 0.2, e)
        }
        if (e.st >= BT) {
          e.step = 2
          e.a = 0
          e.buried = false
          for (const f of fakes ?? []) {
            w.fx.sparks(f.x, 0.4, f.z, '#8a6a52', 14, 5, 0.25)
            w.sfx('stomp', f.x, f.z)
          }
          w.shocks.spawn(e.x, 0.05, e.z, BURROW_R + 0.6, def.color, 0.45)
          w.fx.sparks(e.x, 0.5, e.z, '#ffd35a', 26, 9, 0.28)
          w.shake(0.5)
          w.sfx('stomp', e.x, e.z)
          if (d < BURROW_R + PLAYER_R) w.hitPlayer(e, Math.round(e.dmg * 1.3), { blockable: false, fromX: e.x, fromZ: e.z, kind: 'aoe' })
        }
        return false
      }
      return e.st > BT + 0.5
    }
    case 'drillBombs': {
      // Two bombs lobbed either side of Flux, then one at him.
      const n = 3
      if (e.step < n && e.st >= e.step * 0.22) {
        const ang = Math.atan2(p.x - e.x, p.z - e.z) + Math.PI / 2
        const off = e.step === 2 ? 0 : (e.step === 0 ? -2.4 : 2.4)
        const tx = p.x + Math.sin(ang) * off
        const tz = p.z + Math.cos(ang) * off
        w.markers.spawn(tx, tz, 1.9, 1.05)
        w.lobShell(e, tx, tz, 1.0, Math.round(e.dmg * 0.95))
        w.sfx('lob', e.x, e.z)
        e.step++
      }
      return e.st > n * 0.22 + 0.4
    }
    case 'quake': {
      // The mine shakes: two rings, and rock falls round Flux.
      if (e.step < 2 && e.st >= e.step * 0.7) {
        w.spawnRing(e, e.x, e.z, 8, 10, Math.round(e.dmg * 0.85), '#ffc21a')
        w.shake(0.45)
        if (e.step === 0) {
          for (let k = 0; k < 4; k++) {
            const a = Math.random() * Math.PI * 2
            const r = 1.5 + Math.random() * 3
            const tx = p.x + Math.cos(a) * r
            const tz = p.z + Math.sin(a) * r
            w.markers.spawn(tx, tz, 1.6, 1.2)
            w.lobShell(e, tx, tz, 1.1, Math.round(e.dmg * 0.8))
          }
        }
        e.step++
      }
      return e.st > 1.7
    }
    case 'whirlwind': {
      // #211 The Scrapper hunts Flux in a spin of blades, faster than a walk but slow to turn: a sidestep does not lose it, a slide through it or a perfect block does. Into a wall, it is dizzy.
      if (e.step === 0) {
        e.step = 1
        e.a = Math.atan2(p.x - e.x, p.z - e.z)
        e.b = 0
        w.sfx('dash', e.x, e.z)
      }
      const want = Math.atan2(p.x - e.x, p.z - e.z)
      e.a += Math.max(-WIND_TURN * dt, Math.min(WIND_TURN * dt, angDiff(want, e.a)))
      const sp = Math.min(WIND_V, 2.5 + e.st * 3.5)
      const got = step(w, e, Math.sin(e.a) * sp * dt, Math.cos(e.a) * sp * dt)
      e.yaw += 16 * dt
      if (Math.random() < 0.9) {
        const a = Math.random() * Math.PI * 2
        w.fx.emit({ x: e.x + Math.sin(a) * WIND_R * 0.9, y: 0.4 + Math.random() * 1.4, z: e.z + Math.cos(a) * WIND_R * 0.9, vx: Math.cos(a) * 4, vz: -Math.sin(a) * 4, color: Math.random() < 0.5 ? '#ffe07a' : '#d8dde6', size: 0.4, sizeEnd: 0.08, life: 0.3 })
      }
      e.b -= dt
      if (e.b <= 0 && d < WIND_R + PLAYER_R) {
        e.b = 1
        if (w.hitPlayer(e, Math.round(e.dmg * 1.2), { blockable: false, parryable: true, fromX: e.x, fromZ: e.z, kind: 'melee' }) === 'parry') return false
      }
      if (got < 0.35 && e.st > 0.5) {
        w.fx.sparks(e.x + Math.sin(e.a), 1, e.z + Math.cos(e.a), '#ffe07a', 20, 7)
        w.shake(0.35)
        w.sfx('bonk', e.x, e.z)
        e.state = 'stun'
        e.stunT = 1.4
        e.st = 0
        pushHud({ t: 'text', x: e.x, y: 2.8, z: e.z, key: 'combat.dizzy', color: '#ffe07a' })
        return false
      }
      return e.st > WIND_T
    }
    case 'fireTornado': {
      // #211 The Blaze Master leaps up and whirls toward Flux, throwing fire in eight spokes every beat (a turn on each), every third beat one aimed at him; it ends in a slam and a breather.
      if (e.step === 0) {
        e.step = 1
        w.sfx('dash', e.x, e.z)
      }
      const t = e.st - TORNADO_RISE
      if (t < 0) {
        e.y += (3 - e.y) * Math.min(1, dt * 8)
        return false
      }
      if (t < TORNADO_SPIN) {
        e.y += (3 - e.y) * Math.min(1, dt * 6)
        if (d > 1.5) step(w, e, ((p.x - e.x) / d) * TORNADO_DRIFT * dt, ((p.z - e.z) / d) * TORNADO_DRIFT * dt)
        e.yaw += 14 * dt
        if (t >= e.a * TORNADO_TICK) {
          const k = e.a
          e.a++
          for (let n = 0; n < 8; n++) {
            const a = k * 0.39 + (n * Math.PI) / 4
            w.spawnWave(e, e.x + Math.sin(a) * 1.2, e.z + Math.cos(a) * 1.2, Math.sin(a), Math.cos(a), 6, 0.7, 13, Math.round(e.dmg * 0.7), '#ff7a2a')
          }
          if ((k + 1) % 3 === 0) {
            const a = Math.atan2(p.x - e.x, p.z - e.z)
            w.spawnWave(e, e.x + Math.sin(a) * 1.2, e.z + Math.cos(a) * 1.2, Math.sin(a), Math.cos(a), 8.5, 0.9, 16, Math.round(e.dmg * 0.9), '#ffd24a')
          }
          w.sfx('dash', e.x, e.z)
        }
        return false
      }
      if (e.step === 1) {
        e.step = 2
        e.y = def.fly
        w.spawnRing(e, e.x, e.z, 8, 6, Math.round(e.dmg * 0.9), '#ff7a2a')
        landDust(w, e.x, e.z, 1.2)
        w.shake(0.5)
        w.sfx('stomp', e.x, e.z)
        e.state = 'stun'
        e.stunT = 1.2
        e.st = 0
      }
      return false
    }
    case 'absoluteZero': {
      // #211 The Frost Master's cold snap: the whole room, in sight of it. A pillar between them takes the hit (and a crack), nothing else saves Flux; frozen for FREEZE_S s, a hit breaks the ice.
      if (e.step === 0) {
        e.step = 1
        w.shocks.spawn(e.x, 0.05, e.z, 16, '#9fe8ff', 0.6)
        w.fx.orbBurst(e.x, 1.4 * s, e.z, '#bff3ff', 2.4)
        pushHud({ t: 'flash', color: '#bff3ff', strength: 0.3 })
        w.shake(0.5)
        w.sfx('explode', e.x, e.z)
        const cover = pillarBetween(w, e.x, e.z, p.x, p.z)
        if (cover) {
          w.crackPillar?.(cover.x, cover.z)
          w.fx.sparks(cover.x, 1.4, cover.z, '#bff3ff', 18, 5, 0.25)
        } else if (w.hitPlayer(e, Math.round(e.dmg * 0.6), { blockable: false, fromX: e.x, fromZ: e.z, kind: 'aoe', blast: true }) !== 'parry') {
          w.freezePlayer?.(FREEZE_S)
        }
      }
      return e.st > 1.6
    }
    case 'shortCircuit': {
      // #211 The Volt Master blinks in beside Flux three times, a small arc from each landing: hard to dodge, easy to block, and it ends next to him.
      if (e.step < HOPS && e.st >= e.step * HOP_GAP) {
        const k = e.step
        const spot = spotNear(w, room, Math.atan2(e.x - p.x, e.z - p.z) + [0, 2.1, -2.1][k]!, HOP_NEAR)
        w.fx.riseRing(e.x, 0.2, e.z, def.color, 0.8, 14)
        if (spot) {
          e.x = e.px = spot[0]
          e.z = e.pz = spot[1]
        }
        e.yaw = Math.atan2(p.x - e.x, p.z - e.z)
        w.fx.riseRing(e.x, 0.2, e.z, def.color, 0.8, 14)
        w.sfx('beamIn', e.x, e.z)
        lightning(w, e.x, e.y + def.aimY * s, e.z, p.x, EYE_H - 0.4, p.z, '#fff27a')
        w.sfx('crit', e.x, e.z)
        w.hitPlayer(e, Math.round(e.dmg * 0.35), { blockable: true, fromX: e.x, fromZ: e.z, kind: 'shot' })
        e.step++
      }
      return e.st > HOPS * HOP_GAP + 0.3
    }
    case 'razorCyclone': {
      // #211 The Gale Master spins up three blades, then flings them: they curve after Flux (a block takes them, a late slide breaks the lock).
      if (e.st < 1) {
        e.yaw += 12 * dt
        for (let k = 0; k < 3; k++) {
          const a = e.st * 9 + k * 2.094
          w.fx.emit({ x: e.x + Math.sin(a) * 2.8, y: 1.2 * s, z: e.z + Math.cos(a) * 2.8, color: '#b8ff5a', size: 0.7, sizeEnd: 0.2, life: 0.16 })
        }
        return false
      }
      if (e.step === 0) {
        e.step = 1
        const base = Math.atan2(p.x - e.x, p.z - e.z)
        for (let k = 0; k < 3; k++) {
          const a = base + (k - 1) * 0.9
          if (w.fireMissile) w.fireMissile(e, e.x + Math.sin(a) * s, 1.4 * s, e.z + Math.cos(a) * s, Math.sin(a), Math.cos(a), 10, 1.5, Math.round(e.dmg * 0.9), '#b8ff5a')
        }
        if (!w.fireMissile) volley(w, e, 3, 1.8, 11, 0.9)
        w.sfx('enemyShot', e.x, e.z)
      }
      return e.st > 1.5
    }
    case 'scrapStorm': {
      // #211 The Magnet Master rips the arena's crates and barrels off the floor (scrap from the walls when there are none) and hurls them at Flux, one after another.
      if (e.step === 0) {
        e.step = 1
        const list = [...(w.takeArenaCrates?.() ?? [])]
        const r = room
        const corners: Array<[number, number]> = r
          ? [[(r.x0 + 1.5) * 3, (r.z0 + 1.5) * 3], [(r.x0 + r.w - 1.5) * 3, (r.z0 + 1.5) * 3], [(r.x0 + 1.5) * 3, (r.z0 + r.h - 1.5) * 3], [(r.x0 + r.w - 1.5) * 3, (r.z0 + r.h - 1.5) * 3]]
          : [[e.x - 6, e.z], [e.x + 6, e.z], [e.x, e.z - 6]]
        for (let k = 0; list.length < 3 && k < corners.length; k++) list.push({ x: corners[k]![0], y: 0, z: corners[k]![1] })
        scrapQ.set(e, list)
        for (const c of list) w.fx.sparks(c.x, c.y + 1, c.z, '#8fb0ff', 12, 4, 0.2)
        w.sfx('alert', e.x, e.z)
      }
      const list = scrapQ.get(e) ?? []
      if (e.b < list.length && e.st >= 0.5 + e.b * 0.4) {
        const c = list[e.b]!
        const dx = p.x - c.x
        const dz = p.z - c.z
        const l = Math.hypot(dx, dz) || 1
        const y = c.y + 1.2
        const dy = (p.y ?? 0) + EYE_H - 0.45 - y
        w.fireEnemyShot(e, c.x, y, c.z, dx / l, dy / l, dz / l, 10, Math.round(e.dmg))
        w.fx.sparks(c.x, y, c.z, '#8fb0ff', 10, 5, 0.2)
        w.sfx('enemyShot', c.x, c.z)
        e.b++
      }
      return e.st > 0.5 + Math.max(3, list.length) * 0.4 + 0.5
    }
    case 'floodRise': {
      // #211 The Tide Master floods the floor for FLOOD_S s: Flux wades (slow) everywhere but beside a cover pillar, and the Master presses in, a bubble every beat.
      if (e.step === 0) {
        e.step = 1
        w.sfx('gust', e.x, e.z)
        w.shake(0.4)
        pushHud({ t: 'flash', color: '#5fd2ff', strength: 0.2 })
        for (const c of w.map.pillars) if (!c.gone) w.markers.spawn(c.x, c.z, 2, FLOOD_WAIT + FLOOD_S, null, _dry)
      }
      if (room && Math.random() < 0.9) {
        w.fx.emit({ x: (room.x0 + Math.random() * room.w) * 3, y: 0.1, z: (room.z0 + Math.random() * room.h) * 3, vy: 1.2, color: Math.random() < 0.5 ? '#5fd2ff' : '#bff0ff', size: 0.5, sizeEnd: 0.1, life: 0.5 })
      }
      const t = e.st - FLOOD_WAIT
      if (t >= 0 && t < FLOOD_S) {
        let dry = false
        for (const c of w.map.pillars) if (!c.gone && Math.hypot(c.x - p.x, c.z - p.z) < 2) dry = true
        if (!dry) w.slowPlayer?.(FLOOD_SLOW, 0.2)
        if (d > 2.5) step(w, e, ((p.x - e.x) / d) * def.speed * 1.4 * dt, ((p.z - e.z) / d) * def.speed * 1.4 * dt)
        if (t >= e.a * 1.4 && e.a < 3) {
          e.a++
          const a = Math.atan2(p.x - e.x, p.z - e.z)
          w.fireOrb(e, e.x + Math.sin(a) * s, 1.4 * s, e.z + Math.cos(a) * s, 4.6, Math.round(e.dmg * 0.75))
        }
      }
      return e.st > FLOOD_WAIT + FLOOD_S + 0.3
    }
    case 'afterimage': {
      // #211 The Neon Master blinks in on three sides and dashes at Flux each time: two afterimages that sting, then the real cut.
      if (e.step < GHOSTS) {
        const k = e.step
        if (e.a === 0 && e.st >= k * GHOST_GAP) {
          e.a = 1
          e.b = 0
          const spot = spotNear(w, room, Math.atan2(e.x - p.x, e.z - p.z) + [0, 2.3, -2.3][k]!, GHOST_FROM)
          w.fx.riseRing(e.x, 0.2, e.z, def.color, 0.8, 14)
          if (spot) {
            e.x = e.px = spot[0]
            e.z = e.pz = spot[1]
          }
          e.yaw = Math.atan2(p.x - e.x, p.z - e.z)
          w.fx.riseRing(e.x, 0.2, e.z, def.color, 0.8, 14)
          w.sfx('dash', e.x, e.z)
        }
        if (e.a === 1) {
          e.b += dt
          const dd = Math.hypot(p.x - e.x, p.z - e.z) || 1
          if (dd > 1.9) step(w, e, ((p.x - e.x) / dd) * 18 * dt, ((p.z - e.z) / dd) * 18 * dt)
          if (Math.random() < 0.8) w.fx.emit({ x: e.x, y: 0.8 * s, z: e.z, color: def.color, size: 0.9, sizeEnd: 0.1, life: 0.25 })
          if (dd <= 1.9 || e.b > 0.45) {
            melee(w, e, 2.6, k < GHOSTS - 1 ? 0.4 : 1.2)
            e.a = 0
            e.step++
          }
        }
        return false
      }
      return e.st > (GHOSTS - 1) * GHOST_GAP + 0.9
    }
    case 'carpetBomb': {
      // #211 The Rotor Master climbs and carpets three strips across the arena over Flux; each bomb is marked a second ahead.
      if (e.step === 0) {
        e.step = 1
        e.tx = (p.x - e.x) / (d || 1)
        e.tz = (p.z - e.z) / (d || 1)
        e.sx = p.x
        e.sz = p.z
        w.sfx('gust', e.x, e.z)
      }
      e.y += (4 - e.y) * Math.min(1, dt * 3)
      if (e.b < CARPET_N && e.st >= e.b * 0.11) {
        const along = (e.b - (CARPET_N - 1) / 2) * CARPET_STEP
        for (const lane of [-CARPET_LANE, 0, CARPET_LANE]) {
          const x = e.sx + e.tx * along - e.tz * lane
          const z = e.sz + e.tz * along + e.tx * lane
          w.markers.spawn(x, z, 1.3, 1.0)
          w.lobShell(e, x, z, 1.0, Math.round(e.dmg * 0.9))
        }
        w.sfx('lob', e.x, e.z)
        e.b++
      }
      return e.st > CARPET_N * 0.11 + 1.2
    }
    case 'medley': {
      // #211 Vex chains two of the Masters' new attacks (see `runPattern`).
      const ids = [...MEDLEY_POOL]
      const first = ids.splice(Math.floor(Math.random() * ids.length), 1)[0]!
      const second = ids[Math.floor(Math.random() * ids.length)]!
      medleyQ.set(e, { ids: [first, second], n: 0, gap: 0 })
      e.attack = first
      e.st = 0
      e.step = 0
      e.a = 0
      e.b = 0
      return false
    }
    case 'coreSweep': {
      // #211 A beam from the Core sweeps all the way round the ring: a line on the floor shows where it starts, then a slide through it (or standing out of its reach) is the answer.
      if (e.step === 0) {
        e.step = 1
        e.c0 = Math.atan2(p.x - e.x, p.z - e.z)
        w.sfx('alert', e.x, e.z)
      }
      const dir = (e.bossN ?? 0) % 2 ? 1 : -1
      const t = e.st - 0.6
      const ang = (e.c0 ?? 0) + dir * Math.max(0, t / SWEEP_T) * Math.PI * 2
      const live = t >= 0 && t < SWEEP_T
      if (e.st < 0.6 + SWEEP_T) {
        const n = Math.round(SWEEP_LEN * 1.2)
        for (let k = 1; k <= n; k++) {
          const r = (k / n) * SWEEP_LEN
          w.fx.emit({ x: e.x + Math.sin(ang) * r, y: 0.3 + (live ? 0.6 : 0), z: e.z + Math.cos(ang) * r, color: live ? '#ff4a5e' : '#ffb0b8', size: live ? 0.5 : 0.25, sizeEnd: 0.05, life: 0.12 })
        }
      }
      if (live && !e.hitPlayer && d < SWEEP_LEN && Math.abs(angDiff(Math.atan2(p.x - e.x, p.z - e.z), ang)) < 0.1 + 0.8 / Math.max(2, d)) {
        e.hitPlayer = true
        w.hitPlayer(e, Math.round(e.dmg * 1.1), { blockable: false, fromX: e.x, fromZ: e.z, kind: 'aoe' })
      }
      return e.st > 0.6 + SWEEP_T + 0.3
    }
    case 'chargedBlast': {
      // #188 It stops in its bubble, energy drawn in off the floor as the
      // ring fills; then the burst. Only out of the ring is safe.
      const charge = BLAST_CHARGE * (e.onboard ? BLAST_ONBOARD : 1)
      const r = def.blast.r
      if (e.step === 0) {
        e.step = 1
        e.bossShield = charge
        w.markers.spawn(e.x, e.z, r, charge, e, _blastCol.set(def.color))
        pushHud({ t: 'text', x: e.x, y: e.y + e.rig.height * s + 0.9, z: e.z, key: 'combat.getClear', color: def.color })
        w.sfx('alert', e.x, e.z)
      }
      if (e.step === 1) {
        e.bossShield = Math.max(0, charge - e.st)
        if (Math.random() < 0.8) {
          const a = Math.random() * Math.PI * 2
          const rr = r * (0.55 + Math.random() * 0.45)
          w.fx.emit({ x: e.x + Math.sin(a) * rr, y: 0.25 + Math.random() * 1.4, z: e.z + Math.cos(a) * rr, vx: -Math.sin(a) * rr * 1.6, vz: -Math.cos(a) * rr * 1.6, color: def.color, size: 0.4, sizeEnd: 0.05, life: 0.55 })
        }
        // A throb that quickens toward the burst
        e.flash = 0.3 + 0.3 * Math.sin(e.st * (6 + e.st * 7))
        if (e.st >= charge) {
          e.step = 2
          e.bossShield = 0
          w.shocks.spawn(e.x, 0.05, e.z, r, def.color, 0.5)
          w.fx.orbBurst(e.x, 1.2 * s, e.z, def.color, 2.2)
          w.fx.sparks(e.x, 0.6, e.z, def.color, 30, 11, 0.3)
          if (def.fly === 0) landDust(w, e.x, e.z, r * 0.6)
          pushHud({ t: 'flash', color: def.color, strength: 0.3 })
          w.shake(0.75)
          w.sfx('explode', e.x, e.z)
          if (d < r + PLAYER_R) w.hitPlayer(e, Math.round(e.dmg * BLAST_DMG), { blockable: false, fromX: e.x, fromZ: e.z, kind: 'aoe', blast: true })
        }
        return false
      }
      return e.st > charge + 0.6
    }
    case 'homingSalvo': {
      // #188 Missiles launched wide either side, curving in after Flux:
      // block them (the shield takes all of it), or slide through one late
      // to break its lock.
      const H = def.homing
      if (e.step < H.n && e.st >= e.step * SALVO_GAP) {
        const side = e.step % 2 ? 1 : -1
        // Never wider than its turn can bring it round onto him: launched
        // 0.9 rad off at close range (inside its turning circle), a missile
        // looped past a Flux who stood still until it burnt out — the Drill
        // Master's (8.5 m/s, 2 rad/s) at its usual 4-5 m never once hit.
        const reach = Math.max(0, Math.hypot(p.x - e.x, p.z - e.z) - s) / (2 * H.speed / H.turn)
        const wide = Math.min(0.9 + 0.25 * Math.floor(e.step / 2), SALVO_ARC * Math.asin(Math.min(1, reach)))
        const a = Math.atan2(p.x - e.x, p.z - e.z) + side * wide
        w.fireMissile?.(e, e.x + Math.sin(a) * s, 1.6 * s, e.z + Math.cos(a) * s, Math.sin(a), Math.cos(a), H.speed, H.turn, Math.round(e.dmg * SALVO_DMG), def.color)
        w.sfx('enemyShot', e.x, e.z)
        e.step++
      }
      return e.st > H.n * SALVO_GAP + 0.4
    }
    case 'dive': {
      if (e.step === 0) {
        const k = Math.min(1, e.st / 0.45)
        const nx = e.sx + (e.tx - e.sx) * k
        const nz = e.sz + (e.tz - e.sz) * k
        step(w, e, nx - e.x, nz - e.z)
        e.y = 4 * (1 - k) + 0.6 * k
        if (k >= 1) {
          e.step = 1
          melee(w, e, 2.4, 1.25)
          w.shocks.spawn(e.x, 0.05, e.z, 2.6, def.color, 0.35)
          landDust(w, e.x, e.z, 0.7 * s)
          w.shake(0.35)
        }
        return false
      }
      e.y += (def.fly - e.y) * Math.min(1, dt * 4)
      return e.st > 0.6
    }
  }
  return true
}

// ─── Visual sync ─────────────────────────────────────────────────────────────

export const syncBossVisual = (e: Enemy, alpha: number): void => {
  const x = e.px + (e.x - e.px) * alpha
  const z = e.pz + (e.z - e.pz) * alpha
  const y = e.py + (e.y - e.py) * alpha
  e.root.position.set(x, y, z)
  e.root.rotation.y = e.yaw
  e.shadow.position.set(x, 0.02, z)
  e.shadow.scale.setScalar(e.def.radius * 1.2 * Math.max(0.4, 1 - y * 0.08))
  e.rig.material.emissive.setScalar(e.flash * 0.5)
  const id = e.bossId!
  const m = e.mo
  const a = m.boss
  if (e.state === 'dead') {
    const k = Math.min(1, e.deathT / 1.6)
    e.root.visible = !e.shattered && e.deathT < 1.7
    e.shadow.visible = e.root.visible
    e.root.rotation.z = Math.sin(e.deathT * 30) * 0.05 * k
    // The motion layer plays its death throes (without it the last pose holds)
    if (a) {
      m.phase = m.pstride + (m.stride - m.pstride) * alpha
      poseBoss(e.rig, id, e.anim, 'stun', 0, m, e)
      placeRoot(e)
    }
    return
  }
  const act = e.state === 'tele' ? 'tele'
    : e.state === 'act' ? (e.y > (bdef(e).fly + 0.5) ? 'air' : 'attack')
      : e.state === 'stun' ? 'stun'
        : e.walk > 0.2 ? 'walk' : 'idle'
  const k = e.state === 'tele' ? Math.min(1, e.st / e.teleDur) : e.state === 'act' ? Math.min(1, e.st / 0.25) : 0
  // The motion layer: the gait phase interpolated to this frame like the
  // position; the humanoid bosses blend it with their act poses (Vex: hover,
  // and the boss as his cue: the coming pattern's weapon, phase-2 damage)
  m.phase = m.pstride + (m.stride - m.pstride) * alpha
  poseBoss(e.rig, id, e.anim, act, k, m, e)
  if (a) placeRoot(e)
  syncShield(e)
  if (e.ring.visible) e.ring.position.set(x, y + e.rig.height * bdef(e).scale + 0.6, z)
}

/** The charged blast's shield bubble (#188): one per Master, made on its
 *  first charge, round its body; it throbs, brightening toward the burst. */
const bubbleGeo = new SphereGeometry(1, 24, 16)
const syncShield = (e: Enemy): void => {
  const on = (e.bossShield ?? 0) > 0
  if (!on && !e.shieldMesh) return
  if (!e.shieldMesh) {
    const def = bdef(e)
    const mat = new MeshBasicMaterial({ color: new Color(def.color), transparent: true, opacity: 0.3, blending: AdditiveBlending, depthWrite: false, toneMapped: false })
    const sm = new Mesh(bubbleGeo, mat)
    const h = e.rig.height * def.scale
    sm.scale.setScalar(Math.max(h * 0.62, def.radius * 1.5))
    sm.position.y = h * 0.5
    sm.renderOrder = 5
    e.root.add(sm)
    e.shieldMesh = sm
  }
  const sm = e.shieldMesh
  sm.visible = on
  if (!on) return
  ;(sm.material as MeshBasicMaterial).opacity = 0.22 + 0.12 * Math.sin(e.anim * 9) + 0.2 * Math.max(0, 1 - (e.bossShield ?? 0))
}

/**
 * The motion layer's whole-body moves (models/bossAnim.ts), on the boss's two
 * groups: the squash of a landing and the stretch of a take-off (the outer
 * group, scaled from the feet), the blink's phase-out (thinned to a line of
 * light and gone for the swap), the burrow's depth and the dive's pitch (the
 * rig inside it). Hit volumes are the sim's, never these.
 */
const placeRoot = (e: Enemy): void => {
  const a = e.mo.boss!
  const fade = e.bossId === 'vexMk1' ? 0 : a.fade
  const sq = a.sq
  const wide = (1 - 0.5 * sq) * (1 - 0.94 * fade)
  e.root.scale.set(wide, (1 + sq) * (1 + 0.35 * fade), wide)
  const r = e.rig.root
  r.position.y = -a.sink
  r.rotation.x = a.pitch.x
  r.visible = fade < 0.97
  if (fade > 0) e.rig.material.emissive.setScalar(Math.max(e.flash * 0.5, fade * 0.9))
  if (a.sink > 0) e.shadow.scale.multiplyScalar(Math.max(0.2, 1 - a.sink / 3))
}

export const bossRoomOf = (rooms: Room[]): Room | null => rooms.find(r => r.role === 'boss') ?? null
