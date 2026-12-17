import { BoxGeometry, BufferAttribute, BufferGeometry, Group, Mesh, Sphere, type Material } from 'three'
import { ell, rbox, rcyl, sph, torus, paint, xform, staticProp, type V3 } from './kit'
import { toonVC, glowVC } from './toon'

/**
 * ─── The scrap pup (Event-Analysis 2.1.3; remodelled 2026-12-15, 2026-12-16) ─
 *
 * A little robot dog of salvage, built to be loved at a glance (the owner,
 * 2026-12-15: "make it look more cute"): chibi proportions — a big round
 * head on a small rounded body — a cream face mask with two big glossy eyes
 * (a dark lens, a glowing cyan iris, a white catch-light), pink blush
 * lights, a button nose, floppy ears, an antenna with a glowing bulb, a
 * teal collar with a gold tag and a curly spring tail with a bulb.
 *
 * (Owner, 2026-12-16: its legs never moved as it ran, "low-effort") It
 * DRIVES: the dog's body rides a little tank chassis — a hull with a
 * headlight and two exhaust stacks, and a track down each side, a chain of
 * steel links round a drive sprocket at each end and two road wheels. The
 * chains run and the wheels turn with its speed (`posePup`), the two sides
 * against each other in a spin.
 *
 * It waits behind the tutorial's first door and leads Flux through the walk
 * (#223, `sim/pupGuide.ts`), sitting up where it waits (`posePup`'s `sit`),
 * and lives in the lab after.
 *
 * Built in its own frame: it faces +z, its tracks on y = 0. The parts are
 * kept apart for the z-fighting test (`scrapPupParts`).
 */

const RUST = '#e8823a'
const RUST_DEEP = '#a8501f'
const CREAM = '#f6e6cc'
const STEEL = '#8a96ad'
const DARK = '#232842'
const TEAL = '#2fc7bd'
const GOLD = '#ffcf4a'
const BLUSH = '#ff8fae'
const EYE = '#7ff4ff'
const SHINE = '#ffffff'
const HULL = '#5c6a86'
const LINK = '#3b4256'

/** How high the dog's body sits over its old feet (m): on the hull's deck. */
const LIFT = 0.04
/** The neck on the body, and the tail's root (body frame). */
export const PUP_HEAD_AT: V3 = [0, 0.44 + LIFT, 0.15]
export const PUP_TAIL_AT: V3 = [0, 0.33 + LIFT, -0.2]

/**
 * The tracks (m): their middle off the centre line, the sprockets' centres
 * along z and height, the chain's radius round them, the links' size and
 * count, the road wheels.
 */
export const TRACK = {
  x: 0.14, z: 0.17, y: 0.075, r: 0.066,
  link: { w: 0.07, h: 0.018, d: 0.038 }, links: 24,
  sprocket: { r: 0.058, w: 0.06 },
  wheel: { r: 0.046, w: 0.044, z: 0.06, y: 0.068 }
} as const
/** The chain's length round its loop (m). */
export const TRACK_LOOP = 4 * TRACK.z + 2 * Math.PI * TRACK.r

export interface PupParts {
  body: BufferGeometry[]; bodyGlow: BufferGeometry[]; head: BufferGeometry[]; headGlow: BufferGeometry[]
  tail: BufferGeometry[]; tailGlow: BufferGeometry[]; chassis: BufferGeometry[]; chassisGlow: BufferGeometry[]
  /** One sprocket and one road wheel per side ([-1, 1]), in their own frame (axle on x). */
  sprocket: [BufferGeometry[], BufferGeometry[]]; wheel: [BufferGeometry[], BufferGeometry[]]
}

const p = (g: BufferGeometry, hex: string, at: V3, r: V3 = [0, 0, 0]): BufferGeometry => xform(paint(g, hex), at, r)

/** A wheel on an axle along x, its outer face toward side `s`: a tyre, a gold
 *  hub cap a hair outside it, and a dark bar across the cap that shows it turn. */
const wheelParts = (r: number, w: number, s: number, tyre: string): BufferGeometry[] => [
  p(rcyl(r, w, 0.006, 16), tyre, [0, 0, 0], [0, 0, Math.PI / 2]),
  p(rcyl(r * 0.45, 0.012, 0.003, 12), GOLD, [s * (w / 2 + 0.004), 0, 0], [0, 0, Math.PI / 2]),
  p(rbox(0.008, r * 1.5, r * 0.28, 0.3), DARK, [s * (w / 2 + 0.006), 0, 0])
]

