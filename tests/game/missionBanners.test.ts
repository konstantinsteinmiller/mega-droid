// @vitest-environment jsdom
// The big moment banners (src/game/state/banner.ts) raised by the mission:
// ENEMY DEFEATED when a Core Master falls — once per boss, never for an
// ordinary machine — and GAME OVER when Flux goes down, with the defeat
// modal held back until that banner has had its BANNER_HOLD. (LEVEL CLEARED
// at the exit's lift-off is pinned in exitRun.test.ts.)

import { afterEach, describe, expect, it, vi } from 'vitest'
import { Color } from 'three'

vi.mock('@/game/audio/sfx', () => ({ sfx: () => {} }))
vi.mock('@/use/useAds', () => ({ showMidgameAd: async () => {} }))
vi.mock('@/use/useAdGate', () => ({ canShowInterstitial: () => false, markInterstitialShown: () => {} }))
vi.mock('@/use/useCrazyGames', () => ({ triggerHappytime: () => {} }))
vi.mock('@/game/engine/app', () => ({ app: { setMode: () => {}, setWanted: () => {} } }))

import { Mission, HP_BAR_SEGS, TUTORIAL_RESCUE, tutorialHitFloor, type MissionSetup } from '@/game/sim/mission'
import { BANNER_HOLD, banner } from '@/game/state/banner'
import { hud } from '@/game/state/hud'
import { flow } from '@/game/flow'
import { createInput, type Input } from '@/game/engine/input'
import { SECTORS } from '@/game/data/regions'
import { baseStats } from '@/game/sim/stats'
import type { Enemy } from '@/game/sim/world'

const STEP = 1 / 60

const mission = () => {
  const sector = SECTORS[0]!
  const setup: MissionSetup = {
    sector: sector.id, seed: 1, rooms: 1, boss: false, enemyLevel: 1, encounters: sector.encounters, stats: baseStats()
  }
  const m = new (Mission as unknown as new (s: MissionSetup, i: Input) => Mission)(setup, createInput())
  m.player = {
    x: 10, z: 10, px: 10, pz: 10, vx: 0, vz: 0, yaw: 0, pitch: 0, path: null, bob: 0, bobAmp: 0,
    y: 0, py: 0, vy: 0, ground: true, ladder: -1, plat: -1, air: 0, safeY: 0, mantle: 0, mx: 0, mz: 0
  }
  m.fx = { orbBurst: () => {}, riseRing: () => {} } as unknown as Mission['fx']
  m.vm = { coreColor: new Color('#ffa733') } as unknown as Mission['vm']
  m.objects = { onEnemyKilled: () => {} } as unknown as Mission['objects']
  m.weapons = { onKill: () => {} } as unknown as Mission['weapons']
  return m
}

const machine = (boss: boolean): Enemy => ({ boss, nameKey: boss ? 'boss.scrapper' : 'enemy.hardhat' }) as unknown as Enemy

afterEach(() => {
  hud.phase = 'boot'
  flow.modal = ''
})

describe('ENEMY DEFEATED', () => {
  it('goes up when a Core Master falls, once per boss', () => {
    const m = mission()
    const seq = banner.seq
    const boss = machine(true)
    m.onEnemyKilled(boss, 0)
    expect(banner.kind).toBe('bossDown')
    expect(banner.seq).toBe(seq + 1)
    // The same boss reported again: no second card.
    m.onEnemyKilled(boss, 0)
    expect(banner.seq).toBe(seq + 1)
    // A second boss gets its own.
    m.onEnemyKilled(machine(true), 0)
    expect(banner.seq).toBe(seq + 2)
  })

  it('never for an ordinary machine', () => {
    const m = mission()
    const seq = banner.seq
    for (let k = 0; k < 5; k++) m.onEnemyKilled(machine(false), 0)
    expect(banner.seq).toBe(seq)
  })
})

