import {
  Scene, PerspectiveCamera, Color, HemisphereLight, DirectionalLight, AmbientLight, Fog, Frustum, Group, Mesh,
  Vector3, Matrix4, PlaneGeometry, InstancedMesh, InstancedBufferAttribute, Box3,
  ShaderMaterial, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, DynamicDrawUsage, type BufferGeometry, type Material, type Object3D
} from 'three'
import { TWOPASS_LEGACY, onePass } from '../engine/visibleMatrices'
import type { GameMode } from '../engine/app'
import { getRenderer, fovForAspect } from '../engine/renderer'
import { consumeEdges, isPointerLocked, releasePointerLock, requestPointerLock, type Input } from '../engine/input'
import { buildFlux, buildViewmodel, animateHeroIdle, animateHeroVictory, animateHeroWalk, easeHero, type Viewmodel } from '../models/hero'
import { buildPip, animatePip } from '../models/npc'
import { buildScrapPup, posePup, type PupRig } from '../models/scrapPup'
import { PAD_COLUMN, teleporterParts } from '../models/props'
import { tickLabScreens } from '../models/labConsole'
import { paint, slab, xform, type Rig } from '../models/kit'
import { LightBuilder, LightMaterial, SkinBuilder, slotColors, type ZonedMesh } from '../models/labSkin'
import {
  beamShape, chipLattice, curtainShape, jobSign, labParts, lockSign, poolShape, shaftShape, sheetShape, trophyCup, tubeShape,
  fogLights, LAB_INK, PROP_INK, SHAFT
} from '../models/labSet'
import { JOG_GAIT, JOG_BOB, newMotion, cycleLen, type GaitSpec, type EnemyMotion } from '../models/motion'
import type { BossId } from '../models/bosses'
import type { Diorama } from '../models/diorama'
import {
  buildHallShell, buildLabFront, buildSpire, buildStars, fencePost, holoEmitter, HALL_CUTS, padParts, padDisc, portalFrame, portalScreen, buildWeaponRack,
  drum, buildForge, forgeHammer, forgeAnvil, forgeFrame, forgePivot, buildChipLab, buildCupStand, buildBoardFrames, CUP_Y, buildTrophies, buildGate, gateLeaf, buildHoloTable, DOOR_CURTAIN, PAD_R, PAD_TOP, HOLO_H, GATE_HOLO_H, HOLO_LIFT, HOLO_BOB, holoSpot,
  C, type Parts
} from '../models/hubHall'
import { THEMES, type SectorId } from '../world/themes'
import { heroColors, profile, saveProfile } from '../state/profile'
import { buildGauss, poseGauss, newGaussPose, setGaussGlow, type GaussRig } from '../models/gauss'
import { buildFrost, CAPSULE_TUBE, heartPart, stasisBeat, stillCapsule } from '../models/stasis'
import { Particles } from '../fx/particles'
import { makeBlobShadow } from '../fx/markers'
import { TRAIL_VERT, TRAIL_FRAG, TRAIL_MAX, TRAIL_STRIDE, createTrailPath, setTrailPath, layoutTrail } from '../fx/objectiveTrail'
import { tickHud, hud } from '../state/hud'
import { ForgeFire } from '../fx/forgeFire'
import { HoloMaterial, setHoloTime } from '../fx/holoMaterial'
import { hubUi, hubMarks, hubDialog, resetHubUi } from '../state/hubUi'
import {
  AIRLOCK_END, BAY, BRIEF_SPOT, CUP_SPOT, DOOR_H, DOOR_HALF, FLUX_CAP_AT, GAUSS_CAP_AT, GATE_LEAF_Z, GATE_PYLON_X, HALL_END, HALL_HALF, HOME_PAD, GAUSS_AWAKE_AT, LAB_POSTS, LAB_POSTS_AWAKE, LAB_R, NICHE_DEPTH, POI_BY_ID, POSTS, POSTS_AWAKE, TABLE_Z,
  TROPHY_SPOT, WALLS, fenceOf, openGateWalls, poiAt, rayHit, rayHitPosts, routeTo, spawnOnPad, zoneAt,
  type Poi, type PoiId, type Seg, type Spawn
} from '../world/hubLayout'
import { newWalker, stepWalker, walkRoute, angDiff, type HubWalker } from './hubWalk'
import { canSee } from './hubSight'
import { placeState, placesFor, nextSector, fenced, deployable, jobIndex, type PlaceState, type PlaceInputs } from './hubPlaces'
import { EYE_H, WALK_SPEED, LOOK_LOCK, LOOK_MOUSE, LOOK_TOUCH, PITCH_MAX, PITCH_MIN, TURN_RATE } from './constants'
import { SECTORS, SECTOR_BY_ID } from '../data/regions'
import { SECTOR_COLOR } from '../data/signature'
import { WEAPONS, WEAPON_IDS } from '../data/weapons'
import type { Quest } from '../data/quests'
import { loadHubHoloModule } from '../lazy'
import { figuresReady, holoModelsReady, pupReady } from '../models/bossModels'
import { fluxSculpt } from '../models/figureRigs'
import { flow, jobsOpen, startDebrief, briefingToReplay, deployFromPad, padQuest, type HubArrival } from '../flow'
import { hubTab, hubLesson, type HubTab } from '@/components/hub/hubLesson'
import { isUnlocked } from '@/components/hub/hubUnlocks'
import { isAnyModalOpen } from '@/use/useModalState'
import { boardModalEnabled, leaderboardEnabled } from '@/use/useLeaderboard'
import { LabBoards } from '../fx/labBoards'
import { boardView } from '../state/hubBoards'
import { LAB_BOARDS, MIDDLE, boardFov, boardShot, boardsFor, facePx, singleBoard } from '../world/labBoards'
import { hubSceneUi } from '../story/hubSceneUi'
import { sectorSelected, boardOpened, boardClosed } from '../story/hubAtlas'
import { sfx } from '../audio/sfx'

/** The lab's door: a walk out aimed a little beside it slides through. */
const DOOR_FUNNEL = { x: 0, z0: 3.5, z1: 7.4, reach: 3.6 }

/** A freed sector's blue (the debrief's valley uses the same, `CLEARED_BLUE`). */
const CLEARED = '#3aa8ff'

// ─── The walkable lab (#173) ─────────────────────────────────────────────────

/** Flux's jog through the hall: a longer swing than the mission walk's. */
export const HUB_GAIT: GaitSpec = JOG_GAIT
/** …with a level body: a quarter of the walk's hip rise and fall. */
export const HUB_BOB = JOG_BOB
/** The chase camera: distance behind Flux, its tilt down, the pivot's height. */
const CAM_DIST = 4.4
const CAM_PITCH = -0.2
const PITCH_LO = -0.62
const PITCH_HI = 0.18
const PIVOT_H = 1.25
/** It eases round behind him as he walks, unless the player steered it lately (s). */
const FOLLOW_RATE = 1.5
const FOLLOW_YIELD = 1.6
/** Marker anchors over a pad, a station, the table and the gate (m). */
const MARK_Y = { pad: 3.25, station: 3.7, table: 2.75, gate: 5.1, boards: -0.15 }
/** Markers show within this of Flux, fading out over the last stretch (m). */
const MARK_NEAR = 16
const MARK_FADE = 5
/** The film moments (s): the landing, the briefing's turn, the beam-out. */
const LAND_T = 1.25
const LAND_FREE = 0.85
const BRIEF_HOLD = 1.1
const BRIEF_TURN = 1.3
const BEAM_T = 0.95
/** First person outside the lab: the switch's hysteresis round the lab's
 *  wall ring (m: out past it, back in short of it), and how long the camera
 *  takes to fly into his head or back out behind him (s). */
const FP_OUT = 0.3
const FP_IN = 0.6
const FP_T = 0.55
/** The forge hammer's lift (rad) and the moment in its 3.4 s beat it lands. */
const HAMMER_LIFT = 0.5
const HAMMER_HIT = 2.72
/** Gauss's frost in the hub: a thin veil, her face and coat through it. */
const GAUSS_VEIL = 0.4

type Act = 'land' | 'brief' | 'walk' | 'beam'

/** A place in the hall, its parts that change with its state. */
interface Slot {
  poi: Poi
  state: PlaceState
  /** Its signature colour (a sector's, the job's sector's, a station's lamp). */
  color: string
  /** A pad: its disc's colour in the skin (−1: none), its column's light and how strong that is. */
  disc: number
  beam: number
  beamK: number
  /** Its portal's screen in the skin (−1: none). */
  screen: number
  /** Its light on the floor (its colour spilling into the hall), and how strong. */
  pool: number
  poolK: number
  holo: Group | null
  holoMat: HoloMaterial | null
  /** What is see-through on it (`MasterHolo.glass`). */
  glassMat: HoloMaterial | null
  holoOn: number
  /** Where its marker hangs (world). */
  mark: Vector3
}

/** The room and its hall as part lists, the same for every visit. */
let shellCache: { hall: Parts; front: Parts; spire: BufferGeometry[]; stars: BufferGeometry } | null = null
const shellParts = () => (shellCache ??= { hall: buildHallShell(), front: buildLabFront(), spire: buildSpire(), stars: buildStars() })

/** What is gathered while the hall is put together. */
interface Building { skin: SkinBuilder; light: LightBuilder }

/** The door's opening: what of the lab the hall can see is behind it. */
const DOOR_BOX = new Box3(new Vector3(-DOOR_HALF, 0, DOOR_CURTAIN.z - 0.2), new Vector3(DOOR_HALF, DOOR_H, AIRLOCK_END))
/** A Master's hologram counts as seen by this much round its middle (m). */
const HOLO_SIGHT = 1.1

/** The hall's trail of chevrons to the next mission (the missions' look). */
class HubTrail {
  readonly mesh: InstancedMesh
  private readonly geo: PlaneGeometry
  private readonly mat: ShaderMaterial
  private readonly alpha: InstancedBufferAttribute
  private readonly path = createTrailPath()
  private readonly slots = new Float32Array(TRAIL_MAX * TRAIL_STRIDE)
  private vis = 0
  private since = Infinity
  private toX = NaN
  private toZ = NaN

  constructor(scene: Scene) {
    this.geo = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    this.alpha = new InstancedBufferAttribute(new Float32Array(TRAIL_MAX), 1).setUsage(DynamicDrawUsage)
    this.geo.setAttribute('aAlpha', this.alpha)
    this.mat = new ShaderMaterial({
      uniforms: { uColor: { value: new Color('#ffd84a') }, uInk: { value: new Color('#0f1a30') }, uLift: { value: 0.6 } },
      vertexShader: TRAIL_VERT,
      fragmentShader: TRAIL_FRAG,
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      toneMapped: false
    })
    this.mesh = new InstancedMesh(this.geo, this.mat, TRAIL_MAX)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 2
    scene.add(this.mesh)
  }

