// @vitest-environment jsdom
// The lab is one mesh (owner, 2026-12-27: it drew 540,000 triangles in 130
// draws). What keeps it that way: the whole room and hall inside a triangle
// budget, the rooms' runs in the one index covering all of it, the valley over
// the table a rough shape in one draw, every Master's hologram light, and the
// sight rule that leaves out what a wall hides.

import { describe, expect, it, vi } from 'vitest'
import { Frustum, Matrix4, Mesh, PerspectiveCamera, Vector3, type BufferGeometry } from 'three'

vi.mock('@/game/world/textures', async (orig) => {
  const { Texture } = await import('three')
  return { ...(await orig<object>()), levelAtlas: () => new Texture(), glowTexture: () => new Texture(), ringTexture: () => new Texture() }
})

import {
  buildChipLab, buildForge, buildGate, buildHallShell, buildHoloTable, buildLabFront, buildCupStand, buildBoardFrames, buildSpire, buildStars, buildTrophies,
  buildWeaponRack, HALL_CUTS, holoSpot, padDisc, padParts, portalFrame, portalScreen
} from '@/game/models/hubHall'
import { ForgeFire } from '@/game/fx/forgeFire'
import { buildDiorama } from '@/game/models/diorama'
import { labParts } from '@/game/models/labSet'
import { teleporterParts } from '@/game/models/props'
import { stillCapsule } from '@/game/models/stasis'
import { THEMES } from '@/game/world/themes'
import { SkinBuilder } from '@/game/models/labSkin'
import { canSee } from '@/game/sim/hubSight'
import { CUP_SPOT, HALL_HALF, POIS, POI_BY_ID, ROWS, TABLE_Z, TROPHY_SPOT, rayHit, rowZ, WALLS } from '@/game/world/hubLayout'

const tris = (g: BufferGeometry): number => (g.index ? g.index.count : g.attributes.position!.count) / 3

/** Faces whose corners run the other way round than their normals say: the
 *  renderer drops them, and the piece vanishes from the one side it is seen. */
const flipped = (g: BufferGeometry): string[] => {
  const [p, n, ix] = [g.attributes.position!, g.attributes.normal, g.index]
  if (!n) return []
  const v = [0, 1, 2].map(() => new Vector3())
  const out: string[] = []
  const [e, f, m, q] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]
  for (let i = 0; i < (ix ? ix.count : p.count); i += 3) {
    const k = [0, 1, 2].map(j => (ix ? ix.getX(i + j) : i + j))
    k.forEach((a, j) => v[j]!.fromBufferAttribute(p, a))
    f.crossVectors(e.subVectors(v[1]!, v[0]!), q.subVectors(v[2]!, v[0]!))
    if (f.length() < 1e-7) continue
    m.set(0, 0, 0)
    for (const a of k) m.add(q.fromBufferAttribute(n, a))
    if (f.normalize().dot(m.normalize()) < -0.1) out.push(v[0]!.toArray().map(x => x.toFixed(2)).join(','))
  }
  return out
}

const standing = () => {
  const lit = Array.from({ length: 10 }, () => '#ffc21a')
  return [
    labParts().parts, buildHallShell(), buildLabFront(), buildHoloTable(), buildGate(),
    buildWeaponRack(POI_BY_ID.hero.side as -1, POI_BY_ID.hero.z, lit), buildForge(POI_BY_ID.workshop.side as 1, POI_BY_ID.workshop.z),
    buildChipLab(POI_BY_ID.circuits.side as -1, POI_BY_ID.circuits.z), buildCupStand(CUP_SPOT.side, CUP_SPOT.z), buildBoardFrames([0, 1, 2]),
    buildTrophies(TROPHY_SPOT.side, TROPHY_SPOT.z, lit)
  ]
}

const wholeLab = () => {
  const s = new SkinBuilder(HALL_CUTS)
  for (const p of standing()) s.parts(p)
  for (const p of POIS) {
    if (p.kind === 'station') continue
    s.parts(padParts(p.x, p.z, p.kind === 'job')).slot(0, padDisc().translate(p.x, 0.34, p.z))
    if (p.kind === 'story' && p.side !== 0) s.parts(portalFrame(p.side, p.z)).slot(1, portalScreen(p.side, p.z))
  }
  return s.sky(...buildSpire(), buildStars()).build()
}

