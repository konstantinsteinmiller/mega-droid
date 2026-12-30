import type { BossId } from '../models/bosses'
import type { Group, Mesh, Object3D, Sprite } from 'three'
import type { Rig } from '../models/kit'
import type { EnemyKind } from '../models/enemies'
import type { EnemyMotion } from '../models/motion'
import type { EnemyDef, Element } from '../data/enemies'
import type { Nav } from '../world/nav'
import type { MapData } from '../world/levelGen'
import type { Particles } from '../fx/particles'
import type { FloorMarkers, ShockRings } from '../fx/markers'
import type { FrostWave } from '../fx/frostWave'
import type { BossShield } from '../fx/bossShield'
import type { GroundWave } from '../fx/groundWave'
import type { FireWave } from '../fx/fireWave'
import type { VoltWave } from '../fx/voltWave'
import type { WindWave } from '../fx/wind'
import type { MagnetWave } from '../fx/magnetWave'
import type { TideWave } from '../fx/tideWave'
import type { ScrapWave } from '../fx/scrapWave'
import type { NeonWave } from '../fx/neonWave'
import type { RotorWave } from '../fx/rotorWave'
import type { DrillWave } from '../fx/drillWave'
import type { VexWave } from '../fx/vexWave'
import type { ShadowCopies } from './shadowCopies'
import type { Plasma } from '../fx/plasma'
import type { ShotProp, ShotStyle } from '../fx/weaponShots'

/**
 * Shared shapes for the mission sim. Kept free of three.js VALUES (types only)
 * so the pure logic modules stay unit-testable.
 */

export type EnemyState = 'idle' | 'alert' | 'engage' | 'tele' | 'act' | 'recover' | 'stun' | 'dead'

