import { FloorTell } from '../fx/floorTell'
import { Foresight, aimYaw } from './foresight'
import { SKILL_START, pauseMul } from './skill'
import { ngHpMul, ngTempo, ngFollowUp } from './ngPlus'
import { bossTempoMul, nextBossTempo, tempoExempt } from './bossTempo'
import { planDecor } from '../world/decor'
import { breakDecor, decorTargets, decorHit, DECOR_BOLTS, type DecorDrop, type DecorTarget } from './decorBreak'
import { RoomCrane, CRANE_G } from './roomCrane'
import { SkyDrop, bringTime, type CrateBringer } from './skyDrop'
import { RepairCrews } from './repairDrones'
import { SQUASH_HAZARDS, SQUASH_DUR, SQUASH_LIFT, SQUASH_SPRING, SQUASH_FLAT_W, SQUASH_FLAT_Y, squashY } from './squash'
import {
  Scene, PerspectiveCamera, Fog, HemisphereLight, DirectionalLight, Color, Vector3, Vector2,
  Mesh, CylinderGeometry, MeshBasicMaterial, AdditiveBlending, DoubleSide, Group, AmbientLight,
  Frustum, Matrix4, Sphere, WebGLRenderTarget, Quaternion, Euler, Shape, ShapeGeometry, type Object3D, Box3
} from 'three'
import { BOSS_WARM_R, bossDrawables, drawAlone } from './bossWarm'
import { screenTarget } from '../engine/screenTarget'
import { ReadAhead, filesAhead } from './readAhead'
import { FIGURE_FACES } from '../models/hdFiles'
import { BOSS_WARM_LEGACY, compileAhead } from '../engine/compileAhead'
import type { GameMode } from '../engine/app'
import { buildCityscape, CITY_BAKED, type Cityscape } from '../world/cityscape'
import { inRoundRoom } from '../world/roundRoom'
import { batchDoors, type DoorBatch } from '../models/doorBatch'
import { buildMoltenCore, type MoltenCore } from '../models/moltenCore'
import { weakSpotUnderRay } from '../data/weakspots'
import { AtlasDirector, atlasKey, leapLineAllowed, type AtlasTick, type AtlasLine, type AtlasMemory } from './atlas'
import { buildAtlas, animateAtlas } from '../models/atlas'
import { playVoice, playVoiceSoon, prefetchVoice } from '../audio/voice'
import { bark, barkFor, preloadBarks } from '../audio/barks'
import { Scene as StoryScene, markVexSeen, vexSeen, prefetchScene, VEX_BOSS_KEY, type Beat, type ScenePlace } from '../story/vexScene'
import {
  presentBeats, freedBeats, voltHackBeats, fortressBeats, mk1IntroBeats, mk1SignalBeats, mk1DefeatBeats,
  MK1_INTRO_HOLD, MK1_SIGNAL_HOLD, MK1_CALL
} from '../story/vexScenes'

/** The pinned locator (#119): its fade (s) and height over the floor (m). */
const PIN_FADE = 0.3
const PIN_HEIGHT = 2.7
/** The Scrapper's chest over its feet, in its rig's units (`buildScrapper`): its clones hop out there. */
const SCRAPPER_CHEST_Y = 1.64
/** Main-thread budget per frame for streaming the city in (ms). */
const CITY_STREAM_MS = 3
import { getRenderer, fovForAspect } from '../engine/renderer'
import type { Input } from '../engine/input'
import { consumeEdges, touchFirst } from '../engine/input'
import { generateMap, type MapData, type SecretSpec, CELL, WALL_H, pitKindOf, roofAt } from '../world/levelGen'
import { raiseSpiderHall } from '../world/spiderHall'
import { createBuildSlicer, createFrameSlicer, createSlicer, type Slice } from '../engine/slicer'
import { botHook } from '../bot/hook'
import { fightHook } from '../dev/hook'
import { createNav, moveCircle, slipCorner, isSolidAt, hasLineOfSight, seesFoe, floorAt, findPath, type Nav, type Slab } from '../world/nav'
import { buildSlideMarks } from '../fx/slideMarks'
import { buildLevel, buildWallPlug, doorFramePos, SKY_FAR, type LevelMeshes } from '../world/levelMesh'
import { roomSightSteps } from '../world/roomSight'
import { buildRank, nextToBuild } from '../world/buildOrder'
import { THEMES, type Theme, type SectorId } from '../world/themes'
import { buildDoor, buildTeleporter, eyeBlink, type DoorMesh, type PadMesh } from '../models/props'
import {
  buildViewmodel, buildFlux, animateHeroIdle, animateHeroVictory, animateHeroWalk, animateHeroHop, easeHero, heroFeet, type Viewmodel
} from '../models/hero'
import { buildExitDrone, poseExitDrone, type ExitDroneView } from '../models/exitDrone'
import { pose, type Rig } from '../models/kit'
import { GOLEM_CRATE } from '../models/enemies'
import { figureRig } from '../models/figureRigs'
import { newMotion, type EnemyMotion } from '../models/motion'
import { PAL, RARITY_COLOR as RARITY_HEX } from '../models/palette'
import {
  EYE_H, PLAYER_R, WALK_SPEED, ACCEL, PATH_SPEED, LOOK_TOUCH, LOOK_MOUSE, LOOK_LOCK, PITCH_MIN, PITCH_MAX, PITCH_MAX_HALL,
  DOOR_OPEN_DIST, DOOR_OPEN_SPEED, TURN_RATE
} from './constants'
import { hud, hudLive, hudTurn, tickHudPaced, pushHud } from '../state/hud'
import { feedDamage } from '../state/damageFeed'
import type { CombatPlayer, Enemy, PickupKind, Shot } from './world'
import type { EnemyKind } from '../models/enemies'
import { CombatSystem, blockCut, type CombatHost } from './combat'
import { updateEnemy, syncEnemyVisual, parryWindow, wake, wakeGolem, createEnemy, keepsHome, settle, shove, keepClear, spotWarning, drowse, keepBigOffPlayer, markerOwnerGone, hopperLeapTime, pounce, slowAi, aiStep, AI_SLOW_STEP, NAP_STEP, FAR_HOT, STOP_ROOMS, mayStop, stopStep, napping, farSeen, farStep, farAlpha, farEnd, shadeLeaping, steady } from './enemies'
import { FIRE_ON_ICE } from './iceGolem'
import { spawnEncounters, spawnTutorial, roomLeash, FIRST_BULWARK_HP, TUTORIAL_HP_MUL, type EncounterTable } from './spawn'
import { makeVoltlings, wavesDue } from './voltlings'
import { baseStats, chargeInfo, chargeMul, type ChargeInfo, type PlayerStats } from './stats'
import { ChargeShow, showHoldFor } from './chargeShow'
import { TutorialOpening, OVER_H, OPENING_LEAD, type ShipWay } from './tutorialOpening'
import { ChestLift, storeLiftSpot, fullyIn } from './chestLift'
import { Particles } from '../fx/particles'
import { FloorMarkers, ShockRings, makeBlobShadow, shadowBatch } from '../fx/markers'
import type { DrawBatch } from '../fx/drawBatch'
import { oneDraw } from '../models/oneDraw'
import { leanOn } from '../engine/leanTier'
import { FrostWave } from '../fx/frostWave'
import { FireWave } from '../fx/fireWave'
import { VoltWave } from '../fx/voltWave'
import { WindWave } from '../fx/wind'
import { MagnetWave } from '../fx/magnetWave'
import { FLOOD_DEEP, TideWave } from '../fx/tideWave'
import { ScrapWave } from '../fx/scrapWave'
import { NeonWave } from '../fx/neonWave'
import { RotorWave } from '../fx/rotorWave'
import { DrillWave } from '../fx/drillWave'
import { VexWave } from '../fx/vexWave'
import { ShadowCopies } from './shadowCopies'
import { ObjectiveTrail, type TrailInput, createTrailPath, buildTrailPath, projectOnPath } from '../fx/objectiveTrail'
import { sfx } from '../audio/sfx'
import { setMusicTrack } from '@/use/useSound'
import { Coach, type CoachContext, type HintView } from './coach'
import { LessonDirector, roomAt, type LessonTick } from './lessons'
import { Walkthrough, planWalkthrough, doorwayOf, helperSpot, ambushSpots, roomHoloSpot, type HoloSpot, type WalkChest, type WalkPlan, type WalkGate, type GelPlan, type WalkNeed, STRAGGLE_AFTER } from './walkthrough'
import { StrandedClock, exitStalled, strayGuards } from './lockSafety'
import { DoorPrompt, IDLE_RANGE, CLOSE_RANGE, type DoorTick } from './doorPrompt'
import { TrapSystem, planTraps, type TrapTick } from './traps'
import { buildTrapView } from '../models/traps'
import { chargeHum } from '../audio/synth'
import { isBoardRun, questMap, type Quest } from '../data/quests'
import { hasChallengeRoom, mastersBeaten } from '../data/challenge'
import { ChallengeRun, type ChallengeReward } from './challenge'
import { GateBoss } from './gateBoss'
import type { View } from './stageFeatures'
import { fightShowOn, liteDecor } from '../engine/sceneTier'
import { CrimsonRun, type CrimsonFight } from './crimsonRooms'
import { createMiniBoss, dressMiniBoss, updateMiniBoss, syncMiniBoss, miniBossDied, MINI_SHATTER_AT } from './miniBosses'
import { miniBossFor } from './miniBoss/registry'
import { SECTOR_BY_ID } from '../data/regions'
import { flushSaveNow } from '@/use/useSaveStatus'
import { MissionObjects, CHEST_DY, objectiveLine, type Chest, type Crate, type Core, type ObjectiveHost } from './objectives'
import {
  profile, grantXp, saveProfile, claimGiftTank, grantSkillChip, computeStats, writeSnapshot, retryPointOf, xp01, heroColors, markTip, type MissionSnapshot
} from '../state/profile'
import { rollItem, type Item } from '../data/items'
import { flow, finishMission, retryFromSnapshot, copyBossWeapon } from '../flow'
import { showBanner, clearBanner } from '../state/banner'
import { DEFEAT_DELAY, SINK_S } from './respawn'
import { armOutlineWatch } from '../engine/outlineWatch'
import { trimFits } from '../engine/trimWatch'
import { bareTier } from '../engine/bareTier'
import { armBareWatch, barePlaying } from '../engine/bareWatch'
import { updateVisibleWorld, MATRIX_LEGACY, TWOPASS_LEGACY, onePass } from '../engine/visibleMatrices'
import { keepPrograms } from '../engine/programKeeper'
import { qualityStep, ladderPlaying, ladderRoomEntry, LADDER_LEGACY } from '../engine/qualityLadder'
import { isolateSceneMaterials } from '../models/toon'
import { playfieldOffset } from '../engine/smallPlayfield'
import * as playtest from '../playtestLog'
import { guardAction } from './bossGuard'
import { HIDDEN_WAY_KEY, HIDDEN_WAY_XP, SWEEP_BONUS, firstMissionXp } from './tutorialXp'
import { PAYOFF_ROOMS, SENTRY_DMG, SENTRY_ROOMS, ownStanding, sentryPost, trailSpots } from './roomPayoff'
import { BlockScreen } from '../fx/blockScreen'
import { LessonScreen } from '../fx/lessonScreen'
import { TutorialLife, quietAfter } from './tutorialLife'
import { rescueLanding } from './rescueSpot'
import { ExitRun, ExitCamera, planExit, newExitPose, PAD_R, type ExitEvent, type ExitHost } from './exitRun'
import { cineWorld, type CineWorld, type CineBox } from './cineCam'
import { FreezeDirector, type FreezeKind, type FreezeSpec } from './freezeCam'
import { Training, TUTORIAL_TRAINING, steppedToward, type TrainHost, type TrainId } from './training'
import { BossArena, type ArenaHost } from './bossArena'
import { flushOut } from './flushOut'
import type { BossCrane } from './bossCrane'
import type { CoreDescent } from './coreDescent'
import type { GrandMaster } from './grandMaster'
import { bossHpMul, runScaling, stageFoeHpMul, PROGRESS_HP } from './adaptive'
import { HoloClock, LessonHologram, TargetArrow, ArmHologram, holoRetired, type HoloId, type HoloProgress } from '../fx/lessonHologram'
import { tickLava } from '../models/lava'
import { Shatter } from '../fx/shatter'
import { ChargePlasma, chargePace, plasmaLook } from '../fx/plasma'
import { wantsKillCam, KILLCAM_DUR, KILLCAM_HAZARD_R, KILLCAM_ALERT_R } from './killCam'
import { killCamsEnabled, setKillCamsEnabled } from '@/use/useKillCam'
import {
  BeamInCamera, beamInPose, newBeamInPose, padPlateLift, lensInBody, BEAM_IN_COLUMN, BEAM_IN_DROP, BEAM_IN_END, BEAM_IN_LAND, BEAM_IN_SKIP_AFTER
} from './beamIn'
import { CameoDuel, type CameoBody, type CameoDuelHost } from './cameoDuel'
import { updateBoss, syncBossVisual, startBossIntro, BOSS_INTRO_T, bossRoomOf } from './bosses'
import { nearCut } from '../fx/nearCut'
import { RIGSIGHT_LEGACY, RigSight } from '../engine/rigSight'
import { shutDoor, wallGrid, type WallGrid } from '../world/wallSight'
import { WeaponSystem } from './weapons'
import { WEAPONS, type WeaponId } from '../data/weapons'
import type { BossDef } from '../data/bosses'
import { perfFlag } from '@/use/perfVariants'
import { deviceTier } from '@/game/engine/sceneTier'
import { roomCenter, cellCenter, corridorMouth, type Room } from '../world/levelGen'
import { Locator, type LocatorInput } from './locator'
import { generateClimb } from '../world/climbGen'
import { loadStage } from '../world/stages/load'
import { mulberry32 } from '../world/rng'
import { AMBUSH_COLORS, generateWakeUpCall } from '../world/stages/tutorial'
import { buildClimbLevel } from '../world/climbMesh'
import { ClimbRun, walkBlend } from './climb'
import { ICE_FRICTION } from './stages/ice'
import { spawnClimb } from './climbSpawn'
import { BorrowedRun, planBorrowed, secretWeapon, TUTORIAL_LENT_SHOTS } from './borrowed'
import { Fumble, isHardHit, strayDir, FUMBLE_PANIC } from './fumble'
import { buildWeaponCapsule } from '../models/weaponCapsule'
import { loadBossCraneModule, loadFinaleModules } from '../lazy'
import { beamRefusal, grandMasterUp, shutOut } from './beamGate'
import { SkyShoot } from './skyShoot'
import { buildIceShell, tickIceShell } from '../fx/iceShell'

export interface MissionSetup {
  sector: SectorId
  seed: number
  rooms: number
  boss: boolean
  enemyLevel: number
  encounters: EncounterTable
  stats?: PlayerStats
  /** First mission: gentle first room, softer damage until the mini-boss. */
  tutorial?: boolean
  /** A Tower Run: the climb's map (`world/climbGen.ts`), floor heights, its
   *  own cast, the sector's Core Master at the foot of the tower. */
  climb?: boolean
  /** A platform stage (`world/stages/`): the sector whose stage is built.
   *  Runs as a climb (`climb` is set with it): the same terrain, feet and
   *  hazards, plus the stage's own mechanics (`sim/stageFeatures.ts`). */
  stage?: SectorId
  /** An optional challenge room off the route (a Tower Run, a supply run,
   *  from Blaze on: `data/challenge.ts`). */
  challenge?: boolean
  lookSens?: number
  quest?: Quest
  snapshot?: MissionSnapshot | null
}

/** Build a mission setup from a quest (sector theme, enemy table, level). */
export const setupFromQuest = (quest: Quest, snapshot: MissionSnapshot | null): MissionSetup => {
  const sector = SECTOR_BY_ID[quest.sector]
  return {
    sector: quest.sector,
    seed: quest.seed,
    rooms: quest.rooms,
    boss: quest.template === 'boss' || quest.template === 'tutorial',
    enemyLevel: quest.level,
    encounters: sector.encounters,
    stats: computeStats(),
    tutorial: quest.template === 'tutorial',
    climb: quest.template === 'climb' || quest.template === 'stage' || quest.template === 'tutorial',
    stage: quest.template === 'stage' ? quest.sector : undefined,
    challenge: hasChallengeRoom(quest.template, quest.sector),
    quest,
    snapshot
  }
}

/** A held gate's red judder on a refusal (s). */
const DOOR_SHAKE = 0.45
/** A rolling barrel flattens Flux this long (s): no moving, the view on the
 *  floor, a boing as he pops back up. */
export const FLAT_FOR = 1
/** The flattened eye height (m). */
const FLAT_EYE = 0.45

/** The slide lesson's Stomper holds at the top of its leap (this share of
 *  its time in the air, `hopperLeapTime`) until the player slides. */
const SLIDE_CUE_AT = 0.47
/** The slide lesson's Stomper down before the lesson was done: this long
 *  after (s, the death burst first) the lesson ends. */
const SLIDE_MISS_AFTER = 0.8
/** The slide cue (the dimmed screen, the slide input pointed at) only for a
 *  leap landing within this far of Flux (m). */
export const SLIDE_CUE_NEAR = 3.5
/** The slide lesson's Stomper awake and engaged for this long (s) without a
 *  single leap: its shield lifts (`stepSlideCue`). A first leap comes within
 *  ~3 s of the wake. */
const SLIDE_WAIT_MAX = 8
/** The slide lesson's Stomper pounces as soon as it sees Flux in its room or
 *  this many cells out from its doorway along the way in (the corridor). */
const POUNCE_WAY = 1
/** Flux in the room this long (s) with no line for a pounce: it fights on its
 *  own instead of standing about. */
const POUNCE_BLIND_MAX = 2.5
/** (Event-Analysis 2.3.1) The slide lesson's Stomper still shielded with Flux
 *  this near (m) and in its sight for this long (s), wherever either of them
 *  stands: the shield lifts. A Fit test lost one player in five between the
 *  Store room and the Stomper yard (2.1.3: one in seventeen): a pounce that
 *  landed in the doorway left the Stomper there, shielded and TINKing, with
 *  Flux out in the corridor where neither the room's timers nor the cue ran. */
export const SLIDE_SHIELD_NEAR = 12
export const SLIDE_SHIELD_MAX = 5

/** An awake machine (not a spy cam, a sky target or a fixture) this near
 *  Flux (m): spy cams stay out of the lock-on (`updateTargeting`). */
export const SPYCAM_YIELD_R = 22
export const spyCamYields = (enemies: readonly Enemy[], px: number, pz: number): boolean =>
  enemies.some(e => e.awake && e.state !== 'dead' && !e.spyCam && !e.fixture && !e.sky && !e.offstage && Math.hypot(e.x - px, e.z - pz) < SPYCAM_YIELD_R)
/** A spy cam never takes the lock-on by itself (the playtests of 2026-12-14:
 *  the lock still swung the touch camera onto a cam with no machine near):
 *  only with the crosshair this close on it (rad), the player aiming at it on
 *  purpose, and it lets go once the crosshair is this far off. */
export const SPYCAM_LOCK_ANG = 0.12
export const SPYCAM_KEEP_ANG = 0.3
/** Whether a spy cam `ang` off the crosshair may hold the lock. */
export const spyCamLockable = (ang: number, held: boolean, fighting: boolean): boolean =>
  !fighting && ang < (held ? SPYCAM_KEEP_ANG : SPYCAM_LOCK_ANG)
/** The charge hologram stands this far (m) in front of the drones' row… */
const CHARGE_HOLO_BEFORE = 2.4
/** …but never nearer the pad than this. */
const CHARGE_HOLO_MIN = 2.2
/** The gel hologram shows within this of its spot (m), once its lesson began. */
const GEL_HOLO_NEAR = 9
/** The golem room's Burst Drone comes under this share of the golem's health,
 *  this many metres over it (`stepGolemCall`). */
const GOLEM_CALL_AT = 0.3
/** The crane holds the golem this long after Flux came in (s), and until he
 *  looks its way, but no longer than GOLEM_DROP_WAIT. */
const GOLEM_DROP_BEAT = 0.5
const GOLEM_DROP_WAIT = 2.5
const GOLEM_CALL_UP = 10
/** The checklist's arrow toward a lesson stays up this long (s). */
const LESSON_POINT_FOR = 6
/** The tutorial's false wall sinks over this long (s). */
const FALSE_WALL_SINK = 1.2
/** Which walkthrough step runs which lesson room. */
const TRAIN_OF: Partial<Record<string, TrainId>> = { charge: 'charge', block: 'block', slide: 'slide', gap: 'gap' }
/** …and which hologram stands in it (the crate and chest rooms have one too). */
/** The duel's hound (#236): its hits do this share to Flux (his to it do all of theirs, owner 2026-12-27). */
const DUEL_DMG = 0.45
/** …and the health its kind had once: Flux at some 70 % of what he can dish out, and the
 *  Crimson's share (`SHOW_SHARE`), have it down in about half a minute. */
const DUEL_HP = 1050 / 630
const HOLO_OF: Partial<Record<string, HoloId>> = { ...TRAIN_OF, crate: 'crate', chest: 'chest' }
/** A shot opens a closed (not held) door within this reach (m) it is aimed at. */
const SHOT_DOOR_R = 10
/** Hazards on machines: half the share they take from Flux, once a burst. */
const HAZARD_MACHINE_SHARE = 0.5
const HAZARD_CD = 0.8
/** The arena's light, burning low as the boss falls. */
const ARENA_RED = new Color('#ff5a3a')
/** A hazard's first-hit freeze-frame (s). */
const TRAP_CAM_DUR = 1.5
/** The pit rescue: its length with a spiked floor and without (s), the
 *  impact before Atlas grabs, the grab, the lift; the footing trail. */
/** How close Flux comes to a boss shutter before it opens by itself (m). */
export const BOSS_DOOR_AUTO = 4
/** A fall without the rescue scene: the black flash's strength (ScreenFx
 *  fades 3.5/s, opacity tops at 1: about half a second of fade). */
export const PIT_FADE = 1.75
/** The walkthrough's 'next': the way in pulses this often (s), and Atlas says
 *  "They're next door!" after this long of it (s). */
export const NEXT_PULSE = 2.4
export const NEXT_SAY = 6
/** (Owner, 2026-12-15; it replaced the dead-air scouts) The tutorial's idle
 *  nudge: this long (s) in a finished room of the walk — nothing awake within
 *  IDLE_BUSY_R, no lesson or puzzle left in it, no fight — and the
 *  chevrons lead on to the next room whatever else holds them back (the move
 *  glyph not learned yet, a lesson card up), the way on pulses, and Atlas
 *  says "Let's go on!" (queued, `goOn`). It lasts until he leaves the room
 *  or a fight starts. */
export const IDLE_NUDGE = 8
/** …on the start pad, sooner (playtest 2.5.1, 2026-12-16: the nudge fired on
 *  the pad in 13 of 24 sessions; players stood and looked after the ambush). */
export const IDLE_NUDGE_PAD = 3
/** The idle nudge's wait in the walk's room `k` (its place on the path). */
export const idleNudgeAfter = (k: number): number => (k === 0 ? IDLE_NUDGE_PAD : IDLE_NUDGE)
export const IDLE_BUSY_R = 20
/** Is Flux idle on the walk (pure, tests)? Its goal is the way on (`door`,
 *  `room`: the room has nothing left to do) and nothing near is awake. */
export const idleOnWalk = (goalKind: string | null | undefined, fighting: boolean, awakeNear: boolean): boolean =>
  !fighting && !awakeNear && (goalKind === 'door' || goalKind === 'room')
/** After a fall at the gap, the touch slide button pulses this long (s). */
export const SLIDE_PULSE_T = 8
export const RESCUE_SPIKES = 3.9
export const RESCUE_VOID = 2.7
export const RESCUE_IMPACT = 1.2
export const RESCUE_GRAB = 1.9
export const RESCUE_LIFT = 1.5
/** In a rescue Atlas is drawn this much bigger, this high over Flux (m). */
const RESCUE_ATLAS_SCALE = 1.6
export const RESCUE_ATLAS_Y = 2.9
const FOOT_EVERY = 0.25
const FOOT_KEEP = 24

interface DoorState {
  id: number
  mesh: DoorMesh
  open: number
  opening: boolean
  closing: boolean
  locked: boolean
  /** A tutorial walkthrough gate not yet earned: locked, and not for the
   *  interact button either (unlike the sealed boss shutter). */
  held: boolean
  /** A refused push: the panels judder red for this long (s). */
  shakeT: number
  slab: Slab
  x: number
  z: number
  /** The floor under it (the climb's doors stand at their corridor's height). */
  y: number
  axis: 'x' | 'z'
  cellI: number
  cellJ: number
  from: number
  to: number
  /** Its frame (lintel, posts, floor stripes) on a terrain map: drawn with
   *  the door, never on its own (`LevelMeshes.doorFrames`). */
  frame?: Object3D
}

export interface PlayerState {
  x: number
  z: number
  px: number
  pz: number
  vx: number
  vz: number
  yaw: number
  pitch: number
  path: Array<[number, number]> | null
  bob: number
  bobAmp: number
  /** Feet height and its value a step ago (render interpolation). 0 on a
   *  flat map; the climb's floors, lifts and ladders move it (`sim/climb.ts`,
   *  which owns the fields below). The eye is always y + EYE_H. */
  y: number
  py: number
  vy: number
  ground: boolean
  ladder: number
  plat: number
  air: number
  safeY: number
  mantle: number
  mx: number
  mz: number
}

const _v3 = new Vector3()
const _projSize = new Vector2()
const _qy = new Quaternion()
const _e = new Euler()
const _up = new Vector3(0, 1, 0)
/** Scratch for Atlas (`renderAtlas`, `followAtlas`). */
const _v = new Vector3()
/** The lesson hologram's glyph spot (world, then screen). */
const _holoAt = { x: 0, y: 0, z: 0 }
const _holoPt = { x: 0, y: 0, visible: false }
/** The encore ship's screen point (is it in view?). */
const _shipPt = { x: 0, y: 0, visible: false }
// Portal-culling scratch (no per-frame allocation).
const _frustum = new Frustum()
const _pv = new Matrix4()
const _portal = new Sphere()
const _gate = new Vector3()
const _small = new Box3()
const _smallOne = new Box3()
const _stray: [number, number, number] = [0, 0, 0]
/** The fumbling muzzle's sputter colours (`syncViewmodel`). */
const FUMBLE_SPARKS = ['#ff5a3a', '#ffd84a', '#7ff4ff', '#ffffff']
/** Under this share of health, the heartbeat plays. */
const LOW_HP_BEAT = 0.25
/** The tutorial's supply drops (`stepCraneSupply`): under this share of his
 *  health, at most once per crane every CRANE_SUPPLY_GAP s. */
export const CRANE_SUPPLY_HP = 0.75
export const CRANE_SUPPLY_GAP = 18
/** The round hall's crane (#257): while the Crimson fights the hound there it
 *  sets a supply crate down every DUEL_CRATE_EVERY s, the first one this soon
 *  after Flux came in; no more than DUEL_CRATES stand there unopened. */
export const DUEL_CRATE_EVERY = 15
export const DUEL_CRATE_FIRST = 5
export const DUEL_CRATES = 3
const CRATE_MARK = new Color(PAL.glowCyan)
/** The machine kinds Atlas has a scan line for (`atlas.scan.<kind>`). */
const SCAN_KINDS: ReadonlySet<string> = new Set(['hardhat', 'trooper', 'heli', 'hopper', 'roller', 'brute', 'turret', 'golem', 'polar', 'warden', 'hornet', 'stalker', 'spotter', 'puffer', 'mole', 'bulwark'])
/** The Blaze Master's hits on a first-timer's first run (× what they would be). */
export const BLAZE_FIRST_DMG = 0.75

/** True the first time ever a teaching line's flag is asked (kept in the profile's tips), false after. */
const firstEver = (flag: string): boolean => {
  if (profile.tips[flag]) return false
  markTip(flag)
  return true
}
/** Where the profile keeps a once-ever Atlas line (`AtlasMemory`): the scans keep the flags they always had. */
const atlasFlag = (id: AtlasLine): string => {
  if (id.startsWith('scan.')) {
    const what = id.slice(5)
    return what === 'fire' || what === 'ice' || what === 'volt' || what === 'wind' ? `atlas:scan:coat:${what}` : `atlas:scan:${what}`
  }
  return id === 'hint.locator' ? 'atlas:locator' : `atlas:said:${id}`
}
const ATLAS_MEMORY: AtlasMemory = {
  seen: (id) => !!profile.tips[atlasFlag(id)],
  mark: (id) => markTip(atlasFlag(id))
}
/** A blackout's sky and fog, and a lightning flash's. */
const NIGHT = new Color('#04050b')
const FLASH_WHITE = new Color('#e8eeff')
/** The tutorial compass pin: this far along the walk ahead of Flux (m), and
 *  how often that walk is searched again (s). */
const COMPASS_AHEAD = 3
/** The tutorial's machines deal this share of their damage (a 66 % cut, on
 *  top of the tutorial's own softening of an unblocked hit). Traps and the
 *  boss keep theirs. */
export const TUTORIAL_ENEMY_DAMAGE = 0.34
/** (Owner, 2026-12-16: "nothing poses any threat in the tutorial") An
 *  unblocked hit from a full-size tutorial machine (not a small or weak one,
 *  not the boss) takes at least this many of the health bar's segments. */
export const TUTORIAL_MIN_HIT_SEGS = 1
/** The health bar's segments (`HudBars.vue`). */
export const HP_BAR_SEGS = 28
/** The tutorial's down (owner, 2026-12-16): no defeat modal; Atlas flies into
 *  the view and repairs Flux where he fell. How long it takes (s), and when
 *  the repair lands (s into it). */
export const TUTORIAL_RESCUE = 2.6
/** The tutorial's Repair Gel pack holds up to this many from its free gels
 *  (owner, 2026-12-16: the Store room's pickup "can go to 3"). */
export const TUTORIAL_GEL_CAP = 3
export const TUTORIAL_RESCUE_REPAIR = 1.7
/** (Owner, 2026-12-16) The heavy hitters take two segments a hit: the big
 *  Guardroid, the crate golem, and the Shield Trooper's blows — its bullets
 *  keep to one segment each. */
export const TUTORIAL_HEAVY_SEGS = 2
export const TUTORIAL_HEAVY: ReadonlySet<string> = new Set(['brute', 'golem', 'trooper'])
/** The tutorial's floor on an unblocked machine hit (pure, for tests). */
export const tutorialHitFloor = (taken: number, maxHp: number, e: { kind?: string; boss?: boolean; weak?: boolean; bonus?: boolean; spyCam?: boolean } | null, hit: 'melee' | 'aoe' | 'shot' = 'melee'): number => {
  if (!e || e.boss || e.weak || e.bonus || e.spyCam) return taken
  const heavy = !!e.kind && TUTORIAL_HEAVY.has(e.kind) && !(e.kind === 'trooper' && hit === 'shot')
  const segs = heavy ? TUTORIAL_HEAVY_SEGS : TUTORIAL_MIN_HIT_SEGS
  return Math.max(taken, Math.ceil((maxHp * segs) / HP_BAR_SEGS))
}
/** #Event-Analysis (2.0.2 Fit test): Blaze's machines while Flux is level
 *  1–2 (16 machine downs from 23 players there, most of them quitting at that
 *  first down). The tutorial's boss keeps its bite (the owner, 2026-10-07: a
 *  fall there is forgiven by a free reboot instead). */
export const BLAZE_ROOKIE_DAMAGE = 0.7
export const BLAZE_ROOKIE_LEVEL = 2
/** The onboarding curve (one place): the share of a hit's damage that lands. */
/** The Scrapper on a touch-first device: the thumbs' aim and dodge are
 *  harder, and it was the wall there (the owner, 2026-12-05). */
export const SCRAPPER_TOUCH_DAMAGE = 0.7
/**
 * The Blaze Master's stage (the first story stage, #Event-Analysis P3,
 * 2026-12-08, the owner): a Flux losing health fast takes less of every hit
 * and every pit fall — a third less under 75 % of his bar, half under 50 % —
 * so a bad room is survived instead of quit.
 */
export const BLAZE_HURT_TIERS: ReadonlyArray<readonly [number, number]> = [[0.5, 0.5], [0.75, 0.67]]
export const blazeRelief = (hp01: number): number => {
  for (const [under, share] of BLAZE_HURT_TIERS) if (hp01 < under) return share
  return 1
}
/** …and once Flux has gone down to the Blaze Master and is back up in its
 *  arena, the Master deals this share of its damage for the rest of the fight. */
export const BLAZE_BOSS_EASED = 0.4
export const onboardDamage = (o: { tutorial: boolean; sector: string; boss: boolean; level: number; bossId?: string; touch?: boolean }): number => {
  if (o.boss && o.bossId === 'scrapper' && o.touch) return SCRAPPER_TOUCH_DAMAGE
  if (o.tutorial) return o.boss ? 1 : TUTORIAL_ENEMY_DAMAGE
  if (o.sector === 'blaze' && !o.boss && o.level <= BLAZE_ROOKIE_LEVEL) return BLAZE_ROOKIE_DAMAGE
  return 1
}
/** A wall nearer than this ahead of the eye (m)… */
const EYE_WALL_NEAR = 1.35
/** …and the eye eases back from it up to this far (m). */
const EYE_BACK_MAX = 0.45
const COMPASS_REPATH = 0.4
/** The level track's fill is updated this often (s): Flux's place along the
 *  last searched walk to the boss door, which costs a few segments. */
const PROGRESS_REPATH = 0.4
/** The walk itself (A* plus smoothing, ~9 ms at 4x CPU on the tutorial) is
 *  searched again only when Flux changes room, strays this far off it (m),
 *  has walked PROGRESS_SPAN m along it, or after PROGRESS_RESEARCH s
 *  (2026-12-21: it ran every 0.4 s, 1.35 ms a frame on a software-GL profile). */
const PROGRESS_STRAY = 2.5
const PROGRESS_SPAN = 24
const PROGRESS_RESEARCH = 4
/** After a manual look, the soft lock-on stands aside this long (s)… */
const LOCK_YIELD = 1.1
/** Atlas's word on the charged shot (s): the first time, and again; this often at most. */
const CHARGE_HINT_AFTER = 5
const CHARGE_HINT_AGAIN = 25
const CHARGE_HINTS = 3
/** The belt hall's lamp this near the view's middle (rad) keeps the aim from the drones over it. */
const LAMP_CONE = 0.3
/** …and only turns the camera again after this long (s): the playtests of
 *  2026-12-14 felt the camera pulled away from them on touch. */
export const LOCK_RESUME = 2.5
/** After a kill, a view left tipped up (or down) eases back level this long (s). */
const LEVEL_VIEW_T = 1.2
/** A phone (short side under PHONE_SHORT css px) looks this much faster on
 *  touch: a whole right-half swipe turned the view only about 80°. */
export const PHONE_LOOK_MUL = 1.6
const PHONE_SHORT = 500
/** A lock-on target out of sight keeps the lock this long (s), so a machine
 *  passing behind a pillar is still the target when it comes out: a rotor
 *  drone orbiting behind one 3 m away is hidden for about 0.9 s. Meanwhile
 *  `Mission.targetHidden` is set: the HUD dims the frame and bracket, and the
 *  soft lock stops turning the camera toward it. */
export const LOCK_GRACE = 1.2
/** A hold let go before the first charge level after this long (s) was a
 *  try at a charge: a lesson in the sights shakes its glyph. */
const EARLY_HOLD = 0.2
/** An enemy within this angle of the crosshair (rad) is "in the sights". */
const SIGHT_ANGLE = 0.22
/** `hud.combat` counts any awake machine within 22 m, walls or not, and a
 *  machine never falls back asleep: in a labyrinth one that lost the player
 *  a corridor over held it on for minutes. The floor trail and the locator
 *  wait only for a FIGHT: an awake machine in sight, this close (m), or hit
 *  this recently (s)… */
const FIGHT_NEAR = 8
const FIGHT_HURT = 3
/** …and come back once none has been for this long (s): a machine ducking
 *  behind a pillar does not flash them on. */
const FIGHT_LINGER = 1.5
/** A trap parks for a fight only with Flux or a fighting machine this close
 *  to it (m): a fight rooms away leaves the corridor ahead running. */
const TRAP_FIGHT_R = 12
/** Past this distance (m) neither rooms nor machines are drawn with their ink
 *  outline: 2.5 cm of it are under half a pixel there, but it is as many
 *  triangles as the thing itself (2026-12-23). `?perf=ink-far`: at any distance. */
const INK_FAR = 40
const FAR_INK = perfFlag('ink-far')
/** A light build is plainer from nearer on (2026-12-29, owner: the open-sky
 *  levels showed six rooms with everything in them): no outline past the first,
 *  no small props in a room whose edge is past the second, no machine that is
 *  not awake past the third (m). `?perf=far-legacy`: as everywhere else. */
const LITE_INK_FAR = 22
const LITE_SMALL_FAR = 26
const LITE_IDLE_FAR = 36
/** A prop smaller than this (m, its radius) is a small one. */
const SMALL_R = 1.25
const FAR_LEGACY = perfFlag('far-legacy')
/** How many doors deep the view reaches. Two covers a room seen through the
 *  next room's far door; anything deeper is past the fog anyway. */
const PORTAL_DEPTH = 2
/** `updateRoomCulling`'s verdict per room (`roomVis`). */
const ROOM_HIDDEN = 0
const ROOM_FULL = 1
const ROOM_SHELL = 2
/** Baseline arm for the perf A/B runner (`?perf=noportal`): the old
 *  distance-only culling. See PERF-LEDGER.md. */
const NO_PORTAL = perfFlag('noportal')
/** Baseline arm (`?perf=sight-legacy`): every room seen over a wall drawn in
 *  full and off screen too, the whole level in full over the walls (2.6.2). */
const SIGHT_LEGACY = perfFlag('sight-legacy')
/** Baseline arm (`?perf=lift-legacy`): the tutorial's Store room lift drawn
 *  from every room (2.8.0 to 2.8.3). */
const LIFT_CULL_LEGACY = perfFlag('lift-legacy')
/** Baseline arm (`?perf=backfill-legacy`): the staged level's rooms built
 *  from the landing on, back to back, each uploaded in one render (2.6.2). */
const BACKFILL_LEGACY = perfFlag('backfill-legacy')
/** Baseline arm (`?perf=bites-legacy`): several turns of the build inside one picture, as until 3.4.3. */
const BITES_LEGACY = perfFlag('bites-legacy')
/** Baseline arm (`?perf=arena-legacy`): the city, the rooms round it and its
 *  own outside drawn from inside a round room too (3.1.1). */
const ARENA_LEGACY = perfFlag('arena-legacy')
/** Baseline arm (`?perf=doors-legacy`): every plain door its own four
 *  meshes, as before 2026-12-21 (`models/doorBatch.ts`). */
const DOORS_LEGACY = perfFlag('doors-legacy')
/** A backfill time slice (ms) for a room further on than the next door. */
const backfillSliceMs = (): number => (deviceTier() === 'weak' ? 1 : 2)
const SCREENS_ALWAYS = perfFlag('screens-legacy')
/** Baseline arm (`?perf=ai-legacy`): every machine thinks every step, on a
 *  weak device too (2.6.3). */
const AI_LEGACY = perfFlag('ai-legacy')
const AI_FAR_LEGACY = perfFlag('ai-far-legacy')
const AI_ROOMS_LEGACY = perfFlag('ai-rooms-legacy')
/** No room is backfilled in the first seconds of play (s)… */
const BACKFILL_HOLD = 8
/** …and then one every so often (s), unless Flux is at its door. */
const BACKFILL_GAP = 0.6
/** A backfilled room uploads in parts of about this many vertices a frame. */
const WARM_VERTS = 40_000
const nextFrame = (): Promise<void> => new Promise(r => requestAnimationFrame(() => r()))
/** Back from a pit, the stick is ignored this long (s)… */
const PIT_HOLD = 0.55
/** …and a stick still held from before the fall, until it is let go or this
 *  long has passed (s): a held "forward" never walks him straight off. */
const PIT_HOLD_MAX = 1.2
/** From Flux going down to the defeat modal (s): never before the GAME
 *  OVER banner has had its hold. */
export { DEFEAT_DELAY, RESPAWN_AFTER, SINK_S } from './respawn'
/** Slide cooldown (s), start to start, before the Slide Boosters cut it
 *  (`stats.slideCdMul`). Long enough that the dodge is a read, not a spam. */
/** How long a click that could not fire yet is kept (s). */
const FIRE_BUFFER = 0.22
/** A shot this near a machine's outline (rad) was meant for it (`Mission.judgeShot`). */
const AIMED_AT = 0.12
const markerDead = (e: Enemy): boolean => e.state === 'dead' || e.hp <= 0
/** A charged shot let go mid-slide, mid-block or mid-jolt waits this long (s)
 *  for Flux to be able to fire, then goes off as it was let go. */
export const CHARGE_KEEP = 0.6
/** The Blaze Master's level: its Wall Cannons' share of their damage. */
export const BLAZE_CANNON_DMG = 0.7
/** …and on its lorry ride, the cannons' and the rotor drones' health. */
export const BLAZE_RIDE_HP = 0.5
/** …before its first clear: the Repair Gels in the pack at the start, and a
 *  chest's chance of one more (0.18 elsewhere). */
export const BLAZE_START_GELS = 2
export const BLAZE_CHEST_GEL = 0.5
/** The Store room's drones come in from this high over their spots (m). */
const SLIDE_CD = 1.5
/** No Slide Boosters rank may cut the cooldown below this (s): at rank 3 the
 *  plain 1.5 × 0.55 = 0.825 s let the dodge be spammed again. */
const SLIDE_CD_MIN = 1
/** After a parry the shield stays down this long (s) with block still held:
 *  the counter window, inside the parried machine's stun (1.6 s and up). */
const RIPOSTE = 1.2
/** How far a parried dash bounces its dasher back off the shield (m, #189). */
const PARRY_BOUNCE = 1.1

const angDiff = (a: number, b: number): number => {
  let d = a - b
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

/** The exit cutscene's cast (`sim/exitRun.ts`): built hidden with the sector. */
interface ExitView {
  drone: ExitDroneView
  hero: Rig
  heroRoot: Group
  motion: EnemyMotion
  heroShadow: Mesh
  droneShadow: Mesh
}

/** The flattened eye height with `left` seconds of the flatten to go: down in
 *  a snap, held, then back up with an overshoot (the boing). */
export const flatEye = (left: number): number => {
  const t = FLAT_FOR - left
  if (t < 0.08) return EYE_H + (FLAT_EYE - EYE_H) * (t / 0.08)
  if (left > 0.3) return FLAT_EYE + Math.sin(t * 30) * 0.03 * Math.max(0, 1 - t * 2)
  const k = 1 - left / 0.3
  return FLAT_EYE + (EYE_H - FLAT_EYE) * (k + Math.sin(k * Math.PI) * 0.35)
}

/** A rail cart's bumps at rattle phase `t`: quick jolts, two rates beating
 *  so the track never reads as a clean sine. */
const rideBump = (t: number): number => Math.abs(Math.sin(t)) * 0.7 + Math.abs(Math.sin(t * 1.618 + 1)) * 0.3

/** The longest step anything that must move finely takes (s): Flux, the shots,
 *  a strike under way. Everything else takes a slow frame's time at once. */
const FINE_STEP = 1 / 30
/** …and on a weak device all of them but Flux himself (`engine/leanTier.ts`; a
 *  fast shot still goes in steps shorter than what it hits, `combat.ts`). */
const COARSE_STEP = 1 / 15
/** Into how many fine steps a step of `dt` is cut. */
export const slicesOf = (dt: number, step = FINE_STEP): number => Math.max(1, Math.ceil(dt / step - 0.05))
/** A machine in the middle of something a long step would jump over: a strike, a leap. */
export const strikes = (e: Enemy): boolean =>
  e.boss ? e.state === 'act' : e.challenge ? e.state !== 'idle' && e.state !== 'dead' : e.state === 'act' || !!e.leap || !!e.pounce
const ONESTEP_LEGACY = perfFlag('onestep-legacy')
/** The stage's machinery moves in every room (`farOff`). */
const GEAR_LEGACY = perfFlag('gear-legacy')
const WIDE_LEGACY = perfFlag('wide-legacy')

export class Mission implements GameMode, CombatHost, ObjectiveHost, ExitHost, TrainHost, ArenaHost {
  readonly slowSteps = true
  oneStep = !ONESTEP_LEGACY
  /** The last step's fine slices (`slicesOf`), Flux's apart: the shots' picture runs on the last one. */
  private slices = 1
  /** Counts the steps: what a weak device does on every second one. */
  private beat = 0
  scene = new Scene()
  camera = new PerspectiveCamera(70, 1, 0.05, SKY_FAR)
  vmScene = new Scene()
  vmCamera = new PerspectiveCamera(50, 1, 0.01, 10)
  map!: MapData
  nav!: Nav
  theme: Theme
  level!: LevelMeshes
  /** The city round the level and the traffic in its sky (`world/cityscape.ts`). */
  city: Cityscape | null = null
  /** Atlas, Flux's AI companion: what it says (`sim/atlas.ts`), and its two
   *  bodies — in the viewmodel layer during play (it peeks into the top left
   *  of the view and can never clip a wall), in the world beside Flux in the
   *  beam-in and the exit. */
  atlas: AtlasDirector | null = null
  private atlasVm: Rig | null = null
  private atlasWorld: Rig | null = null
  /** Machines fall apart into their parts, which lie a while and sink (#105). */
  private shatter: Shatter | null = null
  /** Flux's body is sinking (the respawn's shot is on). */
  private sinking = false
  /** Atlas's tractor beam in a pit rescue (#282): a cone of light from it
   *  down to Flux, from the grab through the lift. */
  private tractor: Mesh | null = null
  private atlasWorldAt = new Vector3()
  private atlasWorldSet = false
  private atlasTick: AtlasTick = {
    playing: false, combat: false, hp01: 1, tanks: 0, we01: -1, level: 1, objectiveDone: false, trapNear: -1, plateNear: false
  }
  private cityDone = false
  /** Every plain door's halves and lamp, batched (`models/doorBatch.ts`). */
  private doorBatch: DoorBatch | null = null
  /** Experiment (`?perf=city-baked`): when the skyline is baked (s). */
  private cityBakeAt = -1
  doors: DoorState[] = []
  /** Per room group: visible this frame (portal culling). */
  private roomVis = new Uint8Array(0)
  /** What the camera sees, for the stage's features (`updateRoomCulling`). */
  private view: View | null = null
  /** Per room, the rooms it sees whatever its doors do (`world/roomSight.ts`). */
  private sight: number[][] = []
  private cullAdded: number[] = []
  /** The walls and shut doors that hide a machine (`hideUnseen`). */
  private walls: WallGrid | null = null
  private readonly rigSight = new RigSight()
  pad!: PadMesh
  vm!: Viewmodel
  player!: PlayerState
  input: Input
  setup: MissionSetup
  stats: PlayerStats
  combat: CombatPlayer
  enemies: Enemy[] = []
  fx!: Particles
  markers = new FloorMarkers()
  /** How good the player is, live, and what the machines make of it. */
  foresight?: Foresight
  shocks = new ShockRings()
  /** The Frost Master's Absolute Zero, in his own level. */
  frost: FrostWave | null = null
  fire: FireWave | null = null
  volt: VoltWave | null = null
  wind: WindWave | null = null
  magnet: MagnetWave | null = null
  tide: TideWave | null = null
  scrap: ScrapWave | null = null
  neon: NeonWave | null = null
  rotor: RotorWave | null = null
  drill: DrillWave | null = null
  vexWave: VexWave | null = null
  shadows: ShadowCopies | null = null
  system!: CombatSystem
  time = 0
  phaseT = 0
  hitStop = 0
  bolts = 0
  xp = 0
  kills = 0
  chestsOpened = 0
  /** Flux's room for the playtest log (-1 when unknown): never throws. */
  private playtestRoom(): number {
    try { return this.roomAtXZ(this.player.x, this.player.z) } catch { return -1 }
  }
  private playtestRoomT = 0
  /** What hurt Flux last (#Analytics-1: what took him down). */
  private lastHitCause: playtest.DownCause = 'other'
  itemsFound: Item[] = []
  objects!: MissionObjects
  quest: Quest | null = null
  private snapT = 0
  private dirty = false
  private interact: ReturnType<MissionObjects['nearestInteractable']> | { kind: 'door'; ref: DoorState } | null = null
  private finished = false
  weapons!: WeaponSystem
  /** The borrowed-weapon capsules and the third button's charges
   *  (`sim/borrowed.ts`): this mission only, never the profile. */
  borrowed!: BorrowedRun
  private bossRoom: Room | null = null
  /** Every room of the boss's arena (the Fortress's stages, else its room):
   *  a machine outside them is shut out once the shutter seals (`beamGate`). */
  private arenaRooms: number[] = []
  /** The sky shoot over a stage's room (#178), if the map has one. */
  private sky: SkyShoot | null = null
  private boss: Enemy | null = null
  private bossStarted = false
  /** Mission time the Core Master fight began (`sim/bossTempo.ts`), -1 before. */
  private bossFightAt = -1
  /** The first boss's free reboot has been taken (`freeBossReboot`). */
  private freeRebootUsed = false
  /** The mission's first down was rebooted for free (`freeReboot`). */
  private firstDownFreeUsed = false
  /** The first boss's safety net (`sim/bossGuard.ts`): Atlas's one save has
   *  been spent, and the hardest hit the boss has landed so far. */
  private guardAtlasUsed = false
  private guardHardest = 0
  /** The first mission itself, not a replay: its own XP (`sim/tutorialXp.ts`). */
  private get firstMission(): boolean {
    return !!this.setup.tutorial && (this.setup.quest?.level ?? 1) <= 1
  }
  /** The early tutorial rooms whose clear has paid off (`sim/roomPayoff.ts`). */
  private payoffDone = new Set<number>()
  /** Doorway teasers on their stroll. */
  private sentries: Array<{ e: Enemy; next: number }> = []
  /** The Perfect Block room's wall screen by its door (`MapData.blockRoom`). */
  private blockScreen: BlockScreen | null = null
  private blockScreenRoom = -1
  /** The other lesson rooms' wall screens (`MapData.lessonScreens`). */
  private lessonScreens: Array<{ sc: LessonScreen; room: number }> = []
  /** The tutorial's stalker, reward waves, spy cams, cargo pod and scrap pup. */
  private life: TutorialLife | null = null
  /** Repair Drones rebuilding their rooms' fallen drones (`sim/repairDrones.ts`). */
  private readonly repairs: RepairCrews = (() => {
    const self = this
    return new RepairCrews({
      get enemies() { return self.enemies },
      get fx() { return self.fx },
      get world() { return self },
      sfx: (n, x, z) => self.sfx(n, x, z),
      addEnemy: (e) => self.addEnemy(e)
    })
  })()
  /** Down to the Blaze Master and back up in its arena: it hits at
   *  BLAZE_BOSS_EASED from now on (`revive`). */
  bossEased = false
  /** A voiced story scene running (`story/vexScene.ts`, #117), if any. */
  private storyScene: StoryScene | null = null
  /** Scans known said in this save (`noteSighting`): one profile lookup each. */
  private readonly scanned = new Set<AtlasLine>()
  /** A scene waiting for Atlas's current line to end (the landing's "Touchdown!"). */
  private pendingScene: (() => void) | null = null
  /** The Mk-I fight's beats: phase 2 seen, the attack in its wind-up, the elements called. */
  private mk1Signal = false
  private mk1Tele = ''
  private readonly mk1Called = new Set<string>()
  private bossBarT = 0
  /** The yellow "the goal is over there" triangle (`sim/locator.ts`). */
  private locator = new Locator()
  private locatorIn: LocatorInput = { playing: false, quiet: false, hasGoal: false, dist: 0, boss: false, finished: false }
  /** Where the triangle points and how solid it is; the HUD projects it per
   *  frame (`ObjectiveLocator.vue`). */
  /** `pin`: it marks a lesson's subject (#119), not the boss: no skull. */
  readonly locatorPoint = { x: 0, y: 0, z: 0, alpha: 0, pin: false }
  /** The pinned triangle's fade (`updateLocator`, #119). */
  private pinAlpha = 0
  /** The boss shutter's klaxon has sounded (once per mission). */
  private bossWarned = false
  private vmFlash = 0
  private vmFlashColor = '#ffffff'
  /** The charge at the muzzle while the button is held. */
  private chargeFx!: ChargePlasma
  /** The wordless control coach (`sim/coach.ts`). */
  readonly coach = new Coach()
  private coachCtx: CoachContext = {
    time: 0, family: 'mouse', playing: false, combat: false, aimCandidate: false, teleBlock: false, teleRed: false,
    hp01: 1, tanks: 0, hasWeapon: false, canInteract: false, quiet: false, gelLesson: false, blockLesson: false
  }
  /** Scene-built lessons: the charge drone, crates, the special weapon, the gel. */
  lessons!: LessonDirector
  private lessonTick: LessonTick = { playing: false, combat: false, controls: false, hp01: 1, tanks: 0 }
  private lessonSig = ''
  /** The objective params last written to the HUD (`writeHud`). */
  private objectiveSig = ''
  /** The tutorial's guided walk along the main path (`sim/walkthrough.ts`);
   *  null in every other mission. */
  walk: Walkthrough | null = null
  /** "Finish the lesson" at a held walkthrough door (`sim/doorPrompt.ts`). */
  readonly doorPrompt = new DoorPrompt()
  private doorTick: DoorTick = { time: 0, playing: false, combat: false, press: -1, shot: -1, near: -1, close: -1 }
  /** What the door prompt's HUD draws (`DoorPrompt.vue`, per frame): its
   *  opacity and pulse, the door's glyph anchor and need, and the lesson
   *  the arrow points to (`goal`: false when there is none to point at). */
  readonly doorView = { alpha: 0, pulse: 0, x: 0, y: 0, z: 0, need: '' as WalkNeed | '', label: 'walk.finishLesson', weapon: '', goal: false, gx: 0, gz: 0 }
  /** Corridor traps (`sim/traps.ts`): flame jets, swinging blades, and the
   *  tutorial's Repair Gel plate. */
  traps!: TrapSystem
  private trapTick: TrapTick = { playing: false, combat: false, fightAt: (x, z) => this.fightNear(x, z) }
  /** The climb's moving parts and Flux's feet on it (`sim/climb.ts`); null
   *  on every labyrinth map, which never leaves y = 0. */
  climb: ClimbRun | null = null
  /** After a pit fall: the stick is ignored this much longer (s). */
  private pitHold = 0
  /** The stick has not been let go since the set-down (`PIT_HOLD_MAX`). */
  private pitHeld = false
  /** A hard hit shook the charge loose (`sim/fumble.ts`): the flailing arm,
   *  the stun, the cooldown. */
  readonly fumble = new Fumble()
  /** Yellow floor chevrons to the main objective (in the tutorial walkthrough:
   *  to its next lesson, `updateTrail`). */
  trail!: ObjectiveTrail
  /** The tutorial compass's own walk to the walkthrough's goal (the trail only
   *  searches while it shows): the pin points along it, never through walls. */
  private readonly compassPath = createTrailPath()
  private compassSearchAt = -Infinity
  private compassOk = false
  /** The level track (`levelProgress`): the walk start → boss door, and Flux's. */
  private readonly progressPath = createTrailPath()
  private progressTotal = -1
  private progressAt = -Infinity
  private progressSearchAt = -Infinity
  private progressRoom = -2
  /** How far along that walk he was last (m; a weak device's way of asking). */
  private progressS = 0
  private readonly progressOff = { d: 0 }
  /** The eye's ease back from a wall ahead (m, `wallEyeBack`). */
  private eyeBack = 0
  private trailIn: TrailInput = { enabled: false, px: 0, pz: 0, target: null, time: 0 }
  /** When the player last steered the camera (drag / keys). */
  private manualLookAt = -10
  /** The view eases level while > 0 (s), after the target fell (`LEVEL_VIEW_T`). */
  private levelViewT = 0
  /** PHONE_LOOK_MUL on a phone's touch screen, else 1. */
  private readonly touchLookMul = typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < PHONE_SHORT ? PHONE_LOOK_MUL : 1
  private hintsSig = ''
  /** The coach's first step, passed on to the playtest log once. */
  private steppedSeen = false
  private walkMark!: FloorTell
  private markerT = 0
  private shakeAmt = 0
  /** A rail cart's ride (0..1 by its speed) and its rattle's phase: the
   *  track's quick bumps in the view and the arm, instead of the walk's sway. */
  private rideRattle = 0
  private rattleT = 0
  /** A boss's pull on Flux (`World.pull`): toward (pullX, pullZ) at pullS m/s for pullT s. */
  private pullX = 0
  private pullZ = 0
  private pullS = 0
  private pullT = 0
  /** A web's hold on Flux (`World.slowPlayer`): his walk × slowMul for slowT s. */
  private slowMul = 1
  private slowT = 0
  /** Seconds Flux is frozen solid (#211); a hit that lands ends it. */
  private frozenT = 0
  /** Seconds the floor under him is still ice (a boss's; a stage's own is `sim/stages/ice.ts`). */
  private iceT = 0
  /** Seconds his walk is still turned round (#253), and how long it was. */
  private flipT = 0
  private flipFor = 1
  /** A click kept for the moment the buster may fire (`FIRE_BUFFER`). */
  private fireBufferT = 0
  /** The Store room's optional Bulwark is in play (`chestRoomGuard`). */
  private optionalUp = false
  /** The Store room's floor lift (`sim/chestLift.ts`): its Bulwark rides it up. */
  private chestLift: ChestLift | null = null
  /** How many pairs of clones the Scrapper has sent out (`stepScraplings`). */
  private scraplingPairs = 0
  /** How many times the Volt Master has called his three (`sim/voltlings.ts`). */
  private voltWaves = 0
  /** Machines nobody sees think at 12 Hz (`enemies.aiStep`): weak devices
   *  since 2.6.4, medium ones too since 2026-12-21. */
  private readonly aiSlow = deviceTier() !== 'strong' && !AI_LEGACY
  /** …and on weak ones the sleeping far ones at 3 Hz, those seen from afar at
   *  10 Hz (`enemies.napping`, `farSeen`). */
  private readonly aiFar = deviceTier() === 'weak' && !AI_LEGACY && !AI_FAR_LEGACY
  /** Machines more than a room away stand still (`enemies.mayStop`): every tier but the strong one. */
  private readonly aiStop = deviceTier() !== 'strong' && !AI_LEGACY && !AI_ROOMS_LEGACY
  /** `roomHops` from the room Flux is in, corridors counted to theirs. */
  private stopHops: number[] = []
  private stopRoom = -2
  /** The running step's length, for the pictures in between (`farAlpha`). */
  private aiDt = 0
  /** A charged shot let go while Flux could not fire (`CHARGE_KEEP`). */
  private keptRelease: { level: 1 | 2 | 3; perfect: boolean; t: number } | null = null
  private lookSens: number
  private vmRoot = new Group()
  private hudT = 0
  /** Counts them: a weak device moves the level track on every second one. */
  private hudWrites = 0
  private aimCandidate = false
  private targetLostT = 0
  /** The lock-on target is out of sight, held only by `LOCK_GRACE`: read
   *  per frame by the bracket (`Crosshair.vue`), mirrored to `hud`. */
  targetHidden = false
  private respawnT = 0
  /** The tutorial's down (`TUTORIAL_RESCUE`): Atlas flies into the view and
   *  repairs him; seconds left of it (0: none). */
  private atlasRescueT = 0
  private deathT = 0
  private combatEndT = 0
  /** Counts down from FIGHT_LINGER once no machine is fighting (see FIGHT_NEAR). */
  private fightT = 0
  /** A fight is on: the trail and the locator stand down, traps near it park
   *  (`updateTargeting`). */
  private get fighting(): boolean { return this.fightT > 0 }
  /** Flux or an awake machine within TRAP_FIGHT_R of (x, z). Allocation-free. */
  private fightNear(x: number, z: number): boolean {
    const r2 = TRAP_FIGHT_R * TRAP_FIGHT_R
    const p = this.player
    if ((p.x - x) ** 2 + (p.z - z) ** 2 < r2) return true
    for (const e of this.enemies) {
      if (!e.awake || e.state === 'dead' || e.offstage || e.dormant) continue
      if ((e.x - x) ** 2 + (e.z - z) ** 2 < r2) return true
    }
    return false
  }
  /** DEV: override the camera ([x,y,z, lookX,lookY,lookZ]) for inspection. */
  debugCam: [number, number, number, number, number, number] | null = null
  /** The exit: the lab's drone fetches Flux (`sim/exitRun.ts`). */
  readonly exit = new ExitRun(this)
  private exitPose = newExitPose()
  private exitCam = new ExitCamera()
  private exitView: ExitView | null = null
  /** Freeze-frame shots: kill-cam, trap hits, Atlas's rescue, lesson cards. */
  readonly freeze = new FreezeDirector()
  /** Machine kinds shown in a kill-cam this mission (once per kind). */
  private readonly killCamSeen = new Set<string>()
  private killCamCount = 0
  /** Hazard kinds whose hit has had its freeze-frame this mission. */
  private readonly trapCamSeen = new Set<string>()
  /** Flattened by a barrel: seconds left (`FLAT_FOR`); and the hazard of the
   *  trap shot on screen (the barrel's shows him squashed flat). */
  flatT = 0
  private trapCamHazard = ''
  /** A squash shot's boing has played (#116). */
  private squashPopped = false
  /** The lava pits' cells (x, surface y, z): embers rise off them near Flux. */
  private lavaCells: Array<[number, number, number]> | null = null
  /** Lesson rooms: intro, try (`sim/training.ts`). */
  readonly training: Training = new Training(this)
  /** The lesson rooms' holograms doing the move on a loop
   *  (`fx/lessonHologram.ts`), each up while Flux is in its room (`room` -1:
   *  the gel's, near its spot once its lesson began). */
  private holos: Array<{ holo: LessonHologram | HoloClock; room: number; x: number; z: number }> = []
  /** Lessons done this mission: their holograms fold away (`holoRetired`). */
  private readonly learnedHere = new Set<HoloId>()
  private readonly holoDone: HoloProgress = { crateBroken: false, chestOpen: false, learned: this.learnedHere }
  /** The big yellow arrows over the lesson targets (two at most at once). */
  private readonly targetArrows: TargetArrow[] = []
  /** The slide lesson's Stomper in the leap it was cued to (no freeze since
   *  Event-Analysis 2.1.3: the hologram and the HUD cue show the slide). */
  private slideCue: Enemy | null = null
  /** The cued leap has landed once: from then a slide counts. */
  private slideCueDone = false
  /** The slide lesson's Stomper in the pounce the lesson sent it on. */
  private slidePouncing: Enemy | null = null
  /** Since when Flux has been in its room with no pounce possible (-1: not). */
  private slideBlindAt = -1
  private slideCued: Enemy | null = null
  /** The slide lesson's Stomper fell before its leap was held — shot down
   *  before it ever came close (the lesson was a dead end): since when (-1:
   *  it stands), and the cue latched on — the slide input pointed at (yellow
   *  arrows on touch, the Space key pressing on a desktop), any slide counts. */
  private slideMissAt = -1
  private slideMissed = false
  /** Since when the shielded lesson Stomper has been awake without leaping
   *  (-1: not waiting). Past SLIDE_WAIT_MAX the shield lifts: whatever keeps
   *  it from leaping, nobody is left shooting at an immortal machine. */
  private slideWaitAt = -1
  /** Seconds the shielded lesson Stomper has stood near Flux, in sight
   *  (`stepSlideShieldCap`). */
  private slideNearT = 0
  private gelHoloOn = false
  /** The last parried shot: its machine and when (`hitPlayer`). The rest of
   *  that machine's volley, landing within the parry window of it, is parried
   *  by the same press — a Polar Drone's two orbs land together, and the
   *  second one used to hit through the shield the first parry had lowered. */
  private parried: { e: Enemy; at: number } | null = null
  /** The tutorial's first charged shot, fired by the game right after the
   *  landing (`sim/chargeShow.ts`); null once over, or never due. */
  private chargeShow: ChargeShow | null = null
  /** He has let a charged shot go; else Atlas's word on it (`stepChargeHint`): how long since, how often. */
  private charged = false
  private chargeHintT = 0
  private chargeHints = 0
  /** The tutorial's first seconds (`sim/tutorialOpening.ts`); null elsewhere. */
  private opening: TutorialOpening | null = null
  /** The weapon lesson room behind the boss (`map.exit`): its pedestal (lit
   *  once the lesson is done: walking onto it beams Flux out), the weapon
   *  copied from the boss, whether its lesson has begun, and the arm
   *  hologram shown as the boss falls. */
  private exitPad: PadMesh | null = null
  private exitWeapon: WeaponId | null = null
  private exitLit = false
  private exitStarted = false
  /** When the boss fell (mission clock), for the weapon lesson's row; -1 none. */
  private bossFellAt = -1
  /** When Flux walked into the weapon room (mission clock); -1 not yet. */
  private weaponRoomAt = -1
  /** Since when the exit room's weapon lesson has had nothing to shoot (-1). */
  private exitIdleFrom = -1
  private exitShut = false
  private armHolo: ArmHologram | null = null
  /** Where the chevrons lead after the boss (#110), reused. */
  private readonly exitAim = { x: 0, z: 0, kind: 'objective' as const }
  /** Where the lesson's subject is (the target arrow, the slide freeze's view);
   *  set by whoever runs the room (the walkthrough, a weapon lesson). */
  trainSpot: { x: number; y: number; z: number } | null = null
  /** Each lesson room's middle in this mission (the checklist's arrows and
   *  the lesson's spotlight fall back to it). */
  readonly lessonSpots = new Map<TrainId, { x: number; y: number; z: number }>()
  /** The checklist's "which way": a lesson's room, until `until`. */
  lessonPointer: { x: number; z: number; until: number } | null = null
  private checklistSig = ''
  /** Atlas's pit rescue under way (`pitFall`): where Flux fell, the pit's
   *  floor if it has one (spikes: he lands on it first), where he goes. */
  private rescue: {
    fx: number; fy: number; fz: number; bottom: number; spikes: boolean
    tx: number; ty: number; tz: number; tyaw: number
  } | null = null
  /** Recent solid footing (x, z, y, yaw), newest last: the rescue sets Flux
   *  down on the nearest one clear of the pit's edge. */
  private readonly footing: Array<[number, number, number, number]> = []
  private footT = 0
  /** The sky light (the boss fight's set dressing dims and reddens it). */
  private hemi: HemisphereLight | null = null
  private readonly hemiBase = new Color()
  /** The stage's light (`stageDark`, `skyFlash`): the sun, the sky light's
   *  level as the arena dressing wants it, this frame's darkness and the
   *  flash fading out, and the sky and fog colours as built. */
  private sun: DirectionalLight | null = null
  private sunBase = 1
  private arenaLight = 1.05
  private darkWant = 0
  private dark = 0
  /** The stage's darkness, as the machines read it (`World.gloom`). */
  get gloom(): number { return this.dark }
  private flash = 0
  private readonly skyBase = new Color()
  private readonly fogBase = new Color()
  /** The boss arena's props, cover and anti-cheese (`sim/bossArena.ts`). */
  arena: BossArena | null = null
  /** The Scrapper's magnet crane (`sim/bossCrane.ts`), in his arena only. */
  crane: BossCrane | null = null
  /** The level's room cranes (#114, `sim/roomCrane.ts`). */
  private roomCranes: RoomCrane[] = []
  /** What stands in for them where none are drawn (`decor.craneless`). */
  private skyDrops: SkyDrop[] = []
  /** Whatever brings this level's crates. */
  private get bringers(): readonly CrateBringer[] {
    return this.skyDrops.length ? this.skyDrops : this.roomCranes
  }
  /** The set dressing a shot can break (#169, `sim/decorBreak.ts`). */
  private decorTargets: DecorTarget[] = []
  /** A downed sky vehicle's smoke, bound once (`Cityscape.sinking`). */
  private readonly skySmoke = (x: number, y: number, z: number): void => {
    if (Math.random() < 0.5) return
    this.fx.emit({ x, y, z, vy: 2, color: Math.random() < 0.4 ? '#ff8a2a' : '#3a3a44', size: 2.2, sizeEnd: 4, life: 1.1 })
  }
  /** The tutorial's golem, held up by its room's crane until Flux comes. */
  private golemDrop: { e: Enemy; crane: RoomCrane; falling: boolean; vy: number; yaw: number; t: number } | null = null
  /** The crane that has yet to show itself (`stepCraneShow`). */
  private craneShow: MapData['craneShow'] | null = null
  /** The tutorial's supply drops: when each crane may drop again (`time`). */
  private craneSupplyAt = new Map<CrateBringer, number>()
  /** Vex's Core Descent (`sim/coreDescent.ts`), in the Fortress only. */
  descent: CoreDescent | null = null
  /** The Grand Master Bot (`sim/grandMaster.ts`): after Vex, on the roof. */
  finale: GrandMaster | null = null
  /** The low-health heartbeat's countdown (s). */
  private heartT = 0
  /** The molten Core in the ring's pit (the Core Descent's last stage). */
  private core: MoltenCore | null = null
  /** A snapshot's Core Descent stage, applied once the climb has placed Flux. */
  private pendingVex: { stage: number; hp: number } | null = null
  /** Doors hidden behind a false wall until released (the tutorial's first):
   *  the wall stands in the mouth of the door's corridor, so the room is shut. */
  private readonly falseWalls = new Map<number, { mesh: Object3D; slab: Slab; t: number; x: number; y: number; z: number; tall: number }>()
  /** The gap lesson's take-off and landing arrows (the built tutorial). */
  private gapArrows: Mesh[] = []
  /** The gap lesson's take-off and landing (cell centres), and the yaw from one
   *  to the other: the marker's spot and a fall's way back (`pitFall`). */
  private gapLink: { fx: number; fz: number; tx: number; tz: number; yaw: number } | null = null
  /** Off the gap lesson's edge and not yet down (a pit fall clears it): the
   *  gap counts on landing past it, not on the take-off. */
  private gapAir = false
  /** Pit falls this mission: the first one is shown (the rescue), the rest a
   *  short fade (playtest 2026-12-14: a 4–6 s scene per fall). */
  private pitFalls = 0
  /** The touch slide button pulses until then (`hud.slidePulse`), after a fall at the gap. */
  private slidePulseUntil = -1
  /** Since when the walkthrough's objective has been 'next' (-1: it is not),
   *  and the next door pulse (`stepNextRoom`). */
  private nextSince = -1
  /** The idle nudge (`IDLE_NUDGE`): quiet seconds, in which room, and on. */
  private idleQuiet = 0
  private idleRoom = -2
  private nudging = false
  private nextPulseAt = 0
  /** Atlas is flying the lesson intro's arc (in and out). */
  private atlasSwoop = false
  /** The beam-in (`sim/beamIn.ts`): its pose, camera, and whether he landed. */
  private beamPose = newBeamInPose()
  private beamCam = new BeamInCamera()
  /** The loop is stopped (`GameMode.held`): a pause, a modal, an ad. */
  private viewHeld = false
  private beamLanded = false
  /** `phaseT` one step back, for the render's interpolation. */
  private beamPrevT = 0
  /** The level as solid space for the cutscene camera (`sim/cineCam.ts`). */
  cine!: CineWorld
  /** Until the rotor hum's next pulse (s). */
  private humT = 0
  /** Core Masters whose fall has had its banner (once each). */
  private bossBannered = new Set<Enemy>()
  /** A board run's machines against Flux's kit (`runScaling`), fixed when
   *  the cast is built; null on every other mission. */
  private runMul: { hp: number; dmg: number } | null = null

  /** The cheap part only. The world is built by `Mission.create` — async and
   *  time-sliced, so nothing ever builds a sector in one frozen task. */
  private constructor(setup: MissionSetup, input: Input) {
    this.setup = setup
    this.input = input
    this.lookSens = setup.lookSens ?? 1
    this.stats = setup.stats ?? baseStats()
    const s = this.stats
    this.combat = {
      hp: s.maxHp, maxHp: s.maxHp, we: s.maxWe, maxWe: s.maxWe, power: s.maxPower, maxPower: s.maxPower,
      powerDelay: 0, charge: 0, charging: false, fireCd: 0, blocking: false, blockPressedAt: -10, riposteT: 0, guardBroken: 0,
      slideT: 0, slideCd: 0, slideDX: 0, slideDZ: 0, iframes: 0, hurtT: 0, target: null, recoil: 0, dead: false,
      lastStandUsed: false
    }
    this.theme = THEMES[setup.sector]
  }

  /**
   * Build a mission: map, level meshes, doors, props, the cast, the arm
   * cannon. Time-sliced (see `engine/slicer.ts`), so the boot loader and the
   * hub → mission beam keep painting while it runs; `onProgress` reports
   * 0..1 as each stage lands.
   */
  static async create(setup: MissionSetup, input: Input, onProgress: (p01: number) => void = () => {}): Promise<Mission> {
    const m = new Mission(setup, input)
    await m.build(createBuildSlicer(12), onProgress)
    onProgress(1)
    return m
  }

  private async build(slice: Slice, onProgress: (p01: number) => void): Promise<void> {
    const setup = this.setup
    this.map = setup.tutorial
      ? generateWakeUpCall(setup.seed)
      : setup.stage
      ? await loadStage(setup.stage, setup.seed)
      : setup.climb ? generateClimb(setup.seed, !!setup.challenge) : generateMap({ seed: setup.seed, rooms: setup.rooms, boss: setup.boss, challenge: setup.challenge })
    if (setup.sector === 'volt') raiseSpiderHall(this.map)
    this.nav = createNav(this.map)
    performance.mark('mb:map')
    onProgress(0.04)
    await slice()
    const levelProgress = (f: number) => onProgress(0.04 + f * 0.51)
    this.level = setup.climb
      ? await buildClimbLevel(this.map, this.theme, slice, levelProgress, setup.tutorial ? this.hotRooms() : undefined)
      : await buildLevel(this.map, this.theme, slice, levelProgress)
    // (The tutorial's level is staged: the rooms the player starts in and the
    // next two are built and uploaded now, the rest while he plays, `stepBackfill`.)
    performance.mark('mb:level')
    this.roomVis = new Uint8Array(this.level.rooms.length)
    this.walls = wallGrid(this.map)
    const sight = roomSightSteps(this.map, this.level.owner, { eye: EYE_H + 0.1, far: this.theme.fogFar + 6 })
    for (let r = sight.next(); ; r = sight.next()) {
      if (r.done) {
        this.sight = r.value
        break
      }
      await slice()
    }
    performance.mark('mb:sight')
    this.scene.add(this.level.root)
    this.scene.add(this.level.sky)
    onProgress(0.55)
    await slice()
    // (On the weakest settings there is none: `engine/bareTier.ts`)
    if (!bareTier()) {
      this.city = await buildCityscape(this.map, this.theme, slice)
      this.scene.add(this.city.root)
    }
    performance.mark('mb:city')
    await slice()

    const th = this.theme
    this.scene.background = new Color(th.skyBottom)
    this.scene.fog = new Fog(new Color(th.fog), th.fogNear, th.fogFar)
    const hemi = new HemisphereLight(new Color(th.hemiSky), new Color(th.hemiGround), 1.05)
    this.hemi = hemi
    this.hemiBase.copy(hemi.color)
    const sun = new DirectionalLight(new Color(th.sun), th.sunIntensity)
    sun.position.set(0.45, 1, 0.3)
    this.scene.add(hemi, sun)
    this.sun = sun
    this.sunBase = th.sunIntensity
    this.skyBase.set(th.skyBottom)
    this.fogBase.set(th.fog)

    for (const d of this.map.doors) {
      // The corridor lies on the -dir side of the frame (local Z after the turn).
      const mesh = buildDoor(th, d.boss, d.dir === 1 ? -1 : 1, !!d.challenge, !!d.training)
      const [fx, fz] = doorFramePos(d)
      const fy = floorAt(this.nav, (d.i + 0.5) * CELL, (d.j + 0.5) * CELL)
      mesh.root.position.set(fx, fy, fz)
      mesh.root.rotation.y = d.axis === 'x' ? Math.PI / 2 : 0
      this.scene.add(mesh.root)
      const half = CELL / 2
      const thin = 0.22
      const slab: Slab = d.axis === 'x'
        ? { minX: fx - thin, maxX: fx + thin, minZ: fz - half, maxZ: fz + half, active: true }
        : { minX: fx - half, maxX: fx + half, minZ: fz - thin, maxZ: fz + thin, active: true }
      this.nav.slabs.push(slab)
      this.nav.pathBlock[d.j * this.map.w + d.i] = d.boss ? 2 : 1
      this.doors.push({
        id: d.id, mesh, open: 0, opening: false, closing: false, locked: d.boss, held: false, shakeT: 0, slab, x: fx, z: fz, y: fy, axis: d.axis, cellI: d.i, cellJ: d.j, from: d.from, to: d.to,
        frame: this.level.doorFrames?.[this.map.doors.indexOf(d)]
      })
      await slice()
    }
    // Every plain door in one skinned body, outline and glow and one mesh of
    // lamps: four draw calls for all of them (`models/doorBatch.ts`).
    this.doorBatch = DOORS_LEGACY ? null : batchDoors(this.doors.map(d => d.mesh))
    if (this.doorBatch) this.scene.add(this.doorBatch.root)
    performance.mark('mb:doors')
    onProgress(0.62)

    this.pad = buildTeleporter(th)
    const [sx, sz] = [this.map.start.x, this.map.start.z]
    // On its room's floor: a stage's beam-in room stands level with the room
    // it opens into (Gale's: the raised dock), not at 0 — the floor covered it.
    this.pad.root.position.set(sx, this.padFloor(sx, sz), sz)
    // Under its room's group, like any static prop: hidden with the room.
    this.propParent(sx, sz).add(this.pad.root)

    this.walkMark = new FloorTell().disc(0.5).look('safe', new Color(PAL.glowCyan))
    this.walkMark.mesh.position.y = 0.03
    this.scene.add(this.walkMark.mesh)

    const sy = floorAt(this.nav, sx, sz)
    this.player = {
      x: sx, z: sz, px: sx, pz: sz, vx: 0, vz: 0, yaw: this.map.start.yaw, pitch: -0.06,
      path: null, bob: 0, bobAmp: 0,
      y: sy, py: sy, vy: 0, ground: true, ladder: -1, plat: -1, air: 0, safeY: sy, mantle: 0, mx: 0, mz: 0
    }

    this.foresight = new Foresight(profile.world.skill, { lessons: !!setup.tutorial, first: !profile.world.tutorialDone, style: profile.world.style })
    this.markers.watched = this.player
    this.markers.onEscaped = (by) => { if (!markerDead(by as Enemy)) this.foresight?.dodged(by as Enemy) }

    // FX layers
    this.fx = new Particles(1000)
    this.scene.add(this.fx.points, this.markers.root, this.shocks.root)
    // At the scene root (room culling never hides it), before the precompile.
    this.trail = new ObjectiveTrail(this.scene, this.nav)
    this.system = new CombatSystem(this)
    if (setup.climb) {
      // Lifts, crushers, scrap balls, reward ledges; floor markers lie on
      // the ledge they warn about.
      this.climb = new ClimbRun(this, setup.enemyLevel)
      this.markers.floorY = (x, z) => floorAt(this.nav, x, z)
      this.markers.plate = (x0, z0, x1, z1, y) => this.climb?.plateOver(x0, z0, x1, z1, y) ?? 0
      // "SLIDE!" before each gap a walk off the edge cannot carry.
      buildSlideMarks(this.map, this.nav, (x, z) => this.propParent(x, z))
    }

    // The marks lie on the water: the level's own, and the Tide Master's flood.
    this.markers.water = (x, y, z) => Math.max(this.climb?.waterOver(x, y, z) ?? 0, y === 0 && this.tide ? this.tide.flooding * FLOOD_DEEP : 0)

    // Mission objects + objective, then the cast (deterministic order: the
    // resume snapshot refers to enemies by index).
    this.quest = setup.quest ?? null
    this.objects = new MissionObjects(this, setup.quest ?? {
      id: 'dev', kind: 'job', template: 'purge', sector: setup.sector, seed: setup.seed, level: setup.enemyLevel,
      target: null, count: 1, rooms: setup.rooms, reward: { xp: 0, bolts: 0, rarityBias: 0 }
    })
    // The tutorial is a guided walk: its path, its chest, a scripted cast.
    const plan = setup.tutorial ? planWalkthrough(this.map) : null
    const chest = plan ? this.walkChest(plan) : null
    onProgress(0.68)
    await slice()
    const spawned = (f: number) => onProgress(0.68 + f * 0.24)
    this.enemies = plan
      ? await spawnTutorial(this.map, this.nav, plan, setup.enemyLevel, {
        chestRooms: new Set(this.objects.chests.map(c => roomAt(this.map, c.x, c.z))), slice, onProgress: spawned
      })
      : setup.climb
        ? await spawnClimb(this.map, setup.encounters, setup.enemyLevel, { slice, onProgress: spawned, tower: setup.quest?.template === 'climb' })
        : await spawnEncounters(this.map, setup.encounters, setup.enemyLevel, { slice, onProgress: spawned })
    performance.mark('mb:spawned')
    onProgress(0.92)
    this.objects.setupEnemyObjectives(this.enemies, (e) => this.enemies.push(e))
    for (const e of this.enemies) this.stage(e)
    this.bossRoom = bossRoomOf(this.map.rooms)
    this.arenaRooms = this.map.terrain?.bossStages?.slice() ?? (this.bossRoom ? [this.bossRoom.id] : [])
    this.boss = this.enemies.find(e => e.boss) ?? null
    for (const e of this.enemies) this.system.readyShots(e)
    if (this.boss?.bossId === 'frostMaster') {
      this.frost = new FrostWave()
      this.scene.add(this.frost.root)
    } else if (this.boss?.bossId === 'blazeMaster') {
      this.fire = new FireWave()
      this.scene.add(this.fire.root)
    } else if (this.boss?.bossId === 'voltMaster') {
      this.volt = new VoltWave()
      this.scene.add(this.volt.root)
    } else if (this.boss?.bossId === 'galeMaster') {
      this.wind = new WindWave()
      this.scene.add(this.wind.root)
    } else if (this.boss?.bossId === 'magnetMaster') {
      this.magnet = new MagnetWave()
      this.scene.add(this.magnet.root)
    } else if (this.boss?.bossId === 'tideMaster') {
      this.tide = new TideWave()
      this.scene.add(this.tide.root)
    } else if (this.boss?.bossId === 'scrapper') {
      this.scrap = new ScrapWave()
      this.scene.add(this.scrap.root)
    } else if (this.boss?.bossId === 'neonMaster') {
      this.neon = new NeonWave()
      this.boss.root.add(this.neon.blades)
      this.shadows = new ShadowCopies('neonMaster')
      this.scene.add(this.neon.root, this.shadows.root)
    } else if (this.boss?.bossId === 'rotorMaster') {
      this.rotor = new RotorWave()
      this.scene.add(this.rotor.root)
    } else if (this.boss?.bossId === 'drillMaster') {
      this.drill = new DrillWave()
      this.scene.add(this.drill.root)
    } else if (this.boss?.bossId === 'vexMk1') {
      this.vexWave = new VexWave()
      this.volt = new VoltWave()
      this.scene.add(this.vexWave.root, this.volt.root)
    }
    // Adaptive difficulty (`sim/adaptive.ts`): a boss keeps up with a player
    // geared far past the reference; machines toughen a little with every
    // Core Master beaten, so upgrades stay needed.
    // A board run (a Tower Run, a supply run) follows his kit as well: every
    // machine's health and damage; its Core Master takes the larger health
    // multiplier of the two, never both.
    this.runMul = isBoardRun(setup.quest) ? runScaling(this.stats, setup.enemyLevel) : null
    if (this.boss) {
      this.bossFit = bossHpMul(this.stats, setup.enemyLevel)
      const mul = Math.max(this.bossFit, this.runMul?.hp ?? 1)
      this.boss.maxHp = Math.round(this.boss.maxHp * mul)
      this.boss.hp = this.boss.maxHp
      if (this.runMul) this.boss.dmg = Math.round(this.boss.dmg * this.runMul.dmg)
      // Boss tempo (#191): the last Core Master fell fast, this one is tougher.
      if (!setup.tutorial && !tempoExempt(this.boss.bossId)) {
        const t = bossTempoMul(profile.world.bossTempo ?? 0)
        this.boss.maxHp = Math.round(this.boss.maxHp * t.hp)
        this.boss.hp = this.boss.maxHp
        this.boss.dmg = Math.round(this.boss.dmg * t.dmg)
      }
    }
    for (const e of this.enemies) if (!e.boss) this.toughen(e)
    // New Game+ (`sim/ngPlus.ts`): every machine and boss a cycle tougher,
    // bosses quicker. The tutorial is never replayed in a New Game+.
    const ng = this.setup.tutorial ? 0 : profile.world.ngPlus
    if (ng > 0) {
      const hpMul = ngHpMul(ng)
      for (const e of this.enemies) {
        e.maxHp = Math.round(e.maxHp * hpMul)
        e.hp = e.maxHp
        if (e.boss) { e.tempo = ngTempo(ng); e.followUp = ngFollowUp(ng) }
      }
    }
    // The tutorial's Core Master saves its charged blast and homing salvo
    // for phase 2, with a longer charge (#188: a first-timer's first boss).
    if (this.boss && this.setup.tutorial) this.boss.onboard = true
    this.setupChallenge(ng)
    this.setupCrimson()
    performance.mark('mb:cast')
    if (this.boss && this.bossRoom) this.arena = new BossArena(this, this.bossRoom, (setup.quest?.seed ?? 1) ^ 0x51ab, this.boss.bossId === 'frostMaster')
    // The Scrapper fights under his magnet crane (#108).
    // (Loaded with the Scrapper's arena only: no other map pays for it.)
    if (this.boss?.bossId === 'scrapper' && this.bossRoom) {
      const { BossCrane } = await loadBossCraneModule()
      this.crane = new BossCrane(this, this.bossRoom)
    }
    // Vex is fought on the roof, in the reactor hall and on the Core ring (#109).
    const stages = this.map.terrain?.bossStages
    if (this.boss && stages && stages.length > 1) {
      const self = this
      // The Fortress's finale is its own chunk: loaded with the Fortress only.
      const [{ CoreDescent }, { GrandMaster }] = await loadFinaleModules()
      this.descent = new CoreDescent({
        get player() { return self.player },
        get combat() { return self.combat },
        rooms: this.map.rooms,
        markers: this.markers,
        shocks: this.shocks,
        fx: this.fx,
        setBossRoom: (r) => { self.bossRoom = r },
        keepRetryPoint: () => self.keepRetryPoint(),
        stageDark: (k) => self.stageDark(k),
        skyFlash: (a) => self.skyFlash(a),
        say: (l) => self.say(l),
        sfx: (n, x, z) => self.sfx(n, x, z),
        shake: (a) => self.shake(a),
        hitPlayer: (e, d, o) => self.hitPlayer(e, d, o),
        hurtMachines: (c, x, z, hit) => self.hurtMachines(c, x, z, hit)
      }, stages)
      // The Grand Master (#101): it wakes when Vex falls. A climb feature, last
      // in the list, so its state rides in the climb's save.
      const roof = this.map.rooms[stages[0]!]
      if (roof && this.climb && this.boss) {
        const vex = this.boss
        this.finale = new GrandMaster({
          get player() { return self.player },
          get combat() { return self.combat },
          vex,
          pause: () => pauseMul(self.foresight?.skill ?? SKILL_START),
          warn: (s) => self.foresight?.warnBoss(s) ?? s,
          aim: (x, z, speed) => aimYaw(self, vex, speed, x, z),
          get dmg() { return vex.dmg },
          markers: this.markers,
          shocks: this.shocks,
          fx: this.fx,
          propParent: (x, z) => self.propParent(x, z),
          sfx: (n, x, z) => self.sfx(n, x, z),
          say: (l) => self.say(l),
          shake: (a) => self.shake(a),
          hitPlayer: (e, d, o) => self.hitPlayer(e, d, o),
          hurtMachines: (c, x, z, hit) => self.hurtMachines(c, x, z, hit),
          fireEnemyShot: (e, x, y, z, dx, dy, dz, sp, d, look) => {
            const s = self.system.spawnEnemyShot(e, x, y, z, dx, dy, dz, sp, d)
            if (look) self.system.setShotStyle(s, ...look)
          },
          spawnWave: (e, x, z, dx, dz, sp, hw, range, d, c, as) => self.system.spawnWave(e, x, z, dx, dz, sp, hw, range, d, c, as),
          field: (x, z, px, pz) => self.magnet?.pull(x, z, px, pz),
          pull: (x, z, sp, dur) => self.pull(x, z, sp, dur),
          skyFlash: (a) => self.skyFlash(a),
          keepRetryPoint: () => self.keepRetryPoint(),
          pressed: () => self.input.anyPressed,
          onDefeated: () => self.finaleDone()
        }, roof, figureRig('grandMaster'))
        this.climb.features.push(this.finale)
        // What its feet and its core borrow (Vex's own bolts are the Volt
        // Master's): the breaker, the broken ground (no rings of it), the field
        this.tide = new TideWave()
        this.drill = new DrillWave({ reach: 2, bore: false })
        this.magnet = new MagnetWave(false)
        this.scene.add(this.tide.root, this.drill.root, this.magnet.root)
      }
      // The Core itself, molten in the ring's pit: it breathes (see update).
      const ring = this.map.rooms[stages[stages.length - 1]!]
      if (ring) {
        const cx = (ring.x0 + ring.w / 2) * CELL
        const cz = (ring.z0 + ring.h / 2) * CELL
        // A molten core of a size (#155, `models/moltenCore.ts`).
        const core = buildMoltenCore()
        this.core = core
        core.root.position.set(cx, -1.4, cz)
        this.propParent(cx, cz).add(core.root)
      }
    }
    if (setup.stage) this.placeStageProps()
    // Crates a built map puts in its corridors (the tutorial's hidden way).
    for (const c of this.map.sideCrates ?? []) {
      const x = cellCenter(c.i) + c.ox
      const z = cellCenter(c.j) + c.oz
      this.objects.addCrate(x, z, 0.4, 'crate', floorAt(this.nav, x, z))
    }
    performance.mark('mb:props')
    this.weapons = new WeaponSystem(this, profile.hero.weaponXp)
    this.scene.add(this.weapons.root)
    // Before the snapshot (it marks capsules taken) and the precompile.
    this.buildBorrowed()
    performance.mark('mb:weapons')
    this.lessons = new LessonDirector(this, { guided: !!plan })
    if (plan) this.walk = new Walkthrough(this, plan, chest)
    if (setup.tutorial && plan) this.life = this.makeLife(plan.path, !!setup.snapshot)
    // The Store room's lift: its hatch in the floor from the start.
    if (setup.tutorial && plan) {
      const g = plan.gates.find(x => x.steps.includes('chest'))
      const at = g && storeLiftSpot(this.map, this.nav, g.room, g.door)
      if (at) {
        this.chestLift = new ChestLift(this.scene, at[0], at[1], Math.max(0, floorAt(this.nav, at[0], at[1])), (n, x, z) => this.sfx(n, x, z), e => {
          e.hold = false
          wake(this, e)
        })
      }
    }
    if (setup.snapshot) this.applySnapshot(setup.snapshot)
    if (setup.tutorial) this.setupDuel()
    // The Wake-Up Call's first seconds (#Event-Analysis): the ship, the ambush,
    // the crash. A resume skips the show; its ambush is in the room at once.
    if (setup.tutorial && this.map.chargeAt) {
      if (setup.snapshot) this.revealAmbush(true)
      else this.opening = new TutorialOpening(this.scene, this.fx, (n, x, z) => this.sfx(n, x, z), () => playVoiceSoon('vex.laugh.maniacal'), this.shipWay(plan))
    }
    // The sky shoot's ring (#178): after the snapshot (its drones are not on
    // the build's list a resume marks), before the precompile (their
    // materials compile with the rest). Won earlier this run: no ring.
    if (this.map.skyShoot) {
      const self = this
      this.sky = new SkyShoot({
        get player() { return self.player },
        level: setup.enemyLevel,
        stats: () => self.stats,
        addEnemy: (e) => self.addEnemy(e),
        fx: this.fx,
        sfx: (n, x, z) => self.sfx(n, x, z),
        spawnPickup: (k, v, x, y, z) => self.spawnPickup(k, v, x, y, z),
        reward: (xp) => self.gainXp(xp)
      }, this.map.skyShoot)
      if (setup.snapshot?.sky) this.sky.markWon()
      else this.sky.update(0, false)
    }
    if (this.pendingVex && this.descent && this.boss) {
      this.descent.restore(this.boss, this.pendingVex.stage, this.pendingVex.hp)
      this.pendingVex = null
    }
    if (setup.snapshot) this.resumeFinale()
    // Before the precompile: the training drone's materials compile with the
    // sector. Only while the walkthrough's first room is still to learn.
    if (this.walk?.needsDrone) this.lessons.placeTarget()
    this.walk?.start()
    this.setupTraining()
    this.buildTraps()
    this.setupDressing()
    performance.mark('mb:dressing')

    // Whatever placed Flux (the pad, a resume, a checkpoint, a retry), the
    // rooms around where he REALLY stands are built before the loading
    // screen goes: nobody lands in a level that is not there yet.
    await this.ensureLanding(slice)
    await slice()
    // Viewmodel
    this.vm = buildViewmodel(heroColors(), leanOn('arm'))
    this.vmRoot.add(this.vm.root)
    this.vmScene.add(this.vmRoot)
    this.chargeFx = new ChargePlasma(0.142)
    this.chargeFx.root.position.copy(this.vm.core.position).z -= 0.14
    this.vmRoot.add(this.chargeFx.root)
    this.vmScene.add(new HemisphereLight(0xffffff, 0x445066, 1.2))
    const vmSun = new DirectionalLight(0xffffff, 1.1)
    vmSun.position.set(-0.4, 1, 0.6)
    this.vmScene.add(vmSun, new AmbientLight(0xffffff, 0.15))
    this.buildExit()
    performance.mark('mb:exit')
    // Atlas (in the scene from the start: the precompile covers it).
    this.atlasVm = buildAtlas()
    oneDraw(this.atlasVm)
    this.atlasVm.root.visible = false
    this.vmScene.add(this.atlasVm.root)
    // Its own materials: no program switch between the two scenes per frame.
    isolateSceneMaterials(this.vmScene)
    this.atlasWorld = buildAtlas()
    oneDraw(this.atlasWorld)
    this.atlasWorld.root.visible = false
    this.tractor = new Mesh(
      new CylinderGeometry(0.28, 0.95, 1, 24, 1, true),
      new MeshBasicMaterial({ color: new Color(PAL.glowCyan), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false })
    )
    this.tractor.visible = false
    this.scene.add(this.tractor)
    this.scene.add(this.atlasWorld.root)
    const q = setup.quest
    // (His Absolute Zero: the Frost Master's, or his copy's in Vex's fortress)
    hud.frosty = setup.sector === 'cryo' || setup.sector === 'fortress'
    hud.flippy = setup.sector === 'magnet'
    this.atlas = new AtlasDirector({
      tutorial: !!setup.tutorial,
      kind: q?.kind ?? 'job',
      template: q?.template ?? '',
      sector: setup.sector,
      freed: profile.world.bosses.filter(b => b !== 'vexMk1').length,
      firstVisit: q?.kind === 'story' && !vexSeen(`sector:${setup.sector}`),
      variant: profile.questsDone
    }, (key) => playVoice(key), (key) => prefetchVoice(key), firstEver, ATLAS_MEMORY)
    preloadBarks()
    // Lines Atlas says at once, with no queue to load in (#107): warm them now.
    // A lesson's intro (the tutorial's, and the weapon lesson after a Master).
    prefetchVoice('atlas.warn.down')
    if (setup.tutorial) { prefetchVoice('atlas.warn.bossSave'); prefetchVoice('atlas.warn.bossSaveGel') }
    const lessons: readonly TrainId[] = setup.tutorial ? ['charge', 'block', 'slide', 'gel', 'gap', 'weapon'] : q?.kind === 'story' ? ['weapon'] : []
    for (const id of lessons) { prefetchVoice(`atlas.train.${id}`); prefetchVoice(`atlas.help.${id}`) }
    if (lessons.includes('block')) prefetchVoice('atlas.help.blockMiss')
    if (lessons.includes('charge')) prefetchVoice('atlas.help.chargeMiss')
  }

  /**
   * The exit's cast: the lab's drone and Flux's full body, each with a blob
   * shadow. Hidden until the exit, but in the scene from the start, so the
   * precompile and `warmUp` compile and upload them with the sector and the
   * cutscene's first frame does not hitch. At the scene root: room culling
   * never hides them.
   */
  private buildExit(): void {
    this.cine = cineWorld(this.nav)
    const drone = buildExitDrone()
    const hero = buildFlux(heroColors())
    const heroRoot = new Group()
    heroRoot.add(hero.root)
    const heroShadow = makeBlobShadow(0.42)
    const droneShadow = makeBlobShadow(1.05)
    for (const o of [drone.root, heroRoot, heroShadow, droneShadow]) {
      o.visible = false
      this.scene.add(o)
    }
    this.exitView = { drone, hero, heroRoot, motion: newMotion(7), heroShadow, droneShadow }
  }

  /**
   * Upload every mesh and texture to the GPU while a loading screen is still
   * up: tiny off-screen renders from high above, where the whole sector is in
   * frame. three.js uploads buffers on first draw, so without this the first
   * LIVE frame paid for the whole sector — a several-hundred-ms hitch on a
   * phone, exactly as the player gained control. Programs are compiled before
   * this (`compileAsync`), so it is uploads only — ONE ROOM PER RENDER,
   * time-sliced, because a single render of everything was itself a
   * one-second task on a throttled CPU.
   */
  async warmUp(slice: Slice, onProgress: (f01: number) => void = () => {}): Promise<void> {
    const r = getRenderer()
    const rt = screenTarget(64, 64)
    const cam = new PerspectiveCamera(70, 1, 1, 2000)
    const cx = (this.map.w * CELL) / 2
    const cz = (this.map.h * CELL) / 2
    cam.position.set(cx, 230, cz + 0.01)
    cam.lookAt(cx, 0, cz)
    cam.updateMatrixWorld()
    const rooms = this.level.rooms
    const shells = this.level.shells ?? []
    const roomWas = rooms.map(g => g.visible)
    const shellWas = shells.map(g => g.visible)
    // Lights stay on in every pass: without them each program would be a
    // different variant, and this would COMPILE instead of upload.
    const top = this.scene.children.filter(o => !(o as { isLight?: boolean }).isLight)
    const topWas = top.map(o => o.visible)
    const prev = r.getRenderTarget()
    const draw = async (): Promise<void> => {
      r.render(this.scene, cam)
      await slice()
    }
    try {
      r.setRenderTarget(rt)
      for (const o of top) o.visible = false
      // The level, one room group at a time (props hang under their room).
      this.level.root.visible = true
      const rest = top.filter(o => o !== this.level.root)
      const passes = rooms.length + Math.ceil(rest.length / 4)
      let done = 0
      for (let i = 0; i < rooms.length; i++) {
        if (this.level.pending?.has(i)) { onProgress(++done / passes); continue }
        for (let k = 0; k < rooms.length; k++) rooms[k]!.visible = k === i
        shells.forEach((g, k) => { g.visible = k === i })
        await draw()
        onProgress(++done / passes)
      }
      for (const g of rooms) g.visible = false
      for (const g of shells) g.visible = false
      // Everything else — machines, doors, pickups, sky — a few at a time.
      for (let k = 0; k < rest.length; k += 4) {
        for (let j = k; j < Math.min(k + 4, rest.length); j++) rest[j]!.visible = true
        await draw()
        for (let j = k; j < Math.min(k + 4, rest.length); j++) rest[j]!.visible = false
        onProgress(++done / passes)
      }
      r.render(this.vmScene, this.vmCamera)
    } finally {
      top.forEach((o, k) => { o.visible = topWas[k]! })
      rooms.forEach((g, k) => { g.visible = roomWas[k]! })
      shells.forEach((g, k) => { g.visible = shellWas[k]! })
      r.setRenderTarget(prev)
      rt.dispose()
    }
    // (`screenTarget`: the draws above ran on the screen's own programs. What
    // they did not reach, or all of it in the baseline arm, is compiled now,
    // or the first live frames would do it, mid beam-in.)
    if (!prev) {
      try {
        r.compile(this.scene, this.camera)
        r.compile(this.vmScene, this.vmCamera)
      } catch { /* compiles on first draw */ }
    }
  }

  /** The room under a point, −1 off the map. */
  private roomAtXZ(x: number, z: number): number {
    const i = Math.floor(x / CELL)
    const j = Math.floor(z / CELL)
    if (i < 0 || j < 0 || i >= this.map.w || j >= this.map.h) return -1
    return this.map.room[j * this.map.w + i] ?? -1
  }

  /** The room a spot counts to: a corridor's is the room before its door. */
  private ownerAt(x: number, z: number): number {
    return this.level.owner[Math.floor(z / CELL) * this.map.w + Math.floor(x / CELL)] ?? -1
  }

  /** Where nothing moves now: the rooms' distance from Flux's own (`mayStop`,
   *  `farOff`), counted anew when he changes room. */
  private findStops(): void {
    this.stopping = false
    if (!this.aiStop && !(bareTier() && !AI_LEGACY && !AI_ROOMS_LEGACY)) return
    const at = this.ownerAt(this.player.x, this.player.z)
    if (at !== this.stopRoom) {
      this.stopRoom = at
      this.stopHops = at < 0 ? [] : this.roomHops(at)
    }
    this.stopping = at >= 0
  }
  private stopping = false

  /** The stage's machinery there stands still: more than a room away
   *  (owner, 2026-12-30), as the machines do. */
  farOff(x: number, z: number): boolean {
    return this.stopping && !GEAR_LEGACY && (this.stopHops[this.ownerAt(x, z)] ?? 0) >= STOP_ROOMS
  }

  /** More than a room away from where `hops` start. */
  private roomsOff(e: Enemy, hops: readonly number[]): boolean {
    const o = this.ownerAt(e.x, e.z)
    return (hops[o >= 0 ? o : e.room] ?? 0) >= STOP_ROOMS
  }

  /** Door hops from `from` to every room (Infinity where there is no way). */
  private roomHops(from: number): number[] {
    const n = this.map.rooms.length
    const hops: number[] = new Array(n).fill(Infinity)
    if (from < 0 || from >= n) return hops
    hops[from] = 0
    for (let queue = [from]; queue.length;) {
      const next: number[] = []
      for (const r of queue) {
        for (const d of this.map.doors) {
          const o = d.from === r ? d.to : d.to === r ? d.from : -1
          if (o >= 0 && hops[o] === Infinity) { hops[o] = hops[r]! + 1; next.push(o) }
        }
      }
      queue = next
    }
    return hops
  }

  /**
   * The rooms a staged build makes first: where the player will stand (the
   * beam-in pad, or where a resume or its retry point puts him) and the next
   * two rooms along. Everything else is built after he has landed.
   */
  private hotRooms(): Set<number> {
    const at: number[] = [this.roomAtXZ(this.map.start.x, this.map.start.z)]
    const snap = this.setup.snapshot
    if (snap) {
      at.push(this.roomAtXZ(snap.x, snap.z))
      if (snap.checkpoint) at.push(this.roomAtXZ(snap.checkpoint.x, snap.checkpoint.z))
    }
    const hot = new Set<number>()
    for (const r of at) {
      if (r < 0) continue
      const hops = this.roomHops(r)
      hops.forEach((h, id) => { if (h <= 2) hot.add(id) })
    }
    return hot
  }

  /** Build every still-pending room within two doors of where the player
   *  stands now (and of the pad), before the loading screen is released. */
  private async ensureLanding(slice: Slice): Promise<void> {
    const pend = this.level.pending
    if (!pend || !pend.size || !this.level.fill) return
    const p = this.player
    const need = new Set<number>()
    for (const r of [this.roomAtXZ(p.x, p.z), this.roomAtXZ(this.map.start.x, this.map.start.z)]) {
      if (r < 0) continue
      this.roomHops(r).forEach((h, id) => {
        if (h <= 2 && pend.has(id)) need.add(id)
        // …and what he sees over the walls from there and from the next room
        if (h <= 1) for (const s of this.sight[id] ?? []) if (pend.has(s)) need.add(s)
      })
    }
    if (need.size) await this.level.fill([...need], slice)
  }

  private disposed = false
  private warmRt: WebGLRenderTarget | null = null
  private warmCam: PerspectiveCamera | null = null
  private backfillBusy = false
  /** Each room's outline meshes (the quality ladder), and Flux's last room. */
  private readonly outlineLists: Array<{ n: number; list: Mesh[]; on: boolean } | undefined> = []
  /** The same for a room's small props (`roomSmall`). */
  private readonly smallLists: Array<{ n: number; list: Mesh[]; on: boolean } | undefined> = []
  /** Plainer from nearer on (`LITE_INK_FAR` …). */
  private readonly farPlain = liteDecor() && !FAR_LEGACY
  private ladderRoom = -2
  /** Seconds of play so far, and the wait before the next backfilled room. */
  private playT = 0
  private backfillGap = 0
  /** `roomHops` from Flux's room, kept until he changes room (the doors
   *  never change), and that room. */
  private backfillHops: number[] = []
  private backfillHopsRoom = -2

  private readonly readAhead = new ReadAhead((id) => { prefetchVoice(id) }, (id) => {
    const src = FIGURE_FACES[id]
    if (src) new Image().src = src
  })
  private readRoom = -2

  /** The next two rooms' small files (`sim/readAhead.ts`, #242). */
  private stepReadAhead(dt: number): void {
    if (hud.phase !== 'play') return
    const at = roomAt(this.map, this.player.x, this.player.z)
    if (at >= 0 && at !== this.readRoom) {
      this.readRoom = at
      const tut = !!this.setup.tutorial
      this.readAhead.aim(filesAhead(this.roomHops(at), this.enemies, l => tut || ATLAS_MEMORY.seen(l as AtlasLine)))
    }
    this.readAhead.step(dt, !this.fighting)
  }

  /**
   * The rest of a staged build, once the player has landed: the unbuilt room
   * nearest him (by doors) first, one at a time, in small time slices, each
   * uploaded to the GPU as it lands so entering it costs no hitch. A room he
   * stands in (a retry, a cheat) is the nearest of all.
   */
  private stepBackfill(dt = 0): void {
    const pend = this.level.pending
    if (!pend || !pend.size || this.backfillBusy || this.disposed) return
    if (hud.phase === 'play') this.playT += dt
    this.backfillGap -= dt
    // The search by doors only when he changes room (it ran every frame,
    // 0.2 ms at 4x CPU on a software-GL profile, 2026-12-21).
    const at = this.roomAtXZ(this.player.x, this.player.z)
    if (at !== this.backfillHopsRoom) {
      this.backfillHops = this.roomHops(at)
      this.backfillHopsRoom = at
    }
    const best = nextToBuild(pend, this.backfillHops, this.sight, at)
    if (best < 0) return
    const near = buildRank(best, this.backfillHops, this.sight, at)
    // A room he is in (a retry, a cheat) or at the door of waits for no one.
    // Otherwise none during the beam-in and the first seconds of play (the
    // landing, the ambush: the tutorial's first ~8 s ran at 27 fps on a
    // desktop, 7 on a weak phone, 2026-12-17), then one room at a time with a
    // breath between, so the uploads never stack up into a hitch. Nor during
    // a fight (2026-12-21): a room further on is built while he walks, not
    // while machines shoot at him, where a dropped frame hurts most: but one
    // he sees over the walls from here or from the next room is (2026-12-28:
    // the training drones count as a fight, and the arena's walls came late).
    if (!BACKFILL_LEGACY && near > 1) {
      if (hud.phase !== 'play' || this.playT < BACKFILL_HOLD || this.backfillGap > 0 || (this.fighting && near > 2)) return
    }
    if (BACKFILL_LEGACY && hud.phase !== 'play' && near > 1) return
    this.backfillBusy = true
    const room = best
    void (async () => {
      try {
        // A weak device builds in 1 ms slices (2 elsewhere): more, shorter
        // breaks in its frames instead of fewer long ones.
        // One turn a picture; only a room he already stands in is made in one go.
        await this.level.fill?.([room], BACKFILL_LEGACY ? createSlicer(3) : near <= 0 ? createSlicer(2) : BITES_LEGACY ? createSlicer(near <= 1 ? 2 : backfillSliceMs()) : createFrameSlicer(near <= 1 ? 4 : backfillSliceMs()))
        // Its programs first, beside the game; then the draws that upload it.
        const built = this.level.rooms[room]
        if (built && !this.disposed) await compileAhead(getRenderer(), built, this.camera, this.scene, () => this.disposed)
        if (!this.disposed) await this.warmRoom(room)
      } catch (e) {
        console.warn('[mission] backfill of room', room, 'failed', e)
      } finally {
        this.backfillBusy = false
        this.backfillGap = BACKFILL_GAP
      }
    })()
  }

  /** Upload one room's meshes (and compile nothing new): tiny off-screen
   *  renders. A room's shell, then its parts a few at a time, one render a
   *  frame (~40 k vertices each): a whole room in one render was a single
   *  upload of every buffer it has, a hitch on a weak GPU. */
  private async warmRoom(id: number): Promise<void> {
    const shell = this.level.shells?.[id]
    const group = this.level.rooms[id]
    if (!group) return
    const kids = group.children.slice()
    const chunks: Array<{ shell: boolean; kids: Set<Object3D> }> = []
    if (BACKFILL_LEGACY) chunks.push({ shell: true, kids: new Set(kids) })
    else {
      if (shell) chunks.push({ shell: true, kids: new Set() })
      let cur = new Set<Object3D>()
      let verts = 0
      for (const k of kids) {
        let v = 0
        k.traverse((o) => { v += (o as Mesh).geometry?.getAttribute('position')?.count ?? 0 })
        if (cur.size && verts + v > WARM_VERTS) { chunks.push({ shell: false, kids: cur }); cur = new Set(); verts = 0 }
        cur.add(k)
        verts += v
      }
      if (cur.size) chunks.push({ shell: false, kids: cur })
    }
    for (let c = 0; c < chunks.length; c++) {
      if (this.disposed) return
      if (c > 0) await nextFrame()
      this.warmPart(id, chunks[c]!.shell, chunks[c]!.kids)
    }
  }

  /** What of the boss is still to be drawn off screen (null: not begun). */
  private bossWarm: Object3D[] | null = null

  /** The first time Flux nears the boss door: the boss and his effects go to
   *  the graphics card, one mesh a frame, so his entrance uploads nothing
   *  (`sim/bossWarm.ts`). */
  private stepBossWarm(): void {
    const b = this.boss
    if (!b || BOSS_WARM_LEGACY || this.bossWarm?.length === 0 || this.bossStarted || b.state === 'dead' || hud.phase !== 'play' || this.disposed) return
    if (!this.bossWarm) {
      const d = this.bossDoor()
      if (!d || Math.hypot(d.x - this.player.x, d.z - this.player.z) > BOSS_WARM_R) return
      this.bossWarm = bossDrawables([
        b.root, this.frost?.root, this.fire?.root, this.volt?.root, this.wind?.root, this.magnet?.root, this.tide?.root,
        this.scrap?.root, this.neon?.root, this.shadows?.root, this.rotor?.root, this.drill?.root, this.vexWave?.root, this.finale?.aids
      ])
      // (The Grand Master after them: he comes once Vex has fallen)
      this.bossWarm.push(...bossDrawables([this.finale?.root]))
    }
    // (Not in the frame a room uploads in.)
    if (this.backfillBusy) return
    const o = this.bossWarm.shift()
    if (!o) return
    const r = getRenderer()
    const prev = r.getRenderTarget()
    try {
      this.warmRt ??= screenTarget(64, 64)
      r.setRenderTarget(this.warmRt)
      drawAlone(this.scene, o, this.warmCamera(), (s, c) => r.render(s, c))
    } catch (e) {
      console.warn('[mission] boss warm-up failed (he uploads as he enters)', e)
      this.bossWarm = []
    } finally {
      r.setRenderTarget(prev)
    }
  }

  /** High above, the whole sector in frame. */
  private warmCamera(): PerspectiveCamera {
    if (!this.warmCam) {
      const cam = new PerspectiveCamera(70, 1, 1, 2000)
      const cx = (this.map.w * CELL) / 2
      const cz = (this.map.h * CELL) / 2
      cam.position.set(cx, 230, cz + 0.01)
      cam.lookAt(cx, 0, cz)
      cam.updateMatrixWorld()
      this.warmCam = cam
    }
    return this.warmCam
  }

  private warmPart(id: number, withShell: boolean, kids: ReadonlySet<Object3D>): void {
    const r = getRenderer()
    this.warmRt ??= screenTarget(64, 64)
    const cam = this.warmCamera()
    const rooms = this.level.rooms
    const shells = this.level.shells ?? []
    const group = rooms[id]!
    const roomWas = rooms.map(g => g.visible)
    const shellWas = shells.map(g => g.visible)
    const kidWas = group.children.map(o => o.visible)
    const top = this.scene.children.filter(o => !(o as { isLight?: boolean }).isLight)
    const topWas = top.map(o => o.visible)
    const prev = r.getRenderTarget()
    try {
      r.setRenderTarget(this.warmRt)
      for (const o of top) o.visible = o === this.level.root
      rooms.forEach((g, k) => { g.visible = k === id && kids.size > 0 })
      shells.forEach((g, k) => { g.visible = k === id && withShell })
      group.children.forEach((o, k) => { o.visible = kidWas[k]! && kids.has(o) })
      r.render(this.scene, cam)
    } finally {
      top.forEach((o, k) => { o.visible = topWas[k]! })
      rooms.forEach((g, k) => { g.visible = roomWas[k]! })
      shells.forEach((g, k) => { g.visible = shellWas[k]! })
      group.children.forEach((o, k) => { o.visible = kidWas[k]! })
      r.setRenderTarget(prev)
    }
  }

  /** The mission becomes the live mode (`app.setMode`): beam in. A mission can
   *  be built in the background, so nothing player-facing happens earlier. */
  enter(): void {
    // The Blaze Master's level, not yet won: two Repair Gels in the pack from
    // the start (playtest 2026-12-14: "no Repair Gel left" from minute one).
    if (this.blazeFirst && !this.setup.snapshot && profile.inv.tanks < BLAZE_START_GELS) {
      profile.inv.tanks = Math.min(this.stats.tanksMax, BLAZE_START_GELS)
      this.dirty = true
    }
    if (this.quest) {
      playtest.missionStart(this.quest, !!this.setup.snapshot)
      playtest.levelReached(profile.level)
      playtest.mastersReached(profile.world.bosses.length)
      playtest.setLiveMission(() => ({ room: this.playtestRoom(), rooms: this.level?.rooms?.length ?? 0 }))
    }
    hud.phase = 'beamIn'
    this.phaseT = 0
    hud.missionBoss = this.boss?.bossId ?? ''
    hud.levelProgress = -1
    hud.skyT = -1
    hud.skyLeft = 0
    hud.cineSkip = false
    // It opens on Flux himself, third person (`sim/beamIn.ts`).
    hud.introCine = true
    this.beamCam.reset()
    this.beamLanded = false
    this.beamPrevT = 0
    // No banner left over from the last mission.
    clearBanner()
    sfx('beamIn')
  }

  // ─── World interface ───────────────────────────────────────────────────────

  fireEnemyShot(e: Enemy, x: number, y: number, z: number, dx: number, dy: number, dz: number, speed: number, dmg: number, worldY = false): void {
    // A shot aimed in world heights already (the golem's rock) was lifted twice
    // here and flew over Flux's head.
    if (this.climb && !worldY) {
      // The AI fires for a flat floor: lift the shot to the machine's own
      // platform and tip it at the player's height (a turret on a ledge
      // shoots down, a Hardhat below shoots up).
      const f = e.floor ?? 0
      y += f
      const hd = Math.hypot(this.player.x - x, this.player.z - z)
      const hl = Math.hypot(dx, dz)
      if (hd > 0.5 && hl > 1e-4) dy += ((this.player.y - f) / hd) * hl
    }
    this.system.spawnEnemyShot(e, x, y, z, dx, dy, dz, speed, dmg)
  }

  lobShell(e: Enemy, tx: number, tz: number, dur: number, dmg: number): void {
    this.system.lobShell(e, tx, tz, dur, dmg)
    // The shell is in the air: its marker stays to the landing, whatever
    // becomes of the machine that fired it.
    this.markers.release(e, tx, tz)
  }

  spawnWave(e: Enemy, x: number, z: number, dx: number, dz: number, speed: number, halfWidth: number, range: number, dmg: number, color: string): void {
    this.system.spawnWave(e, x, z, dx, dz, speed, halfWidth, range, dmg, color)
  }

  spawnRing(e: Enemy, x: number, z: number, speed: number, maxR: number, dmg: number, color: string): void {
    this.system.spawnRing(e, x, z, speed, maxR, dmg, color)
  }

  fireOrb(e: Enemy, x: number, y: number, z: number, speed: number, dmg: number): void {
    this.system.fireOrb(e, x, y, z, speed, dmg)
  }

  fireMissile(e: Enemy, x: number, y: number, z: number, dx: number, dz: number, speed: number, turn: number, dmg: number, color: string): void {
    this.system.fireMissile(e, x, y, z, dx, dz, speed, turn, dmg, color)
  }

  fireSeeker(...a: Parameters<CombatSystem['fireSeeker']>): void {
    this.system.fireSeeker(...a)
  }

  pull(x: number, z: number, speed: number, dur: number): void {
    this.pullX = x
    this.pullZ = z
    this.pullS = speed
    this.pullT = dur
  }

  slowPlayer(mul: number, dur: number): void {
    // The stronger hold wins while both last.
    this.slowMul = this.slowT > 0 ? Math.min(this.slowMul, mul) : mul
    this.slowT = Math.max(this.slowT, dur)
  }

  icePlayer(dur: number): void {
    this.iceT = Math.max(this.iceT, dur)
  }

  /** Flux's walk turned round (`World.invertPlayer`). */
  invertPlayer(dur: number): void {
    if (this.combat.dead || hud.phase !== 'play') return
    this.flipT = Math.max(this.flipT, dur)
    this.flipFor = this.flipT
    this.player.path = null
    const p = this.player
    pushHud({ t: 'flash', color: '#c04aff', strength: 0.35 })
    pushHud({ t: 'text', x: p.x - Math.sin(p.yaw) * 1.6, y: p.y + EYE_H + 0.1, z: p.z - Math.cos(p.yaw) * 1.6, key: 'combat.flipped', color: '#ffd84a' })
    this.sfx('energy')
  }

  /** Flux frozen solid (`World.freezePlayer`): rooted, and a hit breaks it. */
  freezePlayer(dur: number): void {
    this.slowPlayer(0, dur)
    this.frozenT = dur
    pushHud({ t: 'flash', color: '#bff3ff', strength: 0.4 })
    this.fx.sparks(this.player.x, this.player.y + 1, this.player.z, '#e8fbff', 22, 4, 0.3)
    this.sfx('crit')
  }

  crackPillar(x: number, z: number): void {
    this.arena?.crackNear(x, z)
  }

  takeArenaCrates(): Array<{ x: number; y: number; z: number }> {
    const out: Array<{ x: number; y: number; z: number }> = []
    for (const c of this.objects.crates) {
      if (!c.arena || c.broken) continue
      out.push({ x: c.x, y: c.y, z: c.z })
      this.liftCrate(c)
    }
    return out
  }

  shake(amount: number): void {
    this.shakeAmt = Math.min(1, this.shakeAmt + amount)
  }

  sfx(name: string, x?: number, z?: number): void {
    let pan = 0
    let gain = 1
    if (x !== undefined && z !== undefined) {
      const dx = x - this.player.x
      const dz = z - this.player.z
      const d = Math.hypot(dx, dz)
      const rx = Math.cos(this.player.yaw)
      const rz = -Math.sin(this.player.yaw)
      pan = d > 0.01 ? (dx * rx + dz * rz) / d : 0
      gain = Math.max(0.15, Math.min(1, 1.2 - d / 26))
    }
    sfx(name, pan * 0.7, gain)
  }

  /** The perfect block's window now (s): `parryWindow` of the input device
   *  (a touch screen's is wider) and the Parry skill (`CombatHost`). */
  parryWindow(): number {
    return parryWindow(this.input.device, this.stats.parryBonus)
  }

  /** What a hit of `dmg` costs Flux with his shield down: his armour, the
   *  first runs' reliefs. Not rounded. */
  private unblocked(e: Enemy | null, dmg: number): number {
    let taken = dmg * this.stats.damageTakenMul
    if (this.setup.tutorial) taken *= 0.6
    // The Blaze Master hits a first-timer 25 % softer, on the first run
    // (not New Game+) until it has fallen once (Event-Analysis 2.8.3).
    if (e?.boss && e.bossId === 'blazeMaster' && profile.world.ngPlus === 0 && this.blazeFirstClear) taken *= BLAZE_FIRST_DMG
    return taken
  }

  hitPlayer(...hit: Parameters<Mission['takeHit']>): 'hit' | 'block' | 'parry' | 'miss' {
    const slid = this.combat.slideT > 0 && this.combat.iframes > 0
    const r = this.takeHit(...hit)
    this.foresight?.answer(r, hit[0], slid)
    fightHook.log?.hit(r, hit[0])
    return r
  }

  takeHit(e: Enemy | null, dmg: number, o: { blockable: boolean; parryable?: boolean; fromX: number; fromZ: number; kind: 'melee' | 'aoe' | 'shot'; hazard?: string; floorY?: number; noChip?: boolean; blast?: boolean; lob?: boolean; light?: boolean; proj?: boolean; quick?: number }): 'hit' | 'block' | 'parry' | 'miss' {
    const c = this.combat
    const p = this.player
    if (c.dead || hud.phase !== 'play') return 'miss'
    // A machine's blast or stomp never reaches through a wall (a Master's
    // arena has none between them): playtesters were hit by machines they
    // could not see.
    // (What a mini-boss lobs comes down from above: seen from where it lands)
    const over = !!e?.challenge && !!o.lob
    if (e && !e.boss && o.kind === 'aoe' && !hasLineOfSight(this.nav, over ? o.fromX : e.x, over ? o.fromZ : e.z, p.x, p.z)) return 'miss'
    // The tutorial's machines hit a third as hard (playtest 2026-10-06: a
    // shield soldier took a first-timer from full health in three seconds).
    // Not its boss: the first Core Master must still feel like one — a fall
    // there gets a free reboot instead (`freeBossReboot`).
    // The onboarding curve (#Event-Analysis): the tutorial's machines (not its
    // boss), and Blaze's machines for a level 1–2 Flux. Traps keep theirs.
    if (e) dmg *= onboardDamage({ tutorial: !!this.setup.tutorial, sector: this.setup.sector, boss: !!e.boss, level: profile.level, bossId: e.bossId ?? undefined, touch: this.input.device === 'touch' || touchFirst() })
    // The Blaze Master's stage: less of every hit as the bar runs low, and its
    // Master eased after a down to it (#Event-Analysis P3).
    if (this.blazeStage) {
      dmg *= blazeRelief(c.hp / c.maxHp)
      if (e?.boss && this.bossEased) dmg *= BLAZE_BOSS_EASED
    }
    // A boss attack reached Flux: the arena's run of blocked ones is over.
    if (e?.boss) this.arena?.attackLanded()
    const toSrc = Math.atan2(-(o.fromX - p.x), -(o.fromZ - p.z))
    const frontal = Math.abs(angDiff(toSrc, p.yaw)) < 1.35
    const win = this.parryWindow()
    // The rest of a parried machine's volley (`parried`): parried too, through
    // the parry's own i-frames and the shield it lowered for the counter.
    const pr = this.parried
    const chained = !!pr && !!e && e === pr.e && o.kind === 'shot' && o.blockable && frontal && this.time - pr.at <= win
    // A Master's charged blast (#188) is not slid through: only out of reach.
    if (c.iframes > 0 && !chained && !(o.blast && c.slideT > 0)) return 'miss'
    if (this.climb && this.offLevel(e, o.kind, o.fromX, o.fromZ, o.floorY)) return 'miss'
    // What a held shield takes off this hit (`blockCut`): 0 = it cannot.
    const cut = blockCut(o, !!e)
    // A lobbed shell drops from above: the shield takes it from any side.
    if (cut > 0 && ((c.blocking && (frontal || !!o.lob) && c.guardBroken <= 0) || chained)) {
      // Only a blockable attack can be parried (a blast is softened at best),
      // and a dash's contact (`parryable`, #172): it stuns the dasher.
      if ((o.blockable || (o.parryable && !!e && o.kind === 'melee')) && (chained || this.time - c.blockPressedAt <= win)) {
        // ── PARRY ──
        this.hitStop = Math.max(this.hitStop, 0.14)
        this.shake(0.25)
        pushHud({ t: 'flash', color: '#bff6ff', strength: 0.5 })
        pushHud({ t: 'text', x: p.x - Math.sin(p.yaw) * 1.4, y: p.y + EYE_H + 0.2, z: p.z - Math.cos(p.yaw) * 1.4, key: 'combat.parry', color: '#7ff4ff' })
        this.fx.sparks(p.x - Math.sin(p.yaw) * 0.8, p.y + EYE_H - 0.3, p.z - Math.cos(p.yaw) * 0.8, '#bff6ff', 18, 7, 0.2)
        sfx('parry')
        bark('parry')
        if (e && o.kind === 'melee' && !steady(e)) {
          e.state = 'stun'
          e.st = 0
          e.stunT = 1.6 + this.stats.parryStunBonus
          e.ring.visible = false
          e.flash = 1
          // A parried dash bounces off the shield, back the way it came (#189).
          if (o.parryable) {
            const l = Math.hypot(e.x - p.x, e.z - p.z) || 1
            shove(this, e, (e.x - p.x) / l * PARRY_BOUNCE, (e.z - p.z) / l * PARRY_BOUNCE)
          }
        }
        c.iframes = Math.max(c.iframes, 0.2)
        if (e && o.kind === 'shot') this.parried = { e, at: this.time }
        // The counter: the shield drops so the stunned machine can be shot
        // at once, with the button still down (the firing waits on
        // `!blocking`). A fresh press raises it again.
        c.riposteT = RIPOSTE
        c.blocking = false
        this.vm.barrier.impact('parry')
        this.coach.use('parry')
        this.walk?.noteBlock()
        this.trainDone('block')
        if (this.map.blockRoom && roomAt(this.map, p.x, p.z) === this.map.blockRoom.room) this.holoDone.perfect = true
        return 'parry'
      }
      // ── BLOCK ──
      // A Master's homing missile (`noChip`, #188): the shield takes it whole.
      // The share comes off what the hit would have cost him, armour and all:
      // off the bare damage a well-armoured Flux lost more behind his shield
      // than without it (owner, 2026-12-24).
      const taken = o.noChip ? 0 : Math.max(1, Math.round(this.unblocked(e, dmg) * (1 - cut) * this.stats.blockDmgMul))
      if (taken > 0) this.lastHitCause = e?.boss ? 'boss' : e ? 'machine' : o.hazard ? 'hazard' : 'other'
      c.power -= dmg * 0.45 * this.stats.blockCostMul
      c.powerDelay = 0.9
      c.hp -= taken
      this.fx.sparks(p.x - Math.sin(p.yaw) * 0.7, p.y + EYE_H - 0.3, p.z - Math.cos(p.yaw) * 0.7, '#7ff4ff', 8, 5)
      this.shake(0.1)
      sfx('block')
      if (c.power > 0) this.vm.barrier.impact('block')
      if (taken > 0) pushHud({ t: 'damage', x: p.x - Math.sin(p.yaw) * 1.2, y: p.y + EYE_H - 0.1, z: p.z - Math.cos(p.yaw) * 1.2, amount: taken, crit: false, weak: false, toPlayer: true })
      if (this.stats.reflectPct > 0 && e) {
        this.system.damageEnemy(e, Math.round(dmg * this.stats.reflectPct), { crit: false, charge: 0, fromX: p.x, fromZ: p.z, x: e.x, y: e.y + e.def.aimY, z: e.z, color: '#7ff4ff' })
      }
      if (c.power <= 0) {
        c.power = 0
        c.guardBroken = 0.7
        c.blocking = false
        this.vm.barrier.impact('break')
        sfx('guardCrack')
        pushHud({ t: 'text', x: p.x - Math.sin(p.yaw) * 1.4, y: p.y + EYE_H + 0.1, z: p.z - Math.cos(p.yaw) * 1.4, key: 'combat.guardCracked', color: '#ff8a5a' })
      }
      this.coach.use('block')
      this.walk?.noteBlock()
      this.trainDone('block')
      this.checkDown()
      return 'block'
    }
    // ── HIT ──
    let taken = Math.max(1, Math.round(this.unblocked(e, dmg)))
    if (this.setup.tutorial) taken = tutorialHitFloor(taken, c.maxHp, e, o.kind)
    this.lastHitCause = e?.boss ? 'boss' : e ? 'machine' : o.hazard ? 'hazard' : 'other'
    if (e?.boss) this.guardHardest = Math.max(this.guardHardest, taken)
    c.hp -= taken
    c.iframes = o.quick ?? 0.8
    // A barrel or a press flattens him like a cartoon (#280, #116): no jolt, no shake.
    const flat = !!o.hazard && SQUASH_HAZARDS.has(o.hazard)
    c.hurtT = flat ? 0 : 0.25
    if (flat) {
      this.flatT = FLAT_FOR
      c.charging = false
      c.charge = 0
      sfx('fumble')
    } else this.shake(0.35)
    feedDamage(p, e, o.fromX, o.fromZ, taken, c.maxHp) // the hurt sound from its side + the HUD's marker
    pushHud({ t: 'hurt', strength: Math.min(1, taken / (c.maxHp * 0.25)) })
    this.onPlayerHurt(taken)
    if (o.blockable) this.coach.blockableHit()
    // The block lesson's shot got through (#129): the room's yellow marker
    // said what to look at, nothing said what to do with it. Atlas says it on
    // every miss until the block is learned (its cooldown keeps it from
    // stacking up under a quick-firing machine).
    if (o.blockable && this.training.id === 'block' && !this.training.done.has('block')) this.say('help.blockMiss')
    // Knock the player back a touch (less on the climb: a narrow walkway)
    const kx = p.x - o.fromX
    const kz = p.z - o.fromZ
    const kl = Math.hypot(kx, kz) || 1
    const kb = this.climb ? 1.5 : 4
    p.vx += (kx / kl) * kb
    p.vz += (kz / kl) * kb
    this.checkDown()
    // Flux yelps: what hit him, or a groan the moment health drops under 30 %.
    if (!c.dead) {
      const crossedLow = c.hp / c.maxHp < 0.3 && (c.hp + taken) / c.maxHp >= 0.3
      bark(crossedLow ? 'lowHp' : barkFor({ hazard: o.hazard, element: e?.element, hard: o.kind === 'aoe' || isHardHit(taken, c.maxHp, !!e?.boss) }))
    }
    // A machine's hard hit mid-charge can shake it loose. Never a trap's or
    // a hazard's (no machine behind it), never in the tutorial.
    if (e && !c.dead && !this.setup.tutorial && !this.exit.active && !flow.modal &&
      this.fumble.roll(c.charging, isHardHit(taken, c.maxHp, !!e.boss))) this.fumbleCharge()
    if (o.hazard && !c.dead) this.maybeTrapCam(o.hazard, o.fromX, o.fromZ)
    // A hit shatters the ice (#211, Absolute Zero).
    if (this.frozenT > 0) { this.frozenT = 0; this.slowT = 0 }
    return 'hit'
  }

  /** Where a squash shot looks from Flux (#116): the open floor along his
   *  facing, its back, or a side, whichever runs furthest (3 m at most). A
   *  barrel's (`along`: the way it rolled) films across its lane if that is
   *  open: along it, the barrel stood between the camera and him. */
  private squashAim(along: number | null): { tx: number; tz: number; hyaw: number } {
    const p = this.player
    let best = { tx: p.x - Math.sin(p.yaw) * 3, tz: p.z - Math.cos(p.yaw) * 3, hyaw: p.yaw }
    let reach = -1
    const base = along ?? p.yaw
    const turns = along === null ? [0, Math.PI, Math.PI / 2, -Math.PI / 2] : [Math.PI / 2, -Math.PI / 2, 0, Math.PI]
    for (const [n, turn] of turns.entries()) {
      const a = base + turn
      const dx = -Math.sin(a)
      const dz = -Math.cos(a)
      let d = 0
      while (d < 3) {
        const f = floorAt(this.nav, p.x + dx * (d + 0.5), p.z + dz * (d + 0.5))
        if (f < -50 || Math.abs(f - p.y) > 0.6) break
        d += 0.5
      }
      // The front frame stands at his facing's back side: he turns so that
      // is the open floor (and faces the camera).
      if (d > reach) { reach = d; best = { tx: p.x + dx * 3, tz: p.z + dz * 3, hyaw: a + Math.PI } }
      // Across a barrel's lane, open enough: take it.
      if (along !== null && n < 2 && d >= 2.5) break
    }
    return best
  }

  /**
   * A hazard's first hit of its kind in a mission gets a short freeze-frame on
   * Flux (`sim/freezeCam.ts`): the camera swings in front of him while he
   * shakes in the jolt, the flames, the frost — so "that hurt, and why" reads
   * at once. Later hits of the same kind stay first person. Never in a boss
   * fight, never on top of another shot, and not while a machine is awake
   * close by (the freeze would hide a live threat's wind-up).
   */
  private maybeTrapCam(hazard: string, fromX: number, fromZ: number): void {
    // A squash is shown every time; the other traps once a mission.
    const squash = SQUASH_HAZARDS.has(hazard)
    if ((!squash && this.trapCamSeen.has(hazard)) || this.freeze.active || this.exit.active || flow.modal) return
    if (this.bossStarted && this.boss && this.boss.state !== 'dead') return
    const p = this.player
    for (const o of this.enemies) {
      if (o.state !== 'dead' && o.awake && !o.dormant && Math.hypot(o.x - p.x, o.z - p.z) < KILLCAM_ALERT_R * 0.75) return
    }
    this.trapCamSeen.add(hazard)
    this.trapCamHazard = hazard
    // The shot plays the flattening and the pop back up itself: the first
    // person view is not left flat after it.
    if (squash) {
      this.flatT = 0
      this.squashPopped = false
      if (hazard === 'crush') this.climb?.liftCrusherNear(p.x, p.z, 0)
    }
    this.startFreeze({
      kind: 'trap', dur: squash ? SQUASH_DUR : TRAP_CAM_DUR, frame: 'front', skippable: true,
      fx: hazard === 'volt' ? 'volt' : hazard === 'ice' ? 'ice' : hazard === 'flame' ? 'flame' : squash ? 'flat' : 'spikes',
      // A press stands right on him: the camera looks at him from along the
      // walkway's open side (aimed at the press, or at a wall, it ended up
      // above him, looking down at the floor).
      ...(squash ? this.squashAim(hazard === 'barrel' ? Math.atan2(-(p.x - fromX), -(p.z - fromZ)) : null) : { tx: fromX, tz: fromZ }), ty: p.y + 1
    })
  }

  /**
   * Flux loses control of his charge (`sim/fumble.ts`): it goes off at the
   * level it had reached, wild; the arm flails, he blurts a line, and now
   * and then the jolt stuns him. Also the DEV hook's (`window.__fumble`).
   */
  fumbleCharge(): void {
    const c = this.combat
    const p = this.player
    const f = this.fumble
    const info = chargeInfo(c.charging ? c.charge : 0, this.stats)
    c.charging = false
    c.charge = 0
    const say = f.start()
    const dir = strayDir(p.yaw, p.pitch, f.rng, _stray)
    if (info.level === 0) this.firePellet(dir)
    else this.fireCharged(info.level, false, dir)
    if (f.stunned) this.shake(0.3)
    sfx('fumble')
    hud.sayKey = say
    hud.saySeq++
    // His line is voiced on the bark channel: it never cuts Atlas or Vex off.
    playVoice(say, 'bark')
  }

  private checkDown(): void {
    const c = this.combat
    if (this.firstBossGuard()) return
    if (c.hp > 0) return
    if (this.stats.lastStand && !c.lastStandUsed) {
      c.lastStandUsed = true
      c.hp = 1
      c.iframes = 1.5
      pushHud({ t: 'toast', key: 'combat.lastStand', color: '#ffd84a' })
      return
    }
    c.hp = 0
    this.onPlayerDown()
  }

  /** The first boss fight: the tutorial's Core Master standing, its fight on. */
  get firstBossFight(): boolean {
    const b = this.boss
    return !!this.setup.tutorial && this.bossStarted && !!b && b.state !== 'dead' && !this.finished
  }

  /** The Blaze stage before its Master's first fall this run
   *  (Event-Analysis 2.8.3: 90 % beat the Scrapper, 69 % the Blaze Master). */
  private get blazeFirstClear(): boolean {
    return this.quest?.kind === 'story' && this.setup.sector === 'blaze' && !profile.world.bosses.includes('blazeMaster')
  }

  /** A boss fight under the safety net (`sim/bossGuard.ts`): the first boss,
   *  and the Blaze Master until it has fallen once (Event-Analysis 2.8.3). */
  get guardedBossFight(): boolean {
    if (this.firstBossFight) return true
    const b = this.boss
    return this.blazeFirstClear && b?.bossId === 'blazeMaster' && this.bossStarted && b.state !== 'dead' && !this.finished
  }

  /**
   * The first boss's safety net (`sim/bossGuard.ts`), after every hit: in
   * danger, a gel from the pack goes in on its own; with none left, Atlas
   * repairs him once. True when it caught a down (health was gone).
   */
  private firstBossGuard(): boolean {
    const c = this.combat
    if (c.dead || !this.guardedBossFight) return false
    const act = guardAction({ hp: c.hp, maxHp: c.maxHp, tanks: profile.inv.tanks, atlasUsed: this.guardAtlasUsed, hardest: this.guardHardest })
    if (!act) return false
    const caught = c.hp <= 0
    if (caught) c.hp = 1
    if (act === 'gel') {
      // `useTank` refuses outside play; the hit that got here was in play.
      if (!this.useTank()) { if (caught) c.hp = 0; return false }
      pushHud({ t: 'toast', key: 'combat.autoGel', color: '#8dff7a' })
    } else {
      this.guardAtlasUsed = true
      c.hp = c.maxHp
      c.power = c.maxPower
      hud.gelFrom01 = 0
      hud.gelUse++
      this.fx.riseRing(this.player.x, this.player.y + 0.1, this.player.z, '#8dff7a', 0.9, 20)
      pushHud({ t: 'flash', color: '#8dff7a', strength: 0.35 })
      sfx('tank')
      this.atlas?.sayNow('warn.bossSave')
      this.atlas?.say('warn.bossSaveGel')
    }
    c.iframes = Math.max(c.iframes, 1.5)
    playtest.bossGuard(act)
    this.dirty = true
    return caught
  }

  // ─── The climb (`sim/climb.ts`): heights ────────────────────────────────────

  /** A hit that cannot reach Flux's level: a floor blast (a stomp, a shell,
   *  a crusher) on another floor than his, a melee blow from a machine on
   *  another platform. Shots are tested in 3D by the combat system. */
  private offLevel(e: Enemy | null, kind: 'melee' | 'aoe' | 'shot', fromX: number, fromZ: number, floorY?: number): boolean {
    const py = this.player.y
    // (A lobbed shell strikes where it lands, not on the floor it was thrown from)
    if (kind === 'aoe' && floorY !== undefined) return Math.abs(floorY - py) > 1.2
    if (kind === 'aoe') return Math.abs(Math.max(-60, floorAt(this.nav, fromX, fromZ)) - py) > 1.2
    // (In mid-leap its body is where the arc has it)
    if (kind === 'melee' && e) return Math.abs((e.floor ?? 0) + (e.leap ? e.y : 0) - py) > 1.6
    return false
  }

  /**
   * One step of Flux's body on the tower (after the walk velocity is
   * blended): ladders, the lift under him, gravity, a pit fall. Writes the
   * new x, z to `out`, like `moveCircle`.
   */
  private stepClimb(out: [number, number], fwdX: number, fwdZ: number, rightX: number, rightZ: number, dt: number, sliding: boolean): void {
    const cl = this.climb!
    const p = this.player
    const inp = this.input
    // The stick in world space: toward a ladder's wall climbs it.
    const wx = fwdX * inp.moveY + rightX * inp.moveX
    const wz = fwdZ * inp.moveY + rightZ * inp.moveX
    cl.stepBody(p, out, wx, wz, dt, sliding)
    // A slide off a pit edge became a dash leap: the slide is over, the
    // leap flies on its own momentum.
    if (cl.leapt) this.combat.slideT = 0
    // An edge-leap: the take-off reads as one (a whoosh, a dust puff, a kick
    // of the view), and it counts as the gap lesson done.
    if (cl.edgeLeapt) {
      this.sfx('slide', p.x, p.z)
      this.fx.emit({ x: p.x, y: p.y + 0.1, z: p.z, color: '#dfefff', size: 0.9, sizeEnd: 1.6, life: 0.25 })
      this.shake(0.08)
      // Outside the tutorial's gap lesson a take-off is enough (no lesson to keep).
      if (!this.walk) this.onEdgeLeap()
    }
    // Any way over the gap counts for its lesson: a dash leap, or an
    // edge-leap off a side cell rather than the arrowed middle — once he is
    // down on solid floor past the edge. It used to count over the pit, so a
    // fall counted too: the gate opened and the card said "Defeat Scrapper"
    // with Flux in the spikes (playtest 2026-12-14).
    const gapGate = this.walk?.current
    if (!this.training.done.has('gap') && gapGate?.steps.includes('gap' as never) && roomAt(this.map, out[0], out[1]) === gapGate.room) {
      const t = this.map.terrain
      const k = Math.floor(out[1] / CELL) * this.map.w + Math.floor(out[0] / CELL)
      if (cl.pitted) this.gapAir = false
      else if (cl.leapt || cl.edgeLeapt || (t?.pit[k] && cl.pitDark < 0.05)) this.gapAir = true
      else if (this.gapAir && p.ground && !t?.pit[k]) {
        this.gapAir = false
        this.onEdgeLeap()
        this.slidePulseUntil = -1
      }
    }
    if (cl.landSpeed > 8) {
      this.shake(Math.min(0.3, (cl.landSpeed - 8) * 0.04))
      this.sfx('stomp', p.x, p.z)
      this.fx.emit({ x: out[0], y: p.y + 0.1, z: out[1], color: '#dfefff', size: 1.1, sizeEnd: 1.8, life: 0.3 })
    }
    // Falling into a pit: the view darkens on the way down…
    if (cl.pitDark > 0.05) pushHud({ t: 'flash', color: '#05070f', strength: cl.pitDark * 0.85 })
    // …and far enough under the floor, back to the last checkpoint.
    if (cl.pitted) this.pitFall(out)
  }

  /** A pit: PIT_COST of the health (twice that into spikes or lava:
   *  `ClimbRun.pitCost`), and back on the last checkpoint out of a black
   *  screen (MegaMan's pits, softened). It can be the last straw. */
  /**
   * A fall into a pit. MegaMan's pits, softened, and now SHOWN: where the pit
   * has a floor (spikes), Flux lands on it — a short freeze-frame, sparks off
   * his body — and Atlas swoops down, Flux grabs on, and Atlas lifts him back
   * onto the nearest solid footing he stood on. A pit with no floor (off the
   * level) goes straight to the rescue. The fall's cost is paid at once; a
   * fall that ends him is his defeat as before.
   */
  private pitFall(out: [number, number]): void {
    const c = this.combat
    const p = this.player
    const cl = this.climb!
    let dmg = Math.max(1, Math.round(c.maxHp * cl.pitCost * (this.blazeStage ? blazeRelief(c.hp / c.maxHp) : 1)))
    // A pit alone never ends a run (playtest 2026-12-14: two game-overs from
    // falls alone), and the tutorial's cost nothing at all.
    dmg = this.setup.tutorial ? 0 : Math.max(0, Math.min(dmg, c.hp - 1))
    this.pitFalls++
    this.gapAir = false
    this.lastHitCause = 'fall'
    c.hp -= dmg
    sfx('hurt')
    bark('pit')
    if (dmg > 0) pushHud({ t: 'hurt', strength: 0.5 })
    this.dirty = true
    // The gap lesson's fall: back on the take-off arrow, facing the landing;
    // Atlas's one line and the slide button pulsing (a slide off the edge flies).
    const gl = this.gapLink
    const gapRoom = this.walk?.current?.steps.includes('gap' as never) ? this.walk.current.room : -1
    const atGap = !!gl && !this.training.done.has('gap') && gapRoom >= 0 && roomAt(this.map, p.x, p.z) === gapRoom
    const to = (atGap ? { x: gl.fx, z: gl.fz, y: floorAt(this.nav, gl.fx, gl.fz), yaw: gl.yaw } : null) ?? this.rescueSpot(p.x, p.z) ?? cl.respawn()
    if (atGap) {
      this.say('help.gap')
      this.slidePulseUntil = this.time + SLIDE_PULSE_T
    }
    const bottom = cl.pitFloor(p.x, p.z)
    const spikes = bottom > -50
    if (c.hp <= 0 || this.freeze.active) {
      this.placeAfterFall(to, out)
      this.checkDown()
      return
    }
    // The tutorial's falls, and every one after a mission's first: a short
    // fade, not the rescue scene.
    if (this.setup.tutorial || this.pitFalls > 1) {
      pushHud({ t: 'flash', color: '#05070f', strength: PIT_FADE })
      this.placeAfterFall(to, out)
      sfx('beamIn')
      if (dmg > 0) pushHud({ t: 'damage', x: to.x, y: to.y + 1.4, z: to.z, amount: dmg, crit: false, weak: false, toPlayer: true })
      return
    }
    this.rescue = { fx: p.x, fy: p.y, fz: p.z, bottom: spikes ? bottom : p.y, spikes, tx: to.x, ty: to.y, tz: to.z, tyaw: to.yaw }
    p.vx = p.vz = p.vy = 0
    out[0] = p.x
    out[1] = p.z
    this.startFreeze({
      kind: 'rescue', dur: spikes ? RESCUE_SPIKES : RESCUE_VOID, frame: 'front', skippable: true, fx: spikes ? 'spikes' : 'fall',
      hy: spikes ? bottom : p.y, tx: p.x, ty: (spikes ? bottom : p.y) + 1, tz: p.z
    })
    if (spikes) {
      this.sfx('stomp', p.x, p.z)
      this.shake(0.4)
    }
    pushHud({ t: 'damage', x: p.x, y: (spikes ? bottom : p.y) + 1.4, z: p.z, amount: dmg, crit: false, weak: false, toPlayer: true })
  }

  /** The newest recent footing clear of the fall and of every drop, facing
   *  away from the edge (`rescueLanding`). */
  private rescueSpot(x: number, z: number): { x: number; y: number; z: number; yaw: number } | null {
    return rescueLanding(this.nav, this.footing, x, z)
  }

  /** Keep a short trail of solid footing (every FOOT_EVERY on real ground —
   *  never a lift, a ladder or the air). */
  private noteFooting(dt: number): void {
    const p = this.player
    this.footT -= dt
    if (this.footT > 0 || !p.ground || p.plat >= 0 || p.ladder >= 0 || !this.climb) return
    if (floorAt(this.nav, p.x, p.z, p.y) !== p.y) return
    this.footT = FOOT_EVERY
    this.footing.push([p.x, p.z, p.y, p.yaw])
    if (this.footing.length > FOOT_KEEP) this.footing.shift()
  }

  /** Put Flux down after a fall (the rescue's end, or at once). */
  private placeAfterFall(at: { x: number; y: number; z: number; yaw: number }, out?: [number, number]): void {
    const c = this.combat
    const p = this.player
    p.x = p.px = at.x
    p.z = p.pz = at.z
    if (out) {
      out[0] = at.x
      out[1] = at.z
    }
    p.y = p.py = p.safeY = at.y
    p.yaw = at.yaw
    p.vx = p.vz = p.vy = 0
    p.ground = true
    p.ladder = -1
    p.plat = -1
    p.air = 0
    p.mantle = 0
    p.path = null
    c.slideT = 0
    c.iframes = Math.max(c.iframes, 1.2)
    if (this.climb) this.climb.edgeFlight = false
    this.pitHold = PIT_HOLD_MAX
    this.pitHeld = true
    this.fx.riseRing(at.x, at.y + 0.1, at.z, PAL.glowCyan, 0.9, 20)
  }

  /** The rescue's shot this frame: Flux on the spikes, Atlas coming down, the
   *  lift back up (an arc over the gap), set down. Writes the freeze spec's
   *  hero and subject, and Atlas's spot. */
  private poseRescue(): { x: number; y: number; z: number; hang: boolean } | null {
    const r = this.rescue
    const s = this.freeze.shot
    if (!r || !s || s.kind !== 'rescue') return null
    // On the spikes's clock: a fall into the void has no landing on them, so
    // it starts RESCUE_IMPACT in (it was minus: Atlas stopped halfway down,
    // the lift never played and Flux was put back by a cut).
    const t = this.freeze.t + (r.spikes ? 0 : RESCUE_IMPACT)
    let x = r.fx
    let y = r.bottom
    let z = r.fz
    let hang = false
    if (t > RESCUE_GRAB) {
      const k = Math.min(1, (t - RESCUE_GRAB) / RESCUE_LIFT)
      const e = k * k * (3 - 2 * k)
      x = r.fx + (r.tx - r.fx) * e
      z = r.fz + (r.tz - r.fz) * e
      y = r.bottom + (r.ty - r.bottom) * e + Math.sin(e * Math.PI) * 3
      hang = k < 1
    }
    s.hx = x
    s.hy = y
    s.hz = z
    s.hyaw = r.tyaw
    s.tx = x
    // Framed for both: Flux and Atlas over him.
    s.ty = y + 1.7
    s.tz = z
    // Atlas, big: from high above, down over him, then carrying him up on
    // its tractor beam.
    const down = Math.min(1, Math.max(0, (t - RESCUE_IMPACT * 0.8) / (RESCUE_GRAB - RESCUE_IMPACT * 0.8)))
    const ay = y + RESCUE_ATLAS_Y + (1 - down) * 7
    this.atlasWorldAt.set(x + 0.1, ay, z)
    this.atlasWorldSet = true
    this.atlasWorld?.root.scale.setScalar(RESCUE_ATLAS_SCALE)
    const tr = this.tractor
    if (tr) {
      const on = Math.min(1, Math.max(0, (t - (RESCUE_GRAB - 0.3)) / 0.3))
      tr.visible = on > 0
      if (on > 0) {
        const top = ay - 0.5
        const len = Math.max(0.5, top - y)
        tr.position.set(x + 0.1, y + len / 2, z)
        tr.scale.set(1, len, 1)
        ;(tr.material as MeshBasicMaterial).opacity = on * (0.32 + 0.12 * Math.sin(this.freeze.t * 18))
        if (Math.random() < 0.6) this.fx.emit({ x: x + (Math.random() - 0.5) * 1.2, y: y + Math.random() * len, z: z + (Math.random() - 0.5) * 1.2, vy: 2.5, color: PAL.glowCyan, size: 0.18, sizeEnd: 0.02, life: 0.5 })
      }
    }
    return { x, y, z, hang }
  }

  killXp(e: Enemy, xp: number): number {
    return this.firstMission ? firstMissionXp(e, xp) : xp
  }

  /** Flux finds the hidden way: XP, once a save (`sim/tutorialXp.ts`). */
  private stepHiddenWay(): void {
    if (this.map.hiddenWay === undefined || !this.firstMission || this.hiddenWayPaid) return
    const p = this.player
    if (roomAt(this.map, p.x, p.z) !== this.map.hiddenWay) return
    this.hiddenWayPaid = true
    if (profile.world.seen.includes(HIDDEN_WAY_KEY)) return
    profile.world.seen.push(HIDDEN_WAY_KEY)
    this.xp += HIDDEN_WAY_XP
    pushHud({ t: 'toast', key: 'mission.hiddenWay', params: { n: HIDDEN_WAY_XP }, color: '#ffd84a' })
    sfx('objective')
    this.gainXp(HIDDEN_WAY_XP)
    this.dirty = true
  }
  private hiddenWayPaid = false

  onEnemyKilled(e: Enemy, xp: number): void {
    // An ordinary machine breaks into its parts at once; a boss at the end
    // of its death throes (`stepShatter`).
    // A challenge's mini-boss at the end of its own (`MINI_SHATTER_AT`).
    if (!e.boss && !e.challenge) this.shatterEnemy(e)
    if (e.challenge) miniBossDied(this, e)
    this.xp += xp
    this.kills++
    profile.stats.kills++
    if (this.combat.target === e) {
      this.combat.target = null
      this.levelViewT = LEVEL_VIEW_T
    }
    // Weapon XP only for a weapon Flux owns: a borrowed one he has not won
    // yet (`sim/borrowed.ts`) never ranks up.
    if (e.lastWeapon && profile.hero.weapons.includes(e.lastWeapon as WeaponId)) this.weapons.onKill(e.lastWeapon)
    if (e.boss) {
      // Its little clones fall apart with it.
      for (const o of this.enemies) if ((o.kind === 'scrapling' || o.kind === 'voltling') && o.state !== 'dead') this.system.killEnemy(o)
      // The shutter stays shut: the way out is the beam, from inside the
      // arena, where the exit drone has room (a corridor clipped its camera).
      pushHud({ t: 'toast', key: 'mission.bossDown', params: { boss: e.nameKey }, color: '#ffd84a' })
      // A boss is down: checkpoint now (the push is paced to the portal's 30 s write limit).
      saveProfile()
      void flushSaveNow()
      // The big red card, once per Core Master however its death is reported.
      if (!this.bossBannered.has(e)) {
        this.bossBannered.add(e)
        showBanner('bossDown')
        this.bossFellAt = this.time
        if (e.bossId === 'vexMk1') {
          // Vex sinks ("a second opinion…"); Atlas's "We did it!" waits for the Grand Master.
          this.playScene(mk1DefeatBeats(), 'title', null)
          // Vex presses his button: the Grand Master (#101).
          this.finale?.start(e.x, e.z)
        } else {
          // A Master's first clear: what freeing it did, and the weapon Flux copied.
          const bid = e.bossId ?? ''
          const first = this.setup.quest?.kind === 'story' && !!VEX_BOSS_KEY[bid] && !profile.world.bosses.includes(bid)
          const beats = first ? freedBeats(bid) : []
          if (beats.length) this.playScene(beats, 'top', null)
          else this.atlas?.event('bossDown')
          this.onBossDownWeapon(e)
          // Boss tempo (#191): how fast it fell sets the next one's step
          // (the intro is not the player's time).
          if (!this.setup.tutorial && !tempoExempt(e.bossId) && this.bossFightAt >= 0) {
            const secs = this.time - this.bossFightAt - BOSS_INTRO_T
            profile.world.bossTempo = nextBossTempo(profile.world.bossTempo ?? 0, secs)
            saveProfile()
          }
        }
      }
    }
    this.objects.onEnemyKilled(e)
    this.sky?.onKilled(e)
    this.life?.onKill(e)
    this.repairs.onKill(e)
    this.gainXp(xp)
    this.dirty = true
    this.maybeKillCam(e)
  }

  private bossDoor(): DoorState | null {
    if (!this.bossRoom) return null
    return this.doors.find(d => d.to === this.bossRoom!.id) ?? null
  }

  /** A Core Master meets the Flux at his door, not the one who beamed in: the
   *  levels and the gear of the way count into his health (`bossHpMul`), or
   *  every one of them made him the easier. About fourteen perfect full charges
   *  the first time (owner, 2026-12-27; `sim/balance.ts` `arrivals`). Not Vex
   *  (nor the Grand Master, who takes his health), nor a board run. */
  private fitBoss(b: Enemy): void {
    if (this.runMul || tempoExempt(b.bossId)) return
    const grown = bossHpMul(this.stats, this.setup.enemyLevel) / this.bossFit
    if (grown <= 1) return
    const left = b.hp / b.maxHp
    b.maxHp = Math.round(b.maxHp * grown)
    b.hp = Math.round(b.maxHp * left)
  }
  /** `bossHpMul` as the boss was built. */
  private bossFit = 1

  /** Crossing into the boss room: shutter slams, name card, bar fills, fight. */
  private startBoss(): void {
    const b = this.boss
    // A resume after the kill restores the boss dead: no second entrance.
    if (!b || this.bossStarted || b.state === 'dead') return
    this.bossStarted = true
    this.bossFightAt = this.time
    this.fitBoss(b)
    startBossIntro(b)
    const d = this.bossDoor()
    if (d) {
      d.locked = true
      d.opening = false
      d.open = 1
      d.closing = true
      this.nav.pathBlock[d.cellJ * this.map.w + d.cellI] = 2
    }
    hud.bossName = b.nameKey
    hud.bossStyle = ''
    hud.bossHp01 = 0
    hud.titleStyle = ''
    hud.titleKey = b.nameKey
    hud.titleSub = `sector.${this.setup.sector}`
    hud.titleShownAt = performance.now()
    this.bossBarT = 0
    this.combat.target = b
    sfx('bossIntro')
    setMusicTrack('boss')
    this.shake(0.3)
    // Dr. Vex presents his Master (once ever; later entrances get his laugh), or lands the Mk-I.
    const bid = b.bossId ?? ''
    this.mk1Signal = b.phase2
    if (bid === 'vexMk1') {
      // Atlas's element call-outs are said at once, mid-fight: load them now.
      for (const el of new Set(Object.values(MK1_CALL))) prefetchVoice(`atlas.mk1.${el}`)
      if (!vexSeen('mk1:intro')) {
        b.beatHold = MK1_INTRO_HOLD
        this.playScene(mk1IntroBeats(), 'title', 'mk1:intro')
      }
    } else if (VEX_BOSS_KEY[bid]) {
      if (!vexSeen(`present:${bid}`)) this.playScene(presentBeats(bid), 'title', `present:${bid}`)
      else playVoiceSoon('vex.laugh.short')
    }
    // The name card holds until the Master can be hurt (`hud.titleHeld`); the
    // Mk-I's long presentation keeps its own clock (its card would sit over Vex).
    hud.titleHeld = !b.beatHold
  }

  /** A press that cannot be granted now is always answered: the sound, its
   *  button shakes (`hud.refused`), and the reason in words where the button
   *  cannot show it (one player pressed H 11 times and 3 nine times, unanswered). */
  private refuse(what: 'gel' | 'w0' | 'w1' | 'w2', key?: string): void {
    sfx('denied')
    hud.refused = { what, n: hud.refused.n + 1 }
    if (key) pushHud({ t: 'toast', key, color: '#ff9a8a' })
  }

  /** Special weapon in slot i (HUD button / 1 / 2). */
  fireWeapon(i: 0 | 1): void {
    const id = profile.hero.slots[i] as WeaponId | ''
    if (hud.phase !== 'play' || this.combat.dead || this.fumble.panicking) return
    if (!id) { this.refuse(i === 0 ? 'w0' : 'w1', 'combat.noWeapon'); return }
    if (this.gunUnder()) { this.refuse(i === 0 ? 'w0' : 'w1'); this.drownShot(); return }
    const m = this.muzzle()
    const aim = this.aimDir(m)
    const r = this.weapons.use(i, id, m, aim)
    // Said, not just refused: a tap mid-cooldown did nothing visible.
    if (r === 'cooldown') this.refuse(i === 0 ? 'w0' : 'w1')
    if (r === 'ok') {
      fightHook.log?.shot('special')
      this.coach.use('weapon')
      this.lessons.weaponFired()
      this.vmFlash = 1
      this.vmFlashColor = WEAPONS[id].color
      this.combat.recoil = 1
      this.makeNoise(12)
      if (aim[3] && !aim[3].awake && !aim[3].hold) wake(this, aim[3])
    } else if (r === 'energy') {
      this.refuse(i === 0 ? 'w0' : 'w1', 'combat.noEnergy')
      this.atlas?.say('warn.weEmpty')
    }
  }

  // ─── The borrowed weapon (`sim/borrowed.ts`) ──────────────────────────────

  /** A mission's capsules, from the map seed (none in the tutorial). Build
   *  time, before the precompile; each hangs under its room's group. */
  private buildBorrowed(): void {
    const spots = planBorrowed(this.map, {
      tutorial: !!this.setup.tutorial, owned: profile.hero.weapons, slots: profile.hero.slots
    })
    this.borrowed = new BorrowedRun(this, spots, (s) => {
      const v = buildWeaponCapsule(s.weapon)
      v.root.position.set(s.x, s.y, s.z)
      this.propParent(s.x, s.z).add(v.root)
      return v
    }, this.setup.tutorial ? TUTORIAL_LENT_SHOTS : Infinity)
  }

  /** The borrowed weapon (third button / 3): no Weapon Energy, one charge a
   *  shot. Gale Guard's throw rides on the charge its cast paid. */
  fireBorrowed(): void {
    const b = this.borrowed
    const id = b.slot.id
    if (hud.phase !== 'play' || this.combat.dead || this.fumble.panicking) return
    if (!id) { this.refuse('w2', 'combat.noWeapon'); return }
    const throwing = id === 'galeGuard' && this.weapons.guardT > 0
    if (b.slot.shots <= 0 && !throwing) return
    if (this.gunUnder()) { this.refuse('w2'); this.drownShot(); return }
    const m = this.muzzle()
    const aim = this.aimDir(m)
    if (this.weapons.use(2, id, m, aim, true) !== 'ok') { this.refuse('w2'); return }
    b.fired(throwing)
    if (!throwing && b.slot.shots === 1) this.atlas?.say(`warn.borrowedLast.${id}` as AtlasLine)
    this.vmFlash = 1
    this.vmFlashColor = WEAPONS[id].color
    this.combat.recoil = 1
    this.makeNoise(12)
    if (aim[3] && !aim[3].awake && !aim[3].hold) wake(this, aim[3])
    this.dirty = true
  }

  /** Capsules walked into, and a borrowed weapon running dry: a pop in its
   *  colour at the muzzle (not while its Gale Guard leaves are still out). */
  private updateBorrowed(dt: number, playing: boolean): void {
    const b = this.borrowed
    if (b.update(dt, this.time, this.player, playing)) this.dirty = true
    if (b.checkSpent(b.slot.id === 'galeGuard' && this.weapons.guardT > 0)) {
      const m = this.muzzle()
      this.fx.flash(m[0], m[1], m[2], b.lastColor, 1.2, 0.22)
      this.fx.sparks(m[0], m[1], m[2], b.lastColor, 10, 4, 0.14)
      this.vmFlash = 1
      this.vmFlashColor = '#ffffff'
      this.dirty = true
    }
  }

  /** Live XP → profile. A level-up mid-mission is a full repair + fanfare;
   *  the attribute pick waits for a calm moment (see LevelUpModal). */
  private gainXp(xp: number): void {
    const gained = grantXp(xp)
    if (gained > 0) {
      const c = this.combat
      this.stats = computeStats()
      c.maxHp = this.stats.maxHp
      c.maxWe = this.stats.maxWe
      c.maxPower = this.stats.maxPower
      c.hp = c.maxHp
      c.we = c.maxWe
      const p = this.player
      this.fx.riseRing(p.x, p.y + 0.1, p.z, '#ffd84a', 1.1, 26)
      pushHud({ t: 'flash', color: '#ffd84a', strength: 0.45 })
      pushHud({ t: 'toast', key: 'progress.levelUp', params: { n: profile.level }, color: '#ffd84a' })
      // (Each level is a Skill Chip too: `chipsAvailable`)
      pushHud({ t: 'chip', n: gained })
      playtest.levelReached(profile.level)
      // The Hard Hat's level-up act; it plays the sting as it starts.
      pushHud({ t: 'celebrate', kind: 'levelUp' })
    }
  }

  // ─── Objective host ─────────────────────────────────────────────────────────

  lootTaken(key: string): boolean {
    return profile.world.seen.includes(`loot:${key}`)
  }

  onChestOpened(c: Chest): void {
    this.chestsOpened++
    profile.stats.chests++
    const lvl = this.setup.enemyLevel
    // Bolts burst out of every chest; an item drops by rarity chance.
    const bolts = Math.round((12 + lvl * 6) * (c.supply ? 1.2 : 1) * this.stats.boltMul)
    for (let k = 0; k < 5; k++) this.system.spawnPickup('bolt', Math.max(1, Math.round(bolts / 5)), c.x, c.y + 1.0, c.z)
    // An authored prize drops once per save (#115; a save that took it gets
    // a plain chest a notch down, `MissionObjects.place`).
    const loot = c.loot && !this.lootTaken(c.loot.key) ? c.loot : null
    if (loot) profile.world.seen.push(`loot:${loot.key}`)
    const rarity = c.rarity
    const itemChance = loot ? 1 : rarity === 'standard' ? 0.45 : 1
    const seed = (this.map.seed ^ (0x9e37 * (c.id + 1))) >>> 0
    if (Math.random() < itemChance) {
      const it = rollItem(seed, lvl + (loot?.up ?? 0), loot ? { rarity, slot: loot.slot } : { rarity })
      profile.inv.items.push(it)
      profile.inv.fresh.push(it.id)
      this.itemsFound.push(it)
      // Its own card, icon and upgrade check included (`LootCard.vue`): a
      // line in the toast stack went by unread.
      pushHud({ t: 'loot', item: it })
      sfx('loot')
      // No "That's an upgrade" from Atlas: the card says it, and his bubble
      // covered the card's stat line (playtest 2026-10-06).
    }
    if (Math.random() < (this.blazeFirst ? BLAZE_CHEST_GEL : 0.18) && profile.inv.tanks < this.stats.tanksMax) {
      profile.inv.tanks++
      pushHud({ t: 'toast', key: 'loot.tank', color: '#8dff7a' })
    }
    sfx('chestOpen')
    this.chestRoomGuard()
    this.dirty = true
  }

  /**
   * The tutorial's Store room meets its first Bulwark Droid (owner,
   * 2026-12-21; it was a violet and two green drones, 2026-12-14): once its
   * chest is open, or once Flux is all the way in, the droid rides the floor
   * lift up (`sim/chestLift.ts`) and wakes. It fights, but holds no door and
   * no objective (`Enemy.optional`): the way on opens with the chest as before.
   * A quarter less health than its kind (`FIRST_BULWARK_HP`).
   */
  private chestRoomGuard(): void {
    const g = this.walk?.current
    const lift = this.chestLift
    if (!this.setup.tutorial || !g || !g.steps.includes('chest') || !lift || lift.started || this.optionalUp) return
    const room = g.room
    const r = this.map.rooms[room]
    if (!r) return
    const p = this.player
    const e = createEnemy('bulwark', this.setup.enemyLevel, lift.x, lift.z, room)
    e.hp = e.maxHp = Math.round(e.maxHp * TUTORIAL_HP_MUL * FIRST_BULWARK_HP)
    e.optional = true
    e.hold = true
    e.floor = lift.floorY
    e.leash = [r.x0 * CELL, r.z0 * CELL, (r.x0 + r.w) * CELL, (r.z0 + r.h) * CELL]
    e.yaw = Math.atan2(p.x - lift.x, p.z - lift.z)
    this.addEnemy(e)
    lift.start(e)
    this.optionalUp = true
  }

  /**
   * The Scrapper opens its fight with two little clones of itself (owner,
   * 2026-12-21): the moment its entrance is over it spits them out of its
   * chest, one to each side, a step toward Flux; they hop down and run at him
   * (`enemies.ts` 'scrapling'). Under half its health, as it roars, two more
   * come out (owner, 2026-12-27). They all fall apart when it does.
   */
  private stepScraplings(): void {
    const b = this.boss
    if (!b || this.scraplingPairs >= (b.phase2 ? 2 : 1) || b.bossId !== 'scrapper' || !this.bossStarted) return
    if (b.state === 'idle' || b.state === 'alert' || b.state === 'dead' || b.offstage) return
    this.scraplingPairs++
    const room = this.bossRoom
    const p = this.player
    const a = Math.atan2(p.x - b.x, p.z - b.z)
    const fy = floorAt(this.nav, b.x, b.z)
    const chest = SCRAPPER_CHEST_Y * b.rig.root.scale.x
    const leash: [number, number, number, number] | undefined = room
      ? [room.x0 * CELL + 0.6, room.z0 * CELL + 0.6, (room.x0 + room.w) * CELL - 0.6, (room.z0 + room.h) * CELL - 0.6]
      : undefined
    for (const s of [-1, 1]) {
      let spot: [number, number] = [b.x + Math.sin(a) * 1.5, b.z + Math.cos(a) * 1.5]
      for (const r of [2.4, 1.8, 3, 1.3]) {
        const x = b.x + Math.sin(a) * 1.4 + Math.cos(a) * s * r
        const z = b.z + Math.cos(a) * 1.4 - Math.sin(a) * s * r
        if (!isSolidAt(this.nav, x, z) && (!room || roomAt(this.map, x, z) === room.id)) { spot = [x, z]; break }
      }
      const e = createEnemy('scrapling', this.setup.enemyLevel, b.x + Math.sin(a) * 0.6, b.z + Math.cos(a) * 0.6, b.room)
      e.floor = fy
      e.leash = leash
      e.yaw = a
      e.awake = true
      // Out of step: the second swings a beat after the first.
      e.cd = s > 0 ? 1.3 : 0
      e.state = 'act'
      e.attack = 'hop'
      e.st = 0
      e.sx = e.x
      e.sz = e.z
      e.tx = spot[0]
      e.tz = spot[1]
      e.hopY = chest
      e.y = e.py = chest
      this.addEnemy(e)
    }
    this.fx.sparks(b.x + Math.sin(a) * 0.7, fy + chest, b.z + Math.cos(a) * 0.7, '#ffc21a', 16, 6, 0.2)
    this.fx.flash(b.x + Math.sin(a) * 0.7, fy + chest, b.z + Math.cos(a) * 0.7, '#ffd56a', 1.4, 0.14)
    this.sfx('liftOff', b.x, b.z)
  }

  /** The Volt Master's three little clones, and three more later (`sim/voltlings.ts`). */
  private stepVoltlings(): void {
    const b = this.boss
    if (!b || !this.bossStarted || this.voltWaves >= wavesDue(b)) return
    this.voltWaves++
    for (const [k, e] of makeVoltlings(b, { map: this.map, nav: this.nav, room: this.bossRoom, level: this.setup.enemyLevel, player: this.player, stats: this.stats }).entries()) {
      this.addEnemy(e)
      const y = e.floor ?? 0
      // Each out of a bolt off one of his hands
      this.volt?.strike(b.x, y + 1.4, b.z, e.x, y + 0.5, e.z, b.rig.bones[k % 2 ? 'elbowL' : 'elbowR'] ?? null, 0.27)
      this.fx.riseRing(e.x, y + 0.15, e.z, '#a8ecff', 0.5, 10)
      this.fx.sparks(e.x, y + 0.6, e.z, '#fff07a', 10, 5, 0.16)
    }
    this.sfx('crit', b.x, b.z)
  }

  /** The Store room's lift: Flux all the way in starts it (the chest does too). */
  private stepChestLift(dt: number): void {
    const lift = this.chestLift
    if (!lift) return
    if (!lift.started && !this.optionalUp) {
      const g = this.walk?.current
      if (g && g.steps.includes('chest') && fullyIn(this.map, g.room, this.player.x, this.player.z)) this.chestRoomGuard()
    }
    lift.update(dt, this.time)
  }

  onCrateBroken(c: Crate): void {
    // A tutorial crane's supply crate: a health and an energy capsule, bolts.
    if (c.supply) {
      this.system.spawnPickup('hp', 0, c.x, c.y + 0.8, c.z)
      this.system.spawnPickup('we', 0, c.x, c.y + 0.8, c.z)
      this.system.spawnPickup('bolt', 2 + Math.floor(Math.random() * 3), c.x, c.y + 0.8, c.z)
      return
    }
    // The crane's crates: an energy pill, nothing else.
    if (c.crane) {
      this.crane?.forget(c)
      this.system.spawnPickup(Math.random() < 0.55 ? 'we' : 'hp', 0, c.x, c.y + 0.8, c.z)
      return
    }
    // A boss arena's prop: a pill always, a Repair Gel rarely (one a room).
    if (c.arena && this.arena) {
      const d = this.arena.drop()
      if (d === 'tank' && profile.inv.tanks < this.stats.tanksMax) {
        profile.inv.tanks++
        pushHud({ t: 'toast', key: 'loot.tank', color: '#8dff7a' })
        sfx('tank')
        this.dirty = true
      } else this.system.spawnPickup(d === 'tank' ? 'hp' : d, 0, c.x, c.y + 0.8, c.z)
      return
    }
    const n = c.kind === 'barrel' ? 1 : 2
    for (let k = 0; k < n; k++) this.system.spawnPickup('bolt', 2 + Math.floor(Math.random() * 3), c.x, c.y + 0.8, c.z)
    if (Math.random() < 0.12) this.system.spawnPickup(Math.random() < 0.6 ? 'hp' : 'we', 0, c.x, c.y + 0.8, c.z)
  }

  onCoreTaken(_c: Core): void {
    sfx('objective')
    this.dirty = true
  }

  onObjectiveDone(): void {
    // Vex is down, but the Grand Master is coming: the objective waits for it.
    if (this.finale && this.finale.state !== 'done') return
    // A Master's copied weapon still to learn: not done yet (#110: Atlas said
    // "call the drone" over the fallen boss). The pedestal finishes it.
    if (this.weaponOwed) return
    hud.objectiveDone = true
    pushHud({ t: 'toast', key: 'mission.objectiveDone', color: '#8dff7a' })
    pushHud({ t: 'flash', color: '#8dff7a', strength: 0.3 })
    // Atlas's checkmark act; it plays the sting as it starts.
    pushHud({ t: 'celebrate', kind: 'objective' })
    this.dirty = true
  }

  shotHitsProp(x: number, y: number, z: number, r: number, dmg: number, charge: number): boolean {
    return this.shotHitsDecor(x, y, z, x, y, z, r) || this.objects.shotHitsCrate(x, y, z, r, dmg, charge) || this.objects.shotHitsChest(x, y, z, r) ||
      !!this.climb?.shotHits(x, y, z, r, charge) || this.shotHitsCraneLoad(x, y, z, r, charge)
  }

  /**
   * A shot on a room crane's hanging crate (#134: nearly every playtester
   * shot at it and wondered why a charged shot did nothing). Like a crate on
   * the floor: a quick shot TINKs off (the charge shot's moment), a charged
   * one breaks it and its bolts rain down.
   */
  private shotHitsCraneLoad(x: number, y: number, z: number, r: number, charge: number): boolean {
    // The golem on its hook: the first shot lets it down.
    const g = this.golemDrop
    if (g && !g.falling) {
      const { e } = g
      const mid = floorAt(this.nav, e.x, e.z) + (e.hang ?? 0) + GOLEM_CRATE / 2
      if (Math.abs(y - mid) <= GOLEM_CRATE / 2 + r && Math.hypot(x - e.x, z - e.z) <= 0.62 + r) {
        this.fx.sparks(x, y, z, '#ffffff', 6, 4, 0.14)
        this.sfx('tink', x, z)
        g.falling = true
        g.crane.unpark()
        return true
      }
    }
    const cr = this.roomCranes.find(c => c.shotHitsLoad(x, y, z, r))
    if (!cr) return false
    if (charge <= 0) {
      this.fx.sparks(x, y, z, '#ffffff', 6, 4, 0.14)
      pushHud({ t: 'text', x, y: y + 0.3, z, key: 'combat.tink', color: '#dfe7ff' })
      this.sfx('tink', x, z)
      const c = cr.loadAt()
      if (c) this.noteTink(c.x, c.y, c.z)
      this.coach.deflected()
      return true
    }
    const c = cr.breakLoad()
    if (!c) return true
    for (let k = 0; k < 2; k++) this.system.spawnPickup('bolt', 2 + Math.floor(Math.random() * 3), c.x, c.y, c.z)
    // The tutorial's crane crates are supply crates: always a health capsule.
    if (this.setup.tutorial) this.system.spawnPickup('hp', 0, c.x, c.y, c.z)
    else if (Math.random() < 0.12) this.system.spawnPickup(Math.random() < 0.6 ? 'hp' : 'we', 0, c.x, c.y, c.z)
    return true
  }

  /**
   * The tutorial's supply drops (Event-Analysis 2.1.3 follow-up): Flux hurt
   * (under CRANE_SUPPLY_HP) under a crane with a crate on its hook — the crane
   * rolls over a free spot a few metres ahead of him and lets the crate go; it
   * lands whole, and shot open (any shot) it gives a health capsule, an energy
   * capsule and some bolts. Once per crane: its hook never refills.
   */
  private stepCraneSupply(dt: number): void {
    if (!this.setup.tutorial || hud.phase !== 'play' || this.combat.dead) return
    this.stepCraneShow()
    this.stepDuelCrane(dt)
    const c = this.combat
    if (c.hp > c.maxHp * CRANE_SUPPLY_HP) return
    const p = this.player
    for (const cr of this.bringers) {
      if (this.duelOn(cr.spot.room)) continue
      if (!cr.canDrop || !cr.covers(p.x, p.z) || this.time < (this.craneSupplyAt.get(cr) ?? 0)) continue
      // One unopened supply crate under a crane at a time.
      if (this.objects.crates.some(c => c.supply && !c.broken && cr.covers(c.x, c.z))) continue
      const at = this.supplySpot(cr)
      if (!at) continue
      this.craneSupplyAt.set(cr, this.time + CRANE_SUPPLY_GAP)
      if (cr instanceof SkyDrop) this.markDrop(cr, at)
      cr.dropLoad(at.x, at.z, at.y, () => this.standSupply(at.x, at.y, at.z))
      return
    }
  }

  /** The duel's crane: a crate every DUEL_CRATE_EVERY s, near Flux, its landing
   *  spot marked; then it rolls to its feeder and takes the next. */
  private stepDuelCrane(dt: number): void {
    const run = this.crimson
    if (run?.kind !== 'show') return
    const cr = this.bringers.find(c => c.spot.inside && c.spot.room === run.room)
    if (!cr) return
    // (The hound is down: it hangs still while he leaps out past it)
    if (run.over) { cr.stop(); return }
    if (run.t < 0) return
    cr.feed()
    this.duelCrateT -= dt
    if (this.duelCrateT > 0 || !cr.canDrop) return
    if (this.objects.crates.filter(c => c.supply && !c.broken && cr.covers(c.x, c.z)).length >= DUEL_CRATES) return
    const at = this.supplySpot(cr, run.foes) ?? this.duelSpot(cr, run.foes)
    if (!at) return
    this.duelCrateT += DUEL_CRATE_EVERY
    this.duelCrateT = Math.max(this.duelCrateT, DUEL_CRATE_EVERY - 1)
    this.markDrop(cr, at)
    cr.dropLoad(at.x, at.z, at.y, () => this.standSupply(at.x, at.y, at.z), true)
  }
  private duelCrateT = DUEL_CRATE_FIRST

  /** Where a crate is about to come down: the friendly arcs, up until it lands. */
  private markDrop(cr: CrateBringer, at: { x: number; y: number; z: number }): void {
    const time = bringTime(cr instanceof SkyDrop, cr instanceof RoomCrane ? cr.lowest - at.y : 0)
    this.markers.spawn(at.x, at.z, 0.85, time, null, CRATE_MARK, { kind: 'safe' })
  }

  /** Flux is out of the crane's reach (by a door, along the wall): the open
   *  spot under it nearest to him. */
  private duelSpot(cr: CrateBringer, foes: readonly Enemy[]): { x: number; y: number; z: number } | null {
    const p = this.player
    const s = cr.spot
    let best: { x: number; y: number; z: number } | null = null
    let bd = Infinity
    for (let x = s.x0 + 1.2; x < s.x1 - 1; x += 1.6) {
      for (let z = s.z0 + 1.2; z < s.z1 - 1; z += 1.6) {
        const d = Math.hypot(x - p.x, z - p.z)
        if (d < 2.5 || d >= bd || !this.crateFits(cr, x, z, foes)) continue
        bd = d
        best = { x, y: floorAt(this.nav, x, z), z }
      }
    }
    return best
  }

  /** Open floor under the crane, in its room, clear of every crate and foe. */
  private crateFits(cr: CrateBringer, x: number, z: number, foes: readonly Enemy[] = []): boolean {
    if (!cr.covers(x, z) || roomAt(this.map, x, z) !== cr.spot.room || isSolidAt(this.nav, x, z)) return false
    for (let k = 0; k < 8; k++) {
      const b = (k / 8) * Math.PI * 2
      if (isSolidAt(this.nav, x + Math.cos(b) * 0.8, z + Math.sin(b) * 0.8)) return false
    }
    if (foes.some(e => e.state !== 'dead' && Math.hypot(e.x - x, e.z - z) < 2.4)) return false
    return !this.crates().some(o => !o.broken && Math.hypot(o.x - x, o.z - z) < 1.6)
  }

  /** A crane's supply crate stands on the floor now: any shot breaks it (a
   *  hurt Flux needs no charged one for it). */
  private standSupply(x: number, y: number, z: number): void {
    const c = this.objects.addCrate(x, z, Math.random() * Math.PI, 'crate', y)
    c.supply = true
    c.soft = true
    c.hp = 1
  }

  /** The crane that shows itself (`MapData.craneShow`): Flux is in its room,
   *  and it rolls across his view and sets its crate down. Once. */
  private stepCraneShow(): void {
    const show = this.craneShow
    if (!show || !fullyIn(this.map, show.room, this.player.x, this.player.z)) return
    this.craneShow = null
    const cr = this.bringers.find(c => c.spot.room === show.room)
    if (!cr) return
    cr.unpark()
    const [x, z] = show.to
    const y = floorAt(this.nav, x, z)
    if (cr instanceof SkyDrop) this.markDrop(cr, { x, y, z })
    cr.dropLoad(x, z, y, () => this.standSupply(x, y, z), true)
  }

  /** Where a supply crate may land: open floor under the crane, in its room,
   *  2.5–4.5 m from Flux (ahead of him first), clear of every crate. */
  private supplySpot(cr: CrateBringer, foes: readonly Enemy[] = []): { x: number; y: number; z: number } | null {
    const p = this.player
    const fx = -Math.sin(p.yaw)
    const fz = -Math.cos(p.yaw)
    for (const d of [3.2, 2.5, 4.5]) {
      for (const a of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, Math.PI]) {
        const ca = Math.cos(a)
        const sa = Math.sin(a)
        const x = p.x + (fx * ca - fz * sa) * d
        const z = p.z + (fz * ca + fx * sa) * d
        if (!this.crateFits(cr, x, z, foes)) continue
        if (!hasLineOfSight(this.nav, p.x, p.z, x, z)) continue
        const y = floorAt(this.nav, x, z)
        return { x, y: Number.isFinite(y) ? y : 0, z }
      }
    }
    return null
  }

  /** How low a crane's load hangs in `room` (null: no crane there). */
  craneLow(room: number): number | null {
    let low: number | null = null
    for (const c of this.roomCranes) if (c.spot.room === room) low = Math.min(low ?? Infinity, c.lowest)
    return low
  }

  /** A quick shot TINKed off something at (x, y, z): it glances off. */
  noteTink(x: number, y: number, z: number): void {
    this.system.noteTink(x, y, z)
  }

  shotHitsLesson(s: Shot): 'hit' | 'deflect' | null {
    const r = this.lessons.shotHits(s)
    // A quick shot off the training drone (#135): the "TOO WEAK!" says it
    // failed, Atlas says what to do instead — on every one (its cooldown
    // keeps it from stacking up).
    if (r === 'deflect') this.say('help.chargeMiss')
    // Only a charged shot pops one: that is the move learned
    if (r === 'hit' && this.walk) this.trainDone('charge')
    return r
  }

  /** A stage's wall buttons (`sim/secrets.ts`, via `ClimbRun.shotStep`). */
  shotHitsStage(s: Shot): boolean {
    return (this.climb?.shotStep(s) ?? false) || this.cameoDuel.shot(s) || this.shotHitsDecor(s.px, s.py, s.pz, s.x, s.y, s.z, s.radius)
  }

  /** #249: the Master caught at work takes Flux's shots (`sim/cameoDuel.ts`). */
  private cameoDuel = new CameoDuel(this.cameoHost())
  private cameoHost(): CameoDuelHost {
    const self = this
    return {
      get nav() { return self.nav },
      get fx() { return self.fx },
      get stats() { return self.stats },
      get hitStop() { return self.hitStop },
      set hitStop(v) { self.hitStop = v },
      sfx: (n, x, z) => self.sfx(n, x, z),
      shake: (a) => self.shake(a),
      cameo: () => self.life?.cameoBody ?? self.climb?.cameo ?? null,
      arenaBoss: () => self.bossStarted ? null : self.boss,
      felled: (c, b) => self.cameoFelled(c, b)
    }
  }

  /**
   * Flux brought a Master down where he was only passing through: that was the
   * boss fight. The boss of the arena is beaten here and now — his bolts, his
   * XP, his weapon — and never enters it; the lesson room behind it is open.
   */
  private cameoFelled(c: CameoBody, b: Enemy): void {
    const floor = Math.max(0, floorAt(this.nav, c.x, c.z, c.y))
    b.x = b.px = c.x
    b.z = b.pz = c.z
    b.floor = floor
    b.y = b.py = Math.max(0, c.y - floor)
    // (The body that falls apart is the one Flux shot, not the one in the arena)
    c.fall((model) => { this.fallApart(model, 12, 1.5) })
    b.shattered = true
    b.root.visible = false
    b.shadow.visible = false
    b.offstage = false
    this.system.killEnemy(b)
  }

  /** The Thunder Arc on him (`WeaponHost.arcCameo`). */
  arcCameo(range: number, dmg: number, weapon: string, color: string): { x: number; y: number; z: number } | null {
    const p = this.player
    return this.cameoDuel.arc(p.x, p.z, p.yaw, range, dmg, weapon, color)
  }

  /**
   * A player hit along (ax, ay, az) → (bx, by, bz) on the set dressing
   * (#169): the first prop it passes through breaks — it goes from its
   * room's meshes, its body from the floor — and drops a bolt. Tested along
   * the shot's step before the wall stops it, so a prop on a wall's face is
   * reached too.
   */
  private shotHitsDecor(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number): boolean {
    // (A light build's props go with its wall trim: nothing unseen stops a shot.)
    if (!this.decorTargets.length || (this.level.showTrim && !trimFits())) return false
    const d = decorHit(this.decorTargets, ax, ay, az, bx, by, bz, r)
    if (!d) return false
    const c = this.combat
    const { broke, drop } = breakDecor(d, Math.random, c.hp / c.maxHp, c.we / c.maxWe)
    if (!broke) return false
    this.level.breakDecor?.(d.n)
    if (d.navIdx >= 0) this.nav.props[d.navIdx]!.active = false
    const x = (d.x0 + d.x1) / 2
    const y = (d.y0 + d.y1) / 2
    const z = (d.z0 + d.z1) / 2
    this.fx.sparks(x, y, z, this.theme.crate, 14, 5, 0.22)
    this.fx.sparks(x, y, z, '#ffb04a', 8, 4, 0.16)
    this.fx.emit({ x, y, z, color: '#ffffff', size: 1.1, sizeEnd: 1.8, life: 0.18 })
    this.sfx('bonk', x, z)
    const py = Math.max(y, d.y0 + 0.6)
    this.system.spawnPickup('bolt', DECOR_BOLTS, x, py, z)
    if (drop) this.decorFind(drop, d.n, x, py, z)
    return true
  }

  /** A broken prop's rare find (`decorDrop`): a capsule drops where it stood
   *  (on its own floor, its body gone from the nav), a Repair Gel goes to the
   *  pack as the arena's do (a capsule when the pack is full), a Skill Chip to
   *  the Circuits' free chips, a chip item to the inventory with its loot
   *  card, as a chest's item. */
  private decorFind(drop: DecorDrop, n: number, x: number, y: number, z: number): void {
    if (drop === 'hp' || drop === 'we') {
      this.system.spawnPickup(drop, 0, x, y, z)
    } else if (drop === 'gel') {
      if (profile.inv.tanks < this.stats.tanksMax) this.giftGel()
      else this.system.spawnPickup('hp', 0, x, y, z)
    } else if (drop === 'skillChip') {
      grantSkillChip()
      pushHud({ t: 'chip', n: 1 })
      sfx('loot')
      this.dirty = true
    } else {
      const seed = (this.map.seed ^ (0x5bd1 * (n + 1)) ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0
      const it = rollItem(seed, this.setup.enemyLevel, { slot: 'chip' })
      profile.inv.items.push(it)
      profile.inv.fresh.push(it.id)
      this.itemsFound.push(it)
      pushHud({ t: 'loot', item: it })
      sfx('loot')
      this.dirty = true
    }
  }

  /** A charged shot into the sky (#181): a nearby taxi or drone meets it. */
  lureSky(s: Shot): void {
    if (!bareTier()) this.city?.lure(s.x, s.y, s.z, s.vx, s.vy, s.vz, s.life * Math.hypot(s.vx, s.vy, s.vz))
  }

  /** A player shot over the walls on the city's traffic (#169): a downed
   *  taxi or parcel drone bursts into flame, with a bang, and sinks. */
  shotHitsSky(s: Shot): boolean {
    if (bareTier() || !this.city?.shotHits(s.x, s.y, s.z, s.radius, _v)) return false
    this.fx.orbBurst(_v.x, _v.y, _v.z, '#ff7a3a', 3)
    this.fx.flash(_v.x, _v.y, _v.z, '#ffd27a', 7, 0.3)
    this.fx.sparks(_v.x, _v.y, _v.z, '#ffb04a', 18, 9, 0.5)
    // Far off, but loud enough to tell: the clamp in `sfx` would all but
    // mute it at this range.
    sfx('explode', 0, 0.5)
    return true
  }

  /** A secret's prize (`ClimbHost.secretPrize`): a Repair Gel past the cap
   *  (a secret is worth breaking the rule for), or a borrowed weapon — the
   *  one this mission's capsules lend, else one chosen the same way; 'gear'
   *  a Tuned (blue) buster at the player's level as of pickup (the
   *  tutorial's item level is fixed at 1, a returning hero's is not) and
   *  a Skill Chip.
   *  A once-per-save prize (`SecretSpec.once`) is recorded as a chest's
   *  authored loot is (`lootTaken`). */
  secretPrize(prize: SecretSpec['prize'], x: number, y: number, z: number, once?: string): void {
    if (once && !this.lootTaken(once)) profile.world.seen.push(`loot:${once}`)
    if (prize === 'gear') {
      const it = rollItem((this.map.seed ^ 0x51c7e7) >>> 0, Math.max(1, profile.level), { rarity: 'tuned', slot: 'buster' })
      profile.inv.items.push(it)
      profile.inv.fresh.push(it.id)
      this.itemsFound.push(it)
      pushHud({ t: 'loot', item: it })
      grantSkillChip()
      pushHud({ t: 'chip', n: 1 })
      sfx('loot')
    } else if (prize === 'tank') {
      // The tutorial's gels (the Store room's free one, its secret's): the
      // pack holds up to TUTORIAL_GEL_CAP; a full one takes a big heal instead.
      if (this.setup.tutorial && profile.inv.tanks >= Math.max(this.stats.tanksMax, TUTORIAL_GEL_CAP)) this.onPickup('hpBig', 0)
      else this.giftGel()
    } else if (prize === 'hp') {
      this.onPickup('hpBig', 0)
    } else {
      const w = this.borrowed.capsules[0]?.spot.weapon ?? secretWeapon(this.map.seed, profile.hero.weapons, profile.hero.slots)
      this.borrowed.lend(w, x, y, z)
    }
    this.dirty = true
  }

  /** The tutorial's supply crates give way to enough quick shots. */
  crateChips(): boolean {
    return !!this.setup.tutorial
  }

  /** A quick shot bounced off a supply crate: the charge shot's moment. */
  onCrateDeflect(c: Crate): void {
    this.lessons.crateDeflected(c)
    this.coach.deflected()
  }

  // ─── Lesson host (`sim/lessons.ts`) ──────────────────────────────────────────

  crates(): Crate[] {
    return this.objects.crates
  }

  addCrate(x: number, z: number, yaw: number): Crate | null {
    return this.objects.addCrate(x, z, yaw)
  }

  addArenaCrate(x: number, z: number, yaw: number, kind: 'crate' | 'barrel', y: number): Crate | null {
    return this.objects.addCrate(x, z, yaw, kind, y)
  }

  /** The crane lifts a crate away: gone without a drop. */
  liftCrate(c: Crate): void {
    if (c.broken) return
    c.broken = true
    c.mesh.root.visible = false
    this.nav.props[c.navIdx]!.active = false
    this.fx.sparks(c.x, c.y + 1, c.z, '#d8dde6', 6, 3, 0.12)
  }

  /** A hazard of the arena's own lands on the boss: `frac` of its health. */
  hurtBoss(boss: Enemy, frac: number, x: number, z: number): void {
    if (boss.state === 'dead') return
    this.system.damageEnemy(boss, Math.round(boss.maxHp * frac), {
      crit: false, charge: 0, fromX: x, fromZ: z, x: boss.x, y: boss.y + 1.6, z: boss.z, color: '#ffb12a'
    })
    this.shake(0.3)
  }

  onShotPassed(e: Enemy): void {
    this.foresight?.dodged(e)
  }

  onShotJudged(charged: boolean, landed: boolean, assisted: boolean): void {
    this.foresight?.meter.shot(charged, landed, assisted)
    this.foresight?.style.shot(charged)
  }

  /** A shot just fired: aimed at a machine (under the crosshair, or as good as),
   *  it counts, hit or miss. */
  private judgeShot(s: Shot, kind: 'quick' | 'charged' | 'perfect', tgt: Enemy | null, weak: Enemy | null, overload = false): void {
    const at = weak ?? tgt ?? this.enemyUnderCrosshair(AIMED_AT)
    if (!at || at.harmless || at.sky) return
    if (kind !== 'quick') this.foresight?.meter.release(kind === 'perfect', overload)
    if (!s.active) return
    s.judge = kind === 'quick' ? 1 : 2
    s.assisted = !!tgt && !weak && !this.input.locked
  }

  onShotBlocked(s: Shot): void {
    this.arena?.shotBlocked(s)
  }

  addEnemy(e: Enemy): void {
    this.toughen(e)
    this.enemies.push(e)
    this.stage(e)
  }

  /** The machines' shadows in one draw, where that counts (`fx/drawBatch.ts`). */
  private shadeBatch: DrawBatch | null = null

  /** A machine into the scene. */
  private stage(e: Enemy): void {
    this.scene.add(e.root, e.ring)
    oneDraw(e.rig)
    if (leanOn('draws')) this.shadeBatch ??= shadowBatch(this.scene)
    if (!this.shadeBatch) this.scene.add(e.shadow)
  }

  /** What is drawn many at a time, as this picture's view sees it. */
  private syncBatches(view: Frustum): void {
    const b = this.shadeBatch
    if (b) {
      b.begin()
      for (const e of this.enemies) {
        const s = e.shadow
        if (!s.visible) continue
        s.updateMatrix()
        b.add(s.position, s.scale.x, s.matrix, view)
      }
      b.end()
    }
    this.system.syncPickups(view)
  }

  /** The tutorial's living world (`sim/tutorialLife.ts`), fed by the mission. */
  private makeLife(path: number[], resumed: boolean): TutorialLife {
    const self = this
    return new TutorialLife({
      scene: this.scene, fx: this.fx, map: this.map, nav: this.nav,
      get enemies() { return self.enemies },
      get player() { return self.player },
      enemyLevel: this.setup.enemyLevel,
      world: this,
      sfx: (n, x, z) => self.sfx(n, x, z),
      shake: (a) => self.shake(a),
      say: (l) => { self.atlas?.say(l) },
      addEnemy: (e) => self.addEnemy(e),
      spawnPickup: (k, v, x, y, z) => self.spawnPickup(k, v, x, y, z),
      stamp: (key, x, y, z) => pushHud({ t: 'kranck', x, y, z, key }),
      toast: (key, params, color) => pushHud({ t: 'toast', key, params, color }),
      crates: () => self.crates(),
      propParent: (x, z) => self.propParent(x, z),
      doorOpen: (id) => {
        for (const d of self.doors) if (d.id === id) return d.open > 0.6
        return true
      },
      seen: (k) => profile.world.seen.includes(k),
      mark: (k) => {
        if (!profile.world.seen.includes(k)) profile.world.seen.push(k)
        saveProfile()
      },
      showCams: (c) => { hud.spyCams = c },
      craneLow: (room) => self.craneLow(room),
      shipAway: () => self.opening?.shipAway ?? true,
      bossDown: () => self.boss?.state === 'dead',
      onCamCaught: (n) => playtest.spyCam(n)
    }, path, resumed)
  }

  /**
   * The golem room's call for help (Event-Analysis 2.1.3): a golem marked
   * `callsDrone` under GOLEM_CALL_AT of its health (or down in one blow) calls
   * one Burst Drone. (#233) It waits on the way on, past the Repair Gel's
   * pressure plate: asleep over the antechamber's floor on the door's line and
   * held there (`Enemy.post`), so Flux sees it through the doorway as he walks
   * the gel corridor. Over the golem it was out of his view. With no gel
   * corridor it still comes down over the golem (GOLEM_CALL_UP,
   * `Enemy.sinking`). Once per golem.
   */
  private stepGolemCall(): void {
    for (const g of this.enemies) {
      if (!g.callsDrone || g.calledDrone || g.dormant || (g.state !== 'dead' && g.hp > g.maxHp * GOLEM_CALL_AT)) continue
      g.calledDrone = true
      const post = this.pastGelPlate()
      if (post) {
        const [x, z, room] = post
        const e = createEnemy('heli', this.setup.enemyLevel, x, z, room, { burst: true })
        e.hp = e.maxHp = Math.round(e.maxHp * TUTORIAL_HP_MUL)
        e.floor = floorAt(this.nav, x, z)
        e.leash = roomLeash(this.map.rooms[room]!)
        e.post = { x, z }
        const d = this.map.doors[this.walk!.plan.gel!.door]!
        e.yaw = Math.atan2(cellCenter(d.i) - x, cellCenter(d.j) - z)
        this.addEnemy(e)
        this.fx.riseRing(x, e.floor, z, '#b07aff', 0.9, 16)
        this.sfx('beamIn', x, z)
        continue
      }
      if (g.state === 'dead') continue
      const e = createEnemy('heli', this.setup.enemyLevel, g.x, g.z, g.room, { burst: true })
      e.hp = e.maxHp = Math.round(e.maxHp * TUTORIAL_HP_MUL)
      e.floor = g.floor ?? 0
      e.y = e.def.fly + GOLEM_CALL_UP
      e.sinking = true
      // Awake and on its way in: no idle look-round up there.
      e.awake = true
      e.state = 'engage'
      e.st = 0
      e.leash = g.leash
      e.yaw = Math.atan2(this.player.x - g.x, this.player.z - g.z)
      this.addEnemy(e)
      this.fx.riseRing(g.x, (g.floor ?? 0) + GOLEM_CALL_UP, g.z, '#b07aff', 0.9, 16)
      this.sfx('beamIn', g.x, g.z)
    }
  }

  /** The spot two cells into the room past the gel corridor's door, on the
   *  door's line, and that room; null with no gel corridor. */
  private pastGelPlate(): [number, number, number] | null {
    const gel = this.walk?.plan.gel
    const d = gel ? this.map.doors[gel.door] : undefined
    if (!d) return null
    const x = cellCenter(d.i + (d.axis === 'x' ? d.dir * 2 : 0))
    const z = cellCenter(d.j + (d.axis === 'z' ? d.dir * 2 : 0))
    const room = roomAt(this.map, x, z)
    return room >= 0 && !isSolidAt(this.nav, x, z) ? [x, z, room] : null
  }

  /**
   * A stage's barrels and crates: 2–4 of them in the corners of every other
   * ground machine's patch (the platform stages had none — the first
   * mission's crates and barrels were never seen again). Deterministic from
   * the map's seed; never on a pit or a ledge's lip.
   */
  private placeStageProps(): void {
    const t = this.map.terrain
    if (!t) return
    // (Not on a ride's little decks: a crate there hides the machine from the cart.)
    const posts = t.foes.filter(f => f.role !== 'turret' && f.role !== 'flyer' && t.sections[f.room] !== 'rail')
    const rng = mulberry32(this.map.seed ^ 0xb4a1)
    const want = 2 + Math.floor(rng() * 3)
    let n = 0
    for (let k = 1; k < posts.length && n < want; k += 2) {
      const f = posts[k]!
      const [x0, z0, x1, z1] = f.leash
      const x = rng() < 0.5 ? x0 + 0.3 : x1 - 0.3
      const z = rng() < 0.5 ? z0 + 0.3 : z1 - 0.3
      const yaw = rng() * Math.PI * 2
      const kind = rng() < 0.45 ? 'barrel' : 'crate'
      if (Math.hypot(x - f.x, z - f.z) < 1.4) continue
      if (Math.abs(floorAt(this.nav, x, z, f.y + 0.5) - f.y) > 0.05) continue
      if (Math.abs(floorAt(this.nav, x + 0.7, z, f.y + 0.5) - f.y) > 0.05 || Math.abs(floorAt(this.nav, x - 0.7, z, f.y + 0.5) - f.y) > 0.05) continue
      this.objects.addCrate(x, z, yaw, kind, f.y)
      n++
    }
  }

  /**
   * The fight shows on the arena itself, as the boss wears down: under half
   * its health the lights stutter; under a quarter they burn low and red and
   * sparks rain from the rafters. Visual only; back to normal when it falls.
   */
  private arenaDressing(dt: number): void {
    const h = this.hemi
    const b = this.boss
    // The room the fight is in now (the Core Descent moves it).
    const room = this.bossRoom ?? this.arena?.room
    if (!h || !b || !room) return
    const live = this.bossStarted && b.state !== 'dead'
    const frac = live ? b.hp / Math.max(1, b.maxHp) : 1
    let want = 1.05
    if (frac < 0.5) want *= Math.random() < 0.06 ? 0.45 : 1
    if (frac < 0.25) {
      want *= 0.8
      if (Math.random() < 0.35) {
        const x = (room.x0 + Math.random() * room.w) * CELL
        const z = (room.z0 + Math.random() * room.h) * CELL
        this.fx.emit({ x, y: 6.5, z, vx: 0, vy: -1, vz: 0, color: Math.random() < 0.5 ? '#ffd35a' : '#ff7a2a', size: 0.14, sizeEnd: 0.02, life: 1.2, gravity: 7 })
      }
    }
    this.arenaLight += (want - this.arenaLight) * Math.min(1, dt * (want < this.arenaLight ? 30 : 6))
    const red = live && frac < 0.25 ? 1 : 0
    h.color.copy(this.hemiBase).lerp(ARENA_RED, 0.4 * red)
  }

  /** The Grand Master has fallen: now the objective is done, the exit open. */
  private finaleDone(): void {
    this.dirty = true
    this.onObjectiveDone()
    this.atlas?.event('vexDown')
  }

  /** A stage feature asks for darkness this frame (the darkest ask wins). */
  stageDark(dark01: number): void {
    this.darkWant = Math.max(this.darkWant, Math.max(0, Math.min(1, dark01)))
  }

  /** Lightning: the sky flashes and fades on its own. */
  skyFlash(amount: number): void {
    this.flash = Math.max(this.flash, Math.max(0, Math.min(1, amount)))
  }

  /**
   * The stage's light, once a frame after everything that asks for it: the
   * sky light (at the arena dressing's level), the sun, the skyline windows
   * and the sky and fog colours, all scaled by the frame's darkness, plus a
   * lightning flash. A blackout keeps 15 % of the light: platform edges, the
   * HUD and the machines' eyes stay readable.
   */
  private applyStageLight(dt: number): void {
    const d = this.darkWant
    this.darkWant = 0
    const flashWas = this.flash
    this.flash = Math.max(0, this.flash - dt * 4)
    const changed = d !== this.dark || flashWas > 0
    this.dark = d
    if (this.hemi) this.hemi.intensity = this.arenaLight * (1 - 0.85 * d) + this.flash * 1.4
    if (!changed) return
    if (this.sun) this.sun.intensity = this.sunBase * (1 - 0.9 * d) + this.flash * 0.8
    this.city?.setLight(1 - d + this.flash)
    if (this.scene.background instanceof Color) this.scene.background.copy(this.skyBase).lerp(NIGHT, 0.75 * d).lerp(FLASH_WHITE, 0.35 * this.flash)
    this.scene.fog?.color.copy(this.fogBase).lerp(NIGHT, 0.75 * d)
  }

  /** Story progress toughens machines: PROGRESS_HP more health per Core
   *  Master beaten (never a boss, never twice); a board run's also follow
   *  Flux's kit (`runMul`); the Vex Fortress's own take more again
   *  (`stageFoeHpMul`, #144). */
  /** The shell of ice round a chilled machine (`fx/iceShell.ts`): grown in, gone with the chill or the machine. */
  private syncIce(e: Enemy, dt: number): void {
    const on = e.frozenT > 0 && e.state !== 'dead'
    if (!on && !e.ice) return
    if (on && !e.ice) {
      e.ice = buildIceShell(e.rig.height, e.def.hitR)
      e.root.add(e.ice)
      e.iceK = 0
    }
    const g = e.ice!
    e.iceK = on ? Math.min(1, (e.iceK ?? 0) + dt * 5) : 0
    if (on) tickIceShell(g, e.iceK, e.frozenT, this.time)
    else g.visible = false
  }

  /** A thawed machine's shell breaks: chips of ice fall off it. */
  private iceCrack(e: Enemy): void {
    if (e.ice) e.ice.visible = false
    if (e.state === 'dead') return
    const cy = (e.floor ?? 0) + e.y + e.rig.height * 0.5
    for (let n = 0; n < 12; n++) {
      const a = Math.random() * Math.PI * 2
      this.fx.emit({ x: e.x, y: cy + (Math.random() - 0.5) * e.rig.height * 0.6, z: e.z, vx: Math.cos(a) * (1 + Math.random() * 2), vy: 1 + Math.random() * 2, vz: Math.sin(a) * (1 + Math.random() * 2), color: n % 2 ? '#e9fcff' : '#8fe6ff', size: 0.16, sizeEnd: 0.03, life: 0.6, gravity: 8 })
    }
    this.sfx('tink', e.x, e.z)
  }

  private toughen(e: Enemy): void {
    // A sky shoot's drone keeps its own health: built for one half charge (#199).
    if (e.boss || e.sky || (e as { toughened?: boolean }).toughened) return
    ;(e as { toughened?: boolean }).toughened = true
    // New Game+: every Core Master was beaten once already.
    const beaten = profile.world.ngPlus > 0 ? Object.values(SECTOR_BY_ID).filter(s => s.boss !== 'vexMk1').length : profile.world.bosses.length
    const stage = stageFoeHpMul(this.setup.stage, e, this.map.rooms[e.room]?.role === 'challenge')
    // The Blaze Master's lorry ride (its two rail rooms, uphill and down): the
    // Wall Cannons and the red Rotor Drones that fly at the lorry have half
    // their health, so a player can down half of them in the seconds the ride
    // gives (owner, 2026-12-14: too tanky for the time to shoot).
    const ride = this.blazeStage && this.map.terrain?.sections?.[e.room] === 'rail' && (e.kind === 'turret' || e.kind === 'heli') ? BLAZE_RIDE_HP : 1
    const mul = (1 + PROGRESS_HP * beaten) * (this.runMul?.hp ?? 1) * stage * ride
    e.maxHp = Math.max(1, Math.round(e.maxHp * mul))
    e.hp = Math.max(1, Math.round(e.hp * mul))
    if (this.runMul) e.dmg = Math.round(e.dmg * this.runMul.dmg)
    // The Blaze Master's level, the second a new player plays: its Wall
    // Cannons hit 30 % softer (playtest 2026-12-14: 100 % to 25 % in 40 s).
    if (e.kind === 'turret' && this.blazeStage) e.dmg = Math.max(1, Math.round(e.dmg * BLAZE_CANNON_DMG))
  }

  /** Atlas says a line (`ClimbHost`: a stage feature's tip or a secret's
   *  nudge). Before Atlas is built, nothing. */
  say(line: AtlasLine): void {
    const a = this.atlas
    if (!a) return
    // The edge-leap is taught once: the tutorial's lesson, one reminder on
    // the Gale Master's stage, nowhere else (`leapLineAllowed`).
    if (!leapLineAllowed(line, !!this.setup.tutorial, this.setup.sector)) return
    // The story's first-time warnings from the stage itself (a crusher, a ladder, a lift over
    // a pit): once ever. Not in Meltdown Descent, whose hammers have their own tip, nor on the
    // Sky Docks, where the shuttles over the gaps are plain to see (#122).
    if (line === 'warn.crusher' || line === 'warn.ladder' || line === 'warn.pit') {
      if ((line === 'warn.crusher' && this.setup.sector === 'blaze') || (line === 'warn.pit' && this.setup.sector === 'gale')) return
      if (!a.first(`atlas:${line}`)) return
    }
    // A lesson's intro is up at once, over whatever Atlas was saying: its
    // card follows in under two seconds (`training.ts`, INTRO_FOR).
    if (line.startsWith('train.')) {
      a.sayNow(line)
      return
    }
    a.say(line)
  }

  /** The cast's level and the sector's table (`ClimbHost`: a stage's waves
   *  of flyers are cast from them). */
  get enemyLevel(): number { return this.setup.enemyLevel }
  get encounters(): EncounterTable { return this.setup.encounters }

  spawnPickup(kind: PickupKind, value: number, x: number, y: number, z: number): void {
    this.system.spawnPickup(kind, value, x, y, z)
  }

  weaponCost(id: WeaponId): number {
    return this.weapons.cost(id)
  }

  weaponDamage(id: WeaponId): number {
    const r = this.weapons.rank(id)
    return Math.round(this.stats.busterDmg * WEAPONS[id].dmg * this.stats.specialMul * (1 + (r - 1) * 0.25))
  }

  /** Where the live lesson's glyph attaches (HUD ticker; x, y, z triples). */
  lessonAnchors(out: Float32Array): number {
    return this.lessons.anchors(out)
  }

  /** The player is in the live lesson's room: its off-screen bubble may show. */
  lessonInRoom(): boolean {
    return this.lessons.inRoom(this.player.x, this.player.z)
  }

  // ─── Walkthrough host (`sim/walkthrough.ts`) ────────────────────────────────

  /** The tutorial's guided walk is still under way: some door on the path to
   *  the boss is not earned yet. Always false outside the tutorial. */
  walkthroughActive(): boolean {
    return !!this.walk?.active
  }

  /** Shut a walkthrough gate: locked, a red lamp, no path through. */
  holdDoor(id: number): void {
    const d = this.doors[id]
    if (!d) return
    d.held = true
    d.locked = true
    d.opening = false
    d.open = 0
    d.slab.active = true
    this.nav.pathBlock[d.cellJ * this.map.w + d.cellI] = 2
    d.mesh.lampMat.color.set(PAL.glowRed)
  }

  /** A walkthrough gate earned: the lamp turns, a chime, a pulse at the door.
   *  A plain door slides open by itself — the clearest "this way" there is;
   *  the boss shutter stays sealed until the player opens it. */
  releaseDoor(id: number): void {
    const d = this.doors[id]
    if (!d || !d.held) return
    // The tutorial's first way on is a wall until now: it sinks first, and
    // the door at the end of the corridor behind it opens once it is down
    // (`updateFalseWalls`).
    const fw = this.falseWalls.get(id)
    if (fw && fw.t < 0) {
      d.held = false
      fw.t = 0
      this.sfx('stomp', fw.x, fw.z)
      this.shake(0.3)
      sfx('objective')
      return
    }
    d.held = false
    d.mesh.lampMat.color.set(PAL.glowYellow)
    if (!d.mesh.boss) {
      d.locked = false
      d.opening = true
      this.nav.pathBlock[d.cellJ * this.map.w + d.cellI] = 1
      this.sfx('door', d.x, d.z)
    }
    sfx('objective')
    this.fx.riseRing(d.x, 0.15, d.z, PAL.glowYellow, 1.1, 22)
    this.fx.flash(d.x, WALL_H - 0.55, d.z, PAL.glowYellow, 2.2, 0.35)
    this.shocks.spawn(d.x, 0.05, d.z, 2.4, PAL.glowYellow, 0.5)
  }

  /** (#223; owner, 2026-12-20) What the opening's ship passes over on its way
   *  off after the drop: the walk's second room's middle (the Charge room),
   *  OVER_H up. It no longer parks there: players chased it. */
  private shipWay(plan: WalkPlan | null): ShipWay | null {
    const id = plan?.gates[1]?.room
    const r = id === undefined ? undefined : this.map.rooms[id]
    if (!r) return null
    const x = (r.x0 + r.w / 2) * CELL
    const z = (r.z0 + r.h / 2) * CELL
    return { x, y: Math.max(0, floorAt(this.nav, x, z)) + OVER_H, z }
  }

  /** Where the ship drops the ambush: a spot in front of Flux per drone, at
   *  its hover height ([x, y, z]); kept for the reveal (`revealAmbush`). */
  private ambushDrop: Array<[number, number, number]> = []
  private planAmbushDrop(): Array<[number, number, number]> {
    const p = this.player
    const out: Array<[number, number, number]> = []
    let spots: Array<[number, number] | null> | null = null
    let n = 0
    for (const e of this.enemies) {
      if (!e.ambush || !e.offstage || e.state === 'dead') continue
      if (!spots) spots = ambushSpots(this.nav, this.map, e.room, p.x, p.z, p.yaw)
      const at = spots[n++]
      if (!at) return []
      out.push([at[0], Math.max(0, floorAt(this.nav, at[0], at[1])) + e.y, at[1]])
    }
    this.ambushDrop = out
    return out
  }

  /** The start pad's ambush (#Event-Analysis): its drones, held offstage
   *  since the build, come in awake (`quiet`: a resume, no show). Dropped by
   *  Vex's ship (#223) they take over where its dropped ones landed;
   *  otherwise they beam in. */
  private revealAmbush(quiet: boolean): void {
    let any = false
    // In front of him, whichever way he looks now (owner, 2026-12-13: a first
    // player ran for the door with the drones behind him, and the door would
    // not open with no machine in sight).
    const p = this.player
    let spots: Array<[number, number] | null> = []
    let n = 0
    for (const e of this.enemies) {
      if (!e.ambush || !e.offstage || e.state === 'dead') continue
      e.offstage = false
      any = true
      if (quiet) continue
      const drop = this.ambushDrop[n]
      if (n === 0 && !drop) spots = ambushSpots(this.nav, this.map, e.room, p.x, p.z, p.yaw)
      const at = drop ? [drop[0], drop[2]] as const : spots[n]
      n++
      if (at) {
        e.x = at[0]
        e.z = at[1]
        e.yaw = Math.atan2(p.x - at[0], p.z - at[1])
      }
      if (!drop) this.fx.riseRing(e.x, 0.1, e.z, '#ff3048', 0.8, 18)
      this.fx.sparks(e.x, e.y, e.z, '#ff6a6a', 10, 5, 0.18)
      wake(this, e)
      // In as he lands: they hold still in front of him until he has control
      if (hud.phase === 'beamIn') e.st = -Math.max(0, BEAM_IN_END - this.phaseT)
    }
    if (any && !quiet) {
      if (!this.ambushDrop.length) this.sfx('beamIn')
      sfx('alarm')
    }
    this.opening?.ambushDone()
  }

  /** Beam a stand-in teacher into `roomId`, in view of the player: the
   *  Trooper fell before a single block, the Stomper before a slide. */
  bringIn(kind: 'heli' | 'hopper', roomId: number): boolean {
    const p = this.player
    const at = helperSpot(this.nav, this.map, roomId, p.x, p.z, p.yaw)
    if (!at) return false
    const e = createEnemy(kind, this.setup.enemyLevel, at[0], at[1], roomId)
    e.yaw = Math.atan2(p.x - at[0], p.z - at[1])
    this.addEnemy(e)
    this.fx.riseRing(at[0], 0.1, at[1], PAL.glowCyan, 0.8, 18)
    this.sfx('beamIn', at[0], at[1])
    wake(this, e)
    return true
  }

  /** A straggler of a walkthrough room, beamed back into view, awake. */
  recall(e: Enemy, roomId: number): boolean {
    const p = this.player
    const at = helperSpot(this.nav, this.map, roomId, p.x, p.z, p.yaw)
    if (!at) return false
    e.x = e.px = at[0]
    e.z = e.pz = at[1]
    e.yaw = Math.atan2(p.x - at[0], p.z - at[1])
    this.fx.riseRing(at[0], 0.1, at[1], PAL.glowCyan, 0.8, 18)
    this.sfx('beamIn', at[0], at[1])
    wake(this, e)
    return true
  }

  /** Progress worth keeping: into the next snapshot. */
  checkpoint(): void {
    this.dirty = true
  }

  // ─── The held door's prompt (`sim/doorPrompt.ts`) ───────────────────────────

  /**
   * Feed the door prompt: the held walkthrough door Flux pushes against (in
   * reach of its slab, moving into it), the one a shot of his is about to
   * meet, and the one he waits by. Only a door `Walkthrough.needAt` names
   * counts: a gate whose room is done opens in a moment. Waiting there long
   * enough wakes the room's teacher if it sleeps (a beat after the prompt
   * came up), so it comes out into view; the arrow points to it meanwhile.
   */
  private updateDoorPrompt(dt: number, playing: boolean): void {
    const walk = this.walk
    // Held doors: the walkthrough's gates. (A stage's beam-in room used to
    // hold its door for a weapon lesson too; a weapon is taught only in the
    // room behind its boss now, playtest 2026-10-11.)
    if (!walk) {
      // Nothing held any more (the walkthrough is over): the prompt goes.
      // It used to keep its last "Finish first: use a Repair Gel" up to the
      // end of the tutorial (playtest 2026-10-07).
      this.doorView.alpha = 0
      return
    }
    const needAt = (id: number): WalkNeed | null => walk.needAt(id)
    const p = this.player
    const o = this.doorTick
    o.time = this.time
    o.playing = playing
    o.combat = hud.combat
    o.press = o.shot = o.near = o.close = -1
    let nearest = IDLE_RANGE
    for (const d of this.doors) {
      if (!d.held || Math.abs(p.y - d.y) > 2.6) continue
      const dist = Math.hypot(d.x - p.x, d.z - p.z)
      if (dist > 30 || !needAt(d.id)) continue
      if (dist < nearest) {
        nearest = dist
        o.near = d.id
      }
      // Across the door's face (its slab's thin side) and along it.
      const across = d.axis === 'x'
      const gap = across ? d.x - p.x : d.z - p.z
      const along = across ? Math.abs(d.z - p.z) : Math.abs(d.x - p.x)
      const half = across ? (d.slab.maxX - d.slab.minX) / 2 : (d.slab.maxZ - d.slab.minZ) / 2
      const into = (across ? p.vx : p.vz) * Math.sign(gap)
      if (Math.abs(gap) < PLAYER_R + half + 0.15 && along < CELL / 2 && into > 0.5) o.press = d.id
      for (const s of this.system.shots) {
        if (!s.active || s.owner !== 'player' || s.y > d.y + WALL_H) continue
        const sg = across ? d.x - s.x : d.z - s.z
        const sv = across ? s.vx : s.vz
        // Flying into its face, a step and a half from it at most.
        if (sg * sv <= 0 || Math.abs(sg) > Math.abs(sv) * dt * 1.5 + 0.5) continue
        if ((across ? Math.abs(d.z - s.z) : Math.abs(d.x - s.x)) < CELL / 2) o.shot = d.id
      }
    }
    if (o.near >= 0 && nearest < CLOSE_RANGE) o.close = o.near
    const pr = this.doorPrompt
    const pulse = pr.pulse
    pr.update(o)
    // Each refusal the prompt shows (an approach, a bump, a shot): the gate
    // judders red, so "not yet" is on the door itself too.
    if (pr.pulse !== pulse && pr.door >= 0) {
      const dd = this.doors[pr.door]
      if (dd?.held) dd.shakeT = DOOR_SHAKE
    }
    if (pr.call && walk) {
      const e = walk.teacher()
      if (e && !e.awake) wake(this, e)
    }
    const v = this.doorView
    const d = pr.door >= 0 ? this.doors[pr.door] : undefined
    const need = d?.held ? needAt(d.id) : null
    v.alpha = need ? pr.alpha : 0
    v.pulse = pr.pulse
    if (!d || !need) return
    v.need = need
    // Every gate names its lesson. The first one said "Finish the Tutorial
    // first", which read as locked out of a tutorial the player was already
    // in (playtest 2026-12-14).
    v.label = 'walk.finishLessonNamed'
    v.x = d.x
    v.y = d.y + 1.35
    v.z = d.z
    const g = walk ? walk.goal() : this.beamGoal()
    v.goal = !!g && g.kind !== 'door'
    if (g) {
      v.gx = g.x
      v.gz = g.z
    }
  }

  // ─── Traps + the Repair Gel corridor (`sim/traps.ts`, `sim/walkthrough.ts`) ─

  /** The map's corridor traps, and the tutorial's gel plate. Build time,
   *  before the precompile, so their materials compile with the sector; each
   *  hangs under its corridor's room group, so portal culling hides it too. */
  private buildTraps(): void {
    // The climb brings its own hazards (crushers, scrap balls, pits).
    const spots = this.climb ? [] : planTraps(this.map, { tutorial: !!this.setup.tutorial })
    const gel = this.walk?.plan.gel
    if (gel) spots.push(gel.spot)
    this.traps = new TrapSystem(this, spots, (s) => {
      const v = buildTrapView(s, this.theme, this.fx)
      this.propParent(s.x, s.z).add(v.root)
      return v
    })
    // A resumed tutorial whose plate already went off: dark for good.
    if (this.walk?.gelFired) this.traps.spendPlate()
  }

  /** The gel plate may go off: no fight, nothing awake within 15 m. */
  gelSafe(): boolean {
    if (hud.combat) return false
    const p = this.player
    for (const e of this.enemies) {
      if (e.state === 'dead' || e.offstage || !e.awake) continue
      if (Math.hypot(e.x - p.x, e.z - p.z) < 15) return false
    }
    return true
  }

  /**
   * The gel plate goes off under Flux: a sheet of fire, and exactly a quarter
   * of his bar left — never lower, never lethal, whatever the tutorial's
   * damage scaling. The door ahead slams shut: nothing gets in, and the way
   * on waits for the gel.
   */
  springGel(gel: GelPlan): void {
    const c = this.combat
    const p = this.player
    this.traps.trip()
    const quarter = Math.max(1, Math.round(c.maxHp * 0.25))
    if (c.hp > quarter) c.hp = quarter
    c.iframes = Math.max(c.iframes, 0.8)
    c.hurtT = 0.25
    this.shake(0.55)
    sfx('hurt')
    pushHud({ t: 'hurt', strength: 1 })
    pushHud({ t: 'flash', color: '#ffa23a', strength: 0.4 })
    // Blown back toward the room behind, away from the door.
    const d = this.map.doors[gel.door]
    if (d) {
      if (d.axis === 'x') p.vx -= d.dir * 5
      else p.vz -= d.dir * 5
    }
    this.shutDoor(gel.door)
    this.dirty = true
  }

  /** The gel lesson comes on; a gel flies into its button first if none is
   *  carried (the HUD animates any gain as a fly-in). */
  startGel(): boolean {
    if (profile.inv.tanks <= 0) {
      profile.inv.tanks = 1
      pushHud({ t: 'toast', key: 'loot.tank', color: '#8dff7a' })
      sfx('loot')
      this.dirty = true
    }
    this.training.enter('gel', this.time)
    return this.lessons.startGel()
  }

  /** The gel lesson is over: the walkthrough opens the gel door again. */
  gelOver(): boolean {
    return this.lessons.gelEnded
  }

  /** A tutorial door opened (`Walkthrough`): the playtest's lesson row. */
  gatePassed(room: number, waived: boolean, seconds: number): void {
    playtest.lessonGate(room, waived, seconds)
    const g = this.walk?.plan.gates.find(x => x.room === room)
    if (g) this.life?.onGatePassed(room, g.steps, g.door)
    const plan = this.walk?.plan
    // An early room's door opens: its payoff, if no machine paid it already
    // (the charge room's drones are the lesson's, not machines), and the
    // red drone in the corridor to the next room.
    const pg = this.payoffGate(room)
    if (pg) {
      if (!this.payoffDone.has(room) && !this.enemies.some(e => e.room === room && !e.boss && !e.spyCam && !e.bonus && !e.optional)) this.payRoom(room, pg, this.player.x, this.player.z)
      this.postSentry(room, pg)
    }
    // The shutter to the boss opens (the last gate): bolts for a full sweep
    // (Event-Analysis 2.8.3).
    if (this.firstMission && plan && room === plan.gates[plan.gates.length - 1]?.room) {
      const all = this.wayCleared(plan.path)
      playtest.tutorialSweep(all)
      if (all) this.sweepBonus()
    }
  }

  /** Room `room`'s walkthrough gate when it is one of the early rooms that
   *  pay off their clear (`PAYOFF_ROOMS`), else null. */
  private payoffGate(room: number): WalkGate | null {
    const plan = this.walk?.plan
    if (!this.setup.tutorial || !plan) return null
    const at = plan.path.indexOf(room)
    if (at < 0 || at >= PAYOFF_ROOMS) return null
    return plan.gates.find(g => g.room === room) ?? null
  }

  /** `e` was the last machine of an early tutorial room: the ROOM CLEARED
   *  card, and the spots its bolts land on toward the way on
   *  (`CombatHost.boltTrail`). */
  boltTrail(e: Enemy): Array<[number, number]> | null {
    const g = this.payoffGate(e.room)
    // Its last machine, fallen in the room (not one that chased Flux on).
    if (!g || this.payoffDone.has(e.room) || ownStanding(this.enemies, e.room) || this.roomAtXZ(e.x, e.z) !== e.room) return null
    return this.payRoom(e.room, g, e.x, e.z, false)
  }

  /** An early room's payoff: the card, and a trail from (sx, sz) toward its
   *  door. `spill`: the bolts are spilled here (no machine shed them). */
  private payRoom(room: number, g: WalkGate, sx: number, sz: number, spill = true): Array<[number, number]> | null {
    this.payoffDone.add(room)
    showBanner('roomCleared')
    sfx('objective')
    const d = this.map.doors[g.door]
    const spots = d ? trailSpots(this.nav, sx, sz, room, d) : []
    if (spill) for (const at of spots) this.system.spawnPickup('bolt', 1, sx, this.player.y + 1.2, sz, at)
    return spots.length ? spots : null
  }

  /** Room `room`'s door opened: a small red drone beams into the corridor before
   *  it and shoots at Flux from there. He turns, and sees the way on. */
  private postSentry(room: number, g: WalkGate): void {
    const path = this.walk!.plan.path
    const at = path.indexOf(room)
    const next = path[at + 1]
    const d = this.map.doors[g.door]
    if (next === undefined || !d || at >= SENTRY_ROOMS) return
    const [x, z] = sentryPost(d)
    const p = this.player
    // (Flux in the corridor already: he has found it)
    if (Math.hypot(p.x - x, p.z - z) < CELL) return
    const e = createEnemy('heli', this.setup.enemyLevel, x, z, room, { weak: true, colors: AMBUSH_COLORS })
    e.sentry = e.bonus = e.rooted = true
    e.hp = e.maxHp = 1
    e.dmg = SENTRY_DMG
    e.floor = Math.max(0, floorAt(this.nav, x, z))
    e.yaw = Math.atan2(p.x - x, p.z - z)
    this.addEnemy(e)
    wake(this, e)
    // A breath, before its first shot
    e.cd = 0.8
    this.fx.riseRing(x, e.floor + 0.1, z, '#ff5a4a', 0.7, 14)
    this.sfx('beamIn', x, z)
    this.sentries.push({ e, next })
  }

  /** Flux through the door: the drone in the corridor behind him folds away. */
  private stepSentries(): void {
    const at = this.roomAtXZ(this.player.x, this.player.z)
    this.sentries = this.sentries.filter(({ e, next }) => {
      if (e.state === 'dead') return false
      if (at !== next) return true
      this.fx.flash(e.x, e.y + (e.floor ?? 0), e.z, '#ff8a6a', 0.9, 0.15)
      e.state = 'dead'
      e.deathT = 99
      e.root.visible = e.ring.visible = false
      return false
    })
  }

  /** Every machine on the way down when the shutter opened: bolts burst
   *  around Flux, and the toast says why. */
  private sweepBonus(): void {
    const p = this.player
    const n = SWEEP_BONUS
    for (let k = 0; k < 6; k++) this.system.spawnPickup('bolt', Math.round(n / 6), p.x, p.y + 1.2, p.z)
    pushHud({ t: 'toast', key: 'mission.sweepBonus', params: { n }, color: '#ffd84a' })
    sfx('loot')
  }

  /** Every machine on the walkthrough's path is down: the fights, the lessons'
   *  machines and the stand-ins (not the fixtures, the lesson drones or the
   *  rooms off the path). */
  private wayCleared(path: readonly number[]): boolean {
    const on = new Set(path)
    return !this.enemies.some(e => on.has(e.room) && e.state !== 'dead' && !e.boss && !e.fixture && !e.hold && !e.sky && !e.bonus && !e.optional)
  }

  /** Slam a door that already opened (the gel trap's lockdown): held like a
   *  walkthrough gate, its panels driven shut (`updateDoors`, closing). */
  shutDoor(id: number): void {
    const d = this.doors[id]
    if (!d) return
    const was = d.open
    this.holdDoor(id)
    d.open = was
    d.closing = was > 0
  }

  /** How far door `id` stands open, 0 shut .. 1 (`ClimbHost.doorOpen`). */
  doorOpen(id: number): number {
    return this.doors[id]?.open ?? 0
  }

  /** Door `id` is held shut by something (`ClimbHost.doorHeld`). */
  doorHeld(id: number): boolean {
    return !!this.doors[id]?.held
  }

  /** Room `room`'s machines came and are all down (`ClimbHost.roomClear`;
   *  one waiting offstage — a boss before its entrance — still stands). */
  roomClear(room: number): boolean {
    let any = false
    for (const e of this.enemies) {
      if (e.room !== room) continue
      if (e.state !== 'dead') return false
      any = true
    }
    return any
  }

  /** The walkthrough's chest: one already standing in the chest room, else
   *  one placed in plain view of its door. Build time, so a resume rebuilds
   *  it under the same id. */
  private walkChest(plan: WalkPlan): WalkChest | null {
    const g = plan.gates.find(x => x.steps.includes('chest'))
    const room = g ? this.map.rooms[g.room] : undefined
    if (!room) return null
    const [dx, dz] = doorwayOf(this.map, room.id)
    const c = this.objects.chests.find(k => roomAt(this.map, k.x, k.z) === room.id)
      ?? this.objects.placeChest(room, dx, dz)
    return c ? { id: c.id, x: c.x, z: c.z } : null
  }

  strikeBack(e: Enemy, dmg: number, x: number, y: number, z: number): void {
    const p = this.player
    this.system.damageEnemy(e, Math.round(this.stats.busterDmg * 2.5 + dmg), { crit: false, charge: 2, fromX: p.x, fromZ: p.z, x, y, z, color: '#7ff4ff' })
  }

  /** Barrel blast: hurts every machine (and crate) in the radius. */
  explode(x: number, z: number, r: number, dmg: number): void {
    for (const e of this.enemies) {
      if (e.state === 'dead' || e.offstage) continue
      if (Math.hypot(e.x - x, e.z - z) < r + e.def.radius) {
        this.system.damageEnemy(e, dmg, { crit: false, charge: 2, fromX: x, fromZ: z, x: e.x, y: e.y + e.def.aimY, z: e.z, color: '#ffb04a' })
      }
    }
    for (const c of this.objects.crates) {
      if (!c.broken && Math.hypot(c.x - x, c.z - z) < r) this.objects.breakCrate(c)
    }
    const p = this.player
    if (Math.hypot(p.x - x, p.z - z) < r * 0.8) {
      this.hitPlayer(null, Math.round(dmg * 0.25), { blockable: false, fromX: x, fromZ: z, kind: 'aoe' })
    }
  }

  onPickup(kind: PickupKind, value: number): void {
    const c = this.combat
    switch (kind) {
      case 'bolt':
        this.bolts += value
        profile.bolts += value
        this.dirty = true
        sfx('bolt')
        break
      case 'hp':
      case 'hpBig': {
        const amt = Math.round(c.maxHp * (kind === 'hp' ? 0.14 : 0.35))
        c.hp = Math.min(c.maxHp, c.hp + amt)
        sfx('heal')
        pushHud({ t: 'flash', color: '#8dff7a', strength: 0.18 })
        break
      }
      case 'we':
      case 'weBig':
        c.we = Math.min(c.maxWe, c.we + (kind === 'we' ? 6 : 14))
        sfx('energy')
        break
    }
  }

  onPlayerHurt(_amount: number): void {
    // Chunk hooks (tutorial tips, analytics) attach here.
  }

  onPlayerDown(): void {
    const c = this.combat
    if (c.dead) return
    c.dead = true
    c.charging = false
    bark('down')
    // The tutorial never ends in a defeat modal (owner, 2026-12-16): Atlas
    // flies into the view and repairs Flux where he fell (`stepDead`).
    const rescue = !!this.setup.tutorial && !this.finished
    this.atlas?.sayNow(rescue ? 'warn.bossSave' : 'warn.down')
    this.fumble.reset()
    this.deathT = 0
    hud.phase = 'dead'
    playtest.playerDown(this.lastHitCause, this.playtestRoom(), this.time)
    // Flux bursts in his own plasma (the kit's core glow)
    this.fx.orbBurst(this.player.x, this.player.y + EYE_H - 0.4, this.player.z, `#${this.vm.coreColor.getHexString()}`, 1.3)
    sfx('death')
    if (rescue) {
      this.atlasRescueT = TUTORIAL_RESCUE
      showBanner('rebooting')
      this.writeSnap()
      return
    }
    // GAME OVER, and the defeat modal only once it has held — REBOOTING (amber)
    // when a free reboot waits: the run is not over.
    showBanner(this.freeReboot ? 'rebooting' : 'gameOver')
    this.respawnT = DEFEAT_DELAY
    this.writeSnap()
  }

  /** The Blaze Master's level before its first clear (`BLAZE_START_GELS`). */
  get blazeFirst(): boolean {
    return this.blazeStage && !profile.world.bosses.includes('blazeMaster')
  }

  /** The Blaze Master's story stage (`blazeRelief`, `BLAZE_BOSS_EASED`). */
  get blazeStage(): boolean {
    return !this.setup.tutorial && this.quest?.kind === 'story' && this.quest.sector === 'blaze'
  }

  /** Defeat modal → "Reboot": back on your feet where you fell, full repair. */
  revive(): void {
    const c = this.combat
    // Down to the Blaze Master with its fight still on: back up in its arena
    // (in place, or at its door: `respawnSpot`), it hits at BLAZE_BOSS_EASED.
    const b = this.boss
    if (this.blazeStage && this.lastHitCause === 'boss' && this.bossStarted && b && b.state !== 'dead') this.bossEased = true
    c.dead = false
    c.hp = c.maxHp
    c.power = c.maxPower
    c.iframes = 2.5
    c.hurtT = 0
    this.fumble.reset()
    hud.phase = 'play'
    this.phaseT = 0
    clearBanner()
    this.fx.riseRing(this.player.x, this.player.y + 0.1, this.player.z, PAL.glowCyan, 1, 22)
    // Push nearby machines back a step so a revive is not an instant re-death.
    for (const e of this.enemies) {
      if (e.state === 'dead' || e.offstage) continue
      const d = Math.hypot(e.x - this.player.x, e.z - this.player.z)
      if (d < 4) {
        e.state = 'stun'
        e.st = 0
        e.stunT = 1.2
      }
    }
    sfx('beamIn')
    flow.modal = ''
  }

  /**
   * Ten seconds down (#105, the defeat modal's countdown): his body sinks
   * into the floor, filmed from outside, and he comes back at the last
   * checkpoint at full health — the level, its kills and its doors, as they
   * were. No rebuild.
   */
  respawnAtCheckpoint(): void {
    if (!this.combat.dead || this.sinking) return
    flow.modal = ''
    this.sinking = true
    const p = this.player
    this.startFreeze({ kind: 'sink', dur: SINK_S, frame: 'front', skippable: false, fx: '', tx: p.x, ty: p.y + 0.4, tz: p.z })
  }

  /** Where a respawn puts him: inside the arena's door while its boss
   *  stands (it keeps the damage done), else the last checkpoint of a
   *  stage, else the level's start. */
  respawnSpot(): { x: number; y: number; z: number; yaw: number } {
    // Vex is down: the fight is the Grand Master's, on the roof.
    const roof = this.finale?.landing()
    if (roof) return roof
    const b = this.boss
    const d = this.bossStarted && b && b.state !== 'dead' ? this.bossDoor() : null
    const spec = d ? this.map.doors.find(x => x.id === d.id) : undefined
    if (spec) {
      const di = spec.axis === 'x' ? spec.dir : 0
      const dj = spec.axis === 'z' ? spec.dir : 0
      const x = cellCenter(spec.i + di * 2)
      const z = cellCenter(spec.j + dj * 2)
      return { x, z, y: Math.max(0, floorAt(this.nav, x, z)), yaw: Math.atan2(-di, -dj) }
    }
    if (this.climb) return this.climb.respawn()
    const s = this.map.start
    return { x: s.x, z: s.z, y: Math.max(0, floorAt(this.nav, s.x, s.z)), yaw: s.yaw }
  }

  private respawnNow(): void {
    this.sinking = false
    this.placeAfterFall(this.respawnSpot())
    // (The Grand Master is whole again, as after "Retry from checkpoint")
    this.finale?.mend()
    this.revive()
    this.dirty = true
  }

  /** A shot at a closed door that is not held (by a lesson, a guard, the
   *  boss): it opens, like walking up to it. Within SHOT_DOOR_R, aimed at
   *  it, in sight. */
  private shotOpensDoor(dx: number, dz: number): void {
    const p = this.player
    const l = Math.hypot(dx, dz) || 1
    for (const d of this.doors) {
      if (d.locked || d.held || d.opening || d.mesh.boss) continue
      const ox = d.x - p.x
      const oz = d.z - p.z
      const dist = Math.hypot(ox, oz)
      if (dist > SHOT_DOOR_R || dist < 0.5) continue
      // Within a door's half-width of the line of fire.
      const along = (ox * dx + oz * dz) / l
      const off = Math.abs(ox * dz - oz * dx) / l
      if (along <= 0 || off > 1.4) continue
      if (!hasLineOfSight(this.nav, p.x, p.z, d.x - (ox / dist) * 1.6, d.z - (oz / dist) * 1.6)) continue
      d.opening = true
      this.sfx('door', d.x, d.z)
    }
  }

  /** Static props hang under their room's mesh group, so portal culling
   *  hides them with the room (ObjectiveHost). */
  /** A teleporter pad's height: the floor under it (0 off a terrain map). */
  private padFloor(x: number, z: number): number {
    const y = floorAt(this.nav, x, z)
    return Number.isFinite(y) ? y : 0
  }

  propParent(x: number, z: number): Object3D {
    const o = this.level.owner[Math.floor(z / CELL) * this.map.w + Math.floor(x / CELL)] ?? -1
    return o >= 0 ? this.level.rooms[o]! : this.scene
  }

  /** Retreat / abandon: keep what was earned, fail the quest, go home —
   *  unless its boss is already down and only the copied weapon's lesson is
   *  left (#110): then the win counts. A playtester who left there had to
   *  replay the whole tutorial, boss and all (2026-10-07). */
  retreat(): void {
    if (this.finished) return
    // A mini-boss just beaten, its chest still to come: its prize is his.
    this.challenge?.settle()
    this.finished = true
    playtest.missionEnd(this.bossWon ? 'clear' : 'quit', this.time, this.chestsOpened, this.objects?.chests?.length ?? 0)
    void finishMission(this.bossWon, this.tally())
  }

  /** The objective is done and only the weapon lesson is still owed. */
  get bossWon(): boolean {
    return this.objects.objective.done && this.weaponOwed
  }

  /**
   * Objective done → the exit (the B key and the button; the name is the old
   * beam-out's): the lab's drone flies in, Flux boards it, it lifts off under
   * the LEVEL CLEARED banner, and the results follow (`sim/exitRun.ts`). The
   * phase stays `beamOut` throughout, so everything that already stood down
   * for the beam — the HUD, the controls, the portals' gameplay bracket —
   * does so for the whole cutscene. Once per mission.
   */
  beamOut(): void {
    if (hud.phase !== 'play' || !this.objects.objective.done || this.exit.active || this.weaponOwed) return
    // Not while the Grand Master stands (or before it has come).
    if (this.finale && this.finale.state !== 'done') return
    hud.phase = 'beamOut'
    this.phaseT = 0
    playtest.beamOutRow('start')
    const c = this.combat
    c.charging = false
    c.blocking = false
    this.fumble.reset()
    // Nothing hostile left flying through the cutscene.
    this.system?.clearHostile()
    const p = this.player
    p.path = null
    p.vx = p.vz = 0
    p.plat = -1
    this.cine.boxes = this.cineBoxes()
    this.exitCam.reset()
    this.humT = 0
    this.armHolo?.dispose()
    this.armHolo = null
    // The pad, when he is on its floor: standing on it, he stands on its plate
    // (the lesson room's pedestal, when he beams out from that).
    const ep = this.exitPad?.root.position
    const pad = ep && Math.hypot(p.x - ep.x, p.z - ep.z) < PAD_R + 0.3 ? ep : this.pad.root.position
    const onPadFloor = Math.abs(floorAt(this.nav, pad.x, pad.z) - p.y) < 0.5
    this.exit.start(planExit(this.cine, p.x, p.y, p.z, p.yaw, p.ground && p.ladder < 0, onPadFloor ? { x: pad.x, z: pad.z } : null))
  }

  /** The exit's beats (ExitHost): its sounds, the banner, and the finish. */
  exitEvent(e: ExitEvent): void {
    const P = this.exit.plan!
    switch (e) {
      case 'approach':
        sfx('droneArrive')
        this.atlas?.event('exit')
        break
      case 'hop':
        sfx('jump')
        break
      case 'land':
        sfx('deckLand')
        this.fx.sparks(P.sx, P.hoverY + 0.1, P.sz, PAL.glowCyan, 10, 3, 0.16)
        break
      case 'lift':
        showBanner('cleared')
        sfx('liftOff')
        this.fx.riseRing(P.sx, P.fy + 0.08, P.sz, PAL.glowCyan, 1.2, 24)
        hud.cineSkip = false
        break
      case 'finish':
        // Exactly once, and never after a retreat already ended the mission.
        if (this.finished) return
        this.finished = true
        writeSnapshot(null)
        playtest.beamOutRow('end')
        playtest.missionEnd('clear', this.time, this.chestsOpened, this.objects?.chests?.length ?? 0)
        void finishMission(true, this.tally())
        break
    }
  }

  /** What the grid does not hold, as boxes for the exit's drone and camera:
   *  door lintels, jambs and shut doors (as they stand right now), and the
   *  teleporter pad with its posts. */
  private cineBoxes(): CineBox[] {
    const out: CineBox[] = []
    const pad = this.pad.root.position
    const py = floorAt(this.nav, pad.x, pad.z)
    out.push({ x0: pad.x - 1.5, x1: pad.x + 1.5, y0: py - 0.1, y1: py + 0.55, z0: pad.z - 1.5, z1: pad.z + 1.5 })
    for (const d of this.doors) {
      const along = CELL / 2 + 0.2
      const [hx, hz] = d.axis === 'x' ? [0.45, along] : [along, 0.45]
      const y1 = d.y + WALL_H + (d.mesh.boss ? 0.9 : 0.2)
      // The lintel (and, while shut, the door itself: down to the floor)
      const y0 = d.slab.active || d.open < 0.9 ? d.y : d.y + WALL_H - 1.25
      out.push({ x0: d.x - hx, x1: d.x + hx, y0, y1, z0: d.z - hz, z1: d.z + hz })
      // The jambs either side
      for (const s of [-1, 1]) {
        const jx = d.axis === 'x' ? d.x : d.x + s * CELL / 2
        const jz = d.axis === 'x' ? d.z + s * CELL / 2 : d.z
        out.push({ x0: jx - 0.45, x1: jx + 0.45, y0: d.y, y1, z0: jz - 0.45, z1: jz + 0.45 })
      }
    }
    return out
  }

  useTank(): boolean {
    const c = this.combat
    // At full health only while the gel lesson runs: the tutorial's gel door
    // waits for a gel used, however the health came back meanwhile.
    if (profile.inv.tanks <= 0 || c.dead || (c.hp >= c.maxHp && !(this.walk && this.lessons.gelLive)) || hud.phase !== 'play') {
      // Said, not just refused (a muted player heard nothing at all).
      if (hud.phase === 'play' && !c.dead) this.refuse('gel', profile.inv.tanks <= 0 ? 'combat.noGel' : 'combat.gelFull')
      else sfx('denied')
      return false
    }
    profile.inv.tanks--
    fightHook.log?.gel()
    // The HUD drains the gel from its button and pours it into the bar from
    // where health stood (`ActionButtons`, `HudBars`); the repair itself is
    // instant, the animation only catches up.
    hud.gelFrom01 = Math.max(0, c.hp) / c.maxHp
    hud.gelUse++
    c.hp = c.maxHp
    c.power = c.maxPower
    this.fx.riseRing(this.player.x, this.player.y + 0.1, this.player.z, '#8dff7a', 0.9, 20)
    pushHud({ t: 'flash', color: '#8dff7a', strength: 0.35 })
    sfx('tank')
    bark('gel')
    this.coach.use('tank')
    this.lessons.gelUsed()
    this.dirty = true
    return true
  }

  private tally() {
    return { xp: this.xp, bolts: this.bolts, kills: this.kills, chests: this.chestsOpened, items: this.itemsFound, seconds: this.time }
  }

  // ─── Snapshot (resume) ──────────────────────────────────────────────────────

  private writeSnap(): void {
    if (!this.quest || this.finished) return
    writeSnapshot(this.buildSnap())
  }

  // ─── Retry from checkpoint (the Fortress) ──────────────────────────────────
  //
  // The Fortress is long, with mini-bosses, Vex and what follows him: a death
  // there offers a free "Retry from checkpoint" beside the gel and the ad
  // revive. The checkpoint is the whole mission as it stood when Flux reached
  // it (every machine down stays down, every door open stays open), at full
  // health, and a retry rebuilds the mission from it like a reload would.

  /** The last checkpoint, or null (none reached, or not a Fortress run). */
  private cpSnap: MissionSnapshot | null = null

  /** Whether this mission keeps checkpoints to retry from. */
  get keepsCheckpoints(): boolean {
    return this.quest?.sector === 'fortress'
  }

  /** A checkpoint to retry from is there. */
  /** Down in the first boss fight (the tutorial's Core Master), once per
   *  mission: a free reboot on the spot, no ad — the fight stays as hard as
   *  it is, and a first fall there does not cost the run. */
  get freeBossReboot(): boolean {
    const b = this.boss
    return !!this.setup.tutorial && this.bossStarted && !!b && b.state !== 'dead' && !this.freeRebootUsed
  }

  /** A free reboot on offer: the first boss's, or the mission's first down
   *  (#Event-Analysis: one down ended most Blaze sessions; it is free now,
   *  in place of the first rewarded reboot). */
  get freeReboot(): boolean {
    return !this.finished && (this.freeBossReboot || !this.firstDownFreeUsed)
  }

  /** Take the free reboot (`freeReboot`). */
  rebootFree(): void {
    if (!this.freeReboot) return
    if (this.freeBossReboot) this.freeRebootUsed = true
    else this.firstDownFreeUsed = true
    this.revive()
  }

  get canRetryCheckpoint(): boolean {
    return !!this.cpSnap && !this.finished
  }

  /** The climb reached a checkpoint tile. */
  onCheckpoint(_n: number): void {
    this.keepRetryPoint()
  }

  /** Keep a retry point HERE (a checkpoint tile, a boss stage's start). */
  keepRetryPoint(): void {
    if (!this.keepsCheckpoints || !this.quest || this.finished) return
    const s = this.buildSnap()
    s.hp = Math.round(this.combat.maxHp)
    s.we = this.combat.maxWe
    s.atCheckpoint = true
    this.cpSnap = s
    this.dirty = true
  }

  /** Defeat modal → "Retry from checkpoint". */
  retryFromCheckpoint(): void {
    const s = this.cpSnap
    if (!s || this.finished) return
    this.finished = true
    writeSnapshot({ ...s, checkpoint: s })
    void retryFromSnapshot(s)
  }

  /** A retry or reload after Vex fell: Flux on the roof with the Grand Master
   *  (Vex's own save has just put him in the ring), and a save from between
   *  the two fights wakes the giant. */
  private resumeFinale(): void {
    const f = this.finale
    if (!f || this.boss?.state !== 'dead') return
    if (f.state === 'dormant') f.restore({ s: 'fight' })
    const at = f.landing()!
    const p = this.player
    p.x = p.px = at.x
    p.z = p.pz = at.z
    p.y = p.py = p.safeY = at.y
    p.yaw = at.yaw
    p.pitch = 0
  }

  private buildSnap(): MissionSnapshot {
    const killed: number[] = []
    this.enemies.forEach((e, i) => { if (e.state === 'dead') killed.push(i) })
    return {
      quest: this.quest!,
      killed,
      opened: this.objects.chests.filter(c => c.opened).map(c => c.id),
      doors: this.doors.filter(d => d.opening).map(d => d.id),
      collected: [
        ...this.objects.cores.filter(c => c.taken).map(c => c.id),
        ...(this.objects.npc?.rescued ? [-1] : [])
      ],
      progress: this.objects.objective.progress,
      x: this.player.x,
      z: this.player.z,
      yaw: this.player.yaw,
      hp: Math.max(1, Math.round(this.combat.hp)),
      we: this.combat.we,
      bolts: this.bolts,
      xp: this.xp,
      kills: this.kills,
      t: this.time,
      done: false,
      walk: this.walk?.save(),
      moves: [...this.learnedHere, ...(this.holoDone.perfect ? ['perfect'] : [])],
      map: questMap(this.quest!) || undefined,
      climb: this.climb?.save(),
      borrowed: this.borrowed.save(),
      checkpoint: this.cpSnap ?? undefined,
      vex: this.descent && this.boss && this.descent.stage > 0 ? { stage: this.descent.stage, hp: Math.round(this.boss.hp) } : undefined,
      sky: this.sky?.won || undefined,
      prize: this.challenge?.owed || undefined
    }
  }

  private applySnapshot(s: MissionSnapshot): void {
    for (const i of s.killed) {
      const e = this.enemies[i]
      if (!e) continue
      e.state = 'dead'
      e.hp = 0
      e.deathT = 10
      // (A boss came apart then: not a second time now, in front of the Grand Master)
      e.shattered = true
      e.root.visible = false
      e.shadow.visible = false
      // Its drone came before the save (or is gone with it): none again.
      if (e.callsDrone) e.calledDrone = true
    }
    for (const id of s.opened) {
      const c = this.objects.chests[id]
      if (!c) continue
      c.opened = true
      c.openT = 1
      c.mesh.lid.rotation.x = -1.9
      this.nav.props[c.navIdx]!.active = false
    }
    for (const id of s.collected) {
      if (id === -1 && this.objects.npc) {
        this.objects.npc.rescued = true
        this.objects.npc.beamT = 1
        this.objects.npc.root.visible = false
        continue
      }
      const core = this.objects.cores[id]
      if (core) {
        core.taken = true
        core.mesh.root.visible = false
      }
    }
    for (const id of s.doors) {
      const d = this.doors[id]
      if (!d) continue
      d.opening = true
      d.locked = false
      d.open = 0.99
    }
    const ob = this.objects.objective
    ob.progress = Math.min(ob.count, s.progress)
    if (ob.progress >= ob.count) {
      ob.done = true
      hud.objectiveDone = true
    }
    const p = this.player
    p.x = p.px = s.x
    p.z = p.pz = s.z
    p.yaw = s.yaw
    this.combat.hp = Math.min(this.combat.maxHp, s.hp)
    this.combat.we = Math.min(this.combat.maxWe, s.we)
    this.bolts = s.bolts
    this.xp = s.xp
    this.kills = s.kills
    this.time = s.t
    // Which walkthrough doors are earned; `start()` locks the rest after this.
    this.walk?.restore(s.walk)
    // The moves done before the save: their holograms stay folded away.
    for (const id of s.moves ?? []) {
      if (id === 'perfect') this.holoDone.perfect = true
      else this.learnedHere.add(id as HoloId)
    }
    // The retry point carries over a reload, and a retry keeps its own.
    this.cpSnap = retryPointOf(s)
    // Vex's stage and health (the Core Descent), after the climb placed Flux.
    if (s.vex && this.descent && this.boss) this.pendingVex = s.vex
    // The borrowed weapon's charges left, and the capsules already taken.
    this.borrowed.restore(s.borrowed)
    if (this.climb) {
      // A climb resumes on its last checkpoint, standing: never in mid-air,
      // on a lift or over a pit where the save caught it.
      this.climb.restore(s.climb)
      const at = this.climb.respawn()
      p.x = p.px = at.x
      p.z = p.pz = at.z
      p.y = p.py = p.safeY = at.y
      p.yaw = at.yaw
    }
  }

  // ─── Update ────────────────────────────────────────────────────────────────

  update(rawDt: number, first: boolean): void {
    botHook.driver?.drive(this, rawDt, first)
    // A freeze-frame: the world holds still, the effects play on.
    if (this.freeze.active) {
      // (A freeze-frame swallows the press: the lightbox must not outlive it)
      if (first && this.input.slideQueued && hud.slideCue) this.endSlideCue(true)
      this.stepFreeze(rawDt, first)
      return
    }
    // Hit-stop: the world slows to a crawl for a few frames on crits/parries.
    // (A long step is slowed for the hit-stop's own share of it only)
    const n = slicesOf(rawDt)
    this.slices = leanOn('steps') ? slicesOf(rawDt, COARSE_STEP) : n
    this.beat++
    const dt = this.hitStop <= 0 ? rawDt : n === 1 ? rawDt * 0.08 : Math.min(this.hitStop, rawDt) * 0.08 + Math.max(0, rawDt - this.hitStop)
    this.hitStop = Math.max(0, this.hitStop - rawDt)
    const t0 = this.time
    const h = dt / n
    this.time += dt
    const now = this.time
    this.phaseT += dt
    if (hud.phase === 'play') {
      const i = this.input
      if (i.moveX || i.moveY || i.fireHeld || i.blockHeld || i.slideQueued || i.lookDX || i.lookDY || i.weaponQueued || i.tankQueued || i.interactQueued) playtest.firstInput(this.time)
    }
    const p = this.player
    p.px = p.x
    p.pz = p.z
    p.py = p.y
    // The tower moves first: this step's lift motion is what carries a rider.
    this.findStops()
    // Under his feet (or in the air over it) it moves in his own fine steps;
    // anywhere else once.
    const along = n > 1 && !!this.climb && hud.phase === 'play' && (p.plat >= 0 || !p.ground || this.climb.locksMove())
    if (!along) this.climb?.update(dt, now, p, hud.phase === 'play' && !flow.modal)
    if (hud.phase === 'play') this.noteFooting(dt)

    // The boss card goes the step the Master can be hurt (`BOSS_INTRO_T`).
    if (hud.titleHeld && (!this.bossStarted || this.boss?.state !== 'alert')) hud.titleHeld = false
    if (hud.phase === 'beamIn') {
      this.stepBeamIn(dt, first)
    } else if (hud.phase === 'play') {
      if (this.chargeShow) this.stepChargeShow(dt)
      for (let i = 0; i < n && hud.phase === 'play'; i++) {
        this.time = n > 1 ? t0 + h * (i + 1) : now
        if (along) this.climb!.update(h, this.time, p, !flow.modal)
        this.updatePlayer(h, first && i === 0, i === 0 ? dt : 0)
      }
      this.time = now
    } else if (hud.phase === 'dead') {
      this.stepDead(dt, rawDt)
    } else if (hud.phase === 'beamOut') {
      this.stepExit(dt, first)
    }

    // The Store room's drones keep to their room: Flux gone on, they settle
    // (a bot run: they hung in its doorway, the violet one firing into the
    // Stomper yard's slide lesson). He comes back, they see him again.
    const farOn = this.aiFar || (bareTier() && !AI_LEGACY && !AI_FAR_LEGACY)
    const slowOn = this.aiSlow || farOn
    this.aiDt = dt
    const hops = this.stopping ? this.stopHops : null
    const fluxRoom = roomAt(this.map, p.x, p.z)
    for (const e of this.enemies) {
      if (keepsHome(e) && e.awake && fluxRoom !== e.room && e.state === 'engage') {
        e.awake = false
        e.state = 'idle'
        e.st = 0
        e.path = null
        e.pathT = 0
      }
      // A weak or medium device: a machine nobody sees, outside Flux's room,
      // thinks at 12 Hz on the time it saved up (`enemies.aiStep`).
      // A weak one: at 3 Hz asleep far off, at 10 Hz seen from afar.
      let edt = dt
      if (e.flash > 0) e.hotT = FAR_HOT
      else if (e.hotT) e.hotT = Math.max(0, e.hotT - dt)
      if (hops && this.roomsOff(e, hops) && mayStop(e, Math.hypot(e.x - p.x, e.z - p.z), e === this.combat.target)) {
        // A medium or weak one: more than a room away nothing moves or thinks.
        stopStep(e, dt)
        edt = 0
      } else if (slowOn) {
        const away = farOn ? Math.hypot(e.x - p.x, e.z - p.z) : 0
        if (farOn && farSeen(e, away, e === this.combat.target)) edt = farStep(e, dt)
        else {
          if (e.paceT) farEnd(e, dt)
          const slow = slowAi(e, fluxRoom, roomAt(this.map, e.x, e.z))
          edt = aiStep(e, dt, slow, slow && farOn && napping(e, away) ? NAP_STEP : AI_SLOW_STEP)
        }
      }
      if (edt > 0) this.moveFoe(e, edt, dt)
      // Status effects from special weapons
      if (e.state !== 'dead') {
        if (e.burnT > 0) {
          const before = Math.floor(e.burnT * 2)
          e.burnT -= dt
          if (Math.random() < 0.4) this.fx.emit({ x: e.x + (Math.random() - 0.5) * 0.6, y: e.y + e.def.aimY * Math.random() * 1.4, z: e.z + (Math.random() - 0.5) * 0.6, vy: 2, color: '#ff7a2a', size: 0.45, sizeEnd: 0.05, life: 0.4 })
          if (Math.floor(e.burnT * 2) !== before) {
            e.lastWeapon = 'flameWave'
            this.system.damageEnemy(e, Math.max(1, Math.round(e.burnDps * 0.5 * (e.iceFoe ? FIRE_ON_ICE : 1))), { crit: false, charge: 0, fromX: e.x, fromZ: e.z, x: e.x, y: e.y + e.def.aimY, z: e.z, color: '#ff7a2a', special: true })
          }
        }
        if (e.frozenT > 0) {
          e.frozenT -= dt
          // Frost mist off the ice.
          if (Math.random() < 0.35) this.fx.emit({ x: e.x + (Math.random() - 0.5) * 0.9, y: (e.floor ?? 0) + e.y + Math.random() * e.rig.height, z: e.z + (Math.random() - 0.5) * 0.9, vy: 0.5, vx: (Math.random() - 0.5) * 0.4, color: '#dffbff', size: 0.3, sizeEnd: 0.7, life: 0.7 })
          // The thaw: the shell cracks into chips of ice.
          if (e.frozenT <= 0) this.iceCrack(e)
        }
      }
    }
    if (this.crimson) {
      const show = !leanOn('pose') || this.roomVis[this.crimson.room] !== ROOM_HIDDEN
      let left = this.slices
      this.fine(dt, h => this.crimson!.update(h, hud.phase === 'play' && !flow.modal, show && (--left === 0 || !leanOn('pose'))))
    }
    // The big bodies held off Flux last, once everything has moved.
    keepBigOffPlayer(this, this.enemies)
    // The arena's anti-cheese: a boss that cannot reach Flux enrages.
    const boss = this.boss
    if (this.arena && boss && this.bossStarted && boss.state !== 'dead' && hud.phase === 'play' && !this.descent?.falling) this.arena.update(dt, boss)
    if (this.core) this.fine(dt, h => this.core?.update(this.time, h))
    if (this.descent && boss) {
      const live = this.bossStarted && boss.state !== 'dead' && hud.phase === 'play'
      this.descent.update(dt, boss, live, hud.phase === 'play' && !flow.modal)
    }
    if (this.crane && boss) {
      const live = this.bossStarted && boss.state !== 'dead' && hud.phase === 'play' && boss.hp <= boss.maxHp * 0.5
      this.crane.update(dt, boss, live, hud.phase === 'play' && !flow.modal)
    }
    for (const c of this.bringers) if (!c.resting) c.update(dt, this.time)
    this.stepCraneSupply(dt)
    this.stepGolemDrop(dt)
    this.stepChestLift(dt)
    this.stepScraplings()
    this.stepVoltlings()
    this.arenaDressing(dt)
    // The Neon Master's lights down, while his copies are out
    if (this.shadows?.active) this.stageDark(this.shadows.dark)
    this.applyStageLight(dt)
    // Low health: a heartbeat, quicker the lower it gets (#114 sound pass).
    const hp01 = this.combat.hp / Math.max(1, this.combat.maxHp)
    if (hud.phase === 'play' && !this.combat.dead && hp01 < LOW_HP_BEAT) {
      this.heartT -= dt
      if (this.heartT <= 0) {
        this.heartT = 0.65 + 2 * hp01
        sfx('heartbeat')
      }
    } else this.heartT = 0
    // The challenge room: its door, its fight, its prize (`sim/challenge.ts`).
    this.challenge?.update(dt, this.time, hud.phase === 'play' && !flow.modal)
    for (const g of this.gateBosses) g.update(dt, hud.phase === 'play' && !flow.modal)
    // Entering the boss room triggers the Core Master
    if (this.boss && !this.bossStarted && this.bossRoom && hud.phase === 'play') {
      const i = Math.floor(p.x / CELL)
      const j = Math.floor(p.z / CELL)
      if (this.map.room[j * this.map.w + i] === this.bossRoom.id) this.startBoss()
    }
    this.weapons.update(dt)
    if (first && this.input.weaponQueued && hud.phase === 'play') {
      const q = this.input.weaponQueued
      if (q === 3) this.fireBorrowed()
      else this.fireWeapon((q - 1) as 0 | 1)
    }
    this.fine(dt, h => this.system.update(h))
    this.foresight?.step(this, dt, hud.phase === 'play' && !flow.modal)
    if (this.foresight?.meter.changed) profile.world.skill = this.foresight.meter.save()
    if (this.foresight?.style.changed) profile.world.style = this.foresight.style.save()
    fightHook.log?.step(this, dt)
    this.cameoDuel.step()
    this.stepShatter(dt)
    if (first) this.stepLava()
    this.fx.update(dt)
    // A wind-up's marker goes with a machine that will never strike now.
    this.markers.cancelIf(markerOwnerGone)
    this.markers.update(dt, this.time)
    this.shocks.update(dt)
    this.frost?.update(dt, this.fx)
    this.fire?.update(dt, this.fx)
    this.volt?.update(dt, this.fx)
    this.wind?.update(dt, this.fx)
    this.magnet?.update(dt, this.fx)
    this.stepTide(dt)
    this.scrap?.update(dt, this.fx)
    this.neon?.update(dt, this.fx)
    this.rotor?.update(dt, this.fx)
    this.drill?.update(dt, this.fx)
    this.vexWave?.update(dt, this.fx)
    this.shadows?.update(this, dt)
    this.updateDoors(dt)
    this.stepBackfill(dt)
    this.stepReadAhead(dt)
    this.stepBossWarm()
    ladderPlaying(hud.phase === 'play' && !this.disposed)
    barePlaying(hud.phase === 'play' && !this.disposed)
    // The tutorial's opening (#Event-Analysis): the ship, the ambush, the crash.
    // Its clock starts OPENING_LEAD before the beam-in ends, and the drones
    // are in as he lands (owner, 2026-12-25). Every step, not once a frame:
    // on a phone at 20 fps the drones came three times as late.
    const op = this.opening
    if (op && (hud.phase === 'play' || (hud.phase === 'beamIn' && this.phaseT >= BEAM_IN_END - OPENING_LEAD))) {
      const er = this.map.encoreRoom ?? -1
      const eye = { x: p.x, y: p.y + EYE_H, z: p.z, yaw: p.yaw }
      if (op.needsDrop) op.planDrop(this.planAmbushDrop(), eye)
      // The beam-in skipped: they do not keep him waiting
      if (hud.phase === 'play') op.landNow(eye)
      op.update(dt, {
        x: p.x, y: p.y + EYE_H, z: p.z, yaw: p.yaw,
        cleared: op.encored && !this.enemies.some(e => e.room === er && e.state !== 'dead' && !e.offstage),
        inView: (x, y, z) => {
          this.project(x, y, z, _shipPt)
          const size = getRenderer().getSize(_projSize)
          const sx = _shipPt.x - playfieldOffset.left
          const sy = _shipPt.y - playfieldOffset.top
          if (!(_shipPt.visible && sx > 0 && sx < size.x && sy > 0 && sy < size.y)) return false
          return this.skyClear(p.x, p.y + EYE_H, p.z, x, y, z)
        }
      })
      if (op.ambushDue) this.revealAmbush(false)
    }
    // Tutorial rooms reached (#Event-Analysis), a few times a second.
    if (first && (this.playtestRoomT -= dt) <= 0) {
      this.playtestRoomT = 0.4
      const room = this.playtestRoom()
      // Any other mission's rooms too (#Event-Analysis P3: where Blaze loses them).
      if (this.setup.tutorial) playtest.tutorialRoom(room, this.time)
      else if (this.quest?.kind === 'story') playtest.missionRoom(room)
      // The sky's show again at the map's encore room (#Event-Analysis 2026-12-07).
      if (op && !op.encored && room >= 0 && room === this.map.encoreRoom) op.encore()
    }
    if (this.cullDue()) this.updateRoomCulling()
    this.markerT = Math.max(0, this.markerT - dt)
    this.walkMark.disc(p.path ? 0.5 + Math.sin(this.time * 6) * 0.04 : 0.5 + (0.5 - this.markerT) * 0.3)
      .set(0, this.time, p.path ? 1 : Math.min(1, this.markerT * 2))
    // The pad beams Flux in; he leaves by drone, so it stays idle after.
    this.pad.setBeamView(Math.hypot(p.x - this.pad.root.position.x, p.z - this.pad.root.position.z), hud.phase === 'beamIn' && this.phaseT < BEAM_IN_COLUMN, dt)
    this.pad.ring.rotation.y += dt * 0.6
    this.objects.update(dt, this.time)
    const lt = this.lessonTick
    lt.playing = hud.phase === 'play' && !flow.modal
    lt.combat = hud.combat
    // `learned`, not `mastered`: on touch the camera has no glyph to wait for.
    lt.controls = this.coach.learned('move') && this.coach.learned('look')
    lt.hp01 = this.combat.hp / this.combat.maxHp
    lt.tanks = profile.inv.tanks
    if (this.lessons.due(!!this.setup.tutorial || !profile.world.tutorialDone)) this.lessons.update(dt, lt)
    // A weapon lesson never runs the tank dry (#125: a player who missed into
    // the walls could not finish it, and so never beam out).
    if (this.lessons.weaponLive) this.combat.we = this.combat.maxWe
    this.walk?.update(lt.playing, hud.combat)
    if (this.sentries.length) this.stepSentries()
    if (this.setup.tutorial && lt.playing) { this.stepGolemCall(); this.stepHiddenWay() }
    this.life?.update(dt, lt.playing)
    if (lt.playing) this.repairs.update(dt)
    this.stepTraining(lt.playing, dt)
    this.sky?.update(dt, lt.playing)
    this.training.update(this.time, lt.playing)
    this.updateDoorPrompt(dt, lt.playing)
    this.stepStranded()
    this.stepGuards()
    if (lt.playing) this.stepIceWarning()
    // Traps run on the mission's dt (hit-stop slows them) and park in a fight
    // that reaches them (`fightNear`).
    const tt = this.trapTick
    tt.playing = lt.playing
    tt.combat = this.fighting
    this.fine(dt, h => this.traps.update(h, tt))
    this.updateBorrowed(dt, lt.playing)
    this.updateTrail(dt, lt.playing)
    this.tickAtlas(dt, lt.playing)

    // Interaction: the nearest chest / bot / sealed boss door in reach (a
    // walkthrough gate is not for opening by hand).
    if (hud.phase === 'play') {
      const near = this.objects.nearestInteractable(p.x, p.z, p.yaw, p.y)
      const door = this.bossStarted ? undefined : this.doors.find(d => d.locked && !d.held && Math.hypot(d.x - p.x, d.z - p.z) < 3.4)
      this.interact = near ?? (door ? { kind: 'door', ref: door } : null)
      // F (Pip's key in the lab) still interacts here, as it always did.
      if (first && this.input.interactQueued) this.doInteract()
      // Playtesters stood at the sealed shutter pressing shoot and block:
      // either one opens it too, when Flux faces it.
      else if (first && door && this.interact?.ref === door && (this.input.firePressed || this.input.blockPressed) &&
        Math.abs(angDiff(Math.atan2(-(door.x - p.x), -(door.z - p.z)), p.yaw)) < 1.05) this.doInteract()
      if (first && this.input.tankQueued) this.useTank()
      // B: beam out — the same rule as the button (objective done, room quiet).
      if (first && this.input.beamQueued) {
        const no = this.beamRefused()
        if (!no) this.beamOut()
        // Said, not just refused, whatever the reason (#159: B was silent
        // while the weapon lesson was open).
        else {
          pushHud({ t: 'toast', key: no.key, params: no.params, color: '#ffd27a' })
          sfx('denied')
        }
      }
    } else {
      this.interact = null
    }
    if (this.beat & 1 || !leanOn('small')) this.updateCoach()

    // Checkpoints: persist profile + mission snapshot at most every 2 s.
    this.snapT -= rawDt
    if (this.dirty && this.snapT <= 0 && hud.phase === 'play') {
      this.snapT = 2
      this.dirty = false
      saveProfile()
      this.writeSnap()
    }

    this.hudT -= rawDt
    if (this.hudT <= 0 && hudTurn()) {
      const since = 1 / 15 - this.hudT
      this.hudT = 1 / 15
      this.writeHud(since)
    }

    if (first) {
      this.handleTaps()
      consumeEdges(this.input)
    }
  }

  /** `f` over the step `dt` in the fine slices of this one, the clock with it. */
  private fine(dt: number, f: (h: number) => void): void {
    const n = this.slices
    if (n === 1) { f(dt); return }
    const now = this.time
    const h = dt / n
    for (let i = 1; i <= n; i++) {
      this.time = now - h * (n - i)
      f(h)
    }
    this.time = now
  }

  /** One machine's step of `edt`; in the middle of a strike a long one in fine slices. */
  private moveFoe(e: Enemy, edt: number, dt: number): void {
    if (this.slices === 1 || edt > dt + 1e-6 || !strikes(e)) { this.stepFoe(e, edt); return }
    const { x, y, z, yaw } = e
    const stride = e.mo.stride
    this.fine(edt, h => this.stepFoe(e, h))
    // Its picture runs over the whole step, not its last slice
    // (unless it was put somewhere else: nothing to run over)
    if (Math.hypot(e.x - e.px, e.y - e.py, e.z - e.pz) < 1e-9 && Math.hypot(e.x - x, e.z - z) > 3) return
    e.px = x
    e.py = y
    e.pz = z
    e.mo.pyaw = yaw
    e.mo.pstride = stride
  }

  private stepFoe(e: Enemy, edt: number): void {
    if (e.boss) updateBoss(this, e, edt, this.bossRoom)
    else if (e.challenge) { updateMiniBoss(this, e, edt); if (!e.leap) settle(this, e) }
    else {
      // Left far behind: back to sleep, off the A* and the long sight rays (#161).
      drowse(this, e, edt)
      updateEnemy(this, e, edt)
      // The gate's boss and the Twin Masters: nobody waits behind a pillar
      if (e.awake && (e.gate || e.kind === 'echo')) flushOut(this, e, edt)
    }
    // The climb: a machine keeps to its platform, a drone to Flux's height.
    if (this.climb && !e.boss && !e.challenge && !e.leap && e.kind !== 'echo') this.climb.tendFoe(e, this.player.y, edt)
    // Every map, whatever moved it: no part of it in a wall or a block.
    if (!e.boss && !e.leap) keepClear(this, e)
  }

  // ─── Freeze-frames (`sim/freezeCam.ts`) ──────────────────────────────────

  /** The Tide Master's water, a step on. */
  private stepTide(dt: number): void {
    if (!this.tide) return
    // His water rides on what already stands in his room (the Locks' own tide)
    this.tide.waterline = this.boss ? this.climb?.waterOver(this.boss.x, 0, this.boss.z) ?? 0 : 0
    this.tide.update(dt, this.fx)
  }

  /** One step of a freeze-frame: only the effects, the death pops and the
   *  shot's own clock move. */
  private stepFreeze(dt: number, first: boolean): void {
    const pressed = first && this.input.anyPressed
    const ended = this.freeze.update(dt, pressed)
    this.fx.update(dt)
    this.system.rubble.update(dt, this.nav)
    this.shocks.update(dt)
    this.frost?.update(dt, this.fx)
    this.fire?.update(dt, this.fx)
    this.volt?.update(dt, this.fx)
    this.wind?.update(dt, this.fx)
    this.magnet?.update(dt, this.fx)
    this.stepTide(dt)
    this.scrap?.update(dt, this.fx)
    this.neon?.update(dt, this.fx)
    this.rotor?.update(dt, this.fx)
    this.drill?.update(dt, this.fx)
    this.vexWave?.update(dt, this.fx)
    for (const e of this.enemies) {
      if (e.state !== 'dead' || e.boss) continue
      if (e.challenge) updateMiniBoss(this, e, dt)
      else updateEnemy(this, e, dt)
    }
    this.freezeFx(dt)
    const r = this.rescue
    if (r?.spikes && this.freeze.t < RESCUE_IMPACT && Math.random() < 0.5) {
      this.fx.sparks(r.fx + (Math.random() - 0.5) * 0.6, r.bottom + 0.3 + Math.random(), r.fz + (Math.random() - 0.5) * 0.6, '#ffd84a', 3, 5, 0.12)
    }
    if (ended) this.onFreezeEnd(ended)
    this.hudT -= dt
    if ((this.hudT <= 0 && hudTurn()) || ended) {
      const since = 1 / 15 - this.hudT
      this.hudT = 1 / 15
      this.writeHud(since)
    }
    if (first) consumeEdges(this.input)
  }

  /** Start a shot, from Flux's feet and facing unless the spec says so. */
  startFreeze(spec: Omit<FreezeSpec, 'hx' | 'hy' | 'hz' | 'hyaw'> & Partial<Pick<FreezeSpec, 'hx' | 'hy' | 'hz' | 'hyaw'>>): void {
    const p = this.player
    this.freeze.start({ hx: p.x, hy: p.y, hz: p.z, hyaw: p.yaw, ...spec })
    // A held charge must not fire on the frame the shot ends.
    this.combat.charging = false
    this.combat.charge = 0
    this.keptRelease = null
    chargeHum(null)
    this.syncFreezeHud()
  }

  /** The freeze-frame's HUD fields (also part of every `writeHud`). */
  private syncFreezeHud(): void {
    const fz = this.freeze.shot
    hud.freezeKind = fz?.kind ?? ''
    hud.freezeFrame = fz?.frame ?? ''
    hud.freezeSkippable = !!fz?.skippable
    hud.freezeSkips = this.freeze.presses
    hud.killCams = this.killCamCount
  }

  /** Ask for a skip (the HUD's skip chip). */
  skipFreeze(): void {
    this.freeze.skip()
  }

  /** Kill-cams off for good (the in-shot button, F4); Options turns them on. */
  killCamsOff(): void {
    if (this.freeze.shot?.kind !== 'kill') return
    setKillCamsEnabled(false)
    this.freeze.end()
    this.onFreezeEnd('kill')
  }

  private onFreezeEnd(kind: FreezeKind): void {
    if (kind === 'sink') {
      this.exitView?.heroRoot.scale.set(1, 1, 1)
      this.respawnNow()
      return
    }
    // A barrel's shot left him squashed: whole again for the next one; the
    // rescue's big Atlas and its beam go.
    this.exitView?.heroRoot.scale.set(1, 1, 1)
    if (kind === 'rescue') {
      this.atlasWorld?.root.scale.setScalar(1)
      if (this.tractor) this.tractor.visible = false
    }
    if (kind === 'rescue' && this.rescue) {
      const r = this.rescue
      this.rescue = null
      this.placeAfterFall({ x: r.tx, y: r.ty, z: r.tz, yaw: r.tyaw })
      sfx('beamIn')
      this.dirty = true
    }
    const v = this.exitView
    if (v && hud.phase === 'play') {
      v.heroRoot.visible = false
      v.heroShadow.visible = false
    }
    void kind
    this.writeHud()
  }

  /** Effects around Flux while a trap's shot holds him (the kill-cam's are the
   *  machine's own debris). */
  private freezeFx(dt: number): void {
    const s = this.freeze.shot
    if (!s || s.kind !== 'trap') return
    const k = Math.min(1, dt * 60)
    if (Math.random() > 0.7 * k) return
    const x = s.hx + (Math.random() - 0.5) * 0.8
    const y = s.hy + 0.2 + Math.random() * 1.5
    const z = s.hz + (Math.random() - 0.5) * 0.8
    if (s.fx === 'volt') this.fx.sparks(x, y, z, Math.random() < 0.5 ? '#fff38a' : '#7fe8ff', 3, 4, 0.12)
    else if (s.fx === 'flame') this.fx.emit({ x, y, z, vy: 2.2, color: Math.random() < 0.5 ? '#ffb13c' : '#ff5a2a', size: 0.55, sizeEnd: 0.05, life: 0.45 })
    else if (s.fx === 'ice') this.fx.emit({ x, y, z, vy: 0.4, color: '#bff6ff', size: 0.3, sizeEnd: 0.02, life: 0.6 })
    else if (s.fx === 'flat') {
      // Flattened: cartoon stars circling over the pancake.
      const a = this.freeze.t * 9 + Math.random() * 0.4
      this.fx.emit({ x: s.hx + Math.cos(a) * 0.7, y: s.hy + 0.55, z: s.hz + Math.sin(a) * 0.7, vy: 0, color: '#fff38a', size: 0.28, sizeEnd: 0.05, life: 0.35 })
    } else this.fx.sparks(x, y, z, '#ffd84a', 2, 5, 0.1)
  }

  // ─── Training host (`sim/training.ts`) ──────────────────────────────────

  /**
   * The slide lesson's leap (#266): while the slide is still to learn, the
   * Stomper's leap at Flux points three yellow arrows at the slide input
   * (`hud.slideCue`) from its top to its landing. Time no longer stops for it
   * (Event-Analysis 2.1.3: the frozen cue lost players more than it taught;
   * the room's hologram shows the slide, its keys over its head): the first
   * leap ends the Stomper's shield, so a player who never slides can still
   * fight it down.
   */
  private stepSlideCue(e: Enemy): void {
    // Awake but never leaping (boxed in, pinned, anything): the shield lifts,
    // and the missed-leap cue takes over once it falls (`stepSlideMiss`).
    if (!this.slideCueDone && !this.training.done.has('slide') && e.state === 'engage') {
      if (this.slideWaitAt < 0) this.slideWaitAt = this.time
      else if (this.time - this.slideWaitAt >= SLIDE_WAIT_MAX) {
        this.slideCueDone = true
        this.slideWaitAt = -1
      }
    } else this.slideWaitAt = -1
    if (this.slideCued && this.slideCued.state !== 'act') {
      // The leap landed: its arrows go, and the shield with the first one.
      this.slideCued = null
      this.slideCue = null
      this.slideCueDone = true
      if (!this.slideMissed) hud.slideCue = false
    }
    if (e.state !== 'act' || e.st < SLIDE_CUE_AT * hopperLeapTime(Math.hypot(e.tx - e.sx, e.tz - e.sz)) || this.slideCued === e || this.training.done.has('slide')) return
    // Only a leap coming down on Flux dims the screen for the slide (playtest
    // 2026-12-14: ~80 s of a Space cue with the Stomper 20 m off); any other
    // leap, the lesson's arrow stays on the Stomper.
    if (Math.hypot(e.tx - this.player.x, e.tz - this.player.z) > SLIDE_CUE_NEAR) return
    this.slideCued = e
    this.slideCue = e
    hud.slideCue = true
  }

  /** The slide input's lightbox goes, and the shield with it: a slide pressed
   *  under it, the leap over, its Stomper down or the lesson done elsewhere. */
  private endSlideCue(pressed = false): void {
    hud.slideCueHit = pressed
    if (this.slideCue) this.slideCueDone = true
    this.slideCue = null
    hud.slideCue = false
  }

  /**
   * The slide lesson's Stomper waits for Flux and goes for him the moment it
   * sees him on the way in: one long leap, so the held leap (and the slide it
   * asks for) comes every time, before he can shoot at it or walk off. True
   * while that pounce is under way.
   */
  private stepSlidePounce(room: number, inRoom: boolean): boolean {
    if (this.slidePouncing && this.slidePouncing.state !== 'tele' && this.slidePouncing.state !== 'act') this.slidePouncing = null
    if (this.slidePouncing) return true
    const e = this.walk?.teacher()
    if (!e || e.kind !== 'hopper') return false
    // Learned (or its leap already held once): an ordinary Stomper from here.
    if (this.slideCueDone || this.training.done.has('slide')) {
      e.pounce = false
      return false
    }
    // Its own wait is over for good once it has been told to fight on.
    if (e.pounce === false) return false
    e.pounce = true
    const p = this.player
    if (!inRoom && !this.onWayInto(room, p.x, p.z)) {
      this.slideBlindAt = -1
      return false
    }
    // In the narrow way in it comes down the middle of it: aimed at a Flux by
    // one wall, its body found no room there and the leap fell metres short.
    let ax = p.x
    let az = p.z
    if (!inRoom) {
      const d = this.map.doors[this.map.rooms[room]!.door]!
      if (d.axis === 'x') az = cellCenter(d.j)
      else ax = cellCenter(d.i)
    }
    if (hasLineOfSight(this.nav, e.x, e.z, p.x, p.z) && pounce(this, e, ax, az)) {
      this.slidePouncing = e
      this.slideBlindAt = -1
      return true
    }
    if (inRoom) {
      if (this.slideBlindAt < 0) this.slideBlindAt = this.time
      else if (this.time - this.slideBlindAt >= POUNCE_BLIND_MAX) {
        e.pounce = false
        wake(this, e)
      }
    }
    return false
  }

  /**
   * The slide lesson's shield never outlasts SLIDE_SHIELD_MAX of Flux near
   * it and in its sight, whatever the room, the corridor or the Stomper's
   * state (Event-Analysis 2.3.1: the doorway deadlock). The lesson goes on:
   * the Stomper fights like any other, and the missed-leap cue points at the
   * slide once it falls (`stepSlideMiss`).
   */
  private stepSlideShieldCap(dt: number): void {
    const e = this.walk?.teacher()
    if (!e || e.kind !== 'hopper' || e.state === 'dead' || !this.slideShield(e)) {
      this.slideNearT = 0
      return
    }
    const p = this.player
    const near = Math.hypot(e.x - p.x, e.z - p.z) < SLIDE_SHIELD_NEAR && hasLineOfSight(this.nav, p.x, p.z, e.x, e.z)
    this.slideNearT = near ? this.slideNearT + dt : 0
    if (this.slideNearT < SLIDE_SHIELD_MAX) return
    this.slideNearT = 0
    this.slideCueDone = true
    this.slidePouncing = null
    e.pounce = false
    wake(this, e)
    playtest.slideShieldLifted()
  }

  /** (x, z) is in `room`'s doorway or up to POUNCE_WAY cells out from it. */
  private onWayInto(room: number, x: number, z: number): boolean {
    const r = this.map.rooms[room]
    const d = r && r.door >= 0 ? this.map.doors[r.door] : undefined
    if (!d) return false
    const i = Math.floor(x / CELL)
    const j = Math.floor(z / CELL)
    for (let n = 0; n <= POUNCE_WAY; n++) {
      if (i === d.i - (d.axis === 'x' ? d.dir * n : 0) && j === d.j - (d.axis === 'z' ? d.dir * n : 0)) return true
    }
    return false
  }

  /**
   * The slide lesson's Stomper shot down before it ever leapt at Flux: no
   * held leap will come to answer, and the lesson only counted the slide
   * that answered one — the room's door stayed shut. A beat after it falls,
   * the slide input is pointed at instead (`hud.slideCue`: the touch button
   * bounces under yellow arrows, a desktop shows the Space key pressing,
   * `InputCue`), and from then any slide ticks the lesson off.
   */
  private stepSlideMiss(standing: boolean): void {
    if (standing || this.training.done.has('slide')) {
      this.slideMissAt = -1
      return
    }
    // The lesson's Stomper is down: a beat later the lesson is over (playtest
    // 2026-12-14: the cue stayed up until a stand-in Stomper beamed in and
    // leapt). No stand-in, no lingering dimmed screen.
    if (this.slideMissAt < 0) this.slideMissAt = this.time
    else if (this.time - this.slideMissAt >= SLIDE_MISS_AFTER) {
      this.slideMissAt = -1
      this.slideMissed = false
      this.slideCued = null
      this.slideCue = null
      hud.slideCue = false
      this.walk?.noteSlide()
      this.trainDone('slide')
    }
  }

  /**
   * A lesson's machine takes nothing from Flux (`CombatHost.lessonShield`):
   * the slide room's Stomper until its first leap (`slideShield`). The block
   * Trooper's own shield went with the block lesson's freeze (Event-Analysis
   * 2.1.3): the Perfect Block room's Trooper has three times the health instead.
   */
  lessonShield(e: Enemy): boolean {
    if (!this.walk?.active) return false
    return e.kind === 'hopper' && this.slideShield(e)
  }

  /**
   * The slide room's Stomper takes nothing from Flux until its first leap
   * has been held over him (#182): shot down before it ever jumped, there
   * was no leap to slide out of. Once the held leap is answered (or the
   * slide is learned some other way) it falls like any other.
   */
  private slideShield(e: Enemy): boolean {
    if (this.slideCueDone || this.training.done.has('slide')) return false
    const g = this.walk?.current
    return !!g && g.steps.includes('slide') && e.room === g.room
  }

  /**
   * One step of the charge show (`sim/chargeShow.ts`), before the player's
   * own: while it runs the player's hands are out of it — no walking,
   * looking or pressing — the view turns onto the side drone, fire is held
   * through the real input record (the hum, the glow, the rings) and let go
   * in the full charge's sweet spot; the real charged shot pops the drone.
   */
  private stepChargeShow(dt: number): void {
    const s = this.chargeShow!
    const inp = this.input
    const c = this.combat
    const p = this.player
    const d = this.lessons.demoTargetAt
    // The drone gone before the shot (a stray shot of the player's): over.
    if (!d && s.phase !== 'watch') s.stop()
    const ph = s.phase === 'done' ? 'done' : s.step(dt)
    if (s.active || s.release) {
      inp.moveX = inp.moveY = inp.turn = 0
      inp.lookDX = inp.lookDY = 0
      inp.taps.length = 0
      inp.firePressed = inp.fireReleased = inp.fireCancelled = false
      inp.blockPressed = inp.blockHeld = false
      inp.slideQueued = inp.tankQueued = false
      inp.weaponQueued = 0
    }
    if (d && (ph === 'aim' || ph === 'hold')) {
      // The view eases onto the drone and stays on it.
      const yaw = Math.atan2(-(d.x - p.x), -(d.z - p.z))
      const pitch = Math.atan2(d.y - (p.y + EYE_H), Math.max(0.8, Math.hypot(d.x - p.x, d.z - p.z)))
      const k = ph === 'aim' ? Math.min(1, dt * 7) : 1
      p.yaw += angDiff(yaw, p.yaw) * k
      p.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, p.pitch + (pitch - p.pitch) * k))
    }
    if (ph === 'hold') {
      // Held from the first step, never pressed: no quick shot goes first.
      if (!c.charging) {
        c.charging = true
        c.charge = 0
      }
      inp.fireHeld = true
    }
    if (s.release) {
      inp.fireHeld = false
      const info = chargeInfo(c.charge, this.stats)
      if (info.level !== 0) this.fireCharged(info.level, info.perfect)
      c.charging = false
      c.charge = 0
    }
    const want = ph === 'aim' ? 'aim' : ph === 'hold' ? 'hold' : ph === 'watch' ? 'release' : ''
    if (hud.chargeShow !== want) hud.chargeShow = want
    if (ph === 'done') this.chargeShow = null
  }


  /** The checklist's tap on an open lesson: point the way for a while. */
  pointToLesson(id: TrainId): void {
    const at = this.lessonSpots.get(id)
    if (!at || this.training.done.has(id)) return
    this.lessonPointer = { x: at.x, z: at.z, until: this.time + LESSON_POINT_FOR }
  }

  /**
   * A hazard's hit on machines (`TrapHost` / `ClimbHost.hurtMachines`): every
   * awake machine the test catches — never a Core Master, never one asleep in
   * disguise — loses half of `cost01` of its own max health, once a burst
   * (`hazardCd`), with the hit's sparks and number.
   */
  hurtMachines(cost01: number, fromX: number, fromZ: number, hits: (x: number, y: number, z: number) => boolean): void {
    for (const e of this.enemies) {
      if (e.boss || e.state === 'dead' || e.dormant || e.offstage || (e.hazardCd ?? 0) > 0) continue
      const y = e.y + (e.floor ?? 0)
      if (!hits(e.x, y, e.z)) continue
      e.hazardCd = HAZARD_CD
      const dmg = Math.max(1, Math.round(e.maxHp * cost01 * HAZARD_MACHINE_SHARE))
      this.system.damageEnemy(e, dmg, { crit: false, charge: 0, fromX, fromZ, x: e.x, y: y + e.def.aimY, z: e.z, color: '#ff9a2e', special: true })
      if (!e.awake) wake(this, e)
    }
  }

  /** Where the beam lesson's prompt points: its drones, else its room. */
  private beamGoal(): { x: number; z: number; kind: string } | null {
    const at = this.lessons.weaponDronesAt
    if (at) return { x: at.x, z: at.z, kind: 'machine' }
    const b = this.map.beam
    const r = b ? this.map.rooms[b.room] : undefined
    return r ? { x: (r.x0 + r.w / 2) * CELL, z: (r.z0 + r.h / 2) * CELL, kind: 'room' } : null
  }

  /** An edge-leap happened: the gap lesson's proof. */
  private onEdgeLeap(): void {
    this.walk?.noteLeap()
    this.trainDone('gap')
  }

  // ─── The tutorial's lesson rooms (`sim/training.ts` over the walkthrough) ─

  /** Build time: the profile's done lessons, each lesson room's spot (the
   *  checklist), the hidden first door and the gap arrows. */
  private setupTraining(): void {
    for (const id of ['charge', 'block', 'slide', 'gel', 'gap', 'weapon'] as TrainId[]) {
      if (profile.tips[`train:${id}`]) this.training.done.add(id)
    }
    this.setupGuards()
    this.setupExitRoom()
    this.setupLava()
    this.setupKickLesson()
    const walk = this.walk
    if (!walk) return
    for (const g of walk.plan.gates) {
      for (const st of g.steps) {
        const id = TRAIN_OF[st]
        if (!id) continue
        const r = this.map.rooms[g.room]!
        const x = (r.x0 + r.w / 2) * CELL
        const z = (r.z0 + r.h / 2) * CELL
        this.lessonSpots.set(id, { x, y: Math.max(0, floorAt(this.nav, x, z)), z })
      }
    }
    const gel = walk.plan.gel
    if (gel) this.lessonSpots.set('gel', { x: cellCenter(gel.spot.i), y: 0, z: cellCenter(gel.spot.j) })
    this.buildHolograms()
    this.buildBlockRoom()
    this.buildLessonScreens()
    // (The start pad's door used to hide behind a wall until the charge
    // lesson was done. #Event-Analysis 2026-12-05: the walled-in pad was the
    // Fit test's top quit point, so the pad's door is in sight from the
    // first frame now, and the charge lesson has a room of its own.)
    this.buildGapArrows()
  }

  /** The challenge room's runtime (`sim/challenge.ts`), when the map has one. */
  challenge: ChallengeRun | null = null
  /** The Fortress's Gate hall's (`sim/gateBoss.ts`). */
  gateBosses: GateBoss[] = []
  /** The red hero, where he fights beside Flux (`sim/crimsonRooms.ts`). */
  crimson: CrimsonRun | null = null

  /**
   * The wall-kick lesson (the Blaze practice wall, `world/climbFeature.ts`
   * tier 0): a hologram Flux a cell in front of the low wall kicks up the
   * real face on a loop, the slide's glyph lit at the kick, while Flux is in
   * its room — until he has kicked up any wall this mission. Nothing waits
   * on it: no door holds, the climb after it is optional, so ignoring it
   * never locks a thing.
   */
  private setupKickLesson(): void {
    const t = this.map.terrain
    const c = t?.climbs?.find(x => x.tier === 0)
    const L = c ? t!.ladders[c.ladders[0]!] : undefined
    if (!c || !L) return
    // In the shaft's own foot cell, kicking up the shaft itself: a player
    // copies where it stands (#Event-Analysis 2026-12-07: it used to stand a
    // cell aside, at a bare face, and a slide there did nothing).
    this.addHolo('kick', c.room, cellCenter(L.i), cellCenter(L.j), Math.atan2(-L.dj, L.di))
  }

  /** The guard rooms' exits, held at the start (`Terrain.guards`). */
  private guardDoors: Array<{ room: number; door: number; kind?: EnemyKind }> = []

  /** A mini-boss hall: its way out (the door from it) stays shut while a
   *  machine in it stands; the last one down opens it. */
  private setupGuards(): void {
    for (const room of this.map.terrain?.guards ?? []) {
      const d = this.map.doors.find(x => x.from === room && !x.boss)
      if (!d) continue
      this.holdDoor(d.id)
      this.guardDoors.push({ room, door: d.id })
    }
    // …and the boss door, by its one guard (Glacier Run's elite Ice Golem).
    const g = this.map.terrain?.bossGuard
    const d = g && this.map.doors.find(x => x.from === g.room && x.boss)
    if (!d) return
    this.holdDoor(d.id)
    this.guardDoors.push({ room: g.room, door: d.id, kind: g.kind })
  }

  /** Atlas on the Ice Golem (#246): each time Flux comes into a room where one
   *  stands, fire is what it fears. */
  private iceRoom = -1
  private stepIceWarning(): void {
    if (!this.map.terrain) return
    const here = roomAt(this.map, this.player.x, this.player.z)
    // (Out in a corridor he has left it)
    if (here === this.iceRoom) return
    this.iceRoom = here
    if (here >= 0 && this.enemies.some(e => e.kind === 'iceGolem' && e.room === here && e.state !== 'dead' && !e.offstage)) this.say('warn.iceGolem')
  }

  /** Since when a guard room's machine has stood outside it (-1: none). */
  private guardStrayFrom = -1
  private guardWaived = new WeakSet<Enemy>()

  private strandedClock = new StrandedClock()
  private strandedAt = 0

  /**
   * A machine that leapt (or was knocked) out of a held room over a shut door
   * can never come back in, and Flux can never reach it: a room that waits on
   * its death would stay shut for good. Once it has stood outside, with no
   * walk to Flux, for STRANDED_AFTER, it counts as down (quietly: no loot, no
   * XP) and the room's door goes on to open as if it had fallen.
   */
  private stepStranded(): void {
    if (this.time < this.strandedAt) return
    this.strandedAt = this.time + 0.5
    const held: Array<{ room: number }> = this.guardDoors.map(g => ({ room: g.room }))
    const gate = this.walk?.active ? this.walk.current : null
    if (gate) held.push({ room: gate.room })
    const p = this.player
    const here = roomAt(this.map, p.x, p.z)
    const strays = held.length ? strayGuards(this.map, this.enemies, held, here) : []
    const cut = strays.filter(e => !findPath(this.nav, e.x, e.z, p.x, p.z, 1400, 0, false))
    for (const e of this.strandedClock.update(this.time, cut)) {
      e.hp = 0
      e.state = 'dead'
      e.deathT = 10
      e.root.visible = false
      e.shadow.visible = false
      this.fx.riseRing(e.x, 0.1, e.z, PAL.glowCyan, 0.8, 18)
    }
  }

  private stepGuards(): void {
    // A held room never waits on a machine that left it (a flyer through the
    // doorway before it shut, a chaser down the corridor): once Flux has been
    // in the room STRAGGLE_AFTER with one outside, it is beamed back in view.
    const strays = strayGuards(this.map, this.enemies, this.guardDoors, roomAt(this.map, this.player.x, this.player.z))
    if (!strays.length) this.guardStrayFrom = -1
    else if (this.guardStrayFrom < 0) this.guardStrayFrom = this.time
    else if (this.time - this.guardStrayFrom >= STRAGGLE_AFTER) {
      this.guardStrayFrom = -1
      // No spot to beam it to: the room stops waiting on it.
      for (const e of strays) if (!this.recall(e, e.room)) this.guardWaived.add(e)
    }
    for (let n = this.guardDoors.length - 1; n >= 0; n--) {
      const g = this.guardDoors[n]!
      if (this.enemies.some(e => e.room === g.room && (!g.kind || e.kind === g.kind) && e.state !== 'dead' && (!e.offstage || e.ambush || e.awaitDrop || e.gate) && !this.guardWaived.has(e))) continue
      // Spawned and all down (a room still waiting on its spawns has none).
      if (!this.enemies.some(e => e.room === g.room)) continue
      this.guardDoors.splice(n, 1)
      this.releaseDoor(g.door)
      this.say('guardDown')
    }
  }

  // ─── Machines fall apart (#105) ─────────────────────────────────────────

  /** `e` breaks into the parts of its own model, here and now (once). */
  private shatterEnemy(e: Enemy, power = 1): void {
    if (e.shattered || !e.root) return
    e.root.scale.setScalar(e.elite ? 1.18 : 1)
    if (!this.fallApart(e.root, e.boss ? 12 : 5, power)) return
    e.shattered = true
    e.root.visible = false
  }

  /** A model breaks into its parts where it stands (false: no scene to do it in). */
  private fallApart(model: Object3D, blocks: number, power: number): boolean {
    if (!this.shatter) {
      if (!this.scene || !this.nav) return false
      this.shatter = new Shatter(this.scene, {
        floorAt: (x, z, y) => floorAt(this.nav, x, z, y),
        solidAt: (x, z) => isSolidAt(this.nav, x, z)
      })
    }
    this.shatter.burst(model, [], blocks, { x: this.player.x, z: this.player.z }, power)
    return true
  }

  /** Per step: the pieces; a boss falls apart once its death throes end. */
  private stepShatter(dt: number): void {
    for (const e of this.enemies) {
      if (e.boss && e.state === 'dead' && !e.shattered && e.deathT >= 1.55) this.shatterEnemy(e, 1.5)
      else if (e.challenge && e.state === 'dead' && !e.shattered && e.deathT >= MINI_SHATTER_AT) this.shatterEnemy(e, 1.3)
    }
    this.shatter?.update(dt)
  }

  // ─── Lava (#279: a moving surface, embers rising off it) ────────────────

  private setupLava(): void {
    const t = this.map.terrain
    if (!t?.pitKind?.some(k => k === 'lava')) return
    const cells: Array<[number, number, number]> = []
    const w = this.map.w
    for (let k = 0; k < t.pit.length; k++) {
      if (!t.pit[k]) continue
      const room = this.map.room[k]!
      if (pitKindOf(t, room) !== 'lava') continue
      const i = k % w
      const j = (k - i) / w
      cells.push([cellCenter(i), (t.pitBottom[room] ?? 0) + 0.36, cellCenter(j)])
    }
    if (cells.length) this.lavaCells = cells
  }

  /** Per frame: the surface flows; embers drift up off cells near Flux. */
  private stepLava(): void {
    const cells = this.lavaCells
    if (!cells) return
    tickLava(this.time)
    const p = this.player
    for (let n = 0; n < 3; n++) {
      const c = cells[(Math.random() * cells.length) | 0]!
      if (Math.abs(c[0] - p.x) > 18 || Math.abs(c[2] - p.z) > 18) continue
      this.fx.emit({
        x: c[0] + (Math.random() - 0.5) * CELL, y: c[1] + 0.1, z: c[2] + (Math.random() - 0.5) * CELL,
        vy: 1.2 + Math.random() * 1.6, color: Math.random() < 0.6 ? '#ffb13c' : '#ff5a2a', size: 0.22, sizeEnd: 0.02, life: 1.4
      })
    }
  }

  // ─── The weapon lesson behind the boss (`map.exit`, #D26) ──────────────

  /** Build time: the room's door stays shut until the boss is down; its
   *  pedestal stands dark at the far end. A story stage only: a replay of a
   *  Master from the labyrinth has no such room. */
  private setupExitRoom(): void {
    const ex = this.map.exit
    if (!ex || this.setup.quest?.kind !== 'story') return
    this.holdDoor(ex.door)
    const pad = buildTeleporter(this.theme)
    const [px, pz] = [cellCenter(ex.pad[0]), cellCenter(ex.pad[1])]
    pad.root.position.set(px, this.padFloor(px, pz), pz)
    this.propParent(pad.root.position.x, pad.root.position.z).add(pad.root)
    this.exitPad = pad
  }

  /**
   * The boss is down: its weapon is copied and equipped at once, its arm
   * hangs in front of Flux as a hologram for a few seconds, and the door to
   * the lesson room opens. A weapon learned on an earlier run lights the
   * pedestal straight away.
   */
  private onBossDownWeapon(e: Enemy): void {
    const ex = this.map?.exit
    const w = Object.values(WEAPONS).find(d => d.from === e.bossId)
    if (!ex || !w || !this.exitPad || this.exitWeapon) return
    this.exitWeapon = w.id
    copyBossWeapon(w.id)
    saveProfile()
    this.vm.setColors(heroColors())
    const p = this.player
    const fx = -Math.sin(p.yaw)
    const fz = -Math.cos(p.yaw)
    this.armHolo?.dispose()
    this.armHolo = new ArmHologram(heroColors(), w.color)
    this.armHolo.place(this.scene, p.x + fx * 1.7, p.y + EYE_H - 0.1, p.z + fz * 1.7, p.yaw)
    sfx('loot')
    this.releaseDoor(ex.door)
    // Learned on an earlier run: no lesson, so neither hologram nor drones.
    if (profile.tips[`train:weapon:${w.id}`]) { this.lightExit(); return }
    // The weapon's hologram in the lesson room, playing away from the door.
    const r = this.map.rooms[ex.room]!
    const d = this.doors[ex.door]!
    const cx = (r.x0 + r.w / 2) * CELL
    const cz = (r.z0 + r.h / 2) * CELL
    const l = Math.hypot(cx - d.x, cz - d.z) || 1
    const ux = (cx - d.x) / l
    const uz = (cz - d.z) / l
    this.addHolo('weapon', ex.room, cx - uz * 2.4 + ux * 0.5, cz + ux * 2.4 + uz * 0.5, Math.atan2(-uz, ux), w.color, w.id)
  }

  /** Why B does not beam out now (`sim/beamGate.ts`), or null when it does. */
  beamRefused(): ReturnType<typeof beamRefusal> {
    return beamRefusal({
      objectiveDone: this.objects.objective.done,
      finale: this.finale?.state ?? null,
      weaponOwed: this.weaponOwed ? this.exitWeapon ?? '' : '',
      // A real fight (a machine near, in sight, or trading hits), not any awake
      // machine within 22 m: on Blaze's floors one behind a wall or a storey
      // off held B back while the pad still beamed (playtest 2026-12-14).
      combat: hud.combat && this.fighting
    })
  }

  /** The boss is down and its weapon still to learn in the room behind the
   *  arena: no beam-out (B, the button, the pedestal) until it is (#110). */
  get weaponOwed(): boolean {
    return !!this.exitWeapon && !this.exitLit && !!this.exitPad
  }

  /** Where the chevrons lead after the boss: into the lesson room while its
   *  weapon is owed, then onto the lit pedestal. Null otherwise. */
  private exitGoal(): { x: number; z: number; kind: 'objective' } | null {
    const ex = this.map?.exit
    const pad = this.exitPad
    if (!ex || !pad || !this.exitWeapon) return null
    const a = this.exitAim
    if (this.exitLit) {
      a.x = pad.root.position.x
      a.z = pad.root.position.z
      return a
    }
    if (roomAt(this.map, this.player.x, this.player.z) === ex.room) return null
    const d = this.map.doors[ex.door]!
    const di = d.axis === 'x' ? d.dir : 0
    const dj = d.axis === 'z' ? d.dir : 0
    a.x = cellCenter(d.i + di * 2)
    a.z = cellCenter(d.j + dj * 2)
    return a
  }

  /** The room a weapon lesson runs in now, or -1. */
  private weaponRoomNow(): number {
    if (this.exitStarted && !this.exitLit && this.map.exit) return this.map.exit.room
    return -1
  }

  /** The lesson is done (or was learned before): the pedestal lights up. */
  private lightExit(): void {
    if (this.exitLit || !this.exitPad) return
    const owed = this.weaponOwed
    this.exitLit = true
    // Learned, or given up on: its hologram goes either way.
    this.learnedHere.add('weapon')
    // The weapon lesson passed (Event-Analysis 2.8.3): its seconds from the boss's fall.
    if (owed) playtest.weaponLessonDone(this.time - (this.bossFellAt >= 0 ? this.bossFellAt : this.weaponRoomAt >= 0 ? this.weaponRoomAt : this.time))
    // The weapon learned: now the objective is done (it waited, #110).
    if (owed && this.objects.objective.done) this.onObjectiveDone()
    const at = this.exitPad.root.position
    this.fx.riseRing(at.x, at.y + 0.2, at.z, PAL.glowCyan, 1.3, 26)
    this.sfx('beamIn', at.x, at.z)
  }

  /** Per step: the arm hologram's time; in the room, the lesson (blue
   *  drones that never fire, energy kept topped up); then the pedestal. */
  private stepExitRoom(playing: boolean, dt: number): void {
    if (this.armHolo && !this.armHolo.update(dt)) {
      this.armHolo.dispose()
      this.armHolo = null
    }
    const ex = this.map.exit
    const pad = this.exitPad
    if (!ex || !pad) return
    const p = this.player
    const at = pad.root.position
    const dist = Math.hypot(p.x - at.x, p.z - at.z)
    // Lit, the column shines from afar; standing in it, it is no wall of
    // light over the whole view (it lights fully again for the exit).
    pad.setBeamView(dist, this.exitLit && (dist > PAD_R || hud.phase === 'beamOut'), dt)
    pad.ring.rotation.y += dt * 0.6
    const id = this.exitWeapon
    if (!id || !playing) return
    const tr = this.training
    // In: the door shuts behind him (the way on is the pedestal).
    if (!this.exitShut && roomAt(this.map, p.x, p.z) === ex.room) {
      const d = this.doors[ex.door]
      if (d && Math.hypot(p.x - d.x, p.z - d.z) > CELL * 1.6) {
        this.exitShut = true
        this.shutDoor(ex.door)
      }
    }
    if (!this.exitStarted && roomAt(this.map, p.x, p.z) === ex.room) {
      this.exitStarted = true
      this.weaponRoomAt = this.time
      if (!this.exitLit) {
        if (this.lessons.teachWeapon(ex.room, id)) tr.enter('weapon', this.time)
        else this.lightExit()
      }
    }
    if (this.exitStarted && !this.exitLit) {
      // Out of the room the lesson's frame goes; back in, it comes back.
      const inRoom = roomAt(this.map, p.x, p.z) === ex.room
      if (tr.id !== 'weapon' && inRoom) tr.enter('weapon', this.time)
      else if (tr.id === 'weapon' && !inRoom) tr.leave()
      const d = this.lessons.weaponDronesAt
      this.trainSpot = d ? { x: d.x, y: d.y, z: d.z } : null
      // The beam-out room never locks for good: a lesson with nothing to
      // shoot for EXIT_STALL (no row fits, its drones gone) lights the
      // pedestal anyway.
      this.exitIdleFrom = d ? -1 : this.exitIdleFrom < 0 ? this.time : this.exitIdleFrom
      if (exitStalled(this.exitIdleFrom, this.time)) {
        this.exitIdleFrom = -1
        tr.leave()
        this.lightExit()
      }
      this.combat.we = Math.max(this.combat.we, Math.min(this.combat.maxWe, this.weaponCost(id) * 2))
      if (this.lessons.weaponLearned === id) {
        markTip(`train:weapon:${id}`)
        this.trainDone('weapon')
        tr.leave()
        this.lightExit()
      } else if (this.lessons.weaponPassed) {
        // Two waves shot down with the buster: the way on opens, and the
        // lesson is not asked for again (the coach still hints at the weapon).
        markTip(`train:weapon:${id}`)
        tr.leave()
        this.lightExit()
      }
    }
    // Onto the lit pedestal: the quadcopter, as B does. A lit pedestal is
    // the way out, whatever still flies or stands about: it always takes him.
    if (this.exitLit && dist < PAD_R && p.ground && hud.phase === 'play') this.beamOut()
  }

  /** Wall a door's corridor off from its room: a wall like the ones beside
   *  it across the corridor's mouth (in the room's own group, so it is drawn
   *  whenever the room is), solid to Flux and to shots. */
  private hideDoor(id: number): void {
    const d = this.doors[id]
    const spec = this.map.doors.find(x => x.id === id)
    if (!d || !spec) return
    const at = corridorMouth(this.map, spec)
    // As tall as the room's own walls (a stage's stand over its highest floor).
    const tall = (this.climb?.t.wallTop[d.from] ?? d.y + WALL_H) - d.y
    const mesh = buildWallPlug(this.theme, at.axis, at.n, tall)
    mesh.position.set(at.x, d.y, at.z)
    ;(this.level.rooms[d.from] ?? this.scene).add(mesh)
    const half = CELL / 2
    const thin = 0.22
    const slab: Slab = at.axis === 'x'
      ? { minX: at.x - thin, maxX: at.x + thin, minZ: at.z - half, maxZ: at.z + half, active: true }
      : { minX: at.x - half, maxX: at.x + half, minZ: at.z - thin, maxZ: at.z + thin, active: true }
    this.nav.slabs.push(slab)
    this.falseWalls.set(id, { mesh, slab, t: -1, x: at.x, y: d.y, z: at.z, tall })
  }

  /** A released false wall sinks into the floor (dust, a rumble); once down
   *  the way is free and the door at the corridor's end opens. */
  private updateFalseWalls(dt: number): void {
    for (const [id, fw] of this.falseWalls) {
      if (fw.t < 0) continue
      fw.t += dt
      const k = Math.min(1, fw.t / FALSE_WALL_SINK)
      fw.mesh.position.y = fw.y - k * (fw.tall + 0.5) + Math.sin(fw.t * 50) * 0.03 * (1 - k)
      if (Math.random() < 0.5) this.fx.emit({ x: fw.x + (Math.random() - 0.5) * 0.8, y: fw.y + 0.2, z: fw.z + (Math.random() - 0.5) * 0.8, vy: 1.2, color: '#b8ad98', size: 0.7, sizeEnd: 1.3, life: 0.6 })
      if (k < 1) continue
      fw.mesh.removeFromParent()
      fw.slab.active = false
      this.falseWalls.delete(id)
      const d = this.doors[id]
      if (!d) continue
      d.locked = false
      d.opening = true
      this.nav.pathBlock[d.cellJ * this.map.w + d.cellI] = 1
      d.mesh.lampMat.color.set(PAL.glowYellow)
      this.fx.riseRing(d.x, 0.15, d.z, PAL.glowYellow, 1.1, 22)
    }
  }

  /** Glowing floor arrows at the gap's take-off and landing (its `leap`
   *  link): where to walk off, where he comes down. */
  private buildGapArrows(): void {
    const walk = this.walk
    const t = this.map.terrain
    if (!walk || !t?.links || !this.lessonSpots.has('gap')) return
    const g = walk.plan.gates.find(x => x.steps.includes('gap' as never))
    if (!g) return
    const link = t.links.find(l => l.kind === 'leap' && this.map.room[l.from[1] * this.map.w + l.from[0]] === g.room)
    if (!link) return
    const shape = new Shape()
    shape.moveTo(0, 0.7)
    shape.lineTo(0.55, 0.05)
    shape.lineTo(0.2, 0.05)
    shape.lineTo(0.2, -0.6)
    shape.lineTo(-0.2, -0.6)
    shape.lineTo(-0.2, 0.05)
    shape.lineTo(-0.55, 0.05)
    shape.closePath()
    const geo = new ShapeGeometry(shape).rotateX(-Math.PI / 2)
    const fx = cellCenter(link.from[0])
    const fz = cellCenter(link.from[1])
    const tx = cellCenter(link.to[0])
    const tz = cellCenter(link.to[1])
    const yaw = Math.atan2(-(tx - fx), -(tz - fz))
    this.gapLink = { fx, fz, tx, tz, yaw }
    for (const [x, z, col] of [[fx, fz, '#ffd84a'], [tx, tz, '#7fffc8']] as const) {
      const mat = new MeshBasicMaterial({ color: new Color(col), transparent: true, opacity: 0.8, blending: AdditiveBlending, depthWrite: false, toneMapped: false })
      const m = new Mesh(geo, mat)
      m.position.set(x, floorAt(this.nav, x, z) + 0.05, z)
      m.rotation.y = yaw
      m.renderOrder = 3
      this.propParent(x, z).add(m)
      this.gapArrows.push(m)
    }
  }

  /**
   * Per step: the lesson room Flux is in runs its beats (`sim/training.ts`),
   * with the subject its arrow marks; leaving it takes the vignette away. The
   * gel lesson (a corridor) runs from its trap to its end. The holograms and
   * the arrows follow (`stepHolograms`).
   */
  private stepTraining(playing: boolean, dt: number): void {
    this.trainSpot = null
    this.stepTrainingBeats(playing, dt)
    // Checked here, in every room and lesson: a slide in time ends the lesson,
    // and the beats that took the lightbox down again never ran after it
    // (owner, 2026-12-25: it stayed up for good).
    if (hud.slideCue && (this.training.done.has('slide') || this.slideCue?.state !== 'act')) this.endSlideCue()
    this.stepExitRoom(playing, dt)
    if (playing) this.stepHolograms(dt)
    this.stepBlockRoom(dt)
    this.stepLessonScreens(dt)
  }

  /**
   * The charged shot, for who has not found it by himself (owner, 2026-12-28):
   * a few seconds among the training drones without one, and later a few
   * seconds into a fight, Atlas says how. Never once he has let one go.
   */
  private stepChargeHint(playing: boolean, dt: number): void {
    if (!this.setup.tutorial || !this.map.walkSteps || this.charged || !playing || this.chargeHints >= CHARGE_HINTS) return
    // (Before the belt hall's lamp the word is the lamp's, `hint.scrapyard.belts`)
    if (this.training.done.has('charge') || this.beltLamp) return
    const here = roomAt(this.map, this.player.x, this.player.z)
    const drones = this.lessons.droneAt
    const among = !!drones && roomAt(this.map, drones.x, drones.z) === here
    // (Not into the red hero's duel, nor the boss fight: they have lines of their own)
    const fight = hud.combat && here > 0 && !this.duelOn(here) && !this.bossStarted
    if (!among && !fight) return
    this.chargeHintT += dt
    if (this.chargeHintT < (this.chargeHints ? CHARGE_HINT_AGAIN : CHARGE_HINT_AFTER)) return
    this.chargeHintT = 0
    this.chargeHints++
    this.say('help.chargeMiss')
  }

  private stepTrainingBeats(playing: boolean, dt: number): void {
    this.stepChargeHint(playing, dt)
    const walk = this.walk
    const tr = this.training
    const p = this.player
    // The gap arrows breathe until the gap has been crossed.
    const gapOpen = !tr.done.has('gap')
    for (const a of this.gapArrows) {
      a.visible = gapOpen
      ;(a.material as MeshBasicMaterial).opacity = 0.45 + 0.4 * Math.sin(this.time * 4)
    }
    if (tr.id === 'gel') {
      this.gelHoloOn = true
      if (this.lessons.gelEnded) {
        // Learned here and now: a free Repair Gel for the road (#130), the
        // one the lesson just spent back in the pack before the boss.
        if (!tr.done.has('gel')) this.giftGel()
        this.trainDone('gel')
        tr.leave()
      }
      return
    }
    if (!walk?.active || !playing) return
    const g = walk.current
    const here = roomAt(this.map, p.x, p.z)
    let id: TrainId | null = null
    // The slide lesson starts with its Stomper's pounce, which may catch Flux
    // still out in the corridor.
    const pouncing = !!g && g.steps.includes('slide') && this.stepSlidePounce(g.room, here === g.room)
    if (g && g.steps.includes('slide')) this.stepSlideShieldCap(dt)
    if (g && (here === g.room || pouncing)) {
      for (const st of g.steps) {
        const t = TRAIN_OF[st]
        // (The charged shot is not taught in a built tutorial: `stepChargeHint`)
        if (t && !(t === 'charge' && this.map.walkSteps)) { id = t; break }
      }
    }
    if (!id) {
      // Out of the slide room: its missed-leap cue waits for him there.
      if (this.slideMissed && !this.slideCue) hud.slideCue = false
      // A weapon lesson runs in its own room (the beam-in room, the room
      // behind the boss); out of it, its label and vignette go too.
      if (tr.id && (tr.id !== 'weapon' || here !== this.weaponRoomNow())) tr.leave()
      return
    }
    // The charge lesson waits for a first step toward its drones (or a shot
    // at one): Flux has his bearings before time stops for the card.
    if (id === 'charge' && tr.id !== id && !this.chargeLessonDue()) return
    if (tr.id !== id) tr.enter(id, this.time)
    // The subject, fresh every step (a machine walks).
    if (id === 'charge') {
      const a = this.lessons.targetAt
      this.trainSpot = a ? { x: a.x, y: a.y, z: a.z } : null
      if (!this.lessons.droneUp) this.trainDone('charge')
    } else if (id === 'block' || id === 'slide') {
      const e = walk.teacher()
      if (e && e.state !== 'dead') {
        this.trainSpot = { x: e.x, y: e.y + (e.floor ?? 0) + e.def.aimY + e.def.hitR, z: e.z }
        if (id === 'slide') this.stepSlideCue(e)
      }
      if (id === 'slide') this.stepSlideMiss(!!e && e.state !== 'dead')
      // The block room's door rule met without a shot ever blocked: the
      // lesson ticks off with the door.
      if (id === 'block' && !tr.done.has('block') && walk.blockMet) this.trainDone('block')
    }
  }

  /**
   * Build time: a hologram in every lesson room of the walkthrough, one on
   * the gap's leap (walking the very path the player must take), one by the
   * gel plate. Each plays side-on to the way the player comes in.
   */
  private buildHolograms(): void {
    const walk = this.walk
    if (!walk) return
    const t = this.map.terrain
    for (const g of walk.plan.gates) {
      for (const st of g.steps) {
        const id = HOLO_OF[st]
        if (!id || (id === 'charge' && this.map.walkSteps)) continue
        const r = this.map.rooms[g.room]!
        let x = (r.x0 + r.w / 2) * CELL
        let z = (r.z0 + r.h / 2) * CELL
        let yaw: number
        if (id === 'gap') {
          const link = t?.links?.find(l => l.kind === 'leap' && this.map.room[l.from[1] * this.map.w + l.from[0]] === g.room)
          if (!link) continue
          const fx = cellCenter(link.from[0])
          const fz = cellCenter(link.from[1])
          const tx = cellCenter(link.to[0])
          const tz = cellCenter(link.to[1])
          x = (fx + tx) / 2
          z = (fz + tz) / 2
          yaw = Math.atan2(-(tz - fz), tx - fx)
        } else {
          const at = (id === 'charge' ? this.chargeHoloSpot() : null) ?? roomHoloSpot(this.map, walk.plan, g.room)
          if (!at) continue
          x = at.x
          z = at.z
          yaw = at.yaw
        }
        this.addHolo(id, g.room, x, z, yaw)
      }
    }
    // No hologram in the gel corridor (2026-12-14): one key press, shown by
    // the lesson's own glyph on the gel button; the hologram over-explained it.
  }

  /**
   * The charge lesson's hologram, in the same view as the drones it teaches
   * (playtest 2026-10-07: off to the side, players had to turn to find it):
   * straight ahead of the pad, between it and the drones, playing side-on
   * across the view so the drones stand behind it — its charged shot flies
   * right in front of them.
   */
  private chargeHoloSpot(): HoloSpot | null {
    const a = this.lessons.droneAt
    if (!a) return null
    const s = this.map.chargeAt ?? this.map.start
    const fx = -Math.sin(s.yaw)
    const fz = -Math.cos(s.yaw)
    const ahead = (a.x - s.x) * fx + (a.z - s.z) * fz
    const d = Math.max(CHARGE_HOLO_MIN, ahead - CHARGE_HOLO_BEFORE)
    // Its line runs left to right across the view: Flux on the left (the
    // hologram's middle is 0.2 m right of its line's), shooting right.
    const rx = -fz
    const rz = fx
    return { x: s.x + fx * d - rx * 0.2, z: s.z + fz * d - rz * 0.2, yaw: Math.atan2(-rz, rx) }
  }

  /**
   * The tutorial's optional Perfect Block room (Event-Analysis 2.1.3): the
   * wall screen by its door in the Shield hall (the move on a loop, "Perfect
   * block" under it), and the block hologram inside, by the Trooper it is
   * tried on.
   */
  private buildBlockRoom(): void {
    const br = this.map.blockRoom
    if (!br) return
    const sc = new BlockScreen(br.screen.off)
    sc.place(this.scene, br.screen.x, Math.max(0, floorAt(this.nav, br.screen.x, br.screen.z - 1)) + br.screen.y, br.screen.z, br.screen.yaw)
    this.blockScreen = sc
    // The room it hangs in: a metre out from the panel, the way it faces.
    this.blockScreenRoom = roomAt(this.map, br.screen.x + Math.sin(br.screen.yaw), br.screen.z + Math.cos(br.screen.yaw))
    this.addHolo('block', br.room, br.holo.x, br.holo.z, br.holo.yaw)
  }

  /** (Owner, 2026-12-15) The Perfect Block screen's family in the other
   *  lesson rooms (`fx/lessonScreen.ts`): the charged shot, the slide dodge,
   *  the wall-kick climb and the copied weapon (in the boss's own colour). */
  private buildLessonScreens(): void {
    const color = Object.values(WEAPONS).find(d => d.from === this.boss?.bossId)?.color
    for (const s of this.map.lessonScreens ?? []) {
      const sc = new LessonScreen(s.kind, s.off, color)
      // The floor under the panel, a metre out from the wall it hangs on.
      const fx = s.x + Math.sin(s.yaw)
      const fz = s.z + Math.cos(s.yaw)
      sc.place(this.scene, s.x, Math.max(0, floorAt(this.nav, fx, fz)) + s.y, s.z, s.yaw)
      this.lessonScreens.push({ sc, room: s.room })
    }
  }

  /** Per step: each plays only while Flux is in its room AND has it on
   *  screen (2.6.4 playtests, all devices); otherwise its loop holds still
   *  with no repaint or upload, and leaving the room frees a weak device's
   *  cached frames. (`?perf=screens-legacy`: in its room or within 14 m.) */
  private stepLessonScreens(dt: number): void {
    if (!this.lessonScreens.length) return
    const p = this.player
    const here = roomAt(this.map, p.x, p.z)
    const device = hud.device === 'touch' ? 'touch' : 'mouse'
    for (const { sc, room } of this.lessonScreens) {
      const inRoom = here === room || (SCREENS_ALWAYS && Math.hypot(p.x - sc.root.position.x, p.z - sc.root.position.z) < 14)
      if (!inRoom) sc.release()
      // (Not drawn behind walls either: its frame was, up to three draws a picture)
      sc.root.visible = SCREENS_ALWAYS || this.roomVis[room] !== ROOM_HIDDEN
      sc.update(dt, inRoom && this.screenInView(sc.root), device)
    }
  }

  /** Per step: the screen plays while Flux is in the hall or the room; the
   *  door's beacons breathe cyan. */
  private stepBlockRoom(dt: number): void {
    const br = this.map.blockRoom
    const sc = this.blockScreen
    if (!br || !sc) return
    const d = this.map.doors[br.door]
    const here = roomAt(this.map, this.player.x, this.player.z)
    const near = !!d && (here === d.from || here === d.to || Math.hypot(this.player.x - sc.root.position.x, this.player.z - sc.root.position.z) < 14)
    // The screen itself plays only from its own room, on screen (2.6.4).
    const inRoom = SCREENS_ALWAYS ? near : here === this.blockScreenRoom
    if (!inRoom) sc.release()
    sc.root.visible = SCREENS_ALWAYS || this.blockScreenRoom < 0 || this.roomVis[this.blockScreenRoom] !== ROOM_HIDDEN
    sc.update(dt, inRoom && this.screenInView(sc.root), hud.device === 'touch' ? 'touch' : 'mouse')
    const beacon = d ? this.doors.find(x => x.id === d.id)?.mesh.beacon : undefined
    if (beacon && near) beacon.color.setRGB(0.5, 0.96, 1).multiplyScalar(0.55 + 0.45 * Math.sin(this.time * 4) ** 2)
  }

  /** The step before had nothing to show either. */
  private holoQuiet = false

  private addHolo(id: HoloId, room: number, x: number, z: number, yaw: number, weaponColor?: string, weapon?: WeaponId): void {
    const holo = leanOn('holos') ? new HoloClock(id) : new LessonHologram(id, { weaponColor, weapon, theme: this.theme })
    if (holo instanceof LessonHologram) holo.place(this.scene, x, Math.max(0, floorAt(this.nav, x, z)), z, yaw)
    this.holos.push({ holo, room, x, z })
  }

  /** Per step: each hologram up while Flux is in its room, until its move is
   *  done (`holoRetired`), its input pinned over it on the HUD; the yellow
   *  arrows over what the lessons want hit (#D31). */
  private stepHolograms(dt: number): void {
    // Nothing taught here (every level after the tutorial, but for a copied
    // weapon's room and a belt hall's lamp): nothing to ask.
    const quiet = !this.holos.length && !this.trainSpot && !this.walk?.active && !this.map.terrain?.belts
    if (quiet && this.holoQuiet) return
    this.holoQuiet = quiet
    const p = this.player
    const here = roomAt(this.map, p.x, p.z)
    let glyph: LessonHologram | HoloClock | null = null
    const done = this.holoDone
    done.crateBroken = this.lessons.crateBroken
    done.chestOpen = !!this.walk?.chestOpened
    // (Its Trooper down: nothing left there to try the perfect block on)
    const br = this.map.blockRoom
    if (br && !done.perfect && here === br.room && !this.enemies.some(e => e.room === br.room && e.state !== 'dead')) done.perfect = true
    for (const h of this.holos) {
      const near = h.room >= 0 ? here === h.room : this.gelHoloOn && Math.hypot(p.x - h.x, p.z - h.z) < GEL_HOLO_NEAR
      // (None stands in the round hall's duel: the crate lesson comes after it)
      const show = near && !holoRetired(h.holo.id, done) && !this.walk?.taught(h.room) && !this.duelOn(h.room)
      h.holo.update(dt, show, p)
      if (show && !glyph) glyph = h.holo
    }
    const g = glyph?.glyph()
    hud.holoAct = g?.act ?? ''
    hud.holoDown = !!g?.down
    // (Nothing stands under the pinned key where there are no holograms)
    if (glyph instanceof LessonHologram && g?.act) {
      glyph.headAt(_holoAt)
      this.project(_holoAt.x, _holoAt.y, _holoAt.z, _holoPt)
      hudLive.holoX = _holoPt.x
      hudLive.holoY = _holoPt.y
      hudLive.holoOn = _holoPt.visible
    } else hudLive.holoOn = false
    // The arrows: the lesson's subject, and the crate lesson's crate.
    let n = 0
    const at = this.trainSpot
    const tr = this.training
    if (at && tr.id && tr.phase !== 'done') {
      const top = tr.id === 'charge' || tr.id === 'weapon' ? at.y + 0.7 : at.y
      this.arrow(n++).update(dt, true, at.x, top, at.z)
    }
    const crate = this.walk?.current?.steps.includes('crate') ? this.lessons.crateAt : null
    if (crate) this.arrow(n++).update(dt, true, crate.x, Math.max(0, floorAt(this.nav, crate.x, crate.z)) + 1.5, crate.z)
    const lamp = this.beltLamp
    if (lamp) this.arrow(n++).update(dt, true, lamp.x, lamp.y + 1.1, lamp.z)
    for (let k = n; k < this.targetArrows.length; k++) this.targetArrows[k]!.update(dt, false, 0, 0, 0)
  }

  /** The belt hall's lamp while its belts run against Flux (`WalkHost.beltLamp`). */
  get beltLamp(): { x: number; y: number; z: number } | null {
    return this.map.terrain?.belts ? this.climb?.call() ?? null : null
  }

  private arrow(k: number): TargetArrow {
    let a = this.targetArrows[k]
    if (!a) {
      a = new TargetArrow()
      this.scene.add(a.root)
      this.targetArrows.push(a)
    }
    return a
  }

  /** The charge lesson's start: Flux is a step closer to the training drone
   *  than his pad is, or has shot at it. A lesson done already, or a drone
   *  popped from the pad, has nothing to wait for. */
  private chargeLessonDue(): boolean {
    const a = this.lessons.droneAt
    if (!a || this.training.done.has('charge') || this.lessons.droneShot) return true
    return steppedToward(a, this.map.chargeAt ?? this.map.start, this.player)
  }

  /** Does a slide tick the slide lesson off? In the tutorial, only one made
   *  in the lesson (`Training.counts`); anywhere else, any. */
  private slideCounts(): boolean {
    // In the lesson, only a slide under (or after) the Stomper's first leap
    // (#105 note: a slide made before any leap ticked it off unseen).
    // Any slide while the cue is up counts (playtest 2026-12-14: four slides
    // under the cue did not tick it).
    if (this.walk && this.training.id === 'slide' && !this.training.done.has('slide')) return hud.slideCue || !!this.slideCue || this.slideCueDone || this.slideMissed
    return !this.walk || this.training.counts('slide')
  }

  // ─── The challenge room (`sim/challenge.ts`) ───────────────────────────────

  /** The challenge room's mini-boss (`MapData.challenge`): the sector's
   *  (`miniBoss/registry.ts`), waiting offstage on its spot, as tough as a
   *  Core Master at this level would be for this player (the same
   *  `bossHpMul` / run scaling, New Game+ on top). Spawned after the cast,
   *  last in the list: a resume's enemy indices stay what they were. */
  private setupChallenge(ng: number): void {
    hud.bossStyle = ''
    hud.titleStyle = ''
    for (const gate of this.enemies.filter(e => e.gate)) {
      dressMiniBoss(this, gate)
      this.system.readyShots(gate)
      this.gateBosses.push(new GateBoss({
        map: this.map, player: this.player,
        sfx: (n, sx, sz) => this.sfx(n, sx, sz),
        music: (fight) => setMusicTrack(fight ? 'boss' : this.setup.sector),
        begun: (e) => { if (e.challenge?.spec.id === 'mirrorShade') this.say('fortress.mirror') }
      }, gate))
    }
    const ch = this.map.challenge
    if (!ch) return
    const room = this.map.rooms[ch.room]
    if (!room) return
    const setup = this.setup
    const x = cellCenter(ch.at[0])
    const z = cellCenter(ch.at[1])
    const spec = miniBossFor(setup.sector)
    if (!spec) return
    const e = createMiniBoss(spec, setup.enemyLevel, x, z, room)
    this.system.readyShots(e)
    const mul = Math.max(bossHpMul(this.stats, setup.enemyLevel), this.runMul?.hp ?? 1) * (ng > 0 ? ngHpMul(ng) : 1)
    e.maxHp = Math.round(e.maxHp * mul)
    e.hp = e.maxHp
    if (this.runMul) e.dmg = Math.round(e.dmg * this.runMul.dmg)
    if (this.map.terrain) e.floor = floorAt(this.nav, x, z)
    e.yaw = Math.atan2(cellCenter(this.map.doors[ch.door]!.i) - x, cellCenter(this.map.doors[ch.door]!.j) - z)
    this.enemies.push(e)
    this.stage(e)
    dressMiniBoss(this, e)
    const self = this
    this.challenge = new ChallengeRun({
      get map() { return self.map },
      get player() { return self.player },
      shutDoor: (id) => self.shutDoor(id),
      releaseDoor: (id) => self.releaseDoor(id),
      say: (l) => self.say(l),
      sfx: (n, sx, sz) => self.sfx(n, sx, sz),
      music: (fight) => setMusicTrack(fight ? 'boss' : setup.sector),
      reward: (r, rx, rz) => self.challengeReward(r, rx, rz)
    }, e, {
      level: setup.enemyLevel,
      masters: mastersBeaten(profile.world.bosses, profile.world.ngPlus),
      boltMul: this.stats.boltMul,
      rng: Math.random
    }, this.doors.find(d => d.id === ch.door)?.mesh.beacon ?? null, !!setup.snapshot?.prize)
  }

  /** The Crimson's fight in this level, if it has one: the Fortress's Twin hall
   *  (the Wake-Up Call's duel: `setupDuel`). The Steel Hound's room is Flux's
   *  alone, a real challenge (owner, 2026-12-29). */
  private setupCrimson(): void {
    const twins = this.enemies.filter(e => e.kind === 'echo')
    if (twins.length === 2 && twins[0]!.room === twins[1]!.room) this.callCrimson('twins', twins, twins[0]!.room)
  }

  /** The Wake-Up Call's round hall (#236): the red hero against a Steel Hound, on as
   *  Flux looks in. His hits on it count half, it holds no door, and it pays
   *  like a small machine; the room's Hardhat waits for the end of it. */
  private setupDuel(): void {
    const at = this.map.round?.[0]
    const room = at && this.map.rooms[at.room]
    const spec = miniBossFor('blaze')
    // (Come back to it later: that fight is over)
    if (!room || !spec || !fightShowOn() || (this.walk?.passed ?? 0) > (this.walk?.plan.gates.findIndex(g => g.room === room.id) ?? 0)) return
    const e = createMiniBoss(spec, this.setup.enemyLevel, at.x + 1.5, at.z0, room)
    e.def = { ...e.def, xp: 24, bolts: [6, 10] }
    e.dmg = Math.round(e.dmg * DUEL_DMG)
    e.hp = e.maxHp = Math.round(e.maxHp * DUEL_HP)
    e.optional = true
    e.floor = floorAt(this.nav, e.x, e.z)
    e.yaw = Math.PI / 2
    this.system.readyShots(e)
    this.addEnemy(e)
    dressMiniBoss(this, e)
    for (const o of this.enemies) if (o.room === room.id && o !== e) o.hold = true
    this.callCrimson('show', [e], room.id)
  }

  /** The round hall's duel is still on (`WalkHost.duelOn`). */
  duelOn(room: number): boolean {
    return this.crimson?.kind === 'show' && this.crimson.room === room && !this.crimson.over
  }

  private callCrimson(kind: CrimsonFight, foes: Enemy[], room: number): void {
    const r = this.map.rooms[room]
    if (!r) return
    const self = this
    const host = new Proxy(this as unknown as import('./world').World, {
      get: (t, k) => {
        if (k === 'gear') return self.stats
        if (k === 'allyHit') return (e: Enemy, n: number, o: Parameters<CombatSystem['allyHit']>[2], kill: boolean) => self.system.allyHit(e, n, o, kill)
        const v = Reflect.get(t, k, t) as unknown
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v
      }
    }) as ConstructorParameters<typeof CrimsonRun>[0]
    this.crimson = new CrimsonRun(host, this.scene, kind, foes, r)
  }

  /** The challenge's prize where its mini-boss fell: a Repair Gel past the
   *  cap, a fountain of bolts (picked up into the mission's bolts), an item
   *  card (in the mission's items) and the toast with the bolts. */
  private challengeReward(r: ChallengeReward, x: number, z: number): void {
    const y = this.map.terrain ? floorAt(this.nav, x, z) : 0
    this.giftGel()
    const n = 8
    const each = Math.floor(r.bolts / n)
    for (let k = 0; k < n; k++) this.system.spawnPickup('bolt', k === n - 1 ? r.bolts - each * (n - 1) : each, x, y + 1.2, z)
    const seed = (this.map.seed ^ 0xc4a11e ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0
    const it = rollItem(seed, r.ilvl, { rarity: r.rarity })
    profile.inv.items.push(it)
    profile.inv.fresh.push(it.id)
    this.itemsFound.push(it)
    // The item comes out of a chest opening where the mini-boss fell, not out of thin air (#202).
    this.objects.prizeChest(x, y, z, r.rarity, this.player.x, this.player.z)
    sfx('chestOpen')
    pushHud({ t: 'loot', item: it })
    pushHud({ t: 'toast', key: 'challenge.cleared', params: { bolts: r.bolts }, color: '#ffd84a' })
    pushHud({ t: 'flash', color: '#ffd84a', strength: 0.3 })
    this.fx.riseRing(x, y + 0.1, z, '#ffd84a', 1.4, 28)
    sfx('objective')
    sfx('loot')
    this.dirty = true
  }

  /** A lesson done by the player's own hand: ticked off for good. */
  /** A Repair Gel given (the gel lesson's reward), past the cap if need be. */
  private giftGel(): void {
    profile.inv.tanks++
    pushHud({ t: 'toast', key: 'loot.tank', color: '#8dff7a' })
    sfx('tank')
    this.dirty = true
  }

  private trainDone(id: TrainId): void {
    if (!this.training.done.has(id)) markTip(`train:${id}`)
    this.learnedHere.add(id)
    // The charge lesson has taught shooting and charging: their glyphs retire.
    if (id === 'charge') {
      this.coach.master('fire')
      this.coach.master('charge')
    }
    this.training.complete(id)
  }

  /** A machine went down: maybe the kill-cam (`sim/killCam.ts`). */
  private maybeKillCam(e: Enemy): void {
    // Never on a sky shoot's drone: its round runs against the clock.
    if (e.boss || e.sky || hud.phase !== 'play' || this.freeze.active || this.exit.active) return
    const p = this.player
    let alertNear = false
    for (const o of this.enemies) {
      if (o === e || o.state === 'dead' || !o.awake || o.dormant) continue
      if (Math.hypot(o.x - p.x, o.z - p.z) < KILLCAM_ALERT_R) { alertNear = true; break }
    }
    let hazardNear = false
    for (const s of this.traps.traps) {
      if (s.stage !== 'spent' && Math.hypot(s.spot.x - p.x, s.spot.z - p.z) < KILLCAM_HAZARD_R) { hazardNear = true; break }
    }
    if (!hazardNear && this.climb?.hazardNear?.(p.x, p.z, KILLCAM_HAZARD_R)) hazardNear = true
    const ok = wantsKillCam({
      enabled: killCamsEnabled.value,
      tutorial: !!this.setup.tutorial,
      boss: false,
      mini: !!e.mini,
      kind: e.kind,
      seen: this.killCamSeen,
      sliding: this.combat.slideT > 0,
      airborne: !!this.climb && !p.ground,
      hazardNear,
      alertNear,
      busy: !!flow.modal || this.lessons.focus(p.x, p.z, p.yaw),
      roll: Math.random()
    })
    if (!ok) return
    this.killCamSeen.add(e.kind)
    this.killCamCount++
    // Flux turns to face his kill; the machine's middle is the subject.
    const yaw = Math.atan2(-(e.x - p.x), -(e.z - p.z))
    this.startFreeze({
      kind: 'kill', dur: KILLCAM_DUR, frame: 'shoulder', hyaw: yaw, skippable: true, fx: 'crumble',
      tx: e.x, ty: e.y + (e.floor ?? 0) + e.def.aimY, tz: e.z
    })
  }

  /** Down: the death camera drops, and the defeat modal opens once the GAME
   *  OVER banner has held (`DEFEAT_DELAY`). */
  private stepDead(dt: number, rawDt: number): void {
    this.deathT += dt
    if (this.atlasRescueT > 0) {
      const t0 = TUTORIAL_RESCUE - this.atlasRescueT
      this.atlasRescueT -= rawDt
      const t = TUTORIAL_RESCUE - this.atlasRescueT
      // The repair: a green ring up his body, the bar refilling.
      if (t0 < TUTORIAL_RESCUE_REPAIR && t >= TUTORIAL_RESCUE_REPAIR) {
        const p = this.player
        this.fx.riseRing(p.x, p.y + 0.1, p.z, '#8dff7a', 0.9, 20)
        pushHud({ t: 'flash', color: '#8dff7a', strength: 0.35 })
        sfx('tank')
      }
      if (this.atlasRescueT <= 0) {
        this.atlasRescueT = 0
        this.revive()
        this.dirty = true
      }
      return
    }
    if (this.respawnT > 0) {
      this.respawnT -= rawDt
      if (this.respawnT <= 0) flow.modal = 'defeat'
    }
  }

  /** One step of the beam-in (`sim/beamIn.ts`): the landing's beat, the skip,
   *  and the handover to play. */
  private stepBeamIn(dt: number, first: boolean): void {
    const p = this.player
    this.beamPrevT = this.phaseT - dt
    // Any press once it has begun: straight to play (the press still counts —
    // a thumb on the stick is already walking).
    if (first && this.input.anyPressed && this.phaseT >= BEAM_IN_SKIP_AFTER) this.phaseT = BEAM_IN_END
    if (!this.beamLanded && this.phaseT >= BEAM_IN_LAND) {
      this.beamLanded = true
      this.atlas?.event('landed')
      this.prefetchStoryScenes()
      if (this.phaseT < BEAM_IN_END) {
        sfx('deckLand')
        this.fx.sparks(p.x, p.y + 0.3, p.z, PAL.glowCyan, 10, 3, 0.16)
      }
      this.fx.riseRing(p.x, p.y + 0.2, p.z, PAL.glowCyan, 0.9, 20)
    }
    const o = beamInPose(this.phaseT, this.beamPose)
    if (hud.introCine !== o.cine) hud.introCine = o.cine
    const skip = this.phaseT >= BEAM_IN_SKIP_AFTER && this.phaseT < BEAM_IN_END
    if (hud.cineSkip !== skip) hud.cineSkip = skip
    if (this.phaseT >= BEAM_IN_END) {
      hud.phase = 'play'
      this.phaseT = 0
      playtest.missionLanded(this.time)
      armOutlineWatch()
      armBareWatch()
      this.startStoryBeat()
      // The tutorial's start room: the game fires the first charged shot
      // itself, at the side drone, before the player's turn.
      // (A tutorial with a charge room of its own plays it on the way in there.)
      if (this.setup.tutorial && !this.setup.snapshot && !this.map.chargeAt && this.lessons.demoTargetAt && !this.training.done.has('charge')) {
        this.chargeShow = new ChargeShow(showHoldFor(this.stats.chargeTimeMul, this.stats.perfectMul))
      }
      // The lab's rewarded gift pays out as he lands, where the fly-in is
      // seen. A resume already had its start (and its gift), so only a fresh
      // mission claims one; a mission quit mid-beam leaves it pending.
      if (!this.setup.snapshot && claimGiftTank()) {
        pushHud({ t: 'toast', key: 'loot.giftTank', color: '#8dff7a' })
        sfx('loot')
      }
      hud.introCine = false
      hud.cineSkip = false
      const v = this.exitView
      if (v) {
        v.heroRoot.visible = false
        v.heroShadow.visible = false
        v.heroRoot.scale.setScalar(1)
      }
    }
  }

  /** One step of the exit cutscene. A fresh press (after the first moments)
   *  skips to the lift-off; the beats themselves land in `exitEvent`. */
  private stepExit(dt: number, first: boolean): void {
    const run = this.exit
    if (!run.active) return
    run.update(dt, first && this.input.anyPressed)
    const o = run.sample(run.time, this.exitPose)
    // Flux's body goes where his model does: room culling, the fog's reach
    // and the listener follow him onto the deck.
    const p = this.player
    p.x = o.hx
    p.z = o.hz
    p.y = o.hy
    // The rotors: a pulsed hum (each pulse a one-shot, so a mute or an ad
    // silences it like any sound), louder as the drone nears the lens.
    this.humT -= dt
    if (this.humT <= 0) {
      this.humT = run.lifted ? 0.3 : 0.4
      const c = this.camera.position
      const d = Math.hypot(o.dx - c.x, o.dy - c.y, o.dz - c.z)
      sfx(run.lifted ? 'droneHumHi' : 'droneHum', 0, Math.max(0.2, Math.min(1, 1.35 - d / 14)))
    }
    const skip = run.skippable
    if (hud.cineSkip !== skip) hud.cineSkip = skip
  }

  /** The idle nudge (`IDLE_NUDGE`): whether the chevrons are forced on now. */
  private stepIdleNudge(dt: number, playing: boolean, goal: { kind: string; x: number; z: number } | null, path: readonly number[]): boolean {
    // No walk to lead along (none planned): nothing to nudge toward.
    if (!path.length) return false
    const p = this.player
    const here = roomAt(this.map, p.x, p.z)
    let near = false
    for (const e of this.enemies) {
      if (!e.awake || e.state === 'dead' || e.spyCam || e.sentry || e.fixture || e.sky || e.offstage) continue
      if (Math.hypot(e.x - p.x, e.z - p.z) < IDLE_BUSY_R) { near = true; break }
    }
    // Only in the walk's own rooms (the hidden way's rooms are his to roam).
    const idle = playing && here >= 0 && path.includes(here) && idleOnWalk(goal?.kind, this.fighting, near)
    const newRoom = here !== this.idleRoom
    this.idleRoom = here
    this.idleQuiet = quietAfter(this.idleQuiet, dt, !idle, newRoom)
    if (!idle || newRoom) this.nudging = false
    if (!this.nudging && this.idleQuiet >= idleNudgeAfter(path.indexOf(here)) && goal) {
      this.nudging = true
      // "They're next door!" has this moment already (`stepNextRoom`).
      if (this.walk?.objective?.() !== 'next') this.say('goOn')
      const y = this.map.terrain ? Math.max(-60, floorAt(this.nav, goal.x, goal.z)) : 0
      this.fx.riseRing(goal.x, y + 0.15, goal.z, PAL.glowYellow, 1.1, 14)
      playtest.nudge(path.indexOf(here))
    }
    return this.nudging
  }

  /**
   * The walkthrough's 'next' (what the step needs is in another room): the
   * way in pulses yellow every NEXT_PULSE s; after NEXT_SAY s of it Atlas says
   * "They're next door!"; on a touch screen the locator pins the way in, so it
   * rides the screen's edge while it is out of view (playtest 2026-12-14).
   * Returns that pin, or null.
   */
  private stepNextRoom(playing: boolean): { x: number; z: number } | null {
    const next = playing && this.walk?.objective?.() === 'next'
    if (!next) {
      this.nextSince = -1
      return null
    }
    if (this.nextSince < 0) {
      this.nextSince = this.time
      this.nextPulseAt = this.time + 0.6
    }
    const g = this.walk!.goal()
    if (!g) return null
    if (this.time >= this.nextPulseAt) {
      this.nextPulseAt = this.time + NEXT_PULSE
      const y = this.map.terrain ? Math.max(-60, floorAt(this.nav, g.x, g.z)) : 0
      this.fx.riseRing(g.x, y + 0.15, g.z, PAL.glowYellow, 1.1, 14)
    }
    if (this.time - this.nextSince >= NEXT_SAY) this.say('nextDoor')
    return this.input.device === 'touch' ? g : null
  }

  /**
   * The objective locator (`sim/locator.ts`). A boss map points at the arena
   * (the Core Master is offstage until its entrance, so the room IS where it
   * is) and measures the retire distance to the shutter; any other map points
   * where the floor trail leads. `trailGoal` is the trail's own answer this
   * step when it ran (undefined when it did not), so the objective scan is
   * not paid twice.
   */
  private updateLocator(
    dt: number, playing: boolean, trailGoal: { x: number; z: number } | null | undefined, pin: { x: number; z: number } | null = null
  ): void {
    const p = this.player
    const L = this.locatorPoint
    const li = this.locatorIn
    const door = this.bossRoom ? this.bossDoor() : null
    li.playing = playing
    li.quiet = !this.fighting && !hud.lesson && !this.walkthroughActive()
    li.boss = !!door
    li.finished = this.objects.objective.done || this.bossStarted || this.boss?.state === 'dead'
    if (door && this.bossRoom) {
      const [cx, cz] = roomCenter(this.bossRoom)
      L.x = cx
      L.z = cz
      // On a terrain map the arena's floor (y = 0 by design) is read, not
      // assumed: the triangle floats over the floor it points at.
      L.y = this.map?.terrain ? Math.max(-60, floorAt(this.nav, cx, cz)) + 2.4 : 2.4
      li.hasGoal = true
      li.dist = Math.hypot(door.x - p.x, door.z - p.z)
    } else if (trailGoal !== undefined) {
      // The trail runs exactly when the locator may (live play, quiet), so a
      // step without its answer is one where the triangle holds still anyway.
      li.hasGoal = !!trailGoal
      if (trailGoal) {
        L.x = trailGoal.x
        L.z = trailGoal.z
        L.y = this.map?.terrain ? Math.max(-60, floorAt(this.nav, trailGoal.x, trailGoal.z)) + 1.6 : 1.6
        li.dist = Math.hypot(trailGoal.x - p.x, trailGoal.z - p.z)
      }
    }
    this.locator.update(dt, li)
    if (this.locator.popped) {
      this.locator.popped = false
      sfx('locate')
      // What the yellow triangle is, the first time ever it shows.
      if (!this.setup.tutorial) this.atlas?.say('hint.locator')
    }
    L.alpha = this.locator.alpha
    // A pinned goal (the crate lesson's crate, #119): the triangle stays on it
    // until it is done, high enough to clear the lesson's glyph over it, and
    // rides the screen's edge while it is out of view, like any locator.
    if (pin && playing) {
      if (this.pinAlpha === 0) sfx('locate')
      this.pinAlpha = Math.min(1, this.pinAlpha + dt / PIN_FADE)
      L.x = pin.x
      L.z = pin.z
      L.y = (this.map?.terrain ? Math.max(-60, floorAt(this.nav, pin.x, pin.z)) : 0) + PIN_HEIGHT
    } else {
      this.pinAlpha = Math.max(0, this.pinAlpha - dt / PIN_FADE)
    }
    L.pin = this.pinAlpha > 0 && this.pinAlpha >= this.locator.alpha
    if (this.pinAlpha > 0) L.alpha = Math.max(L.alpha, this.pinAlpha)
  }

  /**
   * The floor trail (`fx/objectiveTrail.ts`), then the locator from its
   * answer. Never over a fight or a modal. In the tutorial walkthrough it
   * leads to the walkthrough's own goal (`Walkthrough.goal`) — each lesson
   * in turn, the door it opens, the gel plate, the chest — from the moment
   * the coach's move glyph is learned (a returning player: the first frame
   * of play). A live scene lesson keeps it only while that lesson's
   * subject is the goal and the player is out of its room: in the room the
   * lesson's glyph and edge bubble show the way, and two markers would
   * argue. Elsewhere, and past the walkthrough, it leads to the mission's
   * objective and never over a lesson. The locator never shows during the
   * walkthrough (`updateLocator`): the trail alone guides it.
   */
  private updateTrail(dt: number, playing: boolean): void {
    const p = this.player
    const ti = this.trailIn
    const walk = this.walk?.active ? this.walk : null
    const after = this.exitGoal()
    let crate: { x: number; z: number } | null = null
    ti.px = p.x
    ti.pz = p.z
    ti.time = this.time
    ti.yaw = p.yaw
    // The chevrons pulse in the first two missions, while they are new.
    ti.pulse = !!this.setup.tutorial || profile.world.bosses.length <= 1
    if (after) {
      // After the boss (#110): to the lesson room, then the pedestal.
      ti.enabled = playing && !this.fighting
      ti.target = ti.enabled ? after : null
    } else if (walk) {
      // Not before the coach's first glyph is learned: on a phone the first
      // chevrons lay across the stick's ∞ finger, and the first goal (the
      // drone) hovers in plain view in front of the pad anyway.
      const raw = playing && !this.fighting ? walk.goal() : null
      const nudged = this.stepIdleNudge(dt, playing, raw, walk.plan?.path ?? [])
      const goal = raw && (nudged || this.coach.learned('move')) ? raw : null
      const lesson = hud.lesson
      // The crate lesson keeps the chevrons in its own room too, and pins the
      // yellow triangle on the crate (#119): a playtester never saw the crate
      // the crane set down and pushed at the shut door for two minutes.
      crate = goal?.kind === 'crate' && !!lesson && !lesson.done && !this.lessons.crateBroken ? goal : null
      // Out of the lesson's room the trail leads there: to its subject, or
      // to the way into its room (2026-12-14: the charge lesson's goal from
      // the start pad became "the way in" and the pad lost its chevrons — a
      // playtester stood by the open door with nothing to follow).
      ti.target = goal && (nudged || !lesson || (!lesson.done && (goal.kind === 'drone' || goal.kind === 'crate' || goal.kind === 'room') && (!this.lessonInRoom() || crate)))
        ? goal
        : null
      ti.enabled = ti.target !== null
    } else {
      ti.enabled = playing && !this.fighting && !hud.lesson
      ti.target = ti.enabled ? this.objects.target(p.x, p.z, this.enemies) : null
    }
    this.trail.update(dt, ti)
    const nextPin = this.stepNextRoom(playing)
    this.updateLocator(dt, playing, ti.enabled && (!walk || after) ? ti.target : undefined, crate ?? nextPin)
  }

  /**
   * The level's set dressing (#114, `world/decor.ts`): its floor props get a
   * body on the floor (after every other prop: their nav slots come last),
   * and its rooms' cranes go to work — the tutorial's golem room holding its
   * golem up until Flux walks in.
   */
  private setupDressing(): void {
    if (!this.map.terrain) return
    const plan = planDecor(this.map, this.setup.sector)
    performance.mark('mb:plan')
    const navOf = plan.props.map(p => {
      if (p.r <= 0) return -1
      this.nav.props.push({ x: p.x, z: p.z, r: p.r, active: true })
      return this.nav.props.length - 1
    })
    this.decorTargets = decorTargets(plan.props, n => navOf[n]!)
    this.roomCranes = plan.cranes.map(s => new RoomCrane(this, s, this.theme))
    this.craneShow = this.map.craneShow ?? null
    const show = this.craneShow
    if (show) this.roomCranes.find(c => c.spot.room === show.room)?.park(...show.from)
    // (Owner, 2026-12-15) A room crane never refills: a new crate popping
    // onto an empty hook out of nowhere read as bad design. Each holds the
    // one crate it starts with (a supply drop, `stepCraneSupply`, or a shot
    // brings it down). Only the boss room's crane fetches crates, from
    // behind its walls (`sim/bossCrane.ts`), and the round hall's from its
    // feeder during the duel (`stepDuelCrane`).
    for (const c of this.roomCranes) {
      // One held golem at a time (`golemDrop`): a second would hang offstage
      // for good, out of reach of every hit — a purge that never ends (#149).
      if (this.golemDrop) break
      const e = this.enemies.find(o => o.golem && o.dormant && o.room === c.spot.room && o.state !== 'dead')
      if (!e) continue
      c.park(e.x, e.z)
      e.offstage = true
      e.hang = c.hookAt().y - GOLEM_CRATE - 0.02 - floorAt(this.nav, e.x, e.z)
      e.y = e.py = e.hang
      this.golemDrop = { e, crane: c, falling: false, vy: 0, yaw: e.yaw, t: -1 }
    }
    // No crane over the tutorial's golem room: it stands there from the start,
    // awake once it sees Flux, no sleeping crate (`stepGolemDrop`'s reason).
    if (this.setup.tutorial && !this.golemDrop) {
      const e = this.enemies.find(o => o.callsDrone && o.dormant && o.state !== 'dead')
      if (e?.golem) {
        e.dormant = false
        e.golem.unfold = 1
      }
    }
    // No cranes at all (a weak device, `craneless`): their crates fall out of the
    // high sky (owner, 2026-12-31).
    this.skyDrops = plan.sky.map(s => new SkyDrop(this, s, this.theme))
  }

  /** The held golem hangs from the hook, in plain view (owner, 2026-12-25: it
   *  was hidden up there and popped out of nothing on the floor). Flux walks
   *  into its room and looks its way (or GOLEM_DROP_WAIT passes, or he shoots
   *  it), the crane lets go; it lands with a thud and unfolds. */
  private stepGolemDrop(dt: number): void {
    const g = this.golemDrop
    if (!g) return
    const e = g.e
    if (e.state === 'dead') { this.golemDrop = null; return }
    if (!g.falling) {
      const p = this.player
      e.py = e.y = e.hang ?? 0
      e.yaw = g.yaw + Math.sin(this.time * 0.9) * 0.14
      const k = Math.floor(p.z / CELL) * this.map.w + Math.floor(p.x / CELL)
      if (this.map.room[k] !== e.room) return
      if (g.t < 0) g.t = 0
      g.t += dt
      const d = Math.hypot(e.x - p.x, e.z - p.z) || 1
      const ahead = (-Math.sin(p.yaw) * (e.x - p.x) - Math.cos(p.yaw) * (e.z - p.z)) / d
      if (g.t < GOLEM_DROP_BEAT || (ahead < 0.8 && g.t < GOLEM_DROP_WAIT)) return
      g.falling = true
      g.crane.unpark()
      sfx('alert')
      return
    }
    g.vy += CRANE_G * dt
    e.hang = Math.max(0, (e.hang ?? 0) - g.vy * dt)
    e.py = e.y
    e.y = e.hang
    if (e.hang > 0) return
    e.hang = undefined
    e.offstage = false
    e.y = 0
    g.crane.landed(e.x, floorAt(this.nav, e.x, e.z), e.z)
    this.golemDrop = null
    // It lands awake: asleep, a golem is a plain crate to a first-timer, and
    // "Defeat the machines in this room" over a crate read as a dead end
    // (playtest 2026-10-07).
    wakeGolem(this, e)
  }

  /** The tutorial's crate lesson brings its crate down from the room's crane
   *  (`LessonDirector.bringCrate`): true when a crane took it. */
  craneCovers(x: number, z: number): boolean {
    return this.bringers.some(r => r.covers(x, z))
  }

  craneDrop(c: Crate): boolean {
    // (The sky reaches everywhere, a crane only what is under it)
    const cr = this.bringers.find(r => r.covers(c.x, c.z)) ?? this.skyDrops.find(r => r.resting)
    if (!cr) return false
    if (cr instanceof SkyDrop) this.markDrop(cr, c)
    cr.deliver(c.mesh.root, c.x, c.z, c.y, 1.15)
    return true
  }

  /** Feed the control coach what is happening right now (see `sim/coach.ts`). */
  private updateCoach(): void {
    const p = this.player
    let teleBlock = false
    let teleRed = false
    for (const e of this.enemies) {
      if ((e.state !== 'tele' && !shadeLeaping(e)) || !e.awake) continue
      if (Math.hypot(e.x - p.x, e.z - p.z) > 16) continue
      if (e.teleRed) teleRed = true
      else teleBlock = true
    }
    const c = this.coachCtx
    c.time = this.time
    c.family = this.input.device
    c.playing = hud.phase === 'play' && !flow.modal
    c.combat = hud.combat
    c.aimCandidate = this.aimCandidate
    // The tutorial teaches the shield and the slide in their own rooms: their
    // glyphs wait for those lessons (the shield glyph came up at the crate
    // room's Hardhat, a room before the shield lesson).
    const walk = this.walk?.active ? this.training : null
    c.teleBlock = teleBlock && (!walk || walk.done.has('block'))
    c.teleRed = teleRed && (!walk || walk.done.has('slide'))
    c.hp01 = this.combat.hp / this.combat.maxHp
    // The tutorial keeps the gel's glyph for its own lesson (a playtester took
    // the plain heal glyph in the slide room for that lesson).
    c.tanks = this.setup.tutorial && !this.training.done.has('gel') ? 0 : profile.inv.tanks
    // The charge lesson taught shooting and charging, on this run or one
    // before: their glyphs stay retired (a save that had learned it kept
    // showing both mice in the next rooms).
    if (this.training.done.has('charge')) {
      if (!this.coach.mastered('fire')) this.coach.master('fire')
      if (!this.coach.mastered('charge')) this.coach.master('charge')
    }
    c.hasWeapon = !!profile.hero.slots[0] || !!profile.hero.slots[1]
    c.canInteract = !!this.interact
    // A lesson hologram shows its own input: the coach hushes all but the
    // thumbs and survival (a fire glyph kept coming back in the shield and
    // slide lessons, pointing at the wrong button).
    c.quiet = this.lessons.focus(p.x, p.z, p.yaw) || hud.holoAct !== '' || !!this.chargeShow?.active
    c.veteran = profile.world.tutorialDone
    c.gelLesson = this.lessons.gelLive || !!this.walk?.gelPending
    c.blockLesson = !!this.walk?.blockPending(p.x, p.z)
    c.lessonsTeach = !!this.setup.tutorial
    c.fireLesson = this.lessons.shootLive || (this.training.id === 'charge' && (this.training.phase === 'intro' || this.training.phase === 'try'))
    c.carried = !!this.climb?.locksMove()
    c.keyed = this.input.keyed
    // A strafe key (not a turn key) moving Flux sideways; walking on or
    // shooting means he is playing (the strafe card's clock, coach.ts).
    c.strafing = this.input.device === 'mouse' && Math.abs(this.input.moveX) > 0.3
    c.active = this.input.moveY > 0.3 || this.input.fireHeld
    const alarmWas = this.coach.moveAlarm
    this.coach.update(c)
    if (this.coach.moveAlarm && !alarmWas) playtest.moveAlarm('shown')
    if (this.coach.stepped && !this.steppedSeen) {
      this.steppedSeen = true
      playtest.moveAlarm('moved')
    }
  }

  /** The HUD's "?" button: bring the core control glyphs back. */
  showHelp(): void {
    this.coach.help()
    this.hudT = 0
  }

  /** A shot bounced off a guard (CombatHost): the charge shot's moment. A
   *  challenge mini-boss's shield says once a mission what gets through it. */
  onDeflect(e: Enemy): void {
    this.coach.deflected()
    const hint = e.challenge?.spec.guardHint
    if (hint && !this.guardHinted.has(hint)) {
      this.guardHinted.add(hint)
      pushHud({ t: 'toast', key: hint, color: e.challenge!.spec.def.color })
    }
  }

  /** The mini-boss guard hints already shown this mission (`onDeflect`). */
  private readonly guardHinted = new Set<string>()

  /** Act on the current interactable (button / E key / tapping it). */
  doInteract(): void {
    const it = this.interact
    if (!it || hud.phase !== 'play') return
    if (it.kind === 'chest') this.objects.openChest(it.ref as Chest)
    else if (it.kind === 'npc') this.objects.rescue(it.ref as NonNullable<MissionObjects['npc']>)
    else if (it.kind === 'door') this.openBossDoor(it.ref as DoorState)
    this.interact = null
    this.dirty = true
    this.coach.use('interact')
  }

  /** Flux, one (fine) step. `aim`: the whole step's time on the first of them, when he looks for his target. */
  private updatePlayer(dt: number, first: boolean, aim = dt): void {
    const p = this.player
    const c = this.combat
    const inp = this.input
    const st = this.stats

    // ── Timers & regen ──
    c.fireCd -= dt
    c.iframes = Math.max(0, c.iframes - dt)
    c.hurtT = Math.max(0, c.hurtT - dt)
    if (this.flatT > 0) {
      this.flatT = Math.max(0, this.flatT - dt)
      if (this.flatT === 0) sfx('fumble')
    }
    // Snapped to 0 within float dust of it: 90 steps of 1/60 leave 1.5 s at
    // +3e-16, and that must not push the next slide a whole step late.
    c.slideCd = c.slideCd - dt > 1e-9 ? c.slideCd - dt : 0
    c.guardBroken = Math.max(0, c.guardBroken - dt)
    c.recoil = Math.max(0, c.recoil - dt * 6)
    const recovered = this.fumble.update(dt)
    if (!c.blocking) {
      c.powerDelay -= dt
      if (c.powerDelay <= 0) c.power = Math.min(c.maxPower, c.power + 26 * dt)
    }
    if (!hud.combat && st.regen > 0) c.hp = Math.min(c.maxHp, c.hp + c.maxHp * st.regen * dt)

    // ── Targeting ──
    if (aim > 0) this.updateTargeting(aim)

    // ── Block ──
    if (inp.blockPressed && aim > 0) {
      // (In a long step a blow lands at its end: the press counts to there)
      c.blockPressedAt = this.time + aim - dt
      c.riposteT = 0
      this.walk?.noteBlock()
    }
    c.riposteT = Math.max(0, c.riposteT - dt)
    c.blocking = inp.blockHeld && c.riposteT <= 0 && c.guardBroken <= 0 && c.slideT <= 0 && c.hurtT <= 0

    // ── Fire / charge (MegaMan: shoot on press, charge while held) ──
    // A fumble's flailing arm neither fires nor charges (`sim/fumble.ts`).
    // Nor does one under water: what was loaded fizzles out, a press only bubbles.
    const wet = this.gunUnder()
    const dried = this.gunWet && !wet
    this.gunWet = wet
    if (wet) {
      if (first && inp.firePressed && !c.dead) this.drownShot()
      c.charging = false
      c.charge = 0
      this.fireBufferT = 0
      this.keptRelease = null
    }
    const canAct = c.hurtT <= 0 && c.guardBroken <= 0 && c.slideT <= 0 && !c.blocking && !this.fumble.panicking && !wet
    // A click is never swallowed (#213): one that comes while the last shot's
    // cooldown runs, or in the last beat of a stagger or a slide, is kept for
    // FIRE_BUFFER s and fires the moment it may; and at three quick shots in
    // flight the oldest is retired, not the new one refused (a long open line
    // left the buster silent for most of a second).
    if (first && inp.firePressed && canAct && this.input.fireHeld !== undefined) {
      if (c.fireCd <= 0) this.quickShot()
      else this.fireBufferT = FIRE_BUFFER
      c.charging = true
      c.charge = 0
    } else if (first && inp.firePressed && !c.dead && !wet && !c.blocking && !this.fumble.panicking && (c.hurtT > 0 || c.slideT > 0)) {
      this.fireBufferT = FIRE_BUFFER
    }
    if (this.keptRelease) {
      const k = this.keptRelease
      k.t -= dt
      if (c.dead || this.fumble.panicking || k.t <= 0) this.keptRelease = null
      else if (canAct) {
        this.keptRelease = null
        this.fireCharged(k.level, k.perfect)
      }
    }
    if (this.fireBufferT > 0) {
      this.fireBufferT -= dt
      if (canAct && !c.dead && c.fireCd <= 0) this.quickShot()
    }
    // The panic is over (or the gun out of the water) and fire is still held: the charge starts again.
    if ((recovered || dried) && inp.fireHeld && canAct && !c.dead && !c.charging) {
      c.charging = true
      c.charge = 0
    }
    // The muzzle spits sparks while the arm flails.
    if (this.fumble.panicking && Math.random() < 0.35) {
      const m = this.muzzle()
      this.fx.sparks(m[0], m[1], m[2], Math.random() < 0.5 ? '#ffd84a' : '#7ff4ff', 3, 4, 0.1)
    }
    if (c.charging && inp.fireHeld) {
      const before = chargeInfo(c.charge, st).level
      c.charge += dt
      const after = chargeInfo(c.charge, st).level
      if (after > before) sfx(after === 1 ? 'charge1' : after === 2 ? 'charge2' : 'charge3')
    }
    if (first && inp.fireCancelled) {
      // The press became a look drag: the charge is dropped, not fired.
      c.charging = false
      c.charge = 0
    }
    if (first && inp.fireReleased && c.charging) {
      const info = chargeInfo(c.charge, st)
      if (info.level !== 0 && canAct) this.fireCharged(info.level, info.perfect)
      // Let go mid-slide, mid-block or in a hit's jolt: the shot is kept, as
      // charged and as timed as it was let go, and fires the moment Flux may
      // act (a full Overload used to vanish without a word).
      else if (info.level !== 0) this.keptRelease = { level: info.level, perfect: info.perfect, t: CHARGE_KEEP }
      // Let go too soon at a lesson's drone or crate: its glyph shakes.
      else if (info.level === 0 && c.charge >= EARLY_HOLD) this.lessons.earlyRelease(p.x, p.z, p.yaw)
      c.charging = false
      c.charge = 0
    } else if (c.charging && !inp.fireHeld && !inp.fireReleased) {
      // Lost the hold without a release edge (focus loss) — drop the charge.
      c.charging = false
      c.charge = 0
    }

    // ── Slide ── (the climb: a ground move; on a ladder it lets go). A press
    // while it cools down is dropped with this step's edges, never held: no
    // surprise slide a second later.
    // A wall-kick shaft takes the slide as a kick (at its foot or on it).
    const kicked = first && inp.slideQueued && !!this.climb && !this.fumble.stunned && this.flatT <= 0 && this.climb.kick(p)
    // Done once: the practice wall's hologram folds away (`setupKickLesson`).
    if (kicked) this.learnedHere.add('kick')
    if (first && inp.slideQueued && this.climb && p.ladder >= 0 && !kicked) this.climb.letGo(p)
    // The missed-leap cue's slide must happen: no cooldown or empty power
    // can eat it (as the held leap's, `stepFreeze`).
    if (first && inp.slideQueued && (this.slideMissed || hud.slideCue) && !kicked) {
      c.slideCd = 0
      c.power = Math.max(c.power, st.slideCost)
      // Pressed is pressed: the lightbox goes, even where he cannot slide now
      this.endSlideCue(true)
    }
    // Up is down (the Lodestone Golem's flip): his stick, not his eyes
    this.flipT = Math.max(0, this.flipT - dt)
    const turned = this.flipT > 0 ? -1 : 1
    // A slide that runs into a kick wall's foot kicks up it (#Event-Analysis
    // 2026-12-07): one press, whether it began at the wall or a few strides off.
    if (!kicked && c.slideT > 0 && p.ladder < 0 && this.climb && !this.fumble.stunned && this.climb.kick(p)) {
      c.slideT = 0
      this.learnedHere.add('kick')
    }
    if (first && inp.slideQueued && !kicked && c.slideCd <= 0 && c.slideT <= 0 && this.frozenT <= 0 && c.power >= st.slideCost && !this.fumble.stunned && this.flatT <= 0 && (!this.climb || this.climb.canSlide(p))) {
      let dx = 0
      let dz = 0
      const stick = Math.hypot(inp.moveX, inp.moveY)
      const fwdX = -Math.sin(p.yaw)
      const fwdZ = -Math.cos(p.yaw)
      const rightX = Math.cos(p.yaw)
      const rightZ = -Math.sin(p.yaw)
      if (stick > 0.2) {
        dx = (fwdX * inp.moveY + rightX * inp.moveX) * turned
        dz = (fwdZ * inp.moveY + rightZ * inp.moveX) * turned
      } else if (this.pitAhead(p.x, p.z, fwdX, fwdZ)) {
        // No direction at a pit's edge: over it, not back from it (playtest
        // 2026-12-14: a no-stick slide at the gap dashed backward).
        dx = fwdX
        dz = fwdZ
      } else {
        dx = -fwdX
        dz = -fwdZ // no direction: hop back
      }
      const l = Math.hypot(dx, dz) || 1
      c.slideDX = dx / l
      c.slideDZ = dz / l
      c.slideT = 0.28
      c.slideCd = Math.max(SLIDE_CD_MIN, SLIDE_CD * st.slideCdMul)
      hudLive.slideCdMax = c.slideCd
      c.iframes = Math.max(c.iframes, 0.22)
      c.power -= st.slideCost
      c.powerDelay = 0.6
      p.path = null
      sfx('slide')
      fightHook.log?.slide()
      this.coach.use('slide')
      if (this.slideCounts()) {
        this.walk?.noteSlide()
        this.trainDone('slide')
        if (this.slideMissed) {
          this.slideMissed = false
          if (!this.slideCue) hud.slideCue = false
        }
      }
      this.fx.emit({ x: p.x, y: p.y + 0.2, z: p.z, color: '#dfefff', size: 0.9, sizeEnd: 1.6, life: 0.3 })
    }

    // ── Movement ──
    let tx = 0
    let tz = 0
    const fwdX = -Math.sin(p.yaw)
    const fwdZ = -Math.cos(p.yaw)
    const rightX = Math.cos(p.yaw)
    const rightZ = -Math.sin(p.yaw)
    // Back from a pit: the stick is ignored for a beat, so a held "forward"
    // does not walk straight back off the ledge that was just restarted on.
    this.pitHold = Math.max(0, this.pitHold - dt)
    if (Math.hypot(inp.moveX, inp.moveY) < 0.15) this.pitHeld = false
    if (!this.pitHeld && this.pitHold < PIT_HOLD_MAX - PIT_HOLD) this.pitHold = 0
    // Stunned by a fumble: no moving either.
    const stunned = this.fumble.stunned
    // Riding (a stage's rail cart): the stick waits, looking and shooting work.
    const riding = !!this.climb?.locksMove()
    if (riding) p.path = null
    const stick = this.pitHold > 0 || stunned || riding || this.flatT > 0 ? 0 : Math.hypot(inp.moveX, inp.moveY)
    const speedMul = st.moveMul * (c.blocking ? 0.45 : 1) * (c.hurtT > 0 ? 0.5 : 1)
    if (c.slideT > 0) {
      c.slideT -= dt
      const sp = 15
      tx = c.slideDX * sp
      tz = c.slideDZ * sp
      if (Math.random() < 0.6) this.fx.emit({ x: p.x, y: p.y + 0.12, z: p.z, color: '#cfe0ff', size: 0.5, sizeEnd: 1.1, life: 0.25 })
    } else if (stick > 0.01) {
      p.path = null
      tx = (fwdX * inp.moveY + rightX * inp.moveX) * WALK_SPEED * speedMul * turned
      tz = (fwdZ * inp.moveY + rightZ * inp.moveX) * WALK_SPEED * speedMul * turned
      this.coach.moved(Math.hypot(tx, tz) * dt)
    } else if (p.path && p.path.length && !stunned) {
      const [wx, wz] = p.path[0]!
      const dx = wx - p.x
      const dz = wz - p.z
      const d = Math.hypot(dx, dz)
      if (d < 0.35) {
        p.path.shift()
        if (!p.path.length) p.path = null
      } else {
        const sp = Math.min(PATH_SPEED * speedMul, d * 6)
        tx = (dx / d) * sp
        tz = (dz / d) * sp
        if (!hud.combat) {
          const want = Math.atan2(-dx, -dz)
          p.yaw += angDiff(want, p.yaw) * Math.min(1, dt * 3.2)
        }
      }
    }
    // On a terrain map: little air control, and the floor's friction (ice).
    // In the air with the stick let go, the momentum carries (a dash leap
    // flies on over its gap).
    const air = !!this.climb && !p.ground && p.ladder < 0 && p.mantle <= 0
    // An edge-leap flies on its launch speed to its landing (the stick
    // steers only after touchdown), or the held walk would drag it short.
    if (air && ((c.slideT <= 0 && stick <= 0.01 && !p.path) || this.climb!.edgeFlight)) {
      tx = p.vx
      tz = p.vz
    }
    // A boss's pull (the Magnet Master's Pole Pull) drags him toward its
    // pole, a push on top of the walk; it lets go within a body's length.
    let pvx = 0
    let pvz = 0
    if (this.pullT > 0) {
      this.pullT -= dt
      const dx = this.pullX - p.x
      const dz = this.pullZ - p.z
      const d = Math.hypot(dx, dz)
      if (d > 1.2) {
        pvx = (dx / d) * this.pullS
        pvz = (dz / d) * this.pullS
      }
    }
    if (this.climb) this.climb.setPull(pvx, pvz)
    // A web underfoot (an Arc Spider's): the walk and a slide drag.
    if (this.frozenT > 0) this.frozenT -= dt
    if (this.slowT > 0) {
      this.slowT -= dt
      if (!air) {
        tx *= this.slowMul
        tz *= this.slowMul
      }
    }
    const mod = this.climb?.moveMod(p)
    // Wading (the Tidewater Locks' water): the walk slows; a slide too.
    if (mod?.speed !== undefined && mod.speed < 1 && !air) {
      tx *= mod.speed
      tz *= mod.speed
    }
    this.iceT = Math.max(0, this.iceT - dt)
    const slick = this.iceT > 0 ? ICE_FRICTION : 1
    const k = mod ? walkBlend(dt, c.slideT > 0, air, Math.min(slick, mod.friction)) : c.slideT > 0 ? 1 : Math.min(1, dt * ACCEL * slick)
    p.vx += (tx - p.vx) * k
    p.vz += (tz - p.vz) * k
    const out: [number, number] = [0, 0]
    if (this.climb) this.stepClimb(out, fwdX, fwdZ, rightX, rightZ, dt, c.slideT > 0)
    else {
      moveCircle(this.nav, p.x, p.z, (p.vx + pvx) * dt, (p.vz + pvz) * dt, PLAYER_R, out)
      // On foot (not a slide): a door frame's corner eases him round into the opening.
      if (c.slideT <= 0 && !air) slipCorner(this.nav, p.x, p.z, p.vx * dt, p.vz * dt, PLAYER_R, out)
    }
    if (p.path && Math.hypot(out[0] - p.x, out[1] - p.z) < 0.002 && Math.hypot(tx, tz) > 1) p.path = null
    // How fast the ground carried him (a cart's ride: the stick's own
    // velocity stays at rest while it does).
    const carried = Math.hypot(out[0] - p.x, out[1] - p.z) / Math.max(dt, 1e-4)
    p.x = out[0]
    p.z = out[1]
    const speed = Math.hypot(p.vx, p.vz)
    p.bobAmp += ((speed > 0.4 && c.slideT <= 0 && !riding ? Math.min(1, speed / WALK_SPEED) : 0) - p.bobAmp) * Math.min(1, dt * 8)
    p.bob += dt * (4.2 + speed * 1.35)
    this.rideRattle += ((riding && carried > 0.4 ? Math.min(1, carried / WALK_SPEED) : 0) - this.rideRattle) * Math.min(1, dt * 6)
    this.rattleT += dt * 30
  }

  /** A pit cell 1–3 m ahead of (x, z) along (fx, fz): a slide with no stick
   *  goes for it rather than hopping back. */
  private pitAhead(x: number, z: number, fx: number, fz: number): boolean {
    const t = this.map.terrain
    if (!t?.pit) return false
    for (const d of [1, 2, 3]) {
      const i = Math.floor((x + fx * d) / CELL)
      const j = Math.floor((z + fz * d) / CELL)
      if (i < 0 || j < 0 || i >= this.map.w || j >= this.map.h) continue
      if (t.pit[j * this.map.w + i]) return true
    }
    return false
  }

  /** A quick shot now; at three in flight the oldest makes room. */
  private quickShot(): void {
    if (this.activePellets() >= 3) this.system.retireOldestPellet()
    this.fireBufferT = 0
    this.firePellet()
  }

  private activePellets(): number {
    let n = 0
    for (const s of this.system.shots) if (s.active && s.kind === 'pellet') n++
    return n
  }

  /** Muzzle position in world space (right-low of the eye). */
  private muzzle(): [number, number, number] {
    const p = this.player
    const cam = this.camera
    _v3.set(0.26, -0.22, -0.7).applyQuaternion(cam.quaternion)
    return [p.x + _v3.x, p.y + EYE_H + _v3.y, p.z + _v3.z]
  }

  /** The arm cannon is under a stage's water: it cannot fire. */
  private gunUnder(): boolean {
    if (!this.climb || !this.map.terrain?.water?.length) return false
    const m = this.muzzle()
    return this.climb.waterOver(m[0], m[1], m[2]) > 0
  }
  private gunWet = false

  /** Fire pressed with the gun under water: bubbles, no shot. */
  private drownShot(): void {
    const m = this.muzzle()
    for (let k = 0; k < 8; k++) {
      this.fx.emit({ x: m[0] + (Math.random() - 0.5) * 0.2, y: m[1], z: m[2] + (Math.random() - 0.5) * 0.2, vx: (Math.random() - 0.5) * 0.6, vy: 1 + Math.random() * 1.2, vz: (Math.random() - 0.5) * 0.6, color: '#dff6ff', size: 0.07 + Math.random() * 0.07, sizeEnd: 0.03, life: 0.6 })
    }
    sfx('denied')
    this.atlas?.say('hint.tide.gun')
  }

  /** The Tide Master's flood is up (`ClimbHost.bossFlood`). */
  bossFlood(): boolean {
    return !!this.tide && this.tide.flooding > 0.05
  }

  private aimDir(from: [number, number, number]): [number, number, number, Enemy | null] {
    const t = this.combat.target
    const p = this.player
    // Only a machine the buster can see: a lock still held through its grace
    // behind a wall (or the edge of a doorway) is no aim and no homing — the
    // shot flies free, to the crosshair, and ends on that wall.
    const aimAt = (e: Enemy): [number, number, number, Enemy] | null => {
      if (!seesFoe(this.nav, p.x, p.z, e) || !seesFoe(this.nav, from[0], from[2], e)) return null
      const ax = e.x - from[0]
      // (Wading, its middle may be under water, where no plasma gets: over the surface, then)
      let ty = e.y + (e.floor ?? 0) + e.def.aimY * (e.elite ? 1.18 : 1)
      if (this.map.terrain?.water?.length) {
        const wet = this.climb?.waterOver(e.x, ty, e.z) ?? 0
        if (wet > 0 && wet < e.def.hitR * 0.8) ty += wet + 0.12
      }
      const ay = ty - from[1]
      const az = e.z - from[2]
      const l = Math.hypot(ax, ay, az) || 1
      return [ax / l, ay / l, az / l, e]
    }
    if (this.input.locked) {
      // A captured mouse aims itself: the shot goes where the crosshair is,
      // and only snaps onto a machine that is right under it.
      const e = this.enemyUnderCrosshair(0.09)
      const aim = e && aimAt(e)
      if (aim) return aim
    } else if (t && t.state !== 'dead' && !this.lampFirst(t)) {
      const toT = Math.atan2(-(t.x - p.x), -(t.z - p.z))
      const aim = Math.abs(angDiff(toT, p.yaw)) < 1.1 ? aimAt(t) : null
      if (aim) return aim
    }
    // The training drones are not machines, so the lock-on never found them:
    // aim at the one near the crosshair like at one.
    // Only one in sight: the charge room's drones stand just past the start
    // pad's door, and the shots bent through the wall at them (#Event-Analysis).
    const lt = this.lessons.aimTarget(p.x, p.z, p.yaw, this.input.locked ? 0.14 : 0.45)
    if (lt && hasLineOfSight(this.nav, p.x, p.z, lt.x, lt.z) && hasLineOfSight(this.nav, from[0], from[2], lt.x, lt.z)) {
      const ax = lt.x - from[0]
      const ay = lt.y - from[1]
      const az = lt.z - from[2]
      const l = Math.hypot(ax, ay, az) || 1
      return [ax / l, ay / l, az / l, null]
    }
    // Free aim: along the view, converging on the crosshair where the view
    // meets a wall or the floor (the muzzle sits right-low of the eye).
    _v3.set(0, 0, -1).applyQuaternion(this.camera.quaternion)
    // A stage's own target near it (the belt hall's lamp)
    const st = this.climb?.aimAt(p.x, p.y + EYE_H, p.z, _v3.x, _v3.y, _v3.z, this.input.locked ? 0.08 : 0.3)
    if (st) {
      const ax = st.x - from[0]
      const ay = st.y - from[1]
      const az = st.z - from[2]
      const l = Math.hypot(ax, ay, az) || 1
      return [ax / l, ay / l, az / l, null]
    }
    const reach = this.viewReach(_v3.x, _v3.y, _v3.z)
    const fx = p.x + _v3.x * reach
    const fy = p.y + EYE_H + _v3.y * reach
    const fz = p.z + _v3.z * reach
    const dx = fx - from[0]
    const dy = fy - from[1]
    const dz = fz - from[2]
    const l = Math.hypot(dx, dy, dz) || 1
    return [dx / l, dy / l, dz / l, null]
  }

  /** (Touch) What the stage is about, the belt hall's lamp, is nearer the
   *  crosshair than the machine `t`: a thumb never picks it out from among
   *  the drones by itself. */
  private lampFirst(t: Enemy): boolean {
    if (!this.map.terrain?.belts || !this.climb) return false
    const p = this.player
    _v3.set(0, 0, -1).applyQuaternion(this.camera.quaternion)
    const s = this.climb.aimFirst(p.x, p.y + EYE_H, p.z, _v3.x, _v3.y, _v3.z, LAMP_CONE)
    if (!s) return false
    const off = (x: number, y: number, z: number): number => {
      const [dx, dy, dz] = [x - p.x, y - p.y - EYE_H, z - p.z]
      return (dx * _v3.x + dy * _v3.y + dz * _v3.z) / (Math.hypot(dx, dy, dz) || 1)
    }
    return off(s.x, s.y, s.z) >= off(t.x, t.y + (t.floor ?? 0) + t.def.aimY, t.z)
  }

  /**
   * A buster shot's aim: the crosshair itself on a weak spot (`data/
   * weakspots.ts`) — the shot flies at the spot and may land it — or else
   * the ordinary aim (`aimDir`, with its assist), which never can. The test
   * is the view ray as it is when fired: no assist, no snapping.
   */
  private aimShot(from: [number, number, number]): [number, number, number, Enemy | null, Enemy | null, number] {
    const p = this.player
    const cam = this.camera.position
    _v3.set(0, 0, -1).applyQuaternion(this.camera.quaternion)
    const reach = this.viewReach(_v3.x, _v3.y, _v3.z)
    const w = weakSpotUnderRay(
      cam.x, cam.y, cam.z, _v3.x, _v3.y, _v3.z, this.enemies,
      (e) => e.state !== 'dead' && !e.offstage && !e.dormant,
      (e) => seesFoe(this.nav, p.x, p.z, e) && seesFoe(this.nav, from[0], from[2], e),
      reach + 0.5
    )
    if (w) {
      const dx = w.x - from[0]
      const dy = w.y - from[1]
      const dz = w.z - from[2]
      const l = Math.hypot(dx, dy, dz) || 1
      return [dx / l, dy / l, dz / l, null, w.e, w.i]
    }
    const [dx, dy, dz, tgt] = this.aimDir(from)
    return [dx, dy, dz, tgt, null, 0]
  }

  /** The machine nearest the crosshair, within `cone` radians widened by its
   *  size (a big machine is a big target), and in sight. */
  private enemyUnderCrosshair(cone: number): Enemy | null {
    const p = this.player
    _v3.set(0, 0, -1).applyQuaternion(this.camera.quaternion)
    const vx = _v3.x
    const vy = _v3.y
    const vz = _v3.z
    let best: Enemy | null = null
    let bestDot = -1
    for (const e of this.enemies) {
      // A golem asleep is a crate to the crosshair: a shot at it flies free
      if (e.state === 'dead' || e.offstage || e.dormant) continue
      const ex = e.x - p.x
      const ey = e.y + (e.floor ?? 0) + e.def.aimY * (e.elite ? 1.18 : 1) - (p.y + EYE_H)
      const ez = e.z - p.z
      const d = Math.hypot(ex, ey, ez)
      if (d > 32 || d < 0.3) continue
      const dot = (ex * vx + ey * vy + ez * vz) / d
      if (dot < Math.cos(Math.min(0.5, cone + Math.atan2(e.def.hitR * 0.6, d)))) continue
      if (dot <= bestDot) continue
      if (!seesFoe(this.nav, p.x, p.z, e)) continue
      best = e
      bestDot = dot
    }
    return best
  }

  /** How far the view ray runs before a wall or the floor (m, 2.5..26). */
  private viewReach(vx: number, vy: number, vz: number): number {
    const p = this.player
    const h = Math.hypot(vx, vz)
    let reach = 26
    // The climb: the eye stands over the floor it is on, and a ledge's
    // floor ahead (or its cliff face) is where the view meets it.
    const cl = !!this.climb
    const eye = p.y + EYE_H
    if (vy < -0.02) reach = Math.min(reach, (cl ? Math.max(0.3, eye - Math.max(-60, floorAt(this.nav, p.x, p.z))) : EYE_H) / -vy)
    if (h > 1e-3) {
      const ux = vx / h
      const uz = vz / h
      for (let d = 0.5; d / h < reach; d += 0.5) {
        const qx = p.x + ux * d
        const qz = p.z + uz * d
        if (isSolidAt(this.nav, qx, qz) || (cl && eye + vy * (d / h) < floorAt(this.nav, qx, qz))) {
          reach = Math.min(reach, d / h)
          break
        }
      }
    }
    return Math.max(2.5, reach)
  }

  /** A quick shot: aimed, or `stray` (a fumble's wild direction, no lock). */
  private firePellet(stray: [number, number, number] | null = null): void {
    const c = this.combat
    const st = this.stats
    const m = this.muzzle()
    const [dx, dy, dz, tgt, weak, weakIdx] = stray ? [stray[0], stray[1], stray[2], null, null, 0] : this.aimShot(m)
    const crit = Math.random() < st.critChance
    const dmg = Math.round(st.busterDmg * st.pelletMul * (crit ? st.critMul : 1))
    const shot = this.system.spawnPlayerShot('pellet', m[0], m[1], m[2], dx, dy, dz, dmg, crit, tgt, weak, weakIdx)
    if (!stray) this.judgeShot(shot, 'quick', tgt, weak)
    this.shotOpensDoor(dx, dz)
    fightHook.log?.shot('quick')
    c.fireCd = 0.2
    c.recoil = Math.min(1, c.recoil + 0.45)
    // Juice (#trailer-8): a bright muzzle flash, a spit of sparks, a small kick.
    this.fx.flash(m[0] + dx * 0.5, m[1] + dy * 0.5, m[2] + dz * 0.5, '#fff39a', 0.4, 0.08)
    this.fx.sparks(m[0] + dx * 0.5, m[1] + dy * 0.5, m[2] + dz * 0.5, '#ffe36a', 5, 5, 0.08)
    this.shake(0.03)
    sfx('shoot')
    if (!stray) this.coach.use('fire')
    // Shooting at a sleeping enemy in view wakes it.
    if (tgt && !tgt.awake && !tgt.hold) wake(this, tgt)
    this.makeNoise(10)
  }

  /** Gunfire is loud: machines within `r` metres that can hear it wake up. */
  private makeNoise(r: number): void {
    const p = this.player
    for (const e of this.enemies) {
      // A lesson's drones sleep through gunfire; only a hit wakes them.
      if (e.awake || e.state === 'dead' || e.hold) continue
      if (Math.hypot(e.x - p.x, e.z - p.z) < r) wake(this, e)
    }
  }

  /** A charge shot: aimed, or `stray` (a fumble's wild direction, no lock). */
  private fireCharged(level: 1 | 2 | 3, perfect: boolean, stray: [number, number, number] | null = null): void {
    const c = this.combat
    const st = this.stats
    const m = this.muzzle()
    const [dx, dy, dz, tgt, weak, weakIdx] = stray ? [stray[0], stray[1], stray[2], null, null, 0] : this.aimShot(m)
    const lucky = !perfect && Math.random() < st.critChance
    const crit = perfect || lucky
    const dmg = Math.round(st.busterDmg * st.chargeDmgMul * chargeMul(level, perfect, lucky, st.critMul))
    const kind = level === 3 ? 'charge3' : level === 2 ? 'charge2' : 'charge1'
    const shot = this.system.spawnPlayerShot(kind, m[0], m[1], m[2], dx, dy, dz, dmg, crit, tgt, weak, weakIdx)
    if (!stray) this.judgeShot(shot, perfect ? 'perfect' : 'charged', tgt, weak, level === 3)
    this.shotOpensDoor(dx, dz)
    fightHook.log?.shot(perfect ? 'perfect' : 'charged')
    c.fireCd = 0.25
    // The arm is thrown back, further the fuller the charge
    c.recoil = level === 3 ? 1.7 : perfect ? 1.45 : level === 2 ? 1.2 : 1
    this.shake(level === 3 ? 0.34 : perfect ? 0.26 : level >= 2 ? 0.2 : 0.08)
    // It leaves the buster in a burst of its own plasma (`fx/plasma.ts`), sparks with it (#trailer-8)
    const look = plasmaLook(kind, crit)
    this.system.bursts.spawn(look, m[0] + dx * 0.7, m[1] + dy * 0.7, m[2] + dz * 0.7, [0, 0.26, 0.42, 0.54][level]! / look.burst, 0)
    if (level >= 2) this.fx.sparks(m[0] + dx * 0.6, m[1] + dy * 0.6, m[2] + dz * 0.6, look.accent, level === 3 ? 26 : 16, 6, 0.12)
    if (perfect) {
      pushHud({ t: 'flash', color: '#ffd84a', strength: 0.25 })
      pushHud({ t: 'text', x: m[0] + dx * 3, y: m[1] + 0.4, z: m[2] + dz * 3, key: 'combat.perfect', color: '#ffd84a' })
    }
    sfx(level >= 2 ? 'chargeShotBig' : 'chargeShot')
    if (!stray) {
      this.coach.use('charge')
      this.charged = true
    }
    if (tgt && !tgt.awake && !tgt.hold) wake(this, tgt)
    this.makeNoise(12)
  }

  private updateTargeting(dt: number): void {
    const c = this.combat
    const p = this.player
    let engaged = 0
    this.aimCandidate = false
    let best: Enemy | null = null
    let bestScore = Infinity
    let sighted: Enemy | null = null
    let sightedAng = SIGHT_ANGLE
    let targetAng = 0
    let fight = false
    // The shutter sealed behind Flux in the arena: a chaser left outside it
    // never reaches him, so it makes no fight (#150: it held the beam-out
    // back for good after the Grand Master, with nothing to shoot).
    const arena = this.arenaRooms
    const sealed = this.bossStarted && this.doors.some(d => d.locked && arena.includes(d.to))
    const here = sealed ? roomAt(this.map, p.x, p.z) : -1
    // The same behind the weapon lesson room's shut door: a machine outside
    // it never gets in, so it holds neither B nor the pedestal (a chaser
    // woken on the way, or one on another floor of a stage, kept the beam-out
    // shut for good after the boss).
    const exitRoom = this.exitShut && this.map.exit ? this.map.exit.room : -1
    const inExit = exitRoom >= 0 && roomAt(this.map, p.x, p.z) === exitRoom
    // (Event-Analysis 2.3.1) A spy cam never takes the lock from a machine
    // that fights: on touch the lock IS the aim, and a cam perched in the
    // line of sight held it while the ambush drones hit Flux (touch players
    // lost more in the cam rooms 0–4 from 2.2 on; desktop aims by the mouse).
    const fighting = spyCamYields(this.enemies, p.x, p.z)
    const fluxRoom = roomAt(this.map, p.x, p.z)
    for (const e of this.enemies) {
      // A golem asleep is a crate: no lock, no target frame, no fire glyph
      // (nor one asleep up on a deck: seen from below, not fought from there)
      if (e.state === 'dead' || e.offstage || e.dormant || (e.hold && (e.aloft || e.strip))) continue
      const d = Math.hypot(e.x - p.x, e.z - p.z)
      const ang = Math.abs(angDiff(Math.atan2(-(e.x - p.x), -(e.z - p.z)), p.yaw))
      if (e === c.target) targetAng = ang
      // A spy cam or a sky shoot's drone (targets that never fight): only under
      // the crosshair, never by itself (`spyCamLockable`; a cam yields to a
      // fight, a sky drone is the fight).
      if (e.spyCam && !spyCamLockable(ang, e === c.target, fighting)) continue
      if (e.sky && !spyCamLockable(ang, e === c.target, false)) continue
      // An optional machine (the Store room's drones) only while Flux is in its room.
      if (keepsHome(e) && e.room !== fluxRoom) continue
      // A spy cam never fights: under the crosshair it may take the lock, but
      // it is no fight (2026-12-14: one perched over the start pad's door
      // hid the trail whenever the player looked at the door).
      if (e.awake && !e.spyCam && !e.sentry && d < 22 && !(sealed && shutOut(sealed, arena, here, roomAt(this.map, e.x, e.z))) &&
        !(inExit && roomAt(this.map, e.x, e.z) !== exitRoom)) {
        engaged++
        if (!fight && (d < FIGHT_NEAR || this.time - e.hurtAt < FIGHT_HURT || seesFoe(this.nav, p.x, p.z, e))) fight = true
      }
      if (d < 22 && ang < 0.5 && seesFoe(this.nav, p.x, p.z, e)) {
        this.noteSighting(e)
        this.aimCandidate = true
        if (ang < sightedAng) { sighted = e; sightedAng = ang }
      }
      if ((e.awake && d < 22) || (d < 20 && ang < 0.45)) {
        const score = ang * 2.2 + d / 10
        if (score < bestScore && seesFoe(this.nav, p.x, p.z, e)) {
          bestScore = score
          best = e
        }
      }
    }
    const wasCombat = hud.combat
    hud.combat = engaged > 0
    if (wasCombat && !hud.combat) this.combatEndT = 0.6
    this.fightT = fight ? FIGHT_LINGER : Math.max(0, this.fightT - dt)
    if (this.combatEndT > 0) {
      this.combatEndT -= dt
      if (this.combatEndT <= 0) this.system.vacuum(16)
    }
    const t = c.target
    const valid = t && t.state !== 'dead' && Math.hypot(t.x - p.x, t.z - p.z) < 24 && !(t.spyCam && !spyCamLockable(targetAng, true, fighting)) &&
      !(t.sky && !spyCamLockable(targetAng, true, false)) &&
      !(keepsHome(t) && t.room !== fluxRoom)
    if (valid && !seesFoe(this.nav, p.x, p.z, t)) this.targetLostT += dt
    else this.targetLostT = 0
    if (!valid || this.targetLostT > LOCK_GRACE) {
      c.target = best && (best.awake || this.aimCandidate) ? best : null
      this.targetLostT = 0
    }
    // Aim by looking: while the player steers the camera, the enemy under the
    // crosshair takes the lock once the old target has left the sights. On
    // touch this IS target switching — a sideways drag is a look now, not a
    // flick — and on desktop it spares the reach for Tab.
    if (c.target && sighted && sighted !== c.target && targetAng > SIGHT_ANGLE * 1.6
      && this.time - this.manualLookAt < LOCK_YIELD) {
      c.target = sighted
    }
    // Tab: cycle to the next engaged enemy by bearing.
    if (this.input.swipe !== 0) {
      const list = this.enemies
        .filter(e => e.state !== 'dead' && e.awake && !e.spyCam && !e.sky && Math.hypot(e.x - p.x, e.z - p.z) < 22 && hasLineOfSight(this.nav, p.x, p.z, e.x, e.z))
        .map(e => ({ e, a: angDiff(Math.atan2(-(e.x - p.x), -(e.z - p.z)), p.yaw) }))
        .sort((a, b) => a.a - b.a)
      if (list.length > 1) {
        const i = Math.max(0, list.findIndex(o => o.e === c.target))
        const next = list[(i + (this.input.swipe > 0 ? -1 : 1) + list.length) % list.length]!
        c.target = next.e
        sfx('uiClick')
      }
    }
    // A new target was in sight when it took the lock: its grace starts clean.
    if (c.target !== t) this.targetLostT = 0
    this.targetHidden = this.targetLostT > 0
  }

  /** A plain door's halves at `e` (0 shut … 1 open): the opening pose
   *  (`updateDoors`), and run backwards for a door slammed shut again. */
  private closePanels(d: DoorState, e: number): void {
    const lift = Math.max(0, (e - 0.25) / 0.75)
    d.mesh.part(Math.min(1, e * 2.5))
    const pn = d.mesh.panels[0]
    if (!pn) return
    pn.position.y = lift * (WALL_H - 1.1)
    pn.scale.y = Math.max(0.05, 1 - lift * 0.95)
  }

  /** The boss shutter rolls up: by the interact key or button, or by itself
   *  when Flux walks up to it (`BOSS_DOOR_AUTO`) before the fight. */
  private openBossDoor(d: DoorState): void {
    d.locked = false
    d.opening = true
    this.nav.pathBlock[d.cellJ * this.map.w + d.cellI] = 1
    this.shake(0.2)
    this.sfx('door', d.x, d.z)
    // (Beaten on the way: no Master behind it to announce)
    if (this.boss?.state !== 'dead') pushHud({ t: 'toast', key: 'mission.bossDoor', color: '#ff7a7a' })
  }

  private updateDoors(dt: number): void {
    this.updateFalseWalls(dt)
    const p = this.player
    for (const d of this.doors) {
      // A boss shutter opens as Flux walks up to it, like any door (players
      // looked for a button): never once the fight began, never while a
      // lesson holds it.
      if (d.locked && d.mesh.boss && !d.held && !d.opening && !this.bossStarted && hud.phase === 'play' &&
        Math.hypot(p.x - d.x, p.z - d.z) < BOSS_DOOR_AUTO && Math.abs(p.y - d.y) < 2.6) {
        this.openBossDoor(d)
        if (this.interact?.kind === 'door') this.interact = null
      }
      if (!d.opening && !d.locked) {
        if (Math.hypot(p.x - d.x, p.z - d.z) < DOOR_OPEN_DIST && Math.abs(p.y - d.y) < 2.6) {
          d.opening = true
          this.sfx('door', d.x, d.z)
        }
      }
      if (d.opening && d.open < 1) {
        d.open = Math.min(1, d.open + dt * DOOR_OPEN_SPEED)
        const e = 1 - Math.pow(1 - d.open, 3)
        if (d.mesh.boss) {
          d.mesh.panels[0]!.position.y = e * (WALL_H - 0.6)
        } else {
          // Halves part a little, then retract up into the lintel.
          this.closePanels(d, e)
        }
        if (d.open > 0.55 && d.slab.active) {
          d.slab.active = false
          this.nav.pathBlock[d.cellJ * this.map.w + d.cellI] = 0
        }
        d.mesh.lampMat.color.set(d.open >= 1 ? PAL.glowCyan : PAL.glowYellow)
      }
      // The boss shutter slams shut behind you (and the gel trap's door, `shutDoor`).
      if (d.closing) {
        d.open = Math.max(0, d.open - dt * DOOR_OPEN_SPEED * 2.2)
        const e = d.open * d.open
        if (d.mesh.boss) d.mesh.panels[0]!.position.y = e * (WALL_H - 0.6)
        else this.closePanels(d, e)
        if (d.open < 0.5) d.slab.active = true
        if (d.open <= 0) {
          d.closing = false
          this.shake(0.35)
          this.sfx('stomp', d.x, d.z)
          d.mesh.lampMat.color.set(PAL.glowRed)
        }
      }
      if (d.mesh.warn) this.updateBossDoorFx(d, dt)
      // A held gate refusing Flux: a short red judder of its panels.
      if (d.shakeT > 0) {
        d.shakeT = Math.max(0, d.shakeT - dt)
        const k = d.shakeT / DOOR_SHAKE
        const off = Math.sin(this.time * 70) * 0.06 * k
        for (let i = 0; i < d.mesh.panels.length && !d.opening; i++) d.mesh.panels[i]!.position.x = off
        d.mesh.lampMat.color.set(k > 0 && Math.sin(this.time * 30) > 0 ? '#ff3a3a' : PAL.glowRed)
      }
    }
  }

  /**
   * The boss shutter's warning kit: beacons sweep, the floor pool breathes,
   * the chevrons march into the gate. Full strength while a Core Master is
   * behind it; once it falls the kit powers down (the beacons coast to a stop,
   * the light fades) so the way out reads as safe. The first time Flux has the
   * shutter in sight from ~9 m, a klaxon and a faint red pulse announce it.
   */
  /** Atlas names the Master's weakness right after the boss warning, when
   *  Flux carries that weapon (the rings run with the story, so on a first
   *  run that is most Masters); a Master with no weakness gets `noWeak`. One
   *  with a weakness Flux has not copied yet: nothing, it is found by trying. */
  /**
   * The boss door's line: the Scrapyard's first signal ever ("It's… big."),
   * the short "Core Master ahead." when a weakness tip follows it, and the
   * full "Boss ahead. Deep breath!" when nothing does. One line, never two.
   */
  private sayBossAhead(): void {
    const a = this.atlas
    const b = this.boss
    if (!a || !b) return
    const weak = (b.def as BossDef).weakTo
    const tipFollows = !weak || profile.hero.weapons.includes(weak)
    if (this.setup.sector === 'scrapyard' && a.first('atlas:signal')) a.say('boss.signalFirst')
    else a.say(tipFollows ? 'warn.boss' : 'bossAhead')
  }

  /**
   * A machine in plain view: Atlas reads it the first time ever its kind is
   * seen (then an elite's gold ring, then an element coat: one line per
   * sighting). Not in the tutorial (its lessons teach; but its Store room's
   * Bulwark Droid is the first one ever met, and no lesson is about it), not over a scene or
   * another line (a late scan is noise). A scan is chatter: the director
   * may turn it down (another tip is waiting), and it comes another time.
   */
  private noteSighting(e: Enemy): void {
    const a = this.atlas
    if (!a || e.boss || (this.setup.tutorial && e.kind !== 'bulwark') || this.storyScene || a.line) return
    const lines: AtlasLine[] = []
    if (SCAN_KINDS.has(e.kind)) lines.push(`scan.${e.kind}` as AtlasLine)
    if (e.elite) lines.push('scan.elite')
    if (e.element !== 'none') lines.push(`scan.${e.element}` as AtlasLine)
    for (const line of lines) {
      if (this.scanned.has(line)) continue
      if (a.say(line)) return
      if (ATLAS_MEMORY.seen(line)) this.scanned.add(line)
    }
  }

  private sayWeakness(): void {
    const b = this.boss
    if (!b || !this.atlas) return
    const weak = (b.def as BossDef).weakTo
    if (!weak) this.atlas.say('noWeak')
    else if (profile.hero.weapons.includes(weak)) this.atlas.say(`weak.${weak}`)
  }

  private updateBossDoorFx(d: DoorState, dt: number): void {
    const fx = d.mesh.warn!
    const bossAlive = !!this.boss && this.boss.state !== 'dead'
    const t = this.time
    // The level eases toward live, so the power-down is a fade, not a cut.
    fx.level += ((bossAlive ? 1 : 0) - fx.level) * Math.min(1, dt * 1.5)
    const a = fx.level
    for (let k = 0; k < fx.beacons.length; k++) fx.beacons[k]!.rotation.y += dt * 4.4 * a * (k ? -1 : 1)
    const flash = 0.5 + 0.5 * Math.sin(t * 8.8)
    fx.beamMat.opacity = 0.5 * a
    fx.domeMat.color.setRGB(0.55 + 0.45 * flash * a, 0.1 + 0.08 * flash * a, 0.14)
    // The red eye: a short blink every 1.6 s; dim and still once he has fallen
    fx.eyeMat.color.setScalar(eyeBlink(t, a))
    fx.floorMat.opacity = (0.45 + 0.2 * Math.sin(t * 2.4)) * a
    // Dr. Vex's screen: a signal that glitches now and then, going dark
    // once his Core Master has fallen.
    const glitch = Math.sin(t * 13.7) > 0.93 || Math.sin(t * 3.1 + 1.3) > 0.985
    fx.screenMat.opacity = (0.25 + 0.75 * a) * (glitch ? 0.35 : 1)
    // Lit and breathing (the texture is a deep red: > 1 brightens it on the
    // unlit material); the glitch washes it out.
    fx.screenMat.color.setScalar(glitch ? 1.9 : 1.25 + 0.2 * Math.sin(t * 2.6))
    fx.glowMat.opacity = (0.4 + 0.2 * Math.sin(t * 2.6 + 0.8)) * a * (glitch ? 1.4 : 1)
    // What only the corridor sees is not drawn from behind the gate (six draws
    // in the arena, 2026-12-29).
    fx.front.visible = d.mesh.root.worldToLocal(_gate.copy(this.camera.position)).z * fx.approach > 0
    if (fx.front.visible) {
      // The pulse runs from the far chevron to the gate: "in there".
      for (let k = 0; k < 3; k++) fx.chevron(k, (0.18 + 0.7 * Math.max(0, Math.sin(t * 4.2 + k * 1.1))) * a)
    }
    if (!this.bossWarned && bossAlive && !this.bossStarted && hud.phase === 'play') {
      const p = this.player
      if (Math.hypot(d.x - p.x, d.z - p.z) < 9 && hasLineOfSight(this.nav, p.x, p.z, d.x, d.z)) {
        this.bossWarned = true
        this.sfx('bossWarn', d.x, d.z)
        this.sayBossAhead()
        this.sayWeakness()
        this.shake(0.12)
        pushHud({ t: 'flash', color: '#ff3040', strength: 0.16 })
      }
    }
  }

  /**
   * Portal culling. In the labyrinth the walls stand 4.2 m against a 1.6 m
   * eye, so the only way to see into another room is through a door.
   * Visible = the room the player stands in, then out through every door
   * that is open (even a crack) AND on screen, up to PORTAL_DEPTH doors deep;
   * a shut door is opaque. Those rooms are drawn in FULL.
   *
   * A terrain map's rooms also see over their walls (taller next door, open
   * sides over the sky, the gap over a door): `world/roomSight.ts`. Off the
   * sky levels (`Terrain.clouds`: Sky Docks, Rotor, Neon) what shows of such
   * a room over a wall top is its walls and floors, so it is drawn as its
   * SHELL only (one draw: no decor, no outlines, no props, no idle machine),
   * and only while it is on screen (PERF-LEDGER 2026-12-17: the tutorial drew
   * 7–10 of its 17 rooms in full, 100–175 draws on a weak device). The sky
   * levels, whose islands stand in the open with no wall between them, keep
   * drawing every room in sight in full.
   *
   * Over the walls (the beam-in from 7 m, the exit's rising drone, a debug
   * camera) every room on screen is drawn in full. Fog distance caps all of
   * it. Enemies in a hidden room are hidden with it (sparing their skinning);
   * in a shell room only an awake one shows.
   */
  /** A lesson panel is on screen (last culling pass's frustum): one that is
   *  not keeps its last frame and costs no redraw or upload. */
  private screenInView(o: Object3D): boolean {
    if (SCREENS_ALWAYS) return true
    _portal.center.copy(o.position)
    o.parent?.localToWorld(_portal.center)
    _portal.radius = 2.5
    return _frustum.intersectsSphere(_portal)
  }

  /** Show or hide room `i`'s outline meshes (listed once per build of it). */
  private roomOutlines(i: number, on: boolean): void {
    const g = this.level.rooms[i]!
    let e = this.outlineLists[i]
    if (!e || e.n !== g.children.length) {
      const list: Mesh[] = []
      g.traverse(o => {
        const m = (o as Mesh).material as { uniforms?: { uThickness?: unknown } } | undefined
        if ((o as Mesh).isMesh && m?.uniforms?.uThickness) list.push(o as Mesh)
      })
      for (const m of list) m.layers.mask = 1
      e = this.outlineLists[i] = { n: g.children.length, list, on: true }
    }
    if (e.on === on) return
    e.on = on
    // By its layer, not `visible`: the game hides some outlines itself (a
    // broken secret wall), and those must stay hidden when this shows them.
    for (const m of e.list) m.layers.mask = on ? 1 : 0
  }

  /** Show or hide the small things that stand in room `i` (capsules, levers,
   *  lamps, signs): what is wider than SMALL_R stays (bridges, lifts, walls). */
  private roomSmall(i: number, on: boolean): void {
    const g = this.level.rooms[i]!
    let e = this.smallLists[i]
    if (!e || e.n !== g.children.length) {
      if (e && !e.on) for (const m of e.list) m.layers.mask = 1
      const list: Mesh[] = []
      for (const c of g.children) {
        if ((c as Mesh).isMesh) continue
        const own: Mesh[] = []
        let wide = false
        c.updateWorldMatrix(true, true)
        _small.makeEmpty()
        c.traverse(o => {
          const m = o as Mesh
          if (!m.isMesh) return
          own.push(m)
          if ((o as { isInstancedMesh?: boolean }).isInstancedMesh) wide = true
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
          _small.union(_smallOne.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld))
        })
        if (!wide && own.length && (c.userData.small || _small.getBoundingSphere(_portal).radius < SMALL_R)) list.push(...own)
      }
      e = this.smallLists[i] = { n: g.children.length, list, on: true }
    }
    if (e.on === on) return
    e.on = on
    // (Its ink is out before it is: `LITE_INK_FAR`)
    for (const m of e.list) if (on || m.layers.mask) m.layers.mask = on ? 1 : 0
    // (Listed again with the outlines, which this may have switched on)
    if (on) this.outlineLists[i] = undefined
  }

  /** Where the rooms in view were last worked out from (x, z, yaw, room, phase). */
  private readonly culled = { x: NaN, z: 0, yaw: 0, phase: '' }

  /** A weak device works the rooms in view out on every second picture, unless
   *  the view has really changed: turned, gone far, a door on the move. */
  private cullDue(): boolean {
    const p = this.player
    const c = this.culled
    if (leanOn('small') && this.beat & 1 && hud.phase === 'play' && c.phase === 'play' &&
      Math.abs(p.yaw - c.yaw) < 0.05 && Math.hypot(p.x - c.x, p.z - c.z) < 1 && !this.doors.some(d => d.opening)) return false
    c.x = p.x
    c.z = p.z
    c.yaw = p.yaw
    c.phase = hud.phase
    return true
  }

  private updateRoomCulling(): void {
    const p = this.player
    const far = this.theme.fogFar + 6
    const inkFar = this.farPlain ? LITE_INK_FAR : INK_FAR
    const lv = this.level
    lv.showTrim?.(trimFits())
    if (bareTier()) lv.hideBelts?.()
    const n = lv.rooms.length
    const vis = this.roomVis
    const cam = this.camera
    cam.updateMatrixWorld()
    _pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    _frustum.setFromProjectionMatrix(_pv)
    const W = this.map.w
    const cellOwner = (x: number, z: number): number => lv.owner[Math.floor(z / CELL) * W + Math.floor(x / CELL)] ?? -1
    const here = cellOwner(p.x, p.z)
    // The exit's camera is off Flux's shoulder, maybe in the next room or
    // the corridor: the view is seen from both.
    const cine = hud.phase === 'beamOut'
    const camHere = cine ? cellOwner(cam.position.x, cam.position.z) : -1
    const topOf = (o: number): number => (this.climb && o >= 0 ? this.climb.t.wallTop[o] ?? WALL_H : WALL_H)
    /** A room's bounds on screen (with a little slack for its wall tops). */
    const onScreen = (r: number): boolean => {
      const bb = lv.bounds[r]
      if (!bb) return true
      _portal.center.set(bb.x, WALL_H, bb.z)
      _portal.radius = bb.r + CELL
      return _frustum.intersectsSphere(_portal)
    }
    // Portals only hold while the eye is below the wall tops: the beam-in
    // drops from 7 m and the exit's drone rises out of the level, and from up
    // there every room is in plain sight. Off the grid for a frame (a
    // knock-back into a corner) or a debug camera: show all too.
    const wallTop = Math.max(topOf(here), camHere >= 0 ? topOf(camHere) : 0)
    const overWalls = cam.position.y > wallTop - 0.5 || !!this.debugCam
    // The sky levels (Sky Docks, Rotor, Neon) see far and draw what they see
    // in full; every other map draws the rooms beyond the next door, and the
    // rooms seen over the walls, as shells (#perf-Analysis 2026-12-19).
    // (On the weakest settings they too: from the pad of the Sky Docks the
    // whole level was drawn with every crate in it, 2026-12-30.)
    const wide = (!!this.map.terrain?.clouds && (WIDE_LEGACY || !bareTier())) || SIGHT_LEGACY
    // On a round room's floor (`roundRoom.ts`) its walls hide everything but
    // what shows through its doors: not the city and its traffic, no room over
    // the walls, not its own walls' backs (owner, 2026-12-26).
    const shut = !ARENA_LEGACY && !overWalls && !cine && inRoundRoom(this.map, p.x, p.z)
    this.city?.setShown(!shut && !bareTier())
    lv.showOutside?.(!shut)
    if (here < 0 || overWalls || NO_PORTAL) {
      if (NO_PORTAL || SIGHT_LEGACY || here < 0 || this.debugCam) vis.fill(ROOM_FULL)
      else {
        // Up over the walls (the beam-in's drop, the exit's rise): Flux's room
        // and those through its doors in full, the rest on screen as shells.
        for (let i = 0; i < n; i++) vis[i] = i === here ? ROOM_FULL : onScreen(i) ? (wide ? ROOM_FULL : ROOM_SHELL) : ROOM_HIDDEN
        if (!wide) for (const d of this.doors) {
          if (d.from === here && vis[d.to] === ROOM_SHELL) vis[d.to] = ROOM_FULL
          else if (d.to === here && vis[d.from] === ROOM_SHELL) vis[d.from] = ROOM_FULL
        }
      }
    } else {
      vis.fill(ROOM_HIDDEN)
      vis[here] = ROOM_FULL
      if (camHere >= 0) vis[camHere] = ROOM_FULL
      // (The tutorial's start pad drew the room through its door and nothing
      // more until 2026-12-28. The Charge room's door opens at once now: past
      // it, seen from the pad, was the open sky.)
      const added = this.cullAdded
      for (let hop = 0; hop < PORTAL_DEPTH; hop++) {
        added.length = 0
        for (const d of this.doors) {
          if (d.open <= 0.01 && !d.opening) continue
          const a = vis[d.from]!
          const b = vis[d.to]!
          // Only on from a room the portals reached into one they have not.
          if ((a === ROOM_HIDDEN) === (b === ROOM_HIDDEN)) continue
          _portal.center.set(d.x, d.y + WALL_H / 2, d.z)
          _portal.radius = CELL * 0.85
          const standingIn = Math.hypot(d.x - p.x, d.z - p.z) < CELL
            || (cine && Math.hypot(d.x - cam.position.x, d.z - cam.position.z) < CELL)
          if (!standingIn && !_frustum.intersectsSphere(_portal)) continue
          added.push(a !== ROOM_HIDDEN ? d.to : d.from)
        }
        if (!added.length) break
        const as = hop === 0 || wide ? ROOM_FULL : ROOM_SHELL
        for (const r of added) vis[r] = as
      }
      // Over the walls: the sky levels in full, every other map as shells.
      const over = wide ? ROOM_FULL : ROOM_SHELL
      const sight = this.sight
      // (Behind a shut door the next room's walls: they fill the notches of its leaves)
      if (shut) for (const d of this.doors) {
        const o = d.from === here ? d.to : d.to === here ? d.from : -1
        if (o >= 0 && vis[o] === ROOM_HIDDEN && onScreen(o)) vis[o] = ROOM_SHELL
      }
      if (!shut) for (const from of [here, camHere]) {
        if (from < 0) continue
        for (const r of sight[from] ?? []) if (vis[r] === ROOM_HIDDEN && (SIGHT_LEGACY || onScreen(r))) vis[r] = over
      }
    }
    const shells = lv.shells
    for (let i = 0; i < n; i++) {
      const bb = lv.bounds[i]!
      const inFog = Math.hypot(bb.x - p.x, bb.z - p.z) - bb.r < far
      const v = inFog ? vis[i]! : ROOM_HIDDEN
      lv.rooms[i]!.visible = v === ROOM_FULL
      if (shells) shells[i]!.visible = v !== ROOM_HIDDEN
      else if (v === ROOM_SHELL) lv.rooms[i]!.visible = true
      // A room's outlines: not past the distance where the line is thinner
      // than half a pixel; on the quality ladder's first rung only where Flux is.
      if (v === ROOM_FULL && !LADDER_LEGACY) {
        const edge = Math.hypot(bb.x - p.x, bb.z - p.z) - bb.r
        if (this.farPlain) {
          const small = i === here || edge < LITE_SMALL_FAR
          if (!small || this.smallLists[i]?.on === false) this.roomSmall(i, small)
        }
        const ink = i === here || (qualityStep() < 1 && (FAR_INK || edge < inkFar))
        if (!ink || this.outlineLists?.[i]?.on === false) this.roomOutlines(i, ink)
      }
    }
    if (here !== this.ladderRoom) {
      this.ladderRoom = here
      ladderRoomEntry()
    }
    // A door stands between two rooms, at the scene root: drawn while either
    // of them is drawn (a shell too: its wall would show a hole). Seven draw calls a door (a boss gate fifteen),
    // and the doors of every room behind the walls were all drawn every frame.
    // No distance cut of its own (owner, 2026-12-21): past the fog the wall
    // round it was still drawn, so the doorway showed as a hole onto the sky
    // (the Charge room's way out, seen from the start pad, read as open).
    for (const d of this.doors) {
      d.mesh.root.visible = shut ? vis[d.from] === ROOM_FULL || vis[d.to] === ROOM_FULL
        : vis[d.from] !== ROOM_HIDDEN || vis[d.to] !== ROOM_HIDDEN
      // Each by itself: they share their meshes, which are in view as soon as
      // one of them is (2026-12-29: up to nine doors behind the camera).
      if (d.mesh.root.visible && !FAR_LEGACY) {
        _portal.center.set(d.x, d.y + WALL_H / 2, d.z)
        _portal.radius = CELL * 1.3
        d.mesh.root.visible = _frustum.intersectsSphere(_portal)
      }
      const line = !this.farPlain || Math.hypot(d.x - p.x, d.z - p.z) < LITE_INK_FAR
      d.mesh.ink = line
      if (d.frame) {
        d.frame.visible = d.mesh.root.visible
        d.frame.userData.plain = !line
      }
    }
    this.level.syncFrames?.()
    this.doorBatch?.sync()
    this.climb?.cull(vis, this.view ??= {
      seen: (x, y, z, r) => {
        _portal.center.set(x, y, z)
        _portal.radius = r
        return _frustum.intersectsSphere(_portal)
      },
      away: (x, z) => Math.hypot(x - this.player.x, z - this.player.z),
      ink: inkFar
    })
    const lift = this.chestLift
    if (lift && !LIFT_CULL_LEGACY) lift.show(vis[cellOwner(lift.x, lift.z)] === ROOM_FULL)
    for (const e of this.enemies) {
      const alive = !e.shattered && (e.state !== 'dead' || e.deathT < 0.2)
      const away = Math.hypot(e.x - p.x, e.z - p.z)
      const near = away < (this.farPlain && !e.awake && !e.boss ? Math.min(far, LITE_IDLE_FAR) : far)
      const o = cellOwner(e.x, e.z)
      const seen = o < 0 || vis[o] === ROOM_FULL || (vis[o] === ROOM_SHELL && (e.awake || !!e.boss))
      e.root.visible = alive && (!e.offstage || e.hang !== undefined) && !e.buried && near && seen
      e.shadow.visible = e.root.visible
      // (By its layer: `visible` is the hit flash's and the cloak's)
      if (e.rig.outline) e.rig.outline.layers.mask = FAR_INK || away < inkFar ? 1 : 0
    }
    const red = this.crimson?.he
    if (red) {
      const o = cellOwner(red.x, red.z)
      red.cull(red.air || o < 0 || vis[o] === ROOM_FULL)
    }
  }

  /** A right-side press is FIRE whenever play allows a shot — in a fight or
   *  not, a target in the sights or not (playtest 2026-10-08: out of the
   *  auto-aim a press only looked, so a charge could not even be started). */
  wantsFire(): boolean {
    return hud.phase === 'play'
  }

  // ─── Taps: interact ──────────────────────────────────────────────────────

  /** A tap on a chest, a stranded bot or a locked door in reach opens it.
   *  Nothing else: there is no tap-to-walk any more (an FPS moves on the
   *  left stick; a tap that walked fought every look and every shot). */
  private handleTaps(): void {
    if (hud.phase !== 'play') return
    for (const tap of this.input.taps) {
      const hit = this.tappedObject(tap.x, tap.y)
      if (hit && this.interact && this.interact.ref === hit.ref) this.doInteract()
    }
  }

  private tappedObject(sx: number, sy: number): { ref: unknown; x: number; z: number } | null {
    const pt = { x: 0, y: 0, visible: false }
    let best: { ref: unknown; x: number; z: number } | null = null
    let bestD = 70
    const p = this.player
    const consider = (ref: unknown, x: number, y: number, z: number) => {
      if (Math.hypot(x - p.x, z - p.z) > 26) return
      this.project(x, y, z, pt)
      if (!pt.visible) return
      const d = Math.hypot(pt.x - sx, pt.y - sy)
      if (d < bestD && hasLineOfSight(this.nav, p.x, p.z, x, z)) { bestD = d; best = { ref, x, z } }
    }
    // A chest on another floor (a ledge overhead) is not the tap's: it falls
    // through to the floor under the finger.
    for (const c of this.objects.chests) if (!c.opened && Math.abs(c.y - p.y) < CHEST_DY) consider(c, c.x, c.y + 0.6, c.z)
    const n = this.objects.npc
    if (n && !n.rescued) consider(n, n.x, 0.8, n.z)
    if (!this.bossStarted) for (const d of this.doors) if (d.locked && !d.held) consider(d, d.x, d.y + 1.6, d.z)
    return best
  }

  // ─── HUD mirror (≤ 15 Hz) ────────────────────────────────────────────────

  /** `since`: seconds since the last time (a slow phone's are far apart). */
  private writeHud(since = 1 / 15): void {
    this.syncFreezeHud()
    const tr = this.training
    hud.trainId = tr.id ?? ''
    hud.trainPhase = tr.phase
    // The first mission's checklist: every lesson this map teaches.
    if (this.setup.tutorial) {
      let sig = ''
      for (const id of TUTORIAL_TRAINING) {
        if (this.lessonSpots.has(id)) sig += `${id}${tr.done.has(id) ? 1 : 0}${tr.id === id ? 'c' : ''};`
      }
      if (sig !== this.checklistSig) {
        this.checklistSig = sig
        hud.checklist = TUTORIAL_TRAINING.filter(id => this.lessonSpots.has(id))
          .map(id => ({ id, done: tr.done.has(id), current: tr.id === id }))
      }
    // Every later mission: none. It used to stay up from the tutorial, five
    // ticks down the right edge of mission 2 (playtest 2026-10-07).
    } else if (hud.checklist.length) hud.checklist = []
    const c = this.combat
    hud.hp = Math.max(0, c.hp)
    hud.maxHp = c.maxHp
    hud.we = c.we
    hud.maxWe = c.maxWe
    hud.power = c.power
    hud.maxPower = c.maxPower
    hud.bolts = profile.bolts
    hud.level = profile.level
    hud.xp01 = xp01()
    hud.tanks = profile.inv.tanks
    hud.tanksMax = this.stats.tanksMax
    hud.blockHeld = c.blocking
    // Coach glyphs: only re-assigned when something visible changed.
    const views: HintView[] = this.coach.views()
    const sig = views.map(v => `${v.id}${v.family}${v.count}/${v.goal}${v.flash}${v.done ? 'd' : ''}${v.urgent ? 'u' : ''}${v.alarm ? 'a' : ''}`).join(',')
    if (sig !== this.hintsSig) {
      this.hintsSig = sig
      hud.hints = views
    }
    if (hud.keysAlarm !== this.coach.keysAlarm) hud.keysAlarm = this.coach.keysAlarm
    if (hud.strafeAlarm !== this.coach.strafeAlarm) hud.strafeAlarm = this.coach.strafeAlarm
    hud.slideReady = c.slideCd <= 0 && c.power >= this.stats.slideCost
    const pulse = this.time < this.slidePulseUntil
    if (hud.slidePulse !== pulse) hud.slidePulse = pulse
    hud.slidePowerLow = c.slideCd <= 0 && c.power < this.stats.slideCost
    hudLive.slideCd = c.slideCd
    // Which hand is playing, and whether the mouse still needs capturing.
    hud.device = this.input.device
    hud.lookMode = this.input.lockRefused ? 'drag' : 'lock'
    // Not while the bot drives: the mouse is the player's then, nothing to capture.
    hud.pointerFree = !botHook.driver && this.input.device === 'mouse' && !this.input.locked && !this.input.lockRefused
    const lv = this.lessons.view()
    const lsig = lv ? `${lv.id}${lv.nudge}${lv.done ? 'd' : ''}${lv.slot}` : ''
    if (lsig !== this.lessonSig) {
      this.lessonSig = lsig
      hud.lesson = lv
    }
    // Objective line + compass
    const ob = this.objects.objective
    // The tutorial: the walkthrough's step of the moment, not the boss.
    const step = this.walk?.objective() ?? null
    // The cliff hall between two gates: its two machines (not the boss beyond).
    const hall = !step && this.setup.tutorial ? this.climb?.objective(this.player) ?? null : null
    hud.objectiveKey = step ? `objective.walk.${step}` : hall ? `objective.hall.${hall}` : `objective.${objectiveLine(ob.template)}`
    let objParams: Record<string, string | number> = {
      n: ob.progress, total: ob.count,
      target: this.quest?.target ? (ob.template === 'kill' ? `enemyPlural.${this.quest.target}` : `enemy.${this.quest.target}`) : ''
    }
    // Vex down is not the end while the Grand Master still stands; a Master
    // down is not either while its copied weapon is still to learn (#110):
    // the objective is the lesson room behind the arena.
    hud.objectiveDone = ob.done && (!this.finale || this.finale.state === 'done') && !this.weaponOwed
    const beamBlocked = !hud.objectiveDone || !!this.beamRefused()
    if (hud.beamBlocked !== beamBlocked) hud.beamBlocked = beamBlocked
    if (ob.done && this.weaponOwed) {
      hud.objectiveKey = 'objective.learnWeapon'
      objParams = { weapon: `weapon.${this.exitWeapon}.name` }
    }
    // Vex down, the Grand Master up: the objective names the giant (#150).
    if (ob.done && grandMasterUp(this.finale?.state ?? null)) {
      hud.objectiveKey = 'objective.grandMaster'
      objParams = { boss: 'boss.grandMaster' }
    }
    // A new params object only when one changed: each one re-translated the
    // objective card (2026-12-21 profile: it was a fresh object every step).
    const osig = `${objParams.n}|${objParams.total}|${objParams.target}|${objParams.weapon}|${objParams.boss}`
    if (osig !== this.objectiveSig) {
      this.objectiveSig = osig
      hud.objectiveParams = objParams
    }
    const it = this.interact
    hud.interactKey = !it ? '' : it.kind === 'chest' ? 'interact.chest' : it.kind === 'npc' ? 'interact.rescue' : 'interact.bossDoor'
    const p = this.player
    if (leanOn('compass')) {
      // No compass there: the level track alone, on every fourth picture
      if (hud.compass.length) hud.compass = []
      if ((this.hudWrites++ & 1) === 0) this.writeLevelProgress()
    } else this.writeCompass(ob.done)
    // Special weapon slots
    for (let i = 0; i < 2; i++) {
      const id = profile.hero.slots[i] as WeaponId | ''
      const w = hud.weapons[i]!
      if (!id) {
        w.id = ''
        continue
      }
      const cost = this.weapons.cost(id)
      w.id = id
      w.cost = cost
      w.color = WEAPONS[id].color
      w.ready = this.weapons.cooldown[i as 0 | 1] <= 0 && (c.we >= cost || (id === 'galeGuard' && this.weapons.guardT > 0))
    }
    // The borrowed weapon's button: charges, cooldown, the first-take teach
    // (which waits while a scene lesson has the stage).
    this.borrowed.writeHud(this.weapons.cooldown[2] <= 0, !!hud.lesson)
    // Boss bar: fills segment by segment during the entrance, then tracks HP
    const b = this.boss
    // (The Grand Master keeps the bar its own while it is up.)
    // (From the fight on: while it is put together, Vex's empty bar goes.)
    const giant = this.finale && this.finale.state !== 'dormant' && this.finale.state !== 'intro' && this.finale.state !== 'done'
    if (b && this.bossStarted && !giant) {
      this.bossBarT += since
      const fill = Math.min(1, this.bossBarT / (BOSS_INTRO_T * 0.7))
      hud.bossHp01 = b.state === 'dead' ? 0 : Math.min(fill, b.hp / b.maxHp)
      if (b.state === 'dead' && b.deathT > 1.6) hud.bossName = ''
    }
    hud.missionBoss = b?.bossId ?? ''
    const t = c.target
    if (t && t.state !== 'dead') {
      hud.targetName = t.nameKey
      hud.targetLevel = t.level
      hud.targetHp01 = t.hp / t.maxHp
      hud.targetElite = t.elite
      hud.targetChampion = !!t.champion
      hud.targetHidden = this.targetHidden
    } else {
      hud.targetName = ''
      hud.targetHidden = false
    }
  }

  /**
   * How far the eye eases back (m) from a wall right ahead of it: up to
   * EYE_BACK_MAX when the wall is closer than EYE_WALL_NEAR, never so far that
   * the eye would enter a wall behind. Eased, so turning along a wall glides.
   */
  private wallEyeBack(x: number, z: number, yaw: number, dt: number): number {
    const fx = -Math.sin(yaw)
    const fz = -Math.cos(yaw)
    // A wall, a pillar or a closed door's slab (the sight test's own blockers).
    const blocked = (d: number) => !hasLineOfSight(this.nav, x, z, x + fx * d, z + fz * d)
    let ahead = EYE_WALL_NEAR
    for (let d = 0.1; d < EYE_WALL_NEAR; d += 0.1) {
      if (blocked(d)) { ahead = d; break }
    }
    let want = Math.min(EYE_BACK_MAX, Math.max(0, EYE_WALL_NEAR - ahead))
    while (want > 0.02 && blocked(-(want + 0.2))) want -= 0.05
    want = Math.max(0, want)
    this.eyeBack += (want - this.eyeBack) * Math.min(1, dt * 10)
    return this.eyeBack
  }

  /** The compass's pins, and the level track with them. */
  private writeCompass(done: boolean): void {
    const p = this.player
    const marks: typeof hud.compass = []
    // The pin of the way to go: along the walk (A*, as the floor trail), not
    // straight through the walls — the walkthrough's next step, after the
    // boss its weapon lesson, elsewhere wherever the trail leads. Playtesters
    // (2026-10-06/07) followed straight-line pins into walls for minutes.
    const walkActive = !!this.walk?.active
    const goal = walkActive ? this.walk!.goal() : this.exitGoal() ?? this.trailIn.target
    const walkPin = goal ? this.pathCompassPin(goal) : null
    if (walkPin) marks.push(walkPin)
    // The tutorial's pins are the walk's next step alone: a boss pin straight
    // through the walls (the map snakes) sent playtesters back into finished rooms.
    if (!walkActive) for (const m of this.objects.compassTargets(this.enemies)) {
      // The trail's own target already has its pin, on the path (in its kind).
      if (walkPin && goal && Math.hypot(m.x - goal.x, m.z - goal.z) < 2) { walkPin.kind = m.kind; continue }
      const bearing = angDiff(Math.atan2(-(m.x - p.x), -(m.z - p.z)), p.yaw)
      marks.push({ bearing: -bearing, kind: m.kind, dist: Math.hypot(m.x - p.x, m.z - p.z) })
      if (marks.length >= 6) break
    }
    if (done) marks.push({ bearing: -angDiff(Math.atan2(-(this.map.start.x - p.x), -(this.map.start.z - p.z)), p.yaw), kind: 'exit', dist: Math.hypot(this.map.start.x - p.x, this.map.start.z - p.z) })
    hud.compass = marks
    this.writeLevelProgress()
  }

  /**
   * The level track (`components/hud/LevelProgress.vue`): how much of the walk
   * from the start to the boss room's door is behind Flux, so a player always
   * knows how far the end is (and does not quit just short of it). Walks, not
   * straight lines (the maps snake): A* as the compass. 1 once he is in the
   * boss room or the fight has begun; −1 on a map without a boss room.
   */
  private writeLevelProgress(): void {
    // (A sliver of a map, as some tests build, has no doors list.)
    const door = this.map.doors?.find(d => d.boss)
    if (!door) { hud.levelProgress = -1; return }
    const p = this.player
    const cell = Math.floor(p.z / CELL) * this.map.w + Math.floor(p.x / CELL)
    if (this.bossStarted || this.map.room[cell] === door.to) { hud.levelProgress = 1; return }
    const lean = leanOn('compass')
    if (!lean && this.time - this.progressAt < PROGRESS_REPATH) return
    this.progressAt = this.time
    const path = this.progressPath
    const here = this.map.room[cell] ?? -1
    let left = -1
    if (lean && this.progressTotal > 0 && path.n > 1) {
      // On from where he was on the last walk, however far that goes: a new
      // one (A*) only once he has left it
      const s = projectOnPath(path, p.x, p.z, this.progressS + PROGRESS_SPAN, this.progressOff, this.progressS - 8)
      if (this.progressOff.d <= PROGRESS_STRAY * 1.6) {
        this.progressS = s
        left = path.len - s
      } else if (this.time - this.progressSearchAt < PROGRESS_RESEARCH / 2) return
    } else if (this.progressTotal > 0 && here === this.progressRoom && path.n > 1 &&
        this.time - this.progressSearchAt < PROGRESS_RESEARCH) {
      // Between searches: how far along the last walk he has come.
      const s = projectOnPath(path, p.x, p.z, PROGRESS_SPAN, this.progressOff)
      if (this.progressOff.d <= PROGRESS_STRAY && s < PROGRESS_SPAN - 1) left = path.len - s
    }
    if (left < 0) {
      const dx = cellCenter(door.i)
      const dz = cellCenter(door.j)
      if (this.progressTotal < 0) {
        // Once: the whole walk, from where the mission starts.
        const s = this.map.start
        if (!buildTrailPath(this.nav, s.x, s.z, dx, dz, path) || path.len <= 0) return
        this.progressTotal = path.len
      }
      this.progressSearchAt = this.time
      this.progressRoom = here
      this.progressS = 0
      if (!buildTrailPath(this.nav, p.x, p.z, dx, dz, path)) return
      left = path.len
    }
    hud.levelProgress = Math.max(0, Math.min(1, 1 - left / this.progressTotal))
  }

  /**
   * The compass pin of the way to `g`: where the walk there turns next, about
   * COMPASS_AHEAD metres along the path, and how far that walk still is.
   * Searched every COMPASS_REPATH s (A*, as the floor trail).
   */
  private pathCompassPin(g: { x: number; z: number }): (typeof hud.compass)[number] | null {
    const p = this.player
    const path = this.compassPath
    if (this.time - this.compassSearchAt >= COMPASS_REPATH || Math.hypot(path.tx - g.x, path.tz - g.z) > 1.5) {
      this.compassSearchAt = this.time
      this.compassOk = buildTrailPath(this.nav, p.x, p.z, g.x, g.z, path)
    }
    let tx = g.x
    let tz = g.z
    let dist = Math.hypot(g.x - p.x, g.z - p.z)
    if (this.compassOk && path.n > 1) {
      const s = Math.min(path.len, projectOnPath(path, p.x, p.z) + COMPASS_AHEAD)
      let k = 1
      while (k < path.n - 1 && path.s[k]! < s) k++
      const s0 = path.s[k - 1]!
      const t = Math.max(0, Math.min(1, (s - s0) / Math.max(1e-6, path.s[k]! - s0)))
      tx = path.x[k - 1]! + (path.x[k]! - path.x[k - 1]!) * t
      tz = path.z[k - 1]! + (path.z[k]! - path.z[k - 1]!) * t
      dist = Math.max(0, path.len - projectOnPath(path, p.x, p.z))
    }
    const bearing = angDiff(Math.atan2(-(tx - p.x), -(tz - p.z)), p.yaw)
    return { bearing: -bearing, kind: 'objective', dist }
  }

  // ─── Render ──────────────────────────────────────────────────────────────

  /** The player's look input this frame (drag / captured mouse / keys).
   *  Stunned by a fumble, it is dropped (`sim/fumble.ts`). */
  private applyLook(dt: number): void {
    const p = this.player
    const inp = this.input
    const live = hud.phase === 'play' && !this.fumble.stunned && !this.chargeShow?.active
    if (live && (inp.lookDX || inp.lookDY)) {
      const s = (inp.device === 'touch' ? LOOK_TOUCH * this.touchLookMul : inp.locked ? LOOK_LOCK : LOOK_MOUSE) * this.lookSens
      // Full speed, always: the soft lock below stands aside while the
      // player is steering (it used to damp this to 35 % and pull the view
      // straight back, so in a fight the camera felt nailed down).
      p.yaw -= inp.lookDX * s
      p.pitch = Math.max(PITCH_MIN, Math.min(this.pitchMax(), p.pitch - inp.lookDY * s))
      this.coach.looked(Math.hypot(inp.lookDX, inp.lookDY) * s)
      this.manualLookAt = this.time
    }
    if (live && inp.turn) {
      const d = inp.turn * TURN_RATE * this.lookSens * Math.min(dt, 0.05)
      p.yaw -= d
      this.coach.looked(d)
      this.manualLookAt = this.time
    }
    inp.lookDX = 0
    inp.lookDY = 0
  }

  /** How far up he can look: further under a high ceiling (the Arc Spider's hall). */
  private pitchMax(): number {
    return Number.isFinite(roofAt(this.map, this.player.x, this.player.z)) ? PITCH_MAX_HALL : PITCH_MAX
  }

  /** The loop stopped or runs again (`GameMode.held`). */
  held(on: boolean): void {
    this.viewHeld = on
  }

  render(alpha: number, dt: number): void {
    const p = this.player
    const c = this.combat
    const inp = this.input
    this.applyLook(dt)

    const x = p.px + (p.x - p.px) * alpha
    const z = p.pz + (p.z - p.pz) * alpha
    // Feet height, interpolated like the position (0 on a flat map).
    const fy = p.py + (p.y - p.py) * alpha

    // Soft lock-on: ease the view toward the target (yaw + pitch) — but not
    // while, or just after, the player steers the camera themselves, and
    // never for a captured mouse: that hand aims itself, and a camera that
    // drifts under it feels broken. Nor toward a target out of sight: the
    // lock's grace holds it, but a view swung onto a wall helps nobody.
    const t = c.target
    const steering = this.time - this.manualLookAt < LOCK_RESUME
    this.levelViewT = Math.max(0, this.levelViewT - dt)
    // The target fell: a view left tipped toward it (a boss's head, a drone
    // up high) eases back level, unless the player is looking about himself.
    if (hud.phase === 'play' && this.levelViewT > 0 && !t && !steering && !inp.locked) p.pitch += (0 - p.pitch) * Math.min(1, dt * 3)
    if (hud.phase === 'play' && t && t.state !== 'dead' && (hud.combat || c.charging) && !steering && !inp.locked && !this.targetHidden && !this.lampFirst(t)) {
      const ty = t.y + (t.floor ?? 0) + t.def.aimY * (t.elite ? 1.18 : 1)
      const want = Math.atan2(-(t.x - x), -(t.z - z))
      const dist = Math.hypot(t.x - x, t.z - z)
      const wantPitch = Math.max(PITCH_MIN, Math.min(this.pitchMax(), Math.atan2(ty - (fy + EYE_H), Math.max(0.5, dist)) * 0.85))
      const rate = Math.min(1, dt * 5.5)
      p.yaw += angDiff(want, p.yaw) * rate
      p.pitch += (wantPitch - p.pitch) * Math.min(1, dt * 4)
    }

    const rr = this.rideRattle
    const bobY = Math.sin(p.bob * 2) * 0.042 * p.bobAmp + rideBump(this.rattleT) * 0.014 * rr
    const bobX = Math.cos(p.bob) * 0.028 * p.bobAmp + Math.sin(this.rattleT * 0.53) * 0.006 * rr
    let y = fy + EYE_H + bobY
    if (hud.phase === 'dead') {
      y = fy + EYE_H - Math.min(1, this.deathT * 1.5) * 0.9
    }
    if (c.slideT > 0) y -= 0.35
    // Flattened: the eye slaps down to the floor, then springs back up with
    // a wobble as he pops out.
    if (this.flatT > 0) y += (fy + flatEye(this.flatT) - y)
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.8)
    const sh = this.shakeAmt * this.shakeAmt
    const cam = this.camera
    // Face to a wall, the eye eases back from it (never into what is behind):
    // at Flux's own radius a flat toon wall filled the whole frame with one
    // colour, and playtesters took that for the camera inside the wall.
    const back = this.wallEyeBack(x, z, p.yaw, dt)
    cam.position.set(
      x + Math.cos(p.yaw) * bobX + Math.sin(p.yaw) * back + (Math.random() - 0.5) * sh * 0.2,
      y + (Math.random() - 0.5) * sh * 0.16,
      z - Math.sin(p.yaw) * bobX + Math.cos(p.yaw) * back
    )
    cam.rotation.order = 'YXZ'
    // A fumble's stun jolts the view (`sim/fumble.ts`).
    const hurtRoll = (c.hurtT > 0 ? Math.sin(this.time * 40) * 0.02 : 0) + (this.fumble.stunned ? Math.sin(this.time * 55) * 0.035 : 0)
    cam.rotation.set(p.pitch, p.yaw, Math.cos(p.bob) * 0.006 * p.bobAmp + (Math.random() - 0.5) * sh * 0.05 + hurtRoll + (c.slideT > 0 ? -0.05 : 0))
    // The exit is third person: its own camera, Flux whole, no arm cannon.
    const exiting = hud.phase === 'beamOut' && this.exit.active
    if (exiting) this.frameExit(alpha, dt)
    // A third-person freeze-frame: Flux whole, its own spring-arm camera.
    const fz = this.freeze.shot
    const frozenCam = !!fz && fz.frame !== 'fp'
    if (frozenCam) this.frameFreeze(dt)
    const cine = exiting || frozenCam
    // The beam-in opens on Flux himself, then flies into his head.
    const intro = hud.phase === 'beamIn'
    // Gameplay stopped mid beam-in (a pause, a modal, an ad): the frame held
    // is the first-person one, never a frame of the dive (playtest 2.5.1: a
    // stop mid-dive held the lens inside his helmet for 22 s).
    if (intro && !this.viewHeld) this.frameBeamIn(x, fy, z, alpha)
    else if (intro && this.exitView) {
      this.exitView.heroRoot.visible = false
      this.exitView.heroShadow.visible = false
    }
    if (this.debugCam) {
      const d = this.debugCam
      cam.position.set(d[0], d[1], d[2])
      cam.lookAt(d[3], d[4], d[5])
    }
    cam.updateMatrixWorld()
    this.level.sky.position.copy(cam.position)
    // Once play has begun, the rest of the city streams in: a few ms a frame.
    if (this.city && hud.phase === 'play' && !this.cityDone && !bareTier()) this.cityDone = this.city.stream(CITY_STREAM_MS)
    // Experiment: the still skyline baked into a backdrop once it is all in
    // and risen out of the haze (`?bake=` px a cube face, 1024 by default).
    if (CITY_BAKED && this.city && this.cityDone) {
      if (this.cityBakeAt < 0) this.cityBakeAt = this.time + 3
      else if (this.time >= this.cityBakeAt && this.cityBakeAt > 0) {
        this.cityBakeAt = 0
        const px = Number(new URLSearchParams(window.location.search).get('bake')) || 1024
        this.city.bake(getRenderer(), px)
      }
    }
    if (!bareTier()) this.city?.update(this.time, cam.position, _frustum.setFromProjectionMatrix(_pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)))
    this.city?.sinking(this.skySmoke)

    for (const e of this.enemies) {
      if (!e.root.visible && e.state !== 'dead') continue
      if (e.boss) syncBossVisual(e, alpha)
      else if (e.challenge) syncMiniBoss(e, alpha, this.time)
      else syncEnemyVisual(e, e.paceT ? farAlpha(e, alpha, this.aiDt) : alpha, this.time)
      // The climb: the machine's platform lifts it, its shadow and its ring.
      if (e.floor) {
        const lift = e.paceT && e.pfloor !== undefined ? e.pfloor + (e.floor - e.pfloor) * farAlpha(e, alpha, this.aiDt) : e.floor
        e.root.position.y += lift
        e.shadow.position.y += lift
        if (e.ring.visible) e.ring.position.y += lift
      }
      // The eye inside a body (a corpse, a sleeping crate): it is not drawn.
      nearCut(e, cam.position.x, cam.position.y, cam.position.z)
      this.syncIce(e, dt)
      if (e.frozenT > 0) e.rig.material.emissive.setRGB(0.15 + e.flash * 0.7, 0.4 + e.flash * 0.5, 0.75)
      // An enraged boss burns red (`sim/bossArena.ts`).
      else if (e.boss && this.arena?.enraged) e.rig.material.emissive.setRGB(0.55 + 0.25 * Math.sin(this.time * 9) + e.flash * 0.4, 0.06, 0.02)
    }
    this.shadows?.sync(alpha, this.time)
    this.crimson?.sync(alpha, dt, this.time)
    // (The shots flew the last step in fine slices: the picture runs on the last)
    this.system.sync(Math.max(0, 1 - (1 - alpha) * this.slices))

    this.syncViewmodel(dt)
    this.vmRoot.visible = !cine && !(intro && this.beamPose.arm <= 0)
    this.renderAtlas(dt, cine, intro)

    const r = getRenderer()
    r.clear()
    // World matrices for what is drawn only (`engine/visibleMatrices.ts`).
    if (!MATRIX_LEGACY) {
      this.scene.matrixWorldAutoUpdate = false
      updateVisibleWorld(this.scene)
    } else if (!TWOPASS_LEGACY) this.scene.traverseVisible(onePass)
    this.hideUnseen(cam)
    if (leanOn('draws')) this.syncBatches(_frustum.setFromProjectionMatrix(_pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)))
    r.render(this.scene, cam)
    this.rigSight.restore()
    if (!cine) {
      // The view model's see-through double-sided parts: one pass too.
      if (!TWOPASS_LEGACY) this.vmScene.traverseVisible(onePass)
      r.clearDepth()
      r.render(this.vmScene, this.vmCamera)
    }
    // In a Searchlight Drone's light: the screen's edge says so (its cone
    // fades out round the eye).
    hudLive.spotLit = hud.phase === 'play' && !cine ? spotWarning(this.enemies) : 0
    hudLive.flipped = this.flipT > 0 && !cine && hud.phase === 'play' && !this.combat.dead ? this.flipT / this.flipFor : 0
    hudLive.frozen = this.frozenT > 0 && !cine && hud.phase === 'play' && !this.combat.dead
    tickHudPaced(dt)
  }

  /** The machines and story figures that are out of view or wholly behind
   *  walls: not drawn in this picture (`engine/rigSight.ts`). Right before the
   *  render: their joints stand where they will be drawn. */
  private hideUnseen(cam: PerspectiveCamera): void {
    if (RIGSIGHT_LEGACY || MATRIX_LEGACY) return
    _frustum.setFromProjectionMatrix(_pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    const eye = cam.position
    // (A debug camera may stand anywhere, the walls' backs in its way)
    const walls = this.debugCam ? null : this.walls
    if (walls) for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i]!
      shutDoor(walls, i, d.open <= 0.01 && !d.opening && d.mesh.root.visible)
    }
    for (const e of this.enemies) if (e.root.visible) this.rigSight.hide(e.rig, _frustum, eye, walls)
    const red = this.crimson?.he
    if (red?.drawn) this.rigSight.hide(red.rig, _frustum, eye, walls)
    // (The Scrapper on show stands beyond the wall, in the open: the view alone)
    const cameo = this.life?.cameoRig
    if (cameo?.root.visible) this.rigSight.hide(cameo, _frustum, eye, null)
    const pup = this.life?.pupBody
    if (pup) this.rigSight.hide(pup, _frustum, eye, walls)
  }

  /**
   * Run a voiced story scene: marked seen at once, Atlas's own lines held
   * while it plays, Atlas's scene lines in his own bubble.
   */
  private playScene(beats: readonly Beat[], place: ScenePlace, seen: string | null, onEnd?: () => void): void {
    if (seen) markVexSeen(seen)
    this.storyScene?.skip()
    this.atlas?.hold(true)
    this.storyScene = new StoryScene(beats, place, {
      atlas: (key) => this.atlas?.sayNow(key.replace(/^atlas\./, '') as AtlasLine) ?? 0,
      vex: () => this.atlas?.hush(),
      onEnd: () => { this.atlas?.hold(false); onEnd?.() }
    })
  }

  /**
   * The landing's story beat: Atlas's briefing, or in its place the Volt
   * Tower hack (S8) or Vex's welcome to the Fortress (S9), once ever each.
   */
  private startStoryBeat(): void {
    const story = this.setup.quest?.kind === 'story'
    const sector = this.setup.sector
    const freed = profile.world.bosses.filter(b => b !== 'vexMk1').length
    if (story && sector === 'volt' && !vexSeen('voltHack')) {
      this.pendingScene = () => this.playScene(voltHackBeats(freed,
        () => pushHud({ t: 'flash', color: '#ff2d3f', strength: 0.55 }),
        () => pushHud({ t: 'flash', color: '#ffb43a', strength: 0.6 })), 'top', 'voltHack')
    } else if (story && sector === 'fortress' && !vexSeen('fortress')) {
      this.pendingScene = () => this.playScene(fortressBeats(), 'top', 'fortress', () => this.atlas?.event('play'))
    } else this.atlas?.event('play')
    // The sector's own beam-in line is for the first story landing there.
    if (story) markVexSeen(`sector:${sector}`)
  }

  /** The story scenes' recordings, fetched as the mission lands (a line must not wait on its file). */
  private prefetchStoryScenes(): void {
    const bid = this.boss?.bossId ?? ''
    if (bid === 'vexMk1') {
      for (const beats of [mk1IntroBeats(), mk1SignalBeats(), mk1DefeatBeats()]) prefetchScene(beats)
    } else if (VEX_BOSS_KEY[bid]) {
      prefetchScene(presentBeats(bid))
      prefetchScene(freedBeats(bid))
    }
    if (this.setup.sector === 'volt') prefetchScene(voltHackBeats(3, () => {}, () => {}))
    if (this.setup.sector === 'fortress') prefetchScene(fortressBeats())
  }

  /** The Mk-I fight: the relays-hold beat at phase 2 (S12), Atlas's element call-outs (S11). */
  private tickMk1(): void {
    const b = this.boss
    if (!b || b.bossId !== 'vexMk1' || !this.bossStarted || b.state === 'dead') return
    if (b.phase2 && !this.mk1Signal) {
      this.mk1Signal = true
      if (!vexSeen('mk1:signal')) {
        b.beatHold = MK1_SIGNAL_HOLD
        this.playScene(mk1SignalBeats(), 'title', 'mk1:signal')
      }
    }
    if (b.state === 'tele' && b.attack !== this.mk1Tele) {
      this.mk1Tele = b.attack
      const el = MK1_CALL[b.attack]
      // A late call-out is wrong: only when nobody is speaking.
      if (el && !this.mk1Called.has(el) && !this.storyScene && this.atlas && !this.atlas.line) {
        this.mk1Called.add(el)
        this.atlas.sayNow(`mk1.${el}` as AtlasLine)
      }
    } else if (b.state !== 'tele') this.mk1Tele = ''
  }

  /** Feed Atlas what it reacts to, and mirror its line to the HUD. */
  private tickAtlas(dt: number, playing: boolean): void {
    if (this.storyScene && !this.storyScene.update(dt)) this.storyScene = null
    if (this.pendingScene && !this.storyScene && !this.atlas?.line) {
      const start = this.pendingScene
      this.pendingScene = null
      start()
    }
    this.tickMk1()
    if (!this.atlas) return
    const k = this.atlasTick
    const p = this.player
    k.playing = playing
    k.combat = hud.combat
    k.hp01 = this.combat.hp / this.combat.maxHp
    k.tanks = profile.inv.tanks
    k.we01 = profile.hero.slots[0] || profile.hero.slots[1] ? hud.we / Math.max(1, hud.maxWe) : -1
    k.level = profile.level
    k.objectiveDone = hud.objectiveDone
    k.trapNear = -1
    k.plateNear = false
    k.trapKind = ''
    // The tutorial teaches the Repair Gel itself: no health warnings over that lesson, or before it.
    k.hpMuted = !!this.setup.tutorial && !this.training.done.has('gel')
    this.traps.traps.forEach((s, i) => {
      if (s.stage === 'spent') return
      const d = Math.hypot(s.spot.x - p.x, s.spot.z - p.z)
      if (s.spot.plate) { if (d < 5) k.plateNear = true } else if (d < 8 && k.trapNear < 0) { k.trapNear = i; k.trapKind = s.spot.kind }
    })
    // A rescue job: the worker-bot's faint signal, once he is near.
    const npc = this.objects.npc
    if (playing && npc && !npc.rescued && this.setup.quest?.template === 'rescue' &&
      Math.hypot(npc.x - p.x, npc.z - p.z) < 12) this.atlas.say('hint.rescue')
    this.atlas.update(dt, k)
    const key = this.atlas.line ? atlasKey(this.atlas.line.id) : ''
    if (key !== hud.atlasKey) {
      hud.atlasKey = key
      hud.atlasGold = key.startsWith('atlas.train.')
      if (key) hud.atlasSeq++
    }
  }

  /**
   * Place Atlas for this frame. In play: in the viewmodel layer, eased from
   * out of sight (above and behind the left shoulder) into the top left of
   * the view by the director's `peek`. In the beam-in and the exit: in the
   * world, at Flux's shoulder (`frameBeamIn` / `frameExit` aim it). And
   * where its speech bubble goes.
   */
  private renderAtlas(dt: number, cine: boolean, intro: boolean): void {
    if (!this.atlas || !this.atlasVm || !this.atlasWorld) return
    const t = this.time
    const talk = this.atlas.line ? 1 : 0
    const vc = this.vmCamera
    const peek = this.atlas.peek
    const d = 1.3
    const ty = Math.tan((vc.fov * Math.PI) / 360)
    const tx = ty * vc.aspect
    // In view: in from the top-left corner, under the status cards (lower
    // and smaller on a tall screen).
    const portrait = vc.aspect < 1
    // A lesson intro (gold line): Atlas FLIES in, from off the top right in
    // an arc to its spot, and back out the same way — the playtesters never
    // noticed the usual slide-in from the corner.
    if (hud.atlasGold) this.atlasSwoop = true
    else if (peek < 0.02) this.atlasSwoop = false
    const spotX = -1.55 + (portrait ? 0.97 : 1.0)
    const spotY = 1.35 - (portrait ? 1.13 : 0.93)
    const e = 1 - (1 - peek) * (1 - peek)
    const nx = this.atlasSwoop ? 1.7 + (spotX - 1.7) * e : -1.55 + (portrait ? 0.97 : 1.0) * peek
    const ny = this.atlasSwoop ? 1.5 + (spotY - 1.5) * e + Math.sin(e * Math.PI) * 0.35 : 1.35 - (portrait ? 1.13 : 0.93) * peek
    const vm = this.atlasVm
    // The tutorial's rescue (`TUTORIAL_RESCUE`): Atlas swoops in from the top
    // right to the middle of his view, close and big, and works on him.
    const rescue = this.atlasRescueT > 0 ? Math.min(1, (TUTORIAL_RESCUE - this.atlasRescueT) / 0.6) : -1
    vm.root.visible = !cine && !intro && (peek > 0.01 || rescue >= 0)
    if (vm.root.visible && rescue >= 0) {
      const r = 1 - (1 - rescue) * (1 - rescue)
      const rx = 1.7 + (0.12 - 1.7) * r
      const ry = 1.5 + (0.22 - 1.5) * r + Math.sin(r * Math.PI) * 0.35
      vm.root.position.set(rx * tx * d, ry * ty * d + Math.sin(t * 6) * 0.03, -d)
      vm.root.scale.setScalar(portrait ? 0.6 : 0.8)
      vm.root.lookAt(0, 0, 0)
      animateAtlas(vm, t, 1)
      hudLive.atlasX = (rx + 1) / 2
      hudLive.atlasY = (1 - ry) / 2
      hudLive.atlasIn = true
    } else if (vm.root.visible) {
      vm.root.position.set(nx * tx * d, ny * ty * d + Math.sin(t * 1.9) * 0.02, -d)
      vm.root.scale.setScalar(portrait ? 0.42 : 0.55)
      // Facing Flux (the camera), turned a touch toward the middle.
      vm.root.lookAt(0, 0, 0)
      vm.root.rotateY(0.3)
      animateAtlas(vm, t, talk)
      hudLive.atlasX = (nx + 1) / 2
      hudLive.atlasY = (1 - ny) / 2
      hudLive.atlasIn = peek > 0.5
    }
    const w = this.atlasWorld
    w.root.visible = (cine || intro) && this.atlasWorldSet
    if (w.root.visible) {
      w.root.position.copy(this.atlasWorldAt)
      w.root.position.y += Math.sin(t * 2.1) * 0.05
      w.root.lookAt(this.camera.position.x, w.root.position.y, this.camera.position.z)
      animateAtlas(w, t, talk)
      _v.copy(w.root.position).project(this.camera)
      hudLive.atlasX = (_v.x + 1) / 2
      hudLive.atlasY = (1 - _v.y) / 2 - 0.04
      hudLive.atlasIn = _v.z < 1 && Math.abs(_v.x) < 1 && Math.abs(_v.y) < 1
    } else if (!vm.root.visible) hudLive.atlasIn = false
    if (!cine && !intro) this.atlasWorldSet = false
    void dt
  }

  /** Aim the world Atlas at Flux's shoulder (local offset from his root),
   *  following with a little lag once it is out. */
  private followAtlas(hero: Object3D, dt: number, snap: boolean): void {
    if (!this.atlasWorld) return
    _v.set(0.62, 1.45, -0.15).applyQuaternion(hero.quaternion).add(hero.position)
    if (snap || !this.atlasWorldSet) this.atlasWorldAt.copy(_v)
    else this.atlasWorldAt.lerp(_v, 1 - Math.exp(-dt * 6))
    this.atlasWorldSet = true
  }

  /**
   * A frame of the beam-in (`sim/beamIn.ts`) at the render's point between
   * two steps: Flux forming in the pad's column and landing, and the camera
   * that frames him and then dives into his head. (x, fy, z): his feet.
   */
  private frameBeamIn(x: number, fy: number, z: number, alpha: number): void {
    const v = this.exitView
    if (!v) return
    const t = this.beamPrevT + (this.phaseT - this.beamPrevT) * alpha
    const o = beamInPose(t, this.beamPose)
    const p = this.player
    const pad = this.pad.root.position
    const plate = Math.abs(floorAt(this.nav, pad.x, pad.z) - fy) < 0.5 ? padPlateLift(pad.x, pad.z, x, z) : 0
    // ── Flux ──
    const hr = v.heroRoot
    hr.visible = o.body
    hr.position.set(x, fy + plate + o.drop, z)
    hr.quaternion.setFromAxisAngle(_up, p.yaw + Math.PI)
    hr.scale.set(o.sx, o.sy, o.sx)
    const rig = v.hero
    if (o.drop > 0.02 || o.crouch > 0) animateHeroHop(rig, o.crouch, o.drop > 0.02 ? 0.35 * (1 - o.drop / BEAM_IN_DROP) : 0, t)
    else animateHeroIdle(rig, t)
    v.heroShadow.visible = o.body
    v.heroShadow.position.set(x, fy + plate + 0.035, z)
    // Atlas beams in with him, at his shoulder once he has landed.
    if (t >= BEAM_IN_LAND - 0.25) this.followAtlas(hr, 1 / 60, true)
    this.atlasWorld?.root.scale.setScalar(Math.min(1, Math.max(0.05, (t - (BEAM_IN_LAND - 0.25)) / 0.3)))
    v.heroShadow.scale.setScalar(Math.max(0.35, 1 - o.drop * 0.2))
    // ── The camera ──
    // From the floor the first-person eye stands on, so the dive ends exactly
    // at that eye; the plate only lifts what the lens looks at.
    const sh = this.beamCam.frame(this.cine, x, fy, z, p.yaw, p.pitch, o.dive, o.drop + plate)
    // A lens at his head never sees the inside of it (`BODY_CLEAR`).
    if (lensInBody(sh.x, sh.z, x, z)) hr.visible = false
    const cam = this.camera
    cam.position.set(sh.x, sh.y, sh.z)
    cam.lookAt(sh.tx, sh.ty, sh.tz)
  }

  /**
   * A frame of the exit (`sim/exitRun.ts`), at the render's point between
   * two steps: the drone and Flux posed, their shadows on the floor, and the
   * cutscene camera (kept out of the walls by `sim/cineCam.ts`).
   */
  private frameExit(alpha: number, dt: number): void {
    const run = this.exit
    const v = this.exitView
    if (!v) return
    const t = run.ptime + (run.time - run.ptime) * alpha
    const o = run.sample(t, this.exitPose)
    // ── The drone ──
    const dr = v.drone
    dr.root.visible = true
    dr.root.position.set(o.dx, o.dy, o.dz)
    dr.root.rotation.y = o.dyaw
    poseExitDrone(dr, t, o.spin, o.dpitch, o.droll, o.thrust)
    const gy = floorAt(this.nav, o.dx, o.dz)
    const lift = o.dy - gy
    v.droneShadow.visible = gy > -50 && lift < 8
    v.droneShadow.position.set(o.dx, gy + 0.03, o.dz)
    v.droneShadow.scale.setScalar(1.05 + lift * 0.08)
    // ── Flux ──
    const hr = v.heroRoot
    hr.visible = true
    hr.position.set(o.hx, o.hy, o.hz)
    if (o.mode === 'ride') {
      // On the deck he banks with it (its tilt pivots under his feet).
      _e.set(o.dpitch, o.dyaw, o.droll, 'YXZ')
      hr.quaternion.setFromEuler(_e).multiply(_qy.setFromAxisAngle(_up, o.hyaw - o.dyaw))
    } else {
      hr.quaternion.setFromAxisAngle(_up, o.hyaw)
    }
    const rig = v.hero
    if (o.mode === 'walk') {
      const m = v.motion
      m.walk = o.walk
      m.phase = o.stride
      m.fwd = 1
      m.side = 0
      m.dash = 0
      animateHeroWalk(rig, m, t)
    } else if (o.mode === 'stand') {
      animateHeroIdle(rig, t)
      pose(rig, 'kneeL')
      pose(rig, 'kneeR')
      heroFeet(rig)
      pose(rig, 'head', o.look, Math.sin(t * 0.7 + 0.5) * 0.06, 0)
    } else {
      animateHeroHop(rig, o.crouch, o.tuck, t)
      if (o.cheer >= 0) animateHeroVictory(rig, o.cheer)
    }
    easeHero(rig, dt)
    // Atlas rides out with him, at his shoulder.
    this.atlasWorld?.root.scale.setScalar(1)
    this.followAtlas(hr, dt, false)
    const fy = floorAt(this.nav, o.hx, o.hz)
    v.heroShadow.visible = o.mode !== 'ride' && fy > -50
    v.heroShadow.position.set(o.hx, fy + 0.035, o.hz)
    // ── The camera ──
    const cam = this.camera
    const sh = this.exitCam.frame(this.cine, run, o, t, dt, cam.aspect, fovForAspect(cam.aspect))
    cam.position.set(sh.x, sh.y, sh.z)
    cam.lookAt(sh.tx, sh.ty, sh.tz)
    if (Math.abs(cam.fov - sh.fov) > 0.01) {
      cam.fov = sh.fov
      cam.updateProjectionMatrix()
    }
  }

  /** A frame of a third-person freeze-frame: Flux's rig where he stands,
   *  reacting to what holds him, and the director's camera. */
  private frameFreeze(dt: number): void {
    const s = this.freeze.shot
    const v = this.exitView
    if (!s || !v) return
    const t = this.freeze.t
    const hr = v.heroRoot
    hr.visible = true
    // A trap's hold shakes him in place; the other shots stand him still. A
    // barrel or a press squashes him flat as a pancake, then he springs
    // back up past his size and settles (#116).
    const squashed = s.kind === 'trap' && SQUASH_HAZARDS.has(this.trapCamHazard)
    if (squashed) {
      const sy = squashY(t, s.dur)
      // Wide while flat, thin while stretched tall: the volume reads.
      const w = 1 + (1 - sy) * ((SQUASH_FLAT_W - 1) / (1 - SQUASH_FLAT_Y))
      hr.scale.set(w, sy, w)
      const from = s.dur - SQUASH_SPRING
      if (this.trapCamHazard === 'crush' && t >= from - SQUASH_LIFT) {
        this.climb?.liftCrusherNear(s.hx, s.hz, Math.min(1, (t - (from - SQUASH_LIFT)) / SQUASH_LIFT))
      }
      if (t >= from && !this.squashPopped) {
        this.squashPopped = true
        sfx('fumble')
      }
    } else hr.scale.set(1, 1, 1)
    const shake = s.kind === 'trap' && !squashed ? 0.035 : 0
    hr.position.set(
      s.hx + (shake ? (Math.random() - 0.5) * shake : 0),
      s.hy + (shake ? Math.random() * shake : 0),
      s.hz + (shake ? (Math.random() - 0.5) * shake : 0)
    )
    hr.quaternion.setFromAxisAngle(_up, s.hyaw)
    // The respawn's sink: he lies on his back and goes down into the floor.
    if (s.kind === 'sink') {
      const k = Math.min(1, t / SINK_S)
      hr.rotateX(-Math.PI / 2)
      hr.position.y = s.hy + 0.3 - k * k * 1.8
    }
    const rp = s.kind === 'rescue' ? this.poseRescue() : null
    if (rp) {
      hr.position.set(rp.x, rp.y, rp.z)
      if (rp.hang) animateHeroHop(v.hero, 0, 0.6, t)
      else animateHeroIdle(v.hero, t)
    } else animateHeroIdle(v.hero, t)
    const fy = floorAt(this.nav, s.hx, s.hz)
    v.heroShadow.visible = fy > -50 && s.hy - fy < 3
    v.heroShadow.position.set(s.hx, fy + 0.035, s.hz)
    const view = this.freeze.frame(this.cine, dt)
    if (!view) return
    const cam = this.camera
    cam.position.set(view.x, view.y, view.z)
    cam.lookAt(view.tx, view.ty, view.tz)
  }

  private syncViewmodel(dt: number): void {
    const p = this.player
    const c = this.combat
    const vm = this.vmRoot
    const beam = hud.phase === 'beamIn' ? 1 - this.beamPose.arm
      : hud.phase === 'beamOut' || hud.phase === 'dead' ? 1 : 0
    const block = c.blocking ? 1 : 0
    // Portrait screens are narrow: tuck the arm in and shrink it so it never
    // eats the right third of the view.
    const portrait = this.camera.aspect < 1
    const ax = portrait ? 0.15 : 0.25
    const ay = portrait ? -0.3 : -0.27
    // A fumble (`sim/fumble.ts`): the arm flails, jittery shakes and wobbles,
    // full for most of the panic and settling over its last 40 %.
    const tt = this.time
    const fl = Math.min(1, this.fumble.panicT / (FUMBLE_PANIC * 0.4))
    vm.position.set(
      ax + Math.cos(p.bob) * 0.012 * p.bobAmp + Math.cos(this.rattleT) * 0.019 * this.rideRattle - block * 0.05 + fl * (Math.sin(tt * 47) * 0.05 + Math.sin(tt * 29 + 1) * 0.03),
      ay + Math.abs(Math.sin(p.bob)) * 0.014 * p.bobAmp + rideBump(this.rattleT) * 0.022 * this.rideRattle - beam * 0.5 - block * 0.04 + fl * (Math.sin(tt * 39 + 2) * 0.045 + Math.abs(Math.sin(tt * 23)) * 0.03),
      -0.62 + c.recoil * 0.07 + fl * Math.sin(tt * 33) * 0.04
    )
    vm.rotation.set(
      0.05 + Math.sin(tt * 1.6) * 0.006 + c.recoil * 0.12 + fl * Math.sin(tt * 31) * 0.2,
      (portrait ? 0.16 : 0.1) + fl * Math.sin(tt * 37 + 1) * 0.22,
      fl * Math.sin(tt * 43) * 0.42
    )
    vm.scale.setScalar(portrait ? 0.62 : 0.82)
    // Charge glow: grows through lv1, flickers at full charge (the classic)
    const info = chargeInfo(c.charging ? c.charge : 0, this.stats)
    if (c.charging && info.toL1 > 0.2 && hud.phase === 'play') chargeHum(info.toL1 * 0.5 + info.toL2 * 0.5, info.level >= 2, info.level === 3)
    else chargeHum(null)
    this.chargeSparks(info, c.charging && hud.phase === 'play' && fl <= 0, dt)
    const coreMat = this.vm.coreMat
    const haloMat = this.vm.haloMat
    const charging = fl <= 0 && c.charging && (info.level === 3 || info.toL1 > 0.25)
    if (!charging) this.chargeFx.hide()
    // (Behind the cannon's rim it only shows as it swells or sputters)
    this.vm.core.visible = !charging && (fl > 0 || this.vmFlash > 0 || !leanOn('arm'))
    if (fl > 0) {
      // The muzzle sparks and sputters while the arm flails.
      coreMat.color.set(FUMBLE_SPARKS[Math.floor(tt * 24) % FUMBLE_SPARKS.length]!)
      haloMat.color.copy(coreMat.color)
      haloMat.opacity = (0.2 + Math.random() * 0.35) * fl
      this.vm.core.scale.setScalar(1 + Math.random() * 0.8 * fl)
      this.vm.halo.scale.setScalar(0.5 + Math.random() * 0.5 * fl)
    } else if (charging) {
      // The charge's own look (`fx/plasma.ts`, the intro's too): green, the
      // full charge's cyan, bleeding to the Overload's violet. Dragging to
      // look on touch, it shrinks and thins out of the way (the phone tester:
      // a corner of the view always glowing).
      const calm = this.input.device === 'touch' && this.time - this.manualLookAt < 0.3
      this.chargeFx.pose(info, dt, 1, calm)
      haloMat.opacity = 0
      // The arm holds it back: it trembles harder as the hum climbs, and is
      // pressed back a little, so the shot throws it from there.
      const { k } = chargePace(info)
      const shiver = (0.003 * k * k + (info.level === 3 ? 0.011 : info.level === 2 ? 0.003 : 0)) * (calm ? 0.5 : 1)
      vm.rotation.z += Math.sin(this.time * 47) * shiver
      vm.rotation.x += Math.sin(this.time * 61 + 1) * shiver * 0.5
      vm.position.z += 0.035 * k
      if (info.level === 3 && Math.random() < 0.3) {
        const m = this.muzzle()
        this.fx.sparks(m[0], m[1], m[2], '#d38bff', 2, 3, 0.08)
      }
    } else {
      coreMat.color.copy(this.vm.coreColor)
      haloMat.opacity = Math.max(0, haloMat.opacity - dt * 6)
      this.vm.core.scale.setScalar(1 + Math.sin(this.time * 5) * 0.08 + this.vmFlash * 0.8)
      if (this.vmFlash > 0) {
        coreMat.color.set(this.vmFlashColor)
        haloMat.color.set(this.vmFlashColor)
        haloMat.opacity = Math.max(haloMat.opacity, this.vmFlash * 0.7)
        this.vm.halo.scale.setScalar(0.8 + this.vmFlash)
      }
      this.vmFlash = Math.max(0, this.vmFlash - dt * 4)
    }
    // Wholly see-through it is not drawn (352 triangles in every picture)
    this.vm.halo.visible = haloMat.opacity > 0
    // The block barrier: raised while guarding, warmer as Power runs out.
    this.vm.barrier.update(dt, c.blocking && hud.phase === 'play', c.power / Math.max(1, c.maxPower), this.time)
  }

  private chargeLevelSeen = 0

  /**
   * Plasma gathering at the muzzle while a charge is held (#trailer-8): sparks
   * drawn in from a ring round the cannon, more and brighter with every level,
   * and a pulse (flash, ring) as each level is reached, so a held charge looks
   * as powerful as the shot it will become.
   */
  private chargeSparks(info: ChargeInfo, on: boolean, dt: number): void {
    if (!on || info.toL1 < 0.12) {
      this.chargeLevelSeen = 0
      return
    }
    const lvl = info.level
    // 0..1 across the whole charge: the first level a third, the second two thirds, the Overload all.
    const k = lvl === 0 ? info.toL1 * 0.33 : lvl === 1 ? 0.33 + info.toL2 * 0.34 : lvl === 2 ? 0.67 : 0.8 + info.toL3 * 0.2
    const color = info.perfect ? '#ffd84a' : lvl >= 3 ? '#d38bff' : lvl === 2 ? '#7ff4ff' : lvl === 1 ? '#c8ff7a' : '#9dffb0'
    const m = this.muzzle()
    const n = (3 + k * 14) * dt * 60 * 0.5
    for (let i = 0; i < Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); i++) {
      const a = Math.random() * Math.PI * 2
      const b = (Math.random() - 0.5) * Math.PI
      const rad = 0.24 + k * 0.3
      const dx = Math.cos(a) * Math.cos(b)
      const dy = Math.sin(b)
      const dz = Math.sin(a) * Math.cos(b)
      this.fx.emit({
        x: m[0] + dx * rad, y: m[1] + dy * rad, z: m[2] + dz * rad,
        // Drawn into the cannon's mouth, a little swirl on top
        vx: -dx * (1.4 + k * 2) + dz * 0.8, vy: -dy * (1.4 + k * 2), vz: -dz * (1.4 + k * 2) - dx * 0.8,
        color, size: 0.03 + k * 0.03, sizeEnd: 0.008, life: 0.16 + k * 0.08
      })
    }
    if (lvl > this.chargeLevelSeen) {
      // A level reached: sparks thrown out by its pulse (`fx/plasma.ts`), and
      // the view feels the full charge and the Overload lock in.
      this.fx.sparks(m[0], m[1], m[2], color, 6 + lvl * 4, 4, 0.1)
      if (lvl >= 2) this.shake(lvl === 3 ? 0.16 : 0.07)
      this.chargeLevelSeen = lvl
    }
  }

  /** Project a world point to CSS pixels on the canvas (for the HUD). */
  /**
   * Is a point in the sky in sight from the eye, over the walls? Marches the
   * level grid toward it: a wall cell where the sight line still runs under
   * the wall's top hides it. Out past the map's edge nothing does.
   */
  skyClear(ex: number, ey: number, ez: number, x: number, y: number, z: number): boolean {
    const d = Math.hypot(x - ex, z - ez)
    if (d < 0.01) return true
    // Walls stand on the cells' edges (`hasLineOfSight` knows them): the
    // first one along the line, by halving, up to the map's edge.
    const W = this.map.w * CELL
    const H = this.map.h * CELL
    let far = d
    const ux = (x - ex) / d
    const uz = (z - ez) / d
    if (ux > 0) far = Math.min(far, (W - 0.01 - ex) / ux)
    if (ux < 0) far = Math.min(far, (0.01 - ex) / ux)
    if (uz > 0) far = Math.min(far, (H - 0.01 - ez) / uz)
    if (uz < 0) far = Math.min(far, (0.01 - ez) / uz)
    if (far <= 0 || hasLineOfSight(this.nav, ex, ez, ex + ux * far, ez + uz * far)) return true
    let lo = 0
    let hi = far
    for (let n = 0; n < 12; n++) {
      const mid = (lo + hi) / 2
      if (hasLineOfSight(this.nav, ex, ez, ex + ux * mid, ez + uz * mid)) lo = mid
      else hi = mid
    }
    // The sight line over that wall: above its top (and the cap), in sight.
    // A climb level's rooms have walls of their own height (`Terrain.wallTop`):
    // the taller of the rooms on either side of it.
    const at = ey + (y - ey) * hi / d
    const t = this.map.terrain
    const topAt = (s: number): number => {
      const i = Math.floor((ex + ux * s) / CELL)
      const j = Math.floor((ez + uz * s) / CELL)
      if (i < 0 || j < 0 || i >= this.map.w || j >= this.map.h) return -Infinity
      const k = j * this.map.w + i
      const r = this.map.room[k] ?? -1
      if (t) return r >= 0 ? t.wallTop[r]! : t.floor[k]! + WALL_H + 0.8
      return floorAt(this.nav, ex + ux * s, ez + uz * s) + WALL_H
    }
    return at > Math.max(topAt(lo), topAt(hi + 0.05)) + 0.4
  }

  project(x: number, y: number, z: number, out: { x: number; y: number; visible: boolean }): void {
    _v3.set(x, y, z).project(this.camera)
    // The canvas's CSS size as last set (`setSize`), not `clientWidth`: a
    // DOM read here, after the HUD's style writes, forced a style recalc on
    // every projected marker (perf trace 2026-12-04).
    const size = getRenderer().getSize(_projSize)
    out.visible = _v3.z < 1 && _v3.z > -1
    // Over a smaller playfield the canvas starts inside the screen's edges;
    // the HUD layer still covers all of it.
    out.x = (_v3.x * 0.5 + 0.5) * size.x + playfieldOffset.left
    out.y = (-_v3.y * 0.5 + 0.5) * size.y + playfieldOffset.top
  }

  resize(w: number, h: number): void {
    this.vmCamera.aspect = w / h
    this.vmCamera.fov = w < h ? 58 : 50
    this.vmCamera.updateProjectionMatrix()
    const r = getRenderer()
    this.fx.setScale(h * r.getPixelRatio(), this.camera.fov)
  }

  dispose(): void {
    fightHook.log?.end(this)
    // Keep its programs linked for the next level (`engine/programKeeper.ts`),
    // while its scene, lights and fog are whole.
    try {
      const r = getRenderer()
      keepPrograms(r, this.scene, this.camera)
      keepPrograms(r, this.vmScene, this.vmCamera)
    } catch { /* no renderer (tests): nothing to keep */ }
    this.disposed = true
    this.opening?.dispose()
    this.opening = null
    this.chestLift?.dispose()
    this.chestLift = null
    this.crimson?.dispose()
    this.crimson = null
    this.life?.dispose()
    this.life = null
    this.repairs.clear()
    hud.spyCams = []
    playtest.setLiveMission(null)
    this.warmRt?.dispose()
    this.warmRt = null
    // A lesson freeze left mid-way (quit from the pause menu): its cue goes.
    hud.slideCue = false
    hud.blockCue = false
    hud.chargeShow = ''
    this.blockScreen?.dispose()
    this.blockScreen = null
    for (const l of this.lessonScreens) l.sc.dispose()
    this.lessonScreens = []
    for (const c of this.bringers) c.dispose()
    this.roomCranes = []
    this.skyDrops = []
    this.storyScene?.skip()
    this.crane?.dispose()
    this.city?.dispose()
    this.trail?.dispose()
    this.climb?.dispose()
    chargeHum(null)
    hud.hints = []
    hud.lesson = null
    hud.pointerFree = false
    this.fx.dispose()
    this.shatter?.dispose()
    this.scene.traverse((o) => {
      const m = o as Mesh
      if (m.geometry) m.geometry.dispose()
    })
    this.vmScene.traverse((o) => {
      const m = o as Mesh
      if (m.geometry) m.geometry.dispose()
    })
  }
}
