// #Event-Analysis (2026-12-05): what the 2.0.2 Fit test asked for. The new
// playtest rows (intro seen, tutorial rooms, live play time, defeat choices,
// breaks), the opening's ship (no coplanar faces), the free first reboot and
// the weapon tease.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const measured: string[] = []
vi.mock('@/use/useUser', () => ({ isPoki: true }))
vi.mock('@/utils/pokiPlugin', () => ({
  pokiMeasure: (c: string, w: string, a: string) => { measured.push(`${c}|${w}|${a}`) },
  pokiGameplayStart: () => {},
  pokiGameplayStop: () => {}
}))

import * as log from '@/game/playtestLog'
import { syncGameplayLifecycle } from '@/use/useGameplayLifecycle'
import { __resetAnalytics } from '@/use/useAnalytics'
import type { Quest } from '@/game/data/quests'
import { vexShipParts, SHIP_AT, AMBUSH_AT, CRASH_AT, SHIP_LEN, CRASH_LEN, frame, shipPoint, crashPoint } from '@/game/sim/tutorialOpening'
import { PerspectiveCamera, Vector3 } from 'three'
import { EYE_H } from '@/game/sim/constants'
import { WALL_H } from '@/game/world/levelGen'
import { coplanarOverlaps } from './coplanar'
import { generateWakeUpCall } from '@/game/world/stages/tutorial'
import { planBorrowed } from '@/game/sim/borrowed'
import { scrapArenaParts } from '@/game/models/scrapArena'

const tutorial = { id: 'q', kind: 'story', template: 'tutorial', sector: 'scrapyard', seed: 1, level: 1, target: null, count: 0, rooms: 6, reward: { xp: 0, bolts: 0, rarityBias: 0 } } as unknown as Quest
const rows = (cat: string) => measured.filter(m => m.startsWith(`${cat}|`) && m.endsWith('|start')).map(m => m.split('|')[1])

beforeEach(() => {
  measured.length = 0
  __resetAnalytics()
  log.__resetPlaytestLog()
})

describe('the new playtest rows', () => {
  it('the intro: started (short cut or not), then skipped or played out, with the seconds seen', () => {
    log.introStart(true)
    log.introEnd('skip', 4.2)
    expect(rows('intro')).toEqual(['start-short'])
    expect(rows('intro-seen')).toEqual(['skip-3-5s'])
    expect(log.introBucket(80)).toBe('75s+')
    expect(log.introBucket(0.5)).toBe('0-3s')
  })

  it('counts each tutorial room once a mission, and only in the tutorial', () => {
    log.missionStart(tutorial, false)
    for (const r of [0, 0, 1, 1, 2, 1, -1]) log.tutorialRoom(r)
    expect(rows('tutorial-room')).toEqual(['r0', 'r1', 'r2'])
    log.missionStart({ ...tutorial, template: 'boss', sector: 'blaze' } as Quest, false)
    log.tutorialRoom(5)
    expect(rows('tutorial-room')).toEqual(['r0', 'r1', 'r2'])
  })

  it('sends the live play-time milestones once each, while playing', () => {
    for (let s = 0; s < 200; s += 5) log.alive(5)
    expect(rows('alive')).toEqual(['30s', '1m', '2m', '3m'])
    log.alive(400)
    expect(rows('alive')).toEqual(['30s', '1m', '2m', '3m', '5m', '8m'])
  })

  it('names the defeat choice and the break by the mission', () => {
    log.missionStart({ ...tutorial, template: 'boss', sector: 'blaze', kind: 'story' } as Quest, false)
    log.defeatChoice('free')
    log.breakBefore('cryo')
    expect(rows('defeat')).toEqual(['blaze-free'])
    expect(rows('break')).toEqual(['before-cryo'])
  })

  // #Event-Analysis P1–P3 (2026-12-08).
  it('the start gate: shown, and pressed with the seconds it took, once a page each', () => {
    log.gateShown()
    log.gateShown()
    log.gatePressed(3.2)
    log.gatePressed(9)
    expect(rows('gate')).toEqual(['shown', 'pressed-2-5s'])
    expect(log.gateBucket(50)).toBe('40s+')
  })

  it('a tutorial door: its room, done or waived, and how long it held him', () => {
    syncGameplayLifecycle(true)
    log.lessonGate(1, false, 7)
    log.lessonGate(2, true, 15.2)
    log.lessonGate(-1, true, 16)
    expect(rows('lesson')).toEqual(['r1-done-u10s', 'r2-waived-u20s', 'gel-waived-u20s'])
    // (2.1.3 Section 5) The same row under a category of its own per door.
    expect(rows('lesson-r1')).toEqual(['done-u10s'])
    expect(rows('lesson-gel')).toEqual(['waived-u20s'])
    syncGameplayLifecycle(false)
  })

  it('a door that opens while the gameplay bracket is shut: its row waits for the next start', () => {
    syncGameplayLifecycle(false)
    log.lessonGate(3, false, 4)
    expect(rows('lesson')).toEqual([])
    syncGameplayLifecycle(true)
    expect(rows('lesson')).toEqual(['r3-done-u5s'])
    syncGameplayLifecycle(false)
  })

  it("a story stage's rooms once each, and the room of each down", () => {
    const blaze = { ...tutorial, template: 'stage', sector: 'blaze', kind: 'story' } as Quest
    log.missionStart(blaze, false)
    for (const r of [0, 1, 1, 2, -1]) log.missionRoom(r)
    expect(rows('room').length).toBe(3)
    expect(rows('room').every(r => /-r[0-2]$/.test(r!))).toBe(true)
    log.playerDown('machine', 2, 40)
    expect(rows('down-at').length).toBe(1)
    expect(rows('down-at')[0]).toMatch(/-r2$/)
    // The tutorial keeps its own room rows.
    log.missionStart(tutorial, false)
    log.missionRoom(4)
    expect(rows('room').length).toBe(3)
  })

  it('never puts a "/" or "^" in a label', () => {
    log.introStart(false)
    log.introEnd('end', 12)
    log.missionStart(tutorial, false)
    log.tutorialRoom(3)
    log.alive(2000)
    for (const m of measured) expect(m.split('|')[1]).not.toMatch(/[/^]/)
  })
})

