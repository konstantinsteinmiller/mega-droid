// @vitest-environment jsdom
// 2026-12-14 (owner): the Blaze Master's lorry ride had too little time for
// its machines' health: the Wall Cannons and red Rotor Drones of its two rail
// rooms (uphill and down) have half of it. And the kit's `rock` is a broken
// stone, not a crumpled ball whose outline tore; the Deep Mine's boulder is
// one of them (not three stacked lumps whose outlines cut through each other).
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
import { rock, paint } from '@/game/models/kit'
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

describe('the Deep Mine boulder', () => {
  const geos = (cracked: boolean): BufferGeometry[] => buildBoulder(cracked).children.map(c => (c as Mesh).geometry)
  for (const cracked of [false, true]) {
    it(`${cracked ? 'cracked' : 'whole'}: one stone on its cell's floor, inside its cell`, () => {
      const kids = buildBoulder(cracked).children
      // The stone, its outline (the same geometry), and a cracked one's glow.
      expect(kids.length).toBe(cracked ? 3 : 2)
      expect((kids[1] as Mesh).geometry).toBe((kids[0] as Mesh).geometry)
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
  }
  it('a cracked one glows along cracks that lie on its faces, never in one plane with them', () => {
    const [stone, , glow] = geos(true)
    expect(glow!.attributes.position!.count).toBeGreaterThan(24 * 12)
    expect(coplanarPairs([stone!, glow!])).toEqual([])
    stone!.computeBoundingSphere()
    glow!.computeBoundingBox()
    // On the stone, not floating off it.
    expect(glow!.boundingBox!.max.y).toBeLessThan(stone!.boundingBox!.max.y)
  })
})
