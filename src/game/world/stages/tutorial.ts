import { Cell, CELL, cellCenter, Ramp, type MapData, type RoomStyle } from '../levelGen'
import { Builder, finish, YAW_PX, YAW_NX, YAW_PZ } from './builder'

/**
 * ─── "Wake-Up Call": the first mission as a built stage ─────────────────────
 *
 * The tutorial used to be a labyrinth from a hand-picked seed. Playtests
 * wanted things a labyrinth cannot give: the rooms in a fixed teaching order with the slide right before the boss,
 * and a first door that is no door at all until the first lesson is done.
 * So it is a stage now (the scrapyard theme, flat),
 * and the walkthrough (`sim/walkthrough.ts`) reads its lessons per room from
 * `walkSteps`:
 *
 *   0 Start pad        (#Event-Analysis 2026-12-05) the ambush: Vex's ship
 *                      flies in and drops three small red Rotor Drones, one
 *                      shot each (#223), then parks over the Charge room's
 *                      way out; a drone crashes beyond the wall. Its door is
 *                      in plain sight from the first frame (no wall in front),
 *                      a heal capsule in front of it, and the scrap pup waits
 *                      behind it to lead the way (#223)
 *   1 Charge room      the charge shot: two blue training drones (a demo one
 *                      and the player's); the lesson starts with Flux's first
 *                      step toward them. A window in its north wall looks
 *                      into a sealed arena where the Scrapper waits: the goal,
 *                      seen from the first minute (`sim/stages/bossPreview.ts`).
 *                      A weapon capsule (the Blaze Master's flame) by its
 *                      way out (moved off the pad 2026-12-08: too much at once)
 *   2 Salvage bay      a Hardhat, whose fall opens the door (#223); the glowing
 *                      crate (charge's second use) lights as a bonus; a
 *                      burning cargo pod in the north wall holds the flame
 *                      capsule (Event-Analysis 2.1.3)
 *   3 Shield hall      a Shield Trooper: block. In its south wall, right of
 *                      the way on, the optional Perfect Block room's training
 *                      door, a wall screen looping the move beside it
 *                      (Event-Analysis 2.1.3: no frozen block lesson any more)
 *   4 Crossing hall    a fighting room, no lesson (the gap lesson was cut):
 *                      a mortar turret and two violet Burst Drones (the
 *                      Guardroid moved on to the cliff hall, 2.1.3)
 *   5 Store room       a chest: open it
 *   6 Stomper yard     the Stomper's red ring: slide out of it (shown by its
 *                      hologram, no freeze since 2.1.3)
 *   7 Drone room       four champion Rotor Drones (silver frames, 50 % more
 *                      health): a red, a violet Burst Drone, a blue Armour
 *                      Drone (quick shots TINK off it) and a green Repair
 *                      Drone that rebuilds the others every 3 s — take it
 *                      out first (Event-Analysis 2.1.3 follow-up; the two
 *                      red drones had gone dull after the spy cams)
 *   8 Wheel hall       a running wheel and a Shield Trooper together
 *   9 Golem room       one crate golem, asleep as a crate; under 30 % it calls
 *                      a Burst Drone down from ten metres up (2.1.3)
 *      (the long corridor out: the Repair Gel plate and its lesson, with a
 *      whole room between it and the boss door, so the lesson never fires
 *      while the player is already at the shutter)
 *  10 Antechamber      a breather before the gate, and the first secret:
 *                      one button to shoot, an alcove with a blue buster
 *  11 Cliff hall       (#215) a pit nine metres wide and two drawbridges, each
 *                      folded into a tower a wall-kick high. A blue Rotor
 *                      Drone hovers over the far lip: shoot it down, or the
 *                      Hardhat on the near side (2.1.3), and both decks slide
 *                      out; the Guardroid from the Crossing hall waits there.
 *                      The wall-kick's hologram stands at
 *                      the foot of the first tower; a chest on the far
 *                      ledge holds a blue (tuned) buster
 *   Arena              the Scrapper, 7 × 7
 *
 *   Hidden way (#220)  a wall-kick tower against the Crossing hall's east wall
 *                      (the kick is NOT taught: a secret for whoever tries a
 *                      slide at a wall) opens a corridor to a room of its own
 *                      (a crate golem, a Gear Roller, two Rotor Drones and a
 *                      lamp puzzle), a long corridor down the east edge, and a
 *                      long supply corridor under the grid (a row of cranes
 *                      with crates to shoot down, two Wall Cannons, a Hardhat,
 *                      two blue drones), out onto a ledge a kick high over the
 *                      cliff hall's entry: the drop is the way on, no way back.
 *                      It skips every lesson (`Walkthrough.skipAhead`).
 *
 * Three rows: east along the top, back west through the middle, east again
 * along the bottom. Every floor at y = 0 (but the cliff hall's towers). The
 * seed changes nothing (a replay is the same lesson); it only names the map.
 */