export interface Enemy {
  id: number
  kind: EnemyKind
  def: EnemyDef
  level: number
  elite: boolean
  boss: boolean
  element: Element
  /** i18n key of the display name. */
  nameKey: string
  x: number
  z: number
  y: number
  px: number
  pz: number
  py: number
  yaw: number
  vx: number
  vz: number
  hp: number
  maxHp: number
  dmg: number
  room: number
  awake: boolean
  /** A lesson's machine: stays asleep whatever it sees until it is hurt. */
  hold?: boolean
  /** A tutorial doorway teaser (`sim/roomPayoff.ts`): asleep, it walks to
   *  (x, z), facing its way and then (lx, lz) (`back`: at a run, home), and
   *  does not wake from sight meanwhile. */
  tease?: { x: number; z: number; lx: number; lz: number; back: boolean; /** Its speed now (m/s). */ v?: number }
  /** A rooted machine hit away from its spot (while it peeked): it goes back
   *  there whatever else it does. */
  backTo?: { x: number; z: number }
  /** Its post in its room (#233): with Flux outside the room it goes back
   *  there and holds, instead of following him into the doorway (two of them
   *  stacked up in it), and it never leaves its leash. */
  post?: { x: number; z: number }
  /** The slide lesson's Stomper (`enemies.pounce`): it stands its ground, no
   *  hops and no attacks of its own, until the lesson sends it at Flux. */
  pounce?: boolean
  /** What its shock rings are drawn as, when it has a wave of its own
   *  (`fx/groundWave.ts` `elementWave`: the Lodestone Golem's coil). */
  wave?: GroundWave | null
  /** Where one of its rocks breaks (world place, size): drawn by what it has
   *  of its own (the Burrow Wyrm's `fx/wyrmEarth.ts`). */
  spill?: ((x: number, y: number, z: number, size: number) => void) | null
  /** A leap's arc top (m) in place of its own, until it lands. */
  leapApex?: number
  /** A boss before its entrance: not in the arena yet, so it is not drawn,
   *  hit, aimed at, woken or bumped into. Its intro drops it in. */
  offstage?: boolean
  /** The tutorial's ambush (#Event-Analysis): held offstage until it strikes. */
  ambush?: boolean
  /** Held offstage until Vex's ship drops it (`sim/stages/vexDrop.ts`); its
   *  room's way on waits for it like for the rest of the room. */
  awaitDrop?: boolean
  /** A Bulwark's parried shots hit this hard (× what they would; absent 1):
   *  the Blaze Depot's, 40 % softer (Event-Analysis 2.8.3). */
  returnMul?: number
  /** A Bulwark's parry shove, the time left in it (s, `BULWARK_PARRY_ANIM`). */
  parryAnim?: number
  /** The Warden's crawlers out of its shell (`WARDEN_BROOD` at once, `WARDEN_MITES` in all)… */
  brood?: Enemy[]
  hatched?: number
  /** A Scrapling's (a crawler's) hop out of the Scrapper: the height it starts from (m). */
  hopY?: number
  /** …or let down from high up (the Arc Spider's brood): how long it takes (s). */
  hopT?: number
  /** Knocked out of the air by a stun: how fast it is falling (m/s, `fallStunned`). */
  fallV?: number
  /** Under the floor (a Mole Driller between surfacings, the Drill Master's
   *  burrow): not drawn, hit or aimed at; it still moves and acts. */
  buried?: boolean
  /** A Master's echo (the Fortress's Twin Masters): whose rig and attacks. */
  echoOf?: BossId
  /** (2026-12-15) A blue Rotor Drone (a training drone, an Armour Drone):
   *  it never attacks, only takes shots. */
  harmless?: boolean
  /** A machine asleep in disguise (the crate golem as a supply crate): drawn
   *  and hit like the prop it pretends to be, but never noticed, aimed at or
   *  locked on to as a machine, never woken by sight, noise or a room-mate —
   *  and a hit wakes it without hurting it. */
  dormant?: boolean
  /** A fixture (the hidden way's held blue drones, #220): it hangs where
   *  the level put it for good. Never woken (by sight, noise, a room-mate or
   *  a beam-in), never beamed back to a room by the walkthrough, never a
   *  stand-in. */
  fixture?: boolean
  /** A sleeping crate golem held up by a room's crane (#114): its height
   *  over the floor while it hangs (offstage meanwhile, no body on the floor). */
  hang?: number
  /** A mini-boss (the Fortress's gatekeepers): no kill-cam, a checkpoint. */
  mini?: boolean
  /** A gate's mini-boss (`sim/gateBoss.ts`): it holds a hall on the route. */
  gate?: boolean
  /** A challenge room's mini-boss (`sim/miniBosses.ts`): its registry entry,
   *  its room and its module's scratch. Its own AI runs it, not `updateEnemy`. */
  challenge?: import('./miniBoss/types').MiniBossState
  /** Crate golem only: its state beyond the shared machine (sim/enemies.ts). */
  golem?: import('./enemies').GolemState
  /** Searchlight Drone only: its pool of light, its lamp, a called strike. */
  spot?: import('./enemies').SpotState
  /** Shade only: its leap clock, its slash combo, its squash (view). */
  shade?: import('./enemies').ShadeState
  /** Ice Golem only: the fight it shares with the Icebreaker Brute (`sim/iceGolem.ts`). */
  iceFoe?: import('./iceGolem').IceState
  state: EnemyState
  st: number
  cd: number
  /** Current attack id (kind-specific). */
  attack: string
  step: number
  teleDur: number
  teleRed: boolean
  /** 0..1: how "shut" the defence is (hardhat helmet down, trooper shield up). */
  guard: number
  aim: number
  stunT: number
  /** Stun diminishing returns (`tryStun`): stuns in the current chain, time
   *  since the last one (s), and a stun immunity still running (s). */
  stunN: number
  stunAge: number
  stunImmune: number
  /** The ranged fallback (`fallbackTick`): time spent unable to close on
   *  Flux (s), and where it stood when the last progress check began. */
  /** A hazard hit it a moment ago (s left): one hit per burst. */
  hazardCd?: number
  farT?: number
  farX?: number
  farZ?: number
  farCheck?: number
  /** Far from Flux and awake this long (s):  puts it back to sleep. */
  drowseT?: number
  flash: number
  path: Array<[number, number]> | null
  pathT: number
  /** 0..1 locomotion: the ground actually covered per tick / top speed
   *  (measured by `stepMotion`, mirrors `mo.walk`). Bosses run their own. */
  walk: number
  anim: number
  /** Animation channels (idle, distance-driven gait, eased attacks); see
   *  models/motion.ts. Advanced per tick, read by the pose functions. */
  mo: EnemyMotion
  /** Scratch slots for per-kind state. */
  a: number
  b: number
  tx: number
  tz: number
  sx: number
  sz: number
  hitPlayer: boolean
  rig: Rig
  root: Group
  shadow: Mesh
  /** Its tell (`fx/teleRing.ts`). */
  ring: Object3D
  deathT: number
  /** Guard broken by a full charge: defence is down until this counts out. */
  guardBreakT: number
  /** Last time this enemy took damage (for the floating HP bar). */
  hurtAt: number
  /** Boss-only: which Core Master, whether phase 2 has begun. */
  bossId: import('../models/bosses').BossId | null
  phase2: boolean
  /** Extra seconds a boss's entrance or phase-2 roar runs while a story scene speaks over it (#117). */
  beatHold?: number
  /** Boss-only (#188): attacks started so far (the charged blast and the
   *  homing salvo come on a count, `sim/bosses.ts` `bossSpecial`), the
   *  seconds its shield bubble still holds (untouchable meanwhile), and the
   *  bubble itself (made on its first charge). */
  bossN?: number
  /** Boss-only (#211): which of Vex's rooms it is in (0 roof, 1 reactor hall, 2 Core ring), and whether its stage-2 attack has been shown since the stage began (it leads the first attack after the roar). */
  bossStage?: number
  newSeen?: boolean
  /** Boss-only (#211): a heading a pattern keeps for itself (the Core sweep's start). */
  c0?: number
  bossShield?: number
  /** How long the charge under the bubble takes in all (s). */
  blastT?: number
  shieldMesh?: BossShield | null
  /** The tutorial's boss (#188): its charged attacks wait for phase 2, and
   *  its blast charges longer. */
  onboard?: boolean
  /** Boss-only, New Game+ (`sim/ngPlus.ts`): tells and cooldowns × this,
   *  and the chance of a quick follow-up attack. Absent: 1 and none. */
  tempo?: number
  followUp?: number
  /** Status effects from special weapons. */
  burnT: number
  burnDps: number
  frozenT: number
  /** The Ice Lance's shell of ice and how far it has grown, 0..1 (`fx/iceShell.ts`). */
  ice?: import('three').Group
  iceK?: number
  /** Id of the special weapon that last hit (weapon XP on kill). */
  lastWeapon: string
  /** The climb (terrain maps): the height of the platform it stands on.
   *  `y` stays relative to it, so the AI is the flat one; only the world
   *  position (drawing, shot origins, hit tests) adds it. Absent = 0. */
  floor?: number
  /** In the air between two floors (`sim/leap.ts`); its `y` carries the arc. */
  leap?: import('./leap').Leap
  /** What a Twin Master keeps between ticks (`sim/twinMasters.ts`). */
  twin?: import('./twinMasters').TwinMem
  /** Its walking speed and pause as built, the pause's share now and (a boss's)
   *  the share of its distance it keeps: `def` is a
   *  copy paced to the player's skill (`sim/foresight.ts`). */
  pace?: { speed: number; cooldown: number; pause: number; band: number }
  /** Hunting the Crimson, not Flux (`sim/crimson.ts`). */
  prey?: import('./crimson').Crimson | null
  preyWorld?: World
  /** Flux was not in its room when it last chose whom to hunt (`sim/crimsonRooms.ts`). */
  lone?: boolean
  /** Dragged along (x, z) for `t` s more (the Crimson's lasso). */
  tug?: { x: number; z: number; t: number } | null
  /** The charge level of the last player shot that struck it (`CombatSystem.damageEnemy`). */
  lastCharge?: number
  /** The climb: the last spot that stood on ground it fits (`tendFoe`). */
  safeX?: number
  safeZ?: number
  /** The climb: the rectangle (x0, z0, x1, z1) it may not leave — its own
   *  platform — and, for a flyer, the band of heights it follows the player
   *  through. */
  leash?: [number, number, number, number]
  /** The climb: the flat region of floor a ground machine may walk (`sim/roam.ts`). */
  roam?: number
  hover?: [number, number]
  /** Never steps from its spot (it still turns and fights): the tutorial's
   *  block teacher, which walked out of its lesson. */
  rooted?: boolean
  /** A Burst Drone (`sim/enemies.ts`, BURST_DEF): a violet Rotor Drone that
   *  keeps its distance and fires bursts instead of ramming. */
  burst?: boolean
  /** An Armour Drone: a blue Rotor Drone a quick shot only TINKs off; any
   *  charged shot gets through (the charge room's lesson, in a fight). */
  armored?: boolean
  /** A Repair Drone (`sim/repairDrones.ts`): a green Rotor Drone that never
   *  attacks; it flies to a fallen drone of its room and rebuilds it. */
  repair?: boolean
  /** Where a Repair Drone is flying to rebuild a wreck (null: none), and how
   *  long it has been at work there (s). */
  repairTo?: { x: number; z: number } | null
  repairT?: number
  /** Rebuilt by a Repair Drone: its second fall pays nothing (no bolt farm). */
  rebuilt?: boolean
  /** A champion: 50 % more health than its kind, a silver frame on its bar. */
  champion?: boolean
  /** A swarm machine (`createEnemy`'s `weak`): smaller and frailer. The
   *  tutorial's floor on a hit (`tutorialHitFloor`) spares these. */
  weak?: boolean
  /** Its fall lowers its room's drawbridges (the tutorial cliff hall's Hardhat,
   *  `sim/stages/drawbridge.ts`). */
  opensBridge?: boolean
  /** Under 30 % health it calls a Burst Drone down over itself (the tutorial
   *  golem, `Mission.stepGolemCall`), once: `calledDrone`. */
  callsDrone?: boolean
  /** A reward wave's drone (`sim/tutorialLife.ts`): a bonus, never one the
   *  walkthrough or the sweep's level-up waits on. */
  bonus?: boolean
  /** A machine that fights but holds no door, no objective and no sweep (the
   *  Store room's drones after its chest, `Mission.chestRoomDrones`); unlike a
   *  bonus it is rebuilt by a Repair Drone, and pays as any machine. */
  optional?: boolean
  /** An `optional` one on a platform nobody has to climb (the belt hall's deck,
   *  #255): no lock and no fight before Flux is up there or hits it. */
  aloft?: boolean
  /** Offstage until Flux has ridden into the belt hall (`sim/stages/belts.ts`). */
  lampCue?: boolean
  /** One of Dr. Vex's spy cams (`sim/tutorialLife.ts`). */
  spyCam?: boolean
  calledDrone?: boolean
  /** Coming down from high over the room to its hover height before it fights
   *  (the golem's Burst Drone). */
  sinking?: boolean
  /** A sky shoot's drone (#178, `sim/skyShoot.ts`): a target, not a machine.
   *  It never wakes or attacks, its flight is the sky shoot's, a quick shot
   *  does a third of its damage, and its fall drops nothing. */
  sky?: boolean
  /** Fallen apart into its parts (`fx/shatter.ts`): its own model hides. */
  shattered?: boolean
  /** Time saved up while it thinks at the slow rate (`enemies.aiStep`). */
  aiAcc?: number
  /** The time its last step covered while it is seen from afar and thinks at
   *  FAR_STEP: the picture runs from px to x over it (`enemies.farStep`). */
  paceT?: number
  /** It was hit from afar: this long (s) it is not stopped (`enemies.mayStop`). */
  hotT?: number
  /** Its height over the ground at that step's start. */
  pfloor?: number
  /** Where `keepClear` last found it clear, and when (`world.time`): an
   *  unmoved machine is checked again only KEEP_CLEAR_IDLE s later. */
  clearX?: number
  clearY?: number
  clearZ?: number
  clearT?: number
}

