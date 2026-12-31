import { mulberry32, randInt, shuffle, type Rng } from './rng'
import type { Rarity, Slot } from '../data/items'
import type { EnemyKind } from '../models/enemies'

/**
 * ─── Procedural sector maps ──────────────────────────────────────────────────
 *
 * A map is a grid of 3 m cells. Rooms are GROWN off the start room: each new
 * room hangs off an existing one by a straight corridor with a sliding door at
 * the new room's threshold. That gives the Blades shape for free — a readable
 * main path of rooms with short side branches ending in treasure — and makes
 * the map a tree, so "the farthest room" is a well-defined objective / boss
 * room and a door always faces into the room it guards.
 *
 * Everything is reproducible from `seed`, which is what lets a mission
 * snapshot store only what the player changed.
 */

export const CELL = 3
export const WALL_H = 4.2

export const enum Cell { Void = 0, Room = 1, Corridor = 2 }

/** `challenge`: an optional mini-boss room off the route (`MapData.challenge`):
 *  no regular cast, no chest, never on the way to the objective. */
export type RoomRole = 'start' | 'combat' | 'treasure' | 'objective' | 'boss' | 'challenge'

/** The four grid neighbours, in a fixed order (+X, −X, +Z, −Z). */
export const DIRS4: ReadonlyArray<readonly [number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]]

export interface Room {
  id: number
  x0: number
  z0: number
  w: number
  h: number
  depth: number
  parent: number
  children: number[]
  role: RoomRole
  /** Door index leading INTO this room (none for the start room). */
  door: number
  /** Interior cells shuffled, minus cells next to doors (spawns, pickups). */
  spots: Array<[number, number]>
  /** Edge cells against a wall, minus doorways (crates, chests, terminals). */
  wallSpots: Array<[number, number, number]> // i, j, facing yaw
}

export interface Door {
  id: number
  i: number
  j: number
  /** Corridor axis: 'x' = corridor runs along X, so the panel spans Z. */
  axis: 'x' | 'z'
  /** Sign of travel from parent into child along the axis. */
  dir: 1 | -1
  from: number
  to: number
  boss: boolean
  /** The door of a challenge room (`MapData.challenge`): its own look
   *  (`buildDoor`'s challenge door), shut behind Flux until the mini-boss falls. */
  challenge?: boolean
  /** A shortcut's way out of its battle room into a route room further on
   *  (`world/climbFeature.ts`): not the room's door in (`Room.door`). */
  shortcut?: boolean
  /** The door of an optional training room (the tutorial's Perfect Block
   *  room): its own livery (`buildDoor`'s training door), never held. */
  training?: boolean
}

export interface Pillar {
  x: number
  z: number
  r: number
  /** A boss arena's cover pillar that has crumbled (`sim/bossArena.ts`). */
  gone?: boolean
}

/** See `MapData.roomStyle`. `prop` is a wall-mounted `DecorKind`. */
export interface RoomStyle {
  wall: string
  wallLow: string
  accent: string
  prop: string
}

export interface MapData {
  seed: number
  w: number
  h: number
  cell: Uint8Array
  /** Room id per cell (corridor cells hold -1). */
  room: Int16Array
  /** 1 where a static obstacle (pillar) blocks path-finding. */
  navBlock: Uint8Array
  rooms: Room[]
  doors: Door[]
  pillars: Pillar[]
  start: { x: number; z: number; yaw: number }
  /** Floor heights, ladders, lifts, pits and timed obstacles (the climb,
   *  `climbGen.ts`). Absent on every labyrinth map: those stay flat at y = 0
   *  and nothing below reads this unless it is there. */
  terrain?: Terrain
  /** A built tutorial's lessons per path room, start first (`WalkStep`s;
   *  `sim/walkthrough.ts` reads them instead of spreading its default). */
  walkSteps?: string[][]
  /** A built tutorial's cast per walkthrough room (by its place on the path),
   *  where the lesson's own teacher is not enough (`spawnTutorial`). */
  walkCast?: string[][]
  /** A built tutorial's charge-lesson pose, where it is not the start pad
   *  (#Event-Analysis: the lesson moved to the second room). */
  chargeAt?: { x: number; z: number; yaw: number }
  /** A built tutorial's one borrowed-weapon capsule (the weapon tease). */
  teaseCapsule?: { x: number; z: number; room: number; weapon: string }
  /** A built tutorial's cargo pod (Event-Analysis 2.1.3, `sim/tutorialLife.ts`):
   *  its foot on a wall's face (x, z), turned so +z is the room, in `room`. */
  cargoPod?: { x: number; z: number; yaw: number; room: number }
  /** A built tutorial's capsules further along its way, each another Core
   *  Master's power (#Event-Analysis 2026-12-07: a new toy at the two-minute
   *  mark, where the Fit test lost a player in ten per lesson room). */
  wayCapsules?: Array<{ x: number; z: number; room: number; weapon: string }>
  /** A built tutorial's room whose first entry replays the sky's show (Vex's
   *  ship, a drone bursting in the air: `TutorialOpening.encore`). */
  encoreRoom?: number
  /** A built tutorial's guide dog (#223, `sim/pupGuide.ts`): it leads from
   *  the start pad's door along the walk up to `room` (the cliff hall), where
   *  it leaps the pit from `leap` [x0, z0] to [x1, z1] and waits. */
  pupGuide?: {
    room: number; leap: [number, number, number, number]
    /** Its way through a room with something in the middle (x, z; by room id). */
    via?: Record<number, Array<[number, number]>>
  }
  /** A built tutorial's machines in rooms OFF the walkthrough's path (#220's hidden
   *  way), by room id: each at a cell of its own (`spawnTutorial`). */
  sideCast?: Record<number, Array<{
    kind: string; i: number; j: number; leash?: [number, number, number, number]
    /** Health on top of the tutorial's own (the Perfect Block room's Trooper: 3). */
    hpMul?: number
    /** Holds its spot (`Enemy.rooted`). */
    rooted?: boolean
    /** Its fall works the room's drawbridges (`Enemy.opensBridge`). */
    opensBridge?: boolean
    /** It stands on a platform nobody has to climb (#255): asleep until Flux
     *  is up there or hits it, and no door waits for it. */
    aloft?: boolean
    /** One beside a way nobody has to take: asleep until Flux is on that way (in
     *  its `leash`) or hits it, and no door waits for it. */
    strip?: boolean
    /** It comes in once Flux has ridden into the belt hall (`Enemy.lampCue`). */
    lampCue?: boolean
  }>>
  /** A built tutorial's optional Perfect Block training room (Event-Analysis
   *  2.1.3): its room, its door in from the Shield hall, the wall screen beside
   *  that door (its centre on the wall, facing into the hall) and where the
   *  block hologram plays inside. Off the walkthrough's path. */
  blockRoom?: {
    room: number
    door: number
    /** The panel's middle, its facing, and how far its face stands off the
     *  wall's face (m: its bracket reaches back into the wall). */
    screen: { x: number; y: number; z: number; yaw: number; off: number }
    holo: { x: number; z: number; yaw: number }
  }
  /** (Owner, 2026-12-15) The tutorial's other lesson rooms' wall screens, the
   *  Perfect Block screen's family (`fx/lessonScreen.ts`): the move, its
   *  room, the panel's middle and facing, and its stand-off from the wall. */
  /** The first room of the tutorial's hidden way (#220): finding it pays XP. */
  hiddenWay?: number
  /** A crane that shows itself (the tutorial's first): it waits with its crate
   *  at `from`, and as Flux walks into its room it rolls across to `to` and
   *  sets the crate down there, a supply (`Mission.stepCraneShow`). x, z (m). */
  craneShow?: { room: number; from: readonly [number, number]; to: readonly [number, number] }
  /** Rooms (by id) whose cast machines stand at a cell of their own and hold
   *  it (`Enemy.post`), by kind: [i, j]. The rest are placed by the doorway. */
  castPosts?: Record<number, Partial<Record<string, readonly [number, number]>>>
  lessonScreens?: Array<{ kind: 'charge' | 'slide' | 'kick' | 'weapon'; room: number; x: number; y: number; z: number; yaw: number; off: number }>
  /** Crates on the floor of cells outside any room (the hidden way's long corridor):
   *  `ox`/`oz` push the crate off the cell's centre (m), so the way stays open. */
  sideCrates?: Array<{ i: number; j: number; ox: number; oz: number }>
  /** Rooms with a round wall (`world/roundRoom.ts`). */
  round?: import('./roundRoom').RoundRoom[]
  /** A room's own look, by room id (the tutorial, #118): its walls' colours,
   *  its accent strips and the wall prop it repeats, so a player who walked
   *  back into it knows the room again. Missing: the theme's. */
  roomStyle?: Array<RoomStyle | undefined>
  /** A stage's beam-in room (off its first room, `Builder.beamRoom`): where
   *  Flux lands, and the door into the level it holds until the newest
   *  weapon has had its lesson. */
  beam?: { room: number; door: number }
  /** A boss stage's weapon lesson room behind the arena (`Builder.exitRoom`):
   *  its door from the arena (held until the boss is down) and the cell of
   *  its beam pedestal. */
  exit?: { room: number; door: number; pad: [number, number] }
  /** An optional mini-boss room off the route (`sim/challenge.ts`): the
   *  room, its door (from the room it hangs off) and the cell its mini-boss
   *  waits on. Carved by `addChallengeRoom` (a labyrinth) or
   *  `Builder.challengeRoom` (a hand-built map). */
  challenge?: { room: number; door: number; at: [number, number] }
  /** The sky shoot over a stage's room (#178, `sim/skyShoot.ts`): a ring of
   *  harmless drones to shoot down against the clock. */
  skyShoot?: SkyShootSpec
}

