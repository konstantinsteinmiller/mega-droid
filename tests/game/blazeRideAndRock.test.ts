// @vitest-environment jsdom
// 2026-12-14 (owner): the Blaze Master's lorry ride had too little time for
// its machines' health: the Wall Cannons and red Rotor Drones of its two rail
// rooms (uphill and down) have half of it. And the kit's `rock` is a broken
// stone, not a crumpled ball whose outline tore; the kit's `stone` (2026-12-16)
// is convex with a closed outline: the golems', the brute's and the Deep
// Mine boulder's rocks (not three stacked lumps whose outlines cut through
// each other, nor dents the outline showed through as dark spikes).
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/game/audio/sfx', () => ({ sfx: () => {} }))
vi.mock('@/game/audio/barks', () => ({ bark: () => {}, barkFor: () => {}, preloadBarks: () => {} }))
vi.mock('@/use/useAds', () => ({ showMidgameAd: async () => {} }))
vi.mock('@/use/useAdGate', () => ({ canShowInterstitial: () => false, markInterstitialShown: () => {} }))
vi.mock('@/use/useCrazyGames', () => ({ triggerHappytime: () => {} }))
vi.mock('@/game/engine/app', () => ({ app: { setMode: () => {}, setWanted: () => {} } }))

import { Vector3 } from 'three'
import { BLAZE_RIDE_HP, Mission } from '@/game/sim/mission'
import { generateStage } from '@/game/world/stages'
import { rock, paint, stone, xform } from '@/game/models/kit'
import { buildBoulder } from '@/game/models/stageProps/rock'
import { coplanarPairs } from './coplanar'
import type { BufferGeometry, Mesh } from 'three'

describe('the Blaze lorry ride', () => {
  const map = generateStage('blaze', 1)
  const rig = (sector: string): { toughen(e: unknown): void } => {
    const m = Object.create(Mission.prototype) as Record<string, unknown>
    Object.assign(m, {
      setup: { tutorial: false, stage: sector }, quest: { kind: 'story', sector }, map, runMul: null
    })
    return m as unknown as { toughen(e: unknown): void }
  }
  // What `toughen` reads of a machine (a real one needs a canvas for its rig).
  const hp = (sector: string, kind: string, room: number): number => {
    const e = { kind, room, boss: false, hp: 200, maxHp: 200, dmg: 10 }
    rig(sector).toughen(e)
    expect(e.hp).toBe(e.maxHp)
    return e.maxHp
  }
  const rail = map.terrain!.sections.flatMap((s, i) => (s === 'rail' ? [i] : []))
  const off = map.terrain!.sections.findIndex(s => s !== 'rail')

  it('has its two rail rooms, uphill and down', () => {
    expect(rail).toEqual([1, 2])
    expect(BLAZE_RIDE_HP).toBe(0.5)
  })
  it('the cannons and rotor drones on the ride have half the health they have off it', () => {
    for (const kind of ['turret', 'heli'] as const) {
      for (const room of rail) expect(hp('blaze', kind, room) / hp('blaze', kind, off)).toBeCloseTo(0.5, 1)
    }
  })
  it('other machines on the ride, and rail rooms of other stages, keep theirs', () => {
    expect(hp('blaze', 'trooper', 1)).toBe(hp('blaze', 'trooper', off))
    expect(hp('rotor', 'turret', 1)).toBe(hp('rotor', 'turret', off))
  })
})

