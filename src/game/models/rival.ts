import { Group, type Material } from 'three'
import { RigBuilder, sph, torus, cap, rcone, type Rig, type V3, pose, nudge, scaleBone } from './kit'
import { PAL } from './palette'
import {
  fluxHead, fluxFist, FLUX_HEAD, blob, pill, oval, clathe, hexGlow, busterProfile, busterSlot, muzzleRing, heroGloss,
  type HeroColors, type Ring
} from './hero'

/**
 * ─── The Crimson (#221, #222) ───────────────────────────────────────────────
 *
 * Flux grown up. He wears Flux's own head — the same dome, visor band, face
 * window and jaw shell — in crimson with teal eyes, on an adult's body: long
 * legs into flared boots, a V-shaped chest with the hex reactor, broad swept
 * pauldrons, a long golden mane, a green brow gem, finned thruster pack. Like
 * Flux he fights with an ARM CANNON (Flux's own barrel, bigger, in crimson):
 * charged shots and the Core Masters' weapons copied the way Flux copies
 * them; the left arm carries a shield that parries. Seen only through a
 * window (`sim/stages/windowShow.ts`); nothing of him is a machine in the sim.
 */

export const RIVAL_COLORS = {
  armor: '#d9222f',
  deep: '#8a0f20',
  trim: '#f6f4f8',
  gold: '#ffc233',
  hair: '#ffd558',
  hairDeep: '#f0a12c',
  gem: '#35ffa2',
  core: '#5cf2ff',
  flame: '#ffb040'
}

/** Rig height (m): an adult next to Flux's metre and a half. */
export const RIVAL_HEIGHT = 2.05
/** His head against Flux's: an adult's, not a chibi's. */
export const RIVAL_HEAD = 0.65
/** The skull's centre over the neck, at Flux's size (`hero.ts`). */
const HC = 0.345

/** What the choreography tells the pose (`world/showFight.ts`). All 0..1 unless said. */
export interface RivalPose {
  /** Running, and the gait phase (rad). */
  run: number
  phase: number
  /** In the air (a bell over a leap). */
  jump: number
  /** Crouched to leap, or squatting out of a landing. */
  crouch: number
  /** The cannon raised at its target, and its pitch (rad, up positive). */
  aim: number
  pitch: number
  /** The charge held in the cannon (the off hand braces it, the body shakes). */
  charge: number
  /** The kick of a shot just fired, falling. */
  recoil: number
  /** The thruster pack's flame. */
  thrust: number
  /** The shield arm up, parrying. */
  guard: number
  /** Kicking off a wall. */
  wall: number
  /** A ground dash: low and stretched. */
  dash: number
  /** A somersault's turn (rad). */
  flip: number
  /** Standing victorious: the cannon raised. */
  triumph: number
  time: number
}

export const newRivalPose = (): RivalPose => ({
  run: 0, phase: 0, jump: 0, crouch: 0, aim: 0, pitch: 0, charge: 0, recoil: 0, thrust: 0, guard: 0, wall: 0, dash: 0, flip: 0, triumph: 0, time: 0
})

/** A lock of the mane: broad at its root, pointed at its tip, hanging down −Y. */
const lock = (r: number, len: number, hex: string, tip: string) => clathe([
  [0, -len, tip], [r * 0.34, -len * 0.82, tip], [r * 0.72, -len * 0.56, hex], [r, -len * 0.24, hex], [r * 0.88, -0.02, hex],
  [r * 0.5, 0.035, hex], [0, 0.05, hex]
], 12)

/** A swept blade: pointed, thin, along +Y from its root. */
const blade = (w: number, len: number, t: number) => blob((v) => {
  const u = (v.y + 1) / 2
  const k = Math.max(0.04, 1 - u * 0.96)
  v.set(v.x * t * (0.5 + 0.5 * k), u * len, v.z * w * k)
}, 12, 10)