/** Where the sky shoot's drones circle: the room, its floor (m), the ring's
 *  middle (world m) and radius. */
export interface SkyShootSpec { room: number; x: number; z: number; y: number; r: number }

// ─── Terrain (the climb) ─────────────────────────────────────────────────────

/** Which way a ramp cell climbs: its floor rises across the cell toward
 *  +X, −X, +Z or −Z (0 = a flat cell). The stairs are drawn as steps, walked
 *  as a slope. */
export const enum Ramp { None = 0, PX = 1, NX = 2, PZ = 3, NZ = 4 }

/** A ladder bolted to the cliff face between two floors. */
export interface Ladder {
  /** The foot cell: the lower floor, in front of the wall. */
  i: number
  j: number
  /** From the foot cell toward the wall (and the top cell): one axis, ±1. */
  di: number
  dj: number
  /** Floor heights at the foot and at the top (m). */
  y0: number
  y1: number
  /** Off the main line: it leads to a reward ledge. */
  side: boolean
  /** A wall-kick shaft (the Blackout Boulevard's secret), not a ladder:
   *  slide at its foot facing the wall to kick up, and again, and again. */
  kick?: boolean
  /** A climb's way onto a shortcut (`Terrain.climbs`): no hop for the
   *  objective trail, which keeps to the main route. */
  branch?: boolean
  /** An untaught secret (the tutorial's hidden way): its holds, but no
   *  up-chevrons promising a climb nobody has been taught (2.6.4 playtests:
   *  a tablet player spent their last 74 s at the arrow). */
  secret?: boolean
}

/** A moving platform. `v` waits at its lower stop and rides up once stood
 *  on; `h` shuttles across a pit on a loop. Both stops are the platform's
 *  top centre. Under it the lift is a solid column (a piston, a hull), so
 *  nothing walks beneath it. A `v` lift with `loop` bobs between its stops
 *  on the mission clock like a shuttle, ridden or not (the Sky Docks'
 *  bobbing platforms). */
export interface Lift {
  kind: 'v' | 'h'
  /** Half extents of the platform (m). */
  hw: number
  hd: number
  ax: number
  ay: number
  az: number
  bx: number
  by: number
  bz: number
  /** Seconds per leg and dwell at each stop. */
  travel: number
  wait: number
  /** Loop offset (s) of an `h` (or looping) lift. */
  phase: number
  room: number
  /** A `v` lift that loops on the clock instead of waiting to be ridden. */
  loop?: boolean
  /** A ferry: it swims on two floats, the water this far (m) under its deck. */
  raft?: number
}

/** A piston crusher over a walkway cell: it warns, slams, holds, rises. */
export interface Crusher {
  i: number
  j: number
  /** It hangs this far off its cell's middle along x (m; `crusherX`). */
  dx?: number
  /** The floor it slams onto (m). */
  y: number
  /** Seconds between slams, and the loop offset. */
  period: number
  phase: number
  room: number
}

/** Where a crusher hangs, along x (m). */
export const crusherX = (c: Pick<Crusher, 'i' | 'dx'>): number => (c.i + 0.5) * CELL + (c.dx ?? 0)

/** A lane down a staircase that scrap balls roll along. */
export interface RollerLane {
  /** Where a ball lands out of its hatch (top of the slope) and the downhill
   *  direction (a unit axis). */
  x: number
  z: number
  dx: number
  dz: number
  /** How far it rolls before it drops into the gutter at the foot (m). */
  len: number
  period: number
  phase: number
  room: number
}

/** A restart spot: a pit fall (and a resume) puts Flux back here. Reached by
 *  standing on any of its cells. */
export interface Checkpoint {
  x: number
  z: number
  y: number
  yaw: number
  room: number
  cells: number[]
}

/** A reward ledge off the main line: bolts, a big capsule, or (`weapon`) a
 *  borrowed-weapon capsule, which `sim/borrowed.ts` owns — the climb's own
 *  runtime draws and pays only the other kinds. */
export interface RewardSpot {
  x: number
  z: number
  y: number
  room: number
  /** `tank`: a Repair Gel, past the pack's cap like a secret's (a climb's
   *  prize, `world/climbFeature.ts`). */
  kind: 'hp' | 'we' | 'bolts' | 'weapon' | 'tank'
}

/** A machine's post in the climb: what kind of slot it is, where it stands,
 *  the rectangle it may not leave (its own platform) and, for a flyer, the
 *  band of heights it follows the player through. */
export interface FoePost {
  role: 'ground' | 'turret' | 'flyer'
  /** The machine this post holds, when the level names it (a stage's own
   *  enemy); else the role's default (`sim/climbSpawn.ts`). */
  kind?: EnemyKind
  /** An `echo` post's Master (the Fortress's Twin Masters). */
  echo?: string
  /** A tougher machine of its kind (`createEnemy`'s elite: more armour, harder hits). */
  elite?: boolean
  /** A swarm machine (#219): smaller, and put out by one or two shots (`createEnemy`'s weak). */
  weak?: boolean
  /** A champion (silver frame, half again the health: `createEnemy`'s champion). */
  champion?: boolean
  /** Held offstage until Vex's ship drops it (`sim/stages/vexDrop.ts`): once
   *  the rest of its room is down and Flux is there. */
  drop?: 'ship'
  /** A Bulwark's parried shots hit this hard (× what they would; absent 1). */
  returnMul?: number
  /** Its health and its damage, × what its kind has (a ride's machines: Flux
   *  passes them once; absent 1). */
  hpMul?: number
  dmgMul?: number
  x: number
  z: number
  y: number
  yaw: number
  room: number
  leash: [number, number, number, number]
  fly?: [number, number]
  /** It stands on something this high over its cell's floor (a slide puzzle's
   *  block): for good, it never steps off (`Enemy.rooted`). `y` counts it in. */
  perch?: number
}

