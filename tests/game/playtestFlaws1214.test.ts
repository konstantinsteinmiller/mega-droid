// @vitest-environment jsdom
// 2026-12-14, the playtest-flaws report's ranked flaws 1–5 and four smaller ones:
//  - Pits: the tutorial's cost nothing and skip the rescue scene; after a
//    mission's first fall a short fade; a pit alone never ends a run.
//  - A walk off the lip that cannot carry (a one-cell pit onto a ledge a
//    storey lower) has a "SLIDE!" decal before it, never coplanar with the floor.
//  - The wall-kick shafts lose their ladder look (no long side rails).
//  - Door frames: a body caught on a corner eases round it into the opening.
//  - Blaze: Wall Cannons −30 %, two gels on a first clear.
//  - Touch: the lock stands aside 2.5 s after a look; a phone looks faster.
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/game/audio/sfx', () => ({ sfx: () => {} }))
vi.mock('@/game/audio/barks', () => ({ bark: () => {}, barkFor: () => {}, preloadBarks: () => {} }))
vi.mock('@/use/useAds', () => ({ showMidgameAd: async () => {} }))
vi.mock('@/use/useAdGate', () => ({ canShowInterstitial: () => false, markInterstitialShown: () => {} }))
vi.mock('@/use/useCrazyGames', () => ({ triggerHappytime: () => {} }))
vi.mock('@/game/engine/app', () => ({ app: { setMode: () => {}, setWanted: () => {} } }))

import {
  BLAZE_CANNON_DMG, BLAZE_START_GELS, LOCK_RESUME, Mission, PHONE_LOOK_MUL, PIT_FADE, SLIDE_CUE_NEAR
} from '@/game/sim/mission'
import { DECAL_UP, SLIDE_DROP, WALK_DROP, slideSpots } from '@/game/fx/slideMarks'
import { createNav, moveCircle, slipCorner, floorAt } from '@/game/world/nav'
import { CELL, cellCenter, type MapData } from '@/game/world/levelGen'
import { generateStage } from '@/game/world/stages'
import { generateWakeUpCall } from '@/game/world/stages/tutorial'
import { kickShaftParts } from '@/game/world/climbMesh'
import { THEMES } from '@/game/world/themes'
import { PLAYER_R } from '@/game/sim/constants'
import { hudEvents } from '@/game/state/hud'

describe('pit falls', () => {
  type Fall = { pitFall(out: [number, number]): void; combat: { hp: number }; pitFalls: number; freezes: number; placed: number }
  const rig = (tutorial: boolean, hp = 10): Fall => {
    const m = Object.create(Mission.prototype) as Record<string, unknown>
    let freezes = 0
    let placed = 0
    Object.assign(m, {
      setup: { tutorial },
      combat: { hp, maxHp: 10, slideT: 0, iframes: 0 },
      player: { x: 5, z: 5, y: -3, px: 5, pz: 5, py: -3, vx: 1, vz: 0, vy: -5, yaw: 0 },
      climb: { pitCost: 0.15, pitFloor: () => -4, respawn: () => ({ x: 1, y: 0, z: 1, yaw: 0 }) },
      walk: null, gapLink: null, gapAir: false, pitFalls: 0, slidePulseUntil: -1,
      training: { done: new Set() }, freeze: { active: false },
      time: 0, dirty: false, lastHitCause: '', rescue: null,
      rescueSpot: () => ({ x: 2, y: 0, z: 2, yaw: 0 }),
      startFreeze: () => { freezes++ },
      placeAfterFall: () => { placed++ },
      checkDown: () => {},
      sfx: () => {}, shake: () => {}, say: () => {}
    })
    Object.defineProperty(m, 'freezes', { get: () => freezes })
    Object.defineProperty(m, 'placed', { get: () => placed })
    Object.defineProperty(m, 'blazeStage', { get: () => false })
    return m as unknown as Fall
  }

  it('the tutorial: free, and no rescue scene, only a short fade', () => {
    const m = rig(true)
    hudEvents.length = 0
    m.pitFall([0, 0])
    expect(m.combat.hp).toBe(10)
    expect(m.freezes).toBe(0)
    expect(m.placed).toBe(1)
    expect(hudEvents.some(e => e.t === 'flash' && e.strength === PIT_FADE)).toBe(true)
  })

  it('a mission: the first fall is shown, the next ones fade; a pit alone never ends the run', () => {
    const m = rig(false, 2)
    m.pitFall([0, 0])
    expect(m.freezes).toBe(1)
    expect(m.combat.hp).toBe(1)
    m.pitFall([0, 0])
    expect(m.freezes).toBe(1)
    expect(m.combat.hp).toBeGreaterThanOrEqual(1)
    expect(m.pitFalls).toBe(2)
  })
})

