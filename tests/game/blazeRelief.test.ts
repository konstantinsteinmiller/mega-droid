// @vitest-environment jsdom
// #Event-Analysis P3 (2026-12-08, the owner): the Blaze Master's stage lost
// 40 % of its starts. A Flux losing health fast there takes a third less of
// every hit and pit fall under 75 % of his bar, half under 50 %; once he has
// gone down to the Blaze Master and is back up in its arena, the Master deals
// 40 % of its damage.
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/game/audio/sfx', () => ({ sfx: () => {} }))
vi.mock('@/use/useAds', () => ({ showMidgameAd: async () => {} }))
vi.mock('@/use/useAdGate', () => ({ canShowInterstitial: () => false, markInterstitialShown: () => {} }))
vi.mock('@/use/useCrazyGames', () => ({ triggerHappytime: () => {} }))
vi.mock('@/game/engine/app', () => ({ app: { setMode: () => {}, setWanted: () => {} } }))

import { Mission, blazeRelief, BLAZE_BOSS_EASED, type MissionSetup } from '@/game/sim/mission'
import { hud } from '@/game/state/hud'
import { profile } from '@/game/state/profile'
import { createInput, type Input } from '@/game/engine/input'
import { SECTOR_BY_ID } from '@/game/data/regions'
import { baseStats } from '@/game/sim/stats'
import type { Quest } from '@/game/data/quests'
import type { Enemy } from '@/game/sim/world'

afterEach(() => { hud.phase = 'boot' })

/** A bare mission in `sector`: its story stage, or a job there. */
const mission = (sector: 'blaze' | 'cryo', kind: 'story' | 'job' = 'story') => {
  const s = SECTOR_BY_ID[sector]
  const setup: MissionSetup = { sector: s.id, seed: 1, rooms: 1, boss: false, enemyLevel: 1, encounters: s.encounters, stats: baseStats() }
  const m = new (Mission as unknown as new (s: MissionSetup, i: Input) => Mission)(setup, createInput())
  m.player = {
    x: 10, z: 10, px: 10, pz: 10, vx: 0, vz: 0, yaw: 0, pitch: 0, path: null, bob: 0, bobAmp: 0,
    y: 0, py: 0, vy: 0, ground: true, ladder: -1, plat: -1, air: 0, safeY: 0, mantle: 0, mx: 0, mz: 0
  }
  m.quest = { kind, sector } as Quest
  // revive()'s ring (no scene here).
  ;(m as unknown as { fx: object }).fx = { riseRing: () => {}, orbBurst: () => {}, sparks: () => {} }
  hud.phase = 'play'
  return m
}

/** What one unblockable 20-damage hit from `e` takes off at `hp01` of the bar. */
const taken = (m: Mission, e: Enemy, hp01: number): number => {
  const c = m.combat
  c.hp = c.maxHp * hp01
  c.iframes = 0
  c.dead = false
  const before = c.hp
  m.hitPlayer(e, 20, { blockable: false, fromX: 10, fromZ: 9, kind: 'shot' })
  return before - c.hp
}

const machine = { x: 10, z: 0, boss: false } as unknown as Enemy

describe('the Blaze stage softens as the bar runs low', () => {
  it('the tiers: full above 75 %, a third less below, half below 50 %', () => {
    expect(blazeRelief(1)).toBe(1)
    expect(blazeRelief(0.75)).toBe(1)
    expect(blazeRelief(0.74)).toBeCloseTo(0.67)
    expect(blazeRelief(0.5)).toBeCloseTo(0.67)
    expect(blazeRelief(0.49)).toBe(0.5)
    expect(blazeRelief(0.05)).toBe(0.5)
  })

  it('a machine\'s hit in the Blaze stage: 67 % of it under 75 %, half under 50 %', () => {
    profile.level = 5
    const m = mission('blaze')
    const full = taken(m, machine, 1)
    expect(full).toBeGreaterThan(10)
    expect(taken(m, machine, 0.7) / full).toBeCloseTo(0.67, 1)
    expect(taken(m, machine, 0.4) / full).toBeCloseTo(0.5, 1)
  })

  it('nowhere else: another sector, or a job in Blaze', () => {
    profile.level = 5
    for (const m of [mission('cryo'), mission('blaze', 'job')]) {
      const full = taken(m, machine, 1)
      expect(taken(m, machine, 0.4)).toBeCloseTo(full, 5)
    }
  })
})

describe('the Blaze Master, after a down to it in its arena', () => {
  const withBoss = (m: Mission) => {
    const boss = { x: 10, z: 0, boss: true, bossId: 'blazeMaster', state: 'engage' } as unknown as Enemy
    const r = m as unknown as { boss: Enemy | null; bossStarted: boolean }
    r.boss = boss
    r.bossStarted = true
    return boss
  }

  it('deals 40 % of its damage once Flux is back up', () => {
    profile.level = 5
    const m = mission('blaze')
    const boss = withBoss(m)
    const before = taken(m, boss, 1)
    expect(m.bossEased).toBe(false)
    // The Master takes him down (its hit the last); the defeat screen's reboot brings him back.
    taken(m, boss, 0.9)
    m.combat.dead = true
    m.revive()
    expect(m.bossEased).toBe(true)
    expect(taken(m, boss, 1) / before).toBeCloseTo(BLAZE_BOSS_EASED, 1)
    // Its machines are not eased by it.
    const full = taken(mission('blaze'), machine, 1)
    expect(taken(m, machine, 1)).toBeCloseTo(full, 5)
  })

  it('not after a down to a machine or a fall, nor once the Master is dead, nor in another stage', () => {
    profile.level = 5
    const a = mission('blaze')
    withBoss(a)
    taken(a, machine, 0.9)
    a.combat.dead = true
    a.revive()
    expect(a.bossEased).toBe(false)
    const b = mission('blaze')
    const boss = withBoss(b)
    taken(b, boss, 0.9)
    b.combat.dead = true
    ;(boss as unknown as { state: string }).state = 'dead'
    b.revive()
    expect(b.bossEased).toBe(false)
    const c = mission('cryo')
    withBoss(c)
    taken(c, (c as unknown as { boss: Enemy }).boss, 0.9)
    c.combat.dead = true
    c.revive()
    expect(c.bossEased).toBe(false)
  })
})
