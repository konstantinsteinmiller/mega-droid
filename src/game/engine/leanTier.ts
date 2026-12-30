import { perfFlag } from '@/use/perfVariants'
import { deviceTier } from './sceneTier'

/**
 * ─── What weak and very weak devices do without in play (owner, 2026-12-30) ──
 *
 * Two thirds of a picture there are the game's own code
 * (`reports/game-logic-3.5.2.html`). One switch a saving, so that each can be
 * measured by itself (`?perf=compass-legacy` … puts it back):
 *
 *   compass  no compass; the level track alone, on every fourth picture
 *   hud      the HUD on every second picture, steady instead of pulsing, its
 *            pieces measured less often
 *   small    hints and visible rooms on every second picture, the way to the
 *            boss searched only when Flux has left it
 *   pose     the Crimson posed once a picture, and not where nobody sees him
 *   steps    shots, traps and strikes in steps of up to 1/15 s (Flux: 1/30)
 *   draws    shadows and bolts in one draw each, a figure's lit and glowing
 *            parts in one
 *   arm      the cannon's play view (`tools/models/cannonArm.mjs`)
 *   holos    no lesson holograms: the finger on the button and the arrows teach alone
 */
export const lean = {
  compass: !perfFlag('compass-legacy'),
  hud: !perfFlag('hudpace-legacy'),
  small: !perfFlag('small-legacy'),
  pose: !perfFlag('pose-legacy'),
  steps: !perfFlag('steps-legacy'),
  draws: !perfFlag('draws-legacy'),
  arm: !perfFlag('arm-legacy'),
  holos: !perfFlag('holos-legacy')
}
/** Does this device save that? Cheap: ask it every frame. */
export const leanOn = (k: keyof typeof lean): boolean => lean[k] && deviceTier() === 'weak'
