// #Analytics-1: the playtest recorder. What a Poki Player Fit test receives
// (`measure` rows, bucketed labels) and what every build keeps in the ring.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const measured: string[] = []
vi.mock('@/use/useUser', () => ({ isPoki: true }))
vi.mock('@/utils/pokiPlugin', () => ({
  pokiMeasure: (c: string, w: string, a: string) => { measured.push(`${c}|${w}|${a}`) }
}))

import * as log from '@/game/playtestLog'
import { analyticsLog, __resetAnalytics } from '@/use/useAnalytics'
import type { Quest } from '@/game/data/quests'

const quest = (over: Partial<Quest> = {}): Quest => ({
  id: 'q', kind: 'story', template: 'boss', sector: 'blaze', seed: 1, level: 4, target: null, count: 0, rooms: 6,
  reward: { xp: 0, bolts: 0, rarityBias: 0 }, ...over
} as Quest)

beforeEach(() => {
  measured.length = 0
  __resetAnalytics()
  log.__resetPlaytestLog()
})

describe('labels (a data contract: stable, and never a "/" or "^")', () => {
  it('buckets minutes, seconds, downs and chest shares', () => {
    expect(log.timeBucket(30)).toBe('0-1m')
    expect(log.timeBucket(4 * 60)).toBe('3-5m')
    expect(log.timeBucket(25 * 60)).toBe('20m+')
    expect(log.inputBucket(0.4)).toBe('0-1s')
    expect(log.inputBucket(7)).toBe('5-10s')
    expect(log.inputBucket(45)).toBe('30s+')
    expect(log.downsBucket(0)).toBe('0')
    expect(log.downsBucket(4)).toBe('3-4')
    expect(log.downsBucket(12)).toBe('10+')
    expect(log.chestBucket(0, 4)).toBe('0pct')
    expect(log.chestBucket(1, 4)).toBe('1-25pct')
    expect(log.chestBucket(3, 4)).toBe('51-75pct')
    expect(log.chestBucket(4, 4)).toBe('100pct')
    expect(log.chestBucket(0, 0)).toBe('')
  })

  it('names a mission by what it is', () => {
    expect(log.missionKey(quest({ template: 'tutorial', sector: 'scrapyard' } as Partial<Quest>))).toBe('tutorial')
    expect(log.missionKey(quest())).toBe('blaze')
    expect(log.missionKey(quest({ kind: 'job', template: 'rescue' }))).toBe('blaze-rescue')
  })
})

describe('a mission on Poki', () => {
  it('a funnel row per mission, plus time, downs, first input and chests as milestone pairs', () => {
    log.missionStart(quest(), false)
    log.missionLanded(10)
    log.firstInput(13.5)
    log.firstInput(20) // once per mission
    log.playerDown('fall', 2, 40)
    log.playerDown('boss', 5, 200)
    log.missionEnd('clear', 260, 2, 3)
    expect(measured).toEqual([
      'mission|blaze|start',
      'first-input|blaze-3-5s|start', 'first-input|blaze-3-5s|complete',
      'down|blaze-fall|start', 'down|blaze-fall|complete',
      // …and the room it was in (#Event-Analysis P3, 2026-12-08).
      'down-at|blaze-r2|start', 'down-at|blaze-r2|complete',
      'down|blaze-boss|start', 'down|blaze-boss|complete',
      'down-at|blaze-r5|start', 'down-at|blaze-r5|complete',
      'mission|blaze|complete',
      'mission-time|blaze-clear-3-5m|start', 'mission-time|blaze-clear-3-5m|complete',
      'mission-downs|blaze-clear-2|start', 'mission-downs|blaze-clear-2|complete',
      'chests|blaze-51-75pct|start', 'chests|blaze-51-75pct|complete'
    ])
    for (const m of measured) expect(m).not.toMatch(/[/^]/)
    const events = analyticsLog().map(e => e.event)
    expect(events).toEqual(['mission_start', 'first_input', 'down', 'down', 'mission_end'])
  })

  it('an abandoned mission fails its row and sends no chest share', () => {
    log.missionStart(quest(), false)
    log.missionEnd('quit', 90, 1, 3)
    expect(measured).toContain('mission|blaze|fail')
    expect(measured.some(m => m.startsWith('chests|'))).toBe(false)
  })

  it('no first-input clock before Flux has landed', () => {
    log.missionStart(quest(), false)
    log.firstInput(3)
    expect(measured.some(m => m.startsWith('first-input'))).toBe(false)
  })
})