describe('"SLIDE!" before a crossing a walk cannot carry', () => {
  it('Blaze\'s catwalks have their deep crossing marked, the tutorial has none', () => {
    const blaze = generateStage('blaze', 1)
    const spots = slideSpots(blaze, createNav(blaze))
    expect(spots.length).toBeGreaterThanOrEqual(1)
    const nav = createNav(blaze)
    for (const s of spots) {
      // On floor, facing a pit, with a floor past it a storey lower.
      const dx = -Math.sin(s.yaw)
      const dz = -Math.cos(s.yaw)
      const i = Math.floor(s.x / CELL + dx)
      const j = Math.floor(s.z / CELL + dz)
      expect(blaze.terrain!.pit[j * blaze.w + i]).toBeTruthy()
      const far = floorAt(nav, s.x + dx * CELL * 2, s.z + dz * CELL * 2, s.y + 0.5)
      expect(s.y - far).toBeGreaterThan(WALK_DROP)
      expect(s.y - far).toBeLessThanOrEqual(SLIDE_DROP)
    }
    // One per run of lip cells: Blaze's three-cell lip is one mark.
    expect(spots.length).toBeLessThanOrEqual(3)
    const tut = generateWakeUpCall(1)
    expect(slideSpots(tut, createNav(tut))).toHaveLength(0)
  })

  it('the mark floats centimetres over the floor: never coplanar with it', () => {
    expect(DECAL_UP).toBeGreaterThanOrEqual(0.03)
  })
})

describe('the wall-kick shafts', () => {
  it('no long side rails: nothing taller than a metre (a ladder\'s stiles were the whole shaft)', () => {
    for (const s of ['blaze', 'gale', 'neon'] as const) {
      const t = generateStage(s, 2).terrain!
      for (const id of t.climbs!.flatMap(c => c.ladders)) {
        const L = t.ladders[id]!
        if (!L.kick) continue
        const parts = kickShaftParts(L, THEMES[s])
        for (const g of [...parts.toon, ...parts.glow]) {
          g.computeBoundingBox()
          const b = g.boundingBox!
          expect(b.max.y - b.min.y, `${s} shaft ${id}`).toBeLessThan(1)
        }
      }
    }
  })
})

describe('door frames', () => {
  // A wall across z at j = 10 with a one-cell doorway at i = 10 (x 30–33).
  const W = 20
  const cell = new Uint8Array(W * W).fill(1)
  for (let i = 0; i < W; i++) if (i !== 10) cell[10 * W + i] = 0
  const map = { w: W, h: W, cell, pillars: [], room: new Int16Array(W * W), navBlock: new Uint8Array(W * W), rooms: [] } as unknown as MapData
  const nav = createNav(map)
  const walk = (slip: boolean): number => {
    // Just beside the opening's left post, walking straight at the wall.
    let x = 29.8
    let z = 27
    const out: [number, number] = [0, 0]
    for (let k = 0; k < 120; k++) {
      const dz = 4.7 / 60
      moveCircle(nav, x, z, 0, dz, PLAYER_R, out)
      if (slip) slipCorner(nav, x, z, 0, dz, PLAYER_R, out)
      x = out[0]
      z = out[1]
    }
    return z
  }
  it('a body caught on the post eases round it and through', () => {
    expect(walk(false)).toBeLessThan(cellCenter(10) - CELL / 2)
    expect(walk(true)).toBeGreaterThan(33)
  })
})

describe('tuning', () => {
  it('Blaze: Wall Cannons −30 %, a first clear starts with two gels', () => {
    expect(BLAZE_CANNON_DMG).toBeCloseTo(0.7)
    expect(BLAZE_START_GELS).toBe(2)
  })
  it('touch: the lock stands aside 2.5 s after a look, a phone looks 1.5–2× faster', () => {
    expect(LOCK_RESUME).toBe(2.5)
    expect(PHONE_LOOK_MUL).toBeGreaterThanOrEqual(1.5)
    expect(PHONE_LOOK_MUL).toBeLessThanOrEqual(2)
  })
  it('the slide cue only for a leap coming down near Flux', () => {
    expect(SLIDE_CUE_NEAR).toBeLessThanOrEqual(4)
  })
})
