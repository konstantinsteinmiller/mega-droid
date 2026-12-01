import { Cell, cellCenter, Ramp, type MapData, type RoomStyle } from '../levelGen'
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
 *   0 Start pad        the charge shot: two blue training drones (a demo one
 *                      and the player's); the lesson starts with Flux's first
 *                      step toward them. The room is walled in: the way on
 *                      (its corridor and door) is behind a wall like the
 *                      others until the charged shot pops the player's drone
 *   1 Salvage bay      a Hardhat, then the glowing crate (charge's second use)
 *   2 Shield hall      the Shield Trooper: block (and the perfect block)
 *   3 Crossing hall    a fighting room, no lesson (the gap lesson was cut):
 *                      a mortar turret, a Guardroid
 *   4 Store room       a chest: open it
 *   5 Stomper yard     the Stomper's red ring: slide out of it
 *   6 Drone room       two rotor drones: lock on and shoot (a playtest ask:
 *                      the level had shrunk to its lessons)
 *   7 Wheel hall       a running wheel and a Shield Trooper together
 *   8 Golem room       one crate golem, asleep as a crate
 *      (the long corridor out: the Repair Gel plate and its lesson, with a
 *      whole room between it and the boss door, so the lesson never fires
 *      while the player is already at the shutter)
 *   9 Antechamber      a breather before the gate, and the first secret:
 *                      one button to shoot, an alcove with a blue buster
 *  10 Cliff hall       (#215) a pit nine metres wide and two drawbridges, each
 *                      folded into a tower a wall-kick high. A blue Rotor
 *                      Drone hovers over the far lip: shoot it down and both
 *                      decks slide out. The wall-kick's hologram stands at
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

const W = 52
/** (Rows 27..31 hold the hidden way's supply corridor, #220.) */
const H = 32

/** The cliff hall's towers and drawbridge decks: one wall-kick high (m). */
const TOWER = 1.5
/** The loot key of the cliff hall's chest (`lootTaken`): once per save. */
export const TUTORIAL_CLIFF_CHEST = 'tutorial-cliff'

/** The loot key the tutorial secret's prize is recorded under (`lootTaken`). */
export const TUTORIAL_SECRET = 'tutorial-secret'

export const TUTORIAL_STEPS: string[][] = [
  ['charge'], ['crate'], ['block'], ['clear'], ['chest'], ['slide'], ['clear'], ['clear'], ['clear'], ['rest'], ['rest']
]
/** Who stands in each walkthrough room (by its place on the path), where the
 *  lesson's own teacher is not enough: the fighting rooms after the lessons. */
export const TUTORIAL_CAST: string[][] = [[], [], [], ['turret', 'brute'], [], [], ['heli', 'heli'], ['roller', 'trooper'], ['golem'], [], []]

/**
 * Every room its own look (#118): a wall colour, an accent and a wall prop it
 * repeats, so a lost player knows a room again ("the rusty one with the
 * fans — I came from there"). Playtesters of 2026-10-06 wandered for minutes
 * between rooms that were all the same green. By room id; the arena keeps the
 * Scrapyard's own colours.
 */
export const TUTORIAL_ROOM_STYLE: RoomStyle[] = [
  { wall: '#6f8a5a', wallLow: '#4e6340', accent: '#ffcf5a', prop: 'cageLamp' },     // 0 the pad: the Scrapyard's green
  { wall: '#a0623a', wallLow: '#6e4127', accent: '#ffd27a', prop: 'wallFan' },      // 1 crate: rust
  { wall: '#5a7898', wallLow: '#3b5068', accent: '#7fd8ff', prop: 'breaker' },      // 2 shield: steel blue
  { wall: '#4e8f88', wallLow: '#335f5a', accent: '#9ff5e6', prop: 'coolantPipe' },  // 3 crossing hall: teal
  { wall: '#7a5f9a', wallLow: '#523e6a', accent: '#ff7ad9', prop: 'neonSign' },     // 4 chest: purple neon
  { wall: '#a88a3a', wallLow: '#725d24', accent: '#ffe14d', prop: 'ventGrille' },   // 5 slide: hazard ochre
  { wall: '#5d86b0', wallLow: '#3e5c7c', accent: '#bfe9ff', prop: 'droneCradle' },  // 6 drones: sky blue
  { wall: '#9a4f48', wallLow: '#6a3530', accent: '#ffb38a', prop: 'valveWheel' },   // 7 roller: brick red
  // 8 golem: olive, a lifting magnet under its crane. Not the mine's timber
  // shoring: two posts and a beam on a bare wall read as a door frame with no
  // door (#175).
  { wall: '#7d7a4e', wallLow: '#56543a', accent: '#e8d48a', prop: 'horseshoe' },
  { wall: '#4f566a', wallLow: '#363b4a', accent: '#ff6b6b', prop: 'skullEmblem' },  // 9 antechamber: Vex's slate
  { wall: '#5c8a9a', wallLow: '#3d5f6c', accent: '#ffd27a', prop: 'tideGauge' }     // 10 cliff hall: glacier teal
]

export const generateWakeUpCall = (seed: number): MapData => {
  const b = new Builder(W, H)
  const y = 0

  // ── 0 Start pad ───────────────────────────────────────────────────────────
  b.addRoom(1, 2, 6, 6, 'start', 'hall', y)
  b.checkpoint(2, 4, YAW_PX, [[2, 3], [2, 4], [2, 5], [3, 4]])
  b.corridor(7, 4, 1, 0, 2, y)

  // ── 1 Salvage bay ─────────────────────────────────────────────────────────
  b.addRoom(9, 1, 6, 7, 'combat', 'hall', y)
  b.checkpoint(10, 4, YAW_PX, [[9, 3], [9, 4], [9, 5], [10, 4]])
  b.corridor(15, 4, 1, 0, 2, y)

  // ── 2 Shield hall ─────────────────────────────────────────────────────────
  b.addRoom(17, 1, 7, 7, 'combat', 'hall', y)
  b.checkpoint(18, 4, YAW_PX, [[17, 3], [17, 4], [17, 5], [18, 4]])
  b.corridor(24, 4, 1, 0, 2, y)

  // ── 3 Crossing hall ─────────────────────────────────────────────────────────────
  b.addRoom(26, 2, 8, 5, 'combat', 'hall', y)
  b.checkpoint(27, 4, YAW_PX, [[26, 3], [26, 4], [26, 5], [27, 4]])
  b.corridor(32, 7, 0, 1, 3, y)

  // ── 4 Store room ──────────────────────────────────────────────────────────
  b.addRoom(29, 10, 7, 6, 'treasure', 'hall', y)
  b.chest(34, 13, YAW_NX)
  b.checkpoint(32, 11, YAW_NX, [[31, 10], [32, 10], [33, 10], [32, 11]])
  b.corridor(28, 12, -1, 0, 2, y)

  // ── 5 Stomper yard ────────────────────────────────────────────────────────
  b.addRoom(19, 9, 8, 8, 'combat', 'hall', y)
  b.checkpoint(25, 12, YAW_NX, [[26, 11], [26, 12], [26, 13], [25, 12]])
  b.corridor(18, 12, -1, 0, 2, y)

  // ── 6 Drone room ──────────────────────────────────────────────────────────
  b.addRoom(11, 10, 6, 6, 'combat', 'hall', y)
  b.checkpoint(16, 12, YAW_NX, [[16, 11], [16, 12], [16, 13], [15, 12]])
  b.corridor(10, 12, -1, 0, 2, y)

  // ── 7 Wheel hall ──────────────────────────────────────────────────────────
  b.addRoom(2, 9, 7, 7, 'combat', 'hall', y)
  b.checkpoint(8, 12, YAW_NX, [[8, 11], [8, 12], [8, 13], [7, 12]])
  b.corridor(5, 16, 0, 1, 2, y)

  // ── 8 Golem room ──────────────────────────────────────────────────────────
  b.addRoom(2, 18, 7, 6, 'combat', 'hall', y)
  b.checkpoint(5, 18, YAW_PZ, [[4, 18], [5, 18], [6, 18], [5, 19]])
  // The gel corridor: six cells, the plate well before the door.
  b.corridor(9, 21, 1, 0, 6, y)

  // ── 9 Antechamber ─────────────────────────────────────────────────────────
  b.addRoom(15, 19, 5, 5, 'combat', 'hall', y)
  b.checkpoint(15, 21, YAW_PX, [[15, 20], [15, 21], [15, 22], [16, 21]])
  b.corridor(20, 21, 1, 0, 2, y)
  // The first secret: one lamp button on the bare north wall, a false wall
  // in the south one (off the way from door to door). One shot opens it: a
  // Tuned buster and a Skill Chip, once per save.
  b.secret(9, 'lights', [17, 24, 17, 25], { i: 17, j: 24, axis: 'z' }, [[17, 19, 'n']], [1], 'gear').once = TUTORIAL_SECRET

  // ── 10 Cliff hall (#215) ──────────────────────────────────────────────────
  b.addRoom(22, 18, 12, 8, 'combat', 'hall', y)
  b.checkpoint(23, 21, YAW_PX, [[22, 20], [22, 21], [22, 22], [23, 21]])
  // The cliff: three cells of pit right across the hall. A tower against the
  // north and the south wall, a wall-kick high (two cells each, the shaft
  // up its front), and on each the end of a deck that slides out over the
  // pit onto a ramp down to the far ledge.
  b.pits(27, 18, 29, 25)
  for (const [j, foot, dj] of [[18, 19, -1], [25, 24, 1]] as const) {
    b.level(25, j, 26, j, TOWER)
    b.stair(30, j, Ramp.NX, 0, TOWER)
    b.drawbridge(27, j, 1, 0, 3, TOWER, { i: 31, j: 21 })
    b.ladders.push({ i: 25, j: foot, di: 0, dj, y0: y, y1: TOWER, side: true, kick: true })
    b.climbs.push({
      room: 10, tier: 0, cells: [b.k(25, j), b.k(26, j)], ladders: [b.ladders.length - 1], reward: 'bolts',
      top: { i: 26, j, y: TOWER }
    })
    b.rewards.push({ x: cellCenter(25), z: cellCenter(j), y: TOWER, room: 10, kind: 'bolts' })
  }
  // The trail follows the first tower, then hops the cliff.
  b.link([25, 19], [31, 19], 'leap')
  // The reward for the puzzle: a chest on the far ledge, against the east wall.
  b.chest(33, 24, YAW_NX, { rarity: 'tuned', slot: 'buster', key: TUTORIAL_CLIFF_CHEST })
  b.corridor(34, 21, 1, 0, 2, y, true)

  // ── Arena ─────────────────────────────────────────────────────────────────
  b.addRoom(36, 18, 7, 7, 'boss', 'arena', y)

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
  b.level(33, 3, 33, 4, Z)
  b.ladders.push({ i: 32, j: 3, di: 1, dj: 0, y0: y, y1: Z, side: true, kick: true, branch: true })
  const kickId = b.ladders.length - 1
  b.rewards.push({ x: cellCenter(33), z: cellCenter(4), y: Z, room: 3, kind: 'bolts' })
  // Out through the wall, into a room of its own: a golem, a roller, two drones, a lamp puzzle.
  lane(34, 4, 1, 0, 2)
  const den = b.sideRoom(36, 2, 12, 7, 'hall', Z)
  door(35, 4, 'x', 1, 3, den)
  // Three lamps on the walls, the panel beside the false wall: shoot them to match it.
  b.secret(den, 'lights', [40, 9, 40, 10], { i: 40, j: 9, axis: 'z' }, [[38, 2, 'n'], [42, 2, 'n'], [36, 5, 'w']], [1, 0, 1], 'tank')
  // The long corridor down the east edge, and the supply corridor under the grid.
  lane(47, 9, 0, 1, 19)
  const supply = b.sideRoom(23, 28, 26, 3, 'hall', Z)
  door(47, 27, 'z', 1, den, supply)
  b.craneRooms.push(supply)
  // Two blue drones held in the air over it (a target to pop, nothing waits on them).
  b.dummyDrones.push({ x: cellCenter(33), y: Z, z: cellCenter(29), room: supply }, { x: cellCenter(41), y: Z, z: cellCenter(29), room: supply })
  // Out onto a ledge in the cliff hall's south-west: a cell a kick high, the drop its way on.
  lane(23, 27, 0, -1, 2)
  door(23, 26, 'z', -1, supply, 10, true)
  b.level(23, 25, 23, 25, Z)
  b.climbs.push({ room: 3, tier: 0, cells: [b.k(33, 3), b.k(33, 4)], ladders: [kickId], reward: 'bolts', top: { i: 33, j: 4, y: Z }, extra: true })

  // ── The window (#221): the second room looks onto a fight it may not enter ──
  // Four cells of its north wall, left open between a sill and a lintel; beyond lies an
  // arena outside the grid (`WindowShow`). Behind VITE_APP_FIGHT_SHOW_OFF.
  if (import.meta.env.VITE_APP_FIGHT_SHOW_OFF === 'true') {
    for (const i of [10, 11, 12, 13]) b.windows.push({ i, j: 1, side: 'n', room: 1 })
  }

  // Start: on the pad, facing the drones and the (hidden) way on.
  const start = { x: cellCenter(2), z: cellCenter(4), yaw: YAW_PX }
  // The weapon lesson room behind the boss, where the grid has room for it.
  b.exitRoom()
  const map = finish(b, start, seed)
  map.walkSteps = TUTORIAL_STEPS
  map.walkCast = TUTORIAL_CAST
  map.roomStyle = TUTORIAL_ROOM_STYLE
  // The hidden way's machines, each at a cell of its own (`spawnTutorial`).
  map.sideCast = {
    // The long corridor down the east edge (i = 47, j = 9..27) was empty for 57 m:
    // two Hardhats in its middle, held to its cells (`leash`: cell bounds).
    [den]: [
      { kind: 'golem', i: 45, j: 3 }, { kind: 'roller', i: 42, j: 6 }, { kind: 'heli', i: 40, j: 3 }, { kind: 'heli', i: 44, j: 7 },
      { kind: 'hardhat', i: 47, j: 14, leash: [47, 11, 47, 17] }, { kind: 'hardhat', i: 47, j: 21, leash: [47, 18, 47, 25] }
    ],
    [supply]: [
      { kind: 'turret', i: 29, j: 28 }, { kind: 'turret', i: 39, j: 30 }, { kind: 'hardhat', i: 35, j: 29 }
    ]
  }
  // …and two supply crates in it, one on each side, so the way stays open.
  map.sideCrates = [{ i: 47, j: 12, ox: -0.85, oz: 0 }, { i: 47, j: 23, ox: 0.85, oz: 0 }]
  // A built stage lists no spots; the scripted cast and the crate lesson
  // need them: every floor cell of a room, less its doorways.
  const doorCells = new Set<number>()
  for (const d of map.doors) {
    doorCells.add(d.j * W + d.i)
    doorCells.add((d.j + (d.axis === 'z' ? d.dir : 0)) * W + d.i + (d.axis === 'x' ? d.dir : 0))
  }
  // …less the hidden way's tower, its foot and the cells beside, and the ledge.
  const keepClear = new Set<number>([b.k(23, 25)])
  for (let j = 2; j <= 5; j++) for (let i = 31; i <= 33; i++) keepClear.add(b.k(i, j))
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