describe('the lab in one mesh', () => {
  const lab = wholeLab()

  it('all that stands still, in under 50,000 triangles', () => {
    expect(lab.shown).toBeGreaterThan(15000)
    expect(lab.shown).toBeLessThan(50000)
  })

  it('no face turned away from the side it is made for (the roof arches had no underside)', () => {
    const all = [...standing(), teleporterParts(THEMES.scrapyard), stillCapsule(true), stillCapsule(false), padParts(0, 0, false), padParts(0, 0, true), portalFrame(1, 0)]
    const bad = all.flatMap((p, k) => (['plain', 'toon', 'glow'] as const).flatMap(kind =>
      ((p as { plain?: BufferGeometry[]; toon: BufferGeometry[]; glow: BufferGeometry[] })[kind] ?? []).flatMap((g, i) => {
        const f = flipped(g)
        return f.length ? [`${k} ${kind} ${i}: ${f.length} of ${tris(g)} at ${f[0]}`] : []
      })))
    expect(bad).toEqual([])
    expect(buildSpire().flatMap(flipped)).toEqual([])
    // Every star shows its face to who stands in the hall
    const p = buildStars().attributes.position!
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
    const eye = new Vector3(0, 2, 40)
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i)
      const face = b.fromBufferAttribute(p, i + 1).sub(a).cross(c.fromBufferAttribute(p, i + 2).sub(a))
      expect(face.dot(c.copy(eye).sub(a))).toBeGreaterThan(0)
    }
  })

  it('the forge burns: a dozen triangles in the hearth, and its light flickers', () => {
    const f = new ForgeFire()
    expect(tris(f.mesh.geometry)).toBeLessThanOrEqual(12)
    const seen = Array.from({ length: 40 }, () => { f.update(0.05); return f.flick })
    expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(0.15)
    expect(Math.min(...seen)).toBeGreaterThan(0.7)
    expect(Math.max(...seen)).toBeLessThan(1.3)
    f.dispose()
  })

  it('draws a run of rooms: less of it from inside the hall, all of it without a view', () => {
    const cam = new PerspectiveCamera(70, 16 / 9, 0.1, 420)
    const see = (x: number, y: number, z: number, tx: number, tz: number, closed?: (k: number) => boolean): number => {
      cam.position.set(x, y, z)
      cam.lookAt(tx, y, tz)
      cam.updateMatrixWorld()
      lab.show(new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), closed)
      return lab.shown
    }
    lab.show(null)
    const all = lab.shown
    // Down the hall from its middle: the rooms behind are left out
    const ahead = see(0, 1.7, rowZ(4), 0, 100)
    expect(ahead).toBeGreaterThan(0)
    expect(ahead).toBeLessThan(all * 0.6)
    // Into a niche: that room and its neighbours
    expect(see(0, 1.7, rowZ(4), 9, rowZ(4))).toBeLessThan(all * 0.55)
    // A shut room costs nothing
    expect(see(0, 1.7, rowZ(1), 0, -20, k => k === 0)).toBeLessThan(see(0, 1.7, rowZ(1), 0, -20))
  })

  it('the index stays inside its corners, and every room has its share', () => {
    const g = lab.geometry
    const n = g.attributes.position!.count
    lab.show(null)
    // (The sky lies in the index four times; between the first room and the last are two)
    const sky = [...buildSpire(), buildStars()].reduce((a, q) => a + tris(q), 0)
    expect(g.index!.count / 3).toBe(lab.shown + 2 * sky)
    for (let i = 0; i < g.index!.count; i++) if (g.index!.getX(i) >= n) throw new Error('index out of range')
  })
})

describe('the valley over the table', () => {
  it('is one mesh of under 5,000 triangles', () => {
    const shown: Mesh[] = []
    buildDiorama({ holo: true, table: true }).root.traverseVisible((o) => { if ((o as Mesh).isMesh) shown.push(o as Mesh) })
    expect(shown.length).toBe(1)
    expect(tris(shown[0]!.geometry)).toBeLessThan(5000)
    expect(tris(shown[0]!.geometry)).toBeGreaterThan(1000)
  })
})

describe('what is seen from where (`hubSight.ts`)', () => {
  const story = POIS.filter(p => p.kind === 'story' && p.side !== 0)

  it('from the lab hardly any Master, from the hall never those behind a wall', () => {
    const from = (x: number, z: number): number => story.filter((p) => { const [hx, hz] = holoSpot(p); return canSee(x, z, hx, hz, 1.1) }).length
    expect(from(0, -4)).toBeLessThan(4)
    expect(from(-5, 2)).toBeLessThan(4)
    expect(from(0, rowZ(6))).toBeGreaterThan(1)
  })

  it('never hides what a clear line reaches: every place walked, every place looked at', () => {
    // Against the walls the camera itself collides with
    let clear = 0
    for (let z = -6; z < rowZ(ROWS - 1) + 4; z += 0.7) for (const x of [-5.5, -3, 0, 1.6, 4, 5.8]) {
      if (z > 6.5 && z < 12.5 && Math.abs(x) > 1.6) continue
      for (const p of story) {
        const [hx, hz] = holoSpot(p)
        for (const [dx, dz] of [[0, 0], [0, 0.9], [0, -0.9], [-p.side * 0.8, 0]] as const) {
          if (rayHit(x, z, hx + dx, hz + dz, WALLS) < 1) continue
          clear++
          if (!canSee(x, z, hx, hz, 1.1)) throw new Error(`${p.id} hidden from ${x}, ${z.toFixed(1)}`)
        }
      }
    }
    expect(clear).toBeGreaterThan(200)
  })

  it('the lab is seen from the hall through its door alone', () => {
    expect(canSee(0, 30, 0, TABLE_Z, 1.6)).toBe(true)
    expect(canSee(5, 14, -6, 1, 0.7)).toBe(false)
    expect(canSee(HALL_HALF + 2, rowZ(3), 0, TABLE_Z, 1.6)).toBe(false)
  })
})
