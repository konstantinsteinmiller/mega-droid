// The room crane as one skinned mesh and its outline (2026-12-21: two draw
// calls instead of ten): its moving parts are bones, and every vertex follows
// its own part rigidly as the bridge rolls, the trolley runs and the hook
// drops.

import { describe, expect, it } from 'vitest'
import { Mesh, SkinnedMesh, Vector3, type BufferGeometry, type Object3D } from 'three'
import { buildGantryCrane, finger, hiddenTops, inkBox } from '@/game/models/gantryCrane'
import { bbox, bboxSplit, bcyl, bdisc } from '@/game/models/kit'
import { buildCrate } from '@/game/models/props'
import { THEMES } from '@/game/world/themes'
import { generateStage } from '@/game/world/stages'
import { generateWakeUpCall } from '@/game/world/stages/tutorial'
import { planDecor } from '@/game/world/decor'

const skinned = (root: import('three').Object3D): SkinnedMesh[] => {
  const out: SkinnedMesh[] = []
  root.traverse(o => { if ((o as SkinnedMesh).isSkinnedMesh) out.push(o as SkinnedMesh) })
  return out
}

/** Vertex i of a skinned mesh where it is drawn now, in world space. */
const drawnAt = (m: SkinnedMesh, i: number): Vector3 => {
  m.parent!.updateMatrixWorld(true)
  m.skeleton.update()
  const v = new Vector3().fromBufferAttribute(m.geometry.attributes.position as never, i)
  m.applyBoneTransform(i, v)
  return v.applyMatrix4(m.matrixWorld)
}

describe('the room crane, skinned', () => {
  it('draws as one body and one outline (plus its beacon), the cable without an outline', () => {
    const c = buildGantryCrane(9, 6, 'none', { minus: [-3, 3], plus: [-3, 3] })
    const sk = skinned(c.root)
    expect(sk.length).toBe(2)
    let plain = 0
    c.root.traverse(o => { if ((o as Mesh).isMesh && !(o as SkinnedMesh).isSkinnedMesh) plain++ })
    expect(plain).toBe(1)
    const [body, line] = sk[0]!.renderOrder === -1 ? [sk[1]!, sk[0]!] : [sk[0]!, sk[1]!]
    expect(line.geometry.index!.count).toBeLessThan(body.geometry.index!.count)
    expect(line.geometry.attributes.position).toBe(body.geometry.attributes.position)
  })

  it('every part follows its bone: rails stay, the bridge rolls, the trolley runs, the hook drops with its tip', () => {
    const c = buildGantryCrane(9, 6, 'none')
    c.root.position.set(20, 5, -7)
    c.root.rotation.y = -Math.PI / 2
    c.root.updateMatrixWorld(true)
    const body = skinned(c.root).find(m => m.renderOrder !== -1)!
    const idx = body.geometry.attributes.skinIndex!
    const firstOf = (bone: number): number => { for (let i = 0; i < idx.count; i++) if (idx.getX(i) === bone) return i; return -1 }
    const rail = firstOf(0), bridge = firstOf(1), hook = firstOf(4)
    const tip = (): Vector3 => { c.root.updateMatrixWorld(true); return c.hookTip.getWorldPosition(new Vector3()) }
    const r0 = drawnAt(body, rail), b0 = drawnAt(body, bridge)
    const hookOff = drawnAt(body, hook).sub(tip())
    c.at(2, 1.2)
    c.setDrop(3.5)
    // Rails: unmoved. Bridge: 2 m along the rails (the root's local x, turned
    // onto world z here). Hook: still the same offset from the tip it carries.
    expect(drawnAt(body, rail).distanceTo(r0)).toBeLessThan(1e-4)
    const db = drawnAt(body, bridge).sub(b0)
    expect(db.length()).toBeCloseTo(2, 3)
    expect(Math.abs(db.z)).toBeCloseTo(2, 3)
    expect(drawnAt(body, hook).sub(tip()).distanceTo(hookOff)).toBeLessThan(1e-4)
    expect(tip().y).toBeLessThan(5 + 0.9 - 3.5 + 0.01)
  })
})

/** Triangles of everything under `root`, ink included. */
const count = (root: Object3D): number => {
  let n = 0
  root.traverse(o => { const g = (o as Mesh).geometry; if (g) n += (g.index ? g.index.count : g.attributes.position!.count) / 3 })
  return n
}

/** Edges that only one triangle has (by place, not by index). */
const openEdges = (g: BufferGeometry): number => {
  const p = g.attributes.position!
  const at = (i: number): string => [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(4)).join()
  const seen = new Map<string, number>()
  for (let i = 0; i < g.index!.count; i += 3) for (let k = 0; k < 3; k++) {
    const e = [at(g.index!.getX(i + k)), at(g.index!.getX(i + (k + 1) % 3))].sort().join('|')
    seen.set(e, (seen.get(e) ?? 0) + 1)
  }
  return [...seen.values()].filter(n => n !== 2).length
}

