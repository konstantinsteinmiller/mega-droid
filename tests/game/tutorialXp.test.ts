// @vitest-environment jsdom
// The first mission's XP (`sim/tutorialXp.ts`): every machine pays its own, and
// the levels come where they should, on the way and on the hidden way.
import { beforeEach, describe, expect, it, vi } from 'vitest'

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
vi.mock('@/game/flow', async (orig) => ({ ...(await orig<typeof import('@/game/flow')>()), finishMission: async () => {}, retryFromSnapshot: async () => {} }))
vi.mock('@/game/state/profile', async (orig) => ({ ...(await orig<typeof import('@/game/state/profile')>()), writeSnapshot: () => {}, saveProfile: () => {} }))

import { Mission, setupFromQuest } from '@/game/sim/mission'
import { tutorialQuest } from '@/game/data/quests'
import { createInput } from '@/game/engine/input'

const ctx: unknown = new Proxy(function () {}, {
  get: (_t, k) => (k === 'width' || k === 'height' ? 1 : k === 'data' ? new Uint8ClampedArray(4 * 256 * 256) : k === Symbol.toPrimitive ? () => 0 : ctx),
  set: () => true,
  apply: () => ctx
})
;(globalThis as unknown as { Path2D: unknown }).Path2D = class { constructor() { return ctx as object } }
;(HTMLCanvasElement.prototype as unknown as { getContext: () => unknown }).getContext = () => ctx
import { profile } from '@/game/state/profile'
import { xpToNext } from '@/game/data/progression'
import { BOSSES } from '@/game/data/bosses'
import { STAGE_XP } from '@/game/sim/balance'
import { EASY_XP, HIDDEN_WAY_XP, firstMissionXp } from '@/game/sim/tutorialXp'
import { SENTRY_ROOMS } from '@/game/sim/roomPayoff'
import { createEnemy } from '@/game/sim/enemies'
import type { Enemy } from '@/game/sim/world'

type Run = {
  enemies: Enemy[]; map: { hiddenWay: number; blockRoom: { room: number } }; walk: { plan: { path: number[] } }; player: { x: number; z: number }
  system: { damageEnemy(e: Enemy, n: number, o: object): number }; stepHiddenWay(): void; killXp(e: Enemy, xp: number): number; dispose(): void
}
const total = (): number => { let s = profile.hero.xp; for (let l = 1; l < profile.level; l++) s += xpToNext(l); return s }
const start = async (): Promise<Run> => {
  const m = await Mission.create(setupFromQuest(tutorialQuest(), null), createInput())
  m.enter()
  return m as unknown as Run
}
/** Shoot `e` down; what the bar gained. */
const kill = (m: Run, e: Enemy): number => {
  const t0 = total()
  // Up and in the fight: no sleeping golem, no duel still in its entrance
  e.offstage = e.dormant = false
  e.state = 'engage'
  if (e.golem) e.golem.unfold = 1
  for (let n = 0; n < 5 && e.state !== 'dead'; n++) m.system.damageEnemy(e, 1e6, { crit: false, charge: 2, fromX: e.x, fromZ: e.z + 5, x: e.x, y: 1, z: e.z, color: '#fff' })
  expect(e.state, e.kind).toBe('dead')
  return total() - t0
}
const room = (m: Run, r: number): Enemy[] => m.enemies.filter(e => e.room === r && !e.boss && e.state !== 'dead')
/** Those who come later: the Store room's Bulwark, the golem's Burst Drone. */
const late = (m: Run, kind: 'bulwark' | 'heli', burst = false): number => {
  const e = createEnemy(kind, 1, 0, 0, 0, { burst })
  const xp = m.killXp(e, e.def.xp)
  profileGain(xp)
  return xp
}
const profileGain = (xp: number): void => {
  profile.hero.xp += xp
  while (profile.hero.xp >= xpToNext(profile.level)) { profile.hero.xp -= xpToNext(profile.level); profile.level++ }
}

beforeEach(() => { profile.level = 1; profile.hero.xp = 0; profile.world.seen = [] })

