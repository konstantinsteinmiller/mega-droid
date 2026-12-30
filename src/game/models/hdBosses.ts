import { lightModels } from '../engine/lightModels'
import { perfFlag } from '@/use/perfVariants'
import { hasHallRig, hasHoloRig, hasSmallRig, isHdBoss, useHallRig, useHdRig, useHoloRig, useSmallRig, type BossId } from './bosses'
import { useFigureRig, useFluxSculpt, type FigureSculpt, type FluxPart } from './figureRigs'
import { paintArm, paintSlots, shadeFrom } from './fluxPaint'
import { FIGURE_SCULPTS, HOLO_SCULPTS, LITE_FIGURES, LITE_SCULPTS, SCULPTS, SMALL_SCULPTS } from './hdFiles'
import { buildSculptedRig, loadSculpt, type SculptData } from './sculpted'
import { BASE_COLORS, type EnemyColors } from './enemies'
import { paintWarden } from './wardenPaint'
import { paintBulwark } from './bulwarkPaint'
import { paintIceGolem } from './iceGolem'
import { paintStalker } from './stalkerPaint'

/**
 * ─── HD bosses in the game ───────────────────────────────────────────────────
 *
 * A sculpt takes the place of its boss's drawn-in-code model wherever
 * `buildBossRig` is asked for one: the fight, the boss card, the holograms
 * (hall, debrief), the intro, the cameo, the echo; what is modelled after him
 * (the Grand Master's arm) follows too. Rigs are built synchronously, so
 * whoever shows him waits for his file first: `bossModelsReady`.
 */

/** `?perf=boss-full`: every device gets the full sculpt (to measure it). */
const FULL = perfFlag('boss-full')

/** The light one for a weak device and for a medium one that struggles (`engine/lightModels.ts`). */
const urlOf = (id: BossId): string | undefined =>
  (!FULL && lightModels() ? LITE_SCULPTS[id] : undefined) ?? SCULPTS[id]

/** Which file each of them was built from: a device found struggling since
 *  then gets the light one in its place. */
const from = new Map<BossId, string>()

/** Fetch these bosses' sculpts. One that fails leaves its boss as drawn, and
 *  is asked for again the next time he is due. `clones`: what is built after
 *  him in small, too. */
export const loadHdBosses = async (ids: readonly BossId[], clones = false): Promise<void> => {
  const small = async (id: BossId): Promise<void> => {
    const url = SMALL_SCULPTS[id]
    if (!url || hasSmallRig(id)) return
    try {
      const d = await loadSculpt(url)
      useSmallRig(id, () => buildSculptedRig(d))
    } catch (e) {
      console.warn('[hd-bosses] keeping the drawn clones of', id, e)
    }
  }
  await Promise.all([...(clones ? ids.map(small) : []), ...ids.map(async (id) => {
    const url = urlOf(id)
    if (!url || (isHdBoss(id) && (from.get(id) ?? url) === url)) return
    try {
      const d = await loadSculpt(url)
      from.set(id, url)
      useHdRig(id, () => buildSculptedRig(d))
    } catch (e) {
      console.warn('[hd-bosses] keeping the model he has:', id, e)
    }
  })])
}

const figureFrom = new Map<FigureSculpt | FluxPart, string>()

/** What is built in colours of its own, by them: a level's Shades share one
 *  geometry. The oldest goes when there are more than a handful. */
const inColours = <A extends unknown[], T extends { body: SculptData['body']; hull: SculptData['hull'] }>(make: (...a: A) => T): ((...a: A) => T) => {
  const kept = new Map<string, T>()
  return (...a) => {
    const key = JSON.stringify(a)
    let d = kept.get(key)
    if (!d) {
      kept.set(key, d = make(...a))
      if (kept.size > 6) kept.delete(kept.keys().next().value!)
    }
    return d
  }
}