  update(dt: number, on: boolean, x: number, z: number, to: Poi | null, t: number): void {
    this.since += dt
    const want = on && !!to && Math.hypot(to.ax - x, to.az - z) > 4
    if (want && to && (this.since > 0.4 || to.ax !== this.toX || to.az !== this.toZ)) {
      this.since = 0
      this.toX = to.ax
      this.toZ = to.az
      setTrailPath(this.path, x, z, routeTo(x, z, to))
    }
    this.vis = want ? Math.min(1, this.vis + dt / 0.4) : Math.max(0, this.vis - dt / 0.4)
    const n = this.vis > 0 ? layoutTrail(this.path, x, z, this.slots) : 0
    this.mesh.count = n
    this.mesh.visible = n > 0
    if (!n) return
    const al = this.alpha.array as Float32Array
    const phase = (t / 1.2) * Math.PI * 2
    for (let i = 0; i < n; i++) {
      const b = i * TRAIL_STRIDE
      const w = 0.5 + 0.5 * Math.cos(phase + (this.slots[b + 4]! / 5) * Math.PI * 2)
      al[i] = Math.min(1, this.vis * this.slots[b + 3]! * (0.6 + 0.4 * w * w))
      _m4.makeRotationY(this.slots[b + 2]!).scale(_s3.set(0.62, 1, 0.62)).setPosition(this.slots[b]!, 0.05, this.slots[b + 1]!)
      this.mesh.setMatrixAt(i, _m4)
    }
    this.mesh.instanceMatrix.needsUpdate = true
    this.alpha.needsUpdate = true
  }

  dispose(): void {
    this.mesh.removeFromParent()
    this.mesh.dispose()
    this.geo.dispose()
    this.mat.dispose()
  }
}

const _m4 = new Matrix4()
const _s3 = new Vector3()
const _v = new Vector3()
const _w = new Vector3()
const _c = new Color()
const _frustum = new Frustum()

const smooth = (a: number, b: number, x: number): number => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return k * k * (3 - 2 * k)
}

/**
 * ─── The hub: Gauss's lab and its Deployment Hall, on foot (#173) ───────────
 *
 * The lab used to be a backdrop behind four menu tabs. Now it is a place:
 * Flux lands on the lab's teleporter (or comes back to the pedestal he left
 * from, or turns from the briefing table after a debrief), walks out through
 * the airlock into the hall, and everything the menus did stands in it — the
 * weapon rack for his gear, the forge for upgrades, the chip lab for his
 * circuits, the rank boards on the lab's own wall, a beam pedestal per
 * mission (`world/hubLayout.ts` for where, `sim/hubPlaces.ts` for what
 * state). Third person, so the player sees the gear they put on.
 *
 * The camera follows behind him; the stick (WASD, or the left thumb) walks
 * relative to it, a drag (or ← / →) turns it; a tap on a place's marker walks
 * him there. At a station the camera swings round to frame him beside its
 * panel, as the old lab did. On a pedestal the mission's card comes up, and
 * Deploy beams him out.
 */
export class HubMode implements GameMode {
  scene = new Scene()
  camera = new PerspectiveCamera(55, 1, 0.1, 420)
  private hero: Rig
  private readonly heroRoot = new Group()
  private readonly motion: EnemyMotion = newMotion(7)
  private readonly shadow: Mesh
  private readonly pip: Rig
  private readonly pipRoot = new Group()
  private readonly pipAt = new Vector3()
  /** The rescued scrap pup, and its happy spin (s left). */
  private pup: PupRig | null = null
  private pupSpin = 0
  private pupNear = false
  private gauss: GaussRig | null = null
  /** Gauss in her stasis capsule (until the ending). */
  private gaussAsleep = false
  private readonly gaussPose = newGaussPose()
  private readonly fx = new Particles(600)
  private readonly trail: HubTrail
  private t = 0
  private victoryT = -1
  private readonly walker: HubWalker
  private prevX = 0
  private prevZ = 0
  private prevYaw = 0
  private act: Act = 'land'
  private actT = 0
  private readonly arrival: HubArrival
  // The camera
  private camYaw = 0
  private camPitch = CAM_PITCH
  private camDist = CAM_DIST
  private lastLook = -10
  /** A heading the camera swings round to by itself (after a panel, a
   *  pad's landing), until the player steers it. */
  private camAim: number | null = null
  private panelK = 0
  private readonly camPos = new Vector3()
  private readonly camLook = new Vector3()
  // The places
  private readonly places: Poi[]
  private readonly slots: Slot[] = []
  private walls: Seg[] = []
  /** Everything that stands still, in one mesh, and every light in another
   *  (`models/labSkin.ts`); their changing colours by number. */
  private readonly skin: ZonedMesh
  private readonly lights: ZonedMesh
  private readonly lightMat = new LightMaterial()
  private colorsUsed = 0
  private lightsUsed = 0
  private readonly homeBeam = this.newLight('#7ff4ff', 0.12)
  private readonly shaftLight = this.newLight(SHAFT.color, SHAFT.strength)
  private readonly doorLight = this.newLight('#7ff4ff', 0.3)
  private readonly fenceLight = this.newLight('#ff2d3f', 0.8)
  private readonly sheetLight = this.newLight('#ff2d3f', 0.07)
  private readonly glassLight = this.newLight('#9fe6ff', 0.16)
  private readonly fluxCapLight = this.newLight('#dfe9ff', 0.06)
  private readonly gaussCapLight = this.newLight('#5b8cff', 0)
  private readonly heartColor = this.newColor()
  /** Only in the lab: seen from the hall through its door alone. */
  private readonly inLab: Array<{ o: Object3D; x: number; z: number; r: number }> = []
  private hammer: ZonedMesh | null = null
  private fire: ForgeFire | null = null
  private readonly fireAt = new Vector3()
  private hammerT = 0
  private readonly anvilAt = new Vector3()
  // First person in the hall: 0 the chase camera, 1 his eyes, and his arm
  // cannon drawn over the view (the missions' own viewmodel).
  private fp = 0
  private fpWant = false
  /** The missions' walk sway in first person (`Mission`'s p.bob / p.bobAmp):
   *  its phase runs by time and pace, not by the jog's quick leg cycle. */
  private bob = 0
  private bobAmp = 0
  /** First person, free to walk: the mouse is the missions' captured look
   *  (GameScene's `canLock` asks `wantsLock`). */
  private lockWant = false
  private fpPitch = 0
  private readonly vm: Viewmodel
  private readonly vmScene = new Scene()
  private readonly vmCamera = new PerspectiveCamera(50, 1, 0.01, 10)
  private readonly vmRoot = new Group()
  private chip: Mesh | null = null
  private cup: Mesh | null = null
  private valley: Diorama | null = null
  private valleyOn = 0
  private freed: Set<SectorId>
  private nextStory: SectorId | null
  private gateLeaves: ZonedMesh[] = []
  private gateOpen = 0
  private readonly owned: Array<{ geo: BufferGeometry } | { mat: Material }> = []
  // Going somewhere / leaving
  private goal: { id: PoiId; open: boolean } | null = null
  /** The landing's or the briefing's last step: still part of the film. */
  private stepping = false
  private beamQuest: Quest | null = null
  private beamSlot: Slot | null = null
  private beamed = false
  private disposed = false
  /** The rank boards on the lab's wall, which of the three this build has, how
   *  far the camera is on them (0..1) and which one it looks at (it pans). */
  private boards: LabBoards | null = null
  private boardSet: readonly number[] = []
  private boardK = 0
  private boardF = MIDDLE
  private atlasFor: PoiId | '' = ''

