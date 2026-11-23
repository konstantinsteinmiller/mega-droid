// @vitest-environment jsdom
// #211 Every Core Master gets a second-stage attack of its own: below half
// health it is the first attack after the roar and then about two in five,
// never twice in a row, on top of the pattern it already had. Dr. Vex's come
// with his rooms (the reactor hall's Medley, the Core ring's Sweep).
//
//   Scrapper   whirlwind        Frost   absolute zero (cover or frozen)
//   Blaze      fire tornado     Volt    short circuit (three weak arcs)
//   Gale       razor cyclone    Magnet  scrap storm (the arena's crates)
//   Drill      decoy burrow     Tide    flood rise (a slow floor, dry by a pillar)
//   Neon       afterimage dash  Rotor   carpet bombing (three strips)

import { describe, expect, it, vi } from 'vitest'

vi.mock('@/game/audio/sfx', () => ({ sfx: () => {} }))
vi.mock('@/use/useAds', () => ({ showMidgameAd: async () => {} }))
vi.mock('@/use/useAdGate', () => ({ canShowInterstitial: () => false, markInterstitialShown: () => {} }))
vi.mock('@/use/useCrazyGames', () => ({ triggerHappytime: () => {} }))
vi.mock('@/game/engine/app', () => ({ app: { setMode: () => {}, setWanted: () => {} } }))
vi.mock('@/game/fx/markers', async (orig) => {
  const { Mesh, Group } = await import('three')
  return { ...(await orig<object>()), makeBlobShadow: () => new Mesh(), makeTeleRing: () => new Group(), setTeleRing: () => {} }
})
vi.mock('@/game/world/textures', async (orig) => {
  const { Texture } = await import('three')
  return { ...(await orig<object>()), glowTexture: () => new Texture(), ringTexture: () => new Texture() }
})

import { Scene } from 'three'
import { createBoss, startBossIntro, updateBoss } from '@/game/sim/bosses'
import { BOSS_REACH } from '@/game/sim/attackReach'
import { ATTACK_STYLE } from '@/game/models/bossAnim'
import { BOSSES } from '@/game/data/bosses'
import { createNav } from '@/game/world/nav'
import type { MapData, Pillar } from '@/game/world/levelGen'
import type { BossId } from '@/game/models/bosses'
import type { Enemy, World } from '@/game/sim/world'

const DT = 1 / 60
const noop = (): void => {}

const PICKS: Record<string, string> = {
  scrapper: 'whirlwind', blazeMaster: 'fireTornado', frostMaster: 'absoluteZero', voltMaster: 'shortCircuit', galeMaster: 'razorCyclone',
  magnetMaster: 'scrapStorm', drillMaster: 'decoyBurrow', tideMaster: 'floodRise', neonMaster: 'afterimage', rotorMaster: 'carpetBomb'
}

const field = (pillars: Pillar[] = []): MapData => {
  const W = 40
  return { w: W, h: W, cell: new Uint8Array(W * W).fill(1), pillars, room: new Int16Array(W * W), rooms: [], navBlock: new Uint8Array(W * W) } as unknown as MapData
}

interface Calls {
  hits: Array<{ dmg: number; o: { blockable: boolean; parryable?: boolean; kind: string; blast?: boolean } }>
  waves: number
  rings: number
  missiles: number
  shots: Array<{ x: number; z: number }>
  markers: number
  freezes: number[]
  slows: number[]
  cracks: number
  crates: number
}

