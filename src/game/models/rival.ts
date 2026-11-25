import { RigBuilder, sph, ell, cap, rcone, rbox, type Rig, pose, nudge, scaleBone } from './kit'

/**
 * ─── The Crimson (#221) ─────────────────────────────────────────────────────
 *
 * The tutorial's window shows him. A Flux-alike machine
 * grown up: a tall, long-legged build under crimson armour, white trim, a
 * crested helmet with a green brow gem and a long golden ponytail, a beam
 * saber in the right hand. Taken from the red swordsman of the old
 * hero-shooters (Zero of Mega Man X) in silhouette and palette, never in its
 * parts. Seen only through a window, fighting (`sim/stages/windowShow.ts`);
 * nothing of him is a machine in the sim.
 */

export const RIVAL_COLORS = {
  armor: '#d6232c',
  deep: '#7d1019',
  trim: '#eceff6',
  suit: '#262230',
  hair: '#ffcf4a',
  gem: '#3cff9a',
  eye: '#7ff6ff',
  blade: '#8dffc4'
}

/** Rig height (m): an adult next to Flux's metre. */
export const RIVAL_HEIGHT = 1.85

/** What the choreography tells the pose (`world/showFight.ts`). */
export interface RivalPose {
  /** Running, 0..1, and the gait phase (rad). */
  run: number
  phase: number
  /** Airborne, 0..1 (a bell over the jump). */
  jump: number
  /** Crouched, 0..1. */
  crouch: number
  /** The saber's swing, −1 wound up behind .. +1 through the cut, 0 on guard. */
  swing: number
  /** Standing victorious: the saber raised, 0..1. */
  triumph: number
  time: number
}

export const newRivalPose = (): RivalPose => ({ run: 0, phase: 0, jump: 0, crouch: 0, swing: 0, triumph: 0, time: 0 })

export const rivalParts = (c = RIVAL_COLORS): RigBuilder => {
  const b = new RigBuilder()
  b.bone('hips', null, [0, 0.98, 0])
    .bone('spine', 'hips', [0, 0.1, 0])
    .bone('chest', 'spine', [0, 0.2, 0])
    .bone('head', 'chest', [0, 0.34, 0])
    .bone('tail0', 'head', [0, 0.1, -0.12])
    .bone('tail1', 'tail0', [0, -0.2, -0.03])
    .bone('tail2', 'tail1', [0, -0.2, -0.03])
    .bone('shoulderL', 'chest', [-0.3, 0.2, 0])
    .bone('elbowL', 'shoulderL', [0, -0.28, 0])
    .bone('shoulderR', 'chest', [0.3, 0.2, 0])
    .bone('elbowR', 'shoulderR', [0, -0.28, 0])
    .bone('saber', 'elbowR', [0, -0.32, 0.03])
    .bone('hipL', 'hips', [-0.12, -0.06, 0])
    .bone('kneeL', 'hipL', [0, -0.44, 0])
    .bone('hipR', 'hips', [0.12, -0.06, 0])
    .bone('kneeR', 'hipR', [0, -0.44, 0])

  // Pelvis and waist: a red plate over the dark undersuit.
  b.part('hips', rbox(0.34, 0.16, 0.22, 0.4), c.armor, { p: [0, -0.02, 0] })
  b.part('hips', rbox(0.1, 0.22, 0.05, 0.3), c.trim, { p: [0, -0.1, 0.11] })
  b.part('spine', cap(0.12, 0.14), c.suit, { p: [0, 0.05, 0] })
  // Chest: a broad crimson cuirass, white vents, the green core in its middle.
  b.part('chest', ell(0.27, 0.22, 0.17), c.armor, { p: [0, 0.1, 0] })
  b.part('chest', ell(0.2, 0.05, 0.05), c.trim, { p: [0, 0.2, 0.13], r: [-0.25, 0, 0] })
  b.part('chest', ell(0.17, 0.045, 0.05), c.trim, { p: [0, 0.1, 0.15], r: [-0.12, 0, 0] })
  b.part('chest', sph(0.045, 10, 8), c.gem, { p: [0, 0.0, 0.16], glow: true, outline: false })
  b.part('chest', cap(0.06, 0.1), c.suit, { p: [0, 0.31, 0] })
  // Head: a crimson crested helmet, a dark visor with two cyan eyes, a green brow gem.
  b.part('head', ell(0.125, 0.14, 0.135), c.armor, { p: [0, 0.07, 0] })
  b.part('head', ell(0.09, 0.07, 0.06), c.suit, { p: [0, 0.05, 0.085] })
  b.part('head', ell(0.03, 0.016, 0.02), c.eye, { p: [-0.045, 0.06, 0.12], glow: true, outline: false })
  b.part('head', ell(0.03, 0.016, 0.02), c.eye, { p: [0.045, 0.06, 0.12], glow: true, outline: false })
  b.part('head', sph(0.026, 8, 6), c.gem, { p: [0, 0.145, 0.105], glow: true, outline: false })
  b.part('head', rcone(0.045, 0.01, 0.3, 0.02, 10), c.armor, { p: [0, 0.22, -0.06], r: [-0.65, 0, 0] })
  b.mirror((s) => {
    b.part('head', rcone(0.035, 0.008, 0.18, 0.015, 8), c.trim, { p: [s * 0.125, 0.07, -0.05], r: [-0.9, 0, s * 0.35] })
  })
  // The ponytail: three golden links that trail behind him.
  b.part('tail0', cap(0.052, 0.18), c.hair, { p: [0, -0.1, 0] })
  b.part('tail1', cap(0.044, 0.18), c.hair, { p: [0, -0.1, 0] })
  b.part('tail2', rcone(0.04, 0.008, 0.26, 0.015, 8), c.hair, { p: [0, -0.14, 0], r: [Math.PI, 0, 0] })
  // Arms: pauldrons, dark sleeves, crimson gauntlets, white hands.
  b.mirror((s, t) => {
    b.part(`shoulder${t}`, sph(0.1, 12, 8), c.armor, { p: [s * 0.02, 0.0, 0] })
    b.part(`shoulder${t}`, cap(0.052, 0.2), c.suit, { p: [0, -0.14, 0] })
    b.part(`elbow${t}`, sph(0.056, 10, 8), c.deep, { p: [0, 0, 0] })
    b.part(`elbow${t}`, cap(0.062, 0.2), c.armor, { p: [0, -0.15, 0] })
    b.part(`elbow${t}`, sph(0.058, 10, 8), c.trim, { p: [0, -0.31, 0.01] })
  })
  // The saber: a hilt, and a blade of green light standing up from the fist.
  b.part('saber', cap(0.022, 0.16), c.deep, { p: [0, 0.04, 0.02] })
  b.part('saber', rbox(0.045, 1.0, 0.014, 0.3), c.blade, { p: [0, 0.62, 0.02], glow: true, outline: false })
  // Legs: dark thighs, a crimson knee guard, long crimson boots with white soles.
  b.mirror((s, t) => {
    b.part(`hip${t}`, cap(0.078, 0.3), c.suit, { p: [0, -0.2, 0] })
    b.part(`hip${t}`, rbox(0.17, 0.18, 0.16, 0.4), c.armor, { p: [s * 0.01, -0.1, 0.01] })
    b.part(`knee${t}`, sph(0.07, 10, 8), c.deep, { p: [0, 0, 0] })
    b.part(`knee${t}`, cap(0.068, 0.34), c.armor, { p: [0, -0.22, 0] })
    b.part(`knee${t}`, ell(0.085, 0.05, 0.15), c.trim, { p: [0, -0.46, 0.035] })
  })
  return b
}