export const rivalParts = (c = RIVAL_COLORS): RigBuilder => {
  const b = new RigBuilder()
  const suit = PAL.heroSuit
  const dark = PAL.heroSuitDeep
  b.bone('hips', null, [0, 1.08, 0])
    .bone('spine', 'hips', [0, 0.1, 0])
    .bone('chest', 'spine', [0, 0.2, 0])
    .bone('neck', 'chest', [0, 0.28, 0])
    .bone('head', 'neck', [0, 0.04, 0])
    .bone('tail0', 'neck', [0, 0.24, -0.2])
    .bone('tail1', 'tail0', [0, -0.2, -0.02])
    .bone('tail2', 'tail1', [0, -0.2, -0.01])
    .bone('tail3', 'tail2', [0, -0.19, 0])
    .bone('pack', 'chest', [0, 0.13, -0.19])
    .bone('flameL', 'pack', [-0.085, -0.15, -0.03])
    .bone('flameR', 'pack', [0.085, -0.15, -0.03])
    .bone('shoulderL', 'chest', [-0.33, 0.19, 0])
    .bone('elbowL', 'shoulderL', [0, -0.29, 0])
    .bone('ward', 'elbowL', [0, -0.26, 0.02])
    .bone('shoulderR', 'chest', [0.33, 0.19, 0])
    .bone('elbowR', 'shoulderR', [0, -0.29, 0])
    .bone('muzzle', 'elbowR', [0.035, -0.56, 0])
    .bone('hipL', 'hips', [-0.135, -0.07, 0])
    .bone('kneeL', 'hipL', [-0.008, -0.45, 0])
    .bone('ankleL', 'kneeL', [0, -0.44, 0])
    .bone('hipR', 'hips', [0.135, -0.07, 0])
    .bone('kneeR', 'hipR', [0.008, -0.45, 0])
    .bone('ankleR', 'kneeR', [0, -0.44, 0])

  // ── Pelvis: crimson briefs, a gold belt, a white tasset, a skirt plate each side ──
  b.part('hips', blob((v) => { v.set(v.x * 0.178, v.y * (v.y < 0 ? 0.115 : 0.08), v.z * 0.135) }, 20, 12), c.armor, { p: [0, -0.025, 0] })
  b.part('hips', torus(0.148, 0.022, 8, 28), c.gold, { p: [0, 0.052, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.82, 1] })
  b.part('hips', hexGlow(0.026, 0.02), c.core, { p: [0, 0.052, 0.142], glow: true, outline: false })
  b.part('hips', blade(0.062, 0.2, 0.05), c.trim, { p: [0, 0.025, 0.13], r: [0, Math.PI / 2, Math.PI + 0.001] })
  b.mirror((s) => {
    b.part('hips', blob((v) => { v.set(v.x * 0.045, v.y * 0.12, v.z * 0.1) }, 14, 10), c.deep, { p: [s * 0.2, -0.045, -0.01], r: [0, 0, s * 0.28] })
    b.part('hips', blade(0.05, 0.17, 0.03), c.gold, { p: [s * 0.215, -0.03, -0.03], r: [0, 0, s * (Math.PI - 0.34)] })
  })
  // ── Waist: the segmented dark midriff ──
  b.part('spine', oval(0.118, 0.13, 0.098), suit, { p: [0, 0.05, 0] })
  for (const [y, r] of [[0.015, 0.118], [0.085, 0.112]] as const) b.part('spine', torus(r, 0.009, 4, 28), dark, { p: [0, y, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.84, 1], outline: false })
  // ── Chest: a graphite barrel under a V of crimson plate, white pectorals, the hex reactor ──
  const barrel: Ring[] = ([[0, -0.1], [0.11, -0.095], [0.13, -0.04], [0.17, 0.06], [0.2, 0.15], [0.19, 0.2], [0.13, 0.245], [0.06, 0.265], [0, 0.268]] as Array<[number, number]>)
    .map(([r, y]) => [r, y, suit])
  b.painted('chest', clathe(barrel, 24), { s: [1.05, 1, 0.74] })
  b.part('chest', blob((v) => {
    const wide = 1 + 0.3 * v.y
    v.set(v.x * 0.245 * wide, v.y * 0.13, v.z * (v.z > 0 ? 0.185 : 0.165) * (1 + 0.1 * v.y))
  }, 24, 16), c.armor, { p: [0, 0.12, 0] })
  // The collar and the yoke across the shoulders.
  b.part('chest', torus(0.092, 0.03, 8, 24), c.trim, { p: [0, 0.255, -0.004], r: [Math.PI / 2 + 0.16, 0, 0] })
  b.part('chest', pill(0.05, 0.4, 0.062, 12, 10), c.deep, { p: [0, 0.215, -0.03], r: [0, 0, Math.PI / 2] })
  b.mirror((s) => {
    // White pectoral wings sweeping out from the reactor.
    b.part('chest', blob((v) => { v.set(v.x * 0.098, v.y * 0.032 * (1 - 0.4 * s * v.x), v.z * 0.026) }, 16, 10), c.trim, { p: [s * 0.128, 0.17, 0.16], r: [0.05, s * 0.4, s * 0.34] })
    b.part('chest', blob((v) => { v.set(v.x * 0.05, v.y * 0.012, v.z * 0.014) }, 10, 8), c.gold, { p: [s * 0.095, 0.047, 0.172], r: [0, s * 0.35, s * 0.5] })
  })
  b.part('chest', torus(0.07, 0.019, 6, 6), dark, { p: [0, 0.098, 0.182] })
  b.part('chest', torus(0.088, 0.008, 4, 6), c.gold, { p: [0, 0.098, 0.18], outline: false })
  b.part('chest', hexGlow(0.054, 0.024), c.core, { p: [0, 0.098, 0.184], glow: true, outline: false })

  // ── Neck and head: Flux's head in crimson, teal eyes; a crest, the green brow gem, swept ear blades ──
  b.part('neck', cap(0.056, 0.08), suit, { p: [0, 0.015, -0.01] })
  fluxHead(b, {
    ...FLUX_HEAD,
    main: c.armor,
    visor: ['#08060e', '#1c1a26', '#8a7f86', '#4a4450'],
    glass: '#0f1620',
    lens: [[0, '#ffffff'], [0.34, '#f2ffff'], [0.46, '#a8fff4'], [0.62, '#4ff0e0'], [0.8, '#1fd8d0'], [0.94, '#10b4c4'], [1, '#0e9ab4']],
    halo: [[0, '#0b5f74'], [0.66, '#0b5f74'], [0.76, '#0a475a'], [0.88, '#0d2c3a']]
  })
  // The white crest swept back over the crown, and its crimson keel.
  b.part('head', blade(0.13, 0.66, 0.05), c.trim, { p: [0, HC + 0.28, 0.17], r: [-1.5, 0, 0] })
  b.part('head', blade(0.09, 0.5, 0.03), c.gold, { p: [0, HC + 0.28, 0.02], r: [-1.22, 0, 0] })
  // The brow gem in its gold setting.
  b.part('head', torus(0.062, 0.018, 6, 6), c.gold, { p: [0, HC + 0.2, 0.298], r: [-0.55, 0, 0] })
  b.part('head', oval(0.044, 0.05, 0.03, 12, 10), c.gem, { p: [0, HC + 0.2, 0.3], r: [-0.55, 0, 0], glow: true, outline: false })
  b.mirror((s) => {
    // Blades off the ear pods, swept up and back; a gold chevron on the brow either side.
    b.part('head', blade(0.09, 0.4, 0.036), c.trim, { p: [s * 0.36, HC + 0.04, -0.07], r: [-1.05, 0, -s * 0.42] })
    b.part('head', blob((v) => { v.set(v.x * 0.1, v.y * 0.017, v.z * 0.02) }, 12, 8), c.gold, { p: [s * 0.118, HC + 0.16, 0.31], r: [-0.45, s * 0.36, s * 0.34], outline: false })
  })

  // ── The mane: a gold clasp, then locks flowing in four joints ──
  b.part('tail0', torus(0.062, 0.022, 8, 20), c.gold, { p: [0, 0.02, -0.01], r: [Math.PI / 2 - 0.5, 0, 0] })
  const links: Array<[string, number, number]> = [['tail0', 0.09, 0.31], ['tail1', 0.11, 0.33], ['tail2', 0.1, 0.33], ['tail3', 0.072, 0.38]]
  for (const [bone, r, len] of links) {
    b.painted(bone, lock(r, len, c.hair, bone === 'tail3' ? c.hairDeep : c.hair), { s: [1.15, 1, 0.72] })
    b.mirror((s) => {
      b.painted(bone, lock(r * 0.55, len * 0.96, s > 0 ? c.hair : c.hairDeep, c.hairDeep), { p: [s * r * 0.9, -0.01, 0.012], r: [0.06, 0, s * 0.42], s: [1, 1, 0.7] })
    })
  }

  // ── The thruster pack: a deep case, two gold nozzles, a swept fin each side, the flames ──
  b.part('pack', blob((v) => { v.set(v.x * 0.15, v.y * 0.13, v.z * 0.075) }, 18, 12), c.deep, { p: [0, 0, 0] })
  b.part('pack', oval(0.05, 0.07, 0.03, 12, 8), c.trim, { p: [0, 0.01, -0.065] })
  b.mirror((s, t) => {
    b.part('pack', clathe(([[0, 0.07, c.gold], [0.042, 0.06, c.gold], [0.05, -0.02, c.gold], [0.062, -0.075, c.gold], [0.05, -0.078, dark], [0, -0.05, dark]] as Ring[]).reverse(), 16), '#ffffff', { p: [s * 0.085, -0.085, -0.035] })
    b.part('pack', blade(0.11, 0.42, 0.024), c.trim, { p: [s * 0.12, 0.02, -0.04], r: [-0.55, 0, -s * 0.75] })
    b.part('pack', blade(0.075, 0.3, 0.02), c.armor, { p: [s * 0.13, -0.04, -0.05], r: [-0.9, 0, -s * 1.15] })
    b.part(`flame${t}`, rcone(0.004, 0.046, 0.36, 0.01, 10), c.flame, { p: [0, -0.18, 0], glow: true, outline: false })
    b.part(`flame${t}`, rcone(0.003, 0.028, 0.22, 0.008, 8), '#fff6d0', { p: [0, -0.11, 0.012], glow: true, outline: false })
  })

  // ── Arms: swept pauldrons over dark upper arms ──
  b.mirror((s, t) => {
    b.part(`shoulder${t}`, oval(0.07, 0.07, 0.07, 14, 10), dark)
    b.part(`shoulder${t}`, blob((v) => {
      const out = Math.max(0, s * v.x)
      v.set(v.x * 0.148 * (1 + 0.2 * out), v.y * (v.y > 0 ? 0.11 + 0.035 * out : 0.066), v.z * 0.13)
    }, 20, 14), c.armor, { p: [s * 0.045, 0.02, 0] })
    b.part(`shoulder${t}`, torus(0.125, 0.011, 5, 30), c.gold, { p: [s * 0.05, -0.012, 0], r: [Math.PI / 2, s * 0.08, 0], s: [1.14, 1, 1] })
    b.part(`shoulder${t}`, blade(0.085, 0.17, 0.042), c.trim, { p: [s * 0.13, 0.06, -0.01], r: [-0.15, 0, -s * 0.92] })
    b.part(`shoulder${t}`, oval(0.032, 0.032, 0.012, 10, 8), c.core, { p: [s * 0.07, 0.04, 0.13], r: [-0.2, s * 0.3, 0], glow: true, outline: false })
    b.part(`shoulder${t}`, pill(0.062, 0.09), suit, { p: [0, -0.16, 0] })
    b.part(`elbow${t}`, sph(0.058, 12, 8), dark)
  })
  // Left: a flared crimson gauntlet carrying the shield emitter, the fist.
  const gauntlet: Ring[] = [
    [0, -0.045, c.armor], [0.058, -0.05, c.armor], [0.066, -0.1, c.armor], [0.088, -0.2, c.armor], [0.1, -0.265, c.armor],
    [0.1, -0.265, c.gold], [0.094, -0.285, c.gold], [0.07, -0.292, dark], [0, -0.29, dark]
  ]
  b.painted('elbowL', clathe([...gauntlet].reverse(), 22))
  b.part('elbowL', blob((v) => { v.set(v.x * 0.026, v.y * 0.095, v.z * 0.05) }, 14, 10), c.trim, { p: [-0.082, -0.18, 0.012] })
  b.part('elbowL', oval(0.014, 0.034, 0.024, 10, 8), c.core, { p: [-0.108, -0.18, 0.012], glow: true, outline: false })
  fluxFist(b, 'elbowL', suit, -0.13)
  // Right: Flux's cannon, longer and in crimson, a gold collar and a fin on each flank.
  const cannon: HeroColors = { main: c.armor, accent: c.armor, buster: c.armor, core: c.core }
  const MZ: V3 = [0.035, -0.54, 0]
  // (Longer and leaner than a chibi's drum.)
  const SC: V3 = [0.9, 1.14, 0.9]
  b.painted('elbowR', clathe(busterProfile(cannon), 28), { p: MZ, s: SC })
  b.painted('elbowR', busterSlot(), { p: MZ, s: SC })
  b.part('elbowR', muzzleRing(cannon), c.core, { p: MZ, s: SC, glow: true, outline: false })
  b.part('elbowR', sph(0.064, 14, 10), c.core, { p: [MZ[0], MZ[1] + 0.058, 0], glow: true, outline: false })
  b.part('elbowR', torus(0.145, 0.014, 6, 30), c.gold, { p: [MZ[0], MZ[1] + 0.13, 0], r: [Math.PI / 2, 0, 0] })
  b.part('elbowR', torus(0.112, 0.012, 6, 28), c.trim, { p: [MZ[0], MZ[1] + 0.43, 0], r: [Math.PI / 2, 0, 0] })
  b.mirror((s) => {
    b.part('elbowR', blade(0.05, 0.3, 0.02), c.gold, { p: [MZ[0] + 0.01, MZ[1] + 0.2, s * 0.138], r: [s * 0.18, 0, 0] })
  })

  // ── Legs: armoured thighs, gold knee guards, flared boots over broad feet ──
  b.mirror((s, t) => {
    b.part(`hip${t}`, sph(0.064, 12, 8), dark)
    b.part(`hip${t}`, pill(0.08, 0.3), suit, { p: [0, -0.22, 0] })
    b.part(`hip${t}`, blob((v) => { v.set(v.x * 0.103 * (1 - 0.16 * v.y * -1), v.y * 0.158, v.z * 0.106) }, 18, 14), c.armor, { p: [s * 0.012, -0.21, 0.012] })
    b.part(`hip${t}`, blob((v) => { v.set(v.x * 0.02, v.y * 0.11, v.z * 0.045) }, 10, 8), c.trim, { p: [s * 0.108, -0.2, 0.02] })
    b.part(`knee${t}`, sph(0.07, 12, 8), dark)
    const boot: Ring[] = [
      [0, -0.04, c.armor], [0.072, -0.05, c.armor], [0.082, -0.12, c.armor], [0.103, -0.23, c.armor], [0.126, -0.33, c.armor],
      [0.134, -0.4, c.armor], [0.134, -0.4, c.gold], [0.126, -0.428, c.gold], [0.09, -0.44, dark], [0, -0.442, dark]
    ]
    b.painted(`knee${t}`, clathe([...boot].reverse(), 22), { s: [1, 1, 1.08] })
    // The knee guard: a gold shield rising to a point over the joint.
    b.part(`knee${t}`, blob((v) => { v.set(v.x * 0.062 * (1 - 0.55 * Math.max(0, v.y)), v.y * (v.y > 0 ? 0.12 : 0.062), v.z * 0.036) }, 14, 12), c.gold, { p: [0, 0.0, 0.092], r: [-0.08, 0, 0] })
    b.part(`knee${t}`, blob((v) => { v.set(v.x * 0.03, v.y * 0.13, v.z * 0.02) }, 10, 10), c.trim, { p: [0, -0.22, 0.126], r: [-0.19, 0, 0] })
    b.part(`knee${t}`, oval(0.016, 0.07, 0.03, 10, 8), c.core, { p: [s * 0.128, -0.31, 0], r: [0, 0, s * 0.13], glow: true, outline: false })
    // The foot: Flux's chunky boot, a white toe, a dark sole.
    b.part(`ankle${t}`, blob((v) => {
      const toe = Math.max(0, v.z)
      v.set(v.x * 0.112 * (1 + 0.14 * toe), Math.max(-0.062, v.y * (v.y < 0 ? 0.07 : 0.1)), v.z * (v.z > 0 ? 0.22 : 0.13))
    }, 20, 14), c.armor, { p: [0, -0.036, 0.045] })
    b.part(`ankle${t}`, blob((v) => { v.set(v.x * 0.082, v.y * 0.042, v.z * 0.075) }, 14, 10), c.trim, { p: [0, -0.034, 0.2] })
    b.part(`ankle${t}`, blob((v) => {
      v.set(v.x * 0.119 * (1 + 0.12 * Math.max(0, v.z)), v.y * 0.025, v.z * (v.z > 0 ? 0.24 : 0.136))
    }, 22, 8), dark, { p: [0, -0.095, 0.045] })
  })
  return b
}