export type ShotKind = 'pellet' | 'charge1' | 'charge2' | 'charge3' | 'enemy' | 'shell' | 'reflect' | 'special' | 'rock'

export interface Shot {
  active: boolean
  /** Into how many hops its last step was cut (`combat.ts`). */
  hops?: number
  owner: 'player' | 'enemy'
  kind: ShotKind
  x: number
  y: number
  z: number
  px: number
  py: number
  pz: number
  vx: number
  vy: number
  vz: number
  dmg: number
  crit: boolean
  radius: number
  life: number
  pierce: number
  hitIds: number[]
  homing: Enemy | null
  /** Aimed at this machine's weak spot (`data/weakspots.ts`): the crosshair
   *  was on it when fired. Only such a shot can land one; the auto-aim's never. */
  weakOf?: Enemy | null
  /** Which of its weak spots (`weakSpotAt`'s `i`). */
  weakIdx?: number
  /** How close it has come to that spot so far (m): once it is past it, it
   *  is an ordinary shot. */
  weakBest?: number
  turn: number
  source: Enemy | null
  blockable: boolean
  /** Ballistic shells: start, target, time. */
  sx: number
  sy: number
  sz: number
  tx: number
  tz: number
  t: number
  dur: number
  /** How high it arches (m; none: a lob's own). */
  rise?: number
  color: string
  sprite: Sprite
  core: Mesh | null
  element: Element
  /** Special weapon id when kind === 'special'. */
  weapon: string
  /** Fired by hand at a machine: 1 a quick shot, 2 a charged one (`onShotJudged` as it ends), `assisted` by the lock-on. */
  judge?: 0 | 1 | 2
  assisted?: boolean
  /** A machine's shot that will strike Flux where he stood as it left. */
  aimed?: boolean
  /** A Neon Blade on its way back (it turned at half its flight). */
  back?: boolean
  /** A player shot that has cleared the level's walls (#169): it flies on
   *  into the sky, where the city's traffic can be shot down. */
  sky?: boolean
  /** Enemy orbs that steer toward the player and can be shot down. */
  homePlayer: boolean
  /** A Master's homing missile (#188): it turns at most `turn` rad/s, a
   *  block takes it whole, and slid through it loses its lock (`lost`) and
   *  flies straight on into a wall. */
  missile?: boolean
  lost?: boolean
  /** The Sentinel Prototype's seeker (`fireSeeker`): its cruising speed (m/s).
   *  A missile that never tires of him: slid through it loses him, a held
   *  shield takes a shot's share of it, a perfect block all, and it is gone. */
  seeker?: number
  destructible: boolean
  /** Special-weapon payloads: burn (dps, s) / freeze (s) applied on hit. */
  burn: number
  freeze: number
  /** A crate golem's rock (a tumbling stone mesh, fx/rubble.ts) in place of the glow core. */
  rock?: Object3D | null
  /** What a shot of the buster is drawn as (`fx/plasma.ts`), while it flies. */
  plasma?: Plasma | null
  /** The themed part this shot flies as (`fx/weaponShots.ts`) in place of the
   *  round core, and the ones its pool slot has built so far. */
  prop?: ShotProp | null
  /** …and its size against the prop's own (a Master's is larger than Flux's). */
  propSize?: number
  /** A lobbed shell's `t` one tick ago (it is drawn in between). */
  pt?: number
  props?: Partial<Record<ShotStyle, ShotProp>>
}

