// Meltdown Descent (`world/stages/blaze.ts`): the blaze sector's story stage,
// down a burning refinery stack from +21 m to the Blaze Master at y = 0 —
// and its flame vents (`sim/stages/vents.ts`).
//
// Like the climb, a section the verbs cannot reach is a mission nobody can
// finish: every seed's stack is walked with exactly the player's verbs (walk
// up a step, drop down any ledge, ladders, lifts, and the dash leap over a
// one-cell gap between equal floors — where the level says so), and the
// objective trail must find its way from the pad to the boss shutter. A vent
// must leave a cold cell in every column of its walkway at every moment, and
// it must hurt only whoever stands in its jet, once a burst.

import { describe, expect, it, vi } from 'vitest'

vi.mock('@/use/useAds', () => ({ showMidgameAd: async () => {} }))
vi.mock('@/use/useAdGate', () => ({ canShowInterstitial: () => false, markInterstitialShown: () => {} }))
vi.mock('@/use/useCrazyGames', () => ({ triggerHappytime: () => {} }))
vi.mock('@/game/engine/app', () => ({ app: { setMode: () => {}, setWanted: () => {} } }))
vi.mock('@/game/fx/markers', async () => {
  const { Mesh } = await import('three')
  return { makeBlobShadow: () => new Mesh(), makeTeleRing: () => new Mesh() }
})

import { Group, Scene } from 'three'
import { CELL, Cell, cellCenter, type MapData, type VentSpec } from '@/game/world/levelGen'
import { createNav, edgeHeight, findPath, groundAt, STEP_UP } from '@/game/world/nav'
import { generateMeltdown } from '@/game/world/stages/blaze'
import { generateClimb } from '@/game/world/climbGen'
import { Builder, finish, mirrorX, YAW_PX } from '@/game/world/stages/builder'
import { THEMES } from '@/game/world/themes'
import { SECTOR_BY_ID } from '@/game/data/regions'
import { ClimbRun, type ClimbBody, type ClimbHost } from '@/game/sim/climb'
import { buildStageFeatures } from '@/game/sim/stageFeatures'
import { LeverFeature } from '@/game/sim/stages/levers'
import { RailFeature } from '@/game/sim/stages/rail'
import { WaveFeature } from '@/game/sim/stages/waves'
import type { Enemy } from '@/game/sim/world'
import { VentFeature, FIRE_STYLE, VENT_WARN, inJet, ventStage } from '@/game/sim/stages/vents'
import { meltdownCues } from '@/game/sim/stages/meltdown'
import type { AtlasLine } from '@/game/sim/atlas'

const SEEDS = Array.from({ length: 48 }, (_, i) => (i * 2654435761 + 1013904223) >>> 0)
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
/** The hidden run's rooms (#219), after the challenge room: its landing (the
 *  challenge room's old place, Event-Analysis 2.1.3), Ember run, Cinder shelf,
 *  Hammer gallery, the ledge. */
const HIDDEN_ROOMS = 5
const DT = 1 / 60

const idx = (m: MapData, x: number, z: number) => Math.floor(z / CELL) * m.w + Math.floor(x / CELL)
const standable = (m: MapData, k: number) => m.cell[k] !== Cell.Void && !m.terrain!.pit[k]

const besideStop = (m: MapData, x: number, y: number, z: number): number[] => {
  const out: number[] = []
  const si = Math.floor(x / CELL)
  const sj = Math.floor(z / CELL)
  for (const [di, dj] of DIRS) {
    const k = (sj + dj) * m.w + si + di
    if (!standable(m, k)) continue
    if (Math.abs(edgeHeight(m, si + di, sj + dj, -di, -dj) - y) < 0.3) out.push(k)
  }
  return out
}

/**
 * Every cell reachable from the pad with the player's verbs, from the map
 * data alone: walk (up a step, down any drop), ladders, lifts, and the
 * level's leap links — each checked here to BE a leap (one pit cell between
 * two equal floors in a straight line), so a link cannot paper over a gap
 * the slide would not carry.
 */
const reach = (m: MapData, leaps = true, kicks = true): Set<number> => {
  const t = m.terrain!
  const hops = new Map<number, number[]>()
  const hop = (a: number, b: number) => { hops.set(a, [...(hops.get(a) ?? []), b]) }
  for (const L of t.ladders) {
    if (!kicks && L.kick) continue
    const foot = L.j * m.w + L.i
    const top = (L.j + L.dj) * m.w + L.i + L.di
    hop(foot, top)
    hop(top, foot)
  }
  for (const lf of t.lifts) {
    for (const a of besideStop(m, lf.ax, lf.ay, lf.az)) {
      for (const b of besideStop(m, lf.bx, lf.by, lf.bz)) { hop(a, b); hop(b, a) }
    }
  }
  if (leaps) {
    for (const l of t.links ?? []) {
      if (l.kind !== 'leap') continue
      const [ai, aj] = l.from
      const [bi, bj] = l.to
      const mi = (ai + bi) / 2
      const mj = (aj + bj) / 2
      expect(Math.abs(bi - ai) + Math.abs(bj - aj)).toBe(2)
      expect(ai === bi || aj === bj).toBe(true)
      expect(t.pit[mj * m.w + mi]).toBe(1)
      expect(t.floor[aj * m.w + ai]).toBe(t.floor[bj * m.w + bi])
      hop(aj * m.w + ai, bj * m.w + bi)
    }
  }
  // The lorry's rail (#212): from the depot's slot to the yard's, one ride.
  for (const l of t.links ?? []) if (l.kind === 'rail') hop(l.from[1] * m.w + l.from[0], l.to[1] * m.w + l.to[0])
  // A secret alcove is walled off until solved: not a place the verbs reach.
  const shut = new Set((t.secrets ?? []).flatMap(x => x.cells))
  const seen = new Set<number>()
  const stack = [idx(m, m.start.x, m.start.z)]
  while (stack.length) {
    const k = stack.pop()!
    if (seen.has(k)) continue
    seen.add(k)
    const i = k % m.w
    const j = (k - i) / m.w
    for (const [di, dj] of DIRS) {
      const nk = (j + dj) * m.w + i + di
      if (!standable(m, nk) || shut.has(nk)) continue
      if (edgeHeight(m, i + di, j + dj, -di, -dj) - edgeHeight(m, i, j, di, dj) > STEP_UP) continue
      stack.push(nk)
    }
    for (const nk of hops.get(k) ?? []) stack.push(nk)
  }
  return seen
}

const body = (x: number, z: number, y = 0): ClimbBody => ({
  x, z, y, vx: 0, vz: 0, vy: 0, yaw: YAW_PX, ground: true, ladder: -1, plat: -1, air: 0, safeY: y, mantle: 0, mx: 0, mz: 0, path: null
})

