// ─── Playtest event recording (#Analytics-1) ────────────────────────────────
//
// What a Poki Player Fit test should answer about Mega Droid, at scale: where
// players quit, how often and from what Flux goes down in each mission, how
// long a mission takes, how long a player stands still after landing, how
// many supply chests they find, and how far a session gets.
//
// Two outlets, neither load-bearing:
//
//   1. `track()` (`use/useAnalytics.ts`): every build. The in-memory ring QA
//      reads on a device (`window.__analytics` on localhost), plus the host's
//      generic event sink if it has one.
//   2. `PokiSDK.measure()`: Poki builds only. The Fit test's Events table shows
//      ONE row per (category, what) with Started / Completed / Failed counts
//      and nothing else (custom actions are accepted and never displayed). So:
//      - a mission is a real funnel row: `start`, then `complete` (cleared) or
//        `fail` (abandoned);
//      - everything else is a MILESTONE row, a `start` + `complete` pair sent
//        together, whose Gameplays count is "how many sessions got here";
//      - numbers (minutes, seconds, %) travel as BUCKETED labels in `what`, so
//        the table sorted by name reads as a histogram per mission.
//      Labels must never contain "/" or "^" (the SDK drops the event), and
//      must stay stable across versions or the funnels break.
//
// Never throws, never awaits: it sits on the mission boundary, on Flux going
// down and on page teardown.

import { track } from '@/use/useAnalytics'
import { pokiMeasure } from '@/utils/pokiPlugin'
import { isPoki } from '@/use/useUser'
import { gameplayReportedLive, onGameplayOpened } from '@/use/useGameplayLifecycle'
import type { Quest } from '@/game/data/quests'

/** What took Flux down. `fall`: a pit off the level's edge. */
export type DownCause = 'machine' | 'boss' | 'hazard' | 'fall' | 'other'
export type MissionResult = 'clear' | 'quit'

/** Where the live mission is, read only at teardown (no per-frame cost). */
export interface LiveMission {
  room: number
  rooms: number
}

// ─── Buckets (labels are part of the data contract: never rename) ───────────

const bucket = (v: number, edges: number[], unit: string): string => {
  for (let i = 0; i < edges.length; i++) {
    if (v < edges[i]!) return `${i === 0 ? 0 : edges[i - 1]}-${edges[i]}${unit}`
  }
  return `${edges[edges.length - 1]}${unit}+`
}
/** One number per label: `u10s` = under 10 s, `60s+` = 60 s or more. For rows
 *  that already carry a room number (PokiSDK.measure takes at most 2 digit
 *  runs per row: `r0-done-0-5s` had 3 and was dropped, 2.5.1). */
const upTo = (v: number, edges: number[], unit: string): string => {
  for (const e of edges) if (v < e) return `u${e}${unit}`
  return `${edges[edges.length - 1]}${unit}+`
}
/** Minutes in a mission. */
export const timeBucket = (seconds: number): string => bucket(seconds / 60, [1, 2, 3, 5, 8, 12, 20], 'm')
/** Seconds from landing to the first input. */
export const inputBucket = (seconds: number): string => bucket(seconds, [1, 2, 3, 5, 10, 20, 30], 's')
/** Downs in a session. */
export const downsBucket = (n: number): string => (n <= 2 ? String(n) : n <= 4 ? '3-4' : n <= 9 ? '5-9' : '10+')
/** Share of a mission's supply chests opened; '' when it has none. */
export const chestBucket = (opened: number, total: number): string => {
  if (total <= 0) return ''
  const p = Math.round((Math.min(opened, total) / total) * 100)
  if (p === 0) return '0pct'
  if (p === 100) return '100pct'
  return p <= 25 ? '1-25pct' : p <= 50 ? '26-50pct' : p <= 75 ? '51-75pct' : '76-99pct'
}
/** Seconds of the intro seen. */
export const introBucket = (seconds: number): string => bucket(seconds, [3, 5, 10, 15, 20, 30, 45, 60, 75], 's')
/** Seconds a tutorial door held the player (its room entered to its door open). */
export const lessonBucket = (seconds: number): string => upTo(seconds, [5, 10, 15, 20, 30, 60], 's')
/** Seconds on the start gate before the press. */
export const gateBucket = (seconds: number): string => bucket(seconds, [2, 5, 10, 20, 40], 's')
/** Live play-time milestones (s) and their labels (#Event-Analysis: the
 *  teardown rows reached only ~7% of sessions; these are sent while the
 *  player is still there). */
