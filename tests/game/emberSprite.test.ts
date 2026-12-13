// @vitest-environment jsdom
// #219: the Ember Sprite, a small fire elemental of the Meltdown's hidden run,
// and the "weak" copy of any machine the swarm is made of: smaller, and put out
// by one or two shots.
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/game/audio/sfx', () => ({ sfx: () => {} }))
vi.mock('@/use/useAds', () => ({ showMidgameAd: async () => {} }))
vi.mock('@/use/useAdGate', () => ({ canShowInterstitial: () => false, markInterstitialShown: () => {} }))
vi.mock('@/use/useCrazyGames', () => ({ triggerHappytime: () => {} }))
vi.mock('@/game/engine/app', () => ({ app: { setMode: () => {}, setWanted: () => {} } }))
vi.mock('@/game/fx/markers', async () => {
  const { Mesh, Group } = await import('three')
  return { makeBlobShadow: () => new Mesh(), makeTeleRing: () => new Group(), setTeleRing: () => {}, ShockRings: class {}, TargetArrow: class {} }
})
vi.mock('@/game/world/textures', async (orig) => {
  const { Texture } = await import('three')
  return { ...(await orig<object>()), glowTexture: () => new Texture(), ringTexture: () => new Texture() }
})

import { createEnemy, updateEnemy, WEAK_HP, WEAK_SCALE, SMALL_DRONE_SCALE } from '@/game/sim/enemies'
import { ENEMIES } from '@/game/data/enemies'
import { createNav } from '@/game/world/nav'
import { CELL, type MapData, type Room } from '@/game/world/levelGen'
import type { World } from '@/game/sim/world'

const DT = 1 / 60
const W = 30
const ROOM = { id: 0, x0: 2, z0: 2, w: 26, h: 26, depth: 0, parent: -1, children: [], role: 'fight', door: -1, cells: [] } as unknown as Room
const stubs = (): unknown => new Proxy({}, { get: () => () => {} })

const world = () => {
  const cell = new Uint8Array(W * W).fill(1)
  const map = { w: W, h: W, cell, pillars: [], room: new Int16Array(W * W), navBlock: new Uint8Array(W * W), rooms: [ROOM] } as unknown as MapData
  const hits: string[] = []
  const noop = (): void => {}
  const w = {
    map, nav: createNav(map), time: 0,
    player: { x: 15 * CELL, z: 15 * CELL, y: 0, yaw: 0, pitch: 0 },
    combat: { iframes: 0 } as World['combat'],
    enemies: [] as World['enemies'],
    fx: stubs(), markers: { spawn: noop }, shocks: stubs(),
    fireEnemyShot: noop, lobShell: noop, spawnWave: noop, spawnRing: noop, fireOrb: noop, pull: noop, slowPlayer: noop,
    spawnEnemy: noop, hitPlayer: (_e: unknown, _d: number, o: { kind: string }) => { hits.push(o.kind); return 'hit' }, shake: noop, sfx: noop
  } as unknown as World
  return { w, hits }
}

describe('the Ember Sprite (#219)', () => {
  it('is a small melee machine: a coal body with a name of its own', () => {
    const e = createEnemy('ember', 1, 0, 0, 0)
    expect(e.nameKey).toBe('enemy.ember')
    expect(e.def.kind).toBe('ember')
    expect(e.def.range[1]).toBeLessThanOrEqual(2)
    expect(e.def.radius).toBeLessThan(0.5)
  })

  it('runs at Flux and bites with a lunge', () => {
    const { w, hits } = world()
    const e = createEnemy('ember', 1, w.player.x - 8, w.player.z, 0)
    e.awake = true
    e.state = 'engage'
    e.cd = 0
    w.enemies.push(e)
    let landed = false
    for (let k = 0; k < 60 * 12 && !landed; k++) {
      w.time += DT
      updateEnemy(w, e, DT)
      landed = hits.length > 0
    }
    expect(landed).toBe(true)
    expect(hits[0]).toBe('melee')
  })

  it('a weak copy is smaller and put out by one or two shots (10 damage a pellet)', () => {
    for (const kind of ['ember', 'heli'] as const) {
      const full = createEnemy(kind, 1, 0, 0, 0)
      const weak = createEnemy(kind, 1, 0, 0, 0, { weak: true })
      expect(weak.hp).toBe(Math.round(ENEMIES[kind].hp * WEAK_HP))
      expect(weak.hp, kind).toBeLessThanOrEqual(20)
      expect(weak.hp).toBeLessThan(full.hp)
      // A small red rotor drone is half size (SMALL_DRONE_SCALE).
      expect(weak.rig.root.scale.x).toBeCloseTo(kind === 'heli' ? SMALL_DRONE_SCALE : WEAK_SCALE)
      expect(full.rig.root.scale.x).toBe(1)
    }
    // An elite is never weak.
    expect(createEnemy('ember', 1, 0, 0, 0, { weak: true, elite: true }).rig.root.scale.x).toBeCloseTo(1.18)
  })
})