/** What a section of a terrain map is (a label: the lab draws it, the arena's
 *  wall height keys on it). The climb's seven, then the platform stages'. */
export type SectionKind = 'hall' | 'ladder' | 'rolling' | 'lift' | 'crusher' | 'descent' | 'arena'
  | 'drop' | 'vents' | 'hammer' | 'lava' | 'ice' | 'spikes' | 'frost' | 'icicles' | 'slide' | 'rail' | 'cart' | 'islands' | 'shuttle' | 'wind' | 'dock'
  | 'magnet' | 'conveyor' | 'water'

// ─── Terrain extensions (the platform stages, `world/stages/`) ──────────────
// All optional on `Terrain`: the climb sets only `chests`, and nothing reads
// one that is absent. `mirrorX` (`world/stages/builder.ts`) mirrors each.

/** A chest a level's author put on a ledge: the centre of its cell, the
 *  floor it stands on, and the wall it backs onto (`Room.wallSpots`' yaw:
 *  forward, (−sin, −cos), points at the wall). */
export interface ChestSpot {
  x: number
  y: number
  z: number
  yaw: number
  room: number
  /** An authored prize instead of a roll (#115: a story level's chest that
   *  must not hand out a legendary for nothing): its rarity and slot, and
   *  the key that makes it drop once per save. */
  loot?: ChestLoot
  /** On a climb's top ledge: a shot opens it only with Flux up there (a
   *  shot from the floor below stops on it). */
  ledge?: boolean
}

export interface ChestLoot {
  rarity: Rarity
  slot: Slot
  key: string
  /** Item levels over what the level's own chests give (#245's slide puzzle). */
  up?: number
}

/** What lies at the bottom of a room's pits: a plain drop, a bed of spikes,
 *  or lava. Spikes and lava cost twice a plain fall (`sim/climb.ts`). */
export type PitKind = 'void' | 'spikes' | 'lava'

/**
 * What a room's pits hold. Unset, a pit with a floor to see holds SPIKES:
 * a fall used to end in a dark nothing and a jingle, and players never knew
 * why it hurt. Only a map open to the sky (`clouds`: off the level itself)
 * keeps a bottomless void — there Atlas catches Flux straight away.
 */
export const pitKindOf = (t: Pick<Terrain, 'pitKind' | 'clouds'>, room: number): PitKind =>
  (room >= 0 ? t.pitKind?.[room] : undefined) ?? (t.clouds ? 'void' : 'spikes')

/** A slab that holds once (`sim/stages/crumble.ts`): its corner cell, its top
 *  (m) and its size in cells. The cells under it are pit. */
export interface CrumbleSpec {
  i: number
  j: number
  y: number
  w?: number
  d?: number
}

/**
 * A drawbridge over a pit (#215, `sim/stages/drawbridge.ts`): a deck of `n`
 * cells that slides out of a tower's side, from the hinge cell (i, j) along
 * the unit axis (di, dj), its top at `y`; until it is out the cells are pit.
 * The fall of its room's key machine (`Enemy.opensBridge`) lowers it; the
 * bridges of one room come out together.
 */
export interface DrawbridgeSpec {
  i: number
  j: number
  di: number
  dj: number
  n: number
  y: number
  room: number
  /** Not worked by the room's key machine: it comes out once the room's own
   *  machines are all down (the tutorial cliff hall's middle deck, at floor
   *  level: the plain way over). */
  clear?: boolean
}

/** A wind tunnel's gusts over a rectangle of cells (inclusive): a push of
 *  `strength` m/s along the unit (dx, dz), blowing `on` s then still `off`
 *  s, offset by `phase` on the mission clock. */
export interface WindZone {
  i0: number
  j0: number
  i1: number
  j1: number
  dx: number
  dz: number
  strength: number
  /** On a dock standing over the zone's floor: this many times as strong (none: the same). */
  high?: number
  on: number
  off: number
  phase: number
  room: number
}

/** A gun that sweeps its room (#256): its foot, and the way it looks at rest. */
export interface GunSpec {
  x: number
  y: number
  z: number
  yaw: number
  room: number
  /** Its lamps once more, on the sheltered (+Z) face of each cover: the board's middle, its size. */
  signs: Array<{ x: number; y: number; z: number; s: number }>
}

/** A magnet rail (the Polarity Works, `world/stages/magnet.ts`): a strip of
 *  floor whose field drags Flux along (dx, dz) at `strength` m/s — a push on
 *  top of his walk, like a gust; it never lifts or drops him. Its polarity
 *  panel, a plate on a wall of cell (i, j)'s `side`, flips the pull when
 *  shot; `every` > 0 flips it on the clock as well (offset by `phase`). */
export interface MagnetRail {
  i0: number
  j0: number
  i1: number
  j1: number
  dx: number
  dz: number
  strength: number
  panel?: { i: number; j: number; side: 'n' | 's' | 'e' | 'w' }
  every?: number
  phase?: number
  room: number
}

/** Water over a rectangle of cells (the Tidewater Locks,
 *  `world/stages/tide.ts`): its surface stands between `lo` and `hi` (world
 *  y). On the clock (`period` > 0) the tide rises, holds, falls and holds;
 *  with a `valve` (a wheel on a wall) it stands at `hi` until the valve is
 *  shot, then drains to `lo` for good; otherwise it holds at `lo`. In it
 *  Flux wades slower the deeper it is; over his chest it hurts. A current
 *  (dx, dz, `strength` m/s) pushes whoever wades in it.
 *
 *  Water never stands on a floor in the open: a still or running zone fills
 *  a pool sunk into the floor (`Builder.pool`), its surface under the rim;
 *  a lock's `hi` is under the ledges round it. A tide (`period`) is a
 *  `flood`: its room seals first — every doorway under the waterline shut
 *  and held — then inlets in its walls fill it; it drains, and the doors
 *  open again, once the room is done (`sim/stages/water.ts`). */
export interface WaterZone {
  i0: number
  j0: number
  i1: number
  j1: number
  lo: number
  hi: number
  period?: number
  phase?: number
  valve?: { i: number; j: number; side: 'n' | 's' | 'e' | 'w' }
  dx?: number
  dz?: number
  strength?: number
  /** A sealed flood: idle (at `lo`, under every floor) until Flux is in its
   *  room and every low doorway of it is shut. */
  flood?: boolean
  /** This many mechanical piranhas in it (`sim/stages/piranhas.ts`); `tame`:
   *  they bite half as hard and less often (the Tide Master's arena). */
  fish?: number
  tame?: boolean
  room: number
}

/** A bridge of light (the Blackout Boulevard, `world/stages/neon.ts`): a
 *  w × d slab at top `y` over pit cells from (i, j), solid only while lit.
 *  With a `group` it is lit while its room's switch says so (shooting the
 *  switch swaps group 0 and group 1); without one it blinks on the clock:
 *  lit `on` s of every `period`, offset by `phase`, flickering before it
 *  goes dark. */
export interface NeonBridge {
  i: number
  j: number
  w: number
  d: number
  y: number
  group?: 0 | 1
  period?: number
  phase?: number
  on?: number
  /** Lit except while the stage's blackout is out (`Terrain.blackout`). */
  pulse?: boolean
  /** Lit `on` s by a hit on the flying switch of this number (`Terrain.flySwitches`). */
  fly?: number
  room: number
}