describe('the rock', () => {
  it('is welded: one vertex per spot, so neither it nor its outline hull can crack', () => {
    const g = rock(0.34, 9)
    expect(g.index).not.toBeNull()
    const pos = g.attributes.position!
    const seen = new Set<string>()
    for (let i = 0; i < pos.count; i++) seen.add(`${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`)
    expect(seen.size).toBe(pos.count)
  })
  it('keeps its size (mean radius r), lies a little flat, and the same seed gives the same rock', () => {
    const g = rock(0.5, 7)
    const pos = g.attributes.position!
    let sum = 0
    let maxY = 0
    let maxX = 0
    for (let i = 0; i < pos.count; i++) {
      sum += Math.hypot(pos.getX(i), pos.getY(i), pos.getZ(i))
      maxY = Math.max(maxY, Math.abs(pos.getY(i)))
      maxX = Math.max(maxX, Math.abs(pos.getX(i)), Math.abs(pos.getZ(i)))
    }
    expect(sum / pos.count).toBeGreaterThan(0.4)
    expect(sum / pos.count).toBeLessThan(0.55)
    expect(maxY).toBeLessThan(maxX)
    expect(Array.from(rock(0.5, 7).attributes.position!.array)).toEqual(Array.from(pos.array))
    expect(Array.from(rock(0.5, 8).attributes.position!.array)).not.toEqual(Array.from(pos.array))
  })
  it('is broken stone: flat fracture faces, each its own tone, the paint carrying it', () => {
    const g = rock(0.5, 3)
    const nor = g.attributes.normal!
    const pos = g.attributes.position!
    // On a fracture face the normal leaves the direction from the middle.
    let flat = 0
    const d = new Vector3()
    for (let i = 0; i < pos.count; i++) {
      d.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize()
      if (d.x * nor.getX(i) + d.y * nor.getY(i) + d.z * nor.getZ(i) < 0.9) flat++
    }
    expect(flat / pos.count).toBeGreaterThan(0.15)
    const shade = g.userData.shade as Float32Array
    expect(shade.length).toBe(pos.count)
    expect(Math.max(...shade) - Math.min(...shade)).toBeGreaterThan(0.2)
    const col = paint(g, '#ffffff').attributes.color!
    const reds = new Set<number>()
    for (let i = 0; i < col.count; i++) reds.add(Math.round(col.getX(i) * 100))
    expect(reds.size).toBeGreaterThan(3)
  })
})

/** A geometry's triangles (indexed or not) as corner triples. */
const trisOf = (g: BufferGeometry): Vector3[][] => {
  const pos = g.attributes.position!
  const at = (i: number): Vector3 => new Vector3().fromBufferAttribute(pos, i)
  const out: Vector3[][] = []
  const n = g.index ? g.index.count : pos.count
  for (let i = 0; i < n; i += 3) {
    const k = (q: number): number => (g.index ? g.index.getX(q) : q)
    out.push([at(k(i)), at(k(i + 1)), at(k(i + 2))])
  }
  return out
}
/** Every face plane (no-area seams left out): n·p = d. */
const planesOf = (g: BufferGeometry): Array<{ n: Vector3; d: number }> => {
  const out: Array<{ n: Vector3; d: number }> = []
  for (const [a, b, c] of trisOf(g)) {
    const n = b!.clone().sub(a!).cross(c!.clone().sub(a!))
    if (n.lengthSq() < 1e-12) continue
    n.normalize()
    out.push({ n, d: n.dot(a!) })
  }
  return out
}
/** How far a point stands outside a convex stone (< 0: inside). */
const outside = (planes: Array<{ n: Vector3; d: number }>, q: Vector3): number =>
  planes.reduce((m, p) => Math.max(m, p.n.dot(q) - p.d), -Infinity)

/**
 * A kit `stone` an outline can wrap: convex (no corner in front of any face:
 * no dent for the hull to show through), and its hull, pushed out along the
 * normals as the outline shader does, closed (every edge shared by exactly
 * two triangles, wound opposite ways) and facing out everywhere.
 */
const expectOutlinable = (g: BufferGeometry, push = 0.035): void => {
  const planes = planesOf(g)
  const pos = g.attributes.position!
  let dent = 0
  for (let i = 0; i < pos.count; i++) dent = Math.max(dent, outside(planes, new Vector3().fromBufferAttribute(pos, i)))
  expect(dent).toBeLessThan(0.002)
  const idx = g.index!
  const edges = new Map<string, number>()
  for (let i = 0; i < idx.count; i += 3) {
    for (let e = 0; e < 3; e++) {
      const k = `${idx.getX(i + e)},${idx.getX(i + (e + 1) % 3)}`
      edges.set(k, (edges.get(k) ?? 0) + 1)
    }
  }
  for (const [k, n] of edges) {
    expect(n).toBe(1)
    const [a, b] = k.split(',')
    expect(edges.get(`${b},${a}`)).toBe(1)
  }
  const nor = g.attributes.normal!
  const P = (i: number): Vector3 => new Vector3().fromBufferAttribute(pos, i).addScaledVector(new Vector3().fromBufferAttribute(nor, i), push)
  g.computeBoundingBox()
  const mid = g.boundingBox!.getCenter(new Vector3())
  // Wound outward (by area: a corner's fan of many faces may fold a sliver).
  let inward = 0
  let total = 0
  for (let i = 0; i < idx.count; i += 3) {
    const a = P(idx.getX(i))
    const b = P(idx.getX(i + 1))
    const c = P(idx.getX(i + 2))
    const n = b.clone().sub(a).cross(c.clone().sub(a))
    const area = n.length() / 2
    total += area
    if (n.dot(a.add(b).add(c).divideScalar(3).sub(mid)) < 0) inward += area
  }
  expect(inward / total).toBeLessThan(0.001)
}