export const scrapPupParts = (): PupParts => {
  const L = LIFT
  const body = [
    // A small round body, a cream belly under it.
    p(ell(0.16, 0.145, 0.21, 16, 12), RUST, [0, 0.28 + L, 0]),
    p(ell(0.11, 0.09, 0.15, 14, 10), CREAM, [0, 0.22 + L, 0.04]),
    // A darker saddle patch on the back, like a pup's marking.
    p(ell(0.1, 0.05, 0.12, 12, 8), RUST_DEEP, [0, 0.4 + L, -0.05]),
    // The collar round the neck, its gold tag hanging at the front.
    p(torus(0.1, 0.024, 6, 18), TEAL, [0, 0.41 + L, 0.13], [1.15, 0, 0]),
    p(rcyl(0.035, 0.014, 0.006, 12), GOLD, [0, 0.355 + L, 0.215], [1.35, 0, 0]),
    // Two front paws resting on the hull's nose, like a pup at a window.
    ...[-1, 1].map(s => p(ell(0.05, 0.034, 0.064, 10, 6), CREAM, [s * 0.07, 0.19, 0.17]))
  ]
  // The head in its own frame (its origin the neck, PUP_HEAD_AT on the body):
  // bigger than the body, the face mask and the eyes forward.
  const head = [
    p(sph(0.19, 18, 14), RUST, [0, 0.14, 0.03]),
    p(ell(0.145, 0.115, 0.07, 16, 12), CREAM, [0, 0.1, 0.16]),
    // The eyes: big dark lenses.
    ...[-1, 1].map(s => p(ell(0.05, 0.06, 0.03, 12, 10), DARK, [s * 0.068, 0.135, 0.205])),
    // A button nose and a small smile bar under it.
    p(ell(0.028, 0.02, 0.02, 10, 8), DARK, [0, 0.075, 0.228]),
    p(rbox(0.04, 0.008, 0.012, 0.4), DARK, [0, 0.045, 0.222]),
    // Floppy ears, hanging down the sides.
    ...[-1, 1].map(s => p(ell(0.055, 0.105, 0.03, 12, 8), RUST_DEEP, [s * 0.185, 0.12, 0.0], [0.15, 0, s * 0.42])),
    // The antenna's stalk.
    p(rcyl(0.011, 0.11, 0.004, 6), STEEL, [0, 0.37, -0.01])
  ]
  const headGlow = [
    // Glowing irises in the lenses, a white catch-light on each.
    ...[-1, 1].map(s => p(sph(0.03, 10, 8), EYE, [s * 0.068, 0.13, 0.226])),
    ...[-1, 1].map(s => p(sph(0.011, 8, 6), SHINE, [s * 0.056, 0.152, 0.253])),
    // Blush lights on the cheeks.
    ...[-1, 1].map(s => p(ell(0.028, 0.016, 0.012, 10, 6), BLUSH, [s * 0.112, 0.082, 0.195], [0, s * 0.55, 0])),
    // The antenna's bulb.
    p(sph(0.032, 10, 8), GOLD, [0, 0.445, -0.01])
  ]
  // The tail: a curly spring of beads and a glowing bulb, from its root.
  const tail = [0, 1, 2, 3].map(k => p(sph(0.028 - k * 0.003, 8, 6), STEEL, [0, k * 0.05, -Math.sin(k * 0.9) * 0.04]))
  const tailGlow = [p(sph(0.042, 10, 8), GOLD, [0, 0.215, -0.01])]
  // The chassis: the hull between the tracks, a mudguard over each track,
  // a sloped nose plate, two exhaust stacks at the back.
  const chassis = [
    p(rbox(0.18, 0.1, 0.38, 0.3), HULL, [0, 0.12, 0]),
    p(rbox(0.16, 0.05, 0.08, 0.35), RUST_DEEP, [0, 0.105, 0.2], [0.5, 0, 0]),
    ...[-1, 1].map(s => p(rbox(0.09, 0.014, 0.46, 0.3), RUST, [s * TRACK.x, 0.166, 0])),
    // The axle housings from the hull to each sprocket and road wheel.
    ...[-1, 1].flatMap(s => [TRACK.z, -TRACK.z, TRACK.wheel.z, -TRACK.wheel.z].map(z =>
      p(rcyl(0.014, 0.05, 0.004, 8), STEEL, [s * 0.1, Math.abs(z) === TRACK.z ? TRACK.y : TRACK.wheel.y, z], [0, 0, Math.PI / 2]))),
    ...[-1, 1].map(s => p(rcyl(0.016, 0.09, 0.004, 8), STEEL, [s * 0.05, 0.2, -0.17]))
  ]
  const chassisGlow = [
    // A headlight in the nose plate.
    p(sph(0.026, 10, 8), '#fff3b0', [0, 0.115, 0.235]),
    // Embers in the exhaust stacks' mouths.
    ...[-1, 1].map(s => p(sph(0.011, 8, 6), '#ff9a4a', [s * 0.05, 0.248, -0.17]))
  ]
  const sides = [-1, 1] as const
  const sprocket = sides.map(s => wheelParts(TRACK.sprocket.r, TRACK.sprocket.w, s, STEEL)) as [BufferGeometry[], BufferGeometry[]]
  const wheel = sides.map(s => wheelParts(TRACK.wheel.r, TRACK.wheel.w, s, DARK)) as [BufferGeometry[], BufferGeometry[]]
  return { body, bodyGlow: [], head, headGlow, tail, tailGlow, chassis, chassisGlow, sprocket, wheel }
}

