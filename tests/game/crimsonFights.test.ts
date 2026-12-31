// @vitest-environment jsdom
// The Crimson beside Flux (#236, #237, #238), in the real missions, headless.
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
import { storyQuest, tutorialQuest } from '@/game/data/quests'
import { createMiniBoss } from '@/game/sim/miniBosses'
import { miniBossFor } from '@/game/sim/miniBoss/registry'
import { SECTOR_BY_ID } from '@/game/data/regions'
import { createInput, consumeEdges } from '@/game/engine/input'
import { profile } from '@/game/state/profile'
import { cellCenter } from '@/game/world/levelGen'
import { groundAt, hasLineOfSight } from '@/game/world/nav'
import { terrainBetween } from '@/game/sim/leap'
import type { Enemy } from '@/game/sim/world'
import { SHOW_CHARGE, SHOW_SHARE, TWINS_SHARE, DISTRACT } from '@/game/sim/crimsonRooms'
import { OVER_T, OVER_WAIT } from '@/game/sim/crimson'
import { possibleDps } from '@/game/sim/stats'
import { ENEMIES } from '@/game/data/enemies'

const ctx: unknown = new Proxy(function () {}, {
  get: (_t, k) => (k === 'width' || k === 'height' ? 1 : k === 'data' ? new Uint8ClampedArray(4 * 256 * 256) : k === Symbol.toPrimitive ? () => 0 : ctx),
  set: () => true,
  apply: () => ctx
})
;(globalThis as unknown as { Path2D: unknown }).Path2D = class { constructor() { return ctx as object } }
;(HTMLCanvasElement.prototype as unknown as { getContext: () => unknown }).getContext = () => ctx

