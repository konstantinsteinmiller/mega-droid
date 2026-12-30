import { isPerfProbeEnabled } from '@/use/usePerfProbe'
import { shallowReactive } from 'vue'
import { leanOn } from '../engine/leanTier'
import type { Item } from '../data/items'
import type { HintView } from '../sim/coach'
import type { LessonView } from '../sim/lessons'
import type { BorrowedView } from '../sim/borrowed'

/**
 * ─── The reactivity firewall ─────────────────────────────────────────────────
 *
 * The sim never touches Vue. It writes a SHALLOW reactive mirror (`hud`) at a
 * throttled rate (≤ 15 Hz) for the parts of the HUD that are fine to update
 * through Vue (labels, objective text, button states), and it pushes transient
 * per-frame work (damage numbers, crosshair ring, joystick) to a ticker the
 * HUD component registers — those are direct DOM writes, never reactive.
 */

export type Phase = 'boot' | 'beamIn' | 'play' | 'beamOut' | 'dead' | 'done' | 'hub'

export interface CompassMarker {
  /** Bearing relative to the view, radians, 0 = straight ahead, + = right. */
  bearing: number
  kind: 'objective' | 'exit' | 'enemy' | 'chest' | 'boss'
  dist: number
}

export const hud = shallowReactive({
  phase: 'boot' as Phase,
  hp: 100,
  maxHp: 100,
  we: 28,
  maxWe: 28,
  power: 100,
  maxPower: 100,
  level: 1,
  xp01: 0,
  bolts: 0,
  /** Combat engaged (lock-on active). */
  combat: false,
  /** Name/level of the locked target, empty when none. */
  targetName: '',
  targetLevel: 0,
  targetHp01: 0,
  targetElite: false,
  /** …a champion (silver frame, `Enemy.champion`). */
  targetChampion: false,
  /** The locked target is out of sight (held by the lock's grace): the
   *  frame dims. The bracket reads `Mission.targetHidden` per frame. */
  targetHidden: false,
  /** Boss bar. */
  bossName: '',
  bossHp01: 0,
  /** The bar's look: '' a Core Master's (violet, the skull), 'challenge' a
   *  challenge room's mini-boss (amber, the trophy; `sim/challenge.ts`). */
  bossStyle: '' as '' | 'challenge',
  /** Marks across the boss bar (0..1 of it): where a multi-part boss's
   *  phases end (the Grand Master's arms, feet, head). Empty for one body. */
  bossMarks: [] as number[],
  /** The mission's Core Master ('' = a map without a boss): the objective
   *  locator wears a skull when it leads to one. */
  missionBoss: '',
  /** How far along the walk from the start to the boss room Flux is (0–1;
   *  −1: no boss room on this map). The level track under the compass. */
  levelProgress: -1,
  /** The tutorial's spy cams (`sim/tutorialLife.ts`): one per cam, caught or
   *  not, drawn as eyes under the level track. Empty elsewhere. */
  spyCams: [] as boolean[],
  /** The sky shoot's clock (#178): seconds left (−1: not running), and the
   *  drones still up. */
  skyT: -1,
  skyLeft: 0,
  /** …out of how many. */
  skyN: 0,
  /** Contextual interact prompt (i18n key + params), empty when none. */
  interactKey: '',
  /** Objective tracker line (i18n key + params). */
  objectiveKey: '',
  objectiveParams: {} as Record<string, string | number>,
  objectiveDone: false,
  compass: [] as CompassMarker[],
  /** Weapon slots: id or '' + WE cost + ready flag. */
  weapons: [
    { id: '', cost: 0, ready: false, color: '#ffffff' },
    { id: '', cost: 0, ready: false, color: '#ffffff' }
  ],
  /** The borrowed weapon on the third button (`sim/borrowed.ts`): charges
   *  left as pips, no Weapon Energy. Replaced whole on a change. */
  borrowed: { id: '', shots: 0, max: 0, color: '#ffffff', ready: false, teach: false, spent: 0 } as BorrowedView,
  tanks: 0,
  /** Repair Gel capacity (Gel Capacity skill): the gel button's pips. */
  tanksMax: 2,
  /** Counts the Repair Gels used: each one plays the button's drain and the
   *  health bar's green refill, from `gelFrom01` (health before it). */
  gelUse: 0,
  /** The last press refused (`Mission.refuse`): which button, and a count. */
  refused: { what: '' as '' | 'gel' | 'w0' | 'w1' | 'w2', n: 0 },
  gelFrom01: 0,
  slideReady: true,
  /** The slide is off cooldown but short of power (its button says which). */
  slidePowerLow: false,
  blockHeld: false,
  /** The control coach's glyphs on screen (see `sim/coach.ts`). */
  hints: [] as HintView[],
  /** The keys card: a desktop player who has only moved the mouse (`Coach.keysAlarm`). */
  keysAlarm: false,
  /** The strafe card: the keys card again with A and D lit (`Coach.strafeAlarm`). */
  strafeAlarm: false,
  /** The scene lesson on screen, if any (see `sim/lessons.ts`). */
  lesson: null as LessonView | null,
  /** The hand in use: keycaps show on prompts only for mouse + keys. */
  device: 'mouse' as 'touch' | 'mouse',
  /** How a desktop player looks: a captured mouse, or dragging where the
   *  capture is refused. */
  lookMode: 'lock' as 'lock' | 'drag',
  /** A desktop mission whose mouse is not captured yet: the click glyph. */
  pointerFree: false,
  /** The exit cutscene may be skipped now (any press): its skip glyph. */
  cineSkip: false,
  /** The beam-in's third-person shot is on (`sim/beamIn.ts`): the HUD waits
   *  until the camera dives into Flux's head. */
  introCine: false,
  /** A freeze-frame shot is running (`sim/freezeCam.ts`): its kind, how it
   *  is framed ('fp' keeps the HUD), whether it skips, presses toward a skip. */
  freezeKind: '' as '' | 'kill' | 'trap' | 'rescue' | 'lesson' | 'sink',
  freezeFrame: '' as '' | 'shoulder' | 'front' | 'above' | 'fp',
  freezeSkippable: false,
  freezeSkips: 0,
  /** The lesson room Flux is in (`sim/training.ts`): its id and beat. */
  trainId: '' as '' | 'charge' | 'block' | 'slide' | 'gel' | 'gap' | 'weapon',
  trainPhase: 'off' as 'off' | 'intro' | 'try' | 'done',
  /** The lesson hologram in view (`fx/lessonHologram.ts`): the input it
   *  presses on its loop and whether it is down right now (where it pins:
   *  `hudLive.holo*`). */
  holoAct: '' as '' | 'fire' | 'block' | 'slide' | 'tank' | 'move' | 'weapon',
  holoDown: false,
  /** The slide lesson holds the Stomper's leap until a slide: three yellow
   *  arrows point at the slide input. */
  slideCue: false,
  /** The last slide cue ended with the press it asked for (its ring goes green). */
  slideCueHit: false,
  /** The beam-out is refused now (`Mission.beamRefused`): the button hides. */
  beamBlocked: true,
  /** The touch slide button pulses (no dimming, unlike `slideCue`): after a
   *  fall at the tutorial's gap, a slide off the edge flies across. */
  slidePulse: false,
  /** The block lesson holds the Trooper's first shot at the parry moment
   *  until a block: the block input bounces under yellow arrows (touch), a
   *  mouse with its right button pressing (desktop). */
  blockCue: false,
  /** The tutorial's charge show (`sim/chargeShow.ts`): the game turns onto
   *  a drone ('aim'), holds fire to a full charge ('hold') and lets go
   *  ('release'); the HUD shows that input held meanwhile. */
  chargeShow: '' as '' | 'aim' | 'hold' | 'release',
  /** Somebody here can freeze Flux: the ice for the screen's edge is made ready (`FrostVignette`). */
  frosty: false,
  /** …and somebody can turn his walk round (`FlipVignette`). */
  flippy: false,
  /** Atlas's current line is a lesson intro: the gold bubble. */
  atlasGold: false,
  /** The tutorial checklist (mission 1): each lesson, done or not. */
  checklist: [] as Array<{ id: string; done: boolean; current: boolean }>,
  /** Kill-cams shown this mission (the counter chip during one). */
  killCams: 0,
  /** Flux's speech bubble (`FluxBubble.vue`): the i18n key of his line,
   *  and a count that grows with each one, so the same line pops again. */
  sayKey: '',
  saySeq: 0,
  /** Atlas's speech bubble (`sim/atlas.ts`, `AtlasBubble.vue`): the i18n key
   *  of its line ('' = none), and a count that grows with each line. */
  atlasKey: '',
  atlasSeq: 0,
  /** Sector / mission title card. */
  titleKey: '',
  titleSub: '',
  titleShownAt: 0,
  /** A Core Master's card stays up while this holds: until the boss can be
   *  hurt (its entrance, `BOSS_INTRO_T`), not on a clock of its own. */
  titleHeld: false,
  /** The card's look: '' a Core Master's, 'challenge' the CHALLENGE label
   *  over a mini-boss's name in gold, 'gate' the same without the label. */
  titleStyle: '' as '' | 'challenge' | 'gate'
})