  constructor(private readonly input: Input, arrival: HubArrival = { kind: 'home' }) {
    this.arrival = arrival
    resetHubUi()
    const s = this.scene
    s.background = new Color('#0b1430')
    s.fog = new Fog(new Color('#121c40'), 34, 120)
    s.add(new HemisphereLight(new Color('#e4eeff'), new Color('#2a3660'), 1.45))
    const key = new DirectionalLight(new Color('#fff6e8'), 1.35)
    key.position.set(0.6, 1, 0.9)
    const rim = new DirectionalLight(new Color('#7fd6ff'), 0.65)
    rim.position.set(-1, 0.6, -0.8)
    s.add(key, rim)
    // The lab, its front wall and its door, the hall, the night over them.
    fogLights(this.lightMat, s)
    this.owned.push({ mat: this.lightMat })
    const into: Building = { skin: new SkinBuilder(HALL_CUTS), light: new LightBuilder(HALL_CUTS) }
    const lab = labParts()
    const shell = shellParts()
    into.skin.parts(lab.parts, LAB_INK).parts(shell.hall, LAB_INK).parts(shell.front, LAB_INK)
      .sky(...shell.spire, shell.stars).parts(teleporterParts(THEMES.scrapyard), LAB_INK)
    into.light.add(this.shaftLight, shaftShape()).add(this.doorLight, curtainShape())
      .add(this.homeBeam, tubeShape(PAD_COLUMN.r, PAD_COLUMN.h, 16, PAD_COLUMN.y))
    s.add(lab.screens)
    this.inLab.push({ o: lab.screens, x: 0, z: -2.4, r: 5 })

    // The places and their state.
    this.places = placesFor(boardModalEnabled.value)
    const inputs = this.placeInputs()
    this.freed = new Set(SECTORS.filter(x => profile.world.bosses.includes(x.boss)).map(x => x.id))
    this.nextStory = nextSector(inputs)
    for (const p of this.places) this.buildSlot(p, placeState(p, inputs), into)
    this.buildDecor(into.skin)
    const awake = profile.world.seen.includes('ending')
    this.buildCapsules(into, awake)
    this.skin = into.skin.build()
    this.lights = into.light.build(this.lightMat)
    s.add(this.skin, this.lights)
    this.syncWalls()
    hubUi.places = this.slots.map(sl => ({ id: sl.poi.id, state: sl.state }))

    // Flux and Pip.
    this.hero = buildFlux(heroColors())
    this.heroRoot.add(this.hero.root)
    this.shadow = makeBlobShadow(0.5)
    s.add(this.heroRoot, this.shadow)
    // His arm cannon for the first-person view, lit as the missions light it.
    this.vm = buildViewmodel(heroColors())
    this.vmRoot.add(this.vm.root)
    this.vmRoot.visible = false
    const vmSun = new DirectionalLight(0xffffff, 1.1)
    vmSun.position.set(-0.4, 1, 0.6)
    this.vmScene.add(this.vmRoot, new HemisphereLight(0xffffff, 0x445066, 1.2), vmSun, new AmbientLight(0xffffff, 0.15))
    this.pip = buildPip()
    this.pipRoot.add(this.pip.root)
    this.pipRoot.scale.setScalar(0.78)
    s.add(this.pipRoot)
    // Dr. Gauss: the intro's model, asleep in her capsule as the intro left
    // her; awake by the briefing table once the ending has played (#102).
    this.gauss = buildGauss(awake ? 0.7 : 0.5)
    if (awake) {
      this.gauss.root.position.set(GAUSS_AWAKE_AT.x, 0, GAUSS_AWAKE_AT.z)
      this.gauss.root.rotation.y = GAUSS_AWAKE_AT.yaw
      setGaussGlow(this.gauss, 1)
      const sh = makeBlobShadow(0.5)
      sh.position.set(GAUSS_AWAKE_AT.x, 0.01, GAUSS_AWAKE_AT.z)
      s.add(sh)
      this.inLab.push({ o: sh, x: GAUSS_AWAKE_AT.x, z: GAUSS_AWAKE_AT.z, r: 0.6 })
    } else {
      this.gauss.root.position.set(GAUSS_CAP_AT.x, 0.34, GAUSS_CAP_AT.z)
      this.gauss.root.rotation.y = BAY.yaw
      Object.assign(this.gaussPose, { asleep: 1, look: 0.3 })
      this.gaussAsleep = true
    }
    s.add(this.gauss.root)
    this.inLab.push({ o: this.gauss.root, x: this.gauss.root.position.x, z: this.gauss.root.position.z, r: 0.7 })
    // The scrap pup that led Flux through the tutorial (Event-Analysis 2.1.3,
    // #223, `sim/tutorialLife.ts`): it lives here now, in front of his capsule.
    if (profile.world.seen.includes('pup:rescued')) {
      // (Its sculpt is here already after the tutorial; else it joins with it.)
      void pupReady().then(() => {
        if (this.disposed) return
        this.pup = buildScrapPup()
        const l = Math.hypot(FLUX_CAP_AT.x, FLUX_CAP_AT.z) || 1
        const k = Math.max(0, 1 - 1.5 / l)
        this.pup.root.position.set(FLUX_CAP_AT.x * k, 0, FLUX_CAP_AT.z * k)
        s.add(this.pup.root)
        this.inLab.push({ o: this.pup.root, x: this.pup.root.position.x, z: this.pup.root.position.z, r: 0.7 })
      })
    }
    s.add(this.fx.points)
    this.trail = new HubTrail(s)

    // His sculpt, if its file is not here yet: he steps into it as it arrives.
    const drawn = !fluxSculpt('flux')
    void figuresReady(['flux', 'fluxArm'], 15000).then(() => { if (drawn && fluxSculpt('flux') && !this.disposed) this.dressHero() })

    // Where he turns up.
    const sp = this.spawn()
    this.walker = newWalker(sp.x, sp.z, sp.yaw)
    this.prevX = sp.x
    this.prevZ = sp.z
    this.prevYaw = sp.yaw
    this.act = arrival.kind === 'brief' ? 'brief' : 'land'
    hubUi.cine = true
    if (arrival.kind === 'brief') this.camYaw = sp.yaw
    else if (arrival.kind === 'pad') this.camYaw = sp.yaw + Math.PI
    else this.camYaw = sp.yaw + Math.PI * 0.85
    this.pipAt.set(sp.x, 1.8, sp.z)

    // The holograms stream in once the hall is up.
    void Promise.all([loadHubHoloModule(), holoModelsReady()]).then(([m]) => this.addHolograms(m)).catch((e) => console.warn('[hub] holograms failed to load', e))
  }

  // ─── Building ──────────────────────────────────────────────────────────────

  private own<T extends Material>(m: T): T {
    this.owned.push({ mat: m })
    return m
  }

  private ownGeo(g: BufferGeometry): BufferGeometry {
    this.owned.push({ geo: g })
    return g
  }

  /** A light of its own (its number). */
  private newLight(hex: string, strength: number): number {
    this.lightMat.set(this.lightsUsed, _c.set(hex), strength)
    return this.lightsUsed++
  }

  /** A colour of its own in the skin (its number). */
  private newColor(): number {
    return this.colorsUsed++
  }

  private placeInputs(): PlaceInputs {
    return {
      unlocked: profile.world.unlocked,
      bosses: profile.world.bosses,
      jobs: profile.quests.jobs,
      jobsOpen: jobsOpen(),
      menus: {
        hero: isUnlocked('hero', profile),
        workshop: isUnlocked('workshop', profile),
        circuits: isUnlocked('circuits', profile),
        leaderboard: isUnlocked('leaderboard', profile)
      },
      liveBoard: boardModalEnabled.value
    }
  }

  private slotColor(p: Poi): string {
    if (p.sector) return SECTOR_COLOR[p.sector]
    if (p.kind === 'job') {
      const q = profile.quests.jobs[jobIndex(p.id)]
      return q ? SECTOR_COLOR[q.sector] : C.amber
    }
    switch (p.id) {
      case 'workshop': return '#ff9a2e'
      case 'circuits': return '#3cff9a'
      case 'records': return C.yellow
      default: return C.cyan
    }
  }

  private buildSlot(p: Poi, state: PlaceState, into: Building): void {
    const color = this.slotColor(p)
    const slot: Slot = {
      poi: p, state, color, disc: -1, beam: -1, beamK: 0, screen: -1, pool: this.newLight(color, 0), poolK: 0,
      holo: null, holoMat: null, glassMat: null, holoOn: 0, mark: new Vector3(p.x, MARK_Y.station, p.z)
    }
    // Its colour on the floor of its niche (the table's in the lab).
    const px = p.kind === 'station' && p.side !== 0 ? p.side * (HALL_HALF + NICHE_DEPTH * 0.45) : p.id === 'table' ? 0 : p.x
    into.light.add(slot.pool, poolShape(p.kind === 'gate' ? 3.2 : 2.3).translate(px, 0.03, p.id === 'table' ? p.z + 0.6 : p.z))
    const add = (parts: Parts): void => { into.skin.parts(parts, PROP_INK) }
    const s = this.scene
    if (p.kind === 'story' || p.kind === 'gate' || p.kind === 'job') {
      add(padParts(p.x, p.z, p.kind === 'job'))
      slot.disc = this.newColor()
      into.skin.slot(slot.disc, padDisc().translate(p.x, PAD_TOP + 0.04, p.z))
      slot.beam = this.newLight(color, 0)
      into.light.add(slot.beam, beamShape(PAD_R - 0.18, 4.2).translate(p.x, PAD_TOP + 0.02, p.z))
      slot.mark.set(p.x, p.kind === 'gate' ? MARK_Y.gate : MARK_Y.pad, p.z)
      if (p.kind === 'story' || p.kind === 'gate') {
        const [hx, hz] = holoSpot(p)
        // Its emitter: a ring of light on the pad (the gate's giant stands half
        // behind its own, on a plinth as high)
        if (p.kind === 'gate') add({ plain: [], toon: [drum(0.5, PAD_TOP + 0.05, 0.03, 12, C.gun, [hx, (PAD_TOP + 0.05) / 2, hz])], glow: [] })
        into.skin.glow(holoEmitter(hx, hz, color))
      }
      if (p.kind === 'story' && p.side !== 0) {
        add(portalFrame(p.side, p.z))
        slot.screen = this.newColor()
        into.skin.slot(slot.screen, portalScreen(p.side, p.z))
      }
      if (p.kind === 'gate') this.buildGateLeaves(state, add)
      if (p.kind === 'job') {
        const q = profile.quests.jobs[jobIndex(p.id)]
        if (q && state === 'open') {
          slot.holoMat = this.own(new HoloMaterial(color, 0.75))
          slot.holo = new Group()
          slot.holo.add(new Mesh(this.ownGeo(jobSign(q.template)), slot.holoMat))
          slot.holo.position.set(p.x, PAD_TOP + 0.45, p.z)
          s.add(slot.holo)
        }
      }
      if (fenced(state)) this.buildFence(p, into)
    } else if (p.id === 'hero') {
      add(buildWeaponRack(p.side as -1 | 1, p.z, WEAPON_IDS.map(id => (profile.hero.weapons.includes(id) ? WEAPONS[id].color : null))))
    } else if (p.id === 'workshop') {
      add(buildForge(p.side as -1 | 1, p.z))
      this.hammer = new SkinBuilder().parts(forgeHammer(), 0.02).build()
      // On its axle by the niche's back, its beam out over the anvil.
      this.hammer.position.set(...forgePivot(p.side as -1 | 1, p.z))
      this.hammer.rotation.y = p.side > 0 ? Math.PI : 0
      this.anvilAt.set(...forgeAnvil(p.side as -1 | 1, p.z))
      s.add(this.hammer)
      this.fire = new ForgeFire()
      const hearth = forgeFrame(p.side as -1 | 1, p.z)
      this.fire.mesh.position.set(...hearth.at)
      this.fire.mesh.rotation.y = hearth.turn
      this.fireAt.set(...hearth.fire)
      s.add(this.fire.mesh)
    } else if (p.id === 'circuits') {
      add(buildChipLab(p.side as -1 | 1, p.z))
      this.chip = new Mesh(this.ownGeo(chipLattice()), this.own(new HoloMaterial('#3cff9a', 0.9)))
      this.chip.position.set(p.side * (HALL_HALF + NICHE_DEPTH - 1.2), 1.75, p.z - 0.3)
      s.add(this.chip)
    } else if (p.id === 'records') {
      // (The boards themselves: `buildRankBoards`)
      const b = LAB_BOARDS[MIDDLE]!
      slot.mark.set(b.x * 0.88, MARK_Y.boards, b.z * 0.88)
    } else if (p.id === 'table') {
      add(buildHoloTable())
      slot.mark.set(p.x, MARK_Y.table, p.z)
    }
    // An offline station: a lock of light in its niche's mouth.
    if (p.kind === 'station' && state === 'locked') {
      slot.holoMat = this.own(new HoloMaterial('#9fb8e6', 0.55))
      slot.holo = new Group()
      slot.holo.add(new Mesh(this.ownGeo(lockSign()), slot.holoMat))
      if (p.side !== 0) slot.holo.position.set(p.side * (HALL_HALF + 0.9), 2.2, p.z)
      else slot.holo.position.set(p.x * 1.12, 2.9, p.z * 1.12)
      slot.holo.rotation.y = p.yaw
      s.add(slot.holo)
    }
    this.slots.push(slot)
  }