export const buildRival = (c = RIVAL_COLORS): Rig => {
  const rig = rivalParts(c).build({ outline: 0.015, height: RIVAL_HEIGHT })
  // Flux's own gloss, so the two read as one make.
  const gloss = heroGloss()
  rig.material.dispose()
  rig.material = gloss
  ;(rig.mesh.material as Material[])[0] = gloss
  rig.bones.head!.scale.setScalar(RIVAL_HEAD)
  // As Flux's rig: authored with its "R" bones at +X (his left when he faces
  // +Z), so the whole body is mirrored once and the cannon rides his right arm.
  const mirror = new Group()
  mirror.scale.x = -1
  for (const child of [...rig.root.children]) mirror.add(child)
  rig.root.add(mirror)
  return rig
}

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k

/** Pose him for this frame. Every channel arrives eased, so nothing pops between moves. */
export const poseRival = (rig: Rig, p: RivalPose): void => {
  const T = p.time
  const run = p.run
  const air = p.jump
  const crouch = p.crouch
  const wall = p.wall
  const dash = p.dash
  const guard = p.guard
  const hold = Math.max(p.aim, p.charge)
  const still = 1 - Math.max(run, air, dash, wall)
  // The body: a breath at rest, a bob at the run, down for the crouch and the dash, shaking on the charge.
  const shake = Math.sin(T * 63) * 0.011 * p.charge
  const breath = Math.sin(T * 2.2)
  nudge(rig, 'hips', shake, 0.012 * breath * still + 0.055 * Math.abs(Math.sin(p.phase)) * run - 0.3 * crouch - 0.4 * dash + 0.06 * air, 0)
  pose(rig, 'hips', 0.16 * run + 0.34 * crouch + 0.62 * dash - 0.2 * air + 0.05 * p.recoil + 0.18 * wall + p.flip, -0.22 * hold + 0.2 * guard, 0)
  pose(rig, 'spine', 0.05 * run - 0.1 * p.recoil + 0.1 * dash, 0.2 * hold - 0.2 * guard, 0)
  pose(rig, 'chest', 0.04 * run - 0.12 * p.recoil + 0.02 * breath * still, 0.12 * hold - 0.18 * guard, 0)
  pose(rig, 'neck', -0.1 * run - 0.45 * dash - 0.2 * crouch - 0.2 * p.pitch * hold - 0.12 * p.triumph, 0.1 * hold + 0.1 * still * Math.sin(T * 0.7) * (1 - hold), 0)
  pose(rig, 'head', 0, 0, 0)
  // The cannon arm: loose at the side, level at the target (pitch following it), kicked by a shot, raised in triumph.
  const high = p.triumph
  const level = Math.max(0, hold - high)
  const relaxed = 1 - Math.max(level, high)
  const up = -Math.PI / 2 - p.pitch
  pose(rig, 'shoulderR',
    relaxed * (-0.14 + 0.5 * Math.sin(p.phase) * run + 0.9 * dash - 0.35 * air + 0.5 * wall) + level * up - 2.85 * high + 0.34 * p.recoil,
    0.1 * level, relaxed * (0.2 + 0.25 * air) + 0.18 * high)
  pose(rig, 'elbowR', relaxed * (-0.34 - 0.4 * run) - 0.06 * level + 0.24 * p.recoil, 0, 0)
  // The off arm: swinging against the stride, bracing the barrel for the charge, thrown out in the air, up for the parry.
  const brace = p.charge * (1 - guard)
  const loose = (1 - guard) * (1 - brace)
  pose(rig, 'shoulderL',
    loose * (-0.62 * Math.sin(p.phase) * run - 0.5 * air + 0.95 * dash - 1.9 * wall - 0.12 * high - 0.08) - 1.12 * brace - 1.45 * guard,
    0.2 * brace + 0.5 * guard,
    loose * (-0.22 - 0.5 * air - 0.28 * high) + 0.3 * brace + 0.12 * guard)
  pose(rig, 'elbowL', loose * (-0.35 - 0.55 * run - 0.45 * air - 0.9 * high) - 1.05 * brace - 1.2 * guard, 0, 0)
  // Legs: a long stride, folded in the leap and the crouch, split in the dash, one foot planted for the wall kick.
  for (const t of ['L', 'R'] as const) {
    const a = t === 'L' ? 0 : Math.PI
    const front = t === 'L'
    const s = front ? -1 : 1
    const sw = Math.sin(p.phase + a) * 0.85 * run
    const lift = Math.max(0, Math.cos(p.phase + a)) * 1.2 * run
    const set = still * (1 - crouch)
    const hipX = sw - 0.75 * crouch - (front ? 0.95 : 0.2) * air - (front ? 1.25 : -0.6) * dash - (front ? 1.35 : 0.1) * wall + (front ? -0.22 : 0.14) * hold * set
    const knee = lift + 0.1 + 1.35 * crouch + (front ? 1.5 : 0.85) * air + (front ? 1.1 : 0.35) * dash + (front ? 1.9 : 0.5) * wall + 0.18 * hold * set
    pose(rig, `hip${t}`, hipX, 0, s * (0.04 + 0.07 * hold * set + 0.05 * crouch))
    pose(rig, `knee${t}`, knee, 0, 0)
    // The foot stays flat on the floor standing, points down in the air.
    pose(rig, `ankle${t}`, lerp(-(hipX + knee) * 0.9, 0.3, Math.max(air, wall)) * (1 - 0.6 * run) - 0.16 * crouch - 0.34 * dash * (front ? 0 : 1), 0, -s * (0.04 + 0.07 * hold * set))
  }
  // The mane streams behind him at speed and in the air, whips with every shot, sways at rest.
  const lag = 0.55 * run + 0.5 * air + 0.9 * dash + 0.4 * p.recoil + 0.35 * wall
  const wave = (k: number): number => Math.sin(T * (2.4 + k) + k) * (0.07 + 0.02 * k + 0.1 * Math.max(run, air, dash))
  pose(rig, 'tail0', 0.28 + lag + wave(0) - p.flip * 0.12, 0, Math.sin(T * 1.7) * 0.1)
  pose(rig, 'tail1', -0.08 + 0.35 * lag + wave(1), 0, Math.sin(T * 2.1 + 1) * 0.12)
  pose(rig, 'tail2', -0.06 + 0.3 * lag + wave(2), 0, Math.sin(T * 2.8 + 2) * 0.12)
  pose(rig, 'tail3', 0.22 * lag + wave(3), 0, Math.sin(T * 3.3 + 3) * 0.1)
  // The pack's flames flare with the thrust (a flicker on top), gone at rest.
  const f = p.thrust > 0.02 ? p.thrust * (0.82 + 0.18 * Math.sin(T * 41)) : 0.0001
  scaleBone(rig, 'flameL', f)
  scaleBone(rig, 'flameR', f * (0.92 + 0.08 * Math.sin(T * 37 + 1)))
}