/** (#Event-Analysis: eight more columns in the west for the new start pad; the
 *  rest of the level moved east by them, unchanged.) */
const W = 60
/** (Rows 27..31, shifted by `S` since 2.1.3, hold the hidden way's supply
 *  corridor, #220.) */
const H = 38

/** (Event-Analysis 2.1.3) Every room from the Store room on sits this many
 *  rows further south than it used to: the band under the first row of rooms
 *  holds the optional Perfect Block training room off the Shield hall. */
export const S = 6
/** How far in front of the cargo pod's wall its capsule floats (m: `POD_MOUTH`). */
export const POD_MOUTH_Z = 1.7
/** A row of the lower part of the map (the Store room on), shifted by `S`. */
const L = (j: number): number => j + S

/** The cliff hall's towers and drawbridge decks: one wall-kick high (m). */
const TOWER = 1.5
/** The loot key of the cliff hall's chest (`lootTaken`): once per save. */
export const TUTORIAL_CLIFF_CHEST = 'tutorial-cliff'

/** The optional Perfect Block room (Event-Analysis 2.1.3): x0, z0, w, h in
 *  cells, in the free band under the Shield hall (`S`). */
export const BLOCK_ROOM = [27, 9, 7, 5] as const
/** Its doorway: one corridor cell in the Shield hall's south wall. */
export const BLOCK_DOOR = [30, 8] as const
/** The Shield hall's wall screen stands this far off its south wall's face
 *  (m), on a bracket: its bezel's back clear of the wall rail (0.18 proud)
 *  and of a wall pipe (0.25), which cut across the panel at 0.12 (owner,
 *  Event-Analysis 2.1.3 follow-up). */
const SCREEN_OFF = 0.36

/**
 * The lesson wall screens (owner, 2026-12-15), on bare wall faces at the
 * Shield hall screen's height and stand-off:
 *  - the charged shot: the Charge room's east wall, left of its way out;
 *  - the slide dodge: the Stomper yard's west wall, left of its way out;
 *  - the wall-kick climb: the Cliff hall's north wall, west of the first
 *    tower (its hologram kicks up at the tower's foot, to the screen's right);
 *  - the copied weapon: the lesson room behind the boss, on the wall facing
 *    its door, left of the middle (its hologram plays right of the middle).
 * Room numbers are the map's (`rooms`): 1, 6, 11 and the weapon room, 15.
 */
const LESSON_SCREENS: ReadonlyArray<{ kind: 'charge' | 'slide' | 'kick' | 'weapon'; room: number; x: number; y: number; z: number; yaw: number }> = [
  { kind: 'charge', room: 1, x: 15 * CELL - SCREEN_OFF, y: 2.0, z: 4 * CELL - 1.6, yaw: -Math.PI / 2 },
  { kind: 'slide', room: 6, x: 27 * CELL + SCREEN_OFF, y: 2.0, z: L(12) * CELL - 1.6, yaw: Math.PI / 2 },
  { kind: 'kick', room: 11, x: 31.5 * CELL, y: 2.0, z: L(18) * CELL + SCREEN_OFF, yaw: 0 },
  { kind: 'weapon', room: 15, x: 47 * CELL - 0.5, y: 2.0, z: L(10) * CELL + SCREEN_OFF, yaw: 0 }
]