/** A flying switch (#244, Glacier Run): it hangs in the air, drifting from a to b
 *  and back in `loop` s; a shot that hits it lights its bridges for a while. */
export interface FlySwitch {
  ax: number
  ay: number
  az: number
  bx: number
  by: number
  bz: number
  loop: number
  room: number
}

/** A stage that goes dark on a clock (`sim/lightPulse.ts`'s `PulseSpec`). */
export interface BlackoutSpec {
  period: number
  warn: number
  dark: number
  phase: number
}

/** A light switch on a wall of cell (i, j)'s `side`: shot, it swaps which
 *  group of its room's neon bridges is lit. */
export interface NeonSwitch {
  i: number
  j: number
  side: 'n' | 's' | 'e' | 'w'
  room: number
}

/** A lever on a wall of cell (i, j)'s `side` (#219, the Meltdown's hammer gallery):
 *  shot, it stops every crusher of its room for `hold` seconds. */
export interface LeverSpec {
  i: number
  j: number
  side: 'n' | 's' | 'e' | 'w'
  room: number
  hold: number
}

/** A maglev rail a cart rides along: its polyline (the cart's floor at each
 *  point), speed (m/s), and the cells it is boarded at and left at. */
export interface RailSpec {
  points: Array<{ x: number; y: number; z: number }>
  speed: number
  room: number
  boardAt: { i: number; j: number }
  exitAt: { i: number; j: number }
  /** From this share of the way (0..1) on, no faster than `speed` (m/s): the
   *  second half of a ride, past machines that need a steadier aim. */
  calm?: { from: number; speed: number }
}

/** A wave of flyers that beams in on a trigger (standing on a cell, or the
 *  cart setting off): `count` at a time, every `every` s, `total` in all. */
export interface WaveSpec {
  room: number
  trigger: { i: number; j: number } | 'rail'
  kind: 'heli' | 'hornet'
  /** Violet Burst Drones instead of plain ones (kind 'heli'). */
  burst?: boolean
  /** × the kind's health and damage (absent 1). */
  hpMul?: number
  dmgMul?: number
  /** Rail only: sent while the cart is between these shares of the way (a ride
   *  through one big room has its halves). */
  span?: [number, number]
  count: number
  every: number
  total: number
  /** Rail only (the Meltdown's lorry): no timing, the whole run (`count` x
   *  `total`) already hangs along the room as the cart comes into it. */
  atOnce?: boolean
}

/** A wall vent that breathes fire (or frost) across the cell in front of it
 *  along (dx, dz), from its mouth at height `y`: `on` s of every `period`,
 *  offset by `phase`. A `shock` vent is a floor panel instead: cell (i, j)
 *  itself goes live (no direction; `y` is its floor) — each feature takes
 *  only its own kind. */
export interface VentSpec {
  i: number
  j: number
  dx: number
  dz: number
  y: number
  period: number
  phase: number
  on: number
  room: number
  kind: 'fire' | 'frost' | 'shock'
}

/** An ice pillar filling the middle of cell (i, j): a solid column
 *  (`sim/stages/icePillars.ts`), blocked for paths from the start
 *  (`finish` marks its cell in `navBlock`). A `cracked` one shatters when
 *  shot, opening its cell: an optional shortcut, never the route. */
export interface IcePillar {
  i: number
  j: number
  cracked: boolean
  room: number
}

/**
 * A hall of conveyor belts (#255, `sim/stages/belts.ts`): walked on freely, a
 * belt only carries him along. `ring` is a loop one cell wide (i0..i1, j0..j1,
 * its outer cells) round the block with the lamp on it; the lanes lead onto it
 * and off it. Each shot at the lamp turns the ring and its two lanes round.
 *
 * `loop`: a second ring (owner, 2026-12-28), which always runs the way `ringAt`
 * says. Blue switches ride on it, and one shot at any of them turns the lane
 * behind it (`rider`) for a few seconds only. A lane with `own` always runs its
 * way, whatever is shot: `slow`, to be walked against, or `fast`.
 */
export interface BeltHall {
  room: number
  ring: { i0: number; j0: number; i1: number; j1: number }
  /** Its boxes of cells (inclusive), the way on along each, and whether it
   *  runs that way as the lamp first stands (−1: against him). */
  lanes: Array<{ i0: number; j0: number; i1: number; j1: number; dx: number; dz: number; start: 1 | -1; rider?: true; own?: 'slow' | 'fast' }>
  loop?: { i0: number; j0: number; i1: number; j1: number }
}

/** A block of the slide puzzle, filling cell (i, j) chest high. */
export interface SlideBlock { i: number; j: number; room: number }

/** An icicle over cell (i, j), whose floor is `y`: every `period` s (offset
 *  by `phase`) a shadow ring grows under it, then it drops and shatters,
 *  and grows back (`sim/stages/icicles.ts`). */
export interface IcicleSpec {
  i: number
  j: number
  y: number
  period: number
  phase: number
  room: number
}

/** A one-way hop between two cells that `findPath` cannot infer from the
 *  floors (a dash leap over a gap, a rail ride, a drop past a ledge, a timed bridge): the
 *  objective trail follows it, the tap-to-move never does. */
export interface NavLink {
  from: [number, number]
  to: [number, number]
  kind: 'leap' | 'rail' | 'drop' | 'bridge'
}

/**
 * An optional secret room: a few coloured wall buttons, shot to toggle, and
 * a hint panel beside a false wall; solved, the wall sinks and opens a small
 * alcove with a prize. The alcove's cells are the room's own cells, walled
 * off (`climbMesh.ts`) and blocked for bodies and paths (`sim/climb.ts`)
 * until it is solved (`ClimbRun.openSecret`). Built by `Builder.secret`.
 *
 *  - `lights`: each button ON/OFF; the panel shows the target lamps.
 *  - `color`: fixed colours, each toggles ON/OFF; exactly the buttons of
 *    the `key` colour ON (the wall's frame wears that colour).
 *  - `cycle`: each hit steps red → green → blue → yellow; the panel shows
 *    the target colour per button, left to right.
 *  - `sequence`: each button its own colour and icon; the panel plays an
 *    order (`target`: button indices) to shoot them in.
 *  - `mirror`: a beam from the `emitter` turned by the floor `mirrors` (a
 *    shot flips one) must reach the panel, the target beside the false wall.
 *  - `tiles`: floor plates; walk onto every one, never one twice, without
 *    stepping off them (no buttons).
 */
export interface SecretSpec {
  room: number
  kind: 'lights' | 'color' | 'cycle' | 'sequence' | 'mirror' | 'tiles'
  /** Wall buttons: position of the button face centre and the wall's normal into the room (unit, axis aligned). Empty for 'mirror' and 'tiles'. */
  buttons: Array<{ x: number; y: number; z: number; nx: number; nz: number; color: number /* 0 red,1 green,2 blue,3 yellow; 'lights': ignored */ }>
  /** Target: per button ON (lights/color) or color index (cycle); 'sequence': the button indices in the order to shoot them. 'color': target = buttons[i].color === key. Empty for 'mirror' and 'tiles'. */
  target: number[]
  /** 'mirror' only: the beam's lamp on a wall (its face centre and normal into the room, at the panel's height). */
  emitter?: { x: number; y: number; z: number; nx: number; nz: number }
  /** 'mirror' only: the turning mirrors, each on a cell centre (y: the plate's middle). `o` how it starts: 0 turns a beam along +x to +z, 1 turns +x to −z. */
  mirrors?: Array<{ x: number; y: number; z: number; o: number }>
  /** 'tiles' only: the floor plates, each a cell centre on its floor. */
  tiles?: Array<{ x: number; y: number; z: number }>
  /** 'color' only: the key color index. */
  key?: number
  /** The hint panel (on the wall next to the hidden door). */
  panel: { x: number; y: number; z: number; nx: number; nz: number }
  /** The false wall: the door cell of the alcove (the wall face between `door` and the room), and the alcove cells. */
  door: { i: number; j: number; axis: 'x' | 'z' }
  /** Alcove cell indices (hidden until solved). */
  cells: number[]
  /** 'tank' = +1 Repair Tank (heal pack) even over the cap, 'power' = a borrowed Core Master weapon charge set,
   *  'gear' = a Tuned (blue) buster and a Skill Chip. */
  prize: 'tank' | 'hp' | 'weapon' | 'power' | 'gear'
  prizeAt: { x: number; y: number; z: number }
  /** Once per save: the loot key (`lootTaken`) its prize is recorded under.
   *  A save that took it finds the wall open and the alcove empty. */
  once?: string
  /** Its buttons blink once as Flux first walks into the room (the tutorial's). */
  greets?: boolean
}