const hostFor = (map: MapData, o: { said?: AtlasLine[]; hits?: number[]; rings?: number[]; theme?: keyof typeof THEMES } = {}): ClimbHost => {
  const scene = new Scene()
  const noop = () => {}
  return {
    nav: createNav(map), map, theme: THEMES[o.theme ?? 'blaze'],
    combat: { maxHp: 100 } as ClimbHost['combat'],
    fx: { sparks: noop, riseRing: noop, emit: noop } as unknown as ClimbHost['fx'],
    markers: { spawn: (x: number) => { o.rings?.push(x) } } as unknown as ClimbHost['markers'],
    shocks: { spawn: noop } as unknown as ClimbHost['shocks'],
    hitPlayer: (_e, dmg) => { o.hits?.push(dmg); return 'hit' }, sfx: noop, shake: noop, onPickup: noop, propParent: () => scene,
    scene, time: 0, level: { root: new Group(), rooms: [], sky: null as never, bounds: [], owner: new Int16Array(0) },
    enemyLevel: 1, encounters: SECTOR_BY_ID.blaze.encounters, addEnemy: noop,
    say: (l) => { o.said?.push(l) }
  }
}

describe('generateMeltdown', () => {
  it('is deterministic for a seed (a resumed stage rebuilds the same stack)', () => {
    const a = generateMeltdown(4242)
    const b = generateMeltdown(4242)
    expect(JSON.stringify(a.rooms)).toBe(JSON.stringify(b.rooms))
    expect(JSON.stringify(a.doors)).toBe(JSON.stringify(b.doors))
    expect(Array.from(a.cell)).toEqual(Array.from(b.cell))
    expect(Array.from(a.terrain!.floor)).toEqual(Array.from(b.terrain!.floor))
    const { floor: _f, ramp: _r, rise: _s, pit: _p, ...restA } = a.terrain!
    const { floor: _f2, ramp: _r2, rise: _s2, pit: _p2, ...restB } = b.terrain!
    expect(JSON.stringify(restA)).toBe(JSON.stringify(restB))
    expect(a.start).toEqual(b.start)
  })

  it('the lorry ride (#212), eight sections and the arena; the seed varies the details, never the route', () => {
    const mirrored = new Set<boolean>()
    const barrelSide = new Set<number>()
    for (const seed of SEEDS) {
      const m = generateMeltdown(seed)
      const t = m.terrain!
      // (The beam-in room, off the chain, comes last.)
      expect(t.sections.slice(0, (m.beam ? -1 : 0) + (m.exit ? -1 : 0) + (m.challenge ? -1 : 0) - HIDDEN_ROOMS)).toEqual(['hall', 'rail', 'rail', 'cart', 'hall', 'hall', 'lava', 'vents', 'rolling', 'hall', 'hammer', 'drop', 'lift', 'arena'])
      expect(m.w).toBeLessThanOrEqual(48)
      expect(m.h).toBeLessThanOrEqual(40)
      mirrored.add(m.start.x > m.w * CELL / 2)
      // Two hammers, the middle one gone (#177), and the hidden gallery's three (#219).
      expect(t.crushers.length).toBe(2 + 3)
      barrelSide.add(t.lanes[0]!.dz)
    }
    expect(mirrored.size).toBe(2)
    expect(barrelSide.size).toBe(2)
  })

  it('starts high on the roof and ends at a 7 × 7 arena at y = 0 behind the boss shutter', () => {
    for (const seed of SEEDS) {
      const m = generateMeltdown(seed)
      const t = m.terrain!
      expect(groundAt(m, m.start.x, m.start.z)).toBe(21)
      const arena = m.rooms.find(r => r.role === 'boss')!
      expect(t.sections[arena.id]).toBe('arena')
      expect([arena.w, arena.h]).toEqual([7, 7])
      for (let j = arena.z0; j < arena.z0 + arena.h; j++) {
        for (let i = arena.x0; i < arena.x0 + arena.w; i++) {
          const k = j * m.w + i
          expect(t.floor[k]).toBe(0)
          expect(t.ramp[k]).toBe(0)
          expect(t.pit[k]).toBe(0)
        }
      }
      const doors = m.doors.filter(d => d.boss)
      expect(doors).toHaveLength(1)
      expect(doors[0]!.to).toBe(arena.id)
      expect(t.floor[doors[0]!.j * m.w + doors[0]!.i]).toBe(0)
      expect(t.wallTop[arena.id]).toBeCloseTo(4.2)
      // Lava under the catwalks and the hammers.
      expect(t.pitKind?.filter(p => p === 'lava').length).toBeGreaterThanOrEqual(2)
    }
  })

  it('every section, checkpoint, reward, chest and the secret\'s room are reachable with the verbs', () => {
    for (const seed of SEEDS) {
      const m = generateMeltdown(seed)
      const t = m.terrain!
      const got = reach(m)
      const where = `seed ${seed}`
      for (const r of m.rooms) {
        let any = false
        for (let j = r.z0; j < r.z0 + r.h && !any; j++) for (let i = r.x0; i < r.x0 + r.w; i++) if (got.has(j * m.w + i)) { any = true; break }
        expect(any, `${where}: room ${r.id} (${t.sections[r.id]})`).toBe(true)
      }
      for (const [n, c] of t.checkpoints.entries()) {
        expect(got.has(idx(m, c.x, c.z)), `${where}: checkpoint ${n}`).toBe(true)
        for (const k of c.cells) expect(got.has(k), `${where}: checkpoint ${n} cell ${k}`).toBe(true)
        expect(groundAt(m, c.x, c.z)).toBe(c.y)
      }
      for (const [n, r] of t.rewards.entries()) {
        expect(got.has(idx(m, r.x, r.z)), `${where}: reward ${n}`).toBe(true)
        expect(groundAt(m, r.x, r.z)).toBe(r.y)
      }
      for (const [n, c] of (t.chests ?? []).entries()) {
        expect(got.has(idx(m, c.x, c.z)), `${where}: chest ${n}`).toBe(true)
        expect(groundAt(m, c.x, c.z)).toBe(c.y)
      }
      const bossDoor = m.doors.find(d => d.boss)!
      expect(got.has(bossDoor.j * m.w + bossDoor.i), `${where}: boss door`).toBe(true)
    }
  })

  it('the leap gaps are real: without the dash leap the boss is out of reach', () => {
    const m = generateMeltdown(99)
    const got = reach(m, false)
    const bossDoor = m.doors.find(d => d.boss)!
    expect(got.has(bossDoor.j * m.w + bossDoor.i)).toBe(false)
    // …and the big drop's side ledge is reachable only by a leap too (#218:
    // its prize is bolts now, the roof's climb lends the one weapon).
    const drop = m.terrain!.sections.indexOf('drop')
    const w = m.terrain!.rewards.find(r => r.room === drop && r.y === 6)!
    expect(w.kind).toBe('bolts')
    expect(got.has(idx(m, w.x, w.z))).toBe(false)
  })

  it('the objective trail finds the way from the pad to the boss shutter', () => {
    for (const seed of SEEDS) {
      const m = generateMeltdown(seed)
      const nav = createNav(m)
      const d = m.doors.find(x => x.boss)!
      const path = findPath(nav, m.start.x, m.start.z, cellCenter(d.i), cellCenter(d.j), 6000, 0, true)
      expect(path, `seed ${seed}`).not.toBeNull()
      // It never needs the secret: the alcove is shut to paths.
      const cells = new Set(m.terrain!.secrets!.flatMap(x => x.cells))
      expect(path!.some(([x, z]) => cells.has(idx(m, x, z)))).toBe(false)
    }
  })

  it('a checkpoint starts every section; the checkpoints run in route order, downhill', () => {
    for (const seed of SEEDS.slice(0, 16)) {
      const m = generateMeltdown(seed)
      const t = m.terrain!
      for (const r of m.rooms) {
        // (The challenge room is off the route: a fall there has nowhere to go.)
        // (The ride's two hills share the depot's checkpoint: a fall on the lorry goes back to it.)
        // (The hidden run's rooms come after it: no checkpoint there, a fall comes back to the hammer room's.)
        if (t.sections[r.id] === 'arena' || t.sections[r.id] === 'rail' || r.role === 'challenge' || r.id > m.challenge!.room) continue
        expect(t.checkpoints.some(c => c.room === r.id), `room ${r.id}`).toBe(true)
      }
      // (The beam-in room's checkpoint leads the list; it is off the chain.)
      for (let n = m.beam ? 2 : 1; n < t.checkpoints.length; n++) {
        expect(t.checkpoints[n]!.room).toBeGreaterThanOrEqual(t.checkpoints[n - 1]!.room)
        expect(t.checkpoints[n]!.y).toBeLessThanOrEqual(t.checkpoints[n - 1]!.y)
      }
    }
  })

  it('chests, reward ledges (one borrowed weapon), machines and a secret with a prize', () => {
    for (const seed of SEEDS.slice(0, 16)) {
      const m = generateMeltdown(seed)
      const t = m.terrain!
      expect(t.chests!.length).toBeGreaterThanOrEqual(2)
      // #218: ONE borrowed weapon in the whole level — the roof climb's capsule.
      // A second was never taken: nobody had spent the first one's charges.
      const weapons = t.rewards.filter(r => r.kind === 'weapon')
      expect(weapons).toHaveLength(1)
      expect((t.climbs ?? []).some(c => c.reward === 'weapon' && c.top.i === Math.floor(weapons[0]!.x / CELL) && c.top.j === Math.floor(weapons[0]!.z / CELL))).toBe(true)
      expect(t.rewards.length).toBeGreaterThanOrEqual(4)
      expect(t.foes.length).toBeGreaterThanOrEqual(15)
      for (const f of t.foes) {
        expect(standable(m, idx(m, f.x, f.z))).toBe(true)
        expect(groundAt(m, f.x, f.z)).toBe(f.y)
        expect(f.x).toBeGreaterThanOrEqual(f.leash[0])
        expect(f.x).toBeLessThanOrEqual(f.leash[2])
      }
      const doorCells = new Set(m.doors.map(d => d.j * m.w + d.i))
      for (const c of t.chests!) expect(doorCells.has(idx(m, c.x, c.z))).toBe(false)
      // The yard's lamps (#212) and the colour puzzle on the lift floor.
      expect(t.secrets).toHaveLength(2)
      for (const s of t.secrets!) {
      expect(['tank', 'power']).toContain(s.prize)
      // Off the route: in a room of its own cells at that room's floor, and
      // the floor in front of its false wall is one Flux reaches.
      const got = reach(m)
      for (const k of s.cells) {
        expect(m.room[k]).toBe(s.room)
        expect(t.floor[k]).toBe(s.prizeAt.y)
        expect(got.has(k)).toBe(false)
      }
      const face = s.door
      const front = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .map(([di, dj]) => (face.j + dj!) * m.w + face.i + di!)
        .find(k => m.room[k] === s.room && !s.cells.includes(k))!
      expect(got.has(front)).toBe(true)
      expect(t.floor[front]).toBe(s.prizeAt.y)
      for (const b of s.buttons) expect(got.has(idx(m, b.x + b.nx * 0.5, b.z + b.nz * 0.5))).toBe(true)
      expect(s.target.some(v => v === 1)).toBe(true)
      }
    }
  })

  it('the furnace floor between the barrels and the hammers holds an elite Guardroid, a Gear Roller and a Rotor Drone (#177)', () => {
    for (const seed of SEEDS) {
      const t = generateMeltdown(seed).terrain!
      const room = t.sections.indexOf('rolling') + 1
      expect(t.sections[room]).toBe('hall')
      expect(t.sections[room + 1]).toBe('hammer')
      const foes = t.foes.filter(f => f.room === room)
      expect(foes.find(f => f.kind === 'brute')?.elite).toBe(true)
      expect(foes.some(f => f.kind === 'roller')).toBe(true)
      expect(foes.some(f => f.kind === 'heli' && f.role === 'flyer')).toBe(true)
    }
  })

  it('the furnace floor has a wall-kick tower with one silver chest on its ledge, once per save (#218)', () => {
    for (const seed of SEEDS) {
      for (const m of [generateMeltdown(seed), mirrorX(generateMeltdown(seed))]) {
        const t = m.terrain!
        const room = t.sections.indexOf('rolling') + 1
        const climbs = (t.climbs ?? []).filter(c => c.room === room)
        expect(climbs, `seed ${seed}`).toHaveLength(1)
        expect(climbs[0]!.reward).toBe('chest')
        const chests = (t.chests ?? []).filter(c => m.room[Math.floor(c.z / CELL) * m.w + Math.floor(c.x / CELL)] === room)
        expect(chests, `seed ${seed}`).toHaveLength(1)
        expect(chests[0]!.ledge).toBe(true)
        expect(chests[0]!.loot!.rarity).toBe('standard')
        expect(chests[0]!.loot!.key).toBe('blaze.climb2')
        // The elite Guardroid's room, still.
        expect(t.foes.find(f => f.room === room && f.kind === 'brute')?.elite).toBe(true)
      }
    }
  })

  it('the hammer room has no mortar and a walk round the hammers, held by a crate golem (#168)', () => {
    for (const seed of SEEDS) {
      const m = generateMeltdown(seed)
      const t = m.terrain!
      const room = t.sections.indexOf('hammer')
      const r = m.rooms[room]!
      const foes = t.foes.filter(f => f.room === room)
      expect(foes.some(f => f.role === 'turret' || f.kind === 'turret')).toBe(false)
      const golems = foes.filter(f => f.kind === 'golem')
      expect(golems).toHaveLength(1)
      const g = idx(m, golems[0]!.x, golems[0]!.z)
      // Walk the room, never under a hammer and never a leap: from the entry
      // checkpoint to the far platform. The south walk is a raised platform
      // (#219): up it by the wall-kick off the entry platform's south end,
      // down it by a drop (a step down is free, a step up is not).
      const hammers = new Set(t.crushers.map(c => c.j * m.w + c.i))
      const cp = t.checkpoints.find(c => c.room === room)!
      const kicks = t.ladders.filter(l => l.kick && m.room[l.j * m.w + l.i] === room && l.y1 - l.y0 < 2)
      expect(kicks, `seed ${seed}: the raised walk's one kick`).toHaveLength(1)
      const hop = new Map<number, number>([[kicks[0]!.j * m.w + kicks[0]!.i, (kicks[0]!.j + kicks[0]!.dj) * m.w + kicks[0]!.i + kicks[0]!.di]])
      const flood = (block: Set<number>): Set<number> => {
        const seen = new Set<number>()
        const stack = [idx(m, cp.x, cp.z)]
        while (stack.length) {
          const k = stack.pop()!
          if (seen.has(k) || block.has(k)) continue
          seen.add(k)
          const up = hop.get(k)
          if (up !== undefined) stack.push(up)
          const i = k % m.w
          const j = (k - i) / m.w
          for (const [di, dj] of DIRS) {
            const ni = i + di
            const nj = j + dj
            if (ni < r.x0 || ni >= r.x0 + r.w || nj < r.z0 || nj >= r.z0 + r.h) continue
            const nk = nj * m.w + ni
            if (standable(m, nk) && t.floor[nk]! <= t.floor[k]! + STEP_UP) stack.push(nk)
          }
        }
        return seen
      }
      // The far platform: the room's cells on the side of the exit corridor.
      const farX = r.x0 + (cp.x > (r.x0 + r.w / 2) * CELL ? 0 : r.w - 1)
      const far = (s: Set<number>) => [...s].some(k => k % m.w === farX)
      expect(far(flood(hammers)), `seed ${seed}: a way round the hammers`).toBe(true)
      // …and the golem stands in it: without its cell, no way round.
      expect(far(flood(new Set([...hammers, g]))), `seed ${seed}: the golem blocks it`).toBe(false)
    }
  })

  it('the hammer room chest is the prize of the dangerous way: no walk joins it to the south walk (#200)', () => {
    for (const seed of SEEDS) {
      const m = generateMeltdown(seed)
      const t = m.terrain!
      const room = t.sections.indexOf('hammer')
      const r = m.rooms[room]!
      const chest = (t.chests ?? []).find(c => c.room === room)
      expect(chest, `seed ${seed}: a chest in the hammer room`).toBeDefined()
      const ck = idx(m, chest!.x, chest!.z)
      const golem = t.foes.find(f => f.room === room && f.kind === 'golem')!
      const cp = t.checkpoints.find(c => c.room === room)!
      const hammers = new Set(t.crushers.map(c => c.j * m.w + c.i))
      const flood = (block: Set<number>): Set<number> => {
        const seen = new Set<number>()
        const stack = [idx(m, cp.x, cp.z)]
        while (stack.length) {
          const k = stack.pop()!
          if (seen.has(k) || block.has(k)) continue
          seen.add(k)
          const i = k % m.w
          const j = (k - i) / m.w
          for (const [di, dj] of DIRS) {
            const ni = i + di
            const nj = j + dj
            if (ni < r.x0 || ni >= r.x0 + r.w || nj < r.z0 || nj >= r.z0 + r.h) continue
            const nk = nj * m.w + ni
            if (standable(m, nk) && t.floor[nk] === t.floor[k]) stack.push(nk)
          }
        }
        return seen
      }
      // Along the hammer walkway it is reached…
      expect(flood(new Set()).has(ck), `seed ${seed}: the walkway reaches it`).toBe(true)
      // …but the south walk (the hammers shut out) never gets there.
      expect(flood(hammers).has(ck), `seed ${seed}: the south walk does not`).toBe(false)
      // The ledge holds the capsule too, on the same level.
      const cap = t.rewards.find(rw => rw.room === room && rw.kind === 'hp')!
      expect(flood(new Set()).has(idx(m, cap.x, cap.z))).toBe(true)
      expect(golem).toBeDefined()
    }
  })

  it('its props agree with their floors: vents on walls, barrels on flat steps, hammers on the walkway', () => {
    for (const seed of SEEDS.slice(0, 16)) {
      const m = generateMeltdown(seed)
      const t = m.terrain!
      expect(t.vents!.length).toBeGreaterThanOrEqual(5)
      for (const v of t.vents!) {
        const k = v.j * m.w + v.i
        expect(standable(m, k)).toBe(true)
        expect(v.kind).toBe('fire')
        if (v.dx || v.dz) {
          // A wall behind the nozzle, the mouth over the floor.
          expect(m.cell[(v.j - v.dz) * m.w + v.i - v.dx]).toBe(Cell.Void)
          expect(v.y).toBeGreaterThan(t.floor[k]!)
        } else {
          expect(v.y).toBe(t.floor[k])
        }
        expect(v.period).toBeGreaterThan(VENT_WARN + v.on + 0.5)
      }
      for (const ln of t.lanes) {
        const y0 = groundAt(m, ln.x, ln.z)
        for (let s = 0; s <= ln.len + 0.5; s += 0.5) expect(groundAt(m, ln.x + ln.dx * s, ln.z + ln.dz * s)).toBe(y0)
      }
      for (const c of t.crushers) {
        const k = c.j * m.w + c.i
        expect(t.pit[k]).toBe(0)
        expect(t.floor[k]).toBe(c.y)
      }
      for (const lf of t.lifts) {
        expect(besideStop(m, lf.ax, lf.ay, lf.az).length).toBeGreaterThan(0)
        expect(besideStop(m, lf.bx, lf.by, lf.bz).length).toBeGreaterThan(0)
      }
    }
  })

  it('the vent walkway always has a cold cell in every column', () => {
    for (const seed of SEEDS.slice(0, 16)) {
      const m = generateMeltdown(seed)
      const t = m.terrain!
      const vents = t.vents!
      const room = m.rooms[vents[0]!.room]!
      const period = Math.max(...vents.map(v => v.period))
      for (let time = 0; time < period * 2; time += 0.05) {
        const burning = vents.filter(v => ventStage(v, time) === 'burn')
        for (let i = room.x0; i < room.x0 + room.w; i++) {
          let cold = false
          for (let j = room.z0; j < room.z0 + room.h && !cold; j++) {
            const y = t.floor[j * m.w + i]!
            cold = !burning.some(v => inJet(v, cellCenter(i), y, cellCenter(j)))
          }
          expect(cold, `seed ${seed}, t ${time.toFixed(2)}, column ${i}`).toBe(true)
        }
      }
    }
  })

  it('the blaze stage builds its vents and Atlas\'s seven tips, each said once at its spot', () => {
    const m = generateMeltdown(7)
    const host = hostFor(m)
    // The secrets' feature opens walls through the run: a stand-in will do.
    const run = { openSecret: () => {}, secretOpen: () => false }
    const feats = buildStageFeatures(host, m.terrain!, run)
    expect(feats[0]).toBeInstanceOf(VentFeature)
    // Vents, Atlas's tips, the secret rooms' puzzles, the catwalk's
    // crumbling slabs, the lorry and its drones (#212, last: older saves
    // keep their slots).
    // …and the hammer gallery's levers (#219, after them all).
    // …then the blue drone over the hidden path's tower.
    expect(feats).toHaveLength(8)
    // A Tower Run in the same sector builds neither: only its secret and its
    // crumbling path.
    expect(buildStageFeatures(host, generateClimb(7).terrain!, run)).toHaveLength(2)
    const said: AtlasLine[] = []
    const cues = meltdownCues(hostFor(m, { said }), m.terrain!)
    const t = m.terrain!
    const spots = [...t.checkpoints.map(c => [c.x, c.y, c.z]), ...(t.links ?? []).map(l => [cellCenter(l.from[0]), t.floor[l.from[1] * m.w + l.from[0]]!, cellCenter(l.from[1])]),
      // The lorry's crest (#212): its highest point.
      ...(t.rails ?? []).map(r => { const q = r.points.reduce((u, v) => (v.y > u.y ? v : u)); return [q.x, q.y, q.z] })]
    for (const [x, y, z] of spots) cues.update(DT, 0, body(x!, z!, y!), true)
    for (const [x, y, z] of spots) cues.update(DT, 0, body(x!, z!, y!), true)
    expect(new Set(said)).toEqual(new Set(['hint.blaze.lava', 'hint.blaze.leap', 'hint.blaze.vents', 'hint.blaze.barrels', 'hint.blaze.hammers', 'hint.blaze.crest', 'hint.blaze.guard']))
    expect(said).toHaveLength(7)
    expect(cues.save!()).toEqual([1, 1, 1, 1, 1, 1, 1])
  })

  it('runs under ClimbRun: the features ride in its save', () => {
    const m = generateMeltdown(11)
    const run = new ClimbRun(hostFor(m), 3)
    // Vents, Atlas's tips, the secret rooms' puzzles, the crumbling slabs, the lorry and its drones.
    expect(run.features).toHaveLength(8)
    const p = body(m.start.x, m.start.z, 21)
    for (let n = 0; n < 30; n++) run.update(DT, n * DT, p, true)
    expect(run.save().feat).toHaveLength(8)
  })
})