describe('the session end', () => {
  it('names the quit point (mission and room), the downs and the peak, once', () => {
    log.missionStart(quest(), false)
    log.setLiveMission(() => ({ room: 3, rooms: 6 }))
    log.playerDown('machine', 3, 50)
    log.sessionEnd('mission', { level: 7, masters: 2 })
    log.sessionEnd('mission', { level: 7, masters: 2 }) // tab hidden, then closed
    expect(measured.filter(m => m.startsWith('quit|'))).toEqual(['quit|blaze-r3|start', 'quit|blaze-r3|complete'])
    expect(measured).toContain('session-downs|1|complete')
    expect(measured).toContain('session-peak-level|lv7|complete')
    expect(measured).toContain('session-masters|m2|complete')
    const end = analyticsLog().find(e => e.event === 'session_end')!
    expect(end.props).toMatchObject({ where: 'mission', mission: 'blaze', room: 3, progress01: 0.5, peakLevel: 7, masters: 2, downs: 1 })
  })

  it('outside a mission the quit point is the screen', () => {
    log.sessionEnd('hub', { level: 3, masters: 1 })
    expect(measured).toContain('quit|hub|start')
  })
})

describe('a quit right after a mission', () => {
  it('is named by the mission that just ended', () => {
    log.missionStart(quest(), false)
    log.missionEnd('quit', 30, 0, 2)
    log.sessionEnd('mission', null)
    expect(measured).toContain('quit|blaze-after|start')
  })
})

describe('Event-Analysis 2.3.1 rows', () => {
  const tutorial = () => log.missionStart(quest({ template: 'tutorial', sector: 'scrapyard' } as Partial<Quest>), false)
  const rows = (cat: string) => measured.filter(m => m.startsWith(`${cat}|`) && m.endsWith('|start')).map(m => m.split('|')[1])

  it('each tutorial room left sends how long it held him, bucketed, once', () => {
    tutorial()
    log.tutorialRoom(0, 2)
    log.tutorialRoom(1, 50)
    log.tutorialRoom(1, 60) // the same room again: nothing
    log.tutorialRoom(2, 75)
    log.tutorialRoom(3, 300)
    expect(rows('dwell')).toEqual(['r0-u60s', 'r1-u30s', 'r2-180s+'])
  })

  it('no clock, no dwell row (the old call still counts the room)', () => {
    tutorial()
    log.tutorialRoom(0)
    log.tutorialRoom(1)
    expect(rows('tutorial-room')).toEqual(['r0', 'r1'])
    expect(rows('dwell')).toEqual([])
  })

  it('a new mission starts the dwell clock over', () => {
    tutorial()
    log.tutorialRoom(0, 0)
    tutorial()
    log.tutorialRoom(0, 100)
    log.tutorialRoom(1, 105)
    expect(rows('dwell')).toEqual(['r0-u10s'])
  })

  it('idle nudges, spy cams and the slide shield cap each have a row', () => {
    log.nudge(2)
    log.spyCam(3)
    log.slideShieldLifted()
    expect(rows('nudge')).toEqual(['r2'])
    expect(rows('spycam')).toEqual(['caught-3'])
    expect(rows('slide-shield')).toEqual(['lifted'])
  })

  it('labels keep clear of "/" and "^"', () => {
    for (const s of [3, 15, 59, 61, 100, 500]) expect(log.dwellBucket(s)).not.toMatch(/[/^]/)
  })
})