describe('the first mission\'s XP', () => {
  it('every machine pays, each by its kind: the Guardroid at the cliff most of all', async () => {
    const m = await start()
    const cliff = m.walk.plan.path[11]!
    const hat = kill(m, room(m, cliff).find(e => e.kind === 'hardhat')!)
    const brute = kill(m, room(m, cliff).find(e => e.kind === 'brute')!)
    expect(hat).toBeGreaterThan(8)
    expect(brute).toBeGreaterThan(hat * 3)
    for (const e of m.enemies) if (!e.boss && e.state !== 'dead') expect(kill(m, e), e.kind).toBeGreaterThan(0)
    m.dispose()
  }, 60000)

  it('all shot on the way: level 2 in the round hall, 3 by the Stomper yard, a little short of 4 at the Scrapper, whose fall gives it', async () => {
    const m = await start()
    const at: number[] = []
    let all = 0
    m.walk.plan.path.forEach((r, k) => {
      // (Not the belt hall's deck and not the drones over its belts, #255: off the way.)
      for (const e of room(m, r)) if (!e.aloft && !e.lampCue) kill(m, e)
      if (k === 1) profileGain(EASY_XP)
      if (k === 6) late(m, 'bulwark')
      if (k === 9) late(m, 'heli', true)
      // The red drone in each of the first corridors
      if (k < SENTRY_ROOMS) profileGain(EASY_XP)
      at.push(profile.level)
    })
    all = total()
    expect(at[1]).toBe(1)
    expect(at[2]).toBe(2)
    expect(at[7]).toBe(3)
    expect(at[11]).toBe(3)
    expect(profile.hero.xp).toBeGreaterThan(xpToNext(3) * 0.68)
    // (With nothing from beside the way the Scrapper's fall makes it 4 all the same)
    expect(profile.hero.xp + BOSSES.scrapper.xp + tutorialQuest().reward.xp).toBeGreaterThan(xpToNext(3))
    expect(Math.abs(all - STAGE_XP.scrapyard)).toBeLessThan(35)
    // The five spy cams, the belt hall's deck, its belts' drones and the Perfect Block room too: just level 4
    const deck = m.enemies.filter(e => e.aloft)
    expect(deck).toHaveLength(3)
    for (const e of deck) expect(kill(m, e), e.kind).toBeGreaterThan(0)
    const belts = m.enemies.filter(e => e.lampCue)
    expect(belts).toHaveLength(4)
    for (const e of belts) kill(m, e)
    profileGain(EASY_XP * 5)
    for (const e of room(m, m.map.blockRoom.room)) kill(m, e)
    // (2026-12-31: the belts are a side way now; whoever shoots all of it is just at 4)
    expect(profile.level).toBe(4)
    expect(profile.hero.xp).toBeLessThan(100)
    profileGain(BOSSES.scrapper.xp + tutorialQuest().reward.xp)
    expect(profile.level).toBe(4)
    m.dispose()
  }, 60000)

  it('the hidden way: level 4 before the Scrapper, and finding it pays once', async () => {
    const m = await start()
    const path = m.walk.plan.path
    for (const r of path.slice(0, 5)) for (const e of room(m, r)) kill(m, e)
    const den = room(m, m.map.hiddenWay)
    const t0 = total()
    m.player.x = den[0]!.x
    m.player.z = den[0]!.z
    m.stepHiddenWay()
    m.stepHiddenWay()
    expect(total() - t0).toBe(HIDDEN_WAY_XP)
    const off = m.enemies.filter(e => !path.includes(e.room) && e.room !== m.map.blockRoom.room && !e.boss && e.state !== 'dead')
    for (const e of off) kill(m, e)
    for (const e of room(m, path[11]!)) kill(m, e)
    expect(profile.level).toBe(4)
    profileGain(BOSSES.scrapper.xp + tutorialQuest().reward.xp)
    expect(profile.level).toBe(4)
    m.dispose()
  }, 60000)

  it('what falls to one shot pays little, the Armour Drone in full, the boss as ever', () => {
    const e = (o: object): Enemy => o as Enemy
    expect(firstMissionXp(e({ spyCam: true }), 14)).toBe(EASY_XP)
    expect(firstMissionXp(e({ harmless: true }), 14)).toBe(EASY_XP)
    expect(firstMissionXp(e({ harmless: true, armored: true }), 27)).toBe(31)
    expect(firstMissionXp(e({ boss: true }), 150)).toBe(150)
  })
})