const STEP = 1 / 60
const seedRandom = (seed: number): void => {
  let a = seed >>> 0
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface Rig {
  m: Mission
  input: ReturnType<typeof createInput>
  tick(s: number, each?: () => void): void
  put(x: number, z: number): void
  hits: Array<{ e: Enemy | null; got: string; kind: string; attack: string }>
}

const open = async (sector: 'blaze' | 'fortress' | 'tutorial', seed: number): Promise<Rig> => {
  seedRandom(seed)
  const s = SECTOR_BY_ID[sector === 'tutorial' ? 'scrapyard' : sector]
  profile.level = s.levels[0]
  const input = createInput()
  const m = await Mission.create(setupFromQuest(sector === 'tutorial' ? tutorialQuest(seed) : storyQuest(s, profile.level, seed), null), input)
  // The fight's own dice, whatever building the level drew (three.js rolls some
  // for every object: a lighter wall was another fight, 2026-12-26)
  seedRandom(seed)
  m.enter()
  const hits: Rig['hits'] = []
  const hit = m.hitPlayer.bind(m)
  m.hitPlayer = (e, dmg, o) => {
    const got = hit(e, dmg, o)
    hits.push({ e, got, kind: o.kind, attack: e?.attack ?? '' })
    m.combat.hp = m.combat.maxHp
    return got
  }
  let first = true
  const tick = (sec: number, each?: () => void): void => {
    for (let t = 0; t < sec; t += STEP) { each?.(); m.update(STEP, first); consumeEdges(input) }
  }
  first = true
  // In play
  tick(6)
  return {
    m, tick, hits, input,
    put: (x, z) => {
      const p = m.player
      p.x = p.px = x
      p.z = p.pz = z
      p.y = p.py = groundAt(m.map, x, z)
      p.vx = p.vz = 0
    }
  }
}

// (Every fight begins with a stranger's skill, not with what the test before it left)
beforeEach(() => { vi.restoreAllMocks(); profile.world.skill = undefined; vi.stubEnv('VITE_APP_FIGHT_SHOW_OFF', 'true') })

describe('the Steel Hound\'s room (#237)', () => {
  it('is Flux\'s alone, and the hound leaps up after him', async () => {
    const { m, tick, put, hits, input } = await open('blaze', 3)
    const ch = m.map.challenge!
    const room = m.map.rooms[ch.room]!
    const e = m.challenge!.foe
    // (Until 2026-12-29 Crimson fought along)
    expect(m.crimson).toBeNull()
    const cz = cellCenter(room.z0 + 2)
    const near = (i: number): [number, number] => [cellCenter(room.x0 + i), cz]
    put(...near(1))
    tick(1)
    expect(m.challenge!.state).toBe('fight')
    tick(3)
    expect(e.prey ?? null).toBeNull()

    e.maxHp = e.hp = 1e6
    let t = 0
    // Up on each platform: it is after him, and bites. (Most often in a second; a lunge under
    // way it ends first, and from over 15 m it runs nearer: 40 leaps over 20 seeds, 2026-12-27,
    // a third of them later than two seconds, every one in under four, every bite in under 4.2)
    const base = groundAt(m.map, ...near(4))
    const tops: Array<{ x: number; z: number }> = []
    for (let j = room.z0; j < room.z0 + room.h; j++) for (let i = room.x0; i < room.x0 + room.w; i++) if (groundAt(m.map, cellCenter(i), cellCenter(j)) > base + 1) tops.push({ x: cellCenter(i), z: cellCenter(j) })
    expect(tops).toHaveLength(4)
    for (const at of [tops[0]!, tops[2]!]) {
      put(...near(4))
      tick(4, () => put(...near(4)))
      hits.length = 0
      let up = -1
      const from = e.floor
      let bit = -1
      t = 0
      tick(6, () => {
        t += STEP
        put(at.x, at.z)
        if (up < 0 && e.leap && e.leap.y1 > base + 1) up = t
        if (bit < 0 && hits.some(h => h.attack === 'pounce' && h.got === 'hit')) bit = t
      })
      expect(up, `from ${from}`).toBeGreaterThan(0)
      expect(up).toBeLessThan(4)
      expect(bit).toBeGreaterThan(0)
      expect(bit).toBeLessThan(4.5)
    }
    // Down again: it comes after him
    // Behind a held shield a quarter of it gets through; slid out from under, none; parried, it falls stunned
    const at = tops[0]!
    const took = (how: 'block' | 'slide' | 'parry'): string[] => {
      // (Down first: up beside him it has no need to leap)
      tick(6, () => put(...near(4)))
      hits.length = 0
      // Until a pounce came and is over: which attack he picks is dice, and nine
      // seconds of breath and lunges said nothing about the parry (2026-12-27)
      const pounced = (): boolean => hits.some(h => h.attack === 'pounce') && !e.leap
      for (let s = 0; s < 60 && !pounced(); s++) tick(1, () => {
        put(at.x, at.z)
        m.player.yaw = Math.atan2(-(e.x - at.x), -(e.z - at.z))
        const u = e.leap && e.attack === 'pounce' ? e.leap.t / e.leap.dur : 0
        const held = how === 'block' || (how === 'parry' && u > 0.5) // from close by he bites on the way, not only as he lands
        if (held && !input.blockHeld) input.blockPressed = true
        input.blockHeld = held
        if (how === 'slide' && u > 0.2) { m.combat.iframes = 0.2; m.combat.slideT = 0.2 }
        m.combat.power = m.combat.maxPower
        m.combat.guardBroken = 0
      })
      input.blockHeld = false
      return hits.filter(h => h.attack === 'pounce').map(h => h.got)
    }
    const b = took('block')
    const sl = took('slide')
    const pa = took('parry')
    expect(b.length).toBeGreaterThan(0)
    expect(new Set(b).has('hit')).toBe(false)
    expect(sl.length).toBeGreaterThan(0)
    expect(sl.includes('hit')).toBe(false)
    expect(pa.includes('parry')).toBe(true)
    let low = -1
    t = 0
    tick(6, () => { t += STEP; put(...near(4)); if (low < 0 && Math.abs((e.floor ?? 0) - base) < 0.1 && !e.leap) low = t })
    expect(low).toBeGreaterThan(0)
  }, 60000)
})

describe('the Twin hall (#238)', () => {
  it('Crimson does three quarters of Flux\'s damage; the Masters leap after Flux and turn on Crimson for a while', async () => {
    const { m, tick, put, hits } = await open('fortress', 2)
    // The Masters as built: the Flux here never dodges, and they would slow down for him
    m.foresight = undefined
    const run = m.crimson!
    expect(run.kind).toBe('twins')
    const he = run.he
    const [a, b] = run.foes as [Enemy, Enemy]
    expect(new Set([a.echoOf, b.echoOf])).toEqual(new Set(['blazeMaster', 'frostMaster']))
    // Half as much health again as the first draft (480), at their own size
    expect(ENEMIES.echo.hp).toBe(480 * 1.25 * 1.2)
    expect(a.root.scale.x).toBe(1)
    const room = m.map.rooms[a.room]!
    const mid: [number, number] = [cellCenter(room.x0 + 4), cellCenter(room.z0 + 4)]
    const base = groundAt(m.map, ...mid)
    put(...mid)
    tick(4, () => put(...mid))
    expect(he.here).toBe(true)

    for (const e of [a, b]) e.maxHp = e.hp = 1e6
    tick(0.1)
    let flux = 0
    let t = 0
    let turned = 0
    let longest = 0
    let span = 0
    tick(40, () => {
      t += STEP
      put(...mid)
      const prey = [a, b].filter(e => e.prey)
      expect(prey.length).toBeLessThan(2)
      if (prey.length) { if (!span) turned++; span += STEP; longest = Math.max(longest, span) } else span = 0
      if (Math.floor(t / 0.5) > Math.floor((t - STEP) / 0.5)) {
        const e = Math.floor(t / 10) % 2 ? a : b
        const was = e.hp
        m.system.damageEnemy(e, 400, { crit: false, charge: 0, fromX: m.player.x, fromZ: m.player.z, x: e.x, y: 1, z: e.z, color: '#fff' })
        flux += was - e.hp
      }
    })
    tick(5, () => put(...mid))
    const his = 2e6 - a.hp - b.hp - flux
    expect(his / flux).toBeGreaterThan(TWINS_SHARE * 0.85)
    // (Ten seeds, 2026-12-26: 0.75 to 0.87, never under; what is in the air at the end adds up)
    expect(his / flux).toBeLessThan(TWINS_SHARE * 1.2)
    expect(turned).toBeGreaterThan(1)
    expect(longest).toBeLessThan(DISTRACT + 0.3)

    // Up on each platform one of them is after him in two seconds, down again too
    const tops = he.perches.filter(q => q.top && q.y > base + 2)
    expect(tops.length).toBe(6)
    for (const at of [tops[0]!, tops[2]!, tops[5]!]) {
      put(...mid)
      tick(6, () => put(...mid))
      hits.length = 0
      let up = -1
      let by = -1
      t = 0
      tick(5, () => {
        t += STEP
        put(at.x, at.z)
        if (up < 0 && [a, b].some(e => e.leap && e.leap.y1 > base + 1)) up = t
        if (by < 0 && hits.some(h => h.kind === 'aoe')) by = t
      })
      expect(up).toBeGreaterThan(0)
      expect(up).toBeLessThan(2)
      expect(by).toBeGreaterThan(0)
      let low = -1
      t = 0
      tick(6, () => { t += STEP; put(...mid); if (low < 0 && [a, b].every(e => !e.leap && Math.abs((e.floor ?? 0) - base) < 0.1)) low = t })
      expect(low).toBeGreaterThan(0)
    }
    // Run off to a corner: neither is left behind
    const far: [number, number] = [cellCenter(room.x0), cellCenter(room.z0 + 8)]
    put(...far)
    // (36 runs, 2026-12-28: each within 10 m of him after 0.1 to 12.5 s, the slow ones busy with Crimson on the way)
    const near = [a, b].map(() => Infinity)
    tick(18, () => { put(...far); [a, b].forEach((e, n) => { near[n] = Math.min(near[n]!, Math.hypot(e.x - far[0], e.z - far[1])) }) })
    for (const d of near) expect(d).toBeLessThan(10)
  }, 90000)
})

describe('the duel in the tutorial\'s round hall (#236)', () => {
  const DOOR: [number, number] = [16.7 * 3, cellCenter(4)]
  /** Flux shoots along: this share of all he could dish out, a charge at a time (0: he only looks). */
  const flux = (m: Mission, e: Enemy, share: number): (() => number) => {
    const every = 1.58
    let next = 1
    let t = 0
    let done = 0
    return () => {
      t += STEP
      if (share > 0 && t >= next && e.state !== 'dead') {
        next += every
        const was = e.hp
        m.system.damageEnemy(e, Math.round(possibleDps(m.stats) * share * every), { crit: false, charge: 2, fromX: m.player.x, fromZ: m.player.z, x: e.x, y: 1, z: e.z, color: '#fff' })
        done += was - Math.max(0, e.hp)
      }
      return done
    }
  }
  const took: number[] = []
  const last: boolean[] = []

  it.each([1, 2, 3, 4, 5, 6])('with Flux\'s help it is won, all of it in sight of the door, and the overload ends it (seed %i)', async seed => {
    const { m, tick, put } = await open('tutorial', seed)
    const run = m.crimson!
    expect(run.kind).toBe('show')
    const he = run.he
    const e = run.foes[0]!
    // From the corridor's far side: on already
    put(14 * 3 + 1, cellCenter(4))
    tick(5, () => put(14 * 3 + 1, cellCenter(4)))
    expect(e.state).not.toBe('idle')
    expect(e.hp).toBeGreaterThan(e.maxHp * 0.9)
    put(...DOOR)
    const shoot = flux(m, e, 0.7)
    let [t, hid, n, dead, was, up, mine] = [0, 0, 0, -1, 0, -1, 0]
    let [shows, lit, low] = [0, false, -1]
    let had = e.hp
    const spots = new Set<string>()
    const raised: number[] = []
    const see = (): void => {
      t += STEP
      put(...DOOR)
      if (dead >= 0) return
      if (e.state === 'dead') {
        dead = t
        // His overload took it (or, now and then, a shot of Flux's while it was drawn up)
        last.push(had > 0 && !he.charging)
        return
      }
      // How long the shield was up when the ball met it
      const on = he.guarding
      if (on && up < 0) up = t
      if (!on) up = -1
      if (he.parries > was) { was = he.parries; raised.push(t - up) }
      if (he.charging && !lit && !he.finish) shows++
      lit = he.charging
      // Under 12 %: he is at it the very next moment
      if (e.hp <= e.maxHp * SHOW_CHARGE && low < 0) low = t
      if (low >= 0 && t > low + 0.05) expect(he.finish).toBe(true)
      mine = shoot()
      had = e.hp
      n++
      if (he.mode === 'stand') spots.add(`${Math.round(he.x)},${Math.round(he.z)}`)
      for (const o of [{ x: e.x, y: (e.floor ?? 0) + e.y, z: e.z }, { x: he.x, y: he.y, z: he.z }]) {
        if (!hasLineOfSight(m.nav, ...DOOR, o.x, o.z) || terrainBetween(m, DOOR[0], 0.7, DOOR[1], o.x, o.y + 0.7, o.z)) hid++
      }
    }
    while (t < 60 && dead < 0) tick(1, see)
    expect(dead).toBeGreaterThan(20)
    expect(dead).toBeLessThan(42)
    took.push(dead)
    expect(shows).toBeGreaterThanOrEqual(1)
    expect(shows).toBeLessThanOrEqual(2)
    expect(dead - low).toBeLessThan(OVER_T + OVER_WAIT + 4)
    // Each fireball met at the last moment
    expect(he.parries).toBeGreaterThanOrEqual(2)
    for (const r of raised) expect(r).toBeLessThan(0.75)
    expect(hid / n).toBeLessThan(0.05)
    // Most of the work is Flux's
    expect(mine / e.maxHp).toBeGreaterThan(0.65)
    expect(run.over).toBe(true)
    // He leaps about for it, he does not shoot it down from one spot
    expect(spots.size).toBeGreaterThanOrEqual(5)
    // He is gone, the Hardhat is up, the door waits on it alone
    tick(6, () => put(...DOOR))
    expect(he.here).toBe(false)
    const hat = m.enemies.find(o => o.room === e.room && o.kind === 'hardhat')!
    expect(hat.hold).toBe(false)
    m.dispose()
  }, 60000)

  it('…in about half a minute, and nearly always by him', () => {
    expect(took).toHaveLength(6)
    const mid = took.sort((a, b) => a - b)[3]!
    expect(mid).toBeGreaterThan(25)
    expect(mid).toBeLessThan(36)
    expect(last.filter(Boolean).length).toBeGreaterThanOrEqual(5)
  })

  it('without Flux it goes on and on: a seventh of what he could do, and never the end of it', async () => {
    const { m, tick, put } = await open('tutorial', 3)
    const run = m.crimson!
    const e = run.foes[0]!
    const he = run.he
    put(...DOOR)
    tick(1, () => put(...DOOR))
    const from = e.hp
    let shows = 0
    let lit = false
    const see = (): void => { put(...DOOR); if (he.charging && !lit) shows++; lit = he.charging }
    tick(40, see)
    const rate = (from - e.hp) / 40 / possibleDps(m.stats)
    expect(rate).toBeGreaterThan(SHOW_SHARE * 0.75)
    expect(rate).toBeLessThan(SHOW_SHARE * 1.1)
    // Nearly down: he stops short of his own last shot, and fights on
    e.hp = Math.round(e.maxHp * 0.15)
    const parries = he.parries
    tick(45, see)
    expect(e.hp).toBeGreaterThan(e.maxHp * SHOW_CHARGE)
    expect(e.hp).toBeLessThan(e.maxHp * 0.13)
    expect(he.finish).toBe(false)
    expect(run.over).toBe(false)
    expect(shows).toBeGreaterThanOrEqual(3)
    expect(he.parries).toBeGreaterThan(parries)
    // One hit of Flux's, however late, and he ends it
    m.system.damageEnemy(e, Math.round(e.maxHp * 0.04), { crit: false, charge: 2, fromX: m.player.x, fromZ: m.player.z, x: e.x, y: 1, z: e.z, color: '#fff' })
    tick(2 * STEP, see)
    expect(he.charging).toBe(true)
    tick(8, see)
    expect(e.state).toBe('dead')
    m.dispose()
  }, 60000)

  it('nothing makes him drop the last shot, and it finds its machine', async () => {
    const { m, tick, put } = await open('tutorial', 4)
    const e = m.crimson!.foes[0]!
    const he = m.crimson!.he
    put(...DOOR)
    tick(3, () => put(...DOOR))
    e.hp = Math.round(e.maxHp * 0.08)
    tick(2 * STEP, () => put(...DOOR))
    expect(he.charging).toBe(true)
    for (let k = 0; k < 5; k++) { he.struck(e, 'melee', e.x, e.z); tick(0.2, () => put(...DOOR)); expect(he.charging).toBe(true) }
    let t = 0
    while (t < 12 && e.state !== 'dead') { t += 0.1; tick(0.1, () => put(...DOOR)) }
    expect(e.state).toBe('dead')
    m.dispose()
  }, 60000)

  it('camped on a platform Flux is still hunted', async () => {
    // (Whom it turns on is dice: up to eight duels until it has twice.)
    let hunted = 0
    for (const seed of [5, 6, 7, 8, 9, 10, 11, 12]) {
      if (hunted >= 2) break
      const { m, tick, put } = await open('tutorial', seed)
      const run = m.crimson!
      const e = run.foes[0]!
      put(...DOOR)
      tick(1)
      expect(e.def.armor).toBe(1)
      // (As much as its kind had when it had 1050)
      expect(e.maxHp / createMiniBoss(miniBossFor('blaze')!, m.setup.enemyLevel, 0, 0, m.map.rooms[e.room]!).maxHp).toBeCloseTo(1050 / 630, 1)
      const at = run.he.perches.filter(q => q.top)[0]!
      let eyed = 0
      tick(20, () => { put(at.x, at.z); if (!e.prey) eyed++ })
      if (eyed > 30) hunted++
      m.dispose()
    }
    expect(hunted).toBeGreaterThanOrEqual(2)
  }, 60000)
})
