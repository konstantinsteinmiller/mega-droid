import * as playtest from './playtestLog'
import { reactive, watch } from 'vue'
import { app } from './engine/app'
import type { Quest } from './data/quests'
import { rollJob, storyQuest, bossQuest, tutorialQuest, climbJob, climbSectors } from './data/quests'
import { SECTORS, SECTOR_BY_ID } from './data/regions'
import { rollItem, type Item } from './data/items'
import { WEAPONS, type WeaponId } from './data/weapons'
import {
  profile, saveProfile, computeStats, grantXp, readSnapshot, writeSnapshot, type MissionSnapshot, lifetimeXp,
  loadProfile, setSaveSandbox, markStorySeen, noteMissionIncome, startNewGamePlus,
  isCheatedSave
} from './state/profile'
import { hud } from './state/hud'
import { flushSaveNow, saveDataVersion } from '@/use/useSaveStatus'
import { setMusicTrack, startGameMusic } from '@/use/useSound'
import { showMidgameAd } from '@/use/useAds'
import { canShowInterstitial, markInterstitialShown } from '@/use/useAdGate'
import { isAdShowing } from '@/use/useGamePause'
import { triggerHappytime } from '@/use/useCrazyGames'
import { playJingle } from './audio/music'
import { afterPaint } from './engine/slicer'
import { reportRun } from '@/use/useLeaderboard'
import { joinPortalBoard, reportPortalBest } from '@/use/usePortalLeaderboard'
import type { SectorId } from './world/themes'
import { debriefFor, debriefSeen, type DebriefPlan } from './story/debriefScript'
import { hubSceneFor } from './story/vexScenes'
import { loadDebriefLoaderModule } from './lazy'

/**
 * ─── Game flow ───────────────────────────────────────────────────────────────
 *
 * The director between the two modes: a MISSION (the 3D first-person sector)
 * and the HUB (Gauss's lab — missions, gear, circuits). It owns mission
 * start / resume / finish, reward payout, sector unlocks and the job board.
 *
 * Modes are created lazily through the registered factories so this module
 * does not import the heavy mission/hub code itself.
 */

export type Screen = 'boot' | 'mission' | 'hub' | 'intro' | 'ending' | 'debrief'
export type Modal = '' | 'results' | 'defeat' | 'pause' | 'levelUp' | 'controls' | 'englishVoice'

export interface ResultsData {
  quest: Quest
  success: boolean
  xp: number
  bolts: number
  kills: number
  chests: number
  items: Item[]
  levelBefore: number
  levelAfter: number
  seconds: number
  weapon: WeaponId | null
  unlocked: SectorId | null
}

export const flow = reactive({
  screen: 'boot' as Screen,
  modal: '' as Modal,
  /** The pause menu's Abandon closed it: leaving, not resuming (no mouse capture). */
  abandoning: false,
  results: null as ResultsData | null,
  quest: null as Quest | null,
  /** Mission-side counters mirrored for the results screen. */
  levelAtStart: 1,
  /** A mission is being built behind the hub → mission beam overlay. */
  loading: false,
  /** The Master a story mission being built ends with (the loading screen's
   *  boss splash), or '' for a job. */
  loadingBoss: '' as string,
  /** 0..1 progress of that build. */
  loadProgress: 0,
  /** The sector being built (the overlay's label). */
  loadingSector: '' as SectorId | '',
  /** The beam is up for the way back to the Lab (`returnToLab`): while it
   *  builds, and held a moment after (the beam shows on this OR `loading`). */
  loadingLab: false,
  /** A new player's first play, from the intro going live to the first
   *  mission's first moment of control: the portals count it as ONE play
   *  (`use/useGameplayLifecycle.ts`). Never a replay from Options. */
  introPlay: false
})

type MissionFactory = (
  quest: Quest, snapshot: MissionSnapshot | null, onProgress?: (p01: number) => void
) => Promise<import('./engine/app').GameMode>
/**
 * Where Flux turns up in the walkable lab (#173): on its teleporter (a boot,
 * the end of a film), in front of the briefing table (after a debrief: the
 * briefing happens there, and he turns to the door), or on the pedestal he
 * beamed out from (back from that mission).
 */
export type HubArrival = { kind: 'home' } | { kind: 'brief' } | { kind: 'pad'; id: string }
type HubFactory = (arrival: HubArrival) => import('./engine/app').GameMode
/** The intro cutscene (`story/intro.ts`), as far as the flow drives it. */
export interface IntroHandle extends Pick<import('./engine/app').GameMode, 'scene' | 'camera' | 'update' | 'render' | 'dispose' | 'enter'> {
  skip(): void
  /** End it now, without its end callback (a cloud save took over). */
  abort(): void
}
type IntroFactory = (opts: {
  replay: boolean
  onStart: () => void
  onLive: () => void
  onEnd: (skipped: boolean) => void
}) => IntroHandle | Promise<IntroHandle>
/** The ending (`story/ending.ts`), as far as the flow and its layer drive it. */
export interface EndingHandle extends Pick<import('./engine/app').GameMode, 'scene' | 'camera' | 'update' | 'render' | 'dispose' | 'enter'> {
  skip(): void
  advance(): void
  choose(choice: 'ngplus' | 'lab'): void
}
type EndingFactory = (opts: { onEnd: (choice: 'ngplus' | 'lab') => void }) => Promise<EndingHandle>
/** The debrief after a story mission (`story/debrief.ts`, #119), as far as the flow and its layer drive it. */
export interface DebriefHandle extends Pick<import('./engine/app').GameMode, 'scene' | 'camera' | 'update' | 'render' | 'dispose' | 'enter'> {
  skip(): void
  advance(): void
}
type DebriefFactory = (opts: { plan: DebriefPlan; hello: boolean; onEnd: () => void }) => Promise<DebriefHandle>
let missionFactory: MissionFactory | null = null
let hubFactory: HubFactory | null = null
let introFactory: IntroFactory | null = null
let endingFactory: EndingFactory | null = null
let debriefFactory: DebriefFactory | null = null