describe('the kit stone (the golems\' and the brute\'s rocks, thrown stones, the mine boulder)', () => {
  for (const [r, seed] of [[0.17, 9], [0.23, 11], [0.36, 7], [0.5, 3], [0.82, 3]] as const) {
    it(`r ${r}, seed ${seed}: convex, its outline closed and outside every face`, () => {
      expectOutlinable(stone(r, seed), r * 0.1)
      // Squashed as the brute's shield is: still so.
      expectOutlinable(xform(stone(r, seed), [0, 0, 0], [0.3, 0.5, 0], [1.05, 1.15, 0.24]), r * 0.05)
    })
  }
  it('keeps its size (mean radius about r), each face its own tone, same seed same stone', () => {
    const g = stone(0.5, 7)
    const pos = g.attributes.position!
    let sum = 0
    for (let i = 0; i < pos.count; i++) sum += Math.hypot(pos.getX(i), pos.getY(i), pos.getZ(i))
    expect(sum / pos.count).toBeGreaterThan(0.4)
    expect(sum / pos.count).toBeLessThan(0.6)
    const shade = g.userData.shade as Float32Array
    expect(shade.length).toBe(pos.count)
    expect(Math.max(...shade) - Math.min(...shade)).toBeGreaterThan(0.2)
    expect(Array.from(stone(0.5, 7).attributes.position!.array)).toEqual(Array.from(pos.array))
    expect(Array.from(stone(0.5, 8).attributes.position!.array)).not.toEqual(Array.from(pos.array))
  })
})

describe('the Deep Mine boulder', () => {
  const geos = (cracked: boolean): BufferGeometry[] => buildBoulder(cracked).children.map(c => (c as Mesh).geometry)

  for (const cracked of [false, true]) {
    it(`${cracked ? 'cracked' : 'whole'}: one stone on its cell's floor, inside its cell`, () => {
      const kids = buildBoulder(cracked).children
      // The stone and its outline, the scree and its own, a cracked one's glow.
      expect(kids.length).toBe(cracked ? 5 : 4)
      const g = geos(cracked)[0]!
      g.computeBoundingBox()
      expect(g.boundingBox!.min.y).toBeGreaterThan(-0.1)
      expect(g.boundingBox!.min.y).toBeLessThan(0.06)
      expect(g.boundingBox!.max.y).toBeGreaterThan(2)
      const pos = g.attributes.position!
      let reach = 0
      for (let i = 0; i < pos.count; i++) reach = Math.max(reach, Math.hypot(pos.getX(i), pos.getZ(i)))
      expect(reach).toBeLessThan(1.45)
    })

    it(`${cracked ? 'cracked' : 'whole'}: the stone is convex and its outline closed and outside it`, () => {
      expectOutlinable(geos(cracked)[0]!)
    })

    it(`${cracked ? 'cracked' : 'whole'}: its scree lies clear of it (no outline cuts across its face) and inside the cell`, () => {
      const [stoneG, , scree] = geos(cracked)
      const planes = planesOf(stoneG!)
      const q = scree!.attributes.position!
      expect(q.count).toBeGreaterThan(0)
      for (let i = 0; i < q.count; i++) {
        const v = new Vector3().fromBufferAttribute(q, i)
        expect(Math.hypot(v.x, v.z)).toBeLessThan(1.5)
        expect(outside(planes, v)).toBeGreaterThan(0.05)
      }
    })
  }

  it('a cracked one glows along cracks that lie on its faces, never in one plane with them', () => {
    const [stoneG, , , , glow] = geos(true)
    // Five cracks and their forks, five corners a step.
    expect(glow!.attributes.position!.count).toBeGreaterThan(5 * 60)
    expect(coplanarPairs([stoneG!, glow!])).toEqual([])
    // On the stone: no point of a crack stands farther off it than its
    // outline (3.5 cm; it would flap off the silhouette), none floats.
    const planes = planesOf(stoneG!)
    let most = -Infinity
    for (let i = 0; i < glow!.attributes.position!.count; i++) most = Math.max(most, outside(planes, new Vector3().fromBufferAttribute(glow!.attributes.position!, i)))
    expect(most).toBeLessThan(0.03)
    expect(most).toBeGreaterThan(0.005)
  })
})