export type HudTicker = (dt: number) => void
/**
 * The viewport (css px) for the HUD's per-frame code, kept by a resize
 * listener: a ticker that reads `window.innerWidth` after another ticker's
 * style write forces a synchronous layout (#perf-Analysis 2026-12-20: the
 * objective locator's two reads were 2.2 s of an 88 s weak-phone profile).
 */
export const hudView = { w: 1, h: 1 }
/** Probe runs only (`?perfprobe=1`): stage a hint or a lesson to measure it. */
if (isPerfProbeEnabled()) (window as unknown as Record<string, unknown>).__hud = hud
if (typeof window !== 'undefined') {
  const readView = (): void => { hudView.w = window.innerWidth || 1; hudView.h = window.innerHeight || 1 }
  readView()
  window.addEventListener('resize', readView)
}
const tickers = new Set<HudTicker>()
/** Register a per-frame HUD callback (direct DOM writes). Returns a remover. */
/**
 * Per-frame values the HUD paints with direct DOM writes from its ticker —
 * NOT reactive, so a number that changes every frame never re-renders a
 * component. Written by the mission's HUD sync.
 */
export const hudLive = {
  /** Seconds of slide cooldown left, and the full cooldown it started from. */
  slideCd: 0,
  slideCdMax: 1,
  /** Where Atlas's model is on screen (viewport fractions, top-left origin),
   *  for its bubble; `atlasIn` = it is in view. */
  atlasX: 0.14,
  atlasY: 0.3,
  atlasIn: false,
  /** Where the lesson hologram's glyph pins, over its head (px, top-left
   *  origin); `holoOn`: on screen. */
  holoX: 0,
  holoY: 0,
  holoOn: false,
  /** Flux in a Searchlight Drone's light: 0 dark, 0.5 lit, 1 locked on
   *  (`sim/enemies.ts` `spotWarning`); ScreenFx glows the screen's edge. */
  spotLit: 0,
  /** Flux is frozen solid (`sim/mission.ts` `freezePlayer`). */
  frozen: false,
  /** His walk is turned round (`sim/mission.ts` `invertPlayer`): what is left of it, 1 → 0. */
  flipped: 0
}