export const registerModeFactories = (m: MissionFactory, h: HubFactory, i?: IntroFactory, e?: EndingFactory, d?: DebriefFactory): void => {
  missionFactory = m
  hubFactory = h
  introFactory = i ?? null
  endingFactory = e ?? null
  debriefFactory = d ?? null
}

/** The debrief playing now (its layer's buttons and the skip keys drive it). */
export let debriefLive: DebriefHandle | null = null

/**
 * The debrief the save still owes (#119): the last Core Master beaten whose
 * return to the Lab was never told. Read from the SAVE: it used to be a
 * note in memory between the result screen and Continue, and anything that
 * dropped the page in between (a reload, a tab the browser put away) lost
 * the film for good.
 */
export const dueDebrief = (): DebriefPlan | null => {
  const { bosses, seen } = profile.world
  const last = bosses[bosses.length - 1]
  if (!last || seen.includes(debriefSeen(last))) return null
  return debriefFor(last)
}

/** A game that boots into the Lab with a debrief still owed plays it on the
 *  first press there: the browser gives no sound before one, and the film is
 *  voiced. The press itself is spent on it (it opens no menu under the film). */
const oweDebriefAtBoot = (): void => {
  if (typeof window === 'undefined' || !debriefFactory || !dueDebrief()) return
  const go = (e: Event): void => {
    if (flow.screen !== 'hub') { stop(); return }
    if (flow.modal) return
    const plan = dueDebrief()
    stop()
    if (!plan) return
    e.stopPropagation()
    e.preventDefault()
    void startDebrief(plan)
  }
  const stop = (): void => {
    window.removeEventListener('click', go, true)
    window.removeEventListener('keydown', go, true)
  }
  window.addEventListener('click', go, true)
  window.addEventListener('keydown', go, true)
}

/**
 * The debrief (#119): after a story mission's results (and the interstitial,
 * if one was due — never during it), the city from above and Pip's briefing
 * on what comes next; then the Lab. Once per Master and run (New Game+ tells it again), like every story
 * beat; the Vex scene that Master had in the Lab plays inside it and counts
 * as seen. Without the film (a build or a test with no factory), the Lab.
 */
export const startDebrief = async (plan: DebriefPlan): Promise<void> => {
  if (!debriefFactory) { goHub(); return }
  flow.modal = ''
  flow.screen = 'debrief'
  hud.phase = 'done'
  hud.combat = false
  hud.bossName = ''
  // Seen at the start: a quit mid-film never replays it. Pip's welcome is for the very first one.
  const hello = !profile.world.seen.some(s => s.startsWith('debrief:'))
  markStorySeen(debriefSeen(plan.boss))
  void flushSaveNow()
  const vex = hubSceneFor(plan.boss)
  if (vex) markStorySeen(vex.seen)
  // While the film builds, Atlas has the screen (#111): the beam-out's last
  // frame (half a city from above) stayed up all that time.
  let loader: import('./story/debriefLoader').DebriefLoaderMode | null = null
  if (!import.meta.env.VITEST) {
    try {
      const { DebriefLoaderMode } = await loadDebriefLoaderModule()
      loader = new DebriefLoaderMode()
      app.setMode(loader)
      app.setWanted(true)
    } catch { loader = null }
  }
  try {
    const m = await debriefFactory({
      plan,
      hello,
      onEnd: () => {
        debriefLive = null
        void returnToLab({ kind: 'brief' })
      }
    })
    // Both of Atlas's lines heard before the film takes over.
    while (loader && !loader.done) await new Promise(r => setTimeout(r, 100))
    debriefLive = m
    app.setMode(m)
    app.setWanted(true)
  } catch (e) {
    // The film's chunk did not load: the story is not worth a dead end.
    console.warn('[flow] debrief failed to load', e)
    debriefLive = null
    loader?.dispose()
    void returnToLab()
  }
}

/** The ending playing now (its layer's buttons drive it). */
export let endingLive: EndingHandle | null = null
/** The Fortress was just won: the ending follows its results (#102). */
let pendingEnding = false

/**
 * The ending (#102), after the Fortress's results (and the interstitial, if
 * one was due — never during it). Its card offers a New Game+ run or the lab.
 */
