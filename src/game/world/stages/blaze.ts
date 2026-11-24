import { CELL, Ramp, cellCenter, type MapData, type RailSpec, type VentSpec } from '../levelGen'
import { mulberry32, shuffle } from '../rng'
import { STOREY } from '../climbGen'
import { Builder, finish, mirrorX, YAW_PX, YAW_NX, YAW_PZ, YAW_NZ } from './builder'
import { placeClimbs } from '../climbFeature'

/**
 * ─── Meltdown Descent (the blaze sector's story stage) ──────────────────────
 *
 * The Tower Run upside down: Flux beams in beside an ore depot, rides a
 * lorry up one hill and down the next to a burning refinery stack (#212),
 * and works his way DOWN from its roof, 21 m up, to the Blaze Master's
 * arena at y = 0. Every section teaches one hot thing; the verbs are the
 * climb's (walk, stairs, drops, a lift) plus the dash leap.
 *
 *   A The lorry ride  (#212, built by `lorryRide`, laid in front of the
 *                     stack): the depot and the lorry in its slot; the ride
 *                     UP a hill under rotor drones and mortar cannons, DOWN
 *                     the next; a yard where the lorry stops, a Guardroid
 *                     holds it (best beaten with a perfect block) and a simple
 *                     wall puzzle hides an alcove; a small room with a hard
 *                     hat; the door onto the roof.
 *   1 Roof           the pad at +21 m, a turret on the chimney
 *   2 Catwalks        ledge to ledge down 3 m at a time over LAVA, and one
 *                     dash-leap gap (1 cell, equal floors) in the middle
 *   3 Vent walkway    fire vents burst on a rhythm (wall jets and floor
 *                     columns); every column of the walk keeps a cold cell
 *   4 Ember barrels   a stair run down, three flat steps between the ramps;
 *                     glowing barrels roll ACROSS each step from the side
 *                     (a hatch, a lamp, a gutter), so the descent is a
 *                     crossing: wait for the barrel, then step down
 *   5 Furnace floor   a plain fight (#177): an elite Guardroid with a Gear
 *                     Roller and a Rotor Drone, the barrels' payoff before
 *                     the hammers; a wall-kick tower with a silver chest on
 *                     its ledge stands against one wall (#218)
 *   6 Forge hammers   a one-cell walkway over lava under two piston hammers,
 *                     a ledge with a chest and a capsule between them, only
 *                     reachable along it; or the south walk
 *                     round them, past a crate golem (#168)
 *   7 The big drop    a shaft of staggered ledges, 9 → 6 → 3; from the
 *                     middle ledge a dash leap over the shaft reaches a side
 *                     ledge with a bolt pile (and leaps back)
 *   8 Slag lift       a lift down the last storey (the ledge is ringed by
 *                     slag, so the lift is the way), the last checkpoint,
 *                     a secret behind a colour puzzle, the boss shutter
 *   Arena             7 × 7 at y = 0
 *
 * Deterministic from the seed; the seed varies the details, never the route:
 * a mirrored layout, which vent columns jet from the walls and which from
 * the floor, the vents' beat, the side the barrels come from and their
 * rhythm, the hammers' timing, the secret's key colour, and what
 * waits on one of the reward ledges. Grid 48 × 29 cells.
 */

const GRID_W = 48
const GRID_H = 29
/** The ride's strip over the stack (#212): the stack is built on a grid of
 *  its own and laid this many rows down on the stage's, the ride above it. */
const LEAD_ROWS = 11
/** The rooms of the ride (depot, two hills, yard, hard-hat room): the stack's
 *  room numbers below are its own, this many on in the finished map. */
const RIDE_ROOMS = 5
/** Fire vents: seconds per cycle (the jets roar `VENT_ON` of it), and the
 *  wall nozzle's mouth over its floor (chest height: the jet hits a body). */
const VENT_ON = 1.1
const VENT_MOUTH = 1.0

/** The ride's hills: the lorry climbs this far (m) over the depot's floor, and
 *  the same down again. */
const HILL = 9
const smoothstep = (k: number) => k * k * (3 - 2 * k)