describe('the opening', () => {
  it('the window arena (the Scrapyard boss room replica) has no two coplanar faces', () => {
    const p = scrapArenaParts()
    expect(coplanarOverlaps([...p.flat, ...p.inked, ...p.glow])).toBe(0)
  })

  it("Vex's ship has no two coplanar faces", () => {
    const p = vexShipParts()
    expect(coplanarOverlaps([...p.toon, ...p.glow])).toBe(0)
  })

  // Owner, 2026-12-13: it hangs in sight for long, so it is detailed (and
  // armed: cannons, weapon pods, four engines, a skull on the prow), but no
  // more than 10k triangles.
  it("Vex's ship stays within its 10k-triangle budget, and is detailed", () => {
    const p = vexShipParts()
    const tris = [...p.toon, ...p.glow].reduce((n, g) => n + (g.index ? g.index.count : g.attributes.position!.count) / 3, 0)
    expect(tris).toBeLessThanOrEqual(10_000)
    expect(tris).toBeGreaterThan(6_000)
    expect(p.toon.length + p.glow.length).toBeGreaterThan(80)
  })

  // Seen from the landing spot, looking at the pad's wall 9 m ahead (half
  // the 6-cell pad), with the game's own camera, on a phone in portrait too.
  it('puts the ship and the burst on screen, above the pad wall, whichever way Flux looks', () => {
    for (const aspect of [16 / 9, 9 / 19.5]) {
      for (const yaw of [0, 1.3, Math.PI, -2.2]) {
        const cam = new PerspectiveCamera(70, aspect, 0.05, 500)
        cam.position.set(4, EYE_H, 7)
        cam.rotation.set(0, yaw, 0, 'YXZ')
        cam.updateMatrixWorld()
        const f = frame({ x: 4, y: EYE_H, z: 7, yaw })
        const ndc = (p: { x: number; y: number; z: number }) => new Vector3(p.x, p.y, p.z).project(cam)
        // The wall line: the pad's wall top 9 m ahead.
        const wallY = new Vector3(4 - Math.sin(yaw) * 9, WALL_H, 7 - Math.cos(yaw) * 9).project(cam).y
        const mid = ndc(shipPoint(f, SHIP_LEN * 0.4))
        expect(Math.abs(mid.x), `ship x, yaw ${yaw}, aspect ${aspect}`).toBeLessThan(1)
        expect(mid.y, `ship y`).toBeLessThan(1)
        expect(mid.y).toBeGreaterThan(wallY)
        const burst = ndc(crashPoint(f, CRASH_LEN))
        expect(Math.abs(burst.x), `burst x, yaw ${yaw}, aspect ${aspect}`).toBeLessThan(1)
        expect(burst.y, 'burst y').toBeLessThan(1)
        expect(burst.y, 'burst above the wall').toBeGreaterThan(wallY)
      }
    }
  })

  it('runs in the first ten seconds: the ship at once, its drop, then the crash', () => {
    // The owner, 2026-12-15: no empty room after the landing; #223: the ship
    // is there at once and drops the ambush, which is down within 3 s.
    expect(SHIP_AT).toBeLessThan(0.5)
    expect(SHIP_AT).toBeLessThan(AMBUSH_AT)
    expect(AMBUSH_AT).toBeLessThan(3)
    expect(AMBUSH_AT).toBeLessThan(CRASH_AT)
    expect(CRASH_AT).toBeLessThan(10)
  })
})

describe('the weapon tease', () => {
  it("lends the Blaze Master's flame from a capsule in the salvage bay's cargo pod (and only what the map names after it)", () => {
    const map = generateWakeUpCall(1)
    const spots = planBorrowed(map, { tutorial: true, owned: [], slots: [] })
    expect(spots[0]!.weapon).toBe('flameWave')
    // (Event-Analysis 2.1.3: in the burning cargo pod's mouth, the salvage bay.)
    expect(spots[0]!.room).toBe(2)
    // The rest: the map's way capsules (2026-12-07, tests/game/tutorialHooks.test.ts).
    expect(spots.length).toBe(1 + (map.wayCapsules?.length ?? 0))
    expect(planBorrowed({ ...map, teaseCapsule: undefined, wayCapsules: undefined }, { tutorial: true })).toEqual([])
  })
})