describe('the lorry ride (#212)', () => {
  it('opens the level: a depot, two hills, a yard and a hard-hat room, then the roof', () => {
    for (const seed of SEEDS) {
      const m = generateMeltdown(seed)
      const t = m.terrain!
      expect(t.sections.slice(0, 7)).toEqual(['hall', 'rail', 'rail', 'cart', 'hall', 'hall', 'lava'])
      // Flux beams in beside the depot, level with it and with the roof.
      expect(m.beam).toBeTruthy()
      expect(m.rooms[m.beam!.room]!.role).toBe('start')
      expect(groundAt(m, m.start.x, m.start.z)).toBe(21)
      expect(m.doors.find(d => d.id === m.beam!.door)!.to).toBe(0)
      // The chain runs depot → hills → yard → hard hat → the roof (the sky shoot's room).
      for (let n = 0; n < 5; n++) expect(m.doors.some(d => d.from === n && d.to === n + 1), `seed ${seed}: door ${n}`).toBe(true)
      expect(m.skyShoot!.room).toBe(5)
      expect(m.rooms[5]!.parent).toBe(4)
    }
  })

  it('the lorry runs from the depot slot to the yard slot, up a 9 m hill and down the next, on ground laid under its rail', () => {
    for (const seed of SEEDS) {
      const m = generateMeltdown(seed)
      const t = m.terrain!
      const rail = t.rails![0]!
      const first = rail.points[0]!
      const last = rail.points[rail.points.length - 1]!
      expect(m.room[idx(m, first.x, first.z)]).toBe(0)
      expect([Math.floor(first.x / CELL), Math.floor(first.z / CELL)]).toEqual([rail.boardAt.i, rail.boardAt.j])
      expect(t.sections[m.room[rail.exitAt.j * m.w + rail.exitAt.i]!]).toBe('cart')
      expect([Math.floor(last.x / CELL), Math.floor(last.z / CELL)]).toEqual([rail.exitAt.i, rail.exitAt.j])
      // The depot's level, the crest 9 m over it, the yard's level.
      expect(first.y).toBe(21)
      expect(last.y).toBe(21)
      expect(Math.max(...rail.points.map(q => q.y))).toBeCloseTo(30, 6)
      // Up, then down: never a dip between the feet of the two hills.
      const top = rail.points.findIndex(q => q.y > 29.999)
      for (let n = 1; n <= top; n++) expect(rail.points[n]!.y).toBeGreaterThanOrEqual(rail.points[n - 1]!.y - 1e-9)
      // The rail rides its hill: where there is ground under it, it is within a step of it.
      let over = 0
      for (const q of rail.points) {
        const g = groundAt(m, q.x, q.z)
        if (g === -Infinity) continue
        over++
        expect(Math.abs(g - q.y), `seed ${seed}: at (${q.x.toFixed(1)}, ${q.z.toFixed(1)})`).toBeLessThan(0.4)
      }
      expect(over).toBeGreaterThan(rail.points.length * 0.9)
      // Every point is over a floor (a room or a corridor), never the void.
      for (const q of rail.points) expect(m.cell[idx(m, q.x, q.z)], `seed ${seed}`).not.toBe(Cell.Void)
      expect(rail.speed).toBeGreaterThan(6)
      expect(rail.speed).toBeLessThan(8)
    }
  })

  it('rotor drones and mortar cannons on the hills, one Guardroid holding the yard, one hard hat in the last room', () => {
    for (const seed of SEEDS) {
      const m = generateMeltdown(seed)
      const t = m.terrain!
      expect((t.waves ?? []).map(w => [w.room, w.kind, w.trigger])).toEqual([[1, 'heli', 'rail'], [2, 'heli', 'rail']])
      const mortars = t.foes.filter(f => f.role === 'turret' && f.room <= 2)
      expect(mortars.length).toBeGreaterThanOrEqual(3)
      for (const f of mortars) expect(Math.abs(groundAt(m, f.x, f.z) - f.y)).toBeLessThan(1e-6)
      // The yard: exactly one machine, a plain Guardroid; the way on is shut until it is down.
      const yard = t.foes.filter(f => f.room === 3)
      expect(yard.map(f => f.kind)).toEqual(['brute'])
      expect(yard[0]!.elite).toBeFalsy()
      expect(t.guards).toContain(3)
      const hat = t.foes.filter(f => f.room === 4)
      expect(hat.map(f => f.kind)).toEqual(['hardhat'])
    }
  })

  it('both hills hold all their drones before the lorry is inside, and they stay ahead of it', () => {
    for (const seed of SEEDS.slice(0, 8)) {
      const m = generateMeltdown(seed)
      const added: Enemy[] = []
      const host = { ...hostFor(m), addEnemy: (e: Enemy) => { added.push(e) } }
      host.level = { ...host.level, owner: new Int16Array(m.w * m.h) }
      const rail = new RailFeature(host, m.terrain!.rails![0]!)
      const waves = new WaveFeature(host, m.terrain!.waves!, rail)
      const p = body(cellCenter(rail.def.boardAt.i), cellCenter(rail.def.boardAt.j), 21)
      const out: [number, number] = [0, 0]
      const seen = new Map<number, { there: number; ahead: number; inside: number }>()
      for (let n = 0; n < 60 * 40 && rail.state !== 'done'; n++) {
        rail.update(DT, n * DT, p, true)
        if (rail.carry(p, out, DT)) { p.x = out[0]; p.z = out[1] }
        waves.update(DT, n * DT, p, true)
        const room = m.room[idx(m, rail.x, rail.z)]!
        if (room !== 1 && room !== 2) continue
        const got = seen.get(room)
        if (got) { got.inside += DT; continue }
        // The first frame inside: who is there, and how many are still in front.
        const mine = added.filter(e => e.room === room && e.state !== 'dead')
        const ahead = mine.filter(e => (e.x - rail.x) * rail.dirX + (e.z - rail.z) * rail.dirZ > 6)
        seen.set(room, { there: mine.length, ahead: ahead.length, inside: 0 })
      }
      expect(rail.state, `seed ${seed}`).toBe('done')
      for (const room of [1, 2]) {
        const got = seen.get(room)!
        expect(got.there, `seed ${seed} room ${room}`).toBe(4)
        expect(got.ahead, `seed ${seed} room ${room}`).toBe(4)
        // A few seconds to shoot them in.
        expect(got.inside).toBeGreaterThan(4)
      }
      // Once only: nothing more beams in over the ride.
      expect(added).toHaveLength(8)
      expect(waves.sent).toBe(4)
    }
  })

  it('a simple wall puzzle in the yard hides an alcove; the lamps ask for a pattern the wall does not start on', () => {
    for (const seed of SEEDS) {
      const m = generateMeltdown(seed)
      const s = m.terrain!.secrets!.find(x => x.room === 3)!
      expect(s.kind).toBe('lights')
      expect(s.buttons).toHaveLength(3)
      expect(s.target.some(v => v === 1)).toBe(true)
      expect(s.cells.length).toBeGreaterThan(0)
    }
  })

  it('a fall on the lorry puts Flux back at the depot: the depot holds the ride checkpoint, the yard has its own', () => {
    for (const seed of SEEDS.slice(0, 16)) {
      const m = generateMeltdown(seed)
      const t = m.terrain!
      const rail = t.rails![0]!
      const depot = t.checkpoints.find(c => c.room === 0 && c.cells.includes(rail.boardAt.j * m.w + rail.boardAt.i))
      expect(depot, `seed ${seed}`).toBeTruthy()
      const yard = t.checkpoints.find(c => c.room === 3)!
      expect(yard.cells).toContain(rail.exitAt.j * m.w + rail.exitAt.i)
    }
  })
})