/** The first doorway's heal capsule (m): the start pad's corridor, first cell. */
export const PAD_CAPSULE = [cellCenter(7), cellCenter(4)] as const
/** The Store room's free Repair Gel: a cell in from its way out (west), on
 *  the walk from its north door. */
export const STORE_GEL = [cellCenter(38), cellCenter(L(12))] as const

/** The loot key the tutorial secret's prize is recorded under (`lootTaken`). */
export const TUTORIAL_SECRET = 'tutorial-secret'

/** (Event-Analysis 2.1.3) The Shield hall no longer teaches the block: its
 *  frozen cue lost one desktop player in four. Its Trooper is a plain fight;
 *  the perfect block is taught in the optional room off it (`blockRoom`). */
export const TUTORIAL_STEPS: string[][] = [
  ['clear'], ['charge'], ['crate'], ['clear'], ['clear'], ['chest'], ['slide'], ['clear'], ['clear'], ['clear'], ['rest'], ['rest']
]
/** Who stands in each walkthrough room (by its place on the path), where the
 *  lesson's own teacher is not enough: the fighting rooms after the lessons. */
/** (Event-Analysis 2.1.3) The Crossing hall's Guardroid was a step too big
 *  three minutes in: it waits in the cliff hall now (`sideCast`), and two
 *  Burst Drones ('burst': violet, ranged, `BURST_DEF`) are the new thing here. */
export const TUTORIAL_CAST: string[][] = [['heli', 'heli', 'heli'], [], [], ['trooper'], ['turret', 'burst', 'burst'], [], [], ['*heli', '*burst', '*armored', '*repair'], ['roller', 'trooper'], ['golem'], [], []]

/**
 * Every room its own look (#118): a wall colour, an accent and a wall prop it
 * repeats, so a lost player knows a room again ("the rusty one with the
 * fans — I came from there"). Playtesters of 2026-10-06 wandered for minutes
 * between rooms that were all the same green. By room id; the arena keeps the
 * Scrapyard's own colours.
 */
export const TUTORIAL_ROOM_STYLE: RoomStyle[] = [
  { wall: '#7e6f5c', wallLow: '#574c3f', accent: '#ff6b6b', prop: 'vexBillboard' }, // 0 the pad: warm scrap, Vex's face on its screens
  { wall: '#6f8a5a', wallLow: '#4e6340', accent: '#ffcf5a', prop: 'cageLamp' },     // 1 charge room: the Scrapyard's green
  { wall: '#a0623a', wallLow: '#6e4127', accent: '#ffd27a', prop: 'wallFan' },      // 2 crate: rust
  { wall: '#5a7898', wallLow: '#3b5068', accent: '#7fd8ff', prop: 'breaker' },      // 3 shield: steel blue
  { wall: '#4e8f88', wallLow: '#335f5a', accent: '#9ff5e6', prop: 'coolantPipe' },  // 4 crossing hall: teal
  { wall: '#7a5f9a', wallLow: '#523e6a', accent: '#ff7ad9', prop: 'neonSign' },     // 5 chest: purple neon
  { wall: '#a88a3a', wallLow: '#725d24', accent: '#ffe14d', prop: 'ventGrille' },   // 6 slide: hazard ochre
  { wall: '#5d86b0', wallLow: '#3e5c7c', accent: '#bfe9ff', prop: 'droneCradle' },  // 7 drones: sky blue
  { wall: '#9a4f48', wallLow: '#6a3530', accent: '#ffb38a', prop: 'valveWheel' },   // 8 roller: brick red
  // 9 golem: olive, a lifting magnet under its crane. Not the mine's timber
  // shoring: two posts and a beam on a bare wall read as a door frame with no
  // door (#175).
  { wall: '#7d7a4e', wallLow: '#56543a', accent: '#e8d48a', prop: 'horseshoe' },
  { wall: '#4f566a', wallLow: '#363b4a', accent: '#ff6b6b', prop: 'skullEmblem' },  // 10 antechamber: Vex's slate
  { wall: '#5c8a9a', wallLow: '#3d5f6c', accent: '#ffd27a', prop: 'tideGauge' }     // 11 cliff hall: glacier teal
]