/**
 * A point on a track's loop `u` metres round it (its centre in the side's
 * y-z plane) and the turn of a link there about x. The loop runs forward
 * along the bottom (from the nose to the tail: driving ahead moves `u` up),
 * round the back, along the top and round the nose.
 */
export const trackAt = (u: number, out: { y: number; z: number; a: number }): void => {
  const { z: Z, y: Y, r: R } = TRACK
  const run = 2 * Z
  const arc = Math.PI * R
  let s = ((u % TRACK_LOOP) + TRACK_LOOP) % TRACK_LOOP
  if (s < run) { out.z = Z - s; out.y = Y - R; out.a = 0; return }
  s -= run
  if (s < arc) { const a = s / R; out.z = -Z - Math.sin(a) * R; out.y = Y - Math.cos(a) * R; out.a = a; return }
  s -= arc
  if (s < run) { out.z = -Z + s; out.y = Y + R; out.a = Math.PI; return }
  s -= run
  const b = s / R
  out.z = Z + Math.sin(b) * R
  out.y = Y + Math.cos(b) * R
  out.a = b
}

/** Both tracks' links in one mesh, their vertices rewritten as the chains run. */
class Treads {
  readonly mesh: Mesh
  private readonly bp: Float32Array
  private readonly bn: Float32Array
  private readonly pos: BufferAttribute
  private readonly nrm: BufferAttribute
  private readonly v: number
  private readonly at = { y: 0, z: 0, a: 0 }

  constructor(mat: Material) {
    const l = TRACK.link
    const base = paint(new BoxGeometry(l.w, l.h, l.d), LINK).toNonIndexed()
    this.bp = base.attributes.position!.array as Float32Array
    this.bn = base.attributes.normal!.array as Float32Array
    const col = base.attributes.color!.array as Float32Array
    this.v = base.attributes.position!.count
    const n = TRACK.links * 2 * this.v
    const g = new BufferGeometry()
    this.pos = new BufferAttribute(new Float32Array(n * 3), 3)
    this.nrm = new BufferAttribute(new Float32Array(n * 3), 3)
    const c = new Float32Array(n * 3)
    for (let k = 0; k < TRACK.links * 2; k++) c.set(col, k * this.v * 3)
    g.setAttribute('position', this.pos)
    g.setAttribute('normal', this.nrm)
    g.setAttribute('color', new BufferAttribute(c, 3))
    // It never leaves the pup's own little box: no bounds recomputed per frame.
    g.boundingSphere = new Sphere(undefined, 0.4)
    g.boundingSphere.center.set(0, TRACK.y, 0)
    base.dispose()
    this.mesh = new Mesh(g, mat)
    this.set(0, 0)
  }

  /** Each side's chain `left` / `right` metres along its loop. */
  set(left: number, right: number): void {
    const p = this.pos.array as Float32Array
    const nn = this.nrm.array as Float32Array
    const gap = TRACK_LOOP / TRACK.links
    let o = 0
    for (const [side, run] of [[-1, left], [1, right]] as const) {
      for (let k = 0; k < TRACK.links; k++) {
        trackAt(k * gap + run, this.at)
        const c = Math.cos(this.at.a)
        const s = Math.sin(this.at.a)
        for (let i = 0; i < this.v * 3; i += 3) {
          const x = this.bp[i]!
          const y = this.bp[i + 1]!
          const z = this.bp[i + 2]!
          p[o] = x + side * TRACK.x
          p[o + 1] = this.at.y + y * c - z * s
          p[o + 2] = this.at.z + y * s + z * c
          const ny = this.bn[i + 1]!
          const nz = this.bn[i + 2]!
          nn[o] = this.bn[i]!
          nn[o + 1] = ny * c - nz * s
          nn[o + 2] = ny * s + nz * c
          o += 3
        }
      }
    }
    this.pos.needsUpdate = true
    this.nrm.needsUpdate = true
  }
}

