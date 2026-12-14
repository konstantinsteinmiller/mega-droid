// @vitest-environment jsdom
// The slide lesson only counted the slide that answered the Stomper's held
// leap: a player who shot the Stomper down before it ever came close had
// nothing left to answer, and the room's door stayed shut — a dead end. Then
// the slide input was pointed at under a dimmed screen until a slide (or a
// stand-in Stomper's leap). Playtest 2026-12-14: that cue stayed up for a
// minute and more. Now a beat after the lesson's Stomper falls the lesson is
// over: no cue, no stand-in.

import { describe, expect, it, vi } from 'vitest'

vi.mock('@/game/audio/sfx', () => ({ sfx: () => {} }))
vi.mock('@/use/useAds', () => ({ showMidgameAd: async () => {} }))
vi.mock('@/use/useAdGate', () => ({ canShowInterstitial: () => false, markInterstitialShown: () => {} }))
vi.mock('@/use/useCrazyGames', () => ({ triggerHappytime: () => {} }))
vi.mock('@/game/engine/app', () => ({ app: { setMode: () => {}, setWanted: () => {} } }))

import { Mission } from '@/game/sim/mission'
import { Training } from '@/game/sim/training'
import { hud } from '@/game/state/hud'

type Fake = {
  stepTrainingBeats(playing: boolean): void
  slideCounts(): boolean
  training: Training
  time: number
  player: { x: number; z: number }
}

const fake = (stomper: { state: string } | null) => {
  const m = Object.create(Mission.prototype) as Record<string, unknown>
  const tr = new Training({ say: () => {} })
  const walk = {
    active: true,
    current: { room: 0, steps: ['slide'] },
    teacher: () => stomper,
    blockMet: false,
    slid: false,
    noteSlide() { this.slid = true }
  }
  Object.assign(m, {
    training: tr, lessons: {}, gapArrows: [], gelHoloOn: false, walk,
    map: { w: 1, h: 1, room: [0] }, player: { x: 1, z: 1 }, time: 0,
    slideCue: null, slideCueDone: false, slideCued: null, slideMissAt: -1, slideMissed: false,
    trainSpot: null, coach: { master: () => {} }, dirty: false, learnedHere: new Set()
  })
  return m as unknown as Fake
}

describe('the slide lesson with its Stomper shot down early', () => {
  it('ends the lesson a beat after its Stomper falls: no cue, no stand-in', () => {
    hud.slideCue = false
    const m = fake({ state: 'dead' })
    m.stepTrainingBeats(true)
    expect(m.training.id).toBe('slide')
    expect(m.training.done.has('slide')).toBe(false)
    m.time = 0.5
    m.stepTrainingBeats(true)
    expect(m.training.done.has('slide')).toBe(false)
    m.time = 1
    m.stepTrainingBeats(true)
    // Over: ticked off, the walkthrough told (its door opens), the cue never up.
    expect(m.training.done.has('slide')).toBe(true)
    expect((m as unknown as { walk: { slid: boolean } }).walk.slid).toBe(true)
    expect(hud.slideCue).toBe(false)
  })

  it('stays quiet while the Stomper stands: only its held leap teaches then', () => {
    hud.slideCue = false
    const m = fake({ state: 'idle', x: 1, z: 1, y: 0, def: { aimY: 1, hitR: 0.5 } } as { state: string })
    for (let k = 0; k < 5; k++) {
      m.time = k
      m.stepTrainingBeats(true)
    }
    expect(hud.slideCue).toBe(false)
    expect(m.slideCounts()).toBe(false)
  })
})
