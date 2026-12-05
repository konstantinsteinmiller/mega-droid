// @vitest-environment jsdom
// The interstitial comes AFTER the result screen: the results open at once,
// and the ad plays when the player taps Continue — the screen closes first, so
// the ad never opens on top of it, and the hub only comes up once the ad is
// done. `finishMission` pays and saves, then reveals; `leaveResults` runs the
// break and goes home.

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ adMs: 0, canShow: true, marks: 0, happy: 0, adCalls: 0, hubs: 0 }))

vi.mock('@/use/useAds', async () => {
  const { isAdShowing } = await import('@/use/useGamePause')
  return {
    // Stands in for a provider: the gate goes up synchronously (as the real
    // `showMidgameAd` flips it before its first await) and drops at the end.
    showMidgameAd: async (): Promise<void> => {
      h.adCalls++
      isAdShowing.value = true
      await new Promise((r) => setTimeout(r, h.adMs))
      isAdShowing.value = false
    }
  }
})
vi.mock('@/use/useAdGate', () => ({
  canShowInterstitial: () => h.canShow,
  markInterstitialShown: () => { h.marks++ }
}))
vi.mock('@/use/useCrazyGames', () => ({ triggerHappytime: () => { h.happy++ } }))
// The hub is a three.js scene; only whether (and when) it was entered matters.
vi.mock('@/game/engine/app', () => ({ app: { setMode: () => {}, setWanted: () => {} } }))

const tally = { xp: 10, bolts: 5, kills: 1, chests: 0, items: [], seconds: 30 }

const load = async () => {
  const flowMod = await import('@/game/flow')
  const { tutorialQuest } = await import('@/game/data/quests')
  const { isAdShowing } = await import('@/use/useGamePause')
  const fakeMode = {} as never
  flowMod.registerModeFactories(async () => fakeMode, () => { h.hubs++; return fakeMode })
  flowMod.flow.quest = tutorialQuest()
  flowMod.flow.screen = 'mission'
  flowMod.flow.modal = ''
  flowMod.flow.results = null
  return { ...flowMod, isAdShowing }
}

describe('result screen: opens at once, no ad in front of it', () => {
  beforeEach(() => {
    h.adMs = 0
    h.canShow = true
    h.marks = 0
    h.happy = 0
    h.adCalls = 0
    h.hubs = 0
  })
  afterEach(() => { vi.useRealTimers() })

  it('reveals the results without requesting an ad, even when one is due', async () => {
    const m = await load()
    await m.finishMission(true, tally)
    expect(h.adCalls).toBe(0)
    expect(h.marks).toBe(0) // the pacing slot is left for the next level
    expect(m.flow.modal).toBe('results')
    expect(m.flow.results?.success).toBe(true)
    expect(h.happy).toBe(1) // CrazyGames happytime on a win
  })

  it('a failed mission reveals straight away too, without happytime', async () => {
    const m = await load()
    await m.finishMission(false, tally)
    expect(h.adCalls).toBe(0)
    expect(m.flow.modal).toBe('results')
    expect(h.happy).toBe(0)
  })

  it('waits for an ad ANOTHER placement left on screen', async () => {
    const m = await load()
    m.isAdShowing.value = true // e.g. the QA trigger or the first-load ad
    const done = m.finishMission(true, tally)
    await new Promise((r) => setTimeout(r, 250))
    expect(m.flow.modal).toBe('')
    m.isAdShowing.value = false
    await done
    expect(m.flow.modal).toBe('results')
  })

  it('never strands the player behind a gate that does not drop', async () => {
    const m = await load()
    vi.useFakeTimers()
    m.isAdShowing.value = true
    const done = m.finishMission(true, tally)
    await vi.advanceTimersByTimeAsync(8200)
    await done
    expect(m.flow.modal).toBe('results')
    m.isAdShowing.value = false
  })
})

describe('no break before the first boss beyond the tutorial (#Event-Analysis)', () => {
  it('a level started before the Blaze Master is down shows no interstitial, even when one is due', async () => {
    const m = await load()
    const { profile } = await import('@/game/state/profile')
    profile.world.bosses = profile.world.bosses.filter(b => b !== 'blazeMaster')
    const fake = {} as never
    m.registerModeFactories(async () => fake, () => fake)
    h.adCalls = 0
    h.canShow = true
    await m.startMission(m.flow.quest!)
    expect(h.adCalls).toBe(0)
  })
})