// Playtests 2026-12-16: every `lesson` and `dwell` row of 2.5.1 carried three
// digit runs (`r0-done-0-5s`) and the SDK dropped all of them (534 errors in a
// day). Every row the recorder can send must pass the SDK's own check.
describe('every row passes PokiSDK.measure\'s check (at most 2 numbers, allowed characters)', async () => {
  const { measureProblem } = await vi.importActual<typeof import('@/utils/pokiPlugin')>('@/utils/pokiPlugin')
  const { SECTORS } = await import('@/game/data/regions')
  const { syncGameplayLifecycle } = await import('@/use/useGameplayLifecycle')
  const TEMPLATES = ['tutorial', 'boss', 'kill', 'collect', 'rescue', 'elite', 'supply', 'purge', 'climb', 'stage'] as const
  const SECONDS = [0, 0.4, 3, 7, 12, 17, 25, 44, 59, 61, 89, 119, 179, 200, 600, 1500, 5000]

  it('the guard itself: three digit runs or a "/" are refused, two pass', () => {
    expect(measureProblem('lesson', 'r0-done-0-5s', 'start')).toMatch(/2 numbers/)
    expect(measureProblem('lesson', 'r0-done-u5s', 'start')).toBeNull()
    expect(measureProblem('a/b', 'x', 'start')).not.toBeNull()
    expect(measureProblem('', 'x', 'start')).not.toBeNull()
  })

  it('across every mission, room and bucket edge', () => {
    syncGameplayLifecycle(true)
    log.introStart(true); log.introStart(false)
    for (const s of SECONDS) { log.introEnd('skip', s); log.introEnd('end', s); log.gatePressed(s) }
    log.gateShown()
    for (const sector of SECTORS) {
      for (const template of TEMPLATES) {
        log.__resetPlaytestLog()
        for (const kind of ['story', 'job'] as const) {
          log.missionStart(quest({ sector: sector.id, template, kind } as Partial<Quest>), false)
          log.missionLanded(0)
          log.firstInput(SECONDS[template.length % SECONDS.length]!)
          for (let room = -1; room < 25; room++) {
            log.tutorialRoom(room, room * 37)
            log.missionRoom(room)
            log.nudge(room)
            for (const s of SECONDS) { log.lessonGate(room, false, s); log.lessonGate(room, true, s) }
            log.playerDown('boss', room, room * 10)
          }
          for (const k of ['free', 'retry', 'tank', 'ad', 'retreat'] as const) log.defeatChoice(k)
          log.spyCam(5); log.slideShieldLifted(); log.bossGuard('gel'); log.tutorialSweep(true); log.tutorialSweep(false)
          log.breakBefore(sector.id)
          for (const s of SECONDS) log.missionEnd('clear', s * 3, 3, 7)
          log.missionEnd('quit', 5000, 0, 4)
        }
        log.sessionEnd('mission', { level: 99, masters: 12 })
      }
    }
    for (const s of SECONDS) log.alive(s * 10)
    syncGameplayLifecycle(false)
    const bad = [...new Set(measured)].map(r => r.split('|') as [string, string, string]).filter(([c, w, a]) => measureProblem(c, w, a))
    expect(measured.length).toBeGreaterThan(1000)
    expect(bad.map(r => r.join(' | '))).toEqual([])
  })
})

describe('the movement alarm rows', () => {
  it('shown once a mission, moved only after shown', () => {
    const rows = (cat: string) => measured.filter(m => m.startsWith(`${cat}|`) && m.endsWith('|start')).map(m => m.split('|')[1])
    log.missionStart(quest({ template: 'tutorial', sector: 'scrapyard' } as Partial<Quest>), false)
    log.moveAlarm('moved')
    log.moveAlarm('shown')
    log.moveAlarm('shown')
    log.moveAlarm('moved')
    log.moveAlarm('moved')
    expect(rows('move-alarm')).toEqual(['tutorial-shown', 'tutorial-moved'])
    log.missionStart(quest(), false)
    log.moveAlarm('shown')
    expect(rows('move-alarm')).toEqual(['tutorial-shown', 'tutorial-moved', 'blaze-shown'])
  })
})
