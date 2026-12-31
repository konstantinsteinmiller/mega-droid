import { Cell, CELL, cellCenter, Ramp, type MapData, type RoomStyle } from '../levelGen'
import { Builder, finish, YAW_PX, YAW_NX, YAW_PZ } from './builder'
import { runCells } from '../wallBelts'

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
 *                      flies in and drops two small red Rotor Drones, one
 *                      shot each (#223), and 2 s after they land flies off
 *                      over the Charge room (owner, 2026-12-20: parked there,
 *                      it was chased); a drone crashes beyond the wall. One
 *                      drone down opens its door. The door is in plain sight
 *                      from the first frame (no wall in front), a heal
 *                      capsule in front of it, and the scrap pup waits a few
 *                      steps behind it until both drones are down, then
 *                      leads the way (#223)
 *   1 Charge room      two blue training drones that only a charged shot pops,
 *                      and a wall screen of the move. No lesson and no gate
 *                      (owner, 2026-12-28): the way out opens as Flux walks in,
 *                      Atlas says the move if he has not tried it by then
 *                      A burning cargo pod beside its way out holds a weapon
 *                      capsule (the Blaze Master's flame): whoever fetches it
 *                      stands at the round hall's door as the duel begins (#255)
 *   2 Round hall       a red hero's duel with a Steel Hound, won before Flux's
 *                      eyes (#236); platforms with prizes behind it. Then a
 *                      Hardhat, whose fall opens the door (#223); the glowing
 *                      crate (charge's second use) lights as a bonus
 *   3 Shield hall      a Shield Trooper: block. In its south wall, right of
 *                      the way on, the optional Perfect Block room's training
 *                      door, a wall screen looping the move beside it
 *                      (Event-Analysis 2.1.3: no frozen block lesson any more)
 *   4 Crossing hall    a fighting room, no lesson (the gap lesson was cut):
 *                      a mortar turret and two violet Burst Drones (the
 *                      Guardroid moved on to the cliff hall, 2.1.3)
 *   5 Belt hall        (#255) three ways side by side, all in sight from the
 *                      podium behind its door (owner, 2026-12-31): right of the
 *                      deck the easy one, plain floor past a violet and two green
 *                      Rotor Drones, where the trail and the pup lead; straight on
 *                      a ladder up to the deck with a Shield Trooper, a Gear Roller
 *                      and a Shade, heal capsules behind them; and on the left, for
 *                      the curious, the conveyor belts: the lane in runs against him
 *                      faster than he walks, a shot at the big lamp turns it round,
 *                      four coloured Rotor Drones over them. Nothing holds its door
 *   6 Store room       a chest: open it
 *   7 Stomper yard     the Stomper's red ring: slide out of it (shown by its
 *                      hologram, no freeze since 2.1.3)
 *   8 Wheel hall       a running wheel and a Shield Trooper together
 *   9 Golem room        one crate golem, asleep as a crate; under 30 % it calls
 *                      a Burst Drone down from ten metres up (2.1.3)
 *      (the long corridor out: the Repair Gel plate and its lesson, with a
 *      whole room between it and the boss door, so the lesson never fires
 *      while the player is already at the shutter)
 *  10 Antechamber      a breather before the gate, and the first secret:
 *                      one button to shoot, an alcove with a blue buster
 *  11 Cliff hall       (#215) a pit nine metres wide and two drawbridges, each
 *                      folded into a tower a wall-kick high. The
 *                      Hardhat on the near side works them (2.1.3): it falls
 *                      and both decks slide out. The Guardroid from the
 *                      Crossing hall waits on the far ledge; with it down
 *                      too, a third deck slides out across the middle at
 *                      floor level, no climb at all. The wall-kick's
 *                      hologram stands at the foot of the first (north)
 *                      tower; the south one has a short ladder. A chest on the far
 *                      ledge holds a blue (tuned) buster
 *   Arena              the Scrapper, 8 × 7 (a conveyor along its far wall)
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
const H = 48

/** (Event-Analysis 2.1.3) Every room from the Store room on sits this many
 *  rows further south than it used to: the band under the first row of rooms
 *  holds the optional Perfect Block training room off the Shield hall, and
 *  (#255) the belt hall under the Crossing hall (2026-12-28: six more, for a
 *  belt hall twice as big). */
export const S = 16
/** How far in front of the cargo pod's middle its capsule floats (m: `POD_MOUTH`). */
export const POD_MOUTH_Z = 1.7
/** …and that middle in front of the wall it stands against (m). */
const POD_OFF = 1.6
/** A row of the lower part of the map (the Store room on), shifted by `S`. */
const L = (j: number): number => j + S

/** The cliff hall's towers and drawbridge decks: one wall-kick high (m). */
const TOWER = 1.5
/** The loot key of the cliff hall's chest (`lootTaken`): once per save. */
export const TUTORIAL_CLIFF_CHEST = 'tutorial-cliff'
/** …and of the one on the round hall's south platform. */
export const TUTORIAL_DUEL_CHEST = 'tutorial-duel'
/** The round hall (#236): its cells, the corner ones left out. */
export const DUEL = { x0: 16, z0: 1, w: 8, h: 10 } as const

/**
 * The belt hall (#255), its cells. Belts in the east: a lane in (two wide), a
 * ring round the lamp, a lane out; the cells beside the lanes are raised blocks.
 * (Owner, 2026-12-28) Twice the belts it had, and the four coloured Rotor Drones
 * of the old Drone room over them, in his way while he works the lamp.
 * (Owner, 2026-12-28, on the puzzle) Two loops instead of one, on the same floor:
 * the lamp's, and behind it one with blue switches riding on it, which open the
 * lane out for a few seconds (`sim/stages/belts.ts`).
 * (Owner, 2026-12-29, after `reports/conveyor-hall-3.4.0.html`: 30 % of the players
 * never got through) One puzzle on the way, the lamp's: in, round the corner, and
 * a lane that always runs to the way out. The blue switches' loop is a side way in
 * the east now, with a chest at its end; from there a belt carries him to the
 * way out, and nobody up it. The drones come in once he has ridden in.
 * (Owner, 2026-12-31: several players hate the belts) The belts are for the
 * curious now. The door leads onto a podium of two low steps: he looks at the
 * ladder of the deck, over its machines, with the belts in the left half of his
 * view, and to the right of the deck runs a plain way to the door out.
 */
export const BELT_HALL = { room: 5, x0: 35, z0: 9, w: 12, h: 16 } as const
/** The deck between the easy way and the belts, and its height (m): low enough
 *  to see who stands on it from the podium, too high to look over from the floor. */
export const BELT_DECK = [37, 12, 38, 22] as const
export const BELT_DECK_Y = 2.4
/** The easy way: where its drones may fly (cells). */
export const BELT_WALK = [35, 13, 36, 22] as const
/** The podium's step (m), two of them: no more than a stride (`STEP_UP`), and from
 *  the lower one the blocks beside the belts are still a wall. */
export const BELT_PODIUM = 0.36
const BELT_RING = { i0: 39, j0: 12, i1: 46, j1: 15 } as const
const BELT_LOOP = { i0: 42, j0: 18, i1: 46, j1: 21 } as const
/** The two columns of the lane in, the lane out and the side way's. */
const BELT_LANE = [40, 41] as const
const BELT_OUT = [39, 40] as const
const BELT_SIDE = [44, 45] as const
/** The side way's chest, and the key its prize is recorded under (`lootTaken`). */
export const BELT_CHEST = [46, 24] as const
export const TUTORIAL_BELT_CHEST = 'tutorial-belts'
/** Where the hall's drones may fly: over the belts, not over the way in or out (cells). */
export const BELT_SKY = [39, 11, 46, 21] as const
/** The blocks beside the belts, and the one the lamp stands on (m): no step up. */
export const BELT_BLOCK = 0.9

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
 * Room numbers are the map's (`rooms`): 1, 7, 11 and the weapon room, 15.
 */
const LESSON_SCREENS: ReadonlyArray<{ kind: 'charge' | 'slide' | 'kick' | 'weapon'; room: number; x: number; y: number; z: number; yaw: number }> = [
  { kind: 'charge', room: 1, x: 15 * CELL - SCREEN_OFF, y: 2.0, z: 4 * CELL - 1.6, yaw: -Math.PI / 2 },
  { kind: 'slide', room: 7, x: 22 * CELL + SCREEN_OFF, y: 2.0, z: L(12) * CELL - 1.6, yaw: Math.PI / 2 },
  { kind: 'kick', room: 11, x: 31.5 * CELL, y: 2.0, z: L(18) * CELL + SCREEN_OFF, yaw: 0 },
  { kind: 'weapon', room: 15, x: 46 * CELL - 0.5, y: 2.0, z: L(10) * CELL + SCREEN_OFF, yaw: 0 }
]

/** The first doorway's heal capsule (m): the start pad's corridor, first cell. */
export const PAD_CAPSULE = [cellCenter(7), cellCenter(4)] as const
/** The Store room's free Repair Gel: a cell in from its way out (west), on
 *  the walk from its north door. */
export const STORE_GEL = [cellCenter(34), cellCenter(L(12))] as const

/** The loot key the tutorial secret's prize is recorded under (`lootTaken`). */
export const TUTORIAL_SECRET = 'tutorial-secret'

/** (Event-Analysis 2.1.3) The Shield hall no longer teaches the block: its
 *  frozen cue lost one desktop player in four. Its Trooper is a plain fight;
 *  the perfect block is taught in the optional room off it (`blockRoom`). */
export const TUTORIAL_STEPS: string[][] = [
  ['clear'], ['charge'], ['crate'], ['clear'], ['clear'], ['belts'], ['chest'], ['slide'], ['clear'], ['clear'], ['rest'], ['rest']
]
/** Who stands in each walkthrough room (by its place on the path), where the
 *  lesson's own teacher is not enough: the fighting rooms after the lessons. */
/** (Event-Analysis 2.1.3) The Crossing hall's Guardroid was a step too big
 *  three minutes in: it waits in the cliff hall now (`sideCast`). Its two
 *  Burst Drones made three drone rooms in a row with the Store room and a
 *  Drone room (owner, 2026-12-21): a Shade is the new thing here instead, a
 *  black Flux that leaps in and slashes (a perfect block stuns it). */
export const TUTORIAL_CAST: string[][] = [['heli', 'heli'], [], [], ['trooper'], ['turret', 'shade'], [], [], [], ['roller', 'trooper'], ['golem'], [], []]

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
  { wall: '#868b9c', wallLow: '#5b6070', accent: '#ffb81f', prop: 'vexScreenVolt' }, // 5 belts: warehouse grey, amber lamps
  { wall: '#7a5f9a', wallLow: '#523e6a', accent: '#ff7ad9', prop: 'neonSign' },     // 6 chest: purple neon
  { wall: '#a88a3a', wallLow: '#725d24', accent: '#ffe14d', prop: 'ventGrille' },   // 7 slide: hazard ochre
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
  b.corridor(15, 4, 1, 0, 1, y)

  // ── 2 Round hall ──────────────────────────────────────────────────────────
  // (#236) A round hall, half as large again: the red hero's duel with a Steel
  // Hound is on in it (`sim/crimsonRooms.ts`). Three
  // platforms behind the ring he fights in, all in sight of the way in: the
  // west one a wall-kick up (health), the east one up a ladder (energy), the
  // south one two wall-kicks up (a chest). Two pillars for cover.
  b.addRoom(DUEL.x0, DUEL.z0, DUEL.w, DUEL.h, 'combat', 'hall', y)
  b.roundRoom({ w: 4, e: 4 })
  b.checkpoint(17, 4, YAW_PX, [[16, 3], [16, 4], [16, 5], [17, 4]])
  b.platform(17, 7, 17, 8, TOWER, { i: 18, j: 7, di: -1, dj: 0, kick: true })
  b.platform(22, 7, 22, 8, 2 * TOWER, { i: 21, j: 7, di: 1, dj: 0 })
  b.platform(19, 10, 20, 10, 2 * TOWER, { i: 19, j: 9, di: 0, dj: 1, kick: true })
  b.rewards.push(
    { x: cellCenter(17), z: cellCenter(8), y: TOWER, room: 2, kind: 'hp' },
    { x: cellCenter(22), z: cellCenter(8), y: 2 * TOWER, room: 2, kind: 'we' }
  )
  b.chests.push({
    x: 20.7 * CELL, y: 2 * TOWER, z: cellCenter(10) - 0.2, yaw: YAW_PZ, room: 2, ledge: true,
    loot: { rarity: 'tuned', slot: 'boots', key: TUTORIAL_DUEL_CHEST }
  })
  b.coverPillar(21, 2)
  b.coverPillar(18, 9)
  b.corridor(24, 4, 1, 0, 1, y)

  // ── 3 Shield hall ─────────────────────────────────────────────────────────
  b.addRoom(25, 1, 7, 7, 'combat', 'hall', y)
  b.checkpoint(26, 4, YAW_PX, [[25, 3], [25, 4], [25, 5], [26, 4]])
  b.corridor(32, 4, 1, 0, 2, y)

  // ── 4 Crossing hall ───────────────────────────────────────────────────────
  b.addRoom(34, 2, 8, 5, 'combat', 'hall', y)
  b.checkpoint(35, 4, YAW_PX, [[34, 3], [34, 4], [34, 5], [35, 4]])
  b.corridor(38, 7, 0, 1, 2, 2 * BELT_PODIUM)
  b.stair(38, 7, Ramp.PZ, y, 2 * BELT_PODIUM)

  // ── 5 Belt hall (#255) ──────────────────────────────────────────────────────
  const { x0: bx, z0: bz } = BELT_HALL
  b.addRoom(bx, bz, BELT_HALL.w, BELT_HALL.h, 'combat', 'conveyor', y)
  // (The hidden den lies right behind the row's east end.)
  for (let i = 44; i < bx + BELT_HALL.w; i++) {
    b.cell[b.k(i, bz)] = Cell.Void
    b.room[b.k(i, bz)] = -1
  }
  b.level(36, bz, 39, bz + 2, BELT_PODIUM)
  b.level(37, bz, 38, bz, 2 * BELT_PODIUM)
  b.checkpoint(38, bz, YAW_PZ, [[37, bz], [38, bz], [39, bz]])
  // The lane in, the ring, and from its south-west corner the lane out, all the
  // way to the landing. East of a row of blocks the side way: a landing off the
  // ring with something on it, the switches' loop, its lane, the chest's nook,
  // and a belt from there to the way out.
  const ring = BELT_RING
  const loop = BELT_LOOP
  const [l0, l1] = BELT_LANE
  const [o0, o1] = BELT_OUT
  const [s0, s1] = BELT_SIDE
  const last = bz + BELT_HALL.h - 1
  b.level(ring.i0, ring.j0 - 1, ring.i0, ring.j0 - 1, BELT_BLOCK)
  b.level(l1 + 1, bz + 1, ring.i1, ring.j0 - 1, BELT_BLOCK)
  b.level(o1 + 1, ring.j1 + 1, o1 + 1, last - 1, BELT_BLOCK)
  b.level(loop.i0, ring.j1 + 1, loop.i0, loop.j0 - 1, BELT_BLOCK)
  b.level(loop.i0, loop.j1 + 1, s0 - 1, last - 1, BELT_BLOCK)
  b.level(s1 + 1, loop.j1 + 1, loop.i1, last - 1, BELT_BLOCK)
  for (const r of [ring, loop]) b.level(r.i0 + 1, r.j0 + 1, r.i1 - 1, r.j1 - 1, BELT_BLOCK)
  b.beltHall({ ...ring }, [
    { i0: l0, j0: bz + 1, i1: l1, j1: ring.j0 - 1, dx: 0, dz: 1, start: -1 },
    { i0: o0, j0: ring.j1 + 1, i1: o1, j1: last - 1, dx: 0, dz: 1, start: 1, own: 'slow' },
    { i0: s0, j0: loop.j1 + 1, i1: s1, j1: last - 1, dx: 0, dz: 1, start: -1, rider: true },
    { i0: o1 + 1, j0: last, i1: s0 - 1, j1: last, dx: -1, dz: 0, start: 1, own: 'fast' }
  ], { ...loop })
  b.rewards.push(
    { x: cellCenter(ring.i1), z: cellCenter(ring.j1 + 1), y, room: BELT_HALL.room, kind: 'hp' },
    { x: cellCenter(ring.i1 - 1), z: cellCenter(ring.j1 + 1), y, room: BELT_HALL.room, kind: 'bolts' }
  )
  b.chests.push({
    x: cellCenter(BELT_CHEST[0]) + 0.2, y, z: cellCenter(BELT_CHEST[1]), yaw: YAW_PX, room: BELT_HALL.room,
    loot: { rarity: 'tuned', slot: 'helmet', key: TUTORIAL_BELT_CHEST }
  })
  // The way over it: a deck up a ladder ahead of the door (a cell to its right, so
  // the machines up there show beside it), down off its far end, and past its three machines two heal capsules (owner, 2026-12-28).
  const [dx0, dz0, dx1, dz1] = BELT_DECK
  b.platform(dx0, dz0, dx1, dz1, BELT_DECK_Y, { i: 37, j: dz0 - 1, di: 0, dj: 1 })
  b.rewards.push(
    { x: cellCenter(dx0), z: cellCenter(dz1), y: BELT_DECK_Y, room: BELT_HALL.room, kind: 'we' },
    { x: cellCenter(dx1), z: cellCenter(dz1), y: BELT_DECK_Y, room: BELT_HALL.room, kind: 'bolts' },
    { x: cellCenter(dx0), z: cellCenter(dz1 - 1), y: BELT_DECK_Y, room: BELT_HALL.room, kind: 'hp' },
    { x: cellCenter(dx1), z: cellCenter(dz1 - 1), y: BELT_DECK_Y, room: BELT_HALL.room, kind: 'hp' }
  )
  b.corridor(36, bz + BELT_HALL.h, 0, 1, 1, y)

  // ── 6 Store room ──────────────────────────────────────────────────────────
  b.addRoom(33, L(10), 7, 6, 'treasure', 'hall', y)
  // Backed onto the east wall, its lid toward the room (2026-12-15: it faced the wall).
  b.chest(38, L(13), YAW_PX)
  b.checkpoint(36, L(11), YAW_NX, [[35, L(10)], [36, L(10)], [37, L(10)], [36, L(11)]])
  b.corridor(32, L(12), -1, 0, 3, y)

  // ── 7 Stomper yard ────────────────────────────────────────────────────────
  b.addRoom(22, L(9), 8, 8, 'combat', 'hall', y)
  b.checkpoint(28, L(12), YAW_NX, [[29, L(11)], [29, L(12)], [29, L(13)], [28, L(12)]])
  b.corridor(21, L(12), -1, 0, 3, y)

  // ── 8 Wheel hall ──────────────────────────────────────────────────────────
  b.addRoom(10, L(9), 9, 7, 'combat', 'hall', y)
  b.checkpoint(18, L(12), YAW_NX, [[18, L(11)], [18, L(12)], [18, L(13)], [17, L(12)]])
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
  // (Owner, 2026-12-26) Its lamp blinks once as Flux first walks in: seen, not told.
  const first = b.secret(10, 'lights', [25, L(24), 25, L(25)], { i: 25, j: L(24), axis: 'z' }, [[25, L(19), 'n']], [1], 'gear')
  first.once = TUTORIAL_SECRET
  first.greets = true

  // ── 11 Cliff hall (#215) ──────────────────────────────────────────────────
  b.addRoom(30, L(18), 12, 8, 'combat', 'hall', y)
  b.checkpoint(31, L(21), YAW_PX, [[30, L(20)], [30, L(21)], [30, L(22)], [31, L(21)]])
  // The cliff: three cells of pit right across the hall. A tower against the
  // north and the south wall, a wall-kick high (two cells each, the shaft
  // up its front), and on each the end of a deck that slides out over the
  // pit onto a ramp down to the far ledge.
  b.pits(35, L(18), 37, L(25))
  // The north tower is the kick's (its hologram kicks up there); the south
  // one has a short ladder, the way up for a player whose kicks keep failing.
  for (const [j, foot, dj, kick] of [[L(18), L(19), -1, true], [L(25), L(24), 1, false]] as const) {
    b.level(33, j, 34, j, TOWER)
    b.stair(38, j, Ramp.NX, 0, TOWER)
    b.drawbridge(35, j, 1, 0, 3, TOWER)
    b.ladders.push({ i: 33, j: foot, di: 0, dj, y0: y, y1: TOWER, side: true, ...(kick ? { kick: true } : {}) })
    b.climbs.push({
      room: 11, tier: 0, cells: [b.k(33, j), b.k(34, j)], ladders: [b.ladders.length - 1], reward: 'bolts',
      top: { i: 34, j, y: TOWER }
    })
    b.rewards.push({ x: cellCenter(33), z: cellCenter(j), y: TOWER, room: 11, kind: 'bolts' })
  }
  // The middle deck, at floor level: it comes out once the hall's two
  // machines are down (the Hardhat and the Guardroid), the way over with no
  // tower to climb. Last, so the towers' decks stay the first two.
  b.drawbridge(35, L(22), 1, 0, 3, y, { clear: true })
  // The trail follows the first tower, then hops the cliff.
  b.link([33, L(19)], [39, L(19)], 'leap')
  // The reward for the puzzle: a chest on the far ledge, backed onto the east
  // wall (a chest's yaw faces the wall it backs onto; YAW_NX opened it into
  // that wall, a playtest 2026-12-15).
  b.chest(41, L(24), YAW_PX, { rarity: 'tuned', slot: 'buster', key: TUTORIAL_CLIFF_CHEST })
  b.corridor(42, L(21), 1, 0, 2, y, true)

  // ── Arena ─────────────────────────────────────────────────────────────────
  // (#259) A column wider than it was: the conveyor along its far wall.
  b.addRoom(44, L(18), 8, 7, 'boss', 'arena', y)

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
  b.ladders.push({ i: 40, j: 3, di: 1, dj: 0, y0: y, y1: Z, side: true, kick: true, branch: true, secret: true })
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

  // ── The conveyors (#259) ────────────────────────────────────────────────────
  // Crates and scrap on their way through the yard: from the start pad's north
  // wall through into the Charge room and out by the wall on the left there;
  // down the Wheel hall's west wall through the golem room; along the far wall
  // of the arena. None by a door, a screen, a lamp or a lesson's spot.
  const north = [0, -1] as [number, number]
  const west = [-1, 0] as [number, number]
  b.wallBelt(y, north, [{ room: 0, from: [1, 2], to: [6, 2] }, { room: 1, from: [9, 2], to: [12, 2] }], true)
  b.wallBelt(y, west, [{ room: 8, from: [10, L(9)], to: [10, L(15)] }, { room: 9, from: [10, L(18)], to: [10, L(23)] }])
  b.wallBelt(y, [1, 0], [{ room: 12, from: [51, L(18)], to: [51, L(24)] }])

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
  b.rewards.push({ x: STORE_GEL[0], z: STORE_GEL[1], y, room: 6, kind: 'tank' })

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
  // (#233) The Crossing hall's Shade waits well inside, not at the door; the
  // Wheel hall's two keep the hall's far corners, apart, and hold them until
  // Flux is in (they followed him out and stacked up in the doorway).
  // …and the round hall's Hardhat, the machine that holds its door, stands by it
  // (it waits for the duel to end, `sim/crimsonRooms.ts`).
  // …and the golem's crane holds it straight across from the way in, level
  // with the way on (owner, 2026-12-26: dropped off to the right, a player
  // turned left for the door and ran past the new machine).
  map.castPosts = { 2: { hardhat: [22, 5] }, 4: { shade: [38, 5] }, 8: { roller: [14, L(10)], trooper: [14, L(14)] }, 9: { golem: [13, L(21)] } }
  // (Owner, 2026-12-26) The Charge room's crane was a dull thing overhead
  // nobody looked up at. It waits on the left with its crate; as Flux comes
  // in it rolls right across his view and sets the crate down on the right,
  // clear of the training drones: a supply with a health capsule in it.
  map.craneShow = { room: 1, from: [12.6 * CELL, 2.9 * CELL], to: [13 * CELL, 6.4 * CELL] }
  map.roomStyle = TUTORIAL_ROOM_STYLE
  map.hiddenWay = den
  // The charge lesson's pose (its drones are placed ahead of it, its demo
  // shot plays from it): just inside the charge room's door, facing in.
  map.chargeAt = { x: cellCenter(9), z: cellCenter(4), yaw: YAW_PX }
  // The weapon tease: a borrowed-weapon capsule, the Blaze Master's flame (the
  // next Core Master's power, a taste of it). The training drones pop only to a
  // charged shot, so the flame cannot skip the lesson. It waits in Vex's cargo
  // pod, which comes down in the first seconds: its smoke column and beacon are
  // seen from the start pad (`sim/tutorialLife.ts`).
  // (#255) It stood in the round hall, and players who fetched it there missed
  // the duel or never went in. Now it is in the Charge room, against the east
  // wall right beside the round hall's door: fetching it brings him to the door
  // as the red hero's duel begins behind it. Its lid lies on the side away from
  // the doorway.
  const podZ = 5.8 * CELL
  map.cargoPod = { x: 15 * CELL - POD_OFF, z: podZ, yaw: -Math.PI / 2, room: 1 }
  map.teaseCapsule = { x: 15 * CELL - POD_OFF - POD_MOUTH_Z, z: podZ, room: 1, weapon: 'flameWave' }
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
  map.pupGuide = {
    room: 11, leap: [35 * CELL - 0.5, cellCenter(L(22)), 38 * CELL + 1.0, cellCenter(L(22))],
    // Down the podium on the right and along the easy way, past the deck.
    via: { [BELT_HALL.room]: [[36.6 * CELL, cellCenter(bz + 1)], [36 * CELL, cellCenter(dz0)], [36 * CELL, cellCenter(dz1)]] }
  }
  // The hidden way's machines, each at a cell of its own (`spawnTutorial`).
  map.sideCast = {
    // The belt hall's deck, three at once, in sight from the podium.
    [BELT_HALL.room]: [
      { kind: 'trooper', i: 38, j: 13, leash: [...BELT_DECK], aloft: true },
      { kind: 'roller', i: 37, j: 15, leash: [...BELT_DECK], aloft: true },
      { kind: 'shade', i: 38, j: 18, leash: [...BELT_DECK], aloft: true },
      // The easy way beside it: a violet Burst Drone, and two green Repair
      // Drones, who never shoot (the one behind puts the violet one back up).
      { kind: 'repair', i: 36, j: 14, leash: [...BELT_WALK], strip: true },
      { kind: 'burst', i: 35, j: 17, leash: [...BELT_WALK], strip: true },
      { kind: 'repair', i: 36, j: 20, leash: [...BELT_WALK], strip: true },
      // Over the belts, four champion Rotor Drones (silver frames, 50 % more
      // health): a red, a violet Burst Drone, a blue Armour Drone (quick shots
      // TINK off it) and a green Repair Drone that rebuilds the others every
      // 3 s. No door waits for them, and they come in once he has ridden in: over
      // the lamp they took his eyes and his aim off it (3.4.0).
      { kind: '*heli', i: 40, j: 15, leash: [...BELT_SKY], lampCue: true },
      { kind: '*burst', i: 45, j: 15, leash: [...BELT_SKY], lampCue: true },
      { kind: '*armored', i: 40, j: 18, leash: [...BELT_SKY], lampCue: true },
      { kind: '*repair', i: 45, j: 18, leash: [...BELT_SKY], lampCue: true }
    ],
    // The cliff hall (Event-Analysis 2.1.3): a Hardhat on the near side whose
    // fall lowers the towers' drawbridges, and the
    // Guardroid from the Crossing hall on the far ledge, held to it.
    11: [
      { kind: 'hardhat', i: 34, j: L(21), leash: [32, L(20), 34, L(23)], opensBridge: true },
      { kind: 'brute', i: 40, j: L(21), leash: [38, L(19), 41, L(23)] }
    ],
    // The Perfect Block room's Trooper: at its far wall, facing the door.
    [blockRoom]: [{ kind: 'trooper', i: BLOCK_DOOR[0] + 1, j: BLOCK_ROOM[1] + BLOCK_ROOM[3] - 2, hpMul: 3, rooted: true }],
    // The den (owner, 2026-12-21): a Shade in a drone's place, the one that
    // ran through the start pad met again on the hidden way.
    // The long corridor down the east edge (i = 55, j = 9..27) was empty for 57 m:
    // two Hardhats in its middle, held to its cells (`leash`: cell bounds).
    [den]: [
      { kind: 'golem', i: 53, j: 3 }, { kind: 'roller', i: 50, j: 6 }, { kind: 'heli', i: 48, j: 3 }, { kind: 'shade', i: 52, j: 7 },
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
  // …and the cells the conveyors stand on.
  const onBelt = new Set((map.terrain!.wallBelts ?? []).flatMap(w => w.runs.flatMap(r => runCells(r).map(([i, j]) => b.k(i, j)))))
  for (const r of map.rooms) {
    r.spots = []
    for (let j = r.z0; j < r.z0 + r.h; j++) {
      for (let i = r.x0; i < r.x0 + r.w; i++) {
        const k = j * W + i
        if (map.terrain!.pit[k] || doorCells.has(k) || keepClear.has(k) || onBelt.has(k)) continue
        // (The belt hall: its landings and the easy way alone)
        if (r.id === BELT_HALL.room && ((j > BELT_HALL.z0 && i > BELT_DECK[2]) || map.cell[k] !== Cell.Room || map.terrain!.belt![k] || map.terrain!.floor[k] !== y)) continue
        // (The round hall: neither a corner behind its wall, nor a platform's top)
        if (r.id === 2 && (map.cell[k] !== Cell.Room || map.navBlock[k] || map.terrain!.floor[k] !== y)) continue
        r.spots.push([i, j])
      }
    }
  }
  return map
}