/**
 * A wall climb (`world/climbFeature.ts`): a tower raised in a room, its
 * faces wall-kick shafts (`Ladder.kick`), a prize on its top ledge — or, for
 * a shortcut, a corridor off the top into a locked battle room that lets
 * out further down the route.
 */
/** A signpost on the floor (`ClimbSpot.shortcut.sign`). */
export interface SignPost { x: number; z: number; dx: number; dz: number }

export interface ClimbSpot {
  room: number
  /** 0 the Blaze practice wall, then 1..3 rising by sector. */
  tier: number
  /** The tower's cells (map keys), every one raised over the room floor. */
  cells: number[]
  /** Its shafts (indices into `Terrain.ladders`), bottom pitch first. */
  ladders: number[]
  reward: 'bolts' | 'weapon' | 'tank' | 'chest' | 'shortcut'
  /** A tower the stage's author put on the grid itself (#219), beside the
   *  plan's: the plan's own counts and its order leave it out. */
  extra?: true
  /** The top ledge's prize cell and its floor (m). */
  top: { i: number; j: number; y: number }
  /** A shortcut's battle room, its doors in and out, the route room it
   *  lets out into and the route rooms it skips. `sign`: where it lets out
   *  past the challenge door, a signpost by the way out (x, z: its post;
   *  dx, dz: the way its arrow points, to that door). */
  shortcut?: { room: number; doorIn: number; doorOut: number; to: number; skips: number[]; sign?: SignPost }
}

/**
 * #225/#226: a Core Master at its machine in the room after the beam-in (a
 * press crunching supply crates, a freezer blasting them to ice), caught by
 * Flux: it panics, backs off toward the way out and leaps the wall into
 * `next`, gone where it lands (`sim/stages/masterCameo.ts`). Placed by hand
 * by the stage, in world metres; yaws face along atan2(dx, dz) (a rig's +z).
 */
export interface CameoSpec {
  boss: 'blazeMaster' | 'frostMaster'
  machine: 'press' | 'freezer'
  room: number
  /** Where it stands (it faces the bed; its lever is at its right hand). */
  x: number
  z: number
  /** The machine's bed (the crate's place), the machine's back to a wall;
   *  `yaw` the way it faces, into the room. */
  bed: { x: number; z: number; yaw: number }
  /** The crates waiting their turn line up from the bed along (dx, dz). */
  queue: { dx: number; dz: number }
  /** Where it backs off to, toward the way out. */
  away: { x: number; z: number }
  /** Where it means to come down past the wall, in room `next` (the nearest
   *  floor there that no spot of `room` can see is taken). */
  aim: { x: number; z: number }
  next: number
}

/** One stretch of a wall belt in one room: its middle line (m), from where the
 *  loads come in to where they go out. */
export interface WallBeltRun { room: number; x0: number; z0: number; x1: number; z1: number }

/**
 * A conveyor along a room's wall (#259, `sim/stages/wallBelts.ts`): crates and
 * scrap ride in through a sealed hatch, along the wall, and out through
 * another; the next run goes on behind it, in the next room. No wall is open
 * for it: each room draws its own run and sees nothing of the other's.
 */
export interface WallBelt {
  /** The floor it stands on (m), and the way to the wall it runs along. */
  y: number
  wall: [number, number]
  runs: WallBeltRun[]
  /** The last run ends in the room: its loads leave through the wall beside it. */
  out?: boolean
}

/**
 * The Blaze Master's forge in its arena (#254, `sim/stages/oreTrail.ts`): a bed
 * of molten metal against the wall across from the way in, and lava running
 * down the walls into open cells of the floor.
 */
export interface ForgeSpec {
  room: number
  /** The bed's middle (m), and the way out of its wall into the room. */
  x: number
  z: number
  nx: number
  nz: number
  /** Where lava runs down: the foot of the wall over an open cell, the way into the room. */
  falls: Array<{ x: number; z: number; nx: number; nz: number }>
}

export interface Terrain {
  /** Floor height per cell (m); a ramp's height at its low edge. */
  floor: Float32Array
  ramp: Uint8Array
  /** Height a ramp cell gains across it (m). */
  rise: Float32Array
  /** 1 = no floor at all: a pit. */
  pit: Uint8Array
  /** Per room: the top of its walls and how deep its pits are drawn (m). */
  wallTop: number[]
  pitBottom: number[]
  /** Rooms with a ceiling: its underside (m). No shot leaves them upwards. */
  roofs?: Array<{ room: number; y: number }>
  /** Per room: which section of the climb it is. */
  sections: SectionKind[]
  ladders: Ladder[]
  lifts: Lift[]
  crushers: Crusher[]
  lanes: RollerLane[]
  checkpoints: Checkpoint[]
  rewards: RewardSpot[]
  foes: FoePost[]
  /** Chests on the ledges (`sim/objectives.ts` places them after its own). */
  chests?: ChestSpot[]
  /** Optional secret alcoves behind shoot-the-button puzzles. */
  secrets?: SecretSpec[]
  /** 1 = an ice cell: low friction, momentum carries (per cell). */
  ice?: Uint8Array
  /** 1 = a slide plate (#245): no walking, a push glides to the next obstacle
   *  (`sim/stages/slideIce.ts`, which also draws them: no other floor lies there). */
  slide?: Uint8Array
  /** 1 = a conveyor belt (#255): `sim/stages/belts.ts` draws it, no other floor lies there. */
  belt?: Uint8Array
  belts?: BeltHall[]
  /** The hanging ore trail's rooms, in order (#254; `world/oreTrail.ts` lays it). */
  trail?: number[]
  /** The arena's forge: the bed the trail's wagons tip into and the lava falls. */
  forge?: ForgeSpec
  /** Conveyors along the walls (#259). */
  wallBelts?: WallBelt[]
  /** The slide puzzle's blocks (their cells are in `navBlock`). */
  slideBlocks?: SlideBlock[]
  /** The first plate below the way in, and the stair cell the puzzle is solved at. */
  slideFoot?: [number, number]
  slideGoal?: [number, number]
  /** Rooms of a way round (#245): walkable from pad to boss, but not the route. */
  detours?: number[]
  /** Per room: what its pits hold (unset: the rule, `pitKindOf`). */
  pitKind?: Array<PitKind | undefined>
  /** Crumbling platforms over pits (`sim/stages/crumble.ts`). */
  crumbles?: CrumbleSpec[]
  /** Drawbridges over pits, lowered by shooting a drone (#215). */
  drawbridges?: DrawbridgeSpec[]
  wind?: WindZone[]
  /** The gun gallery's gun (#256, `sim/stages/gatling.ts`). */
  guns?: GunSpec[]
  /** Magnet rails (the Polarity Works). */
  magnets?: MagnetRail[]
  /** Water: tides, locks and currents (the Tidewater Locks). */
  water?: WaterZone[]
  /** Wall climbs (`world/climbFeature.ts`). */
  climbs?: ClimbSpot[]
  /** Guard rooms (the Fortress's mini-boss halls): the way out of each
   *  stays shut until every machine in it is down. */
  guards?: number[]
  /** The machine that holds the boss door shut until it is down (Glacier Run's
   *  elite Ice Golem): by its room and its kind. */
  bossGuard?: { room: number; kind: EnemyKind }
  /** Bridges of light and their switches (the Blackout Boulevard). */
  neon?: NeonBridge[]
  neonSwitches?: NeonSwitch[]
  flySwitches?: FlySwitch[]
  /** Levers that stop a room's crushers for a while (#219). */
  levers?: LeverSpec[]
  /** Rooms a row of cranes hangs over, each holding a crate a charged shot breaks (#220). */
  craneRooms?: number[]
  /** Blue Rotor Drones held where they hover, harmless (#220): a target, nothing else. */
  dummyDrones?: Array<{ x: number; y: number; z: number; room: number }>
  /** A Core Master caught at work in the first room after the beam-in
   *  (#225/#226, `sim/stages/masterCameo.ts`). */
  cameo?: CameoSpec
  /** The stage's lights go out on this clock (the Blackout Boulevard). */
  blackout?: BlackoutSpec
  /** The final boss's stages, in order (room ids): the Fortress's Core
   *  Descent (#109) — the roof, the reactor hall, the Core ring. The first is
   *  the boss room; the boss and Flux are carried from one to the next. */
  bossStages?: number[]
  rails?: RailSpec[]
  waves?: WaveSpec[]
  vents?: VentSpec[]
  /** Ice pillars (solid; the cracked ones can be shot down). */
  icePillars?: IcePillar[]
  /** Icicles that drop from the ceiling on a rhythm. */
  icicles?: IcicleSpec[]
  /** Extra one-way edges for the objective trail's `findPath`. */
  links?: NavLink[]
  /** The pits are open sky over a sea of clouds (the Sky Docks): drawn as
   *  mist far below instead of a dark shaft. Looks only. */
  clouds?: boolean
}