/** Every face wound the way its corners' normals look. */
const facesOut = (g: BufferGeometry): boolean => {
  const [a, b, c, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]
  for (let i = 0; i < g.index!.count; i += 3) {
    const ix = [0, 1, 2].map(k => g.index!.getX(i + k))
    a.fromBufferAttribute(g.attributes.position as never, ix[0]!)
    b.fromBufferAttribute(g.attributes.position as never, ix[1]!).sub(a)
    c.fromBufferAttribute(g.attributes.position as never, ix[2]!).sub(a)
    b.cross(c)
    const sum = new Vector3()
    for (const k of ix) sum.add(n.fromBufferAttribute(g.attributes.normal as never, k))
    if (b.dot(sum) <= 0) return false
  }
  return true
}

describe('bevelled pieces (owner, 2026-12-27)', () => {
  it('are closed, faces outward, no corner split: an ink hull round them has no cracks', () => {
    for (const g of [bbox(1, 2, 0.5, 0.1), bcyl(0.6, 0.3, 0.07), bcyl(0.22, 0.7, 0.04, 8), bdisc(0.4, 0.06, 0.05)]) expect(openEdges(g)).toBe(0)
    for (const g of [bbox(1, 2, 0.5, 0.1), bcyl(0.6, 0.3, 0.07), bcyl(0.22, 0.7, 0.04, 8)]) expect(facesOut(g)).toBe(true)
    for (const g of Object.values(bboxSplit(1, 1, 1, 0.1)).slice(0, 2)) expect(facesOut(g as BufferGeometry)).toBe(true)
  })

  it('a crate is under 750 triangles with its ink, a room crane under 1,300, a claw one under 1,500', () => {
    expect(count(buildCrate(THEMES.scrapyard).root)).toBeLessThan(750)
    const posts = { minus: [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5], plus: [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5] }
    expect(count(buildGantryCrane(18, 18, 'none', posts, false, true).root)).toBeLessThan(1300)
    expect(count(buildGantryCrane(18, 18, 'claw', posts).root)).toBeLessThan(1500)
  })

  it("the grab's fingers look outward, their ink open only inside the hub; a striped box's ink is closed", () => {
    const f = finger()
    for (const g of [...f.body, f.ink, inkBox(1.2, 0.4, 0.6)]) expect(facesOut(g)).toBe(true)
    expect(openEdges(f.ink)).toBe(4)
    expect(openEdges(inkBox(1.2, 0.4, 0.6))).toBe(0)
    // The open end sits within the six-sided hub (0.32 across its corners).
    const p = f.ink.attributes.position!
    const out = Array.from({ length: p.count }, (_, i) => Math.hypot(p.getX(i), p.getZ(i))).sort((q, r) => q - r)
    expect(out[3]).toBeLessThan(0.32 * Math.cos(Math.PI / 6))
  })
})

describe('upper faces nobody can see', () => {
  const ups = (below: boolean): { body: number; line: number } => {
    const c = buildGantryCrane(9, 6, 'none', undefined, false, below)
    const by = (line: boolean): number => {
      const m = skinned(c.root).find(o => (o.renderOrder === -1) === line)!
      const g = m.geometry
      let n = 0
      const [a, b, d] = [new Vector3(), new Vector3(), new Vector3()]
      for (let i = 0; i < g.index!.count; i += 3) {
        const ix = [0, 1, 2].map(k => g.index!.getX(i + k))
        if (g.attributes.skinIndex!.getX(ix[0]!) > 2) continue
        a.fromBufferAttribute(g.attributes.position as never, ix[0]!)
        b.fromBufferAttribute(g.attributes.position as never, ix[1]!).sub(a)
        d.fromBufferAttribute(g.attributes.position as never, ix[2]!).sub(a)
        if (b.cross(d).normalize().y > 0.9) n++
      }
      return n
    }
    return { body: by(false), line: by(true) }
  }
  it('are left out of rails, bridge and trolley, but not out of the ink (it draws the top edge)', () => {
    expect(ups(true).body).toBe(0)
    expect(ups(true).line).toBeGreaterThan(5)
    expect(ups(false).body).toBeGreaterThan(5)
  })
  it('only where no floor of the level is high enough to look down on the rails', () => {
    expect(hiddenTops([0, 3], 5.8)).toBe(true)
    expect(hiddenTops([0, 10], 9.9)).toBe(false)
    const cranes = planDecor(generateWakeUpCall(1), 'scrapyard').cranes
    expect(cranes.length).toBeGreaterThan(5)
    expect(cranes.every(c => c.below)).toBe(true)
    // The Polarity Works' hall at 10 m looks over its cranes at 9.9 m
    expect(planDecor(generateStage('magnet', 1), 'magnet').cranes.some(c => !c.below)).toBe(true)
  })
})