/**
 * The lorry's floor (m) at world x: the depot's level (the roof's, 21 m), a
 * long climb west to the crest (nine cells of ramp, 27 m), the crest flat
 * through the gap between the two hills, then a long descent (27 m) to the
 * yard's level again. The ground under the rail is laid from this same line
 * (`lorryRide`), so the track rides on its hill.
 */
const HILL_FOOT = 37 * CELL
const HILL_TOP = 28 * CELL
const DOWN_TOP = 22 * CELL
const DOWN_FOOT = 13 * CELL
export const lorryY = (x: number, base: number): number => {
  if (x >= HILL_FOOT) return base
  if (x >= HILL_TOP) return base + HILL * smoothstep((HILL_FOOT - x) / (HILL_FOOT - HILL_TOP))
  if (x >= DOWN_TOP) return base + HILL
  if (x >= DOWN_FOOT) return base + HILL * (1 - smoothstep((DOWN_TOP - x) / (DOWN_TOP - DOWN_FOOT)))
  return base
}

/**
 * ─── The lorry ride (#212) ────────────────────────────────────────────────
 *
 * Laid in front of the stack, in a strip of rows over it, east to west: the
 * first thing a new player does on the Blaze level is climb on an ore lorry
 * and ride it into a fight, so the level starts on a story beat and not a
 * ledge. Everything sits at the roof's height (21 m), so the stack's first
 * room is the next room on.
 *
 *   0 Depot       the pad's door opens here; the lorry waits in its slot at
 *                 the west end, a mortar cannon and a drone about
 *   1 Hill up     the lorry climbs 9 m on a ramped hill (the rail rides the
 *                 ground), rotor drones coming in ahead of it, mortars on
 *                 the flats at the foot and at the crest
 *   2 Hill down   over the crest and down the second hill, more drones, a
 *                 mortar at the foot
 *   3 Yard        the lorry stops; a Guardroid holds the yard (its three-
 *                 swing combo is the lesson: a perfect block stuns it) and
 *                 the way on stays shut until it is down; a wall puzzle
 *                 (three lamps) hides an alcove with a prize
 *   4 Hard hat    a small room, a hard hat in it, the door onto the roof
 *
 * The rail is a straight run west at z = row 4: its course and the ground
 * under it come from one height line (\`lorryY\`), so the two cannot part.
 */
