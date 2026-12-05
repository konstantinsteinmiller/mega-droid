// @vitest-environment jsdom
// Lighter scenes (2026-12-04): bare levels on weak / mid-range devices, and
// the weak-device outline watchdog.
import { describe, expect, it, vi } from 'vitest'
vi.mock('@/game/world/textures', async (orig) => {
  const { Texture } = await import('three')
  return { ...(await orig<object>()), levelAtlas: () => new Texture(), glowTexture: () => new Texture(), ringTexture: () => new Texture() }
})
import { generateWakeUpCall } from '@/game/world/stages/tutorial'
import { generateStage } from '@/game/world/stages'
import { buildClimbLevel } from '@/game/world/climbMesh'
import { THEMES } from '@/game/world/themes'
import { setLiteDecor } from '@/game/engine/sceneTier'
import { outlinesTooSlow } from '@/game/engine/outlineWatch'
import { outlineMat, setOutlinesVisible } from '@/game/models/toon'
import type { Object3D, Mesh } from 'three'

const trisOf = (root: Object3D): number => {
  let n = 0
  root.traverse(o => { const g = (o as Mesh).geometry; if (g) n += (g.index ? g.index.count : g.attributes.position!.count) / 3 })
  return n
}

describe('bare levels', () => {
  it('keep the level (same map) and its cranes, drop the props, and draw far fewer triangles', async () => {
    const map = generateWakeUpCall(1)
    setLiteDecor(false)
    const full = await buildClimbLevel(map, THEMES.scrapyard)
    // planDecor is cached per map: the plan for a lite build is checked on a fresh map
    setLiteDecor(true)
    const lite = await buildClimbLevel(generateWakeUpCall(1), THEMES.scrapyard)
    const { planDecor } = await import('@/game/world/decor')
    const litePlan = planDecor(generateStage('blaze', 0), 'blaze')
    setLiteDecor(null)
    expect(litePlan.props).toEqual([])
    expect(full.rooms.length).toBe(lite.rooms.length)
    expect(trisOf(lite.root)).toBeLessThan(trisOf(full.root) * 0.7)
  })
})

describe('the outline watchdog', () => {
  it('drops outlines only under 15 fps, on the median frame', () => {
    expect(outlinesTooSlow(Array(60).fill(1000 / 30))).toBe(false)
    expect(outlinesTooSlow(Array(60).fill(1000 / 10))).toBe(true)
    expect(outlinesTooSlow([...Array(40).fill(30), ...Array(20).fill(400)])).toBe(false)
  })
  it('hides every outline material, built or still to come', () => {
    const before = outlineMat(0.0311)
    setOutlinesVisible(false)
    expect(before.visible).toBe(false)
    expect(outlineMat(0.0377).visible).toBe(false)
    setOutlinesVisible(true)
    expect(before.visible).toBe(true)
  })
})
