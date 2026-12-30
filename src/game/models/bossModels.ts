import { loadHdBossModule, loadPupSculptModule } from '../lazy'
import { SECTORS, SECTOR_BY_ID } from '../data/regions'
import type { SectorId } from '../world/themes'
import { perfFlag } from '@/use/perfVariants'
import type { BossId } from './bosses'
import { FIGURE_SCULPTS, HOLO_SCULPTS, LITE_SCULPTS, SCULPTS } from './hdFiles'
import type { FigureSculpt, FluxPart } from './figureRigs'
import { leanOn } from '../engine/leanTier'
import { hasPupSculpt } from './scrapPup'

/** `?perf=boss-drawn`: every boss as drawn in code (the baseline to measure
 *  the sculpts against). */
const DRAWN = perfFlag('boss-drawn')
/** `?perf=flux-drawn`: Flux, his cannon and the Shade as drawn. */
const FLUX_DRAWN = perfFlag('flux-drawn')

/** Every boss that has a sculpt. */
export const SCULPTED = Object.keys(SCULPTS) as BossId[]

/** The Masters a mission in this sector can show: its own (the fight, his
 *  cameo); in the Fortress the two of the echoes as well. (The Grand Master
 *  wears nobody's limbs any more: he has a sculpt of his own, `figuresIn`.) */
export const mastersIn = (sector: SectorId): BossId[] =>
  [...(sector === 'fortress' ? ['blazeMaster', 'frostMaster'] as const : []), SECTOR_BY_ID[sector].boss as BossId]

/**
 * Wait for the sculpts of these bosses before the scene that shows them is
 * built, next to what else it loads. No wait where none of them has one or
 * they are here already. Capped: on a line too slow for the file the scene
 * goes ahead with the boss as drawn, and the file is kept for the next one.
 * `clones`: he fights here, and brings his small ones.
 */
export const bossModelsReady = async (ids: readonly BossId[], capMs = 8000, clones = false): Promise<void> => {
  const want = DRAWN ? [] : ids.filter(id => SCULPTS[id])
  if (want.length) await capped(m => m.loadHdBosses(want, clones), capMs)
}

/** Where a Bulwark stands (`world/stages/`; the first level's rides the Store room's lift). */
const BULWARKS: readonly SectorId[] = ['blaze', 'cryo', 'volt', 'gale', 'magnet', 'drill', 'tide', 'neon', 'rotor']
/** Where Glow Stalkers stand: by name in the stages, rolled in the other levels (`data/regions.ts`). */
const STALKERS: readonly SectorId[] = ['cryo', 'neon', 'rotor', 'fortress']

/** Who else is in this mission, sculpted: the two behind the first level's
 *  window (`show`: this device gets the window), Blaze's challenge room's hound,
 *  Cryo's brute and its Ice Golems, Volt's spider, the Magnet Works' golem, the Deep Mine's wyrm, the Locks' puffer, the Boulevard's stalker, Rotor Run's gyro, the Fortress's sentinel and its Wardens;
 *  the Bulwarks and the Glow Stalkers; the Grand Master Bot at the end of the Fortress's story; and Flux, his cannon, the Shades, his hologram where a lesson may be held
 *  (`lesson`: the first level and every story mission). */
export const figuresIn = (sector: SectorId, tutorial: boolean, show: boolean, lesson = tutorial): Array<FigureSculpt | FluxPart> => [
  'flux', 'fluxArm', ...(leanOn('arm') ? ['fluxArmView' as const] : []), 'shade', ...(lesson && !leanOn('holos') ? ['fluxHolo' as const] : []),
  ...(tutorial ? (show ? ['crimson', 'steelHound'] as const : []) : sector === 'blaze' ? ['steelHound'] as const : sector === 'cryo' ? ['icebreakerBrute', 'iceGolem'] as const : sector === 'volt' ? ['arcSpider'] as const : sector === 'magnet' ? ['lodestoneGolem'] as const : sector === 'drill' ? ['burrowWyrm'] as const : sector === 'tide' ? ['pufferMatriarch'] as const : sector === 'neon' ? ['glitchStalker'] as const : sector === 'rotor' ? ['sawGyro'] as const : sector === 'fortress' ? ['sentinelPrototype', 'warden', 'crimson'] as const : []),
  ...(tutorial || BULWARKS.includes(sector) ? ['bulwark' as const] : []),
  ...(!tutorial && STALKERS.includes(sector) ? ['stalker' as const] : []),
  ...(lesson && sector === 'fortress' ? ['grandMaster' as const] : [])
]

/** The same wait for them. */
export const figuresReady = async (ids: ReadonlyArray<FigureSculpt | FluxPart>, capMs = 8000): Promise<void> => {
  const isFlux = (id: string): boolean => id === 'shade' || id.startsWith('flux')
  const want = DRAWN ? [] : ids.filter(id => (isFlux(id) ? !FLUX_DRAWN && FIGURE_SCULPTS.flux : FIGURE_SCULPTS[id]))
  if (want.length) await capped(m => m.loadFigures(want), capMs)
}

/** The same wait for the Lab hall's holograms (ten Masters, Dr. Vex over the gate): figures of their own, on every device. */
export const holoModelsReady = async (capMs = 15000): Promise<void> => {
  const want = DRAWN ? [] : SECTORS.map(s => s.boss as BossId).filter(id => HOLO_SCULPTS[id])
  if (want.length) await capped(m => m.loadHallFigures(want), capMs)
}

/** The Master at work in the middle of this level, seen before his fight (his cameo). */
export const cameosIn = (sector: SectorId, tutorial: boolean): BossId[] =>
  tutorial ? ['scrapper'] : sector === 'blaze' ? ['blazeMaster'] : sector === 'cryo' ? ['frostMaster'] : []

/** The same wait for his light sculpt: a cameo wears it on every device. */
export const cameosReady = async (sector: SectorId, tutorial: boolean, capMs = 8000): Promise<void> => {
  const want = DRAWN ? [] : cameosIn(sector, tutorial).filter(id => LITE_SCULPTS[id])
  if (want.length) await capped(m => m.loadHoloBosses(want), capMs)
}

/** The same for Dr. Vex, projected under his ship in the tutorial. */
export const projectionReady = async (capMs = 5000): Promise<void> => {
  if (!DRAWN && LITE_SCULPTS.vexMk1) await capped(m => m.loadHoloBosses(['vexMk1']), capMs)
}

const capped = async (load: (m: Awaited<ReturnType<typeof loadHdBossModule>>) => Promise<void>, capMs: number): Promise<void> => {
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([
    loadHdBossModule().then(load).catch((e) => console.warn('[hd-bosses] not loaded', e)),
    new Promise<void>((resolve) => { timer = setTimeout(resolve, capMs) })
  ])
  clearTimeout(timer)
}

/** `?perf=pup-drawn` (or `pup-legacy`): the scrap pup as drawn in code. */
const PUP_DRAWN = perfFlag('pup-drawn') || perfFlag('pup-legacy')

/** The same wait for the scrap pup's sculpt, before a scene it stands in. */
export const pupReady = async (capMs = 6000): Promise<void> => {
  if (PUP_DRAWN || hasPupSculpt()) return
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([
    loadPupSculptModule().then(m => m.loadPupSculpt()).catch((e) => console.warn('[pup] keeping the drawn model', e)),
    new Promise<void>((resolve) => { timer = setTimeout(resolve, capMs) })
  ])
  clearTimeout(timer)
}