export const ALIVE_AT: ReadonlyArray<readonly [number, string]> = [
  [30, '30s'], [60, '1m'], [120, '2m'], [180, '3m'], [300, '5m'], [480, '8m'], [720, '12m'], [1200, '20m'], [1800, '30m']
]
/** A mission's stable id: the tutorial, a story stage by its sector, a job by sector and kind. */
export const missionKey = (q: Pick<Quest, 'kind' | 'template' | 'sector'>): string =>
  q.template === 'tutorial' ? 'tutorial' : q.kind === 'story' ? q.sector : `${q.sector}-${q.template}`

// ─── State ──────────────────────────────────────────────────────────────────

interface Current {
  key: string
  downs: number
  /** Mission clock (s) when Flux landed; null until then. */
  landedAt: number | null
  inputSent: boolean
}

const session = { downs: 0, ended: false, played: 0, alive: 0 }
/** Tutorial rooms already counted this mission. */
const roomsSeen = new Set<number>()
let current: Current | null = null
/** The last mission that ended, for a quit on its results screen. */
let lastKey = ''
let live: (() => LiveMission | null) | null = null
let installed = false

const measure = (category: string, what: string, action: string): void => {
  if (!isPoki) return
  try { pokiMeasure(category, what, action) } catch { /* never load-bearing */ }
}
/** A milestone row: Gameplays = sessions that reached it. */
const milestone = (category: string, what: string): void => {
  measure(category, what, 'start')
  measure(category, what, 'complete')
}

/**
 * A milestone sent only inside an open gameplay bracket (2.1.3 Section 5): the
 * tutorial's `lesson|r<room>-*` rows reached Poki only when a door had held
 * Flux 60 s or more, while every gel row arrived. The doors that open within a
 * minute open moments after a kill-cam, a lesson card or a level-up closes,
 * when the bracket may still be shut. A row asked for then waits for the next
 * gameplay start (in order, at most PENDING_MAX).
 */
const PENDING_MAX = 16
const pending: Array<[string, string]> = []
const milestoneLive = (category: string, what: string): void => {
  if (gameplayReportedLive()) milestone(category, what)
  else if (pending.length < PENDING_MAX) pending.push([category, what])
}
onGameplayOpened(() => {
  while (pending.length) {
    const [c, w] = pending.shift()!
    milestone(c, w)
  }
})

// ─── The game's hooks ───────────────────────────────────────────────────────

/** A mission was built and entered. */
export const missionStart = (quest: Quest, resumed: boolean): void => {
  const key = missionKey(quest)
  current = { key, downs: 0, landedAt: null, inputSent: false }
  roomsSeen.clear()
  dwell = null
  alarmState = 'none'
  track('mission_start', { mission: key, level: quest.level, resumed })
  measure('mission', key, 'start')
}

/** The intro film went live (`short`: the shortened cut). */
export const introStart = (short: boolean): void => {
  track('intro_start', { short })
  milestone('intro', short ? 'start-short' : 'start')
}

/** The intro ended: `skip` by the player, `end` played out; `seconds` seen. */
export const introEnd = (how: 'skip' | 'end', seconds: number): void => {
  track('intro_end', { how, seconds })
  milestone('intro-seen', `${how}-${introBucket(seconds)}`)
}

/** Seconds from walking into a tutorial room to walking into the next. */
export const dwellBucket = (seconds: number): string => upTo(seconds, [10, 20, 30, 45, 60, 90, 120, 180], 's')
/** The tutorial room Flux is in and the mission clock when he walked in. */
let dwell: { room: number; at: number } | null = null

/** Flux walked into a tutorial room (counted once per room per mission).
 *  With the mission clock (`at`, s): the room he left sends how long he was
 *  in it, `dwell|r<room>-<secs>` (Event-Analysis 2.3.1: the Fit test showed
 *  where players leave, never how long a room held them). */
export const tutorialRoom = (room: number, at?: number): void => {
  if (!current || current.key !== 'tutorial' || room < 0 || roomsSeen.has(room)) return
  roomsSeen.add(room)
  track('tutorial_room', { room })
  milestone('tutorial-room', `r${room}`)
  if (at === undefined) return
  if (dwell && dwell.room !== room) milestone('dwell', `r${dwell.room}-${dwellBucket(at - dwell.at)}`)
  dwell = { room, at }
}

/** The idle nudge led the player on from a tutorial room (`IDLE_NUDGE`,
 *  2026-12-15: it replaced the dead-air scouts). */