export interface MapSpec {
  seed: number
  rooms: number
  boss: boolean
  /** Hang an optional challenge room off the route (`addChallengeRoom`). */
  challenge?: boolean
}

/** The underside of room `id`'s ceiling (m), Infinity where it has none. */
export const roofOfRoom = (map: Pick<MapData, 'terrain'>, id: number): number => {
  for (const r of map.terrain?.roofs ?? []) if (r.room === id) return r.y
  return Infinity
}

/** …and of the room that (x, z) lies in. */
export const roofAt = (map: MapData, x: number, z: number): number => {
  if (!map.terrain?.roofs) return Infinity
  const i = Math.floor(x / CELL)
  const j = Math.floor(z / CELL)
  return i < 0 || j < 0 || i >= map.w || j >= map.h ? Infinity : roofOfRoom(map, map.room[j * map.w + i]!)
}

export const cellCenter = (i: number): number => (i + 0.5) * CELL
export const worldToCell = (x: number): number => Math.floor(x / CELL)

interface Rect { x0: number; z0: number; w: number; h: number }

const DIRS: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]]

/**
 * Generate a sector map. A boss mission needs its boss room, and the 7×7
 * room can fail to fit off every deep room on a crowded grid — so such a map
 * re-rolls from a derived seed. Deterministic: a resumed mission regenerates
 * the very same map from its quest seed.
 */
export const generateMap = (spec: MapSpec): MapData => {
  const m = generateBase(spec)
  // On its own random stream, after everything else: the rest of the map is
  // the one it always was for this seed.
  if (spec.challenge) addChallengeRoom(m, mulberry32((spec.seed ^ 0xc4a11) >>> 0))
  return m
}

const generateBase = (spec: MapSpec): MapData => {
  let seed = spec.seed
  for (let attempt = 0; attempt < 8; attempt++) {
    const m = generateOnce({ ...spec, seed })
    if (!spec.boss || m.rooms.some(r => r.role === 'boss')) return m
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  }
  return generateOnce(spec)
}