const lorryRide = (p: Builder, rng: () => number): void => {
  const L7 = 7 * STOREY
  const band = (i: number, y: number) => p.level(i, 3, i, 5, y)
  const open = (i0: number, i1: number) => { for (let j = 3; j <= 5; j++) for (let i = i0; i <= i1; i++) p.pit[p.k(i, j)] = 0 }

  // ── 0 Depot ───────────────────────────────────────────────────────────────
  // The lorry waits on the platform's west column: the checkpoint for the
  // whole ride (a fall, or a death on the lorry, puts Flux back here).
  p.addRoom(40, 2, 7, 5, 'start', 'hall', L7)
  p.checkpoint(40, 4, YAW_NX, [[40, 3], [40, 4], [40, 5], [41, 3], [41, 4], [41, 5]])
  p.foe('turret', 46, 2, YAW_NX, [46, 2, 46, 2])
  p.foe('flyer', 44, 4, YAW_NX, [41, 2, 46, 6], [L7 + 1.5, L7 + 3])
  p.rewards.push({ x: cellCenter(45), z: cellCenter(5), y: L7, room: 0, kind: 'bolts' })
  p.corridor(39, 4, -1, 0, 2, L7)

  // ── 1 Hill up ─────────────────────────────────────────────────────────────
  // Rows 3..5 are the hill, rows 2 and 6 the drop either side. Cells 36..28
  // ramp up toward the west (the ground's height at each edge from the same
  // line as the rail), the crest is flat.
  p.addRoom(26, 2, 12, 5, 'combat', 'rail', L7)
  p.pits(26, 2, 37, 6)
  open(26, 37)
  band(37, L7)
  for (let i = 36; i >= 28; i--) {
    for (let j = 3; j <= 5; j++) p.stair(i, j, Ramp.NX, lorryY((i + 1) * CELL, L7), lorryY(i * CELL, L7) - lorryY((i + 1) * CELL, L7))
  }
  band(27, L7 + HILL)
  band(26, L7 + HILL)
  p.foe('turret', 37, 5, YAW_NX, [37, 5, 37, 5])
  p.foe('turret', 26, 3, YAW_PX, [26, 3, 26, 3])
  p.waves.push({ room: 1, trigger: 'rail', kind: 'heli', count: 2, every: 5, total: 2 })
  p.corridor(25, 4, -1, 0, 2, L7 + HILL)

  // ── 2 Hill down ───────────────────────────────────────────────────────────
  p.addRoom(12, 2, 12, 5, 'combat', 'rail', L7 + HILL)
  p.pits(12, 2, 23, 6)
  open(12, 23)
  band(23, L7 + HILL)
  band(22, L7 + HILL)
  for (let i = 21; i >= 13; i--) {
    for (let j = 3; j <= 5; j++) p.stair(i, j, Ramp.PX, lorryY(i * CELL, L7), lorryY((i + 1) * CELL, L7) - lorryY(i * CELL, L7))
  }
  band(12, L7)
  p.foe('turret', 12, 3, YAW_PX, [12, 3, 12, 3])
  p.waves.push({ room: 2, trigger: 'rail', kind: 'heli', count: 2, every: 4.5, total: 2 })
  p.corridor(11, 4, -1, 0, 2, L7)

  // ── 3 Yard ────────────────────────────────────────────────────────────────
  // The lorry stops in the east column (the checkpoint); the Guardroid
  // stands in the middle with its back to the puzzle's wall; the way on is
  // the south door, shut until it is down.
  p.addRoom(2, 2, 8, 5, 'combat', 'cart', L7)
  p.checkpoint(8, 4, YAW_NX, [[8, 3], [8, 4], [8, 5], [9, 3], [9, 4], [9, 5]])
  p.foe('ground', 4, 4, YAW_PX, [2, 3, 7, 5], undefined, 'brute')
  p.guards.push(3)
  // Three lamps on the walls and the panel beside the false wall: shoot the
  // lamps to match it (the alcove is on the north wall, off the Guardroid's
  // way).
  const lamps = rng() < 0.5 ? [1, 0, 1] : [0, 1, 1]
  p.secret(3, 'lights', [4, 1, 5, 1], { i: 4, j: 1, axis: 'z' }, [[2, 2, 'n'], [7, 2, 'n'], [2, 5, 'w']], lamps, 'tank')
  p.corridor(5, 7, 0, 1, 2, L7)

  // ── 4 Hard hat ────────────────────────────────────────────────────────────
  // A small room before the roof: one hard hat, a repair capsule, the door.
  p.addRoom(2, 9, 8, 2, 'combat', 'hall', L7)
  p.checkpoint(3, 9, YAW_PX, [[2, 9], [2, 10], [3, 9], [3, 10]])
  p.foe('ground', 7, 10, YAW_NX, [2, 9, 9, 10], undefined, 'hardhat')
  p.rewards.push({ x: cellCenter(9), z: cellCenter(9), y: L7, room: 4, kind: 'hp' })

  // ── The lorry's rail ──────────────────────────────────────────────────────
  // West along row 4 from the depot's slot to the yard's, every 1.5 m, its
  // height the hill line.
  const x0 = cellCenter(40)
  const x1 = cellCenter(8)
  const n = Math.round((x0 - x1) / 1.5)
  const points: RailSpec['points'] = []
  for (let s = 0; s <= n; s++) {
    const x = x0 - ((x0 - x1) * s) / n
    points.push({ x, y: lorryY(x, L7), z: cellCenter(4) })
  }
  p.rails.push({ points, speed: 6.6 + rng() * 0.6, room: 0, boardAt: { i: 40, j: 4 }, exitAt: { i: 8, j: 4 } })
  p.link([40, 4], [8, 4], 'rail')
}

