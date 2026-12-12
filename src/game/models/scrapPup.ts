import { Group, Mesh, type BufferGeometry, type Material } from 'three'
import { ell, rbox, rcyl, sph, paint, xform, staticProp, type V3 } from './kit'
import { toonVC, glowVC } from './toon'

/**
 * ─── The scrap pup (Event-Analysis 2.1.3) ───────────────────────────────────
 *
 * A little robot dog of salvage: a rounded body of rusty orange panels, a
 * round head with a cyan visor slit and two glowing eyes, satellite-dish ears,
 * four stubby legs and a spring tail with a bulb. Flux frees it from its cage
 * (the salvage bay's lesson crate); it follows him through the tutorial and
 * lives in the lab after. Three pieces move: the body (a hop, a spin), the
 * head (a tilt, a look) and the tail (a wag).
 *
 * Built in its own frame: it faces +z, its feet on y = 0. The parts are kept
 * apart for the z-fighting test (`scrapPupParts`).
 */

const RUST = '#d9772f'
const RUST_DEEP = '#9a4a1c'
const STEEL = '#7f8ba3'
const DARK = '#2a2f45'
const EYE = '#7ff4ff'

export const PUP_HEAD_AT: V3 = [0, 0.5, 0.22]
export const PUP_TAIL_AT: V3 = [0, 0.4, -0.27]

export interface PupParts { body: BufferGeometry[]; bodyGlow: BufferGeometry[]; head: BufferGeometry[]; headGlow: BufferGeometry[]; tail: BufferGeometry[]; tailGlow: BufferGeometry[] }

export const scrapPupParts = (): PupParts => {
  const p = (g: BufferGeometry, hex: string, at: V3, r: V3 = [0, 0, 0]): BufferGeometry => xform(paint(g, hex), at, r)
  const body = [
    p(ell(0.2, 0.17, 0.3, 14, 10), RUST, [0, 0.33, 0]),
    // A darker saddle plate standing proud of the back.
    p(rbox(0.26, 0.05, 0.3, 0.4), RUST_DEEP, [0, 0.49, -0.02]),
    // Legs: stubby cylinders with dark feet.
    ...[-1, 1].flatMap(sx => [-1, 1].map(sz => p(rcyl(0.05, 0.22, 0.02, 10), STEEL, [sx * 0.12, 0.13, sz * 0.15]))),
    ...[-1, 1].flatMap(sx => [-1, 1].map(sz => p(ell(0.065, 0.035, 0.08, 10, 6), DARK, [sx * 0.12, 0.03, sz * 0.15 + 0.015])))
  ]
  // The head in its own frame (its origin the neck, PUP_HEAD_AT on the body).
  const head = [
    p(sph(0.15, 14, 10), RUST, [0, 0.08, 0.04]),
    // The snout and its dark nose.
    p(ell(0.08, 0.06, 0.08, 10, 8), RUST_DEEP, [0, 0.03, 0.17]),
    p(sph(0.03, 8, 6), DARK, [0, 0.05, 0.245]),
    // The visor slit the eyes sit in.
    p(rbox(0.2, 0.06, 0.06, 0.4), DARK, [0, 0.11, 0.155]),
    // Dish ears on short stalks.
    ...[-1, 1].flatMap(s => [
      p(rcyl(0.015, 0.08, 0.005, 6), STEEL, [s * 0.11, 0.2, 0.0], [0, 0, -s * 0.5]),
      p(ell(0.07, 0.07, 0.02, 12, 6), STEEL, [s * 0.15, 0.25, 0.0], [0.2, 0, -s * 0.5])
    ])
  ]
  const headGlow = [-1, 1].map(s => p(sph(0.025, 8, 6), EYE, [s * 0.05, 0.11, 0.19]))
  // The tail: a spring of three beads and a glowing bulb, from its root.
  const tail = [0, 1, 2].map(k => p(sph(0.03 - k * 0.003, 8, 6), STEEL, [0, k * 0.06, -k * 0.035]))
  const tailGlow = [p(sph(0.045, 10, 8), '#ffd84a', [0, 0.2, -0.12])]
  return { body, bodyGlow: [], head, headGlow, tail, tailGlow }
}

export interface PupRig {
  root: Group
  body: Group
  head: Group
  tail: Group
  dispose(): void
}

export const buildScrapPup = (): PupRig => {
  const parts = scrapPupParts()
  const mat: Material = toonVC()
  const glow: Material = glowVC()
  const root = new Group()
  const body = staticProp(parts.body, parts.bodyGlow, mat, glow, 0.012)
  const head = staticProp(parts.head, parts.headGlow, mat, glow, 0.012)
  const tail = staticProp(parts.tail, parts.tailGlow, mat, glow, 0.01)
  head.position.set(...PUP_HEAD_AT)
  tail.position.set(...PUP_TAIL_AT)
  body.add(head, tail)
  root.add(body)
  return {
    root, body, head, tail,
    dispose: () => {
      root.removeFromParent()
      root.traverse(o => { if (o instanceof Mesh) o.geometry.dispose() })
      mat.dispose()
      glow.dispose()
    }
  }
}

/**
 * One frame of its moves: `speed` its pace (m/s), `t` a clock, `spin` 0..1
 * through a happy spin (0: none), `tilt` a curious head tilt (-1..1).
 */
export const posePup = (r: PupRig, t: number, speed: number, spin: number, tilt: number): void => {
  const run = Math.min(1, speed / 4)
  // A hop in step with its pace, higher the faster it goes.
  r.body.position.y = Math.abs(Math.sin(t * 11)) * 0.08 * run + Math.sin(t * 3) * 0.005
  r.body.rotation.x = Math.sin(t * 11) * 0.08 * run
  r.body.rotation.y = spin > 0 ? spin * Math.PI * 2 : 0
  r.tail.rotation.z = Math.sin(t * (run > 0.1 ? 16 : 9)) * 0.6
  r.tail.rotation.x = -0.5
  r.head.rotation.z = tilt * 0.35
  r.head.rotation.x = Math.sin(t * 2.3) * 0.06 - run * 0.1
}
