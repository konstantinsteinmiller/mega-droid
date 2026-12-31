// @vitest-environment jsdom
// A playtest video (2026-12-14): the start pad's three drones down, its door
// open, and no chevrons — the next room's charge lesson was already live and
// the trail only followed a lesson's own subject. The real mission, headless.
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

import { Mission, setupFromQuest, IDLE_NUDGE, IDLE_NUDGE_PAD, idleNudgeAfter, idleOnWalk } from '@/game/sim/mission'
import { tutorialQuest } from '@/game/data/quests'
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

const seedRandom = (seed: number): void => {
  let a = seed >>> 0
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}


describe('the start pad, cleared', () => {
  it('lays the chevrons on to the next room while its lesson is live, the spy cam stared at or not', async () => {
    seedRandom(7)
    profile.level = 1
    const input = createInput()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const m = (await Mission.create(setupFromQuest(tutorialQuest(), null), input)) as any
    m.enter()
    const STEP = 1 / 60
    let t = 0
    const run = (until: number, each?: () => void) => {
      for (; t < until; t += STEP) { each?.(); m.update(STEP, true); consumeEdges(input) }
    }
    run(3.2)
    expect(hud.phase).toBe('play')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const pad = m.enemies.filter((e: any) => e.room === 0)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ambush = pad.filter((e: any) => e.ambush)
    expect(ambush).toHaveLength(2)
    for (const e of ambush) m.system.killEnemy(e)
    // He has walked about (the move glyph learned): the trail is his now.
    m.coach.moved(10)
    m.coach.looked(6)
    run(12)
    expect(m.doors[0].held).toBe(false)
    expect(m.doors[0].open).toBeGreaterThan(0.5)
    expect(hud.lesson?.id).toBe('charge')
    expect(m.trailIn.enabled).toBe(true)
    expect(m.trailIn.target?.kind).toBe('room')
    // Staring at the spy cam (it perches ahead, over the way on) is no fight.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cam = pad.find((e: any) => e.spyCam)
    expect(cam).toBeTruthy()
    // Awake, as in the browser (it spots him there; headless nothing renders).
    cam.awake = true
    run(15, () => { m.player.yaw = Math.atan2(-(cam.x - m.player.x), -(cam.z - m.player.z)) })
    expect(m.trailIn.enabled).toBe(true)
  }, 120_000)
})

// The owner, 2026-12-15: no bonus scouts after 14 s of quiet any more — after
// IDLE_NUDGE s of standing about with nothing to fight and somewhere to go,
// the chevrons lead on and Atlas says "Let's go on!".
describe('standing about on a cleared walk', () => {
  it('is idle only with the way on as the goal, no fight and no machine near', () => {
    expect(IDLE_NUDGE).toBe(8)
    // (Playtest 2.5.1: half the players stood 8 s on the pad) Sooner there.
    expect(IDLE_NUDGE_PAD).toBe(3)
    expect(idleNudgeAfter(0)).toBe(IDLE_NUDGE_PAD)
    expect(idleNudgeAfter(1)).toBe(IDLE_NUDGE)
    expect(idleOnWalk('door', false, false)).toBe(true)
    expect(idleOnWalk('room', false, false)).toBe(true)
    expect(idleOnWalk('drone', false, false)).toBe(false)
    expect(idleOnWalk('crate', false, false)).toBe(false)
    expect(idleOnWalk('plate', false, false)).toBe(false)
    expect(idleOnWalk(null, false, false)).toBe(false)
    expect(idleOnWalk('door', true, false)).toBe(false)
    expect(idleOnWalk('door', false, true)).toBe(false)
  })

  it('the pad cleared, Flux standing still: Atlas says "Let\'s go on!" IDLE_NUDGE_PAD s later, once, the trail on', async () => {
    seedRandom(7)
    profile.level = 1
    const input = createInput()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const m = (await Mission.create(setupFromQuest(tutorialQuest(), null), input)) as any
    const said: Array<{ id: string; t: number }> = []
    const say = m.say.bind(m)
    let t = 0
    m.say = (id: string, ...rest: unknown[]) => { said.push({ id, t }); return say(id, ...rest) }
    m.enter()
    const STEP = 1 / 60
    const run = (until: number) => {
      for (; t < until; t += STEP) { m.update(STEP, true); consumeEdges(input) }
    }
    run(3.2)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const e of m.enemies.filter((e: any) => e.room === 0 && e.ambush)) m.system.killEnemy(e)
    const cleared = t
    // No scout drones come, however long he stands there.
    const count = m.enemies.length
    run(cleared + IDLE_NUDGE + 12)
    // (The red drone in the corridor, `postSentry`, is there to lead him on)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(m.enemies.filter((e: any) => !e.sentry).length).toBe(count)
    // The nudge is on: the chevrons lead on, with Atlas's push — "Let's go
    // on!", or "They're next door!" where that line has the moment already.
    expect(m.nudging).toBe(true)
    expect(m.trailIn.enabled).toBe(true)
    const goOn = said.filter(s => s.id === 'goOn')
    expect(goOn.length + said.filter(s => s.id === 'nextDoor').length).toBeGreaterThanOrEqual(1)
    expect(goOn.length).toBeLessThanOrEqual(1)
    for (const s of goOn) expect(s.t).toBeGreaterThanOrEqual(cleared + IDLE_NUDGE_PAD - 0.5)
    // …and on the pad well before the other rooms' IDLE_NUDGE.
    expect(said.find(s => s.id === 'goOn' || s.id === 'nextDoor')!.t).toBeLessThan(cleared + IDLE_NUDGE)
  }, 120_000)
})
