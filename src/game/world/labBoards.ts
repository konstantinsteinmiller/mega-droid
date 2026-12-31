import { LAB_R } from './hubLayout'

/**
 * ─── The lab's three rank boards: where they stand ───────────────────────────
 *
 * The leaderboard used to be a menu. Now it hangs in the lab, on the wall right
 * of the door: three tall boards side by side, the round wall turning the outer
 * two inward (owner, 2026-12-31). Flux sees them as he lands; at them, or by a
 * tap on the rank pill, the camera frames all three, one at a time on a
 * tall phone.
 *
 * Pure numbers, no three.js: the frames (`models/hubHall.ts`), the painted
 * faces (`fx/labBoards.ts`), the camera and the tests all read these.
 */

export interface LabBoard {
  /** Its angle round the lab (x = cos, z = sin). */
  a: number
  /** The middle of its screen (m), and its `rotation.y`: it faces the lab's middle. */
  x: number
  y: number
  z: number
  yaw: number
  /** Its screen (m). */
  w: number
  h: number
}

/** The screens' distance from the lab's middle: just in front of the wall's
 *  light strips, out of Flux's reach (`LAB_WALK_R`). */
export const BOARD_R = LAB_R - 0.62
/** The middle board's angle, and the outer two's either side of it. */
export const BOARD_A = (141 / 180) * Math.PI
const BOARD_STEP = (22.6 / 180) * Math.PI

const at = (a: number, w: number, h: number, foot: number): LabBoard => ({
  a, w, h, x: Math.cos(a) * BOARD_R, y: foot + h / 2, z: Math.sin(a) * BOARD_R, yaw: -a - Math.PI / 2
})

/** Left, middle, right, as Flux sees them. */
export const LAB_BOARDS: readonly LabBoard[] = [
  at(BOARD_A - BOARD_STEP, 2.5, 3.85, 0.95),
  at(BOARD_A, 2.75, 4.45, 0.78),
  at(BOARD_A + BOARD_STEP, 2.5, 3.85, 0.95)
]
export const MIDDLE = 1

/** The painted face is this much wider than its screen: the header's ribbon
 *  hangs over both edges. */
export const FACE_OVER = 0.24

/** Which boards a build has: all three with a list to show, only the middle
 *  one (the player's own place) without. */
export const boardsFor = (list: boolean): readonly number[] => (list ? [0, 1, 2] : [MIDDLE])

/** Below this shape of screen the camera shows one board at a time. */
export const SINGLE_ASPECT = 1.15
export const singleBoard = (aspect: number): boolean => aspect < SINGLE_ASPECT

export interface BoardShot {
  x: number
  y: number
  z: number
  /** Where it looks. */
  tx: number
  ty: number
  tz: number
  /** How far the camera stands from the framed board's middle. */
  dist: number
}

/** The camera's opening while it reads the boards (degrees). */
export const boardFov = (aspect: number): number => (singleBoard(aspect) ? 50 : 44)
/** How much of the view the boards may fill, across and up. */
const FILL_X = 0.95
const FILL_Y = 0.9

/**
 * The camera on the boards: straight in front of `focus` (a board's number, in
 * between while it pans), as near as shows all of what is framed: every board
 * of the wall on a wide screen, that one alone on a tall one.
 */
export const boardShot = (aspect: number, focus: number, which: readonly number[]): BoardShot => {
  const single = singleBoard(aspect) || which.length === 1
  const f = single ? focus : MIDDLE
  const a = BOARD_A + (f - MIDDLE) * BOARD_STEP
  const y = LAB_BOARDS[MIDDLE]!.y
  const tv = Math.tan((boardFov(aspect) / 360) * Math.PI)
  let dist = 0
  for (const i of single ? [MIDDLE] : which) {
    // (Alone, a board is judged as if it were the middle one: the pan keeps its distance)
    const b = LAB_BOARDS[i]!
    const off = (i - MIDDLE) * BOARD_STEP
    for (const s of [-1, 1]) {
      const half = s * (b.w + FACE_OVER) / 2
      // The corner in the camera's frame: across, and toward the lab's middle.
      const across = Math.sin(off) * BOARD_R + Math.cos(off) * half
      const near = BOARD_R - (Math.cos(off) * BOARD_R - Math.sin(off) * half)
      dist = Math.max(dist, near + Math.abs(across) / (tv * aspect * FILL_X), near + (Math.abs(b.y - y) + b.h / 2) / (tv * FILL_Y))
    }
  }
  const r = BOARD_R - dist
  return { x: Math.cos(a) * r, y, z: Math.sin(a) * r, tx: Math.cos(a) * BOARD_R, ty: y, tz: Math.sin(a) * BOARD_R, dist }
}

/** How many of the display's own pixels the middle board's face covers when the
 *  camera is on it: what its picture has to be painted at to be sharp. */
export const facePx = (aspect: number, viewH: number, which: readonly number[]): number =>
  ((LAB_BOARDS[MIDDLE]!.w + FACE_OVER) / (2 * boardShot(aspect, MIDDLE, which).dist * Math.tan((boardFov(aspect) / 360) * Math.PI))) * viewH