export type PickupKind = 'bolt' | 'hp' | 'hpBig' | 'we' | 'weBig' | 'core'

export interface Pickup {
  active: boolean
  kind: PickupKind
  value: number
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  t: number
  root: Group
  magnet: boolean
  /** Its planned landing spot and floor height (`sim/pickupToss.ts`); a
   *  NaN `ref` is a free toss (a bolt shed over a pit). */
  hx: number
  hz: number
  ref: number
  /** A room-clear's bolt trail (Event-Analysis 2.8.3): it lies on the way
   *  on until Flux walks past it, never vacuumed after the fight. */
  trail?: boolean
}

export interface CombatPlayer {
  hp: number
  maxHp: number
  we: number
  maxWe: number
  power: number
  maxPower: number
  powerDelay: number
  charge: number
  charging: boolean
  fireCd: number
  blocking: boolean
  blockPressedAt: number
  /** After a parry the shield is lowered for the counter (s left): firing
   *  works even with block still held. A fresh block press raises it again. */
  riposteT: number
  guardBroken: number
  slideT: number
  slideCd: number
  slideDX: number
  slideDZ: number
  iframes: number
  hurtT: number
  target: Enemy | null
  recoil: number
  dead: boolean
  lastStandUsed: boolean
}

export interface World {
  map: MapData
  nav: Nav
  time: number
  /** `y`: the height of the player's feet (the climb; 0 on a flat map). */
  player: { x: number; z: number; yaw: number; pitch: number; y?: number; vx?: number; vz?: number }
  combat: CombatPlayer
  enemies: Enemy[]
  fx: Particles
  markers: FloorMarkers
  shocks: ShockRings
  /** Every projectile in flight (the CombatSystem's pool, which puts itself
   *  here): a crate golem watches for charged shots coming its way. */
  shots?: readonly Shot[]
  /** The stage's darkness now (0 lit … 1 a blackout): a Searchlight Drone
   *  sweeps faster in the dark. Absent: lit. */
  gloom?: number
  /** What the machines know about the player: how good he is, where he is going,
   *  how he gets away (`sim/foresight.ts`). Absent: they play as built. */
  foresight?: import('./foresight').Foresight
  /** What a machine can read of Flux's kit: how long his charge takes. */
  stats?: { readonly chargeTimeMul: number }
  /** `worldY`: the shot is already aimed in world heights (the crate golem's
   *  rock), so a climb must not lift and tip it again. */
  fireEnemyShot(e: Enemy, x: number, y: number, z: number, dx: number, dy: number, dz: number, speed: number, dmg: number, worldY?: boolean): void
  lobShell(e: Enemy, tx: number, tz: number, dur: number, dmg: number): void
  /** Boss hazards (see CombatSystem). */
  spawnWave(e: Enemy, x: number, z: number, dx: number, dz: number, speed: number, halfWidth: number, range: number, dmg: number, color: string): void
  spawnRing(e: Enemy, x: number, z: number, speed: number, maxR: number, dmg: number, color: string): void
  fireOrb(e: Enemy, x: number, y: number, z: number, speed: number, dmg: number): void
  /** A Master's homing missile (#188), launched along (dx, dz). */
  fireMissile?(e: Enemy, x: number, y: number, z: number, dx: number, dz: number, speed: number, turn: number, dmg: number, color: string): void
  /** The Sentinel Prototype's slow seeker, out of its tube along (dx, dy, dz);
   *  `life` s until it burns out. */
  fireSeeker?(e: Enemy, x: number, y: number, z: number, dx: number, dy: number, dz: number, speed: number, life: number, dmg: number): void
  /** Drag the player toward (x, z) at `speed` m/s for `dur` s (a boss's pull). */
  pull?(x: number, z: number, speed: number, dur: number): void
  /** Flux walks at `mul` of his speed for `dur` s (an Arc Spider's web). */
  slowPlayer?(mul: number, dur: number): void
  /** The floor under Flux is ice for `dur` s: his walk slides (#253, the Icebreaker Brute's rink). */
  icePlayer?(dur: number): void
  /** Flux's walk turned round for `dur` s: forward is back, left is right (#253, the Lodestone Golem's flip). */
  invertPlayer?(dur: number): void
  /** Flux frozen solid for `dur` s (#211, the Frost Master's Absolute Zero): he cannot walk, slide or shoot; a hit breaks it early. */
  freezePlayer?(dur: number): void
  /** The Frost Master's frost wave (`fx/frostWave.ts`), in a level that has him. */
  frost?: FrostWave | null
  /** …and the Blaze Master's fire wave (`fx/fireWave.ts`). */
  fire?: FireWave | null
  /** …and the Volt Master's lightning (`fx/voltWave.ts`). */
  volt?: VoltWave | null
  /** …and the Gale Master's wind (`fx/wind.ts`). */
  wind?: WindWave | null
  /** …and the Magnet Master's: his field. */
  magnet?: MagnetWave | null
  /** …and the Tide Master's water (`fx/tideWave.ts`). */
  tide?: TideWave | null
  /** …and the Scrapyard Master's scrap (`fx/scrapWave.ts`). */
  scrap?: ScrapWave | null
  /** …and the Neon Master's light (`fx/neonWave.ts`), and his two copies in the dark (`sim/shadowCopies.ts`). */
  neon?: NeonWave | null
  /** …and the Rotor Master's wash (`fx/rotorWave.ts`). */
  rotor?: RotorWave | null
  /** …and the Drill Master's broken ground, his mounds and holes (`fx/drillWave.ts`). */
  drill?: DrillWave | null
  /** …and Dr. Vex's crimson light and beam (`fx/vexWave.ts`); he has `volt` too. */
  vexWave?: VexWave | null
  shadows?: ShadowCopies | null
  /** The arena's cover pillar nearest (x, z) takes a hit (#211: Absolute Zero wears its shelter down). */
  crackPillar?(x: number, z: number): void
  /** The arena's crates and barrels, lifted off the floor for the Magnet Master's Scrap Storm (#211): where each stood. */
  takeArenaCrates?(): Array<{ x: number; y: number; z: number }>
  /** A machine joins the fight mid-mission (a Hornet Queen's drones). */
  addEnemy?(e: Enemy): void
  /** What a perfect block sent back (a saw blade) strikes the machine it came from, like a reflected shot. */
  strikeBack?(e: Enemy, dmg: number, x: number, y: number, z: number): void
  /** Melee / AoE / contact damage from an enemy to the player. `parryable`:
   *  an unblockable dash/charge contact a perfect block still parries — the
   *  attacker is stunned (a plain block only softens it, as before).
   *  `noChip`: a block takes all of it (a Master's homing missile, #188).
   *  `blast`: a slide's i-frames take none of it (a Master's charged blast,
   *  #188): only a raised shield, or being out of its reach. `quick`: the breath
   *  Flux gets after this hit (s; 0.8 without it): a volley's or a barrage's
   *  blows add up as long as he stands in them (#253). */
  hitPlayer(e: Enemy | null, dmg: number, opts: { blockable: boolean; parryable?: boolean; fromX: number; fromZ: number; kind: 'melee' | 'aoe' | 'shot'; hazard?: string; floorY?: number; noChip?: boolean; blast?: boolean; lob?: boolean; light?: boolean; proj?: boolean; quick?: number }): 'hit' | 'block' | 'parry' | 'miss'
  shake(amount: number): void
  sfx(name: string, x?: number, z?: number): void
}