/** Tickers that MEASURE the DOM run first, while the styles the last frame
 *  painted are still clean: a measure after another ticker's style write
 *  forces a synchronous style recalc (perf trace 2026-12-04: ~13 per frame on
 *  a weak phone). Writers go in the ordinary set. */
const readTickers = new Set<HudTicker>()
export const addHudTicker = (fn: HudTicker, opts: { measuresFirst?: boolean } = {}): (() => void) => {
  const set = opts.measuresFirst ? readTickers : tickers
  set.add(fn)
  return () => { set.delete(fn) }
}
export const tickHud = (dt: number): void => {
  for (const fn of readTickers) fn(dt)
  for (const fn of tickers) fn(dt)
}

/**
 * On weak and very weak devices a mission's HUD moves on every second picture
 * (owner, 2026-12-30). Any change to the page, however small, sends the browser
 * through styles, layers and paint; so all of it falls on the SAME picture:
 * the values for Vue (`hudTurn` before `writeHud`) and the tickers, which get
 * the time of both. `?perf=hudpace-legacy`: every picture.
 */
let turn = false
let owed = 0
/** Does the HUD move on the picture being made? */
export const hudTurn = (): boolean => !turn || !leanOn('hud')
/** A mission's `tickHud`: once a picture, after its `hudTurn`s. */
export const tickHudPaced = (dt: number): void => {
  owed += dt
  const go = hudTurn()
  turn = go
  if (!go) return
  const all = owed
  owed = 0
  tickHud(all)
}

// ─── Transient events (drained by the HUD ticker) ───────────────────────────

export type HudEvent =
  | { t: 'damage'; x: number; y: number; z: number; amount: number; crit: boolean; weak: boolean; toPlayer: boolean }
  /** `danger`: on the kit's dark red-edged plate, cream, longer (a boss's "GET OUT!"). */
  | { t: 'text'; x: number; y: number; z: number; key: string; color: string; params?: Record<string, string | number>; danger?: boolean }
  | { t: 'toast'; key: string; params?: Record<string, string | number>; color?: string; icon?: string }
  | { t: 'flash'; color: string; strength: number }
  | { t: 'hurt'; strength: number }
  /** A shot on a weak spot: the amber "KRANCK!" that wobbles up and pops.
   *  `key` swaps the word, same look (the training drone's "TOO WEAK!"). */
  | { t: 'kranck'; x: number; y: number; z: number; key?: string }
  /** An item found in the mission: its card (`LootCard.vue`). */
  | { t: 'loot'; item: Item }
  /** Skill Chips gained, by a level-up or found: the Chip Lab card (`ChipGain.vue`). */
  | { t: 'chip'; n: number }
  /** A HUD celebration (`state/celebrate.ts`): it plays its own sting. */
  | { t: 'celebrate'; kind: 'levelUp' | 'objective' }

export const hudEvents: HudEvent[] = []
export const pushHud = (e: HudEvent): void => {
  if (hudEvents.length < 64) hudEvents.push(e)
}
