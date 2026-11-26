// @vitest-environment jsdom
// The cliff hall's drawbridges (#215): a held blue drone hovers across a pit
// nine metres wide; shooting it down slides both decks out, and only then are
// they floor. A resumed stage that had them out has them out again.

import { describe, expect, it, vi } from 'vitest'

vi.mock('@/game/world/textures', async (orig) => {
  const { Texture } = await import('three')
  return { ...(await orig<object>()), levelAtlas: () => new Texture(), glowTexture: () => new Texture(), ringTexture: () => new Texture() }
})
import { Group } from 'three'
import { generateWakeUpCall } from '@/game/world/stages/tutorial'
import { createNav, floorAt } from '@/game/world/nav'
import { CELL } from '@/game/world/levelGen'
import { THEMES } from '@/game/world/themes'
import { DrawbridgeFeature, OUT_TIME } from '@/game/sim/stages/drawbridge'
import type { ClimbBody, ClimbHost } from '@/game/sim/climb'
import type { Enemy } from '@/game/sim/world'

const rig = () => {
  const map = generateWakeUpCall(1)
  const nav = createNav(map)
  const spawned: Enemy[] = []
  const said: string[] = []
  const props = new Group()
  const host = {
    nav, map, theme: THEMES.scrapyard, enemyLevel: 1,
    fx: { riseRing: vi.fn(), sparks: vi.fn(), emit: vi.fn() },
    sfx: vi.fn(), shake: vi.fn(), propParent: () => props,
    addEnemy: (e: Enemy) => { spawned.push(e) },
    say: (l: string) => { said.push(l) }
  } as unknown as ClimbHost
  const feat = new DrawbridgeFeature(host, map.terrain!)
  const body = { x: 0, y: 0, z: 0 } as unknown as ClimbBody
  const run = (seconds: number, playing = true) => { for (let t = 0; t < seconds; t += 0.05) feat.update(0.05, t, body, playing) }
  return { map, nav, feat, spawned, said, host, body, run, props }
}

describe('the drawbridges', () => {
  it('start folded: the pit is a pit, and one blue drone hovers over the far lip', () => {
    const r = rig()
    expect(r.feat.bridges).toHaveLength(2)
    r.run(1)
    expect(r.spawned).toHaveLength(1)
    const d = r.spawned[0]!
    expect(d.kind).toBe('heli')
    // Held: it never wakes or shoots; across the pit from both towers.
    expect(d.hold).toBe(true)
    for (const b of r.feat.bridges) {
      expect(d.x).toBeGreaterThan(b.x + 3 * CELL)
      const mid = (b.def.i + 1.5) * CELL
      expect(floorAt(r.nav, mid, (b.def.j + 0.5) * CELL)).toBeLessThan(0)
    }
  })

  it('shooting the drone slides both decks out (and only then are they floor)', () => {
    const r = rig()
    r.run(0.5)
    const d = r.spawned[0]!
    d.state = 'dead'
    r.run(OUT_TIME * 0.5)
    for (const b of r.feat.bridges) {
      expect(b.p).toBeGreaterThan(0.3)
      expect(b.p).toBeLessThan(1)
      expect(floorAt(r.nav, (b.def.i + 1.5) * CELL, (b.def.j + 0.5) * CELL)).toBeLessThan(0)
    }
    r.run(OUT_TIME)
    for (const b of r.feat.bridges) {
      expect(b.p).toBe(1)
      for (let n = 0; n < b.def.n; n++) expect(floorAt(r.nav, (b.def.i + n + 0.5) * CELL, (b.def.j + 0.5) * CELL)).toBeCloseTo(b.def.y, 5)
    }
  })

  it('a yellow arrow hangs over the drone until it is shot', () => {
    const r = rig()
    const { arrow } = r.feat.drones[0]!
    expect(r.props.children).toContain(arrow.root)
    r.run(1)
    const d = r.spawned[0]!
    expect(arrow.root.visible).toBe(true)
    expect([arrow.root.position.x, arrow.root.position.z]).toEqual([d.x, d.z])
    // Clear above the drone's top.
    expect(arrow.root.position.y).toBeGreaterThan(d.y + (d.floor ?? 0) + d.def.aimY + d.def.hitR)
    d.state = 'dead'
    r.run(1)
    expect(arrow.root.visible).toBe(false)
  })

  it('no arrow on a resumed stage that has the bridges out', () => {
    const a = rig()
    a.run(0.5)
    a.spawned[0]!.state = 'dead'
    a.run(OUT_TIME + 0.5)
    const b = rig()
    b.feat.restore(JSON.parse(JSON.stringify(a.feat.save())))
    b.run(1)
    expect(b.feat.drones[0]!.arrow.root.visible).toBe(false)
  })

  it('a quick shot takes the drone (one hit)', () => {
    const r = rig()
    r.run(0.2)
    const d = r.spawned[0]!
    expect(d.hp).toBeLessThanOrEqual(1)
  })

  it('a resumed stage keeps its bridges out, or brings the drone back', () => {
    const a = rig()
    a.run(0.5)
    a.spawned[0]!.state = 'dead'
    a.run(OUT_TIME + 0.5)
    const saved = JSON.parse(JSON.stringify(a.feat.save()))
    const b = rig()
    b.feat.restore(saved)
    for (const x of b.feat.bridges) {
      expect(x.p).toBe(1)
      expect(floorAt(b.nav, (x.def.i + 1.5) * CELL, (x.def.j + 0.5) * CELL)).toBeCloseTo(x.def.y, 5)
    }
    // Not yet shot: folded, with the drone made again.
    const c = rig()
    c.run(0.5)
    const s2 = JSON.parse(JSON.stringify(c.feat.save()))
    const d = rig()
    d.feat.restore(s2)
    d.run(0.5)
    expect(d.spawned).toHaveLength(1)
    for (const x of d.feat.bridges) expect(x.p).toBe(0)
  })

  it('Atlas says her line once, at the foot of the first tower', () => {
    const r = rig()
    const first = r.feat.bridges[0]!
    ;(r.body as unknown as { x: number; y: number; z: number }).x = first.x - 2.5 * CELL
    ;(r.body as unknown as { x: number; y: number; z: number }).z = first.z
    ;(r.body as unknown as { x: number; y: number; z: number }).y = 0
    r.run(0.5)
    r.run(0.5)
    expect(r.said).toEqual(['hint.scrapyard.bridge'])
  })
})