/** Build the stack for `seed`. Floor levels L0..L7 = 0, 3, … 21. */
export const generateMeltdown = (seed: number): MapData => {
  const rng = mulberry32(seed ^ 0xb1a2e)
  const b = new Builder(GRID_W, GRID_H)
  const L = (n: number) => n * STOREY
  const half = STOREY / 2

  // ── 1 Roof ────────────────────────────────────────────────────────────────
  // The pad on the roof of the stack, a chimney in the corner with a turret
  // on it (out of reach: it shoots down at the pad), the way on east.
  b.addRoom(2, 2, 6, 5, 'combat', 'hall', L(7))
  b.level(2, 2, 2, 2, L(8))
  b.foe('turret', 2, 2, YAW_PZ, [2, 2, 2, 2])
  b.foe('ground', 6, 3, YAW_NX, [5, 2, 7, 3])
  b.checkpoint(3, 5, YAW_PX, [[3, 5], [4, 5], [3, 6], [4, 6]])
  // #178: the sky shoot. A ring of blue drones circles over the roof (clear
  // of the chimney): shoot one down and the clock starts; all eight before
  // it runs out pays a bonus, too slow and the ring comes back for another go.
  b.skyShoot = { room: 0, x: cellCenter(4) + CELL / 2, z: cellCenter(4), y: L(7), r: 5.2 }
  b.corridor(8, 4, 1, 0, 2, L(7))

  // ── 2 Catwalks over lava ──────────────────────────────────────────────────
  // Entry ledge (21) → a catwalk a storey down (18) → a one-cell gap over the
  // lava to a landing at the same height (only a slide carries over it) → a
  // storey down to the far ledge (15), with a side nook holding a chest.
  b.addRoom(10, 1, 8, 6, 'combat', 'lava', L(7))
  b.pitKind(1, 'lava')
  b.pits(10, 1, 17, 6)
  const floor = (i0: number, j0: number, i1: number, j1: number, y: number) => {
    b.level(i0, j0, i1, j1, y)
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) b.pit[b.k(i, j)] = 0
  }
  floor(10, 3, 10, 5, L(7))
  floor(11, 3, 12, 4, L(6))
  floor(14, 3, 14, 4, L(6))
  floor(15, 3, 17, 5, L(5))
  floor(16, 1, 17, 2, L(5))
  b.link([12, 3], [14, 3], 'leap')
  b.link([12, 4], [14, 4], 'leap')
  // Two crumbling slabs bridge the lava gap: walk on and keep going (they
  // shake, then drop), or leap it as before.
  b.crumble(13, 3, L(6), 1, 1)
  b.crumble(13, 4, L(6), 1, 1)
  b.checkpoint(10, 4, YAW_PX, [[10, 3], [10, 4], [10, 5]])
  b.checkpoint(14, 4, YAW_PX, [[14, 3], [14, 4]])
  // A blue blaster, not a roll: the seed's roll here was a legendary
  // chassis, a level's first room in (#115).
  b.chest(17, 1, YAW_NZ, { rarity: 'tuned', slot: 'buster', key: 'blaze.ember' })
  b.rewards.push({ x: cellCenter(16), z: cellCenter(1), y: L(5), room: 1, kind: 'bolts' })
  b.foe('flyer', 14, 3, YAW_NX, [11, 1, 16, 6], [L(5), L(7)])
  b.foe('turret', 17, 5, YAW_NX, [17, 5, 17, 5])
  b.corridor(18, 4, 1, 0, 2, L(5))

  // ── 3 Vent walkway ────────────────────────────────────────────────────────
  // Three cells wide. Five vent columns: a "pair" column has a nozzle in
  // each side wall jetting across its own row (the middle row stays cold), a
  // "floor" column one nozzle in the middle row (the side rows stay cold).
  // Pairs roar together, floors half a beat later: never both at once.
  b.addRoom(20, 3, 7, 3, 'combat', 'vents', L(5))
  const period = 2.9 + rng() * 0.6
  const phase = rng() * period
  const pairsOdd = rng() < 0.5
  for (let i = 21; i <= 25; i++) {
    const pair = ((i - 21) % 2 === 0) === pairsOdd
    const vent = (j: number, dz: number, y: number, ph: number): VentSpec =>
      ({ i, j, dx: 0, dz, y, period, phase: ph, on: VENT_ON, room: 2, kind: 'fire' })
    if (pair) {
      b.vents.push(vent(3, 1, L(5) + VENT_MOUTH, phase))
      b.vents.push(vent(5, -1, L(5) + VENT_MOUTH, phase))
    } else {
      b.vents.push(vent(4, 0, L(5), phase + period / 2))
    }
  }
  b.checkpoint(20, 4, YAW_PX, [[20, 3], [20, 4], [20, 5]])
  b.rewards.push({ x: cellCenter(26), z: cellCenter(5), y: L(5), room: 2, kind: rng() < 0.5 ? 'we' : 'hp' })
  b.foe('turret', 26, 3, YAW_NX, [26, 3, 26, 3])
  b.foe('ground', 23, 4, YAW_NX, [21, 3, 25, 5])
  b.foe('flyer', 24, 4, YAW_NX, [20, 3, 26, 5], [L(5), L(5) + 2])
  b.corridor(27, 4, 1, 0, 2, L(5))

  // ── 4 Ember barrels ───────────────────────────────────────────────────────
  // A stair run down along +X: landing, ramp, step, ramp, step, ramp, step,
  // ramp, landing — 15 m to 9 m, half a storey a ramp. A barrel lane runs
  // along each of the three flat steps, from a hatch at one side wall to a
  // gutter at the other; each lane on the same beat, staggered.
  b.addRoom(29, 2, 9, 4, 'combat', 'rolling', L(5))
  for (let n = 0; n < 4; n++) {
    const hi = L(5) - n * half
    for (let j = 2; j <= 5; j++) b.stair(30 + n * 2, j, Ramp.NX, hi - half, half)
    b.level(31 + n * 2, 2, 31 + n * 2, 5, hi - half)
  }
  const fromNorth = rng() < 0.5
  const beat = 2.5 + rng() * 0.6
  const laneOrder = shuffle(rng, [0, 1, 2])
  const z0 = 2 * CELL + 0.35
  const z1 = 6 * CELL - 0.35
  const laneLen = 4 * CELL - 0.7 - 1.2
  for (let n = 0; n < 3; n++) {
    b.lanes.push({
      x: cellCenter(31 + n * 2), z: fromNorth ? z0 : z1, dx: 0, dz: fromNorth ? 1 : -1, len: laneLen,
      period: beat, phase: laneOrder[n]! * beat / 3, room: 3
    })
  }
  b.checkpoint(29, 3, YAW_PX, [[29, 2], [29, 3], [29, 4], [29, 5]])
  b.foe('turret', 37, 2, YAW_NX, [37, 2, 37, 2])
  b.foe('flyer', 35, 3, YAW_NX, [29, 2, 37, 5], [L(3), L(5)])
  b.corridor(38, 4, 1, 0, 2, L(3))

  // ── 5 Furnace floor ───────────────────────────────────────────────────────
  // #177: playtesters drifted off around the barrels and the hammers, two
  // timing rooms in a row. A plain fight between them: an ELITE Guardroid
  // (2.5x armour, harder hits) holding the middle, a Gear Roller and a Rotor
  // Drone to keep Flux moving. The way on is back west, into the hammers.
  b.addRoom(40, 2, 7, 8, 'combat', 'hall', L(3))
  b.checkpoint(40, 4, YAW_PX, [[40, 3], [40, 4], [40, 5]])
  b.foe('ground', 44, 5, YAW_NX, [41, 2, 46, 9], undefined, 'brute', undefined, true)
  b.foe('ground', 43, 8, YAW_NX, [41, 6, 46, 9], undefined, 'roller')
  b.foe('flyer', 45, 3, YAW_NX, [40, 2, 46, 9], [L(3), L(3) + 2.5], 'heli')
  b.rewards.push({ x: cellCenter(46), z: cellCenter(9), y: L(3), room: 4, kind: 'hp' })
  b.corridor(39, 9, -1, 0, 2, L(3))

  // ── 6 Forge hammers ───────────────────────────────────────────────────────
  // The entry platform, a one-cell walkway west over lava under piston
  // hammers, a ledge between two of them with a chest, the far platform.
  // Never a hammer over the first walkway cell (the walk ahead in view).
  b.addRoom(28, 8, 10, 5, 'combat', 'hammer', L(3))
  b.pitKind(5, 'lava')
  b.pits(28, 8, 37, 12)
  floor(36, 8, 37, 10, L(3))
  floor(29, 10, 35, 10, L(3))
  // #200: a ledge off the walkway's north side, between the two hammers,
  // with a chest and the capsule: reached only along the hammer walkway
  // (nothing joins it to the golem's south walk), so the dangerous way pays.
  floor(31, 8, 32, 9, L(3))
  floor(28, 9, 28, 12, L(3))
  // #168: the other way across, no hammers and no leaps: down the entry
  // platform's south end and along the room's south wall, a solid walk over
  // the lava with a crate golem asleep on it, which wakes as Flux comes near
  // (the lane's one cell wide: it has to be fought, not passed).
  floor(36, 11, 37, 12, L(3))
  floor(29, 12, 35, 12, L(3))
  // Two hammers (#177 took out the middle one), the ledge's chest between them.
  rng()
  const hammers = [34, 30]
  const swing = 2.4 + rng() * 0.5
  hammers.forEach((i, n) => b.crushers.push({ i, j: 10, y: L(3), period: swing, phase: (n * 0.5 + rng() * 0.2) * swing, room: 5 }))
  b.rewards.push({ x: cellCenter(32), z: cellCenter(9), y: L(3), room: 5, kind: 'hp' })
  b.chest(31, 8, YAW_NZ)
  b.checkpoint(37, 9, YAW_NX, [[36, 8], [37, 8], [36, 9], [37, 9], [36, 10], [37, 10]])
  b.foe('flyer', 28, 9, YAW_PX, [28, 8, 36, 12], [L(3), L(3) + 3])
  // #168: no mortar here any more (players died to its shells and the hammers
  // at once); the golem holds the south walk instead.
  b.foe('ground', 31, 12, YAW_PX, [29, 12, 35, 12], undefined, 'golem')
  b.corridor(27, 10, -1, 0, 2, L(3))

  // ── 7 The big drop ────────────────────────────────────────────────────────
  // A shaft: the entry ledge (9), a ledge a storey down (6), the bottom
  // ledge (3). Off the middle ledge, one cell of shaft away at the same
  // height, the side ledge with the borrowed weapon: a dash leap there and
  // back, and a long fall if it goes wrong.
  b.addRoom(19, 8, 7, 8, 'combat', 'drop', L(3))
  b.pits(19, 8, 25, 15)
  floor(24, 9, 25, 11, L(3))
  floor(22, 10, 23, 12, L(2))
  floor(21, 8, 22, 8, L(2))
  floor(19, 11, 21, 14, L(1))
  b.link([22, 10], [22, 8], 'leap')
  b.link([22, 8], [22, 10], 'leap')
  // #218: bolts, no longer a second borrowed weapon: the roof's capsule is the
  // level's one, and nobody had spent its charges by the time they got here.
  b.rewards.push({ x: cellCenter(21), z: cellCenter(8), y: L(2), room: 6, kind: 'bolts' })
  b.checkpoint(25, 10, YAW_NX, [[24, 9], [25, 9], [24, 10], [25, 10], [24, 11], [25, 11]])
  b.checkpoint(20, 12, YAW_NX, [[19, 11], [20, 11], [21, 11], [19, 12], [20, 12], [21, 12], [20, 13], [21, 13], [20, 14], [21, 14]])
  b.chest(19, 14, YAW_NX)
  b.foe('flyer', 23, 11, YAW_NX, [19, 8, 25, 15], [L(1), L(3)])
  b.foe('turret', 19, 11, YAW_PX, [19, 11, 19, 11])
  b.foe('ground', 20, 13, YAW_PX, [19, 11, 21, 14])
  b.corridor(18, 13, -1, 0, 2, L(1))

  // ── 8 Slag lift ───────────────────────────────────────────────────────────
  // The ledge (3) is ringed by slag; the lift waits up at it and rides down
  // to the floor (0) once stood on. The floor is the last checkpoint, before
  // the boss shutter; a colour puzzle on its walls hides an alcove.
  b.addRoom(10, 11, 7, 6, 'combat', 'lift', L(0))
  b.pitKind(7, 'lava')
  floor(15, 11, 16, 13, L(1))
  b.pits(14, 11, 14, 16)
  b.pits(15, 14, 16, 16)
  b.lifts.push({
    kind: 'v', hw: 1.46, hd: 1.46, ax: cellCenter(14), ay: L(1), az: cellCenter(12), bx: cellCenter(14), by: L(0), bz: cellCenter(12),
    travel: 1.9, wait: 1.6, phase: 0, room: 7
  })
  b.checkpoint(16, 13, YAW_NX, [[15, 11], [16, 11], [15, 12], [16, 12], [15, 13], [16, 13]])
  b.rewards.push({ x: cellCenter(10), z: cellCenter(11), y: L(0), room: 7, kind: 'hp' })
  b.foe('ground', 11, 12, YAW_PX, [10, 11, 13, 16])
  b.foe('ground', 12, 16, YAW_NZ, [10, 13, 13, 16])
  // The key colour's buttons ON, the rest OFF: buttons on the north and west
  // walls of the floor, the alcove south of it.
  const key = Math.floor(rng() * 3)
  b.secret(7, 'color', [11, 17, 12, 18], { i: 11, j: 17, axis: 'z' },
    [[10, 12, 'w', 0], [11, 11, 'n', 1], [12, 11, 'n', 2], [13, 11, 'n', 1], [10, 15, 'w', 2]], [], 'tank', key)
  b.checkpoint(11, 14, YAW_NX, [[10, 13], [11, 13], [12, 13], [13, 13], [10, 14], [11, 14], [12, 14], [13, 14], [10, 15], [11, 15], [12, 15], [13, 15]])
  b.corridor(9, 14, -1, 0, 2, L(0), true)

  // ── Arena ─────────────────────────────────────────────────────────────────
  b.addRoom(1, 11, 7, 7, 'boss', 'arena', L(0))
  // The Blaze Master's arena burns too (Flux only — the boss is its own
  // fire): a wall jet on each side and two floor columns, out of step.
  {
    const room = b.rooms.length - 1
    const fire = (i: number, j: number, dx: number, dz: number, y: number, ph: number): void => {
      b.vents.push({ i, j, dx, dz, y, period: 6, phase: ph, on: VENT_ON, room, kind: 'fire' })
    }
    fire(1, 13, 1, 0, L(0) + VENT_MOUTH, 0)
    fire(7, 15, -1, 0, L(0) + VENT_MOUTH, 3)
    fire(3, 16, 0, 0, L(0), 1.5)
    fire(5, 12, 0, 0, L(0), 4.5)
  }

  // The big drop's bottom ledge runs on to the shaft's south wall: the
  // challenge room's door (below) opens off it, level with the ledge, over
  // the void like the stack.
  floor(19, 15, 21, 15, L(1))

  // ── The lorry ride, laid in front (#212) ──────────────────────────────────
  // The stack above is built on a grid of its own; the ride is built on the
  // stage's, over it, and the stack laid under it. The ride's last door opens
  // onto the roof (the stack's first room).
  const p = new Builder(GRID_W, GRID_H + LEAD_ROWS)
  lorryRide(p, mulberry32(seed ^ 0x10771))
  p.corridor(4, LEAD_ROWS, 0, 1, 2, L(7))
  p.absorb(b, LEAD_ROWS)

  // The beam-in room: beside the depot, the pad out of the machines' sight.
  p.beamRoom(41, 8, 4, 3, 42, 7, 0, -1, 1)
  // Start: in the beam-in room, facing its door.
  const start = { x: (41 + 2) * CELL, z: cellCenter(9), yaw: YAW_NZ }
  // The weapon lesson room behind the boss, where the grid has room for it.
  p.exitRoom()
  // The challenge room (`sim/challenge.ts`): off the big drop's bottom
  // ledge; the challenge door in the shaft's south wall faces Flux as he
  // lands, the way on (west, to the lift) never passes it.
  p.challengeRoom(6 + RIDE_ROOMS, { mouth: { i: 20, j: 15 + LEAD_ROWS, di: 0, dj: 1 } })
  // The wall climbs (`world/climbFeature.ts`), last: nothing above moves. The
  // plan's second (#218): a tower in the Furnace floor (the elite Guardroid's
  // room, the stack's fifth) with a silver chest on its ledge.
  placeClimbs(p, 'blaze', seed, { 1: RIDE_ROOMS + 4 })
  const map = finish(p, start, seed)
  return rng() < 0.5 ? mirrorX(map) : map
}