describe('GAME OVER', () => {
  it('goes up when Flux goes down, and the defeat modal waits out its hold', () => {
    const m = mission()
    hud.phase = 'play'
    const seq = banner.seq
    // The first down of a mission is a free reboot: amber "Rebooting…", not
    // a red GAME OVER (playtest 2026-12-14). Spent, the next down is GAME OVER.
    expect(m.freeReboot).toBe(true)
    ;(m as unknown as { firstDownFreeUsed: boolean }).firstDownFreeUsed = true
    m.onPlayerDown()
    expect(hud.phase).toBe('dead')
    expect(banner.kind).toBe('gameOver')
    expect(banner.seq).toBe(seq + 1)
    const stepDead = (m as unknown as { stepDead(dt: number, rawDt: number): void }).stepDead.bind(m)
    let t = 0
    while (flow.modal !== 'defeat' && t < 10) {
      stepDead(STEP, STEP)
      t += STEP
    }
    expect(flow.modal).toBe('defeat')
    expect(t).toBeGreaterThanOrEqual(BANNER_HOLD.gameOver - 1e-9)
    expect(t).toBeLessThan(BANNER_HOLD.gameOver + 2 * STEP)
  })

  it('a second report of the same death changes nothing', () => {
    const m = mission()
    hud.phase = 'play'
    m.onPlayerDown()
    const seq = banner.seq
    m.onPlayerDown()
    expect(banner.seq).toBe(seq)
  })
})

describe('the tutorial: Atlas repairs Flux, no defeat modal (owner, 2026-12-16)', () => {
  it('a down in the tutorial ends back in play at full health, the modal never opens', () => {
    const m = mission()
    ;(m.setup as { tutorial?: boolean }).tutorial = true
    // Spent free reboots change nothing in the tutorial.
    ;(m as unknown as { firstDownFreeUsed: boolean }).firstDownFreeUsed = true
    hud.phase = 'play'
    m.combat.hp = 0
    m.onPlayerDown()
    expect(hud.phase).toBe('dead')
    const stepDead = (m as unknown as { stepDead(dt: number, rawDt: number): void }).stepDead.bind(m)
    let t = 0
    while (hud.phase === 'dead' && t < 10) {
      stepDead(STEP, STEP)
      expect(flow.modal).not.toBe('defeat')
      t += STEP
    }
    expect(hud.phase).toBe('play')
    expect(t).toBeCloseTo(TUTORIAL_RESCUE, 1)
    expect(m.combat.dead).toBe(false)
    expect(m.combat.hp).toBe(m.combat.maxHp)
    // …and again: every down in the tutorial is caught.
    m.onPlayerDown()
    for (let k = 0; k < 600 && hud.phase === 'dead'; k++) stepDead(STEP, STEP)
    expect(hud.phase).toBe('play')
    expect(flow.modal).toBe('')
  })

  it('a full-size machine\'s unblocked hit takes at least one bar segment; swarm, bonus and boss hits keep theirs', () => {
    const seg = Math.ceil(100 / HP_BAR_SEGS)
    expect(tutorialHitFloor(1, 100, {})).toBe(seg)
    expect(tutorialHitFloor(9, 100, {})).toBe(9)
    expect(tutorialHitFloor(1, 100, { weak: true })).toBe(1)
    expect(tutorialHitFloor(1, 100, { bonus: true })).toBe(1)
    expect(tutorialHitFloor(1, 100, { boss: true })).toBe(1)
    expect(tutorialHitFloor(1, 100, null)).toBe(1)
  })

  it('the Guardroid, the crate golem and the Trooper\'s blows take two segments; the Trooper\'s bullets one', () => {
    const one = Math.ceil(100 / HP_BAR_SEGS)
    const two = Math.ceil(200 / HP_BAR_SEGS)
    expect(tutorialHitFloor(1, 100, { kind: 'brute' })).toBe(two)
    expect(tutorialHitFloor(1, 100, { kind: 'golem' }, 'aoe')).toBe(two)
    expect(tutorialHitFloor(1, 100, { kind: 'trooper' }, 'melee')).toBe(two)
    expect(tutorialHitFloor(1, 100, { kind: 'trooper' }, 'shot')).toBe(one)
    expect(tutorialHitFloor(1, 100, { kind: 'hardhat' })).toBe(one)
  })
})

describe('REBOOTING', () => {
  it('a free reboot goes up amber, not as GAME OVER', () => {
    const m = mission()
    hud.phase = 'play'
    expect(m.freeReboot).toBe(true)
    m.onPlayerDown()
    expect(banner.kind).toBe('rebooting')
  })
})