/** The ambush's machines (room 0): small, red, one shot each. */
export const AMBUSH_COLORS = { main: '#e8404a', deep: '#8a1f28', accent: '#ffd23a', eye: '#ffe14d', metal: '#7f8ba3' }

export const generateWakeUpCall = (seed: number): MapData => {
  const b = new Builder(W, H)
  const y = 0

  // ── 0 Start pad (the ambush) ────────────────────────────────────────────────
  b.addRoom(1, 2, 6, 6, 'start', 'hall', y)
  b.checkpoint(2, 4, YAW_PX, [[2, 3], [2, 4], [2, 5], [3, 4]])
  b.corridor(7, 4, 1, 0, 2, y)
  // (Playtest 2.5.1, 2026-12-16: half the players stood on the pad after the
  // ambush) A reward in the first doorway pulls the first walk: a big heal
  // capsule in the corridor's first cell, in front of the door, in sight of
  // the beam-in pad (`PAD_CAPSULE`).
  b.rewards.push({ x: PAD_CAPSULE[0], z: PAD_CAPSULE[1], y, room: 0, kind: 'hp' })

  // ── 1 Charge room ───────────────────────────────────────────────────────────
  b.addRoom(9, 2, 6, 6, 'combat', 'hall', y)
  b.checkpoint(10, 4, YAW_PX, [[9, 3], [9, 4], [9, 5], [10, 4]])
  b.corridor(15, 4, 1, 0, 2, y)

  // ── 2 Salvage bay ─────────────────────────────────────────────────────────
  b.addRoom(17, 1, 6, 7, 'combat', 'hall', y)
  b.checkpoint(18, 4, YAW_PX, [[17, 3], [17, 4], [17, 5], [18, 4]])
  b.corridor(23, 4, 1, 0, 2, y)

  // ── 3 Shield hall ─────────────────────────────────────────────────────────
  b.addRoom(25, 1, 7, 7, 'combat', 'hall', y)
  b.checkpoint(26, 4, YAW_PX, [[25, 3], [25, 4], [25, 5], [26, 4]])
  b.corridor(32, 4, 1, 0, 2, y)

  // ── 4 Crossing hall ───────────────────────────────────────────────────────
  b.addRoom(34, 2, 8, 5, 'combat', 'hall', y)
  b.checkpoint(35, 4, YAW_PX, [[34, 3], [34, 4], [34, 5], [35, 4]])
  b.corridor(40, 7, 0, 1, 3 + S, y)

  // ── 5 Store room ──────────────────────────────────────────────────────────
  b.addRoom(37, L(10), 7, 6, 'treasure', 'hall', y)
  // Backed onto the east wall, its lid toward the room (2026-12-15: it faced the wall).
  b.chest(42, L(13), YAW_PX)
  b.checkpoint(40, L(11), YAW_NX, [[39, L(10)], [40, L(10)], [41, L(10)], [40, L(11)]])
  b.corridor(36, L(12), -1, 0, 2, y)

  // ── 6 Stomper yard ────────────────────────────────────────────────────────
  b.addRoom(27, L(9), 8, 8, 'combat', 'hall', y)
  b.checkpoint(33, L(12), YAW_NX, [[34, L(11)], [34, L(12)], [34, L(13)], [33, L(12)]])
  b.corridor(26, L(12), -1, 0, 2, y)

  // ── 7 Drone room ──────────────────────────────────────────────────────────
  b.addRoom(19, L(10), 6, 6, 'combat', 'hall', y)
  b.checkpoint(24, L(12), YAW_NX, [[24, L(11)], [24, L(12)], [24, L(13)], [23, L(12)]])
  b.corridor(18, L(12), -1, 0, 2, y)

  // ── 8 Wheel hall ──────────────────────────────────────────────────────────
  b.addRoom(10, L(9), 7, 7, 'combat', 'hall', y)
  b.checkpoint(16, L(12), YAW_NX, [[16, L(11)], [16, L(12)], [16, L(13)], [15, L(12)]])
  b.corridor(13, L(16), 0, 1, 2, y)

  // ── 9 Golem room ──────────────────────────────────────────────────────────
  b.addRoom(10, L(18), 7, 6, 'combat', 'hall', y)
  b.checkpoint(13, L(18), YAW_PZ, [[12, L(18)], [13, L(18)], [14, L(18)], [13, L(19)]])
  // The gel corridor: six cells, the plate well before the door.
  b.corridor(17, L(21), 1, 0, 6, y)

  // ── 10 Antechamber ────────────────────────────────────────────────────────
  b.addRoom(23, L(19), 5, 5, 'combat', 'hall', y)
  b.checkpoint(23, L(21), YAW_PX, [[23, L(20)], [23, L(21)], [23, L(22)], [24, L(21)]])
  b.corridor(28, L(21), 1, 0, 2, y)
  // The first secret: one lamp button on the bare north wall, a false wall
  // in the south one (off the way from door to door). One shot opens it: a
  // Tuned buster and a Skill Chip, once per save.
  b.secret(10, 'lights', [25, L(24), 25, L(25)], { i: 25, j: L(24), axis: 'z' }, [[25, L(19), 'n']], [1], 'gear').once = TUTORIAL_SECRET

  // ── 11 Cliff hall (#215) ──────────────────────────────────────────────────
  b.addRoom(30, L(18), 12, 8, 'combat', 'hall', y)
  b.checkpoint(31, L(21), YAW_PX, [[30, L(20)], [30, L(21)], [30, L(22)], [31, L(21)]])
  // The cliff: three cells of pit right across the hall. A tower against the
  // north and the south wall, a wall-kick high (two cells each, the shaft
  // up its front), and on each the end of a deck that slides out over the
  // pit onto a ramp down to the far ledge.
  b.pits(35, L(18), 37, L(25))
  for (const [j, foot, dj] of [[L(18), L(19), -1], [L(25), L(24), 1]] as const) {
    b.level(33, j, 34, j, TOWER)
    b.stair(38, j, Ramp.NX, 0, TOWER)
    b.drawbridge(35, j, 1, 0, 3, TOWER, { i: 39, j: L(21) })
    b.ladders.push({ i: 33, j: foot, di: 0, dj, y0: y, y1: TOWER, side: true, kick: true })
    b.climbs.push({
      room: 11, tier: 0, cells: [b.k(33, j), b.k(34, j)], ladders: [b.ladders.length - 1], reward: 'bolts',
      top: { i: 34, j, y: TOWER }
    })
    b.rewards.push({ x: cellCenter(33), z: cellCenter(j), y: TOWER, room: 11, kind: 'bolts' })
  }
  // The trail follows the first tower, then hops the cliff.
  b.link([33, L(19)], [39, L(19)], 'leap')
  // The reward for the puzzle: a chest on the far ledge, backed onto the east
  // wall (a chest's yaw faces the wall it backs onto; YAW_NX opened it into
  // that wall, a playtest 2026-12-15).
  b.chest(41, L(24), YAW_PX, { rarity: 'tuned', slot: 'buster', key: TUTORIAL_CLIFF_CHEST })
  b.corridor(42, L(21), 1, 0, 2, y, true)

  // ── Arena ─────────────────────────────────────────────────────────────────
  b.addRoom(44, L(18), 7, 7, 'boss', 'arena', y)

  // ── The hidden way (#220) ───────────────────────────────────────────────────
  // Everything at the tower's height (TOWER, a kick), off the walkthrough's path.
  const Z = TOWER
  const lane = (i: number, j: number, di: number, dj: number, n: number): void => {
    for (let s = 0; s < n; s++) { b.cell[b.k(i + di * s, j + dj * s)] = Cell.Corridor; b.floor[b.k(i + di * s, j + dj * s)] = Z }
  }
  const door = (i: number, j: number, axis: 'x' | 'z', dir: 1 | -1, from: number, to: number, shortcut = false): void => {
    b.doors.push({ id: b.doors.length, i, j, axis, dir, from, to, boss: false, ...(shortcut ? { shortcut: true } : {}) })
  }
  // The tower: two cells against the Crossing hall's east wall, one kick up.
  b.level(41, 3, 41, 4, Z)
  b.ladders.push({ i: 40, j: 3, di: 1, dj: 0, y0: y, y1: Z, side: true, kick: true, branch: true })
  const kickId = b.ladders.length - 1
  b.rewards.push({ x: cellCenter(41), z: cellCenter(4), y: Z, room: 4, kind: 'bolts' })
  // Out through the wall, into a room of its own: a golem, a roller, two drones, a lamp puzzle.
  lane(42, 4, 1, 0, 2)
  const den = b.sideRoom(44, 2, 12, 7, 'hall', Z)
  door(43, 4, 'x', 1, 4, den)
  // Three lamps on the walls, the panel beside the false wall: shoot them to match it.
  b.secret(den, 'lights', [48, 9, 48, 10], { i: 48, j: 9, axis: 'z' }, [[46, 2, 'n'], [50, 2, 'n'], [44, 5, 'w']], [1, 0, 1], 'tank')
  // The long corridor down the east edge, and the supply corridor under the grid.
  lane(55, 9, 0, 1, 19 + S)
  const supply = b.sideRoom(31, L(28), 26, 3, 'hall', Z)
  door(55, L(27), 'z', 1, den, supply)
  b.craneRooms.push(supply)
  // Two blue drones held in the air over it (a target to pop, nothing waits on them).
  b.dummyDrones.push({ x: cellCenter(41), y: Z, z: cellCenter(L(29)), room: supply }, { x: cellCenter(49), y: Z, z: cellCenter(L(29)), room: supply })
  // Out onto a ledge in the cliff hall's south-west: a cell a kick high, the drop its way on.
  lane(31, L(27), 0, -1, 2)
  door(31, L(26), 'z', -1, supply, 11, true)
  b.level(31, L(25), 31, L(25), Z)
  b.climbs.push({ room: 4, tier: 0, cells: [b.k(41, 3), b.k(41, 4)], ladders: [kickId], reward: 'bolts', top: { i: 41, j: 4, y: Z }, extra: true })

  // ── The boss window (#Event-Analysis): the charge room looks into a sealed
  // arena where the Scrapper waits (the goal, seen in the first minute). Four
  // cells of its north wall, open between a sill and a lintel; beyond lies an
  // arena outside the grid (`sim/stages/bossPreview.ts`). Always on.
  for (const i of [10, 11, 12, 13]) b.windows.push({ i, j: 2, side: 'n', room: 1, show: 'boss' })

  // ── The window (#221): the salvage bay looks onto a fight it may not enter ──
  // Four cells of its north wall, left open between a sill and a lintel; beyond lies an
  // arena outside the grid (`WindowShow`). Behind VITE_APP_FIGHT_SHOW_OFF.
  if (import.meta.env.VITE_APP_FIGHT_SHOW_OFF === 'true') {
    for (const i of [18, 19, 20, 21]) b.windows.push({ i, j: 1, side: 'n', room: 2 })
  }

  // Start: on the pad, facing the door on (and the ambush, and the sky over it).
  const start = { x: cellCenter(2), z: cellCenter(4), yaw: YAW_PX }
  // The weapon lesson room behind the boss, where the grid has room for it.
  b.exitRoom()

  // ── Perfect Block training (Event-Analysis 2.1.3) ─────────────────────────
  // Optional, off the Shield hall's south wall: to the right of its Trooper as
  // Flux comes in (the way on is straight ahead, east). A door in the training
  // livery, a wall screen beside it looping the perfect block over the words
  // "Perfect block", and inside, the block hologram and a Trooper (three times
  // the health, held to its spot) to practise on. Nothing waits on it.
  const blockRoom = b.sideRoom(BLOCK_ROOM[0], BLOCK_ROOM[1], BLOCK_ROOM[2], BLOCK_ROOM[3], 'hall', y)
  b.cell[b.k(BLOCK_DOOR[0], BLOCK_DOOR[1])] = Cell.Corridor
  b.floor[b.k(BLOCK_DOOR[0], BLOCK_DOOR[1])] = y
  const blockDoor = b.doors.length
  b.doors.push({ id: blockDoor, i: BLOCK_DOOR[0], j: BLOCK_DOOR[1], axis: 'z', dir: 1, from: 3, to: blockRoom, boss: false, training: true })

  // (Owner, 2026-12-16: the tutorial's machines hurt now) A free Repair Gel in
  // the Store room, on the way from its door to the way out, for a player
  // who is struggling. Pushed last so earlier rewards keep their indices in a
  // saved run. Its pack may hold up to TUTORIAL_GEL_CAP (`Mission.secretPrize`).
  b.rewards.push({ x: STORE_GEL[0], z: STORE_GEL[1], y, room: 5, kind: 'tank' })

  const map = finish(b, start, seed)
  map.blockRoom = {
    room: blockRoom,
    door: blockDoor,
    // On the hall's south wall, a cell and a half west of the door, facing north into the hall.
    screen: { x: BLOCK_DOOR[0] * CELL - 1.6, y: 2.0, z: BLOCK_DOOR[1] * CELL - SCREEN_OFF, yaw: Math.PI, off: SCREEN_OFF },
    // Mid-room, playing side-on to the way in (the Trooper stands at its far wall).
    holo: { x: cellCenter(BLOCK_DOOR[0]) - 1.5, z: cellCenter(BLOCK_ROOM[1] + 1), yaw: 0 }
  }
  // (Owner, 2026-12-15: the Perfect Block screen "actually does grab the
  // players attention") The same screen in every other lesson room, each on
  // the wall Flux walks toward, a cell and a half beside the way on (`LESSON_SCREENS`).
  map.lessonScreens = LESSON_SCREENS.map(s => ({ ...s, off: SCREEN_OFF }))
  map.walkSteps = TUTORIAL_STEPS
  map.walkCast = TUTORIAL_CAST
  map.roomStyle = TUTORIAL_ROOM_STYLE
  // The charge lesson's pose (its drones are placed ahead of it, its demo
  // shot plays from it): just inside the charge room's door, facing in.
  map.chargeAt = { x: cellCenter(9), z: cellCenter(4), yaw: YAW_PX }
  // The weapon tease: a borrowed-weapon capsule, the Blaze Master's flame (the
  // next Core Master's power, a taste of it). In the charge room's south-east
  // corner by its way out, clear of the lesson's drones (straight in from the
  // door): on the pad, with the ambush, the ship and the crash, it was too much
  // at once (owner, 2026-12-08). The training drones pop only to a charged
  // shot, so the flame cannot skip the lesson.
  // (Event-Analysis 2.1.3) The flame capsule waits in Vex's cargo pod, which
  // crashes through the salvage bay's north wall in the first seconds: its
  // smoke column and beacon are seen from the first rooms (`sim/tutorialLife.ts`).
  map.cargoPod = { x: cellCenter(18), z: 1 * CELL, yaw: 0, room: 2 }
  map.teaseCapsule = { x: cellCenter(18), z: 1 * CELL + POD_MOUTH_Z, room: 2, weapon: 'flameWave' }
  // (#Event-Analysis 2026-12-07) A second Master's power in the Shield hall,
  // reached ~2.5 min in: the Cryo Master's Ice Lance, against the north wall
  // off the way from door to door. A borrowed weapon cannot hold the block
  // lesson's door (it waits on the shield raised once, `Walkthrough.blockRoomDone`).
  map.wayCapsules = [{ x: cellCenter(28), z: cellCenter(2), room: 3, weapon: 'iceLance' }]
  // …and the sky's show again as Flux walks into the Crossing hall (~3 min in).
  map.encoreRoom = 4
  // (#223) The scrap pup leads the walk from the pad's door to the cliff hall,
  // where it leaps the pit (south of the Hardhat's post, the far ledge's
  // middle) and waits there; it never enters the arena.
  map.pupGuide = { room: 11, leap: [35 * CELL - 0.5, cellCenter(L(22)), 38 * CELL + 1.0, cellCenter(L(22))] }
  // The hidden way's machines, each at a cell of its own (`spawnTutorial`).
  map.sideCast = {
    // The cliff hall (Event-Analysis 2.1.3): a Hardhat on the near side whose
    // fall lowers the drawbridges too (the blue drone still does), and the
    // Guardroid from the Crossing hall on the far ledge, held to it.
    11: [
      { kind: 'hardhat', i: 34, j: L(21), leash: [32, L(20), 34, L(23)], opensBridge: true },
      { kind: 'brute', i: 40, j: L(21), leash: [38, L(19), 41, L(23)] }
    ],
    // The Perfect Block room's Trooper: at its far wall, facing the door.
    [blockRoom]: [{ kind: 'trooper', i: BLOCK_DOOR[0] + 1, j: BLOCK_ROOM[1] + BLOCK_ROOM[3] - 2, hpMul: 3, rooted: true }],
    // The long corridor down the east edge (i = 55, j = 9..27) was empty for 57 m:
    // two Hardhats in its middle, held to its cells (`leash`: cell bounds).
    [den]: [
      { kind: 'golem', i: 53, j: 3 }, { kind: 'roller', i: 50, j: 6 }, { kind: 'heli', i: 48, j: 3 }, { kind: 'heli', i: 52, j: 7 },
      { kind: 'hardhat', i: 55, j: L(14), leash: [55, L(11), 55, L(17)] }, { kind: 'hardhat', i: 55, j: L(21), leash: [55, L(18), 55, L(25)] }
    ],
    [supply]: [
      { kind: 'turret', i: 37, j: L(28) }, { kind: 'turret', i: 47, j: L(30) }, { kind: 'hardhat', i: 43, j: L(29) }
    ]
  }
  // …and two supply crates in it, one on each side, so the way stays open.
  map.sideCrates = [{ i: 55, j: L(12), ox: -0.85, oz: 0 }, { i: 55, j: L(23), ox: 0.85, oz: 0 }]
  // A built stage lists no spots; the scripted cast and the crate lesson
  // need them: every floor cell of a room, less its doorways.
  const doorCells = new Set<number>()
  for (const d of map.doors) {
    doorCells.add(d.j * W + d.i)
    doorCells.add((d.j + (d.axis === 'z' ? d.dir : 0)) * W + d.i + (d.axis === 'x' ? d.dir : 0))
  }
  // …less the hidden way's tower, its foot and the cells beside, and the ledge.
  const keepClear = new Set<number>([b.k(31, L(25))])
  for (let j = 2; j <= 5; j++) for (let i = 39; i <= 41; i++) keepClear.add(b.k(i, j))
  for (const r of map.rooms) {
    r.spots = []
    for (let j = r.z0; j < r.z0 + r.h; j++) {
      for (let i = r.x0; i < r.x0 + r.w; i++) {
        const k = j * W + i
        if (map.terrain!.pit[k] || doorCells.has(k) || keepClear.has(k)) continue
        r.spots.push([i, j])
      }
    }
  }
  return map
}