export const startEnding = async (): Promise<void> => {
  if (!endingFactory) { goHub(); return }
  flow.modal = ''
  flow.screen = 'ending'
  hud.phase = 'done'
  hud.combat = false
  hud.bossName = ''
  const m = await endingFactory({
    onEnd: (choice) => {
      endingLive = null
      if (!profile.world.seen.includes('ending')) profile.world.seen.push('ending')
      if (choice === 'ngplus') startNewGamePlus()
      saveProfile()
      void returnToLab({ kind: 'home' })
    }
  })
  endingLive = m
  app.setMode(m)
  app.setWanted(true)
}

/**
 * The intro cutscene ships on every build unless the build switches it off
 * (`VITE_APP_INTRO=false`, `story.md` § Decisions), wherever a portal's
 * conversion-to-play drops. A const, so a build without it folds the check.
 */
export const INTRO_ENABLED = import.meta.env.VITE_APP_INTRO !== 'false'

export type BootTarget =
  | { kind: 'mission'; quest: Quest; snapshot: MissionSnapshot | null }
  | { kind: 'hub' }
  | { kind: 'intro' }

/** What the game should boot into (no main menu — straight into a scene). */
export const bootTarget = (introOn: boolean = INTRO_ENABLED): BootTarget => {
  const snap = readSnapshot()
  // A tutorial left before the guided walkthrough existed has no walkthrough
  // progress to resume (and another map): it starts over. Its XP and bolts
  // were banked live.
  const stale = snap?.quest.template === 'tutorial' && !snap.walk
  if (snap && !snap.done && !stale) return { kind: 'mission', quest: snap.quest, snapshot: snap }
  if (!profile.world.tutorialDone) {
    // A first-timer sees the intro once; the tutorial builds behind it. The
    // save is hydrated before the scene boots (main.ts awaits it), so a
    // returning player on a new device reads as returning here.
    // Any snapshot at all (even a stale one) means they have played before.
    if (introOn && !snap && !profile.world.seen.includes('intro')) return { kind: 'intro' }
    return { kind: 'mission', quest: tutorialQuest(), snapshot: null }
  }
  return { kind: 'hub' }
}

// ─── Level-lab test runs (DEV ONLY) ──────────────────────────────────────────

/**
 * The running mission is a test run from the level lab (`views/LevelLab.vue`,
 * whose Play loads `#/?level=…`). It plays on the save sandbox
 * (`setSaveSandbox`): nothing it does is written, so no XP, loot, boss, sector
 * or story step reaches the save, the real resume point stays as it was, and
 * no leaderboard hears of it. It ends back in the lab with the profile re-read
 * from that untouched save. Every use sits behind `import.meta.env.DEV`, so
 * none of this ships.
 */
let testRun = false

export const isTestRun = (): boolean => import.meta.env.DEV && testRun

/** End a test run, if one is on: throw away what it changed in memory. */
export const endTestRun = (): void => {
  if (!import.meta.env.DEV || !testRun) return
  testRun = false
  loadProfile()
  setSaveSandbox(false)
}

/** The level address the boot scene was built for ('' = none, null = no boot
 *  yet). The loader primes the boot scene as the app starts, on whatever route
 *  it is on: opened on `/levels`, that is the first-run intro (or a resume),
 *  and typing a `#/?level=…` address into the same tab is a hash change, not a
 *  load, so the game route would adopt that scene instead of the level. */
let bootAddress: string | null = null

/** DEV: the address now names a level the boot scene was not built for. */
export const bootIsStale = async (hash: string): Promise<boolean> => {
  if (!import.meta.env.DEV || bootAddress === null) return false
  const { levelAddress } = await import('./data/levelCatalog')
  const want = levelAddress(hash)
  return want !== '' && want !== bootAddress
}

let watchingAddress = false
/** DEV: a hash change to another level reloads the page, so the level always
 *  wins over the scene primed for the previous address. */
const watchLevelAddress = (): void => {
  if (watchingAddress || typeof window === 'undefined') return
  watchingAddress = true
  window.addEventListener('hashchange', () => {
    void bootIsStale(location.hash).then((stale) => { if (stale) location.reload() })
  })
}

/** The level a `#/?level=…` address asks for, as the boot target (ahead of a
 *  resume, the intro or the tutorial), with the sandbox on. Null: an ordinary
 *  boot. */
const testBootTarget = async (): Promise<{ kind: 'mission'; quest: Quest; snapshot: null } | null> => {
  endTestRun()
  const { levelFromHash, levelAddress } = await import('./data/levelCatalog')
  bootAddress = levelAddress(location.hash)
  watchLevelAddress()
  const quest = levelFromHash(location.hash)
  if (!quest) return null
  testRun = true
  setSaveSandbox(true)
  return { kind: 'mission', quest, snapshot: null }
}

/** Continue after a test run: no break, straight back to the lab, with the
 *  level still selected (the game route's `?level=…` is the lab's query). */
const leaveTestRun = async (): Promise<void> => {
  flow.modal = ''
  endTestRun()
  const { default: router } = await import('@/router')
  await router.push({ name: 'levels', query: router.currentRoute.value.query })
}

/** Median frame gap (ms) above which the intro is skipped (~ under 40 fps). */
const INTRO_MAX_FRAME_MS = 25
const INTRO_PROBE_FRAMES = 24
const INTRO_PROBE_TIMEOUT_MS = 900