const arena = (e: Enemy, dist: number, o: { pillars?: Pillar[]; crates?: Array<{ x: number; y: number; z: number }> } = {}) => {
  const map = field(o.pillars)
  const c: Calls = { hits: [], waves: 0, rings: 0, missiles: 0, shots: [], markers: 0, freezes: [], slows: [], cracks: 0, crates: 0 }
  const w = {
    scene: new Scene(), map, nav: createNav(map), time: 0,
    player: { x: 60, z: 30 + dist, yaw: Math.PI, pitch: 0, y: 0 },
    combat: { iframes: 0, charging: false, charge: 0, hp: 100, maxHp: 100 } as unknown as World['combat'],
    enemies: [e],
    fx: { sparks: noop, emit: noop, orbBurst: noop, flash: noop, riseRing: noop },
    markers: { spawn: () => { c.markers++ } }, shocks: { spawn: noop, spawnLinear: noop },
    stats: { chargeTimeMul: 1 }, hitStop: 0, shake: noop, sfx: noop, pull: noop, addEnemy: noop, skyFlash: noop,
    fireEnemyShot: (_e: Enemy, x: number, _y: number, z: number) => { c.shots.push({ x, z }) },
    fireOrb: noop, lobShell: () => { c.rings += 0 },
    spawnWave: () => { c.waves++ }, spawnRing: () => { c.rings++ },
    fireMissile: () => { c.missiles++ },
    freezePlayer: (s: number) => { c.freezes.push(s) },
    slowPlayer: (m: number) => { c.slows.push(m) },
    crackPillar: () => { c.cracks++ },
    takeArenaCrates: () => { c.crates++; return o.crates ?? [] },
    hitPlayer: (_s: Enemy | null, dmg: number, op: { blockable: boolean; kind: string }) => { c.hits.push({ dmg, o: op }); return 'hit' }
  } as unknown as World
  return { w, c }
}

/** A Master mid-way into `attack`, its act already begun. */
const acting = (id: BossId, attack: string, dist: number, o: Parameters<typeof arena>[2] = {}) => {
  const e = createBoss(id, 3, 60, 30, 0)
  const a = arena(e, dist, o)
  startBossIntro(e)
  e.state = 'act'
  e.attack = attack
  e.st = 0
  e.step = 0
  e.a = 0
  e.b = 0
  return { e, ...a }
}

const run = (w: World, e: Enemy, s: number, each?: () => void): void => {
  for (let i = 0; i < s / DT; i++) {
    w.time += DT
    updateBoss(w, e, DT, null)
    each?.()
  }
}

describe('the picks', () => {
  it('each Master but Vex has its second-stage attack, declared for reach and for the animation layer', () => {
    for (const [id, attack] of Object.entries(PICKS)) {
      expect(BOSSES[id as BossId].stage2, id).toBe(attack)
      expect(BOSS_REACH[attack], attack).toBeGreaterThan(0)
      expect(ATTACK_STYLE[attack], attack).toBeTruthy()
    }
    expect(BOSSES.vexMk1.stage2).toBeNull()
    for (const a of ['medley', 'coreSweep']) {
      expect(BOSS_REACH[a], a).toBeGreaterThan(0)
      expect(ATTACK_STYLE[a], a).toBeTruthy()
    }
  })
})