export interface PupRig {
  root: Group
  /** The whole machine, turned by a spin. */
  turn: Group
  body: Group
  head: Group
  tail: Group
  /** The sprockets and road wheels, each turning about its axle: [side, group]. */
  wheels: Array<{ side: -1 | 1; g: Group; r: number }>
  /** Each track's run (m) and the clock of the last pose. */
  run: [number, number]
  lastT: number
  setTreads(left: number, right: number): void
  dispose(): void
}

export const buildScrapPup = (): PupRig => {
  const parts = scrapPupParts()
  const mat: Material = toonVC()
  const glow: Material = glowVC()
  const root = new Group()
  const turn = new Group()
  const chassis = staticProp(parts.chassis, parts.chassisGlow, mat, glow, 0.01)
  const body = staticProp(parts.body, parts.bodyGlow, mat, glow, 0.012)
  const head = staticProp(parts.head, parts.headGlow, mat, glow, 0.012)
  const tail = staticProp(parts.tail, parts.tailGlow, mat, glow, 0.01)
  head.position.set(...PUP_HEAD_AT)
  tail.position.set(...PUP_TAIL_AT)
  body.add(head, tail)
  const wheels: PupRig['wheels'] = []
  for (const [i, side] of ([-1, 1] as const).entries()) {
    for (const z of [TRACK.z, -TRACK.z]) {
      const g = staticProp(parts.sprocket[i]!.map(x => x.clone()), [], mat, glow, 0.008)
      g.position.set(side * TRACK.x, TRACK.y, z)
      wheels.push({ side, g, r: TRACK.sprocket.r })
    }
    for (const z of [TRACK.wheel.z, -TRACK.wheel.z]) {
      const g = staticProp(parts.wheel[i]!.map(x => x.clone()), [], mat, glow, 0.008)
      g.position.set(side * TRACK.x, TRACK.wheel.y, z)
      wheels.push({ side, g, r: TRACK.wheel.r })
    }
  }
  for (const w of [...parts.sprocket, ...parts.wheel].flat()) w.dispose()
  const treads = new Treads(mat)
  turn.add(chassis, treads.mesh, body, ...wheels.map(w => w.g))
  root.add(turn)
  return {
    root, turn, body, head, tail, wheels, run: [0, 0], lastT: -1,
    setTreads: (l, r) => treads.set(l, r),
    dispose: () => {
      root.removeFromParent()
      root.traverse(o => { if (o instanceof Mesh) o.geometry.dispose() })
      mat.dispose()
      glow.dispose()
    }
  }
}

/** How fast the tracks run against each other in a happy spin (m/s). */
const SPIN_TRACK = 1.6

/**
 * One frame of its moves: `speed` its pace (m/s), `t` a clock, `spin` 0..1
 * through a happy spin (0: none), `tilt` a curious head tilt (-1..1), `sit`
 * 0..1 sitting up where it waits (#223).
 */
export const posePup = (r: PupRig, t: number, speed: number, spin: number, tilt: number, sit = 0): void => {
  const dt = r.lastT < 0 ? 0 : Math.max(0, Math.min(0.1, t - r.lastT))
  r.lastT = t
  const run = Math.min(1, speed / 4)
  // The tracks carry it: each chain runs its pace, the two against each
  // other through a spin (it turns on the spot), and every wheel turns with
  // its chain.
  const sp = spin > 0 && spin < 1 ? SPIN_TRACK : 0
  const dl = (speed + sp) * dt
  const dr = (speed - sp) * dt
  r.run[0] += dl
  r.run[1] += dr
  r.setTreads(r.run[0], r.run[1])
  for (const w of r.wheels) w.g.rotation.x += (w.side < 0 ? dl : dr) / w.r
  r.turn.rotation.y = spin > 0 ? spin * Math.PI * 2 : 0
  // The engine's rumble under way, a slow idle breath at rest.
  r.turn.position.y = Math.sin(t * 47) * 0.003 * run
  r.body.position.y = Math.sin(t * 3) * 0.005 + Math.sin(t * 23) * 0.006 * run
  // Under way it leans into the drive; waiting it sits up, its front raised.
  r.body.rotation.x = run * 0.08 - sit * 0.22
  r.tail.rotation.z = Math.sin(t * (run > 0.1 ? 16 : 9)) * 0.6
  r.tail.rotation.x = -0.5 + sit * 0.3
  r.head.rotation.z = tilt * 0.35
  // …and its head comes level again, looking at him.
  r.head.rotation.x = Math.sin(t * 2.3) * 0.06 - run * 0.1 + sit * 0.3
}
