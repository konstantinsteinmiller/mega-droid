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
    expect(rows('dwell')).toEqual(['r0-45-60s', 'r1-20-30s', 'r2-180s+'])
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
    expect(rows('dwell')).toEqual(['r0-0-10s'])
  })

  it('scouts, spy cams and the slide shield cap each have a row', () => {
    log.scout(2)
    log.spyCam(3)
    log.slideShieldLifted()
    expect(rows('scout')).toEqual(['r2'])
    expect(rows('spycam')).toEqual(['caught-3'])
    expect(rows('slide-shield')).toEqual(['lifted'])
  })

  it('labels keep clear of "/" and "^"', () => {
    for (const s of [3, 15, 59, 61, 100, 500]) expect(log.dwellBucket(s)).not.toMatch(/[/^]/)
  })
})