/** Flux's parts, each out of its file. */
const FLUX: { [K in FluxPart]: (d: SculptData) => void } = {
  flux: (d) => {
    const paint = inColours((c: Parameters<typeof paintSlots>[1]) => ({ ...d, body: paintSlots(d, c) }))
    useFluxSculpt('flux', c => buildSculptedRig(paint(c)))
  },
  fluxHolo: d => useFluxSculpt('fluxHolo', () => buildSculptedRig(d)),
  fluxArm: d => useFluxSculpt('fluxArm', c => paintArm(d, c)),
  fluxArmView: d => useFluxSculpt('fluxArmView', c => paintArm(d, c)),
  shade: (d) => {
    const paint = inColours((...a: [Parameters<typeof shadeFrom>[1], Parameters<typeof shadeFrom>[2]]) => shadeFrom(d, ...a))
    useFluxSculpt('shade', (c, o) => buildSculptedRig(paint(c, o)))
  }
}
const isFlux = (id: string): id is FluxPart => id in FLUX

const figureUrl = (id: FigureSculpt | FluxPart): string | undefined => {
  if (id === 'fluxHolo') return LITE_FIGURES.flux
  // The Shade is Flux's own file; a device on the light models, which may
  // meet several at once, gets one made for it (at most `HERO_LITE_TRIS`)
  if (id === 'shade') return (!FULL && lightModels() ? LITE_FIGURES.shade : undefined) ?? figureUrl('flux')
  return (!FULL && lightModels() ? LITE_FIGURES[id] : undefined) ?? FIGURE_SCULPTS[id]
}

/** The same for the Crimson, the Steel Hound and Flux (`figureRigs.ts`). */
export const loadFigures = async (ids: ReadonlyArray<FigureSculpt | FluxPart>): Promise<void> => {
  await Promise.all(ids.map(async (id) => {
    const url = figureUrl(id)
    if (!url || figureFrom.get(id) === url) return
    try {
      const d = await loadSculpt(url)
      figureFrom.set(id, url)
      if (isFlux(id)) FLUX[id](d)
      else if (id === 'warden' || id === 'bulwark' || id === 'stalker' || id === 'iceGolem') {
        // (A level has several, and an elite or two: one geometry a colour)
        const recolour = id === 'warden' ? paintWarden : id === 'stalker' ? paintStalker : id === 'iceGolem' ? paintIceGolem : paintBulwark
        const paint = inColours((c: EnemyColors) => recolour(d, c, BASE_COLORS[id]))
        useFigureRig(id, (c = BASE_COLORS[id]) => buildSculptedRig(paint(c)))
      } else useFigureRig(id, () => buildSculptedRig(d))
    } catch (e) {
      console.warn('[hd-bosses] keeping the model it has:', id, e)
    }
  }))
}

/** Fetch the figures for the Lab hall's pedestals, on every device. One that
 *  fails is shown by the model he has. */
export const loadHallFigures = async (ids: readonly BossId[]): Promise<void> => {
  await Promise.all(ids.map(async (id) => {
    const url = HOLO_SCULPTS[id]
    if (!url || hasHallRig(id)) return
    try {
      const d = await loadSculpt(url)
      useHallRig(id, () => buildSculptedRig(d))
    } catch (e) {
      console.warn('[hd-bosses] the hologram keeps the model he has:', id, e)
    }
  }))
}

/** Fetch the light sculpts for those seen at work in a level, on every device.
 *  One that fails is shown by the model he has. */
export const loadHoloBosses = async (ids: readonly BossId[]): Promise<void> => {
  await Promise.all(ids.map(async (id) => {
    const url = LITE_SCULPTS[id]
    if (!url || hasHoloRig(id)) return
    try {
      const d = await loadSculpt(url)
      useHoloRig(id, () => buildSculptedRig(d))
    } catch (e) {
      console.warn('[hd-bosses] the hologram keeps the model he has:', id, e)
    }
  }))
}