export const nudge = (room: number): void => {
  track('tutorial_nudge', { room })
  milestone('nudge', `r${room}`)
}

/** The movement alarm (`sim/coach.ts`): `shown` once a mission when the
 *  player has not moved 5 s after getting control, `moved` at the first step
 *  after it (sent only after a `shown`, so the pair reads as its success). */
export const moveAlarm = (what: 'shown' | 'moved'): void => {
  if (what === 'shown') {
    if (alarmState !== 'none') return
    alarmState = 'shown'
  } else {
    if (alarmState !== 'shown') return
    alarmState = 'moved'
  }
  track('move_alarm', { what, mission: current?.key })
  milestone('move-alarm', `${current?.key ?? 'x'}-${what}`)
}
let alarmState: 'none' | 'shown' | 'moved' = 'none'

/** A spy cam shot down: how many of the five this save has now. */
export const spyCam = (n: number): void => {
  track('spy_cam', { n })
  milestone('spycam', `caught-${n}`)
}

/** The slide lesson's shield lifted by its time cap (`Mission.stepSlideShieldCap`). */
export const slideShieldLifted = (): void => {
  track('slide_shield', {})
  milestone('slide-shield', 'lifted')
}

/** A room of any other mission walked into (#Event-Analysis P3, 2026-12-08:
 *  where Blaze loses its players), once per room per mission. */
export const missionRoom = (room: number): void => {
  if (!current || current.key === 'tutorial' || room < 0 || roomsSeen.has(room)) return
  roomsSeen.add(room)
  track('mission_room', { mission: current.key, room })
  milestone('room', `${current.key}-r${room}`)
}

/** A tutorial door opened (#Event-Analysis P2, 2026-12-08): its room (`gel`
 *  for the gel corridor's), whether its lesson was done or the door was
 *  waived (`Walkthrough`: 15 s at the latest), and how long it held him. */
export const lessonGate = (room: number, waived: boolean, seconds: number): void => {
  const where = room < 0 ? 'gel' : `r${room}`
  track('lesson_gate', { room, waived, seconds })
  const how = `${waived ? 'waived' : 'done'}-${lessonBucket(seconds)}`
  milestoneLive('lesson', `${where}-${how}`)
  // The same row under a category of its own per door (a diagnostic: if these
  // arrive and the shared ones do not, the loss is per category, not timing).
  milestoneLive(`lesson-${where}`, how)
}

/** The start gate ("Tap to start") went up, and was pressed after `seconds`
 *  (#Event-Analysis P1, 2026-12-08: ~30 % of fresh sessions never started the
 *  intro). Once a page each. */
let gateSent = 0
export const gateShown = (): void => {
  if (gateSent & 1) return
  gateSent |= 1
  track('gate_shown', {})
  milestone('gate', 'shown')
}
export const gatePressed = (seconds: number): void => {
  if (gateSent & 2) return
  gateSent |= 2
  track('gate_pressed', { seconds })
  milestone('gate', `pressed-${gateBucket(seconds)}`)
}

/** The defeat screen's choice. */
export const defeatChoice = (kind: 'free' | 'retry' | 'tank' | 'ad' | 'retreat'): void => {
  const key = current?.key ?? 'none'
  track('defeat_choice', { mission: key, kind })
  milestone('defeat', `${key}-${kind}`)
}

/** The first boss's safety net caught him (`sim/bossGuard.ts`): a gel used
 *  on its own, or Atlas's one save. */
export const bossGuard = (how: 'gel' | 'atlas'): void => {
  track('boss_guard', { how })
  milestone('boss-guard', how)
}

/** The tutorial's shutter opened: every machine on the way down or not (the
 *  second level-up's condition, `sim/tutorialXp.ts`). */
export const tutorialSweep = (all: boolean): void => {
  track('tutorial_sweep', { all })
  milestone('sweep', all ? 'all' : 'missed')
}

/** A commercial break played before a mission. */
export const breakBefore = (missionId: string): void => {
  track('break', { before: missionId })
  milestone('break', `before-${missionId}`)
}

/** Seconds of visible play since boot: sends each `ALIVE_AT` milestone once. */
export const alive = (seconds: number): void => {
  session.played += seconds
  while (session.alive < ALIVE_AT.length && session.played >= ALIVE_AT[session.alive]![0]) {
    milestone('alive', ALIVE_AT[session.alive]![1])
    session.alive++
  }
}

/** Flux is down on the floor (beam-in over): the first-input clock starts. */
export const missionLanded = (missionSeconds: number): void => {
  if (current && current.landedAt === null) current.landedAt = missionSeconds
}