  /** A locked niche's fence: two emitters and four red beams across its mouth. */
  private buildFence(p: Poi, into: Building): void {
    const f = fenceOf(p)
    if (!f) return
    const len = Math.hypot(f.bx - f.ax, f.bz - f.az) - 0.3
    const yaw = Math.atan2(f.bx - f.ax, f.bz - f.az)
    const [mx, mz] = [(f.ax + f.bx) / 2, (f.az + f.bz) / 2]
    into.skin.parts(fencePost(f.ax, f.az), PROP_INK).parts(fencePost(f.bx, f.bz), PROP_INK)
    for (const y of [0.45, 0.95, 1.45, 1.95]) {
      into.light.add(this.fenceLight, xform(slab(-0.025, 0.025, -0.025, 0.025, -len / 2, len / 2, '#ffffff', 'xXyY'), [mx, y, mz], [0, yaw, 0]))
    }
    into.light.add(this.sheetLight, sheetShape(len, 2.1, [mx, 1.2, mz], yaw + Math.PI / 2))
  }

  private buildGateLeaves(state: PlaceState, add: (parts: Parts) => void): void {
    add(buildGate())
    for (const s of [-1, 1] as const) {
      const g = new SkinBuilder().parts(gateLeaf(s), 0.02).build()
      g.position.set(s * (GATE_PYLON_X - 0.5), 0, GATE_LEAF_Z)
      g.userData.side = s
      this.scene.add(g)
      this.gateLeaves.push(g)
    }
    this.gateOpen = state === 'locked' ? 0 : 0.02
  }

  /** The intro's stasis capsules, where and as it left them: Flux's open, its
   *  lever thrown; Gauss's sealed, Gauss asleep in it behind a thin frost (seen
   *  through it), her heartbeat pulsing in its base. Both open once she wakes. */
  private buildCapsules(into: Building, awake: boolean): void {
    const { r, h, y } = CAPSULE_TUBE
    // Turned as the intro turns them: Flux's lever toward the pad, Gauss's to the wall.
    for (const [at, yaw, open] of [[FLUX_CAP_AT, BAY.yaw - Math.PI / 2, 1], [GAUSS_CAP_AT, BAY.yaw + Math.PI / 2, awake ? 1 : 0]] as const) {
      const put = (g: BufferGeometry): BufferGeometry => xform(g, [at.x, 0, at.z], [0, yaw, 0])
      const p = stillCapsule(open)
      into.skin.parts({ toon: p.toon.map(put), glow: p.glow.map(put) }, 0.02)
      const gauss = at === GAUSS_CAP_AT
      if (gauss) into.skin.slot(this.heartColor, put(heartPart()))
      into.light.add(gauss ? this.gaussCapLight : this.fluxCapLight, put(tubeShape(r - 0.05, h, 14, y)))
      if (!open) into.light.add(this.glassLight, put(tubeShape(r, h, 16, y)))
    }
    slotColors[this.heartColor]!.set('#16224a')
    if (awake) return
    const frost = buildFrost()
    frost.set(1, GAUSS_VEIL)
    frost.mesh.position.set(GAUSS_CAP_AT.x, y, GAUSS_CAP_AT.z)
    this.scene.add(frost.mesh)
    this.owned.push({ mat: frost.mesh.material as Material })
    this.inLab.push({ o: frost.mesh, x: GAUSS_CAP_AT.x, z: GAUSS_CAP_AT.z, r: 0.8 })
  }

  /** The trophy case (the Masters' cores), a thing to look at. */
  private buildDecor(skin: SkinBuilder): void {
    const cores = SECTORS.filter(x => x.id !== 'fortress').map(x => (profile.world.bosses.includes(x.boss) ? SECTOR_COLOR[x.id] : null))
    skin.parts(buildTrophies(TROPHY_SPOT.side, TROPHY_SPOT.z, cores), PROP_INK)
    // The gold cup in its niche.
    skin.parts(buildCupStand(CUP_SPOT.side, CUP_SPOT.z), PROP_INK)
    this.cup = new Mesh(this.ownGeo(trophyCup().scale(1.5, 1.5, 1.5)), this.own(new HoloMaterial('#ffd84a', 0.9)))
    this.cup.position.set(CUP_SPOT.side * (HALL_HALF + NICHE_DEPTH - 0.82), CUP_Y, CUP_SPOT.z)
    this.scene.add(this.cup)
    this.buildRankBoards(skin)
  }

  /** The leaderboard on the lab's wall: three boards where this build has a list
   *  to show, else the middle one with the player's own place (a build whose
   *  population is modelled must never list invented people). */
  private buildRankBoards(skin: SkinBuilder): void {
    if (!boardModalEnabled.value && !leaderboardEnabled) return
    this.boardSet = boardsFor(boardModalEnabled.value)
    skin.parts(buildBoardFrames(this.boardSet), PROP_INK)
    this.boards = new LabBoards(this.boardSet)
    this.scene.add(this.boards.group)
    const b = LAB_BOARDS[MIDDLE]!
    this.inLab.push({ o: this.boards.group, x: b.x, z: b.z, r: 3.5 })
  }

  /** Walls: the hall's, and every fence that is up (and the open gate's leaves). */
  private syncWalls(): void {
    const out: Seg[] = [...WALLS]
    for (const sl of this.slots) {
      if (!fenced(sl.state)) continue
      const f = fenceOf(sl.poi)
      if (f) out.push(f)
    }
    const gate = this.slots.find(sl => sl.poi.kind === 'gate')
    if (gate && !fenced(gate.state)) out.push(...openGateWalls())
    this.walls = out
  }

  private addHolograms(m: typeof import('../models/hubHolo')): void {
    if (this.disposed) return
    for (const sl of this.slots) {
      if ((sl.poi.kind !== 'story' && sl.poi.kind !== 'gate') || !sl.poi.sector) continue
      const boss = SECTOR_BY_ID[sl.poi.sector].boss as BossId
      const tint = sl.state === 'locked' ? '#ff2d3f'
        : sl.state === 'cleared' ? new Color(sl.color).lerp(new Color(CLEARED), 0.55).getStyle()
          : new Color(sl.color).lerp(new Color('#ffffff'), 0.3).getStyle()
      const h = m.buildMasterHolo(boss, tint, sl.poi.kind === 'gate' ? GATE_HOLO_H : HOLO_H)
      this.owned.push({ mat: h.mat })
      if (h.glass) this.owned.push({ mat: h.glass })
      const [hx, hz] = holoSpot(sl.poi)
      h.root.position.set(hx, HOLO_LIFT, hz)
      h.root.rotation.y = sl.poi.yaw
      this.scene.add(h.root)
      sl.holo = h.root
      sl.holoMat = h.mat
      sl.glassMat = h.glass
      sl.holoOn = 0
    }
    this.valley = m.buildValleyHolo()
    this.valley.root.scale.setScalar(0.0001)
    this.valley.root.position.set(0, 1.18, TABLE_Z)
    this.scene.add(this.valley.root)
  }

  // ─── Where he turns up ─────────────────────────────────────────────────────

  private spawn(): Spawn {
    const a = this.arrival
    if (a.kind === 'brief') return { x: BRIEF_SPOT.x, z: BRIEF_SPOT.z, yaw: BRIEF_SPOT.yaw }
    if (a.kind === 'pad') {
      const p = this.places.find(q => q.id === a.id)
      if (p) return spawnOnPad(p)
    }
    return HOME_PAD
  }

  /** The heading along the hall toward the next mission (or the lab). */
  private onwardYaw(z: number): number {
    const next = this.nextStory ? this.places.find(p => p.sector === this.nextStory) : null
    return next && next.az < z - 1 ? Math.PI : 0
  }

  // ─── The player's side ─────────────────────────────────────────────────────

  /** The slot Flux stands at. */
  private slotOf(id: PoiId | ''): Slot | null {
    return id ? this.slots.find(s => s.poi.id === id) ?? null : null
  }

  /** The state of a place now ('' when this build has no such place). */
  stateOf(id: PoiId): PlaceState | '' {
    return this.slotOf(id)?.state ?? ''
  }

  /** Free to walk: no panel, no modal, no film, no beam. */
  private get free(): boolean {
    return this.act === 'walk' && hubTab.value === 'missions' && !flow.modal && !isAnyModalOpen.value &&
      !hubDialog.open && !hubDialog.board && !hubSceneUi.active
  }

  /**
   * E, Enter, B or the prompt's button: use the place Flux stands at — open
   * its panel, deploy from its pad, replay the briefing. A locked one says
   * no (the marker shows why).
   */
  interact(): void {
    if (this.act !== 'walk') return
    if (hubDialog.board) { this.closeBoard(); return }
    const sl = this.slotOf(hubUi.near)
    if (!sl) return
    const p = sl.poi
    if (sl.state === 'locked') {
      sfx('denied')
      return
    }
    if (p.kind === 'station') {
      if (p.id === 'table') {
        const plan = briefingToReplay()
        if (plan) {
          sfx('uiOpen')
          void startDebrief(plan)
        }
        return
      }
      if (p.id === 'records') {
        hubDialog.board = true
        sfx('uiOpen')
        return
      }
      if (hubTab.value !== p.id) sfx('uiOpen')
      hubTab.value = p.id as HubTab
      return
    }
    const q = padQuest(p.id)
    if (q && deployable(sl.state)) this.deploy(q)
  }

  /** Back from the rank boards to where he stood. */
  closeBoard(): void {
    if (!hubDialog.board) return
    hubDialog.board = false
    sfx('uiClose')
  }

  /** F: Pip's supplies, when he has something to hand out (his "!"). */
  openPip(): void {
    if (!hubUi.pipReady || hubDialog.open || hubDialog.board) return
    sfx('pipChirp')
    hubDialog.open = true
  }

  /** A tap on a place's marker: walk there, and use it on arrival (`open`). */
  goTo(id: PoiId, open = true): void {
    const p = this.places.find(q => q.id === id)
    if (!p || this.act !== 'walk') return
    // A station opens on arrival; a pedestal shows its card (Deploy is the
    // player's own press, never a side effect of walking up).
    const use = open && p.kind === 'station'
    if (hubUi.near === id) {
      if (use) this.interact()
      return
    }
    // On arrival he faces the place itself (into its niche, at the table, at the gate).
    walkRoute(this.walker, routeTo(this.walker.x, this.walker.z, p), p.yaw + Math.PI)
    this.goal = { id, open: use }
    hubUi.walkingTo = id
    sfx('uiClick')
  }

  /** Beam out from the pad Flux stands on, into its mission. */
  deploy(q: Quest): void {
    const sl = this.slotOf(hubUi.near)
    if (!sl || this.act !== 'walk' || flow.loading) return
    this.beamQuest = q
    this.beamSlot = sl
    this.act = 'beam'
    this.actT = 0
    this.beamed = false
    hubUi.cine = true
    this.walker.route = []
    saveProfile()
    sfx('beamOut')
    boardClosed()
  }

  /** The station's panel closed: back to the hall, the camera behind him. */
  private panelClosed(): void {
    // Facing along the hall, whichever way the camera was nearer to.
    const along = Math.abs(angDiff(0, this.camYaw)) < Math.PI / 2 ? 0 : Math.PI
    this.camAim = along
    this.walker.endYaw = along
  }