describe('the rotation below half health', () => {
  const picks = (id: BossId, seconds: number): string[] => {
    const e = createBoss(id, 3, 60, 30, 0)
    const { w } = arena(e, 6)
    startBossIntro(e)
    e.state = 'engage'
    e.st = 0
    e.cd = 0
    e.hp = e.maxHp * 0.4
    const seen: string[] = []
    for (let i = 0; i < seconds / DT; i++) {
      const was = e.state
      w.time += DT
      updateBoss(w, e, DT, null)
      w.player.x = 60
      w.player.z = e.z + 6
      if (was !== 'tele' && e.state === 'tele') seen.push(e.attack)
      // Never knocked out of the way by the test itself
      if (e.state === 'stun') e.state = 'engage'
    }
    return seen
  }

  it('the new attack leads the first pick after the roar, then comes about two in five, never twice in a row', () => {
    for (const [id, attack] of Object.entries(PICKS)) {
      if (attack === 'absoluteZero') continue
      const seen = picks(id as BossId, 240)
      expect(seen.length, id).toBeGreaterThan(30)
      expect(seen[0], id).toBe(attack)
      for (let i = 1; i < seen.length; i++) if (seen[i] === attack) expect(seen[i - 1], id).not.toBe(attack)
      const share = seen.filter(a => a === attack).length / seen.length
      expect(share, `${id} ${(share * 100).toFixed(0)}%`).toBeGreaterThan(0.15)
      expect(share, `${id} ${(share * 100).toFixed(0)}%`).toBeLessThan(0.6)
    }
  })

  it('absolute zero leads, then waits twenty seconds between casts', () => {
    const e = createBoss('frostMaster', 3, 60, 30, 0)
    const { w } = arena(e, 6)
    startBossIntro(e)
    e.state = 'engage'
    e.cd = 0
    e.hp = e.maxHp * 0.4
    const at: number[] = []
    for (let i = 0; i < 100 / DT; i++) {
      const was = e.state
      w.time += DT
      updateBoss(w, e, DT, null)
      w.player.x = 60
      w.player.z = e.z + 6
      if (was !== 'tele' && e.state === 'tele' && e.attack === 'absoluteZero') at.push(w.time)
      if (e.state === 'stun') e.state = 'engage'
    }
    expect(at.length).toBeGreaterThanOrEqual(3)
    for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThanOrEqual(20)
  })

  it('the tutorial Master uses it too, right after the roar; phase 1 never does', () => {
    const e = createBoss('scrapper', 3, 60, 30, 0)
    e.onboard = true
    const { w } = arena(e, 6)
    startBossIntro(e)
    e.state = 'engage'
    e.cd = 0
    e.hp = e.maxHp * 0.4
    const seen: string[] = []
    for (let i = 0; i < 90 / DT; i++) {
      const was = e.state
      w.time += DT
      updateBoss(w, e, DT, null)
      w.player.x = 60
      w.player.z = e.z + 6
      if (was !== 'tele' && e.state === 'tele') seen.push(e.attack)
      if (e.state === 'stun') e.state = 'engage'
    }
    expect(seen[0]).toBe('whirlwind')
    expect(picks('scrapper', 0.1)).toEqual([])
  })

  it('the new attack follows the roar at once: its wind-up starts within a second and a half of the roar ending', () => {
    for (const [id, attack] of Object.entries(PICKS)) {
      if (attack === 'absoluteZero') continue
      const e = createBoss(id as BossId, 3, 60, 30, 0)
      const { w } = arena(e, 6)
      startBossIntro(e)
      e.state = 'engage'
      e.cd = 0
      e.hp = e.maxHp * 0.4
      let roarEnd = -1
      let first = -1
      let was = ''
      for (let i = 0; i < 30 / DT && first < 0; i++) {
        was = e.state
        w.time += DT
        updateBoss(w, e, DT, null)
        w.player.x = 60
        w.player.z = e.z + 6
        if (e.attack === 'roar' && was === 'act' && e.state === 'recover') roarEnd = w.time
        if (roarEnd >= 0 && was !== 'tele' && e.state === 'tele') first = w.time
        if (e.state === 'stun') e.state = 'engage'
      }
      expect(roarEnd, id).toBeGreaterThan(0)
      expect(first - roarEnd, id).toBeLessThan(1.5)
    }
  })
})

describe('the Scrapper\'s whirlwind', () => {
  it('hunts Flux: a blade contact once a second, not blockable but a perfect block parries it', () => {
    const { e, w, c } = acting('scrapper', 'whirlwind', 9)
    run(w, e, 4.2)
    expect(c.hits.length).toBeGreaterThanOrEqual(1)
    expect(c.hits.length).toBeLessThanOrEqual(4)
    for (const h of c.hits) {
      expect(h.o.blockable).toBe(false)
      expect(h.o.parryable).toBe(true)
    }
  })

  it('out of the way of its line it spins on and finds nobody', () => {
    const { e, w, c } = acting('scrapper', 'whirlwind', 9)
    run(w, e, 4.2, () => { w.player.x = 20; w.player.z = 5 })
    expect(c.hits).toHaveLength(0)
  })
})

