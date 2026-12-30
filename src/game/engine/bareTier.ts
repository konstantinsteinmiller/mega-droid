import { perfFlag } from '@/use/perfVariants'

/**
 * ─── The bare tier: the weakest settings there are (owner, 2026-12-29) ───────
 *
 * For a device that does not get to 20 fps on the weak settings either (Poki:
 * 23 of 108 recorded first levels; an Adreno 610 phone at 7 to 14 left after
 * half a minute). It used to give things up one at a time, each measured for
 * three seconds; by then the player had gone. Now all of it goes at once:
 *
 *   · the picture on 80 % of the screen, every pixel still one of the
 *     display's, and 30 logic steps a second (`paceWatch.ts`);
 *   · no outlines, no wall ink, no wall trim, the light models;
 *   · no city and nothing that flies in it, no wounded drone over the pad;
 *   · no conveyors along the tutorial's first walls (`stages/wallBelts.ts`);
 *   · Vex's ship nowhere: not over the pad, not over the Crossing hall, not
 *     over the Blaze yard (what it brings beams in);
 *   · no Shade leaping through the pad;
 *   · no lesson holograms: the wall screens and the finger on the button teach;
 *   · what every weak device does without in play (`leanTier.ts`);
 *   · every second spark and puff of smoke.
 *
 * This file only knows WHETHER, so that anything may ask it; who decides, and
 * what is switched on the spot, is `bareWatch.ts`. Kept on the device for a
 * week, so its next level starts bare; then it is measured anew.
 *
 * `?tier=bare` pins it, any other `?tier=` and `?perf=bare-legacy` rule it out.
 */
const KEPT_MS = 7 * 24 * 3600 * 1000
const KEY = 'megadroid.bare'

const pin = ((): boolean | null => {
  if (perfFlag('bare-legacy')) return false
  try {
    const q = new URLSearchParams(window.location.search).get('tier')
    return q === 'bare' ? true : q === null ? null : false
  } catch { return null }
})()

const remembered = (): boolean => {
  try {
    const age = Date.now() - Number(localStorage.getItem(KEY) ?? NaN)
    return age >= 0 && age < KEPT_MS
  } catch { return false }
}

let on = pin ?? remembered()

/** Is this device on the weakest settings? Cheap: ask it every frame. */
export const bareTier = (): boolean => on
/** Pinned by the address, either way: nothing to find out. */
export const barePinned = (): boolean => pin !== null

/** The verdict (`bareWatch.ts`), remembered; or taken back, and forgotten. */
export const setBareTier = (v: boolean): void => {
  on = v
  try {
    if (v) localStorage.setItem(KEY, String(Date.now()))
    else localStorage.removeItem(KEY)
  } catch { /* private mode: this session only */ }
}