const generateOnce = (spec: MapSpec): MapData => {
  const rng = mulberry32(spec.seed)
  const W = 44
  const H = 44
  const cell = new Uint8Array(W * H)
  const room = new Int16Array(W * H).fill(-1)
  const rooms: Room[] = []
  const doors: Door[] = []

  const idx = (i: number, j: number) => j * W + i
  const inBounds = (i: number, j: number) => i >= 1 && j >= 1 && i < W - 1 && j < H - 1

  /** Rect is placeable if it and a 1-cell margin are empty and in bounds. */
  const rectFree = (r: Rect, pad = 1): boolean => {
    for (let j = r.z0 - pad; j < r.z0 + r.h + pad; j++) {
      for (let i = r.x0 - pad; i < r.x0 + r.w + pad; i++) {
        if (!inBounds(i, j)) return false
        if (cell[idx(i, j)] !== Cell.Void) return false
      }
    }
    return true
  }

  const carveRoom = (r: Rect, id: number) => {
    for (let j = r.z0; j < r.z0 + r.h; j++) {
      for (let i = r.x0; i < r.x0 + r.w; i++) {
        cell[idx(i, j)] = Cell.Room
        room[idx(i, j)] = id
      }
    }
  }

  const addRoom = (r: Rect, parent: number, depth: number, door: number): Room => {
    const rm: Room = {
      id: rooms.length, ...r, depth, parent, children: [], role: 'combat', door, spots: [], wallSpots: []
    }
    rooms.push(rm)
    carveRoom(r, rm.id)
    if (parent >= 0) rooms[parent]!.children.push(rm.id)
    return rm
  }

  // Start room, off-centre so the map has room to grow in every direction.
  const s0: Rect = { x0: Math.floor(W / 2) - 2, z0: Math.floor(H / 2) - 2, w: 4, h: 4 }
  addRoom(s0, -1, 0, -1)

  /**
   * Try to hang a new room of size (w,h) off `parent` in direction `d`.
   * Returns true and carves it on success.
   */
  const tryGrow = (parent: Room, d: [number, number], w: number, h: number, len: number, boss: boolean): boolean => {
    const [dx, dz] = d
    let k: number // exit coordinate on the parent's side
    let cx: number
    let cz: number // (cx, cz) = first corridor cell
    if (dx !== 0) {
      if (parent.h < 3) return false
      k = randInt(rng, parent.z0 + 1, parent.z0 + parent.h - 2)
      cx = dx > 0 ? parent.x0 + parent.w : parent.x0 - 1
      cz = k
    } else {
      if (parent.w < 3) return false
      k = randInt(rng, parent.x0 + 1, parent.x0 + parent.w - 2)
      cz = dz > 0 ? parent.z0 + parent.h : parent.z0 - 1
      cx = k
    }
    const corridor: Array<[number, number]> = []
    for (let n = 0; n < len; n++) corridor.push([cx + dx * n, cz + dz * n])
    const [ex, ez] = corridor[corridor.length - 1]!
    // New room rect: its near side touches the corridor's end.
    let r: Rect
    if (dx !== 0) {
      const off = randInt(rng, 1, h - 2)
      r = { x0: dx > 0 ? ex + 1 : ex - w, z0: ez - off, w, h }
    } else {
      const off = randInt(rng, 1, w - 2)
      r = { x0: ex - off, z0: dz > 0 ? ez + 1 : ez - h, w, h }
    }
    if (!rectFree(r, 1)) return false
    // Corridor cells must be empty and not brush against other rooms'
    // walls (the side neighbours must be void too), except where it leaves
    // the parent and enters the child.
    for (let n = 0; n < corridor.length; n++) {
      const [i, j] = corridor[n]!
      if (!inBounds(i, j) || cell[idx(i, j)] !== Cell.Void) return false
      const side: Array<[number, number]> = dx !== 0 ? [[i, j - 1], [i, j + 1]] : [[i - 1, j], [i + 1, j]]
      for (const [si, sj] of side) {
        if (!inBounds(si, sj)) return false
        if (cell[idx(si, sj)] !== Cell.Void) return false
      }
    }
    for (const [i, j] of corridor) cell[idx(i, j)] = Cell.Corridor
    const doorId = doors.length
    const child = addRoom(r, parent.id, parent.depth + 1, doorId)
    doors.push({
      id: doorId, i: ex, j: ez, axis: dx !== 0 ? 'x' : 'z', dir: (dx !== 0 ? dx : dz) as 1 | -1,
      from: parent.id, to: child.id, boss
    })
    return true
  }

  const target = Math.max(3, spec.rooms)
  let guard = 0
  while (rooms.length < target && guard++ < 600) {
    // Bias growth toward deep rooms so there is a main path, with ~35 %
    // branches off any room.
    let parent: Room
    if (rng() < 0.35) parent = rooms[Math.floor(rng() * rooms.length)]!
    else {
      const maxDepth = rooms.reduce((m, r) => Math.max(m, r.depth), 0)
      const deep = rooms.filter(r => r.depth >= maxDepth - 1)
      parent = deep[Math.floor(rng() * deep.length)]!
    }
    if (parent.children.length >= 3) continue
    const d = DIRS[Math.floor(rng() * 4)]!
    const big = rng() < 0.4
    const w = big ? randInt(rng, 5, 7) : randInt(rng, 3, 5)
    const h = big ? randInt(rng, 5, 7) : randInt(rng, 3, 5)
    tryGrow(parent, d, w, h, randInt(rng, 2, 4), false)
  }

  // The boss / final room hangs off the DEEPEST room so it is the end of the
  // main path. Retry with every deep room and direction before giving up.
  if (spec.boss) {
    const byDepth = [...rooms].sort((a, b) => b.depth - a.depth)
    let placed = false
    for (const p of byDepth) {
      for (const d of shuffle(rng, [...DIRS])) {
        if (tryGrow(p, d, 7, 7, 3, true)) { placed = true; break }
      }
      if (placed) break
    }
  }

  // ── Roles ────────────────────────────────────────────────────────────────
  rooms[0]!.role = 'start'
  const last = rooms[rooms.length - 1]!
  if (spec.boss && doors.length && doors[doors.length - 1]!.boss) last.role = 'boss'
  const nonBoss = rooms.filter(r => r.role !== 'boss' && r.role !== 'start')
  const deepest = nonBoss.reduce<Room | null>((m, r) => (!m || r.depth > m.depth ? r : m), null)
  for (const r of nonBoss) {
    if (r.children.length === 0 && r !== deepest) r.role = 'treasure'
  }
  if (deepest) deepest.role = 'objective'

  // ── Pillars in big rooms ─────────────────────────────────────────────────
  const navBlock = new Uint8Array(W * H)
  const pillars: Pillar[] = []
  for (const r of rooms) {
    if (r.role === 'start' || r.role === 'boss') continue
    if (r.w >= 5 && r.h >= 5 && rng() < 0.75) {
      const inset = r.w >= 7 || r.h >= 7 ? 2 : 1
      const pts: Array<[number, number]> = [
        [r.x0 + inset, r.z0 + inset], [r.x0 + r.w - 1 - inset, r.z0 + inset],
        [r.x0 + inset, r.z0 + r.h - 1 - inset], [r.x0 + r.w - 1 - inset, r.z0 + r.h - 1 - inset]
      ]
      for (const [i, j] of pts) {
        // A narrow room's two insets meet in one cell: one pillar there, not
        // two inside each other.
        if (navBlock[idx(i, j)]) continue
        pillars.push({ x: cellCenter(i), z: cellCenter(j), r: 0.62 })
        navBlock[idx(i, j)] = 1
      }
    }
  }

  // ── Spots ────────────────────────────────────────────────────────────────
  const nearDoor = (i: number, j: number): boolean => {
    for (const d of doors) {
      if (Math.abs(d.i - i) + Math.abs(d.j - j) <= 1) return true
    }
    return false
  }
  // Cells directly inside a doorway (the room cell the corridor enters).
  const doorway = new Set<number>()
  for (const d of doors) {
    for (const [di, dj] of DIRS) {
      const i = d.i + di
      const j = d.j + dj
      if (cell[idx(i, j)] === Cell.Room) doorway.add(idx(i, j))
    }
  }
  for (const r of rooms) {
    const spots: Array<[number, number]> = []
    const wallSpots: Array<[number, number, number]> = []
    for (let j = r.z0; j < r.z0 + r.h; j++) {
      for (let i = r.x0; i < r.x0 + r.w; i++) {
        if (navBlock[idx(i, j)]) continue
        if (doorway.has(idx(i, j)) || nearDoor(i, j)) continue
        spots.push([i, j])
        // Facing yaw turns an object's local +Z to point into the room, away
        // from the wall it stands against (rotation.y = yaw).
        if (i === r.x0 && cell[idx(i - 1, j)] === Cell.Void) wallSpots.push([i, j, Math.PI / 2])
        else if (i === r.x0 + r.w - 1 && cell[idx(i + 1, j)] === Cell.Void) wallSpots.push([i, j, -Math.PI / 2])
        else if (j === r.z0 && cell[idx(i, j - 1)] === Cell.Void) wallSpots.push([i, j, 0])
        else if (j === r.z0 + r.h - 1 && cell[idx(i, j + 1)] === Cell.Void) wallSpots.push([i, j, Math.PI])
      }
    }
    r.spots = shuffle(rng, spots)
    r.wallSpots = shuffle(rng, wallSpots)
  }

  // Start: centre of the start room, facing its first door.
  const sr = rooms[0]!
  const sx = cellCenter(sr.x0) + (sr.w - 1) * CELL / 2
  const sz = cellCenter(sr.z0) + (sr.h - 1) * CELL / 2
  let yaw = 0
  const firstDoor = doors.find(d => d.from === 0)
  if (firstDoor) yaw = Math.atan2(-(cellCenter(firstDoor.i) - sx), -(cellCenter(firstDoor.j) - sz))

  return { seed: spec.seed, w: W, h: H, cell, room, navBlock, rooms, doors, pillars, start: { x: sx, z: sz, yaw } }
}

/** Room centre in world space. */
export const roomCenter = (r: Room): [number, number] => [
  cellCenter(r.x0) + (r.w - 1) * CELL / 2,
  cellCenter(r.z0) + (r.h - 1) * CELL / 2
]

export type { Rng }

/**
 * Where a door's corridor leaves its parent room: the middle of that mouth on
 * the room's wall line, and the side (`n`, along the door's axis) the room is
 * on. A door with no corridor has its mouth at its own frame.
 */