describe('flame vents', () => {
  /** A 6 × 3 room at y = 0: a wall vent at (2, 0) jetting +Z across its own
   *  cell from the north wall, and a floor vent at (4, 1). */
  const ventMap = (): { map: MapData; wall: VentSpec; floor: VentSpec } => {
    const b = new Builder(6, 3)
    b.addRoom(0, 0, 6, 3, 'start', 'vents', 0)
    const wall: VentSpec = { i: 2, j: 0, dx: 0, dz: 1, y: 1, period: 3, phase: 0, on: 1, room: 0, kind: 'fire' }
    const floor: VentSpec = { i: 4, j: 1, dx: 0, dz: 0, y: 0, period: 3, phase: 1.5, on: 1, room: 0, kind: 'fire' }
    b.vents.push(wall, floor)
    return { map: finish(b, { x: cellCenter(0), z: cellCenter(1), yaw: YAW_PX }, 1), wall, floor }
  }

  const run = (at: [number, number, number], seconds: number) => {
    const { map } = ventMap()
    const hits: number[] = []
    const rings: number[] = []
    const f = new VentFeature(hostFor(map, { hits, rings }), map.terrain!, 'fire', FIRE_STYLE)
    const p = body(at[0], at[2], at[1])
    const hitTimes: number[] = []
    for (let n = 0; n * DT < seconds; n++) {
      const before = hits.length
      f.update(DT, n * DT, p, true)
      if (hits.length > before) hitTimes.push(n * DT)
    }
    return { hits, rings, hitTimes }
  }

  it('the jet\'s shape: a wall jet across its cell at its height, a floor column over its grate', () => {
    const { wall, floor } = ventMap()
    expect(inJet(wall, cellCenter(2), 0, cellCenter(0))).toBe(true)
    expect(inJet(wall, cellCenter(2), 0, cellCenter(1))).toBe(false)
    expect(inJet(wall, cellCenter(3), 0, cellCenter(0))).toBe(false)
    expect(inJet(wall, cellCenter(2), 3, cellCenter(0))).toBe(false)
    expect(inJet(floor, cellCenter(4), 0, cellCenter(1))).toBe(true)
    expect(inJet(floor, cellCenter(4) + 1.6, 0, cellCenter(1))).toBe(false)
    expect(inJet(floor, cellCenter(4), 3.5, cellCenter(1))).toBe(false)
    expect(ventStage(wall, 0.1)).toBe('warn')
    expect(ventStage(wall, VENT_WARN + 0.5)).toBe('burn')
    expect(ventStage(wall, VENT_WARN + 1.2)).toBe('idle')
  })

  it('telegraphs first, then hurts whoever stands in the jet once a burst, not blockable', () => {
    const { hits, rings, hitTimes } = run([cellCenter(2), 0, cellCenter(0)], 6.5)
    // Two bursts in 6.5 s (at 0.8 and 3.8), one hit each, never in the warning.
    expect(hits).toEqual([15, 15])
    for (const t of hitTimes) expect(t % 3).toBeGreaterThanOrEqual(VENT_WARN)
    expect(hitTimes[0]!).toBeLessThan(VENT_WARN + 0.2)
    // The rings went down before the hits: both vents, each cycle.
    expect(rings.length).toBeGreaterThanOrEqual(3)
  })

  it('the cell beside the jet, and the floor a storey above, stay cold', () => {
    expect(run([cellCenter(2), 0, cellCenter(1)], 6.5).hits).toEqual([])
    expect(run([cellCenter(3), 0, cellCenter(0)], 6.5).hits).toEqual([])
    expect(run([cellCenter(2), 3, cellCenter(0)], 6.5).hits).toEqual([])
  })

  it('the floor column burns on its own beat', () => {
    const { hitTimes } = run([cellCenter(4), 0, cellCenter(1)], 6.5)
    // Its phase is half a period on: at t = 0 it is mid-burst (a hit at
    // once), and its next bursts start at 3 − 1.5 + 0.8 = 2.3 and 5.3.
    expect(hitTimes).toHaveLength(3)
    expect(hitTimes[0]).toBe(0)
    expect(hitTimes[1]!).toBeGreaterThanOrEqual(1.5 + VENT_WARN - 1e-9)
    expect(hitTimes[1]!).toBeLessThan(1.5 + VENT_WARN + 0.2)
  })

  it('a feature drives only its own kind', () => {
    const { map } = ventMap()
    map.terrain!.vents![1]!.kind = 'frost'
    const hits: number[] = []
    const f = new VentFeature(hostFor(map, { hits }), map.terrain!, 'fire', FIRE_STYLE)
    const p = body(cellCenter(4), cellCenter(1), 0)
    for (let n = 0; n * DT < 6; n++) f.update(DT, n * DT, p, true)
    expect(hits).toEqual([])
  })
})