  /** The board changed (a reroll): each job pad takes its job's colour and sign. */
  refreshJobs(): void {
    const inputs = this.placeInputs()
    for (const sl of this.slots) {
      if (sl.poi.kind !== 'job') continue
      sl.state = placeState(sl.poi, inputs)
      sl.color = this.slotColor(sl.poi)
      const q = profile.quests.jobs[jobIndex(sl.poi.id)]
      if (sl.holo) {
        sl.holo.removeFromParent()
        sl.holo = null
      }
      if (q && sl.state === 'open') {
        sl.holoMat ??= this.own(new HoloMaterial(sl.color, 0.75))
        sl.holoMat.tint.set(sl.color)
        sl.holo = new Group()
        sl.holo.add(new Mesh(this.ownGeo(jobSign(q.template)), sl.holoMat))
        sl.holo.position.set(sl.poi.x, PAD_TOP + 0.45, sl.poi.z)
        this.scene.add(sl.holo)
        this.fx.riseRing(sl.poi.x, PAD_TOP + 0.1, sl.poi.z, sl.color, 0.9, 20)
      }
    }
    for (const pl of hubUi.places) {
      const sl = this.slotOf(pl.id)
      if (sl) pl.state = sl.state
    }
  }

  /** Rebuild Flux in his current gear colours (after equipping). */
  refreshHero(): void {
    this.dressHero()
    this.fx.riseRing(this.walker.x, 0.4, this.walker.z, '#7ff4ff', 0.8, 18)
  }

  private dressHero(): void {
    this.heroRoot.remove(this.hero.root)
    this.hero.mesh.geometry.dispose()
    this.hero = buildFlux(heroColors())
    this.heroRoot.add(this.hero.root)
    this.vm.setColors(heroColors())
  }

  /** A little cheer (level up, an upgrade). */
  celebrate(): void {
    this.victoryT = 0
    this.fx.riseRing(this.walker.x, 0.4, this.walker.z, '#ffd84a', 0.9, 26)
  }

  enter(): void {
    // He lands in the lab (or on a pedestal): the cursor is free until he walks the hall.
    releasePointerLock()
    boardOpened()
  }

  // ─── The step ──────────────────────────────────────────────────────────────

  private wasPanel = false

  /** The beam overlay is up (back to the Lab, `returnToLab`, or out on a
   *  deploy): nothing the player holds or presses reaches Flux until it
   *  lifts. A key still held then moves him as usual. */
  get inputBlocked(): boolean {
    return flow.loading || flow.loadingLab
  }

  update(dt: number, first: boolean): void {
    this.t += dt
    this.actT += dt
    const inp = this.input
    const w = this.walker
    this.prevX = w.x
    this.prevZ = w.z
    this.prevYaw = w.yaw
    if (hud.device !== inp.device) hud.device = inp.device
    if (this.victoryT >= 0) {
      this.victoryT += dt
      if (this.victoryT > 2.4) this.victoryT = -1
    }
    this.stepAct(dt)
    this.stepPup(dt)
    // Out of the lab he sees through his own eyes (easier to walk the hall);
    // back in, the chase camera (the lab is where he is shown).
    const fromMid = Math.hypot(w.x, w.z)
    if (fromMid > LAB_R + FP_OUT) this.fpWant = true
    else if (fromMid < LAB_R - FP_IN) this.fpWant = false
    const panel = hubTab.value !== 'missions'
    if (this.wasPanel && !panel) this.panelClosed()
    this.wasPanel = panel
    const blocked = this.inputBlocked
    stepWalker(w, {
      moveX: blocked ? 0 : inp.moveX, moveY: blocked ? 0 : inp.moveY, camYaw: this.camYaw, free: this.free || (this.act === 'land' && this.actT > LAND_FREE && !panel),
      funnel: DOOR_FUNNEL
    }, dt, this.walls, this.gaussAsleep ? POSTS : POSTS_AWAKE)
    // At a station's panel he turns to the camera; on arrival, to the place.
    if (panel) w.yaw += angDiff(this.panelFacing(), w.yaw) * Math.min(1, dt * 6)
    if (w.cancelled) {
      this.goal = null
      hubUi.walkingTo = ''
    }
    if (this.stepping && (w.arrived || w.cancelled || !w.route.length)) {
      this.stepping = false
      hubUi.cine = false
    }
    // Where he stands.
    const at = poiAt(w.x, w.z, this.places)
    const near = at && (at.kind === 'station' || zoneAt(w.x, w.z) === 'niche' || at.kind === 'gate') ? at.id : ''
    if (near !== hubUi.near) hubUi.near = near
    let locked: PoiId | '' = ''
    for (const sl of this.slots) {
      if (!fenced(sl.state)) continue
      const f = fenceOf(sl.poi)
      if (f && Math.hypot(w.x - (f.ax + f.bx) / 2, w.z - (f.az + f.bz) / 2) < 2.6) locked = sl.poi.id
    }
    if (locked !== hubUi.nearLocked) hubUi.nearLocked = locked
    // Atlas on a sector as Flux reaches its pedestal (#117's lines, the board's).
    const story = this.slotOf(near || locked)
    const sid = story?.poi.sector
    if ((near || locked) !== this.atlasFor) {
      this.atlasFor = near || locked
      if (sid && this.act === 'walk') sectorSelected(sid)
    }
    if (w.arrived && this.goal) {
      const g = this.goal
      this.goal = null
      hubUi.walkingTo = ''
      if (g.open && hubUi.near === g.id) this.interact()
    }
    if (first) {
      if (this.act === 'walk' && !panel && !flow.modal && !hubDialog.open && !blocked) {
        // F (the interact key) is Pip's here; E (the fire key: nothing
        // fires in the lab) talks, as it always did.
        if (hubDialog.board) { if (inp.interactQueued || inp.fireKeyQueued || inp.beamQueued) this.closeBoard() } else if (inp.interactQueued) this.openPip()
        else if (inp.fireKeyQueued) this.interact()
        else if (inp.beamQueued && this.slotOf(hubUi.near)?.poi.kind !== 'station') this.interact()
      }
      consumeEdges(inp)
    }
    this.stepPlaces(dt)
    setHoloTime(this.t)
    this.fx.update(dt)
  }

  private stepAct(dt: number): void {
    const w = this.walker
    if (this.act === 'land') {
      const onPad = this.arrival.kind === 'pad'
      if (!onPad && this.actT >= LAND_FREE && hubUi.cine) hubUi.cine = false
      // Home: the camera finishes its swing round behind him.
      if (!onPad && this.actT >= LAND_T) this.camAim = w.yaw
      if (this.actT >= LAND_T) {
        this.act = 'walk'
        // Back on a pedestal: a step out to the walkway, turned along the hall
        // (the film until he stands there; a push on the stick ends it).
        const p = onPad ? this.places.find(q => q.id === (this.arrival as { id: string }).id) : null
        if (p && p.side !== 0 && (this.inputBlocked || Math.hypot(this.input.moveX, this.input.moveY) < 0.12)) {
          walkRoute(w, [[p.side * (HALL_HALF - 1.4), p.az]], this.onwardYaw(p.az))
          this.camAim = this.onwardYaw(p.az)
          this.stepping = true
        } else {
          if (p) this.camAim = p.yaw
          hubUi.cine = false
        }
      }
    } else if (this.act === 'brief') {
      // The briefing's end: he looks at the table a moment, turns to the door,
      // and takes a few steps toward it (the camera off the table behind him).
      if (this.actT > BRIEF_HOLD) w.endYaw = 0
      if (this.actT > BRIEF_HOLD + BRIEF_TURN) {
        this.act = 'walk'
        this.camYaw = 0
        walkRoute(w, [[0, 1.1]], 0)
        this.stepping = true
      }
    } else if (this.act === 'beam') {
      const sl = this.beamSlot
      if (sl) {
        // Onto the pad's middle, facing the hall.
        w.x += (sl.poi.ax - w.x) * Math.min(1, dt * 8)
        w.z += (sl.poi.az - w.z) * Math.min(1, dt * 8)
        w.yaw += angDiff(sl.poi.side === 0 ? Math.PI : sl.poi.yaw, w.yaw) * Math.min(1, dt * 6)
      }
      if (this.actT >= BEAM_T && !this.beamed) {
        this.beamed = true
        const q = this.beamQuest
        const id = this.beamSlot?.poi.id
        if (q && id) void deployFromPad(id, q)
      }
    }
  }

  /** Where Flux faces while a panel is open: at the camera, out of his niche. */
  private panelFacing(): number {
    const sl = this.slotOf(hubTab.value as PoiId)
    if (sl && sl.poi.side !== 0) return sl.poi.yaw
    return Math.atan2(this.camPos.x - this.walker.x, this.camPos.z - this.walker.z)
  }

