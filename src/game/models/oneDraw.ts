import { BufferAttribute, Color, Mesh, type BufferGeometry } from 'three'
import { leanOn } from '../engine/leanTier'
import type { Rig } from './kit'
import { LeanToonMaterial, glowInOne } from './leanToon'
import { rigToon } from './toon'

/**
 * ─── A figure in one draw ────────────────────────────────────────────────────
 *
 * A figure's body and its glowing parts are two materials, so two draws, and on
 * a weak phone every draw costs about one per cent of the game's own code
 * (2026-12-30). The geometry stays as it is, its groups too (whoever cuts a
 * piece out of it reads them); it only gets `aLit`, which corner is which.
 */
export const litOf = (g: BufferGeometry, glowFrom: number): boolean => {
  if (g.attributes.aLit) return true
  const idx = g.index
  const lit = new Float32Array(g.attributes.position!.count).fill(1)
  const n = idx ? idx.count : lit.length
  for (let i = glowFrom; i < n; i++) lit[idx ? idx.getX(i) : i] = 0
  // (A corner that both share cannot be told apart: two draws then)
  if (idx) for (let i = 0; i < glowFrom; i++) if (!lit[idx.getX(i)]) return false
  g.setAttribute('aLit', new BufferAttribute(lit, 1))
  return true
}

/** This figure's two materials in one draw, where the device saves that. Flux's
 *  make (his gloss) and the holograms keep their own. */
export const oneDraw = (rig: Rig): void => {
  if (!leanOn('draws')) return
  const m = rig.mesh.material as unknown
  if (!Array.isArray(m) || m.length !== 2 || m[0] !== rig.material || m[1] !== rig.glowMaterial) return
  if (!(rig.material instanceof LeanToonMaterial)) return
  const [a, b] = rig.mesh.geometry.groups
  if (!a || !b || a.start !== 0 || b.start !== a.count || rig.mesh.geometry.groups.length !== 2) return
  if (!litOf(rig.mesh.geometry, b.start)) return
  glowInOne(rig.material, rig.glowMaterial.color)
  ;(rig.mesh as Mesh).material = rig.material
}

/** For many of one thing (`fx/drawBatch.ts`): lit and glowing parts, one material. */
export const batchToon = (): LeanToonMaterial => {
  const m = rigToon() as LeanToonMaterial
  glowInOne(m, new Color(1, 1, 1))
  return m
}