// ─── The hidden run (#219) ───────────────────────────────────────────────────

describe('the hidden run (#219)', () => {
  const room = (m: MapData, section: string, nth = 0) => m.terrain!.sections.map((x, id) => (x === section ? id : -1)).filter(id => id >= 0)[nth]!
  const hidden = (m: MapData) => {
    const ids = m.terrain!.sections.map((_, id) => id).filter(id => id > m.challenge!.room)
    expect(ids).toHaveLength(HIDDEN_ROOMS)
    // The landing first, then the run proper.
    return ids.slice(1) as [number, number, number, number]
  }
  const landing = (m: MapData) => m.challenge!.room + 1
  const hands = (seed: number) => [generateMeltdown(seed), mirrorX(generateMeltdown(seed))]

  it('four rooms off the route after the challenge room: a swarm of twenty, a platforming shelf, a hammer gallery, a ledge', () => {
    for (const seed of SEEDS.slice(0, 12)) {
      for (const m of hands(seed)) {
        const t = m.terrain!
        const [h1, h2, h3, ledge] = hidden(m)
        expect([t.sections[h1], t.sections[h2], t.sections[h3], t.sections[ledge]]).toEqual(['vents', 'lava', 'hammer', 'hall'])
        expect(t.pitKind![h1]).toBe('lava')
        // Twenty small machines: a dozen Ember Sprites and eight red Rotor Drones, every one weak.
        const foes = t.foes.filter(f => f.room === h1)
        expect(foes).toHaveLength(20)
        expect(foes.filter(f => f.kind === 'ember' && f.role === 'ground')).toHaveLength(12)
        expect(foes.filter(f => f.kind === 'heli' && f.role === 'flyer')).toHaveLength(8)
        expect(foes.every(f => f.weak === true && !f.elite)).toBe(true)
        for (const f of foes) { if (f.role === 'ground') { expect(standable(m, idx(m, f.x, f.z))).toBe(true); expect(groundAt(m, f.x, f.z)).toBe(f.y) } }
        // Fire hoses (wall jets) and traps (floor columns) over lava cliffs.
        const vents = (t.vents ?? []).filter(v => v.room === h1)
        expect(vents.some(v => v.dx !== 0 || v.dz !== 0)).toBe(true)
        expect(vents.some(v => v.dx === 0 && v.dz === 0)).toBe(true)
        expect(vents.every(v => v.kind === 'fire')).toBe(true)
        expect(Array.from({ length: m.w * m.h }, (_, k) => k).filter(k => m.room[k] === h1 && t.pit[k]).length).toBeGreaterThanOrEqual(5)
        // The way on stays shut until they are all down.
        expect(t.guards).toContain(h1)
        expect(m.doors.some(d => d.from === h1 && !d.boss)).toBe(true)
        // Nothing but the gallery's own hammers and levers.
        expect(t.crushers.filter(c => c.room === h3)).toHaveLength(3)
        expect((t.levers ?? []).filter(l => l.room === h3)).toHaveLength(2)
        expect(t.levers).toHaveLength(2)
        // The rooms' foes of the rest of the level are untouched: still no weak one anywhere else.
        expect(t.foes.filter(f => f.weak).length).toBe(20)
      }
    }
  })

  it('only a climber gets there: the towers and the leap are the way, and every room is reached with them', () => {
    for (const seed of SEEDS.slice(0, 12)) {
      for (const m of hands(seed)) {
        const t = m.terrain!
        const [h1, h2, h3, h4] = hidden(m)
        const has = (got: Set<number>, r: number) => { const R = m.rooms[r]!; for (let j = R.z0; j < R.z0 + R.h; j++) for (let i = R.x0; i < R.x0 + R.w; i++) if (got.has(j * m.w + i)) return true; return false }
        // Without the wall-kicks: none of the three rooms is ever reached.
        const walk = reach(m, true, false)
        for (const r of [h1, h2, h3, h4]) expect(has(walk, r), `seed ${seed}: room ${r} without kicks`).toBe(false)
        // With them: all three, and the ledge over the landing too.
        const all = reach(m)
        for (const r of [h1, h2, h3, h4]) expect(has(all, r), `seed ${seed}: room ${r}`).toBe(true)
        // The exit platform of the shelf room is no walk and no leap from its entry: only the shelf (kick, leap, drop).
        const exit = t.rewards.find(r => r.room === h3 && r.kind === 'hp')!
        expect(all.has(idx(m, exit.x, exit.z))).toBe(true)
        const noLeap = reach(m, false)
        expect(has(noLeap, h3), `seed ${seed}: the gallery needs the leap`).toBe(false)
        // Three kicks in all in the hammer room and the shelf room, beside the plan's two.
        expect(t.climbs!.filter(c => c.extra)).toHaveLength(3)
        expect(t.climbs!.filter(c => c.extra).map(c => c.tier).sort()).toEqual([0, 1, 1])
        // The plan's own come first: the practice wall stays the first climb.
        expect(t.climbs![0]!.extra).toBeFalsy()
      }
    }
  })

  it('the way on ends on a ledge a storey over its landing room: the drop is the way on, no walk back up', () => {
    for (const seed of SEEDS.slice(0, 12)) {
      for (const m of hands(seed)) {
        const t = m.terrain!
        const lr = landing(m)
        const cr = m.rooms[lr]!
        const [, , h3, h4] = hidden(m)
        // The ledge's cell that opens onto the room: its own room's, one storey up.
        let found = 0
        for (let j = cr.z0; j < cr.z0 + cr.h; j++) {
          for (let i = cr.x0 - 1; i <= cr.x0 + cr.w; i++) {
            const k = j * m.w + i
            if (m.room[k] !== h4) continue
            for (const [di, dj] of DIRS) {
              const nk = (j + dj) * m.w + i + di
              if (m.room[nk] !== lr) continue
              found++
              expect(t.floor[k]! - t.floor[nk]!, `seed ${seed}: the ledge`).toBe(3)
              // Down is a step, up is no walk.
              expect(edgeHeight(m, i + di, j + dj, -di, -dj) - edgeHeight(m, i, j, di, dj)).toBeLessThanOrEqual(STEP_UP)
              expect(edgeHeight(m, i, j, di, dj) - edgeHeight(m, i + di, j + dj, -di, -dj)).toBeGreaterThan(STEP_UP)
              // …and the platform behind it is the gallery's.
              // …and behind it the doorway from the gallery.
              expect(m.cell[(j - dj) * m.w + i - di]).toBe(Cell.Corridor)
              expect(m.doors.some(d => d.from === h3 && d.to === h4)).toBe(true)
            }
          }
        }
        expect(found, `seed ${seed}`).toBe(1)
        // The landing has one door, off the big drop's ledge (a plain one).
        const big = t.sections.indexOf('drop')
        expect(m.doors.filter(d => d.to === lr)).toEqual([expect.objectContaining({ from: big, boss: false })])
        expect(m.doors.filter(d => d.to === lr)[0]!.challenge).toBeFalsy()
        // The challenge room keeps its one door, off the vent walkway, near the start.
        expect(m.doors.filter(d => d.to === m.challenge!.room)).toHaveLength(1)
        expect(m.doors[m.challenge!.door]!.challenge).toBe(true)
        expect(t.sections[m.doors[m.challenge!.door]!.from]).toBe('vents')
      }
    }
  })

  it('the tower is marked and can be kicked up from the way in or from its side', () => {
    for (const seed of SEEDS.slice(0, 12)) {
      for (const m of hands(seed)) {
        const t = m.terrain!
        const ham = t.sections.indexOf('hammer')
        const a = t.climbs!.find(c => c.extra && c.room === ham && c.tier === 1)!
        const kicks = a.ladders.map(n => t.ladders[n]!)
        expect(kicks).toHaveLength(2)
        for (const L of kicks) {
          expect(L.kick).toBe(true)
          expect(L.y1 - L.y0).toBe(3)
          // Both land on the tower.
          expect(a.cells).toContain((L.j + L.dj) * m.w + L.i + L.di)
        }
        // Two faces: one looking north (at the way in), one looking along x.
        expect(kicks.map(L => `${Math.abs(L.di)},${L.dj}`).sort()).toEqual(['0,1', '1,0'])
        // The hint on top: a repair and a weapon capsule, a drone over them.
        const top = t.rewards.filter(r => r.room === ham && r.y === a.top.y)
        expect(top.map(r => r.kind).sort()).toEqual(['bolts', 'hp', 'we'])
        for (const r of top) expect(a.cells).toContain(idx(m, r.x, r.z))
        const drones = (t.dummyDrones ?? []).filter(d => d.room === ham)
        expect(drones).toHaveLength(1)
        expect(a.cells).toContain(idx(m, drones[0]!.x, drones[0]!.z))
      }
    }
  })

  it('the golem walk is a raised platform: the way up a wall-kick, the way down a drop', () => {
    for (const seed of SEEDS.slice(0, 12)) {
      for (const m of hands(seed)) {
        const t = m.terrain!
        const ham = t.sections.indexOf('hammer')
        const golem = t.foes.find(f => f.room === ham && f.kind === 'golem')!
        expect(golem.y).toBe(9 + 1.5)
        const a = t.climbs!.find(c => c.extra && c.room === ham && c.tier === 0)!
        const L = t.ladders[a.ladders[0]!]!
        expect(L.kick).toBe(true)
        expect(L.y1 - L.y0).toBe(1.5)
        expect(t.floor[(L.j + L.dj) * m.w + L.i + L.di]).toBe(10.5)
      }
    }
  })

  it('the gallery\'s levers hold its hammers up, then the cycle starts again at a warning', () => {
    const m = generateMeltdown(5)
    const t = m.terrain!
    const [, , h3] = hidden(m)
    const run = new ClimbRun(hostFor(m), 3)
    const hammers = (run as unknown as { crushers: Array<{ def: { room: number }; head: number; held: boolean; warned: number; slab: { active: boolean } }> }).crushers.filter(c => c.def.room === h3)
    expect(hammers).toHaveLength(3)
    const lever = run.features.find((f): f is LeverFeature => f instanceof LeverFeature)!
    expect(lever.levers).toHaveLength(2)
    const p = body(m.start.x, m.start.z, 21)
    // A shot at the first lever, from the room side of its wall.
    const l = lever.levers[0]!
    const shot = { px: l.x + l.nx * 1.5, py: l.y, pz: l.z + l.nz * 1.5, x: l.x + l.nx * 0.1, y: l.y, z: l.z + l.nz * 0.1, radius: 0.1 } as never
    run.update(DT, 10, p, true)
    expect(run.crushersHeld(h3, 10)).toBe(false)
    expect(lever.shot(shot)).toBe(true)
    run.update(DT, 10.1, p, true)
    expect(run.crushersHeld(h3, 10.1)).toBe(true)
    for (const h of hammers) { expect(h.held).toBe(true); expect(h.slab.active).toBe(false) }
    // The hold is the lever's (4.5 s): held at 14, let go at 15.
    run.update(DT, 14, p, true)
    for (const h of hammers) expect(h.held).toBe(true)
    run.update(DT, 15, p, true)
    for (const h of hammers) { expect(h.held).toBe(false); expect(h.warned).toBeGreaterThanOrEqual(0) }
    expect(t.levers![0]!.hold).toBe(4.5)
    // A shot from behind the wall hits nothing.
    const behind = { ...(shot as object), px: l.x - l.nx * 1.5, pz: l.z - l.nz * 1.5, x: l.x - l.nx * 0.1, z: l.z - l.nz * 0.1 } as never
    expect(lever.shot(behind)).toBe(false)
  })
})