  /** Per step: the places' lights and moving parts. */
  private stepPlaces(dt: number): void {
    const t = this.t
    const w = this.walker
    for (const sl of this.slots) {
      const p = sl.poi
      const st = sl.state
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.6 + p.z * 0.3)
      const here = hubUi.near === p.id
      const lit = this.beamSlot === sl ? Math.min(1, this.actT / 0.35) : 0
      sl.poolK = Math.min(1, (st === 'next' ? 0.62 + 0.18 * pulse : st === 'open' ? 0.45 : st === 'cleared' ? 0.3 : st === 'empty' ? 0.08 : 0.16) + (here ? 0.15 : 0))
      if (sl.disc >= 0) {
        const c = st === 'locked' ? '#3a1a24' : st === 'cleared' ? CLEARED : st === 'empty' ? '#2a3352' : sl.color
        slotColors[sl.disc]!.set(c).multiplyScalar(st === 'next' ? 0.75 + 0.25 * pulse : st === 'locked' ? 0.7 : 0.85)
      }
      if (sl.beam >= 0) {
        const want = st === 'next' ? 0.42 + 0.18 * pulse : st === 'open' ? (p.kind === 'job' ? 0.22 : 0.3) : st === 'cleared' ? 0.1 : 0
        sl.beamK = Math.min(1, want + (here ? 0.15 : 0) + lit)
        if (this.beamSlot === sl) this.lightMat.burst(sl.beam, p.x, PAD_TOP + 0.02, p.z, 1 + lit * 0.4, 1 + lit * 0.6)
      }
      if (sl.screen >= 0) {
        const k = st === 'next' ? 0.8 + 0.2 * pulse : st === 'cleared' ? 0.5 : st === 'open' ? 0.65 : 0.5
        slotColors[sl.screen]!.set(st === 'locked' ? '#5a0f1c' : sl.color).multiplyScalar(k)
      }
      if (sl.holo && sl.holoMat) {
        sl.holoOn = Math.min(1, sl.holoOn + dt * 1.6)
        const flick = Math.random() < (st === 'locked' ? 0.08 : 0.02) ? 0.45 : 1
        const base = p.kind === 'station' ? 0.6 : st === 'locked' ? 0.3 : st === 'cleared' ? 0.6 : st === 'next' ? 1 : 0.85
        sl.holoMat.alpha = base * sl.holoOn * flick * (0.92 + 0.08 * Math.sin(t * 23 + p.z))
        if (sl.glassMat) sl.glassMat.alpha = sl.holoMat.alpha
        if (p.kind === 'station') {
          sl.holo.position.y = (p.side ? 2.2 : 2.9) + Math.sin(t * 1.6) * 0.06
        } else if (p.kind === 'job') {
          sl.holo.rotation.y += dt * 0.9
          sl.holo.position.y = PAD_TOP + 0.45 + Math.sin(t * 1.4 + p.z) * 0.08
        } else {
          // A Master turns slowly on its pedestal, unfolding upward as it lights.
          sl.holo.rotation.y = p.yaw + Math.sin(t * 0.5 + p.z) * 0.6
          sl.holo.scale.set(1, Math.max(0.01, smooth(0, 1, sl.holoOn)), 1)
          const [hx] = holoSpot(p)
          sl.holo.position.y = HOLO_LIFT + Math.sin(t * 1.2 + p.z) * HOLO_BOB
          if (st === 'locked' && Math.random() < 0.05) sl.holo.position.x = hx + (Math.random() - 0.5) * 0.1
          else sl.holo.position.x = hx
        }
      }
      // The next mission's pad breathes light motes up its column.
      if (st === 'next' && Math.random() < dt * 8) {
        const a = Math.random() * Math.PI * 2
        this.fx.emit({ x: p.x + Math.cos(a) * 0.8, y: PAD_TOP + 0.1, z: p.z + Math.sin(a) * 0.8, vy: 1 + Math.random() * 1.2, color: sl.color, size: 0.14, sizeEnd: 0.02, life: 1.6 })
      }
    }
    // The door's curtain parts as he comes near.
    const dd = Math.hypot(w.x, w.z - DOOR_CURTAIN.z)
    this.lightMat.set(this.doorLight, _c.set('#7ff4ff'), (0.06 + 0.3 * smooth(2.2, 4.6, dd)) * (0.9 + 0.1 * Math.sin(t * 17)))
    this.lightMat.set(this.fenceLight, _c.set('#ff2d3f'), 0.6 + 0.3 * Math.sin(t * 9))
    // The forge: the lever is cranked up, held, let go — the head falls onto
    // the plate from above (gravity: slow at the top, fast at the end),
    // bounces once; sparks and a ring.
    if (this.hammer) {
      this.hammerT = (this.hammerT + dt) % 3.4
      const h = this.hammerT
      const up = h < 1.6 ? smooth(0, 1.6, h) : h < 2.5 ? 1 : h < HAMMER_HIT ? 1 - ((h - 2.5) / (HAMMER_HIT - 2.5)) ** 2
        : h < HAMMER_HIT + 0.3 ? 0.08 * Math.sin(((h - HAMMER_HIT) / 0.3) * Math.PI) : 0
      this.hammer.rotation.z = up * HAMMER_LIFT
      if (h >= HAMMER_HIT && h - dt < HAMMER_HIT) {
        const ax = this.anvilAt.x
        const az = this.anvilAt.z
        this.fx.sparks(ax, this.anvilAt.y + 0.04, az, '#ffb04a', 14, 5, 0.12)
        const d = Math.hypot(w.x - ax, w.z - az)
        if (d < 11 && hubTab.value === 'missions') sfx('tink', 0, Math.max(0.15, 1 - d / 11) * 0.7)
      }
    }
    if (this.fire?.mesh.visible) this.fire.update(dt)
    if (this.chip) {
      this.chip.rotation.y += dt * 0.7
      this.chip.position.y = 1.75 + Math.sin(this.t * 1.3) * 0.06
    }
    if (this.cup) this.cup.rotation.y += dt * 0.8
    // The gate: its leaves swing open once the Fortress is, as Flux comes up the hall.
    if (this.gateLeaves.length) {
      const gate = this.slots.find(sl => sl.poi.kind === 'gate')
      const want = gate && !fenced(gate.state) && w.z > HALL_END - 16 ? 1 : 0
      const before = this.gateOpen
      this.gateOpen += (want - this.gateOpen) * Math.min(1, dt * 1.2)
      if (before < 0.05 && this.gateOpen >= 0.05) sfx('door')
      for (const g of this.gateLeaves) g.rotation.y = (g.userData.side as number) * smooth(0, 1, this.gateOpen) * -1.45
    }
    // The briefing table's valley: the story so far, the next target pulsing.
    if (this.valley) {
      const inLab = zoneAt(w.x, w.z) === 'lab' || this.act === 'brief'
      this.valleyOn = Math.max(0, Math.min(1, this.valleyOn + (inLab ? dt : -dt) * 1.5))
      this.valley.root.visible = this.valleyOn > 0.01
      if (this.valley.root.visible) {
        this.valley.root.scale.set(0.08, 0.08 * smooth(0, 1, this.valleyOn), 0.08)
        this.valley.root.rotation.y = this.t * 0.08
        this.valley.animate(this.t)
        this.valley.setHolo(this.t, 0)
        this.valley.setProgress(this.freed, null, this.nextStory, this.t)
      }
    }
    // Motes drifting in the lamplight round the camera.
    if (Math.random() < dt * 5) {
      const c = this.camPos
      this.fx.emit({ x: c.x + (Math.random() - 0.5) * 10, y: 0.5 + Math.random() * 4, z: c.z + 2 + Math.random() * 10, vy: 0.08, vx: (Math.random() - 0.5) * 0.2, color: '#9fdcff', size: 0.06, sizeEnd: 0.02, life: 4 })
    }
  }

  // ─── Drawing ───────────────────────────────────────────────────────────────

  private applyLook(dt: number): void {
    const inp = this.input
    if (inp.lookDX || inp.lookDY) {
      if (this.act === 'walk' && hubTab.value === 'missions' && !hubDialog.open && !hubDialog.board && !this.inputBlocked) {
        const s = inp.device === 'touch' ? LOOK_TOUCH : inp.locked ? LOOK_LOCK : LOOK_MOUSE
        this.camYaw -= inp.lookDX * s
        // His eyes tilt as the missions' do; the chase camera orbits.
        if (this.fp > 0.5) this.fpPitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, this.fpPitch - inp.lookDY * s))
        else this.camPitch = Math.max(PITCH_LO, Math.min(PITCH_HI, this.camPitch + inp.lookDY * s * 0.6))
        this.lastLook = this.t
        this.camAim = null
      }
      inp.lookDX = 0
      inp.lookDY = 0
    }
    if (inp.turn && this.act === 'walk' && hubTab.value === 'missions' && !hubDialog.board && !this.inputBlocked) {
      this.camYaw -= inp.turn * TURN_RATE * Math.min(dt, 0.05)
      this.lastLook = this.t
      this.camAim = null
    }
  }

  render(alpha: number, dt: number): void {
    this.applyLook(dt)
    const w = this.walker
    const x = this.prevX + (w.x - this.prevX) * alpha
    const z = this.prevZ + (w.z - this.prevZ) * alpha
    const yaw = this.prevYaw + angDiff(w.yaw, this.prevYaw) * alpha
    this.poseHero(x, z, yaw, dt)
    this.posePip(x, z, yaw, dt)
    if (this.gauss && this.gaussAsleep) {
      const hb = stasisBeat(this.t)
      poseGauss(this.gauss, this.gaussPose, this.t)
      setGaussGlow(this.gauss, 0, hb)
      slotColors[this.heartColor]!.set('#5b8cff').multiplyScalar(0.12 + 0.88 * hb)
      this.lightMat.set(this.gaussCapLight, _c.set('#5b8cff'), 0.1 + 0.1 * hb)
    } else if (this.gauss) {
      this.gaussPose.look = Math.sin(this.t * 0.3) > 0.6 ? 0.5 : 0
      poseGauss(this.gauss, this.gaussPose, this.t)
    }
    // Into his eyes once he walks the hall on his own; out behind him for
    // the films (the landing's step off a pedestal, the beam-out) and while
    // he stands on a pedestal (him on his pad, its Master over his shoulder,
    // not the hologram filling the view).
    const fpOn = this.fpWant && this.act === 'walk' && !this.stepping && !this.onPedestal(x, z)
    if (fpOn && this.fp === 0) this.fpPitch = -0.04
    this.fp = Math.max(0, Math.min(1, this.fp + (fpOn ? dt : -dt) / FP_T))
    this.syncLock(fpOn)
    const speed = Math.hypot(w.vx, w.vz)
    this.bobAmp += ((speed > 0.4 ? Math.min(1, speed / WALK_SPEED) : 0) - this.bobAmp) * Math.min(1, dt * 8)
    this.bob += dt * (4.2 + speed * 1.35)
    tickLabScreens(this.t)
    this.frame(x, z, yaw, dt)
    this.stepBoards()
    this.cull()
    this.trail.update(dt, this.act === 'walk' && hubTab.value === 'missions' && !hubDialog.open && !hubDialog.board, x, z, this.trailTarget(), this.t)
    this.writeMarks(x, z)
    const r = getRenderer()
    r.setRenderTarget(null)
    r.clear()
    // See-through double-sided materials in one pass (`engine/visibleMatrices.ts`).
    if (!TWOPASS_LEGACY) { this.scene.traverseVisible(onePass); this.vmScene.traverseVisible(onePass) }
    r.render(this.scene, this.camera)
    this.poseViewmodel()
    if (this.vmRoot.visible) {
      r.clearDepth()
      r.render(this.vmScene, this.vmCamera)
    }
    tickHud(dt)
  }

  /** What cannot be seen from where the camera is, is not drawn: the rooms out
   *  of view of the one mesh, the holograms behind a wall (`hubSight.ts`). */
  private cull(): void {
    const cam = this.camera
    _m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    _frustum.setFromProjectionMatrix(_m4)
    const { x: ex, z: ez } = cam.position
    // (Out in the hall, the lab is only what its door shows)
    const labShut = ez > AIRLOCK_END && !_frustum.intersectsBox(DOOR_BOX)
    const closed = (room: number): boolean => room === 0 && labShut
    this.skin.show(_frustum, closed)
    this.lights.show(_frustum, closed)
    const seen = (x: number, z: number, r: number): boolean => canSee(ex, ez, x, z, r)
    for (const sl of this.slots) {
      if (sl.holo) sl.holo.visible = seen(sl.holo.position.x, sl.holo.position.z, HOLO_SIGHT)
      // Its lights, in the colours of its state
      const c = sl.state === 'cleared' ? CLEARED : sl.color
      this.lightMat.set(sl.pool, _c.set(sl.state === 'locked' && sl.poi.kind !== 'station' ? '#ff2d3f' : c), sl.poolK * (sl.poi.id === 'workshop' ? this.fire?.flick ?? 1 : 1))
      if (sl.beam >= 0) this.lightMat.set(sl.beam, _c.set(c), sl.beamK)
    }
    for (const m of [this.chip, this.cup]) if (m) m.visible = seen(m.position.x, m.position.z, 0.6)
    if (this.hammer) {
      this.hammer.show(null)
      this.hammer.visible = seen(this.anvilAt.x, this.anvilAt.z, 1.6) && this.inView(this.anvilAt.x, 1.5, this.anvilAt.z, 2.2)
    }
    if (this.fire) {
      const { x, y, z } = this.fireAt
      this.fire.mesh.visible = seen(x, z, 0.6) && this.inView(x, y, z, 0.9)
    }
    for (const g of this.gateLeaves) {
      g.show(null)
      g.visible = seen(0, GATE_LEAF_Z, GATE_PYLON_X) && this.inView(0, 3, GATE_LEAF_Z, 5)
    }
    for (const e of this.inLab) e.o.visible = seen(e.x, e.z, e.r)
    if (this.valley) this.valley.root.visible = this.valleyOn > 0.01 && seen(0, TABLE_Z, 1.6)
  }

  /** Is any of a ball in the camera's view? */
  private inView(x: number, y: number, z: number, r: number): boolean {
    return _frustum.planes.every(p => p.normal.x * x + p.normal.y * y + p.normal.z * z + p.constant > -r)
  }

  /** The arm cannon in the corner of the first-person view (the missions'
   *  place for it), rising in as the camera reaches his eyes, bobbing with
   *  his stride; down out of view at a station's panel. */
  private poseViewmodel(): void {
    const k = smooth(0.35, 1, this.fp) * (1 - smooth(0, 0.6, Math.max(this.panelK, this.boardK)))
    this.vmRoot.visible = k > 0.01
    if (!this.vmRoot.visible) return
    const portrait = this.vmCamera.aspect < 1
    // The missions' arm sway, to the letter.
    const amp = this.bobAmp
    const bob = this.bob
    this.vmRoot.position.set(
      (portrait ? 0.15 : 0.25) + Math.cos(bob) * 0.012 * amp,
      (portrait ? -0.3 : -0.27) + Math.abs(Math.sin(bob)) * 0.014 * amp - (1 - k) * 0.5,
      -0.62
    )
    this.vmRoot.rotation.set(0.05 + Math.sin(this.t * 1.6) * 0.006, portrait ? 0.16 : 0.1, 0)
    this.vmRoot.scale.setScalar(portrait ? 0.62 : 0.82)
  }

  /** Where the trail leads: the tour's station, else the next mission. */
  private trailTarget(): Poi | null {
    if (hubUi.walkingTo) return this.places.find(p => p.id === hubUi.walkingTo) ?? null
    if (hubLesson.step === 'workshop') return POI_BY_ID.workshop
    const id = this.nextStory ? `story:${this.nextStory}` : null
    return id ? this.places.find(p => p.id === id) ?? null : null
  }

  private poseHero(x: number, z: number, yaw: number, dt: number): void {
    const w = this.walker
    const R = this.hero
    const m = this.motion
    // The gait: phase advanced by the ground covered.
    const sp = Math.hypot(w.vx, w.vz)
    m.walk = w.stride
    m.stride += (sp * dt * Math.PI * 2) / cycleLen(HUB_GAIT, HUB_GAIT.A * Math.min(1, w.stride / 0.35 + 0.001))
    m.phase = m.stride
    if (this.victoryT >= 0 && w.stride < 0.05) animateHeroVictory(R, this.victoryT)
    else if (w.stride > 0.03) animateHeroWalk(R, m, this.t, HUB_GAIT, HUB_BOB)
    else animateHeroIdle(R, this.t)
    easeHero(R, dt)
    this.heroRoot.position.set(x, 0.0 + this.padLift(x, z), z)
    this.heroRoot.rotation.set(0.12 * w.stride, yaw, 0)
    this.heroRoot.scale.set(1, 1, 1)
    this.heroRoot.visible = true
    // The landing and the beam-out: a column of light that pulls him in or out.
    if (this.act === 'land' && this.arrival.kind !== 'brief') {
      const k = 1 - smooth(0.15, 0.7, this.actT)
      this.heroRoot.scale.set(1 - k * 0.92, 1 + k * 0.9, 1 - k * 0.92)
      this.heroRoot.position.y += k * 0.6
      this.heroRoot.visible = this.actT > 0.08
      if (this.actT < 0.2 && this.actT + dt >= 0.12) {
        sfx('beamIn')
        this.fx.riseRing(x, 0.4, z, '#7ff4ff', 1.0, 28)
      }
      const pad = this.arrival.kind === 'pad' ? this.slotOf(this.arrival.id as PoiId) : null
      if (pad) pad.beamK = Math.max(pad.beamK, 1 - smooth(0.4, LAND_T, this.actT))
      else this.lightMat.set(this.homeBeam, _c.set('#7ff4ff'), 0.12 + 0.75 * (1 - smooth(0.35, LAND_T, this.actT)))
    } else if (this.act === 'beam') {
      const k = smooth(0.25, BEAM_T * 0.92, this.actT)
      this.heroRoot.scale.set(1 - k * 0.94, 1 + k * 1.1, 1 - k * 0.94)
      this.heroRoot.position.y += k * 1.4
      this.heroRoot.visible = k < 0.98
      if (this.actT < 0.3 && Math.random() < 0.6) this.fx.emit({ x: x + (Math.random() - 0.5) * 1.4, y: 0.4, z: z + (Math.random() - 0.5) * 1.4, vy: 3 + Math.random() * 2, color: this.beamSlot?.color ?? '#7ff4ff', size: 0.16, sizeEnd: 0.02, life: 0.9 })
    } else {
      this.lightMat.set(this.homeBeam, _c.set('#7ff4ff'), 0.12)
    }
    this.shadow.position.set(x, 0.02 + this.padLift(x, z), z)
    this.shadow.visible = this.heroRoot.visible
  }

  /** The mouse captured in first person, as in a mission; handed back for
   *  the lab, a station's panel, a pedestal's card, a dialog. */
  wantsLock(): boolean {
    return this.lockWant
  }

  private syncLock(fpOn: boolean): void {
    const want = fpOn && this.free && !hubDialog.board
    if (want === this.lockWant) return
    this.lockWant = want
    if (!want) releasePointerLock()
    // Taken back at once where the browser allows (a key or click just
    // pressed); otherwise the next click on the view takes it.
    else if (this.input.device === 'mouse' && !this.input.lockRefused && !isPointerLocked()) requestPointerLock(this.input)
  }

  /** Standing on a pedestal's plinth (a story, job or gate pad). */
  private onPedestal(x: number, z: number): boolean {
    for (const sl of this.slots) if (sl.disc >= 0 && Math.hypot(x - sl.poi.x, z - sl.poi.z) < PAD_R) return true
    return false
  }

  /** On a pad he stands on its plinth. */
  private padLift(x: number, z: number): number {
    for (const sl of this.slots) {
      if (sl.disc < 0) continue
      if (Math.hypot(x - sl.poi.x, z - sl.poi.z) < PAD_R + 0.12) return PAD_TOP
    }
    // The teleporter: on its plate, stepping down over its rim.
    return 0.3 * (1 - smooth(1.2, 1.6, Math.hypot(x, z)))
  }

  private posePip(x: number, z: number, yaw: number, dt: number): void {
    // Pip hovers by Flux's left shoulder (clear of the cannon), a little ahead
    // of him; at a station's panel, beside him in the shot instead.
    // In first person he leads the way, a couple of metres ahead in the
    // view's left (where Flux looks, not where his body last turned), drawn
    // in short of a wall in front.
    const fk = smooth(0, 1, this.fp) * (1 - smooth(0, 1, this.panelK))
    const h = fk > 0.5 ? this.camYaw : yaw
    const lx = Math.cos(h)
    const lz = -Math.sin(h)
    let ahead = hubTab.value !== 'missions' ? -0.25 : 0.55 + fk * 2.65
    // (A tall screen is narrow: he keeps nearer the middle, further ahead.)
    const tall = this.camera.aspect < 1
    if (tall && hubTab.value === 'missions') ahead += fk * 0.6
    const out = hubTab.value !== 'missions' ? 1.05 : 0.85 + fk * (tall ? 0 : 0.55)
    if (fk > 0) {
      const tx = x + lx * out + Math.sin(h) * ahead
      const tz = z + lz * out + Math.cos(h) * ahead
      ahead *= Math.max(0.3, rayHit(x, z, tx, tz, this.walls) - 0.12)
    }
    _v.set(x + lx * out + Math.sin(h) * ahead, 1.95 - fk * 0.15 + Math.sin(this.t * 1.7) * 0.1, z + lz * out + Math.cos(h) * ahead)
    if (this.act === 'beam') _v.y += 0.6
    this.pipAt.lerp(_v, Math.min(1, dt * 3.2))
    this.pipRoot.position.copy(this.pipAt)
    // He looks where Flux looks; at a panel or with supplies, at the camera.
    const atCam = hubTab.value !== 'missions' || hubUi.pipReady || hubDialog.open
    const want = atCam ? Math.atan2(this.camPos.x - this.pipAt.x, this.camPos.z - this.pipAt.z) : h
    this.pipRoot.rotation.y += angDiff(want, this.pipRoot.rotation.y) * Math.min(1, dt * 4)
    animatePip(this.pip, this.t)
  }

  /** The camera: behind him, a station's framing, or a film moment. */
  private frame(x: number, z: number, yaw: number, dt: number): void {
    const cam = this.camera
    const panel = hubTab.value !== 'missions'
    this.panelK = Math.max(0, Math.min(1, this.panelK + (panel ? dt * 2.6 : -dt * 3)))
    // Chase: the camera trails round behind him as he walks (not while the
    // player steers it, and never swinging round to face him).
    const steering = this.t - this.lastLook < FOLLOW_YIELD
    const w = this.walker
    if (this.act === 'brief') {
      // Over his shoulder at the table, then round with him to the door.
      const k = smooth(BRIEF_HOLD, BRIEF_HOLD + BRIEF_TURN, this.actT)
      this.camYaw = BRIEF_SPOT.yaw + angDiff(0, BRIEF_SPOT.yaw) * k
    } else if (this.act === 'land') {
      // Home: from his front round to behind him. On a pedestal the shot
      // holds on him as he beams in.
      if (this.arrival.kind !== 'pad') this.camYaw += angDiff(yaw, this.camYaw) * Math.min(1, dt * (this.actT > 0.5 ? 2.2 : 0.4))
    } else if (this.camAim !== null && !panel) {
      const d = angDiff(this.camAim, this.camYaw)
      this.camYaw += d * Math.min(1, dt * 2.4)
      if (Math.abs(d) < 0.02) this.camAim = null
    } else if (this.fp > 0.5) {
      // His eyes: the player looks where they like; a tap's walk (and its
      // turn to the place at the end) turns the view with him.
      if (!steering && !panel && (w.route.length > 0 || !Number.isNaN(w.endYaw))) this.camYaw += angDiff(yaw, this.camYaw) * Math.min(1, dt * 3)
    } else if (!steering && w.stride > 0.2 && !panel) {
      const d = angDiff(yaw, this.camYaw)
      if (Math.abs(d) < Math.PI * 0.6) this.camYaw += d * Math.min(1, dt * FOLLOW_RATE * w.stride)
    }
    const pitch = this.act === 'beam' ? CAM_PITCH + 0.12 * smooth(0, BEAM_T, this.actT) : this.camPitch
    const cy = Math.cos(pitch)
    const fx = Math.sin(this.camYaw) * cy
    const fz = Math.cos(this.camYaw) * cy
    const fy = Math.sin(pitch)
    const px = x
    const pz = z
    const py = PIVOT_H + this.padLift(x, z)
    // Kept in front of the walls: shortened at once, let out slowly.
    const want = CAM_DIST * (this.act === 'beam' ? 1 + 0.25 * smooth(0, BEAM_T, this.actT) : 1)
    const ex = px - fx * (want + 0.35)
    const ez = pz - fz * (want + 0.35)
    const hit = Math.min(rayHit(px, pz, ex, ez, this.walls), zoneAt(px, pz) === 'lab' ? rayHitPosts(px, pz, ex, ez, this.gaussAsleep ? LAB_POSTS : LAB_POSTS_AWAKE) : 1)
    const room = Math.max(0.9, hit * (want + 0.35) - 0.35)
    this.camDist = room < this.camDist ? room : this.camDist + (room - this.camDist) * Math.min(1, dt * 2.5)
    const d = Math.min(this.camDist, room)
    _v.set(px - fx * d, py - fy * d + 0.35, pz - fz * d)
    _w.set(px, py, pz)
    // First person: the camera flies forward into his head, the view turning
    // from his back to where he looks.
    const fk = smooth(0, 1, this.fp)
    if (fk > 0) {
      // The missions' eye bob: up and down twice a sway, side to side once.
      const eyeY = EYE_H + this.padLift(x, z) + Math.sin(this.bob * 2) * 0.042 * this.bobAmp
      const side = Math.cos(this.bob) * 0.028 * this.bobAmp
      const ex = x - Math.cos(this.camYaw) * side
      const ez = z + Math.sin(this.camYaw) * side
      const pc = Math.cos(this.fpPitch)
      _v.lerp(_s3.set(ex, eyeY, ez), fk)
      _w.lerp(_s3.set(ex + Math.sin(this.camYaw) * pc * 10, eyeY + Math.sin(this.fpPitch) * 10, ez + Math.cos(this.camYaw) * pc * 10), fk)
    }
    // A station's panel: Flux framed beside it, as the old lab framed him.
    if (this.panelK > 0) {
      const k = smooth(0, 1, this.panelK)
      const portrait = cam.aspect < 1
      const f = this.panelFacing()
      const ffx = Math.sin(f)
      const ffz = Math.cos(f)
      const lx = -ffz
      const lz = ffx
      const back = portrait ? 6.4 : 5.2
      const side = portrait ? 0 : 1.55
      const pX = x + ffx * back + lx * side
      const pZ = z + ffz * back + lz * side
      const hit2 = rayHit(x, z, pX, pZ, this.walls)
      const pk = Math.max(0.35, hit2 - 0.05)
      _v.lerp(_s3.set(x + (pX - x) * pk, portrait ? 1.3 : 1.5, z + (pZ - z) * pk), k)
      _w.lerp(_s3.set(x + lx * (portrait ? 0 : 1.6) * pk, portrait ? -0.55 : 1.0, z + lz * (portrait ? 0 : 1.6) * pk), k)
    }
    // The rank boards: straight in front of them (`world/labBoards.ts`). From out
    // in the hall it cuts there and back, no flight through the walls.
    const reading = hubDialog.board && this.boardSet.length > 0
    if (reading !== (this.boardK > 0) && zoneAt(x, z) !== 'lab') this.boardK = reading ? 1 : 0
    this.boardK = Math.max(0, Math.min(1, this.boardK + (reading ? dt * 1.8 : -dt * 2.4)))
    boardView.single = singleBoard(cam.aspect) && this.boardSet.length > 1
    if (!reading && this.boardK === 0) boardView.focus = this.boardF = MIDDLE
    this.boardF += (boardView.focus - this.boardF) * Math.min(1, dt * 7)
    const bk = smooth(0, 1, this.boardK)
    if (bk > 0) {
      const shot = boardShot(cam.aspect, this.boardF, this.boardSet)
      _v.lerp(_s3.set(shot.x, shot.y, shot.z), bk)
      _w.lerp(_s3.set(shot.tx, shot.ty, shot.tz), bk)
    }
    this.camPos.copy(_v)
    this.camLook.copy(_w)
    cam.position.copy(_v)
    cam.lookAt(_w)
    // …and its roll.
    if (fk > 0) cam.rotateZ(Math.cos(this.bob) * 0.006 * this.bobAmp * fk * (1 - bk))
    // His body out of the way of the eye (never the camera inside his head).
    if (Math.hypot(_v.x - x, _v.y - (1.25 + this.padLift(x, z)), _v.z - z) < 0.95) this.heroRoot.visible = false
    // Nobody stands between the reader and the boards, no column of light either.
    this.pipRoot.visible = bk < 0.25
    if (bk > 0.25) this.heroRoot.visible = this.shadow.visible = false
    if (bk > 0) this.lightMat.set(this.homeBeam, _c.set('#7ff4ff'), 0.12 * (1 - bk))
    this.lightMat.set(this.shaftLight, _c.set(SHAFT.color), SHAFT.strength * (1 - bk))
    const portrait = cam.aspect < 1
    const chaseFov = portrait ? Math.min(82, 56 / Math.max(0.55, cam.aspect)) : 55
    const walkFov = chaseFov + (fovForAspect(cam.aspect) - chaseFov) * fk
    const panelFov = portrait ? 46 : 38
    cam.fov = walkFov + (panelFov - walkFov) * smooth(0, 1, this.panelK)
    cam.fov += (boardFov(cam.aspect) - cam.fov) * bk
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }

  /** The boards' faces: painted when what they say changes, sharp for the view
   *  that reads them. */
  private stepBoards(): void {
    if (this.boards) this.boards.tick(facePx(this.camera.aspect, getRenderer().domElement.height, this.boardSet))
  }

  /** Every marker's spot on screen, for the hub's labels (`HubMarkers.vue`). */
  private writeMarks(x: number, z: number): void {
    const cam = this.camera
    const vw = getRenderer().domElement.clientWidth || 1
    const vh = getRenderer().domElement.clientHeight || 1
    const inLab = zoneAt(x, z) === 'lab'
    const pinned = this.trailTarget()?.id
    for (const sl of this.slots) {
      const p = sl.poi
      const dist = Math.hypot(p.tx - x, p.tz - z)
      const sameSide = p.side === 0 && p.row < 0 ? inLab : !inLab
      let a = sameSide ? 1 - smooth(MARK_NEAR - MARK_FADE, MARK_NEAR, dist) : 0
      if (p.id === pinned) a = Math.max(a, 1)
      this.placeMark(p.id, sl.mark, dist, a, cam, vw, vh)
    }
    _v.copy(this.pipRoot.position)
    _v.y += 0.55
    this.placeMark('pip', _v, 0, 1, cam, vw, vh)
  }

  private placeMark(id: string, at: Vector3, dist: number, alpha: number, cam: PerspectiveCamera, vw: number, vh: number): void {
    let m = hubMarks.get(id)
    if (!m) {
      m = { x: 0, y: 0, onScreen: false, dist: 0, alpha: 0 }
      hubMarks.set(id, m)
    }
    _s3.copy(at).project(cam)
    // Behind the camera the projection mirrors: flip it, so the edge clamp
    // points the right way.
    _w.copy(at).sub(cam.position)
    const behind = _w.dot(this.camDir()) < 0
    let nx = behind ? -_s3.x : _s3.x
    let ny = behind ? -_s3.y : _s3.y
    const on = !behind && nx > -1 && nx < 1 && ny > -1 && ny < 1
    if (!on) {
      const k = 0.9 / Math.max(Math.abs(nx), Math.abs(ny), 1e-3)
      nx *= k
      ny *= k
    }
    m.x = ((nx + 1) / 2) * vw
    m.y = ((1 - ny) / 2) * vh
    m.onScreen = on
    m.dist = dist
    m.alpha = alpha
  }

  private readonly dirScratch = new Vector3()
  private camDir(): Vector3 {
    return this.camera.getWorldDirection(this.dirScratch)
  }

  resize(w: number, h: number): void {
    this.vmCamera.aspect = w / h
    this.vmCamera.fov = w < h ? 58 : 50
    this.vmCamera.updateProjectionMatrix()
    this.fx.setScale(h * getRenderer().getPixelRatio(), this.camera.fov)
  }

  /** The pup watches Flux, wags, and spins when he comes over. */
  private stepPup(dt: number): void {
    const r = this.pup
    if (!r) return
    const w = this.walker
    const px = r.root.position.x
    const pz = r.root.position.z
    const d = Math.hypot(w.x - px, w.z - pz)
    const near = d < 2.6
    if (near && !this.pupNear) this.pupSpin = 0.55
    this.pupNear = near
    this.pupSpin -= dt
    r.root.rotation.y = Math.atan2(w.x - px, w.z - pz)
    posePup(r, this.t, 0, this.pupSpin > 0 ? 1 - this.pupSpin / 0.55 : 0, d < 6 ? 0.6 : 0)
  }

  dispose(): void {
    this.disposed = true
    this.pup?.dispose()
    this.pup = null
    this.lockWant = false
    boardClosed()
    this.fx.dispose()
    this.fire?.dispose()
    this.boards?.dispose()
    this.boards = null
    this.trail.dispose()
    for (const o of this.owned) {
      if ('geo' in o) o.geo.dispose()
      else o.mat.dispose()
    }
    this.scene.traverse((o) => {
      const m = o as Mesh
      // (A Master's figure is kept for the next visit; only its copy on the GPU goes.)
      m.geometry?.dispose()
    })
    this.vmScene.traverse((o) => {
      const m = o as Mesh
      if (m.geometry) m.geometry.dispose()
    })
    resetHubUi()
  }
}
