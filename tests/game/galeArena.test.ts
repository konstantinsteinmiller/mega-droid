// @vitest-environment jsdom
// The Gale Master's arena (#256), in the real mission: docks at its sides, a
// stair up, the gust that blows Flux off their ends; the Master sees him up
// there, comes up and down after him, never through a pillar or a dock, and
// nobody sits the fight out behind a pillar. And the gun gallery on the way
// there: hit in the open however he runs, safe behind cover, and from cover to
// cover while it loads.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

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
import { storyQuest } from '@/game/data/quests'
import { SECTOR_BY_ID } from '@/game/data/regions'
import { createInput, consumeEdges, type Input } from '@/game/engine/input'
import { groundAt } from '@/game/world/nav'
import { CELL, type Room } from '@/game/world/levelGen'
import { levelFor } from '@/game/sim/leap'
import { BLIND_ENRAGE } from '@/game/sim/bossArena'
import type { Enemy, World } from '@/game/sim/world'
import { FIRE, RELOAD, WARN, type GatlingFeature } from '@/game/sim/stages/gatling'

const ctx: unknown = new Proxy(function () {}, {
  get: (_t, k) => (k === 'width' || k === 'height' ? 1 : k === 'data' ? new Uint8ClampedArray(4 * 256 * 256) : k === Symbol.toPrimitive ? () => 0 : ctx),
  set: () => true, apply: () => ctx
})
;(globalThis as unknown as { Path2D: unknown }).Path2D = class { constructor() { return ctx as object } }
;(HTMLCanvasElement.prototype as unknown as { getContext: () => unknown }).getContext = () => ctx

type Inside = Mission & { startBoss(): void; boss: Enemy; bossRoom: Room; stats: object }

let m: Inside
let input: Input
let room: Room
/** The docks' cells, west to east as the wind blows; the wind. */
let docks: Array<Array<[number, number]>>
let dx = 1

const STEP = 1 / 60
const put = (x: number, z: number): void => {
  const p = m.player
  Object.assign(p, { x, z, px: x, pz: z, y: groundAt(m.map, x, z), vx: 0, vz: 0, vy: 0, ground: true })
  p.py = p.y
}
const mid = ([i, j]: [number, number]): [number, number] => [(i + 0.5) * CELL, (j + 0.5) * CELL]

beforeAll(async () => {
  let a = 7
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  input = createInput()
  m = (await Mission.create(setupFromQuest(storyQuest(SECTOR_BY_ID.gale, 8, 0), null), input)) as unknown as Inside
  m.enter()
  room = m.bossRoom
  const t = m.map.terrain!
  dx = t.wind!.find(z => z.room === room.id)!.dx
  docks = [room.z0, room.z0 + room.h - 1].map(j => {
    const out: Array<[number, number]> = []
    for (let i = room.x0; i < room.x0 + room.w; i++) if (t.floor[j * m.map.w + i]! > 1) out.push([i, j])
    return dx > 0 ? out : out.reverse()
  })
  put(...mid([room.x0 + 3, room.z0 + 3]))
  m.startBoss()
  for (let k = 0; k < 200 && m.boss.state === 'alert'; k++) tick()
}, 60000)

const tick = (hold?: [number, number]): void => {
  m.combat.hp = m.combat.maxHp
  m.boss.hp = Math.max(m.boss.hp, m.boss.maxHp * 0.7)
  if (hold) put(...hold)
  m.update(STEP, true)
  consumeEdges(input)
}

/** Ticks he has stood over an edge: Flux's body may push him there, a step back or down follows, 0.3 s long (`keepFooting`). */
let edge = 0
/** What must hold on every step of a fight: he stands on a floor, or flies where nothing stands. */
const sound = (b: Enemy): void => {
  const w = m as unknown as World
  const feet = (b.floor ?? 0) + b.y
  const g = groundAt(m.map, b.x, b.z)
  expect(feet, `under the floor at ${b.x.toFixed(1)}, ${b.z.toFixed(1)} (${b.state} ${b.attack})`).toBeGreaterThan(g - 0.55)
  for (const p of m.map.pillars) {
    if (p.gone || Math.hypot(p.x - b.x, p.z - b.z) > p.r + b.def.radius * 0.5) continue
    expect(feet, 'through a pillar').toBeGreaterThan(2.5)
  }
  edge = b.state === 'engage' && b.st > 0.6 && !levelFor(w, b, b.x, b.z) ? edge + 1 : 0
  expect(edge, `half in a dock at ${b.x.toFixed(1)}, ${b.z.toFixed(1)}`).toBeLessThan(30)
}

beforeEach(() => {
  m.boss.state = 'engage'
  m.boss.st = 0
  m.boss.cd = 0.5
})