/** The player's first real input since landing (sent once per mission). */
export const firstInput = (missionSeconds: number): void => {
  const c = current
  if (!c || c.inputSent || c.landedAt === null) return
  c.inputSent = true
  const s = Math.max(0, missionSeconds - c.landedAt)
  track('first_input', { mission: c.key, seconds: s })
  milestone('first-input', `${c.key}-${inputBucket(s)}`)
}

/** Flux went down. */
export const playerDown = (cause: DownCause, room: number, missionSeconds: number): void => {
  session.downs++
  const c = current
  if (c) c.downs++
  const key = c?.key ?? 'none'
  track('down', { mission: key, cause, room, seconds: missionSeconds })
  milestone('down', `${key}-${cause}`)
  // Where (#Event-Analysis P3): the room of the mission he went down in.
  if (room >= 0) milestone('down-at', `${key}-r${room}`)
}

/** The mission ended: cleared (beamed out with the objective done) or abandoned. */
export const missionEnd = (result: MissionResult, seconds: number, chestsOpened: number, chestsTotal: number): void => {
  const c = current
  if (!c) return
  current = null
  lastKey = c.key
  const chests = chestBucket(chestsOpened, chestsTotal)
  track('mission_end', { mission: c.key, result, seconds, downs: c.downs, chestsPct: chestsTotal > 0 ? Math.round((chestsOpened / chestsTotal) * 100) : undefined })
  measure('mission', c.key, result === 'clear' ? 'complete' : 'fail')
  milestone('mission-time', `${c.key}-${result}-${timeBucket(seconds)}`)
  milestone('mission-downs', `${c.key}-${result}-${downsBucket(c.downs)}`)
  if (result === 'clear' && chests) milestone('chests', `${c.key}-${chests}`)
}

/** The live mission's position, for the quit point (cleared on dispose). */
export const setLiveMission = (fn: (() => LiveMission | null) | null): void => { live = fn }

/**
 * The session is ending (tab hidden or page torn down): where the player
 * quit, and the session totals. Once per page: a player who switches tabs and
 * comes back already counted as gone, and a second "quit" would double-count.
 */
/** Session totals read at teardown: they only ever grow within a session, so
 *  the value at the end IS the session's highest. */
export interface SessionPeak {
  /** Flux's level. */
  level: number
  /** Core Masters down: how far the story got. */
  masters: number
}

export const sessionEnd = (where: string, peak: SessionPeak | null = null): void => {
  if (session.ended) return
  session.ended = true
  const c = current
  let pos: LiveMission | null = null
  try { pos = live?.() ?? null } catch { pos = null }
  // After a mission (its results, the way home): named by it.
  const quitAt = c ? `${c.key}-r${pos?.room ?? 'x'}` : where === 'mission' && lastKey ? `${lastKey}-after` : where
  track('session_end', {
    where: c ? 'mission' : where,
    mission: c?.key,
    room: pos?.room,
    progress01: pos && pos.rooms > 0 ? pos.room / pos.rooms : undefined,
    peakLevel: peak?.level,
    masters: peak?.masters,
    downs: session.downs
  })
  milestone('quit', quitAt)
  milestone('session-downs', downsBucket(session.downs))
  if (peak) {
    milestone('session-peak-level', `lv${peak.level}`)
    milestone('session-masters', `m${peak.masters}`)
  }
}

/**
 * Hook the teardown (App boot, once). `pagehide` is the one event a closing
 * tab reliably fires (unload is not, on mobile); a tab going hidden is the
 * last sure moment on a phone, where the page may be killed without either.
 * `where` names the screen when no mission is live.
 */
export const installPlaytestLog = (where: () => string, peak: () => SessionPeak): void => {
  if (installed || typeof window === 'undefined') return
  installed = true
  const end = (): void => { try { sessionEnd(where(), peak()) } catch { /* never load-bearing */ } }
  window.addEventListener('pagehide', end)
  // Live play time, while the page is visible: the curve the teardown rows
  // could not give (they reach Poki from a small share of sessions).
  const STEP = 5
  setInterval(() => { if (document.visibilityState === 'visible') alive(STEP) }, STEP * 1000)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') end() })
}

/** Test seam. */
export const __resetPlaytestLog = (): void => {
  session.downs = 0
  session.ended = false
  session.played = 0
  session.alive = 0
  roomsSeen.clear()
  dwell = null
  pending.length = 0
  current = null
  lastKey = ''
  live = null
  gateSent = 0
  alarmState = 'none'
}
