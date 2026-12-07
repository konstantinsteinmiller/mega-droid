// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/game/audio/sfx', () => ({ sfx: () => {} }))
vi.mock('@/use/useAds', () => ({ showMidgameAd: async () => {} }))
vi.mock('@/use/useAdGate', () => ({ canShowInterstitial: () => false, markInterstitialShown: () => {} }))
vi.mock('@/use/useCrazyGames', () => ({ triggerHappytime: () => {} }))
vi.mock('@/game/engine/app', () => ({ app: { setMode: () => {}, setWanted: () => {} } }))
vi.mock('@/game/engine/renderer', async (orig) => {
  const f: unknown = new Proxy(function () {}, {
    get: (_t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'then' ? undefined : f), apply: () => f, set: () => true
  })
  return { ...(await orig<object>()), getRenderer: () => f, hasRenderer: () => false }
})
const done = vi.hoisted(() => ({ finishes: [] as boolean[] }))
vi.mock('@/game/flow', async (orig) => ({
  ...(await orig<typeof import('@/game/flow')>()),
  finishMission: async (success: boolean) => { done.finishes.push(success) },
  retryFromSnapshot: async () => {}
}))
vi.mock('@/game/state/profile', async (orig) => ({
  ...(await orig<typeof import('@/game/state/profile')>()),
  writeSnapshot: () => {},
  saveProfile: () => {}
}))

import { CELL } from '@/game/world/levelGen'
import { Mission, setupFromQuest } from '@/game/sim/mission'
import { storyQuest, tutorialQuest } from '@/game/data/quests'
import { SECTOR_BY_ID } from '@/game/data/regions'
import { createInput, consumeEdges } from '@/game/engine/input'
import { hud } from '@/game/state/hud'
import { profile } from '@/game/state/profile'

// No 2D canvas in jsdom: every texture paints into a context that takes anything.
const ctx: unknown = new Proxy(function () {}, {
  get: (_t, k) => (k === 'width' || k === 'height' ? 1 : k === 'data' ? new Uint8ClampedArray(4 * 256 * 256) : k === Symbol.toPrimitive ? () => 0 : ctx),
  set: () => true,
  apply: () => ctx
})
;(globalThis as unknown as { Path2D: unknown }).Path2D = class { constructor() { return ctx as object } }
;(HTMLCanvasElement.prototype as unknown as { getContext: () => unknown }).getContext = () => ctx


import { cellCenter } from '@/game/world/levelGen'
import { createTrailPath, buildTrailPath } from '@/game/fx/objectiveTrail'
import { levelTrackShown } from '@/components/hud/levelTrack'

// The level track (owner, 2026-12-07): how much of the walk from the start to
// the boss room is behind Flux, measured along the walk (A*), not as the crow
// flies; full in the boss room; gone where the map has no boss room.
type M = {
  update(dt: number, first: boolean): void; enter(): void; time: number
  player: { x: number; z: number; px: number; pz: number }
  map: { start: { x: number; z: number }; doors: Array<{ boss: boolean; i: number; j: number; to: number }>; rooms: Array<{ id: number; x0: number; z0: number; w: number; h: number }> }
  nav: never
}
const settle = (m: M): void => { for (let i = 0; i < 40; i++) m.update(1 / 60, true) }

describe('the level track', () => {
  it('runs 0 → about half → 1 along the walk to the boss room', async () => {
    const m = (await Mission.create(setupFromQuest(tutorialQuest(), null), createInput())) as unknown as M
    m.enter()
    for (let i = 0; i < 300; i++) m.update(1 / 60, true)
    hud.phase = 'play'
    expect(hud.levelProgress).toBeGreaterThanOrEqual(0)
    expect(hud.levelProgress).toBeLessThan(0.08)
    const door = m.map.doors.find(d => d.boss)!
    const path = createTrailPath(4096)
    expect(buildTrailPath(m.nav, m.map.start.x, m.map.start.z, cellCenter(door.i), cellCenter(door.j), path)).toBe(true)
    // Halfway along the walk (by arc length).
    let k = 1
    while (k < path.n - 1 && path.s[k]! < path.len / 2) k++
    m.player.x = m.player.px = path.x[k]!
    m.player.z = m.player.pz = path.z[k]!
    settle(m)
    expect(hud.levelProgress).toBeGreaterThan(0.3)
    expect(hud.levelProgress).toBeLessThan(0.75)
    // In the boss room: the end.
    const boss = m.map.rooms[door.to]!
    m.player.x = m.player.px = (boss.x0 + boss.w / 2) * CELL
    m.player.z = m.player.pz = (boss.z0 + boss.h / 2) * CELL
    settle(m)
    expect(hud.levelProgress).toBe(1)
  }, 120_000)

  it('shows only before the fight, with a Master at the end, while playing', () => {
    Object.assign(hud, { phase: 'play', compass: [{ bearing: 0, kind: 'objective', dist: 10 }], levelProgress: 0.4, missionBoss: 'scrapper', bossName: '', objectiveDone: false })
    expect(levelTrackShown()).toBe(true)
    hud.bossName = 'boss.scrapper'
    expect(levelTrackShown()).toBe(false)
    hud.bossName = ''
    hud.levelProgress = -1
    expect(levelTrackShown()).toBe(false)
    hud.levelProgress = 0.4
    hud.objectiveDone = true
    expect(levelTrackShown()).toBe(false)
    hud.objectiveDone = false
    hud.missionBoss = ''
    expect(levelTrackShown()).toBe(false)
  })
})
