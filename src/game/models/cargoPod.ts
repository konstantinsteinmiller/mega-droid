import type { BufferGeometry } from 'three'
import { ell, rbox, rcyl, sph, torus, paint, xform, type V3 } from './kit'

/**
 * ─── Vex's cargo pod (Event-Analysis 2.1.3) ─────────────────────────────────
 *
 * Dropped from Vex's ship in the first seconds, it crashes through the
 * salvage bay's north wall: a dark hull in Vex's red, nose buried in the
 * breach, its front split open on a burning core where the flame capsule
 * waits, a lid thrown onto the floor beside it, and a beacon on its back
 * blinking red over a column of smoke that is seen from the first rooms.
 *
 * Its own frame: local z = 0 is the wall's face, +z the room; y = 0 the floor.
 * Nothing lies in a plane with anything else, nor with the wall or the floor:
 * the breach plate stands BREACH_OFF off the wall, the lid's underside
 * LID_LIFT over the floor (`tests/game/tutorialLife.test.ts`).
 */

export const BREACH_OFF = 0.05
export const LID_LIFT = 0.05
/** The beacon on its back, and where the smoke leaves it (local). */
export const POD_BEACON: V3 = [0.15, 2.45, 0.05]
export const POD_SMOKE: V3 = [0, 2.2, 0.3]
/** Where the capsule floats, in the split hull's mouth (local). */
export const POD_MOUTH: V3 = [0, 0, 1.7]

const HULL = '#2a2f45'
const PLATE = '#4a1e2a'
const RED = '#c8243a'
const SCORCH = '#1a1416'

export const cargoPodParts = (): { toon: BufferGeometry[]; glow: BufferGeometry[]; beacon: BufferGeometry } => {
  const p = (g: BufferGeometry, hex: string, at: V3, r: V3 = [0, 0, 0]): BufferGeometry => xform(paint(g, hex), at, r)
  const toon = [
    // The breach: a scorched, ragged plate round the hole, off the wall's face.
    p(ell(1.7, 1.5, 0.06, 18, 6), SCORCH, [0, 1.35, BREACH_OFF + 0.03]),
    // The hull, nose in the wall, tipped up.
    p(ell(1.0, 1.25, 1.05, 18, 12), HULL, [0, 1.15, 0.25], [-0.35, 0, 0]),
    // Its red band and plated spine.
    p(torus(1.0, 0.08, 6, 26), RED, [0, 1.15, 0.25], [Math.PI / 2 - 0.35, 0, 0]),
    p(rbox(0.36, 0.22, 1.5, 0.3), PLATE, [0, 2.15, 0.15], [-0.35, 0, 0]),
    // Fins splayed at its back end.
    ...[-1, 1].map(s => p(rbox(0.12, 0.9, 0.7, 0.2), PLATE, [s * 0.95, 0.75, 0.9], [0.2, 0, s * 0.5])),
    // The beacon's mast.
    p(rcyl(0.04, 0.4, 0.01, 8), '#7f8ba3', [POD_BEACON[0], POD_BEACON[1] - 0.22, POD_BEACON[2]]),
    // The lid, thrown off onto the floor beside it.
    p(rbox(1.3, 0.16, 1.1, 0.3), HULL, [1.45, LID_LIFT + 0.08, 1.15], [0, 0.6, 0.04]),
    p(rbox(1.0, 0.06, 0.16, 0.3), RED, [1.45, LID_LIFT + 0.19, 1.15], [0, 0.6, 0.04])
  ]
  const glow = [
    // The burning core breaking out of its front.
    p(sph(0.55, 14, 10), '#ff7a2a', [0, 0.95, 0.95]),
    p(sph(0.32, 12, 8), '#ffd27a', [0, 0.95, 1.2])
  ]
  const beacon = p(sph(0.16, 12, 8), '#ff3048', POD_BEACON)
  return { toon, glow, beacon }
}