describe('the Blaze Master\'s fire tornado', () => {
  it('eight spokes a beat, an aimed fire every third beat, then a slam and a breather', () => {
    const { e, w, c } = acting('blazeMaster', 'fireTornado', 6)
    run(w, e, 6.2, () => { w.player.x = 60; w.player.z = e.z + 12 })
    // 8 beats × 8 spokes + 2 aimed (the 3rd and the 6th)
    expect(c.waves).toBe(8 * 8 + 2)
    expect(c.rings).toBe(1)
    expect(e.state).toBe('stun')
  })
})

describe('Absolute Zero', () => {
  it('freezes Flux for three seconds when nothing stands between', () => {
    const { e, w, c } = acting('frostMaster', 'absoluteZero', 6)
    run(w, e, 1)
    expect(c.freezes).toEqual([3])
    expect(c.hits).toHaveLength(1)
    expect(c.hits[0]!.o.blast).toBe(true)
  })

  it('a pillar between them takes the cast and a crack: no freeze, no damage', () => {
    const { e, w, c } = acting('frostMaster', 'absoluteZero', 8, { pillars: [{ x: 60, z: 34, r: 0.7 }] })
    run(w, e, 1)
    expect(c.freezes).toHaveLength(0)
    expect(c.hits).toHaveLength(0)
    expect(c.cracks).toBe(1)
  })

  it('a pillar off to the side is no cover', () => {
    const { e, w, c } = acting('frostMaster', 'absoluteZero', 8, { pillars: [{ x: 66, z: 34, r: 0.7 }] })
    run(w, e, 1)
    expect(c.freezes).toEqual([3])
    expect(c.cracks).toBe(0)
  })
})

describe('the Volt Master\'s short circuit', () => {
  it('three weak, blockable arcs from three landings beside Flux, and it ends close to him', () => {
    const { e, w, c } = acting('voltMaster', 'shortCircuit', 8)
    run(w, e, 2)
    expect(c.hits).toHaveLength(3)
    for (const h of c.hits) {
      expect(h.o.blockable).toBe(true)
      expect(h.dmg).toBeLessThan(e.dmg * 0.5)
    }
    expect(Math.hypot(w.player.x - e.x, w.player.z - e.z)).toBeLessThan(4.5)
    // All three together stay inside one ordinary hit
    expect(c.hits.reduce((n, h) => n + h.dmg, 0)).toBeLessThan(e.dmg * 1.3)
  })
})

describe('the Gale Master\'s razor cyclone', () => {
  it('flings three curving blades', () => {
    const { e, w, c } = acting('galeMaster', 'razorCyclone', 8)
    run(w, e, 2)
    expect(c.missiles).toBe(3)
  })
})

describe('the Magnet Master\'s scrap storm', () => {
  it('flings every crate it lifted from where it stood, and scrap from the walls to make three', () => {
    const crates = [{ x: 40, y: 0, z: 20 }, { x: 80, y: 0, z: 20 }]
    const { e, w, c } = acting('magnetMaster', 'scrapStorm', 8, { crates })
    run(w, e, 3)
    expect(c.crates).toBe(1)
    expect(c.shots).toHaveLength(3)
    expect(c.shots[0]).toEqual({ x: 40, z: 20 })
    expect(c.shots[1]).toEqual({ x: 80, z: 20 })
  })
})

describe('the Drill Master\'s decoy burrow', () => {
  it('only the real one bursts: one hit, however many trails', () => {
    const { e, w, c } = acting('drillMaster', 'decoyBurrow', 3)
    run(w, e, 3, () => { w.player.x = e.x; w.player.z = e.z })
    expect(c.hits.length).toBeLessThanOrEqual(1)
    expect(e.buried ?? false).toBe(false)
  })

  it('takes half a second longer than a plain burrow', () => {
    const a = acting('drillMaster', 'burrow', 6)
    const b = acting('drillMaster', 'decoyBurrow', 6)
    let ta = 0
    let tb = 0
    run(a.w, a.e, 4, () => { if (a.e.state === 'act') ta += DT })
    run(b.w, b.e, 4, () => { if (b.e.state === 'act') tb += DT })
    expect(tb - ta).toBeGreaterThan(0.4)
  })
})