describe('the docks', () => {
  it('two of them, each with a stair at the wind\'s end, 1.5 m up', () => {
    const t = m.map.terrain!
    expect(docks.map(d => d.length)).toEqual([3, 3])
    for (const d of docks) {
      const [i, j] = d[0]!
      expect(t.floor[j * m.map.w + i]).toBe(1.5)
      expect(t.ramp[j * m.map.w + i - dx]).toBeGreaterThan(0)
    }
  })

  it('Flux walks up the stair', () => {
    const [i, j] = docks[0]![0]!
    put(...mid([i - 2 * dx, j]))
    const w = (m as unknown as { climb: { stepBody(p: object, out: [number, number], x: number, z: number, dt: number, s: boolean): void } }).climb
    const out: [number, number] = [m.player.x, m.player.z]
    for (let k = 0; k < 120; k++) {
      m.player.vx = 4.5 * dx
      m.player.vz = 0
      w.stepBody(m.player, out, dx, 0, STEP, false)
      m.player.x = out[0]
      m.player.z = out[1]
    }
    expect(m.player.y).toBeCloseTo(1.5, 1)
  })

  it('a gust sweeps one who stays there off the end; one who walks against it stays', () => {
    const [i, j] = docks[0]![1]!
    for (const against of [false, true]) {
      put(...mid([i, j]))
      const z = m.map.terrain!.wind!.find(q => q.room === room.id)!
      // Right into the gust
      m.time = Math.ceil((m.time + 20) / (z.on + z.off)) * (z.on + z.off) - z.phase
      Object.assign(m.player, { yaw: Math.atan2(-dx, 0) })
      m.boss.state = 'stun'
      m.boss.stunT = 9
      let off = false
      for (let k = 0; k < z.on * 60; k++) {
        m.player.yaw = Math.atan2(dx, 0)
        input.moveY = against ? 1 : 0
        tick()
        off ||= m.player.y < 0.8
      }
      input.moveY = 0
      expect(off, against ? 'walking against it' : 'standing').toBe(!against)
    }
  })
})

describe('the Gale Master', () => {
  const fight = (s: number, at: [number, number], each?: (b: Enemy) => void): void => {
    for (let k = 0; k < s * 60; k++) {
      tick(at)
      sound(m.boss)
      each?.(m.boss)
    }
  }

  it.each([0, 1])('comes up onto dock %i after Flux, and hits him there', n => {
    const at = mid(docks[n]![1]!)
    let up = 0
    let hits = 0
    const real = m.takeHit.bind(m)
    m.takeHit = ((...a: Parameters<typeof m.takeHit>) => { const r = real(...a); if (r === 'hit') hits++; return r }) as typeof m.takeHit
    fight(30, at, b => { if ((b.floor ?? 0) > 1) up++ })
    m.takeHit = real
    expect(up, 'ticks up there').toBeGreaterThan(30)
    expect(hits).toBeGreaterThan(3)
  })

  it('comes down again after him', () => {
    fight(12, mid(docks[0]![1]!))
    let down = 0
    fight(20, mid([room.x0 + 3, room.z0 + 3]), b => { if ((b.floor ?? 0) < 0.1) down++ })
    expect(down).toBeGreaterThan(120)
    expect(m.boss.floor ?? 0).toBeCloseTo(0, 1)
  })

  it('walks round a pillar that hides Flux, and never leaps through it', () => {
    const b = m.boss
    // (The fights before this one may have broken it)
    const p = m.map.pillars.find(q => q.x > room.x0 * CELL && q.x < (room.x0 + room.w) * CELL && q.z > room.z0 * CELL && q.z < (room.z0 + room.h) * CELL)!
    expect(p).toBeTruthy()
    p.gone = false
    const cx = (room.x0 + 3.5) * CELL
    const cz = (room.z0 + 3.5) * CELL
    // Flux close behind it as seen from the middle, the Master before it
    const l = Math.hypot(p.x - cx, p.z - cz)
    const [ux, uz] = [(p.x - cx) / l, (p.z - cz) / l]
    b.floor = 0
    b.x = p.x - ux * 5
    b.z = p.z - uz * 5
    let hidden = 0
    let longest = 0
    fight(25, [p.x + ux * 1.4, p.z + uz * 1.4], q => {
      const d = Math.hypot(p.x - q.x, p.z - q.z)
      const between = d > 0.1 && ((q.x - p.x) * ux + (q.z - p.z) * uz) / d < -0.93
      hidden = between ? hidden + STEP : 0
      longest = Math.max(longest, hidden)
      if (p.gone) q.hp = q.maxHp
    })
    expect(longest, 'stood behind the pillar too long (s)').toBeLessThan(BLIND_ENRAGE + 3)
  })
})