export const corridorMouth = (map: MapData, d: Door): { x: number; z: number; axis: 'x' | 'z'; n: 1 | -1 } => {
  const di = d.axis === 'x' ? -d.dir : 0
  const dj = d.axis === 'z' ? -d.dir : 0
  let i = d.i
  let j = d.j
  let guard = 0
  // Back along the corridor to its last cell before the room.
  while (map.cell[(j + dj) * map.w + i + di] === Cell.Corridor && guard++ < 40) {
    i += di
    j += dj
  }
  return {
    x: cellCenter(i) + di * CELL / 2,
    z: cellCenter(j) + dj * CELL / 2,
    axis: d.axis,
    n: (d.axis === 'x' ? di : dj) as 1 | -1
  }
}

// ─── The challenge room (an optional mini-boss, `sim/challenge.ts`) ─────────

/** A challenge room's sizes, biggest first (cells): room to dodge a lunge. */
const CHALLENGE_SIZES: ReadonlyArray<readonly [number, number]> = [[6, 6], [6, 5], [5, 6], [5, 5], [5, 4], [4, 5]]

/**
 * Hang an optional challenge room off a labyrinth (a supply run): a side room
 * at the end of its own corridor off a combat or treasure room — never the
 * start, the objective or the boss room, so the map stays a tree and no way
 * to the objective ever passes through it. Its door is the challenge door
 * (`Door.challenge`). Draws only from `rng`; returns false (and changes
 * nothing) when no room has the space.
 */
export const addChallengeRoom = (map: MapData, rng: Rng): boolean => {
  const W = map.w
  const H = map.h
  const idx = (i: number, j: number) => j * W + i
  const voidAt = (i: number, j: number) => i >= 1 && j >= 1 && i < W - 1 && j < H - 1 && map.cell[idx(i, j)] === Cell.Void
  // Combat rooms first (a fight's room leads to a fight), then the dead ends.
  const hosts = [
    ...shuffle(rng, map.rooms.filter(r => r.role === 'combat')),
    ...shuffle(rng, map.rooms.filter(r => r.role === 'treasure'))
  ]
  for (const [w, h] of CHALLENGE_SIZES) {
    for (const host of hosts) {
      for (const [di, dj] of shuffle(rng, [...DIRS4])) {
        const along = di !== 0 ? host.h : host.w
        if (along < 3) continue
        // Off the wall's middle first, never at a corner.
        const order = Array.from({ length: along - 2 }, (_, k) => k + 1)
          .sort((a, b) => Math.abs(a - (along - 1) / 2) - Math.abs(b - (along - 1) / 2))
        for (const o of order) {
          for (const len of [2, 3]) {
            const ci = di > 0 ? host.x0 + host.w : di < 0 ? host.x0 - 1 : host.x0 + o
            const cj = dj > 0 ? host.z0 + host.h : dj < 0 ? host.z0 - 1 : host.z0 + o
            const ex = ci + di * (len - 1)
            const ez = cj + dj * (len - 1)
            const x0 = di > 0 ? ex + 1 : di < 0 ? ex - w : ex - Math.floor(w / 2)
            const z0 = dj > 0 ? ez + 1 : dj < 0 ? ez - h : ez - Math.floor(h / 2)
            let free = true
            for (let j = z0 - 1; j <= z0 + h && free; j++) for (let i = x0 - 1; i <= x0 + w && free; i++) free = voidAt(i, j)
            for (let s = 0; s < len && free; s++) {
              const i = ci + di * s
              const j = cj + dj * s
              free = voidAt(i, j) && voidAt(i + dj, j + di) && voidAt(i - dj, j - di)
            }
            if (!free) continue
            carveChallenge(map, host, x0, z0, w, h, ci, cj, di, dj, len)
            return true
          }
        }
      }
    }
  }
  return false
}

const carveChallenge = (map: MapData, host: Room, x0: number, z0: number, w: number, h: number, ci: number, cj: number, di: number, dj: number, len: number): void => {
  const W = map.w
  const idx = (i: number, j: number) => j * W + i
  const id = map.rooms.length
  const doorId = map.doors.length
  for (let j = z0; j < z0 + h; j++) {
    for (let i = x0; i < x0 + w; i++) {
      map.cell[idx(i, j)] = Cell.Room
      map.room[idx(i, j)] = id
    }
  }
  for (let s = 0; s < len; s++) map.cell[idx(ci + di * s, cj + dj * s)] = Cell.Corridor
  const ex = ci + di * (len - 1)
  const ez = cj + dj * (len - 1)
  // Nothing of the host's stands in the corridor's mouth (a chest there
  // would wall the challenge in).
  const mi = ci - di
  const mj = cj - dj
  const nearMouth = (i: number, j: number) => Math.abs(i - mi) + Math.abs(j - mj) <= 1
  host.spots = host.spots.filter(([i, j]) => !nearMouth(i, j))
  host.wallSpots = host.wallSpots.filter(([i, j]) => !nearMouth(i, j))
  host.children.push(id)
  // Its cells, minus the doorway: the mini-boss's room keeps no props.
  const spots: Array<[number, number]> = []
  for (let j = z0; j < z0 + h; j++) {
    for (let i = x0; i < x0 + w; i++) if (Math.abs(i - ex) + Math.abs(j - ez) > 2) spots.push([i, j])
  }
  map.rooms.push({ id, x0, z0, w, h, depth: host.depth + 1, parent: host.id, children: [], role: 'challenge', door: doorId, spots, wallSpots: [] })
  map.doors.push({ id: doorId, i: ex, j: ez, axis: di !== 0 ? 'x' : 'z', dir: (di !== 0 ? di : dj) as 1 | -1, from: host.id, to: id, boss: false, challenge: true })
  const at = challengeSpot(x0, z0, w, h, di, dj)
  const [pi, pj] = challengeCover(x0, z0, w, h, at, ex, ez, di, dj)
  map.pillars.push({ x: cellCenter(pi), z: cellCenter(pj), r: CHALLENGE_PILLAR_R })
  map.navBlock[idx(pi, pj)] = 1
  const own = map.rooms[id]!
  own.spots = own.spots.filter(([i, j]) => i !== pi || j !== pj)
  map.challenge = { room: id, door: doorId, at }
}

/** Radius (m) of the cover pillar every challenge room has. */
export const CHALLENGE_PILLAR_R = 0.7

/**
 * The cell of a challenge room's cover pillar: a cell in from the walls all
 * round, as far from the mini-boss's spot (`at`) as that leaves, never in line
 * with the doorway (`ci`, `cj` on its way in along (di, dj)), on the door's
 * side of the room where there is a choice: Flux has it at hand as he comes in.
 */
export const challengeCover = (x0: number, z0: number, w: number, h: number, at: readonly [number, number], ci: number, cj: number, di: number, dj: number): [number, number] => {
  let best: [number, number] = [x0 + 1, z0 + 1]
  let most = -Infinity
  for (let j = z0 + 1; j < z0 + h - 1; j++) {
    for (let i = x0 + 1; i < x0 + w - 1; i++) {
      if (di ? j === cj : i === ci) continue
      const off = Math.hypot(i - at[0], j - at[1])
      // (No further than four cells: a den's far end shelters nobody)
      const score = Math.min(off, 4) - 0.05 * Math.hypot(i - ci, j - cj)
      if (off >= 1.4 && score > most) { most = score; best = [i, j] }
    }
  }
  return best
}

/** Where a challenge room's mini-boss waits: the middle of the room, a cell
 *  past it from the door when the room is even across the way in. */
export const challengeSpot = (x0: number, z0: number, w: number, h: number, di: number, dj: number): [number, number] => [
  x0 + (di < 0 ? Math.floor((w - 1) / 2) : Math.floor(w / 2)),
  z0 + (dj < 0 ? Math.floor((h - 1) / 2) : Math.floor(h / 2))
]
