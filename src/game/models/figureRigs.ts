import type { BufferGeometry } from 'three'
import type { Rig } from './kit'
import type { HeroBuildOpts, HeroColors } from './hero'
import type { EnemyColors } from './enemies'

/**
 * The sculpts of those who are no Core Master, once their files are here
 * (`hdBosses.ts` `loadFigures`; none in a build without VITE_APP_HD_BOSSES):
 * the Crimson behind the second room's window, the Steel Hound there and in
 * Blaze's challenge room, the Icebreaker Brute in the Cryo Works', the Arc
 * Spider in the Volt Grid's, the Lodestone Golem in the Magnet Works', the Burrow
 * Wyrm in the Deep Mine's, the Puffer Matriarch in the Tidewater Locks', the Glitch
 * Stalker in the Blackout Boulevard's, the Saw Gyro in Rotor Run's, the
 * Sentinel Prototype in Vex Fortress's, the Wardens all over that Fortress, the
 * Bulwarks of the first level and eight stages, the Glow Stalkers, the Ice Golems of Glacier Run, the Grand Master Bot, and Flux. Whoever builds one asks here first and else
 * draws him.
 */
export type FigureSculpt = 'crimson' | 'steelHound' | 'icebreakerBrute' | 'arcSpider' | 'lodestoneGolem' | 'burrowWyrm' | 'pufferMatriarch' | 'glitchStalker' | 'sawGyro' | 'sentinelPrototype' | 'warden' | 'bulwark' | 'stalker' | 'grandMaster' | 'iceGolem'

/** `c`: an ordinary machine's colours (an elite's, an element's). */
type Build = (c?: EnemyColors) => Rig
const built = new Map<FigureSculpt, Build>()

export const useFigureRig = (id: FigureSculpt, build: Build | null): void => {
  if (build) built.set(id, build)
  else built.delete(id)
}

export const figureRig = (id: FigureSculpt, c?: EnemyColors): Rig | null => built.get(id)?.(c) ?? null

/** What there is of Flux's sculpt, each from a file of its own (`FluxPart`). */
export interface FluxSculpts {
  /** His body in his gear's colours. */
  flux: (c: HeroColors) => Rig
  /** The light one, for a hologram, on every device. */
  fluxHolo: () => Rig
  /** The cannon he sees in front of him: lit, glowing, and its outline's hull. */
  fluxArm: (c: HeroColors) => { toon: BufferGeometry; glow: BufferGeometry; hull: BufferGeometry }
  /** The same as play shows it, without what no pose lets him see (`tools/models/cannonArm.mjs`). */
  fluxArmView: (c: HeroColors) => { toon: BufferGeometry; glow: BufferGeometry; hull: BufferGeometry }
  /** The Shade: his body in its colours, a saber for the cannon. */
  shade: (c: HeroColors, o: HeroBuildOpts) => Rig
}
export type FluxPart = keyof FluxSculpts

const flux: Partial<FluxSculpts> = {}
export const useFluxSculpt = <K extends FluxPart>(part: K, build: FluxSculpts[K] | null): void => {
  if (build) flux[part] = build
  else delete flux[part]
}
export const fluxSculpt = <K extends FluxPart>(part: K): FluxSculpts[K] | undefined => flux[part]