describe('the gun gallery', () => {
  type Gun = GatlingFeature['guns'][number]
  let gun: Gun
  let hall: Room
  let lane = 0
  let hits = 0
  const S = 1 / 60
  const inHall = (): boolean => m.map.room[Math.floor(m.player.z / CELL) * m.map.w + Math.floor(m.player.x / CELL)] === hall.id
  /** One tick of it (the boss stays out of it). */
  const go = (): void => {
    m.combat.hp = m.combat.maxHp
    m.boss.state = 'idle'
    m.update(S, true)
    consumeEdges(input)
  }
  beforeAll(() => {
    const feats = (m as unknown as { climb: { features: Array<Partial<GatlingFeature>> } }).climb.features
    gun = feats.find(f => f.guns)!.guns![0]!
    hall = m.map.rooms[gun.def.room]!
    lane = (hall.z0 + hall.h - 1) * CELL + 1.5
    const real = m.takeHit.bind(m)
    m.takeHit = ((...a: Parameters<typeof m.takeHit>) => { const r = real(...a); if (a[0] === gun.by && r !== 'miss') hits++; return r }) as typeof m.takeHit
    // (The Master's own shots are out of the air)
    ;(m as unknown as { bossStarted: boolean }).bossStarted = false
  })
  beforeEach(() => { hits = 0; input.moveX = input.moveY = 0 })

  /** x of the way past it, from the way in to the way out, where nothing of the gun's reaches a body. */
  const covered = (): Array<[number, number]> => {
    const w = m as unknown as World
    const y = gun.def.y
    const safe = (x: number): boolean => [-0.5, 0, 0.5].every(o => {
      for (let u = 0.12; u < 0.97; u += 0.01) {
        const [ax, az] = [gun.def.x + (x + o - gun.def.x) * u, gun.def.z + (lane - gun.def.z) * u]
        if (groundAt(w.map, ax, az) > y + 2.9) return true
      }
      return false
    })
    const out: Array<[number, number]> = []
    let from = NaN
    for (let x = hall.x0 * CELL + 0.6; x < (hall.x0 + hall.w) * CELL - 0.5; x += 0.1) {
      if (safe(x)) { if (Number.isNaN(from)) from = x } else if (!Number.isNaN(from)) { out.push([from, x - 0.1]); from = NaN }
    }
    if (!Number.isNaN(from)) out.push([from, (hall.x0 + hall.w) * CELL - 0.6])
    // From the checkpoint on
    const c = m.map.terrain!.checkpoints.find(q => q.room === hall.id)!
    return c.x > (hall.x0 + hall.w / 2) * CELL ? out.reverse() : out
  }

  it('three pieces of cover; the way from one to the next is shorter than its load', () => {
    const c = covered()
    expect(c.length).toBe(3)
    for (let k = 1; k < 3; k++) {
      const gap = Math.max(c[k]![0] - c[k - 1]![1], c[k - 1]![0] - c[k]![1])
      expect(gap / 4.7, `cover ${k}`).toBeLessThan(RELOAD)
      expect(gap / 4.7).toBeGreaterThan(1)
    }
  })

  it('behind each of them nothing hits him, for two rounds of its clock', () => {
    for (const [a, b] of covered()) {
      put((a + b) / 2, lane)
      hits = 0
      for (let k = 0; k < (WARN + FIRE + RELOAD) * 2 * 60; k++) { put((a + b) / 2, lane); go() }
      expect(hits, `at ${((a + b) / 2).toFixed(1)}`).toBe(0)
    }
  })

  it('in the open it hits him, standing or running in a line', () => {
    const c = covered()
    const dir = Math.sign(c[1]![0] - c[0]![0])
    for (const run of [0, 1]) {
      const x0 = dir > 0 ? c[0]![1] + 1.6 : c[0]![0] - 1.6
      gun.phase = 'load'
      gun.t = RELOAD
      gun.shot = 0
      hits = 0
      let x = x0
      for (let k = 0; k < (WARN + FIRE) * 60; k++) {
        // (Up and down the open stretch in the row before the cover, always moving)
        if (run && k > WARN * 60) x += dir * 4.7 * S
        Object.assign(m.player, { vx: run && k > WARN * 60 ? dir * 4.7 : 0, vz: 0 })
        const [vx, z] = [m.player.vx, lane - 4 * CELL]
        put(x, z)
        m.player.vx = vx
        m.combat.iframes = 0
        go()
      }
      expect(hits, run ? 'running' : 'standing').toBeGreaterThan(3)
    }
  })

  it('from cover to cover as it loads: through without a scratch, and out', () => {
    const c = covered()
    const stops = c.map(([a, b]) => (a + b) / 2)
    const door = m.map.doors.find(d => d.from === hall.id && !d.boss)!
    const out = (door.i + 0.5) * CELL
    const way: Array<[number, number]> = [[stops[1]!, lane], [stops[2]!, lane], [out, lane], [out, lane + 5]]
    put(stops[0]!, lane)
    let n = 0
    let run = false
    let t = 0
    for (; t < 30 && inHall(); t += S) {
      const [x, z] = way[Math.min(n, 3)]!
      // (Off when the lamps turn green; past the last cover he keeps going)
      run ||= gun.phase === 'load' && gun.t < 0.2
      input.moveY = run ? 1 : 0
      m.player.yaw = Math.atan2(m.player.x - x, m.player.z - z)
      if (run && Math.hypot(m.player.x - x, m.player.z - z) < 0.3) {
        run = n >= 2
        n++
      }
      go()
    }
    input.moveY = 0
    expect(hits).toBe(0)
    expect(inHall()).toBe(false)
    expect(t).toBeLessThan(25)
  })
})