describe('the Tide Master\'s flood rise', () => {
  it('slows Flux across the floor, but not beside a pillar', () => {
    const open = acting('tideMaster', 'floodRise', 6, { pillars: [{ x: 90, z: 90, r: 0.7 }] })
    run(open.w, open.e, 6)
    expect(open.c.slows.length).toBeGreaterThan(10)
    expect(open.c.slows[0]).toBe(0.6)
    const dry = acting('tideMaster', 'floodRise', 6, { pillars: [{ x: 61, z: 36, r: 0.7 }] })
    run(dry.w, dry.e, 6)
    expect(dry.c.slows).toHaveLength(0)
  })
})

describe('the Neon Master\'s afterimage dash', () => {
  it('three dashes: two afterimages that sting, then the real cut', () => {
    const { e, w, c } = acting('neonMaster', 'afterimage', 7)
    run(w, e, 3, () => { w.player.x = 60; w.player.z = 37 })
    expect(c.hits).toHaveLength(3)
    expect(c.hits[0]!.dmg).toBeLessThan(c.hits[2]!.dmg / 2)
    expect(c.hits[1]!.dmg).toBeLessThan(c.hits[2]!.dmg / 2)
  })
})

describe('the Rotor Master\'s carpet bombing', () => {
  it('marks three strips of bombs, a second ahead of each', () => {
    const { e, w, c } = acting('rotorMaster', 'carpetBomb', 6)
    run(w, e, 3)
    expect(c.markers).toBe(3 * 8)
  })
})

describe('Vex\'s second-stage attacks', () => {
  const vex = (stage: number) => {
    const e = createBoss('vexMk1', 3, 60, 30, 0)
    const a = arena(e, 6)
    startBossIntro(e)
    e.bossStage = stage
    e.state = 'engage'
    e.cd = 0
    return { e, ...a }
  }

  it('the roof has neither; the reactor hall leads with the Medley; the Core ring with the Sweep', () => {
    const lead = (stage: number): string => {
      const { e, w } = vex(stage)
      for (let i = 0; i < 20 / DT; i++) {
        const was = e.state
        w.time += DT
        updateBoss(w, e, DT, null)
        w.player.x = 60
        w.player.z = e.z + 6
        if (was !== 'tele' && e.state === 'tele') return e.attack
      }
      return ''
    }
    expect(['flameBurst', 'iceVolley', 'orbStorm', 'lobBarrage']).toContain(lead(0))
    expect(lead(1)).toBe('medley')
    expect(lead(2)).toBe('coreSweep')
  })

  it('the Medley runs two of the others, one after the other, and then is over', () => {
    const { e, w, c } = vex(1)
    e.state = 'act'
    e.attack = 'medley'
    e.st = 0
    e.step = 0
    const attacks = new Set<string>()
    let over = false
    run(w, e, 8, () => {
      if (over) return
      attacks.add(e.attack)
      if (e.attack === 'medley' && e.state !== 'act') over = true
    })
    // Two of the others between its own name at the start and at the end.
    expect(over).toBe(true)
    expect(attacks.size).toBeGreaterThanOrEqual(3)
    expect(c.hits.length + c.missiles + c.shots.length + c.markers).toBeGreaterThan(0)
  })

  it('the Sweep hits once within its length and never beyond it', () => {
    const near = vex(2)
    near.e.state = 'act'
    near.e.attack = 'coreSweep'
    near.e.st = 0
    near.e.step = 0
    run(near.w, near.e, 5, () => { near.w.player.x = near.e.x + 6; near.w.player.z = near.e.z })
    expect(near.c.hits).toHaveLength(1)
    const far = vex(2)
    far.e.state = 'act'
    far.e.attack = 'coreSweep'
    far.e.st = 0
    far.e.step = 0
    run(far.w, far.e, 5, () => { far.w.player.x = far.e.x + 16; far.w.player.z = far.e.z })
    expect(far.c.hits).toHaveLength(0)
  })
})