export const buildRival = (c = RIVAL_COLORS): Rig => rivalParts(c).build({ outline: 0.018, height: RIVAL_HEIGHT })

export const poseRival = (rig: Rig, p: RivalPose): void => {
  const T = p.time
  const run = p.run
  const air = p.jump
  const crouch = p.crouch
  // The body: a breath at rest, a bob at the run, down for the crouch, up for the leap.
  nudge(rig, 'hips', 0, 0.015 * Math.sin(T * 2.2) * (1 - run) + 0.05 * Math.abs(Math.sin(p.phase)) * run - 0.3 * crouch + 0.1 * air, 0)
  pose(rig, 'hips', 0.12 * run + 0.35 * crouch - 0.2 * air + 0.12 * Math.max(0, p.swing), 0, 0)
  pose(rig, 'spine', 0.06 * run + 0.1 * p.swing, -0.28 * p.swing, 0)
  pose(rig, 'chest', 0.04 * run, -0.2 * p.swing, 0)
  pose(rig, 'head', -0.1 * run - 0.15 * p.triumph, 0.12 * p.swing, 0)
  // The saber arm: on guard (forearm up, blade forward-up), wound up behind, cut through, raised in triumph.
  const guard = 1 - Math.abs(p.swing)
  pose(rig, 'shoulderR', -0.55 * guard - 1.0 * Math.max(0, -p.swing) + 1.0 * Math.max(0, p.swing) - 2.2 * p.triumph, 0, -0.18)
  pose(rig, 'elbowR', -0.9 * guard - 0.4 * Math.max(0, -p.swing) - 0.2 * Math.max(0, p.swing) - 0.3 * p.triumph, 0, 0)
  pose(rig, 'saber', 1.0 * guard + 1.2 * Math.max(0, p.swing) - 0.9 * Math.max(0, -p.swing) - 0.9 * p.triumph, 0, 0)
  // The off arm swings against the stride, and tucks in the leap.
  pose(rig, 'shoulderL', -Math.sin(p.phase) * 0.7 * run - 0.8 * air + 0.5 * p.swing, 0, 0.18)
  pose(rig, 'elbowL', -0.5 - 0.5 * run - 0.5 * air, 0, 0)
  // Legs: a long stride at the run, folded in the leap and the crouch.
  for (const t of ['L', 'R'] as const) {
    const a = t === 'L' ? 0 : Math.PI
    const sw = Math.sin(p.phase + a) * 0.9 * run
    const lift = Math.max(0, Math.cos(p.phase + a)) * 1.1 * run
    pose(rig, `hip${t}`, sw + 0.55 * air * (t === 'L' ? 1 : 0.6) - 0.55 * crouch, 0, 0)
    pose(rig, `knee${t}`, lift + 0.9 * air + 1.0 * crouch, 0, 0)
  }
  // The ponytail streams behind at a run, whips with the swing, sways at rest.
  const lag = 0.6 * run + 0.5 * air + 0.35 * Math.abs(p.swing)
  pose(rig, 'tail0', lag + Math.sin(T * 2.6) * 0.1, 0, Math.sin(T * 1.7) * 0.12)
  pose(rig, 'tail1', 0.25 * lag + Math.sin(T * 3.4 + 1) * 0.12, 0, Math.sin(T * 2.1 + 1) * 0.1)
  pose(rig, 'tail2', 0.2 * lag + Math.sin(T * 4.2 + 2) * 0.14, 0, 0)
  scaleBone(rig, 'chest', 1 + 0.012 * Math.sin(T * 2.2))
}