describe('Continue: straight home; the ad belongs to the next level', () => {
  beforeEach(() => {
    h.adMs = 0
    h.canShow = true
    h.marks = 0
    h.adCalls = 0
    h.hubs = 0
  })
  afterEach(() => { vi.useRealTimers() })

  it('closes the screen and goes home with no ad, even when one is due', async () => {
    const m = await load()
    await m.finishMission(true, tally)
    await m.leaveResults()
    expect(h.adCalls).toBe(0)
    expect(h.marks).toBe(0)
    expect(h.hubs).toBe(1)
    expect(m.flow.screen).toBe('hub')
  })

  it('a loaded level shows the due interstitial before the first frame, and marks the pacing clock', async () => {
    const m = await load()
    // Breaks start once the Blaze Master is down (#Event-Analysis: none before Frost).
    const { profile } = await import('@/game/state/profile')
    if (!profile.world.bosses.includes('blazeMaster')) profile.world.bosses.push('blazeMaster')
    const order: string[] = []
    const fake = {} as never
    m.registerModeFactories(async () => { order.push(`built ${h.adCalls}`); return fake }, () => fake)
    h.adMs = 20
    await m.startMission(m.flow.quest!)
    expect(h.adCalls).toBe(1)
    expect(h.marks).toBe(1)
    expect(m.flow.screen).toBe('mission')
    expect(m.isAdShowing.value).toBe(false)
  })

  it('a resume from a snapshot shows no ad', async () => {
    const m = await load()
    m.registerModeFactories(async () => ({}) as never, () => ({}) as never)
    await m.startMission(m.flow.quest!, { quest: m.flow.quest } as never)
    expect(h.adCalls).toBe(0)
  })

  it('a double tap on Continue builds one hub', async () => {
    const m = await load()
    await m.finishMission(true, tally)
    await Promise.all([m.leaveResults(), m.leaveResults()])
    expect(h.hubs).toBe(1)
  })

  it('does not open the hub under an ad another placement left up', async () => {
    const m = await load()
    await m.finishMission(true, tally)
    h.canShow = false
    m.isAdShowing.value = true // e.g. the QA trigger fired on this screen
    const left = m.leaveResults()
    await new Promise((r) => setTimeout(r, 250))
    expect(h.hubs).toBe(0)
    m.isAdShowing.value = false
    await left
    expect(h.hubs).toBe(1)
  })

  it('is what the result screen\'s Continue calls', () => {
    const src = readFileSync(resolve(__dirname, '../../src/components/modals/ResultsModal.vue'), 'utf8')
    expect(src).toMatch(/const done = \(\) => \{\s*void leaveResults\(\)\s*\}/)
    expect(src).not.toMatch(/\bgoHub\(/)
  })
})

describe('the Fortress won: the ad, then the ending (#102), then its card', () => {
  beforeEach(() => {
    h.adMs = 0
    h.canShow = true
    h.adCalls = 0
    h.hubs = 0
  })

  const fortress = async () => {
    const m = await load()
    const { storyQuest } = await import('@/game/data/quests')
    const { SECTOR_BY_ID } = await import('@/game/data/regions')
    const { profile } = await import('@/game/state/profile')
    const order: string[] = []
    let onEnd: ((c: 'ngplus' | 'lab') => void) | null = null
    const fakeMode = {} as never
    m.registerModeFactories(async () => fakeMode, () => { h.hubs++; order.push('hub'); return fakeMode }, undefined, (opts) => {
      order.push(`ending after ${h.adCalls} ad`)
      onEnd = opts.onEnd
      return { skip() {}, advance() {}, choose() {} } as never
    })
    m.flow.quest = { ...storyQuest(SECTOR_BY_ID.fortress, 32, 0), kind: 'story' }
    // Vex's FIRST fall in this run: only that one owes the ending (#173: a
    // rematch from the Fortress gate is a fight, not the end again).
    profile.world.bosses = profile.world.bosses.filter(b => b !== SECTOR_BY_ID.fortress.boss)
    return { m, order, profile, end: (c: 'ngplus' | 'lab') => onEnd!(c) }
  }

  it('goes to the ending instead of the hub (no ad on Continue)', async () => {
    const { m, order } = await fortress()
    await m.finishMission(true, tally)
    await m.leaveResults()
    expect(order).toEqual(['ending after 0 ad'])
    expect(m.flow.screen).toBe('ending')
  })

  it('the card\'s New Game+ starts the next cycle, marks the ending seen and opens the lab', async () => {
    const { m, order, profile, end } = await fortress()
    await m.finishMission(true, tally)
    await m.leaveResults()
    const ng = profile.world.ngPlus
    end('ngplus')
    expect(profile.world.ngPlus).toBe(ng + 1)
    expect(profile.world.seen).toContain('ending')
    // The Lab behind its return beam (#Mini1), a paint later.
    await vi.waitFor(() => expect(order.at(-1)).toBe('hub'))
  })

  it('Back to the Lab keeps the cycle', async () => {
    const { m, profile, end } = await fortress()
    await m.finishMission(true, tally)
    await m.leaveResults()
    const ng = profile.world.ngPlus
    end('lab')
    expect(profile.world.ngPlus).toBe(ng)
    await vi.waitFor(() => expect(m.flow.screen).toBe('hub'))
  })
})