/**
 * A very short probe during the cold load: the median rAF gap over ~24 frames
 * (a hidden tab or no rAF reads as fine; a 900 ms cap bounds the wait, and a
 * probe that cannot even finish in that time counts as a weak device).
 * The first frames are dropped, since they carry the page's own startup work.
 */
let introProbe: () => Promise<boolean> = () => new Promise((resolve) => {
  if (typeof requestAnimationFrame !== 'function' || typeof document === 'undefined' || document.hidden) return resolve(true)
  const gaps: number[] = []
  let last = 0
  const verdict = (): boolean => {
    const g = gaps.slice(3).sort((a, b) => a - b)
    if (g.length < 4) return false
    return g[g.length >> 1] <= INTRO_MAX_FRAME_MS
  }
  let done = false
  const timer = setTimeout(() => { done = true; resolve(verdict()) }, INTRO_PROBE_TIMEOUT_MS)
  const tick = (now: number): void => {
    if (done) return
    if (last) gaps.push(now - last)
    last = now
    if (gaps.length >= INTRO_PROBE_FRAMES) { done = true; clearTimeout(timer); resolve(verdict()); return }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})

/** For tests: replace the frame probe. */
export const __setIntroProbe = (f: () => Promise<boolean>): void => { introProbe = f }

/** Build the first scene (a resumed mission, the tutorial or the hub). Async:
 *  a mission build is time-sliced so the boot loader keeps moving. */
export const createBootMode = async (onProgress?: (p01: number) => void): Promise<import('./engine/app').GameMode> => {
  // The portal's OWN leaderboard (Playgama's SaaS board, when the build carries
  // one): a player with no row yet joins it on arrival — a first-timer as its
  // last row, a returning player at their lifetime XP. Once per player, never
  // awaited, a no-op on every build without a portal board. The save is
  // hydrated by now (main.ts awaits it before the App mounts).
  if (!isCheatedSave()) void joinPortalBoard(lifetimeXp())
  let t = (import.meta.env.DEV && await testBootTarget()) || bootTarget(INTRO_ENABLED && !!introFactory)
  // A weak device would stutter through the cutscene: a short frame probe
  // decides, and a failing device goes straight to the tutorial.
  if (t.kind === 'intro' && !(await introProbe())) {
    performance.mark('boot:intro-skipped-weak-device')
    t = { kind: 'mission', quest: tutorialQuest(), snapshot: null }
  }
  if (t.kind === 'intro') {
    const m = await beginIntro(false)
    onProgress?.(1)
    return m
  }
  if (t.kind === 'mission') {
    flow.quest = t.quest
    flow.screen = 'mission'
    flow.levelAtStart = profile.level
    setMusicTrack(t.quest.sector)
    return missionFactory!(t.quest, t.snapshot, onProgress)
  }
  flow.screen = 'hub'
  hud.phase = 'hub'
  setMusicTrack('hub')
  const h = hubFactory!({ kind: 'home' })
  onProgress?.(1)
  oweDebriefAtBoot()
  return h
}

// ─── The intro cutscene ──────────────────────────────────────────────────────
//
// It is the loader (`story.md` § Intro): the cutscene's set is the boot scene
// (the splash leaves as it starts, so a portal's first-load ad lands before
// shot 1 and the cutscene waits frozen under it), and the tutorial builds
// BEHIND it while it plays. At the flash the tutorial takes over with its own
// beam-in; if the build is not done yet — or the player skipped early — the
// mission beam overlay (`MissionLoading`) holds until it is. Skipping never
// costs time, and nobody who watches sees a frozen frame.

interface Behind {
  quest: Quest
  build: Promise<import('./engine/app').GameMode>
  mode: import('./engine/app').GameMode | null
}
/** The tutorial building behind the intro. */
let behind: Behind | null = null
let introLive: IntroHandle | null = null
let stopCloudWatch: (() => void) | null = null

/** When the first-run intro went live (ms), for its seen time; 0 when none. */
let introLiveAt = 0
/** `VITE_APP_SHORTENED_INTRO` (read here too: the intro module loads lazily). */
const SHORT_INTRO_ON = String(import.meta.env.VITE_APP_SHORTENED_INTRO ?? '').toLowerCase() === 'true'

/** Make the intro the scene (the boot, or a replay from Options). */
const beginIntro = async (replay: boolean): Promise<IntroHandle> => {
  flow.screen = 'intro'
  flow.modal = ''
  hud.phase = 'boot'
  // The intro's own score starts when the cutscene goes live (`IntroMode.enter`).
  const m = await introFactory!({
    replay,
    onStart: () => {
      performance.mark('boot:intro-start')
      if (!replay) buildBehindIntro()
    },
    // The start gate (#Event-Analysis P1): shown, and pressed.
    onGate: (after) => {
      if (replay) return
      if (after === undefined) playtest.gateShown()
      else playtest.gatePressed(after)
    },
    // The film runs (the start gate, if there was one, has been pressed).
    onLive: () => {
      flow.introPlay = !replay
      if (!replay) { introLiveAt = performance.now(); playtest.introStart(SHORT_INTRO_ON) }
    },
    onEnd: (skipped) => {
      if (!replay && introLiveAt > 0) playtest.introEnd(skipped ? 'skip' : 'end', (performance.now() - introLiveAt) / 1000)
      introLiveAt = 0
      void finishIntro(replay, skipped)
    }
  })
  introLive = m
  return m
}

const buildBehindIntro = (): void => {
  if (behind || !missionFactory) return
  const quest = tutorialQuest()
  flow.loadProgress = 0
  const b: Behind = { quest, mode: null, build: null as unknown as Behind['build'] }
  b.build = missionFactory(quest, null, (p) => { flow.loadProgress = p }).then((m) => {
    b.mode = m
    performance.mark('boot:tutorial-built')
    return m
  })
  behind = b
  watchCloudDuringIntro()
}

/**
 * A cloud save that arrives mid-intro with progress on it ends the intro: the
 * player has been here before (on another device). Whatever the save says to
 * boot into takes over, and the tutorial built behind is thrown away.
 */
const watchCloudDuringIntro = (): void => {
  stopCloudWatch?.()
  stopCloudWatch = watch(saveDataVersion, () => {
    if (flow.screen !== 'intro' || !introLive) return
    const t = bootTarget(false)
    if (t.kind === 'mission' && t.quest.template === 'tutorial' && !t.snapshot) return
    stopCloudWatch?.()
    stopCloudWatch = null
    void abandonIntro(t)
  })
}

const dropBehind = (): void => {
  const b = behind
  behind = null
  if (b) void b.build.then(m => m.dispose(), () => {})
}

const abandonIntro = async (t: BootTarget): Promise<void> => {
  introLive?.abort()
  introLive = null
  flow.introPlay = false
  dropBehind()
  markStorySeen('intro')
  performance.mark('boot:intro-end')
  if (t.kind === 'mission') await startMission(t.quest, t.snapshot)
  else goHub()
}

/** The intro ended (watched or skipped): record it, then hand over. */
const finishIntro = async (replay: boolean, _skipped: boolean): Promise<void> => {
  introLive = null
  stopCloudWatch?.()
  stopCloudWatch = null
  performance.mark('boot:intro-end')
  markStorySeen('intro')
  void flushSaveNow()
  if (replay) {
    await returnToLab()
    return
  }
  if (!behind) buildBehindIntro()
  const b = behind!
  // The sector's music now, even if the build still holds the beam overlay.
  setMusicTrack(b.quest.sector)
  if (!b.mode) {
    // Still building: the mission beam overlay holds until it is ready.
    flow.loadingSector = b.quest.sector
    flow.loading = true
  }
  try {
    const m = await b.build
    if (behind !== b) return
    behind = null
    flow.quest = b.quest
    flow.modal = ''
    flow.results = null
    flow.levelAtStart = profile.level
    flow.screen = 'mission'
    setMusicTrack(b.quest.sector)
    startGameMusic()
    app.setMode(m)
    app.setWanted(true)
  } catch (e) {
    console.error('[intro] tutorial build failed', e)
    behind = null
    flow.loading = false
    await startMission(b.quest)
  } finally {
    flow.loading = false
  }
}

/** Options → Replay intro (the hub only). It ends back in the hub. */
export const replayIntro = (): void => {
  if (!introFactory || flow.screen !== 'hub' || flow.loading) return
  void beginIntro(true).then((m) => {
    if (flow.screen !== 'intro') { m.abort(); return }
    app.setMode(m)
    app.setWanted(true)
  })
}

/** For tests: forget the intro's state between cases. */
export const __resetIntro = (): void => {
  stopCloudWatch?.()
  stopCloudWatch = null
  behind = null
  introLive = null
}

/**
 * Hub → mission. The sector is built BEHIND the beam overlay (`flow.loading`),
 * time-sliced so the lab keeps animating and the bar keeps filling, and the
 * mission only takes over once it is complete, shaders included. A Deploy tap
 * therefore answers at once instead of freezing the hub for the whole build.
 */
/** The weapon a mission copied from its boss the moment it fell (`copyBossWeapon`):
 *  the results still name it as new, though it is owned already by then. */
let copiedNow: WeaponId | null = null

/**
 * The boss is down: its weapon is Flux's at once (#D26), equipped in the
 * first slot for the lesson behind the arena. The results screen still
 * reports it as the new weapon. Returns whether it was new.
 */
export const copyBossWeapon = (id: WeaponId): boolean => {
  const fresh = grantWeapon(id) === id
  if (fresh) copiedNow = id
  const s = profile.hero.slots
  if (s[0] !== id) {
    if (s[1] === id) s[1] = s[0]
    s[0] = id
  }
  return fresh
}

/** Breaks between levels only from the Frost Master's level on (#Event-
 *  Analysis 2026-12-05: the first break, right after the tutorial, met the
 *  players who quit at minute 5). Before that: no interstitial at all. */
export const FIRST_BREAK_BOSS = 'blazeMaster'
const breaksUnlocked = (): boolean => profile.world.bosses.includes(FIRST_BREAK_BOSS)

export const startMission = async (quest: Quest, snapshot: MissionSnapshot | null = null): Promise<void> => {
  if (!missionFactory || flow.loading) return
  copiedNow = null
  flow.loading = true
  flow.loadingLab = false
  flow.loadProgress = 0
  flow.loadingSector = quest.sector
  flow.loadingBoss = quest.template === 'stage' || quest.template === 'boss' ? SECTOR_BY_ID[quest.sector].boss : ''
  try {
    // The beam is on screen before the build starts, and the lab stops
    // drawing behind it: the build gets the whole CPU (the overlay covers
    // the last frame, which simply stays put).
    await afterPaint()
    app.setWanted(false)
    const m = await missionFactory(quest, snapshot, (p) => { flow.loadProgress = p })
    // The break between levels (#ads): the level is built, the player has not
    // played a frame of it. A resume (reload mid-mission) is no new level.
    // `showMidgameAd` freezes the loop and the audio, and the music starts
    // only after it, so the ad's hard stop cannot silence the level.
    if (!snapshot && !(import.meta.env.DEV && testRun) && breaksUnlocked() && canShowInterstitial()) {
      markInterstitialShown()
      playtest.breakBefore(playtest.missionKey(quest))
      await showMidgameAd()
    }
    await waitForAdGate()
    flow.quest = quest
    flow.modal = ''
    flow.results = null
    flow.levelAtStart = profile.level
    flow.screen = 'mission'
    setMusicTrack(quest.sector)
    startGameMusic()
    app.setMode(m)
  } finally {
    app.setWanted(true)
    flow.loading = false
  }
}

/** "Retry from checkpoint": the mission again, from that snapshot. */
export const retryFromSnapshot = async (s: MissionSnapshot): Promise<void> => {
  flow.modal = ''
  await startMission(s.quest, s)
}

/** The pedestal the last deploy left from (`deployFromPad`): back from that
 *  mission, Flux lands on it. Spent by the next `goHub`. */
let lastPad: string | null = null

/** A pedestal's Deploy (#173): remember where Flux left from, then go. */
export const deployFromPad = (pad: string, quest: Quest): Promise<void> => {
  lastPad = pad
  return startMission(quest)
}

export const goHub = (arrival?: HubArrival): void => {
  if (!hubFactory) return
  const at: HubArrival = arrival ?? (lastPad ? { kind: 'pad', id: lastPad } : { kind: 'home' })
  lastPad = null
  flow.modal = ''
  flow.introPlay = false
  flow.screen = 'hub'
  hud.phase = 'hub'
  hud.combat = false
  hud.targetName = ''
  hud.bossName = ''
  setMusicTrack('hub')
  startGameMusic()
  const h = hubFactory(at)
  app.setMode(h)
  app.setWanted(true)
  ensureJobs()
}

/** The shortest the Lab-return beam stays up: long enough to be seen. */
export const LAB_LOADER_MIN_MS = 700

/**
 * Mission / debrief → Lab (#Mini1: the mini-game on every load). The Lab
 * builds behind the same beam overlay as a deploy (`flow.loading`), and the
 * beam goes as soon as it is built, held only to `LAB_LOADER_MIN_MS` so it
 * does not flash. Resolves once the Lab has the screen (not the hold).
 */
export const returnToLab = async (arrival?: HubArrival): Promise<void> => {
  if (!hubFactory || flow.loading) { goHub(arrival); return }
  const t0 = performance.now()
  flow.loading = true
  flow.loadingLab = true
  flow.loadProgress = 0
  flow.loadingSector = ''
  flow.loadingBoss = ''
  try {
    await afterPaint()
    goHub(arrival)
    flow.loadProgress = 1
  } finally {
    // Built: the Lab is live (a Deploy answers at once); only the label
    // keeps the beam up for the rest of the hold. `startMission` takes over.
    flow.loading = false
    const left = LAB_LOADER_MIN_MS - (performance.now() - t0)
    if (left > 0) setTimeout(() => { if (!flow.loading) flow.loadingLab = false }, left)
    else flow.loadingLab = false
  }
}

// ─── Rewards ─────────────────────────────────────────────────────────────────

export interface MissionTally {
  xp: number
  bolts: number
  kills: number
  chests: number
  items: Item[]
  seconds: number
}

/** Mission over (success = objective done and beamed out). XP and bolts from
 *  kills were already granted live; this pays the QUEST reward on top, saves,
 *  and reveals the results. The interstitial no longer runs here or on
 *  Continue: it plays when the NEXT level has loaded (`startMission`). */
export const finishMission = async (success: boolean, tally: MissionTally): Promise<void> => {
  const quest = flow.quest
  if (!quest) return
  const levelBefore = flow.levelAtStart
  let xp = tally.xp
  let bolts = tally.bolts
  const items = [...tally.items]
  let weapon: WeaponId | null = null
  let unlocked: SectorId | null = null
  profile.stats.missions++
  if (success) {
    xp += quest.reward.xp
    bolts += quest.reward.bolts
    grantXp(quest.reward.xp)
    profile.bolts += quest.reward.bolts
    noteMissionIncome(bolts)
    profile.questsDone++
    const it = rollItem((quest.seed ^ 0xa11) >>> 0, quest.level, { bias: quest.reward.rarityBias, rarity: quest.reward.guaranteed })
    profile.inv.items.push(it)
    profile.inv.fresh.push(it.id)
    items.push(it)
    if (quest.template === 'tutorial') {
      profile.world.tutorialDone = true
    }
    // The tutorial IS the Scrapyard's story mission: its mini-boss (the
    // Scrapper) counts as that sector's Core Master.
    if (quest.kind === 'story') {
      const sector = SECTOR_BY_ID[quest.sector]
      if (!profile.world.bosses.includes(sector.boss)) {
        // The Fortress (Vex and the Grand Master) won: the ending follows.
        // Its first fall in a run only: a rematch on its pedestal is a fight,
        // not the end of the story again.
        if (quest.sector === 'fortress') pendingEnding = true
        profile.world.bosses.push(sector.boss)
        profile.story++
        // The story moves on: its debrief follows the results, once per run
        // (`dueDebrief` reads it off the save). A Master's FIRST fall in a
        // run owes it whatever the flags say: a "seen" left over from an
        // earlier run (a New Game+ begun before its flags were cleared, a
        // migration) used to swallow every debrief of the run.
        const stale = debriefSeen(sector.boss)
        if (profile.world.seen.includes(stale)) profile.world.seen = profile.world.seen.filter(s => s !== stale)
        const w = (Object.values(WEAPONS).find(d => d.from === sector.boss))
        if (w) weapon = grantWeapon(w.id) ?? (copiedNow === w.id ? w.id : null)
        const next = SECTORS.find(s => s.after === sector.id)
        if (next && !profile.world.unlocked.includes(next.id)) {
          profile.world.unlocked.push(next.id)
          unlocked = next.id
        }
      }
    }
    if (quest.kind === 'job') {
      profile.quests.jobs = profile.quests.jobs.filter(j => j.id !== quest.id)
    }
  } else {
    profile.stats.deaths++
    if (quest.kind === 'story') profile.quests.storyAttempts[quest.id] = (profile.quests.storyAttempts[quest.id] ?? 0) + 1
  }
  profile.stats.playSeconds += Math.round(tally.seconds)
  writeSnapshot(null)
  ensureJobs()
  saveProfile()
  // Level exit once the special-weapon tutorial is done: a checkpoint push
  // (paced to the portal's 30 s write limit). Before that the plain save above
  // rides the autosave.
  if (profile.world.tutorialDone) void flushSaveNow()
  const results: ResultsData = {
    quest, success, xp, bolts, kills: tally.kills, chests: tally.chests, items, levelBefore,
    levelAfter: profile.level, seconds: tally.seconds, weapon, unlocked
  }
  // No ad of our own here (it plays when the next level loads), but an ad another
  // placement started may still be up, and the results must not open under it.
  await waitForAdGate()
  flow.results = results
  if (success) triggerHappytime()
  playJingle(success ? 'victory' : 'defeat')
  flow.modal = 'results'
  // A level-lab test run posts nowhere: its XP is thrown away on the way out.
  if (import.meta.env.DEV && testRun) return
  // A save a dev cheat touched (`cheatPanel.ts`) posts no score anywhere.
  if (isCheatedSave()) return
  // The leaderboard, AFTER the result screen is up and never awaited: it is a
  // decoration on a game that works without it, and a captive-portal wifi
  // login must not stand between the player and their rewards. Lifetime XP
  // also grew on a defeat (kills pay live), so both outcomes report; `force`
  // makes the number a mission ended on always land.
  void reportRun(lifetimeXp(), profile.level, { force: true })
  // …and to the portal's own board. The score is lifetime XP, which only ever
  // grows and grows on a defeat too, so every mission end is a moment a new
  // best can exist; `reportPortalBest` posts only when it beats what the portal
  // already accepted. On YouTube Playables (same archive) Bridge forwards it as
  // `ytgame.engagement.sendScore` — the same number the save holds.
  void reportPortalBest(lifetimeXp())
}

/** Longest we hold a screen for an ad that another placement left on screen.
 *  The provider caps its own waits; this only guards the gate. */
const AD_GATE_WAIT_MS = 8000

/**
 * Wait until no ad is up. An ad started by another placement (the QA trigger,
 * the first-load ad) may still be showing, and opening a screen under it would
 * put the ad on top of that screen.
 */
const waitForAdGate = async (): Promise<void> => {
  const t0 = Date.now()
  while (isAdShowing.value && Date.now() - t0 < AD_GATE_WAIT_MS) {
    await new Promise((r) => setTimeout(r, 100))
  }
}

/** Autosave cadence: the player's progress is saved every 30 s (and the push to
 *  the portal's `sdk.data` is itself paced to at most one write per 30 s). */
export const AUTOSAVE_MS = 30_000
let autosaveTimer: ReturnType<typeof setInterval> | null = null
export const startAutosave = (): void => {
  if (autosaveTimer || import.meta.env.VITEST) return
  autosaveTimer = setInterval(() => {
    if (document.visibilityState === 'hidden' || flow.loading) return
    if (flow.screen !== 'mission' && flow.screen !== 'hub') return
    if (import.meta.env.DEV && testRun) return
    saveProfile()
    void flushSaveNow()
  }, AUTOSAVE_MS)
}
startAutosave()

/** True from Continue until the hub is up, so a double tap asks for one ad. */
let leavingResults = false

/**
 * Continue on the result screen: close it and go home (or on to the debrief /
 * ending). No interstitial here: the break moved to the start of the next
 * level (`startMission`). An ad another placement left up still finishes first.
 */
export const leaveResults = async (): Promise<void> => {
  if (import.meta.env.DEV && testRun) return leaveTestRun()
  if (leavingResults) return
  leavingResults = true
  flow.modal = ''
  try {
    await waitForAdGate()
  } finally {
    leavingResults = false
    const debrief = dueDebrief()
    if (pendingEnding) {
      pendingEnding = false
      void startEnding()
    } else if (debrief) void startDebrief(debrief)
    else await returnToLab()
  }
}

const grantWeapon = (id: WeaponId): WeaponId | null => {
  if (profile.hero.weapons.includes(id)) return null
  profile.hero.weapons.push(id)
  if (!profile.hero.slots[0]) profile.hero.slots[0] = id
  else if (!profile.hero.slots[1]) profile.hero.slots[1] = id
  return id
}

// ─── Job board ───────────────────────────────────────────────────────────────

/** The one-time flag (in `profile.tips`) that the first climb was put on the
 *  board. A flag rather than a save field: old saves load as they are. */
const CLIMB_OFFERED = 'climbOffered'

/** Sectors a Tower Run may roll in right now: their boss is down. */
const climbsNow = () => climbSectors(profile.world.unlocked, profile.world.bosses)

/**
 * The job board opens once the Flame Master is down (#120), or on New Game+.
 * Before that the Lab offers the story alone: a playtester took two jobs in
 * the Scrapyard instead of the Flame Master's stage, never saw the
 * platforming, and got bored of the labyrinths.
 */
export const jobsOpen = (): boolean =>
  profile.world.ngPlus > 0 || profile.world.bosses.includes(SECTOR_BY_ID.blaze.boss)

/**
 * Keep three jobs on the board, drawn from the unlocked sectors, once it is
 * open (`jobsOpen`). The first time a climb becomes possible one is put on
 * the board — the newest job makes way for it — so nobody has to reroll to
 * find out the tower exists. After that it rolls like any other job.
 */
export const ensureJobs = (): void => {
  if (!jobsOpen()) return
  const q = profile.quests
  const sectors = profile.world.unlocked
  const climbs = climbsNow()
  while (q.jobs.length < 3) {
    q.jobSeed = (q.jobSeed * 1103515245 + 12345) >>> 0
    q.jobs.push(rollJob(q.jobSeed, sectors, profile.level, climbs, profile.world.ngPlus))
  }
  if (climbs.length && !profile.tips[CLIMB_OFFERED]) {
    profile.tips[CLIMB_OFFERED] = true
    if (!q.jobs.some(j => j.template === 'climb')) {
      q.jobSeed = (q.jobSeed * 1103515245 + 12345) >>> 0
      q.jobs[q.jobs.length - 1] = climbJob(q.jobSeed, climbs, profile.level, profile.world.ngPlus)
    }
  }
}

export const rerollJob = (id: string): void => {
  const q = profile.quests
  const i = q.jobs.findIndex(j => j.id === id)
  if (i < 0) return
  q.jobSeed = (q.jobSeed * 1103515245 + 12345) >>> 0
  q.jobs[i] = rollJob(q.jobSeed, profile.world.unlocked, profile.level, climbsNow(), profile.world.ngPlus)
  saveProfile()
}

export const storyFor = (sector: SectorId): Quest | null => {
  const s = SECTOR_BY_ID[sector]
  if (!profile.world.unlocked.includes(sector)) return null
  // The Scrapyard's story mission IS the tutorial: until it is finished the
  // card replays it, so abandoning it never skips the walkthrough.
  const tutorial = tutorialQuest()
  if (sector === tutorial.sector && !profile.world.tutorialDone) return tutorial
  if (profile.world.bosses.includes(s.boss)) return null
  return storyQuest(s, profile.level, profile.quests.storyAttempts[`story_${sector}`] ?? 0, profile.world.ngPlus)
}

/**
 * A secured sector's pedestal (#173): its story mission again, for its XP,
 * bolts and loot. Its Master stays beaten and the story does not move (no
 * debrief, no unlock, no ending). The Scrapyard's story mission was the
 * tutorial, which is not played twice: its rematch is the labyrinth to the
 * Scrapper (`bossQuest`, as on New Game+). Each rematch draws a new map.
 */
export const replayFor = (sector: SectorId): Quest | null => {
  const s = SECTOR_BY_ID[sector]
  if (!profile.world.bosses.includes(s.boss)) return null
  const n = profile.questsDone + 1
  return sector === 'scrapyard'
    ? bossQuest(s, profile.level, n, profile.world.ngPlus)
    : storyQuest(s, profile.level, n, profile.world.ngPlus)
}

/** The mission on a pedestal (#173): a job pad's job, a sector's story
 *  mission while its Master stands, its rematch once it fell; null for a
 *  locked one. */
export const padQuest = (id: string): Quest | null => {
  if (id.startsWith('job')) return profile.quests.jobs[Number(id.slice(3))] ?? null
  if (!id.startsWith('story:')) return null
  const s = id.slice(6) as SectorId
  return storyFor(s) ?? replayFor(s)
}

/** The briefing the table replays (#173): the debrief of the last Master
 *  that has one, or null before the first. */
export const briefingToReplay = (): DebriefPlan | null => {
  const b = profile.world.bosses
  for (let i = b.length - 1; i >= 0; i--) {
    const plan = debriefFor(b[i]!)
    if (plan) return plan
  }
  return null
}

export const statsNow = () => computeStats()
