import { behindCurve, ROUND_WALL } from '../roundRoom'
import { WALL_BELT_OFF, runCells } from '../wallBelts'
import {
  CELL, Cell, Ramp, cellCenter, type MapData, type Room, type RoomRole, type Door, type Terrain, type SectionKind,
  type Ladder, type Lift, type Crusher, type RollerLane, type Checkpoint, type RewardSpot, type FoePost,
  type ChestSpot, type SecretSpec, type PitKind, type WindZone, type GunSpec, type RailSpec, type WaveSpec, type VentSpec, type NavLink,
  type IcePillar, type SlideBlock, type IcicleSpec, type CrumbleSpec, type DrawbridgeSpec, type MagnetRail, type WaterZone, type FlySwitch, type NeonBridge, type NeonSwitch, type LeverSpec, type BeltHall, type BlackoutSpec, type ChestLoot,
  type Pillar, type ClimbSpot, type CameoSpec, type WallBelt, type ForgeSpec, challengeSpot, challengeCover, CHALLENGE_PILLAR_R
} from '../levelGen'

/**
 * ─── Building a terrain map by hand ──────────────────────────────────────────
 *
 * The toolkit the climb (`world/climbGen.ts`) and the platform stages
 * (`world/stages/*.ts`) are authored with: a grid of cells, rooms laid in
 * order with a corridor and a door between each two, floor heights, stairs,
 * pits, and the list of moving parts and spots each section adds. `finish`
 * turns it into a `MapData` with its `terrain`; `mirrorX` flips a finished
 * map left-right (a seed's "other hand").
 *
 * Rooms are chained: each new room's parent is the one before it, and a
 * corridor always leads out of the last room into the next one added. The
 * arena (section 'arena', role 'boss') is the last room, entered through the
 * boss corridor, with its floor at y = 0 so the boss needs no heights.
 */

/** Walls rise this far above a room's highest floor (m). */
const WALL_OVER = 5
/** Pits are drawn this deep under the floor they are cut into (m). */
const PIT_DEPTH = 8
/** The arena keeps the labyrinth's wall height: the boss drops in over it. */
const ARENA_WALL = 4.2
/** A wall button's face and the hint panel stand this far off their wall (m),
 *  and this high over the floor. */
const BUTTON_OFF = 0.06
export const BUTTON_Y = 1.6
const PANEL_Y = 1.5
/** A pool's basin under its rim (m; `Builder.pool`): with its half-way
 *  ledge, two steps of STEP_UP or less — and under the 0.9 m drop that
 *  earns a ledge's hazard stripes (`climbMesh`): its coping is its lip. */
export const POOL_DEEP = 0.85
/** A pool's still surface stands this far under its rim (m). */
export const POOL_FREEBOARD = 0.15

/** Facing yaw (the game's convention: forward = (−sin, −cos)) toward +X etc.
 *  For a chest or a wall spot: the wall it backs onto. */
export const YAW_PX = -Math.PI / 2
export const YAW_NX = Math.PI / 2
export const YAW_PZ = Math.PI
export const YAW_NZ = 0

/** A wall side of a cell: n = −Z, s = +Z, e = +X, w = −X. */
export type WallSide = 'n' | 's' | 'e' | 'w'
const SIDE: Record<WallSide, [number, number]> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }

export class Builder {
  readonly W: number
  readonly H: number
  cell: Uint8Array
  room: Int16Array
  floor: Float32Array
  ramp: Uint8Array
  rise: Float32Array
  pit: Uint8Array
  /** Created by the first `ice` call (absent from the terrain otherwise). */
  iceMask: Uint8Array | null = null
  /** The slide puzzle (`slide`): its plates, blocks, way in and way out. */
  slideMask: Uint8Array | null = null
  slideBlocks: SlideBlock[] = []
  slideFoot: [number, number] | null = null
  slideGoal: [number, number] | null = null
  /** Halls of conveyor belts and their cells (`beltHall`). */
  belts: BeltHall[] = []
  /** The hanging ore trail's rooms and the arena's forge (#254). */
  trail: number[] = []
  forge: ForgeSpec | null = null
  /** Pits less deep than PIT_DEPTH, by room (m). */
  shallow: Record<number, number> = {}
  /** Conveyors along the walls (`wallBelt`). */
  wallBelts: WallBelt[] = []
  beltMask: Uint8Array | null = null
  /** Rooms of a way round (`Terrain.detours`). */
  detours: number[] = []
  rooms: Room[] = []
  doors: Door[] = []
  sections: SectionKind[] = []
  ladders: Ladder[] = []
  lifts: Lift[] = []
  crushers: Crusher[] = []
  lanes: RollerLane[] = []
  checkpoints: Checkpoint[] = []
  rewards: RewardSpot[] = []
  foes: FoePost[] = []
  chests: ChestSpot[] = []
  secrets: SecretSpec[] = []
  /** Per room; only rooms given a kind other than 'void' need an entry. */
  pitKinds: Array<PitKind | undefined> = []
  wind: WindZone[] = []
  guns: GunSpec[] = []
  magnets: MagnetRail[] = []
  water: WaterZone[] = []
  neon: NeonBridge[] = []
  /** The stage's blackout clock (`Terrain.blackout`), if it has one. */
  blackout: BlackoutSpec | null = null
  /** The final boss's stage rooms (`Terrain.bossStages`). */
  bossStages: number[] = []
  neonSwitches: NeonSwitch[] = []
  flySwitches: FlySwitch[] = []
  /** Levers that stop a room's crushers (`Terrain.levers`). */
  levers: LeverSpec[] = []
  /** Rooms with a row of cranes over them (`Terrain.craneRooms`). */
  craneRooms: number[] = []
  /** Blue Rotor Drones held in the air, harmless (`Terrain.dummyDrones`). */
  dummyDrones: Array<{ x: number; y: number; z: number; room: number }> = []
  /** A Core Master caught at its machine (`Terrain.cameo`, #225/#226). */
  cameo: CameoSpec | null = null
  /** Rooms whose way out stays shut until their machines are down. */
  guards: number[] = []
  bossGuard: Terrain['bossGuard']
  rails: RailSpec[] = []
  waves: WaveSpec[] = []
  vents: VentSpec[] = []
  icePillars: IcePillar[] = []
  icicles: IcicleSpec[] = []
  crumbles: CrumbleSpec[] = []
  drawbridges: DrawbridgeSpec[] = []
  /** Wall climbs (`world/climbFeature.ts`, placed last). */
  climbs: ClimbSpot[] = []
  /** The beam-in room and its door, if the stage has one (`beamRoom`). */
  beam: { room: number; door: number } | null = null
  /** The room behind the boss, if the stage has one (`exitRoom`). */
  exit: MapData['exit'] | null = null
  /** The optional mini-boss room, if the map has one (`challengeRoom`). */
  challenge: MapData['challenge'] | null = null
  /** Crates on cells of their own (`MapData.sideCrates`). */
  sideCrates: NonNullable<MapData['sideCrates']> = []
  /** Rooms with a round wall (`roundRoom`). */
  round: NonNullable<MapData['round']> = []
  /** The sky shoot over a room, if the stage has one (#178). */
  skyShoot: MapData['skyShoot'] | null = null
  /** Round cover posts standing on the floor (`MapData.pillars`; `coverPillar`). */
  pillars: Pillar[] = []
  links: NavLink[] = []

  constructor(W: number, H: number) {
    this.W = W
    this.H = H
    this.cell = new Uint8Array(W * H)
    this.room = new Int16Array(W * H).fill(-1)
    this.floor = new Float32Array(W * H)
    this.ramp = new Uint8Array(W * H)
    this.rise = new Float32Array(W * H)
    this.pit = new Uint8Array(W * H)
  }

  k(i: number, j: number): number { return j * this.W + i }

  addRoom(x0: number, z0: number, w: number, h: number, role: RoomRole, kind: SectionKind, y: number): Room {
    const parent = this.rooms.length - 1
    const r: Room = {
      id: this.rooms.length, x0, z0, w, h, depth: this.rooms.length, parent, children: [], role, door: -1,
      spots: [], wallSpots: []
    }
    if (parent >= 0) this.rooms[parent]!.children.push(r.id)
    this.rooms.push(r)
    this.sections.push(kind)
    for (let j = z0; j < z0 + h; j++) {
      for (let i = x0; i < x0 + w; i++) {
        const k = this.k(i, j)
        this.cell[k] = Cell.Room
        this.room[k] = r.id
        this.floor[k] = y
      }
    }
    return r
  }

  /** Floor height over a rectangle of cells (inclusive). */
  level(i0: number, j0: number, i1: number, j1: number, y: number): void {
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.floor[this.k(i, j)] = y
  }

  pits(i0: number, j0: number, i1: number, j1: number): void {
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.pit[this.k(i, j)] = 1
  }

  /** What the pits of `room` hold (spikes and lava cost twice a plain fall). */
  /**
   * The beam-in room: a small quiet room off the stage's first room where
   * Flux lands (no machine in sight of the pad), joined to room `to` by a
   * corridor of `n` cells from (ci, cj) along (di, dj) — its door in the last
   * cell. Added after the arena so no stage's room numbers move; it is a room
   * of its own, not on the chain (no parent). Room `to` stops being the start.
   */
  beamRoom(x0: number, z0: number, w: number, h: number, ci: number, cj: number, di: number, dj: number, n: number, to = 0): void {
    // Level with the room it opens into, at the cell past the door.
    const y = this.floor[this.k(ci + di * n, cj + dj * n)]!
    const id = this.rooms.length
    const r: Room = { id, x0, z0, w, h, depth: 0, parent: -1, children: [], role: 'start', door: -1, spots: [], wallSpots: [] }
    this.rooms.push(r)
    this.sections.push('hall')
    for (let j = z0; j < z0 + h; j++) {
      for (let i = x0; i < x0 + w; i++) {
        const k = this.k(i, j)
        this.cell[k] = Cell.Room
        this.room[k] = id
        this.floor[k] = y
      }
    }
    for (let s = 0; s < n; s++) {
      const k = this.k(ci + di * s, cj + dj * s)
      this.cell[k] = Cell.Corridor
      this.floor[k] = y
    }
    const door = this.doors.length
    this.doors.push({
      id: door, i: ci + di * (n - 1), j: cj + dj * (n - 1), axis: di !== 0 ? 'x' : 'z',
      dir: (di !== 0 ? di : dj) as 1 | -1, from: id, to, boss: false
    })
    this.rooms[to]!.role = 'combat'
    this.beam = { room: id, door }
    // A checkpoint on the pad's floor: a fall anywhere near comes back here.
    const cells: Array<[number, number]> = []
    for (let j = z0; j < z0 + h; j++) for (let i = x0; i < x0 + w; i++) cells.push([i, j])
    // First on the route: the checkpoints run in route order.
    this.checkpoints.unshift({
      x: (x0 + w / 2) * CELL, z: (z0 + h / 2) * CELL, y, yaw: Math.atan2(-di, -dj), room: id,
      cells: cells.map(([a, b]) => this.k(a, b))
    })
  }

  /**
   * The weapon lesson room behind the boss (#278, the copied-weapon lesson):
   * a quiet room off the arena, through a door that opens once the boss is
   * down, with the beam pedestal at its far end. Placed by itself in free
   * grid beside the arena (the side away from the boss corridor first, a
   * cell of void kept round it); a stage with no room for one keeps the
   * old way (the next stage's beam-in room teaches). Call it last, after
   * `beamRoom`: it is a room of its own, not on the chain.
   */
  exitRoom(side?: readonly [number, number]): boolean {
    const arena = [...this.rooms].reverse().find(r => this.sections[r.id] === 'arena')
    if (!arena) return false
    const voidAt = (i: number, j: number) => i >= 1 && j >= 1 && i < this.W - 1 && j < this.H - 1 && this.cell[this.k(i, j)] === Cell.Void
    const inDoor = this.doors.find(d => d.to === arena.id)
    // Sides: away from the door in first.
    const sides: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    if (inDoor) {
      const back: [number, number] = inDoor.axis === 'x' ? [inDoor.dir, 0] : [0, inDoor.dir]
      sides.sort((a, b) => (b[0] === back[0] && b[1] === back[1] ? 1 : 0) - (a[0] === back[0] && a[1] === back[1] ? 1 : 0))
    }
    // (`side`: the stage says which wall, where another room is still to come.)
    if (side) sides.splice(0, sides.length, [side[0], side[1]])
    const N = 2
    for (const [w, h] of [[6, 6], [6, 5], [5, 5], [5, 4], [4, 4]] as const) {
      for (const [di, dj] of sides) {
        // Corridor cells run out of the arena's wall on this side, from each
        // arena cell along it (middle first).
        const along = di !== 0 ? arena.h : arena.w
        const order = Array.from({ length: along }, (_, k) => k).sort((a, b) => Math.abs(a - (along - 1) / 2) - Math.abs(b - (along - 1) / 2))
        for (const o of order) {
          const ci = di > 0 ? arena.x0 + arena.w : di < 0 ? arena.x0 - 1 : arena.x0 + o
          const cj = dj > 0 ? arena.z0 + arena.h : dj < 0 ? arena.z0 - 1 : arena.z0 + o
          // The room past the corridor, centred on it across.
          const ex = ci + di * N
          const ez = cj + dj * N
          const x0 = di > 0 ? ex : di < 0 ? ex - w + 1 : ex - Math.floor(w / 2)
          const z0 = dj > 0 ? ez : dj < 0 ? ez - h + 1 : ez - Math.floor(h / 2)
          let free = true
          for (let j = z0 - 1; j <= z0 + h && free; j++) for (let i = x0 - 1; i <= x0 + w && free; i++) free = voidAt(i, j)
          for (let s = 0; s < N && free; s++) {
            const i = ci + di * s
            const j = cj + dj * s
            // The corridor and the void on both sides of it.
            free = voidAt(i, j) && voidAt(i + dj, j + di) && voidAt(i - dj, j - di)
          }
          if (!free) continue
          this.carveExit(arena.id, x0, z0, w, h, ci, cj, di, dj, N)
          return true
        }
      }
    }
    return false
  }

  private carveExit(arena: number, x0: number, z0: number, w: number, h: number, ci: number, cj: number, di: number, dj: number, n: number): void {
    const y = 0
    const id = this.rooms.length
    const r: Room = { id, x0, z0, w, h, depth: 0, parent: -1, children: [], role: 'start', door: -1, spots: [], wallSpots: [] }
    this.rooms.push(r)
    this.sections.push('hall')
    for (let j = z0; j < z0 + h; j++) {
      for (let i = x0; i < x0 + w; i++) {
        const k = this.k(i, j)
        this.cell[k] = Cell.Room
        this.room[k] = id
        this.floor[k] = y
      }
    }
    for (let s = 0; s < n; s++) {
      const k = this.k(ci + di * s, cj + dj * s)
      this.cell[k] = Cell.Corridor
      this.floor[k] = y
    }
    const door = this.doors.length
    this.doors.push({
      id: door, i: ci + di * (n - 1), j: cj + dj * (n - 1), axis: di !== 0 ? 'x' : 'z',
      dir: (di !== 0 ? di : dj) as 1 | -1, from: arena, to: id, boss: false
    })
    // The pedestal: the far end of the room, in line with the door.
    const pi = di > 0 ? x0 + w - 2 : di < 0 ? x0 + 1 : ci
    const pj = dj > 0 ? z0 + h - 2 : dj < 0 ? z0 + 1 : cj
    this.exit = { room: id, door, pad: [pi, pj] }
    // Its own checkpoint, facing the pedestal: a fall in it comes back here.
    const cells: number[] = []
    for (let j = z0; j < z0 + h; j++) for (let i = x0; i < x0 + w; i++) cells.push(this.k(i, j))
    this.checkpoints.push({ x: (x0 + w / 2) * CELL, z: (z0 + h / 2) * CELL, y, yaw: Math.atan2(-di, -dj), room: id, cells })
  }

  /**
   * An optional challenge room (a mini-boss behind the challenge door,
   * `sim/challenge.ts`) off room `from`: a room of its own, not on the chain
   * (like `exitRoom`), at the end of an `n`-cell corridor out of `from`'s
   * wall, with a cell of void kept round it. Level with the floor of the
   * cell it opens off, which must be plain floor (no pit, no stair).
   *
   * `mouth` pins the corridor: it leaves `from` past cell (i, j) along
   * (di, dj); else every wall of `from` is tried, middle first. Sizes are
   * tried biggest first (`sizes`). Call it after the arena (and after
   * `beamRoom` / `exitRoom`): no room number on the route moves. Returns the
   * room's id, or -1 when nothing fits (the map simply has none). `shift`
   * slides the room along the wall it hangs off (cells; default centred on
   * the corridor), where a neighbour crowds one side. Every room gets one
   * cover pillar (`challengeCover`, #253) unless `cover` is false: the
   * caller stands its own.
   */
  challengeRoom(
    from: number,
    opts: { mouth?: { i: number; j: number; di: number; dj: number }; n?: number; sizes?: ReadonlyArray<readonly [number, number]>; shift?: number; cover?: boolean } = {}
  ): number {
    const host = this.rooms[from]
    if (!host || this.challenge) return -1
    const N = opts.n ?? 2
    const voidAt = (i: number, j: number) => i >= 1 && j >= 1 && i < this.W - 1 && j < this.H - 1 && this.cell[this.k(i, j)] === Cell.Void
    // Every mouth: a cell of `from` on its edge and the step out of it.
    const mouths: Array<{ i: number; j: number; di: number; dj: number }> = []
    if (opts.mouth) mouths.push(opts.mouth)
    else {
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const along = di !== 0 ? host.h : host.w
        const order = Array.from({ length: Math.max(0, along - 2) }, (_, k) => k + 1)
          .sort((a, b) => Math.abs(a - (along - 1) / 2) - Math.abs(b - (along - 1) / 2))
        for (const o of order) {
          const i = di > 0 ? host.x0 + host.w - 1 : di < 0 ? host.x0 : host.x0 + o
          const j = dj > 0 ? host.z0 + host.h - 1 : dj < 0 ? host.z0 : host.z0 + o
          mouths.push({ i, j, di, dj })
        }
      }
    }
    for (const [w, h] of opts.sizes ?? [[6, 6], [6, 5], [5, 6], [5, 5], [5, 4], [4, 5], [4, 4]]) {
      for (const m of mouths) {
        const mk = this.k(m.i, m.j)
        if (this.room[mk] !== from || this.pit[mk] || this.ramp[mk]) continue
        const ci = m.i + m.di
        const cj = m.j + m.dj
        const ex = ci + m.di * N
        const ez = cj + m.dj * N
        const sh = opts.shift ?? 0
        const x0 = m.di > 0 ? ex : m.di < 0 ? ex - w + 1 : ex - Math.floor(w / 2) + sh
        const z0 = m.dj > 0 ? ez : m.dj < 0 ? ez - h + 1 : ez - Math.floor(h / 2) + sh
        let free = true
        for (let j = z0 - 1; j <= z0 + h && free; j++) for (let i = x0 - 1; i <= x0 + w && free; i++) free = voidAt(i, j)
        for (let s = 0; s < N && free; s++) {
          const i = ci + m.di * s
          const j = cj + m.dj * s
          free = voidAt(i, j) && voidAt(i + m.dj, j + m.di) && voidAt(i - m.dj, j - m.di)
        }
        if (!free) continue
        return this.carveChallenge(from, this.floor[mk]!, x0, z0, w, h, ci, cj, m.di, m.dj, N, opts.cover ?? true)
      }
    }
    return -1
  }

  private carveChallenge(from: number, y: number, x0: number, z0: number, w: number, h: number, ci: number, cj: number, di: number, dj: number, n: number, cover: boolean): number {
    const id = this.rooms.length
    const r: Room = { id, x0, z0, w, h, depth: 0, parent: -1, children: [], role: 'challenge', door: -1, spots: [], wallSpots: [] }
    this.rooms.push(r)
    this.sections.push('hall')
    for (let j = z0; j < z0 + h; j++) {
      for (let i = x0; i < x0 + w; i++) {
        const k = this.k(i, j)
        this.cell[k] = Cell.Room
        this.room[k] = id
        this.floor[k] = y
      }
    }
    for (let s = 0; s < n; s++) {
      const k = this.k(ci + di * s, cj + dj * s)
      this.cell[k] = Cell.Corridor
      this.floor[k] = y
    }
    const door = this.doors.length
    this.doors.push({
      id: door, i: ci + di * (n - 1), j: cj + dj * (n - 1), axis: di !== 0 ? 'x' : 'z',
      dir: (di !== 0 ? di : dj) as 1 | -1, from, to: id, boss: false, challenge: true
    })
    const at = challengeSpot(x0, z0, w, h, di, dj)
    this.challenge = { room: id, door, at }
    if (cover) this.coverPillar(...challengeCover(x0, z0, w, h, at, ci, cj, di, dj), CHALLENGE_PILLAR_R)
    return id
  }

  /**
   * A room of its own, off the chain (no parent, like the challenge room): `w` × `h`
   * cells from (x0, z0) at floor `y`. Doors and corridors to it are the caller's.
   */
  sideRoom(x0: number, z0: number, w: number, h: number, kind: SectionKind, y: number): number {
    const id = this.rooms.length
    const r: Room = { id, x0, z0, w, h, depth: 0, parent: -1, children: [], role: 'combat', door: -1, spots: [], wallSpots: [] }
    this.rooms.push(r)
    this.sections.push(kind)
    for (let j = z0; j < z0 + h; j++) {
      for (let i = x0; i < x0 + w; i++) {
        const k = this.k(i, j)
        this.cell[k] = Cell.Room
        this.room[k] = id
        this.floor[k] = y
      }
    }
    return id
  }

  /**
   * A platform to stand on in a room: cells (i0, j0)–(i1, j1) raised to `y`,
   * and its way up from foot cell (`way`), a ladder or (`kick`) a wall-kick
   * shaft. Off the route: no path or trail climbs it. The way's index.
   */
  platform(i0: number, j0: number, i1: number, j1: number, y: number, way: { i: number; j: number; di: number; dj: number; kick?: boolean }): number {
    const foot = this.floor[this.k(way.i, way.j)]!
    this.level(i0, j0, i1, j1, y)
    this.ladders.push({ i: way.i, j: way.j, di: way.di, dj: way.dj, y0: foot, y1: y, side: true, branch: true, ...(way.kick ? { kick: true } : {}) })
    return this.ladders.length - 1
  }

  /**
   * The last room gets a round wall (`world/roundRoom.ts`): two half circles as
   * wide as the room, its four corner cells left out. Rows run past its
   * width; `doorRows`: the rows its west and east doorways are on.
   */
  roundRoom(doorRows: { w: number; e: number }): void {
    const m = this.rooms[this.rooms.length - 1]!
    const r = m.w * CELL / 2
    const x = m.x0 * CELL + r
    const [i1, j1] = [m.x0 + m.w - 1, m.z0 + m.h - 1]
    for (const [i, j] of [[m.x0, m.z0], [i1, m.z0], [m.x0, j1], [i1, j1]] as const) {
      this.cell[this.k(i, j)] = Cell.Void
      this.room[this.k(i, j)] = -1
    }
    this.round.push({
      room: m.id, x, z0: m.z0 * CELL + r, z1: (j1 + 1) * CELL - r, r,
      doors: [{ x: x - r, z: cellCenter(doorRows.w) }, { x: x + r, z: cellCenter(doorRows.e) }]
    })
  }

  /** A round cover post in the middle of cell (i, j) (`MapData.pillars`):
   *  solid, a shot or a beam stops at it (`hasLineOfSight`), no path
   *  through its cell; the level mesh stands it on the cell's floor. */
  coverPillar(i: number, j: number, r = 0.7): void {
    this.pillars.push({ x: cellCenter(i), z: cellCenter(j), r })
  }

  /** A bridge of light (`sim/stages/neon.ts`) at top `y` over the w × d
   *  cells from (i, j), which become pit: solid only while lit. */
  bridge(i: number, j: number, y: number, w: number, d: number, o: Pick<NeonBridge, 'group' | 'period' | 'phase' | 'on' | 'pulse' | 'fly'>): void {
    this.pits(i, j, i + w - 1, j + d - 1)
    this.neon.push({ i, j, y, w, d, ...o, room: this.room[this.k(i, j)]! })
  }

  /** A flying switch (#244) over cells a and b, `up` m above the floor `y`; its
   *  number is what its bridges name (`NeonBridge.fly`). */
  flySwitch(a: [number, number], c: [number, number], y: number, up: [number, number], loop: number, room: number): number {
    this.flySwitches.push({ ax: cellCenter(a[0]), ay: y + up[0], az: cellCenter(a[1]), bx: cellCenter(c[0]), by: y + up[1], bz: cellCenter(c[1]), loop, room })
    return this.flySwitches.length - 1
  }

  /** A crumbling slab (`sim/stages/crumble.ts`) at top `y` over the w × d
   *  cells from (i, j), which become pit: it holds once, then drops. */
  crumble(i: number, j: number, y: number, w = 1, d = 1): void {
    this.pits(i, j, i + w - 1, j + d - 1)
    this.crumbles.push({ i, j, y, w, d })
  }

  /**
   * A drawbridge (#215): `n` cells of pit from (i, j) along (di, dj) that a
   * deck slides out over (its top `y`), once its room's key machine falls
   * (`Enemy.opensBridge`), or with `clear` once the whole room is down.
   */
  drawbridge(i: number, j: number, di: number, dj: number, n: number, y: number, opts: { clear?: boolean } = {}): void {
    this.pits(i, j, i + di * (n - 1), j + dj * (n - 1))
    this.drawbridges.push({
      i, j, di, dj, n, y, room: this.room[this.k(i - di, j - dj)]!,
      ...(opts.clear ? { clear: true } : {})
    })
  }

  pitKind(room: number, kind: PitKind): void {
    while (this.pitKinds.length <= room) this.pitKinds.push(undefined)
    this.pitKinds[room] = kind
  }

  /** Ice over a rectangle of cells (inclusive). */
  ice(i0: number, j0: number, i1: number, j1: number): void {
    if (!this.iceMask) this.iceMask = new Uint8Array(this.W * this.H)
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.iceMask[this.k(i, j)] = 1
  }

  /** Slide plates over a rectangle of cells (inclusive): `sim/stages/slideIce.ts`. */
  slide(i0: number, j0: number, i1: number, j1: number): void {
    if (!this.slideMask) this.slideMask = new Uint8Array(this.W * this.H)
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.slideMask[this.k(i, j)] = 1
  }

  /** The last room's conveyor belts (`BeltHall`; `sim/stages/belts.ts`). */
  beltHall(ring: BeltHall['ring'], lanes: BeltHall['lanes'], loop?: BeltHall['loop']): void {
    const m = this.beltMask ??= new Uint8Array(this.W * this.H)
    const put = (i0: number, j0: number, i1: number, j1: number): void => {
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) m[this.k(i, j)] = 1
    }
    for (const l of lanes) put(l.i0, l.j0, l.i1, l.j1)
    for (const r of loop ? [ring, loop] : [ring]) {
      put(r.i0, r.j0, r.i1, r.j0)
      put(r.i0, r.j1, r.i1, r.j1)
      put(r.i0, r.j0, r.i0, r.j1)
      put(r.i1, r.j0, r.i1, r.j1)
    }
    this.belts.push({ room: this.rooms.length - 1, ring, lanes, loop })
  }

  /**
   * A conveyor along the walls (#259): per room the cells it runs over, from
   * where its loads come in to where they go out. `wall`: the way to the wall
   * it runs along. `out`: the last run ends in its room, its loads leaving
   * through that wall.
   */
  wallBelt(y: number, wall: [number, number], runs: ReadonlyArray<{ room: number; from: [number, number]; to: [number, number] }>, out = false): void {
    const line = (c: number, w: number): number => (w < 0 ? c * CELL + WALL_BELT_OFF : (c + 1) * CELL - WALL_BELT_OFF)
    this.wallBelts.push({
      y, wall, ...(out ? { out } : {}),
      runs: runs.map(({ room, from: [i0, j0], to: [i1, j1] }) => {
        const [di, dj] = [Math.sign(i1 - i0), Math.sign(j1 - j0)]
        return {
          room,
          x0: di ? (di > 0 ? i0 : i0 + 1) * CELL : line(i0, wall[0]), x1: di ? (di > 0 ? i1 + 1 : i1) * CELL : line(i1, wall[0]),
          z0: dj ? (dj > 0 ? j0 : j0 + 1) * CELL : line(j0, wall[1]), z1: dj ? (dj > 0 ? j1 + 1 : j1) * CELL : line(j1, wall[1])
        }
      })
    })
  }

  stair(i: number, j: number, dir: Ramp, lo: number, rise: number): void {
    const k = this.k(i, j)
    this.ramp[k] = dir
    this.floor[k] = lo
    this.rise[k] = rise
  }

  /**
   * A pool let into the floor (the Tidewater Locks' water, `sim/stages/
   * water.ts`): cells (i0, j0)–(i1, j1) sunk `deep` m under the `rim`
   * around them. With an `exit` side its last row or column is a step
   * ledge half-way up, so the way out is two steps of no more than STEP_UP
   * (`world/nav.ts`) — there is no jump, an edge is the only one. Returns
   * the still surface: POOL_FREEBOARD under the rim, never level with a
   * floor, so the water reads as filling a basin and never stands on one.
   */
  pool(i0: number, j0: number, i1: number, j1: number, rim: number, exit: WallSide | null, deep = POOL_DEEP): number {
    this.level(i0, j0, i1, j1, rim - deep)
    if (exit === 'e') this.level(i1, j0, i1, j1, rim - deep / 2)
    else if (exit === 'w') this.level(i0, j0, i0, j1, rim - deep / 2)
    else if (exit === 's') this.level(i0, j1, i1, j1, rim - deep / 2)
    else if (exit === 'n') this.level(i0, j0, i1, j0, rim - deep / 2)
    return rim - POOL_FREEBOARD
  }

  /** A straight corridor out of the last room: `n` cells from (i, j) along
   *  (di, dj); the door stands in its last cell, facing the next room. */
  corridor(i: number, j: number, di: number, dj: number, n: number, y: number, boss = false): void {
    for (let s = 0; s < n; s++) {
      const k = this.k(i + di * s, j + dj * s)
      this.cell[k] = Cell.Corridor
      this.floor[k] = y
    }
    const from = this.rooms.length - 1
    this.doors.push({
      id: this.doors.length, i: i + di * (n - 1), j: j + dj * (n - 1), axis: di !== 0 ? 'x' : 'z',
      dir: (di !== 0 ? di : dj) as 1 | -1, from, to: from + 1, boss
    })
  }

  checkpoint(i: number, j: number, yaw: number, cells: Array<[number, number]>): void {
    const r = this.room[this.k(i, j)]!
    this.checkpoints.push({
      x: cellCenter(i), z: cellCenter(j), y: this.floor[this.k(i, j)]!, yaw, room: r,
      cells: cells.map(([a, b]) => this.k(a, b))
    })
  }

  /** A machine's post, leashed to a rectangle of cells (inclusive). */
  foe(role: FoePost['role'], i: number, j: number, yaw: number, box: [number, number, number, number], fly?: [number, number], kind?: FoePost['kind'], echo?: string, elite?: boolean, more?: Pick<FoePost, 'champion' | 'drop' | 'returnMul' | 'hpMul' | 'dmgMul' | 'perch'>): void {
    const [i0, j0, i1, j1] = box
    const pad = 0.75
    this.foes.push({
      role, x: cellCenter(i), z: cellCenter(j), y: this.floor[this.k(i, j)]! + (more?.perch ?? 0), yaw, room: this.room[this.k(i, j)]!,
      leash: [i0 * CELL + pad, j0 * CELL + pad, (i1 + 1) * CELL - pad, (j1 + 1) * CELL - pad], fly,
      ...(kind ? { kind } : {}),
      ...(echo ? { echo } : {}),
      ...(elite ? { elite } : {}),
      ...(more?.champion ? { champion: true } : {}),
      ...(more?.perch ? { perch: more.perch } : {}),
      ...(more?.drop ? { drop: more.drop } : {}),
      ...(more?.returnMul !== undefined ? { returnMul: more.returnMul } : {}),
      ...(more?.hpMul !== undefined ? { hpMul: more.hpMul } : {}),
      ...(more?.dmgMul !== undefined ? { dmgMul: more.dmgMul } : {})
    })
  }

  /** A chest on cell (i, j)'s floor, backed onto the wall `yaw` faces (one
   *  of the YAW_ constants). Keep it off the walking line: it is solid. */
  chest(i: number, j: number, yaw: number, loot?: ChestLoot): void {
    const k = this.k(i, j)
    this.chests.push({ x: cellCenter(i), y: this.floor[k]!, z: cellCenter(j), yaw, room: this.room[k]!, ...(loot ? { loot } : {}) })
  }

  /** A one-way hop for the objective trail (see `NavLink`). */
  link(from: [number, number], to: [number, number], kind: NavLink['kind']): void {
    this.links.push({ from, to, kind })
  }

  /**
   * Append another builder's whole layout, built on a grid of its own (same
   * width, short enough to fit), `dj` rows down on this one. Its rooms take
   * the ids after this builder's own and its first room hangs off this
   * builder's last (join the two with a `corridor` first: it leads into
   * the next room added, which is that one). Its checkpoints come after this
   * builder's, so the route order holds.
   *
   * A stage built in two parts — a new opening laid in front of an old
   * layout — keeps the old part's code as it was (its numbers are its own);
   * only the lists such a layout uses are carried. Anything else on `o`
   * throws, so a part is never dropped silently.
   */
  absorb(o: Builder, dj: number): void {
    if (o.W !== this.W || o.H + dj > this.H || dj < 0) throw new Error(`[builder] absorb: a ${o.W}×${o.H} layout does not fit ${dj} rows down in ${this.W}×${this.H}`)
    const lonely: Array<[string, number]> = [
      ['ladders', o.ladders.length], ['wind', o.wind.length], ['magnets', o.magnets.length], ['water', o.water.length], ['neon', o.neon.length],
      ['neonSwitches', o.neonSwitches.length], ['flySwitches', o.flySwitches.length], ['levers', o.levers.length], ['rails', o.rails.length], ['waves', o.waves.length], ['icePillars', o.icePillars.length],
      ['icicles', o.icicles.length], ['climbs', o.climbs.length], ['bossStages', o.bossStages.length], ['iceMask', o.iceMask ? 1 : 0], ['slideMask', o.slideMask ? 1 : 0], ['belts', o.belts.length],
      ['beam', o.beam ? 1 : 0], ['exit', o.exit ? 1 : 0], ['challenge', o.challenge ? 1 : 0], ['blackout', o.blackout ? 1 : 0]
    ]
    for (const [name, n] of lonely) if (n) throw new Error(`[builder] absorb: ${name} is not carried over`)
    const W = this.W
    const base = this.rooms.length
    const dbase = this.doors.length
    const dz = dj * CELL
    const dk = dj * W
    for (let j = 0; j < o.H; j++) {
      for (let i = 0; i < W; i++) {
        const s = o.k(i, j)
        if (o.cell[s] === Cell.Void && !o.pit[s]) continue
        const d = this.k(i, j + dj)
        this.cell[d] = o.cell[s]!
        this.room[d] = o.room[s]! >= 0 ? o.room[s]! + base : -1
        this.floor[d] = o.floor[s]!
        this.ramp[d] = o.ramp[s]!
        this.rise[d] = o.rise[s]!
        this.pit[d] = o.pit[s]!
      }
    }
    const tail = this.rooms[base - 1]
    for (const r of o.rooms) {
      const parent = r.parent >= 0 ? r.parent + base : base - 1
      this.rooms.push({
        ...r, id: r.id + base, z0: r.z0 + dj, depth: r.depth + base, parent, children: r.children.map(c => c + base), door: -1, spots: [], wallSpots: []
      })
      if (r.parent < 0 && tail) tail.children.push(r.id + base)
    }
    for (const s of o.sections) this.sections.push(s)
    o.pitKinds.forEach((p, n) => { this.pitKinds[base + n] = p })
    for (const d of o.doors) this.doors.push({ ...d, id: d.id + dbase, j: d.j + dj, from: d.from + base, to: d.to + base })
    for (const l of o.lifts) this.lifts.push({ ...l, az: l.az + dz, bz: l.bz + dz, room: l.room + base })
    for (const c of o.crushers) this.crushers.push({ ...c, j: c.j + dj, room: c.room + base })
    for (const l of o.lanes) this.lanes.push({ ...l, z: l.z + dz, room: l.room + base })
    for (const c of o.checkpoints) this.checkpoints.push({ ...c, z: c.z + dz, room: c.room + base, cells: c.cells.map(k => k + dk) })
    for (const r of o.rewards) this.rewards.push({ ...r, z: r.z + dz, room: r.room + base })
    for (const f of o.foes) this.foes.push({ ...f, z: f.z + dz, room: f.room + base, leash: [f.leash[0], f.leash[1] + dz, f.leash[2], f.leash[3] + dz] })
    for (const c of o.chests) this.chests.push({ ...c, z: c.z + dz, room: c.room + base })
    for (const s of o.secrets) {
      this.secrets.push({
        ...s, room: s.room + base,
        buttons: s.buttons.map(b => ({ ...b, z: b.z + dz })),
        panel: { ...s.panel, z: s.panel.z + dz },
        door: { ...s.door, j: s.door.j + dj },
        cells: s.cells.map(k => k + dk),
        prizeAt: { ...s.prizeAt, z: s.prizeAt.z + dz },
        ...(s.emitter ? { emitter: { ...s.emitter, z: s.emitter.z + dz } } : {}),
        ...(s.mirrors ? { mirrors: s.mirrors.map(m => ({ ...m, z: m.z + dz })) } : {}),
        ...(s.tiles ? { tiles: s.tiles.map(p => ({ ...p, z: p.z + dz })) } : {})
      })
    }
    for (const v of o.vents) this.vents.push({ ...v, j: v.j + dj, room: v.room + base })
    for (const l of o.links) this.links.push({ ...l, from: [l.from[0], l.from[1] + dj], to: [l.to[0], l.to[1] + dj] })
    for (const c of o.crumbles) this.crumbles.push({ ...c, j: c.j + dj })
    for (const d of o.drawbridges) this.drawbridges.push({ ...d, j: d.j + dj, room: d.room + base })
    for (const p of o.pillars) this.pillars.push({ ...p, z: p.z + dz })
    for (const g of o.guards) this.guards.push(g + base)
    if (o.skyShoot) this.skyShoot = { ...o.skyShoot, room: o.skyShoot.room + base, z: o.skyShoot.z + dz }
  }

  /**
   * An optional secret alcove (see `SecretSpec`). `alcove` is a rectangle of
   * cells (inclusive), carved as cells of `room` at the room's floor beside
   * the door — void cells next to the room are the natural place for it —
   * and hidden until solved. `door` is the alcove cell whose face along
   * `axis` opens onto a room cell (the false wall). Each button sits on the
   * named wall side of its cell; `color` defaults to the button's index.
   * For `color` the target is derived from `key`; otherwise it is `target`
   * ('sequence': the button indices in order). `parts` holds a 'mirror'
   * puzzle's beam lamp (a wall side of a cell) and mirrors (cells, and how
   * each starts: `SecretSpec.mirrors`), a 'tiles' puzzle's plates (cells).
   */
  secret(
    room: number, kind: SecretSpec['kind'], alcove: [number, number, number, number], door: SecretSpec['door'],
    buttons: Array<[number, number, WallSide, number?]>, target: number[], prize: SecretSpec['prize'], key?: number,
    parts: { emitter?: [number, number, WallSide]; mirrors?: Array<[number, number, number]>; tiles?: Array<[number, number]> } = {}
  ): SecretSpec {
    const [i0, j0, i1, j1] = alcove
    const inAlcove = (i: number, j: number) => i >= i0 && i <= i1 && j >= j0 && j <= j1
    if (!inAlcove(door.i, door.j)) throw new Error(`[builder] secret door (${door.i},${door.j}) is not in its alcove`)
    // The room cell the false wall faces: along the axis, out of the alcove.
    let oi = -1
    let oj = -1
    for (const s of [-1, 1]) {
      const ni = door.i + (door.axis === 'x' ? s : 0)
      const nj = door.j + (door.axis === 'z' ? s : 0)
      if (!inAlcove(ni, nj) && this.room[this.k(ni, nj)] === room) { oi = ni; oj = nj }
    }
    if (oi < 0) throw new Error(`[builder] secret door (${door.i},${door.j}) faces no cell of room ${room}`)
    const y = this.floor[this.k(oi, oj)]!
    const cells: number[] = []
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const k = this.k(i, j)
        this.cell[k] = Cell.Room
        this.room[k] = room
        this.floor[k] = y
        this.pit[k] = 0
        this.ramp[k] = 0
        this.rise[k] = 0
        cells.push(k)
      }
    }
    const bs = buttons.map(([i, j, side, color], n) => {
      const [di, dj] = SIDE[side]
      const nx = di ? -di : 0
      const nz = dj ? -dj : 0
      return {
        x: cellCenter(i) + di * (CELL / 2 - BUTTON_OFF), y: this.floor[this.k(i, j)]! + BUTTON_Y,
        z: cellCenter(j) + dj * (CELL / 2 - BUTTON_OFF), nx, nz, color: color ?? n % 4
      }
    })
    // The panel: on the wall beside the false wall (the face next to it along
    // the same line, if that is a wall), in the MIDDLE of that face — nearer
    // the false wall, the post between the two faces stood in front of its
    // first lamp (#123) — else on the false wall itself, off its middle.
    const fx = door.axis === 'x' ? (door.i + oi + 1) / 2 * CELL : cellCenter(door.i)
    const fz = door.axis === 'z' ? (door.j + oj + 1) / 2 * CELL : cellCenter(door.j)
    const nx = door.axis === 'x' ? Math.sign(oi - door.i) : 0
    const nz = door.axis === 'z' ? Math.sign(oj - door.j) : 0
    const ax = door.axis === 'z' ? 1 : 0
    const az = door.axis === 'x' ? 1 : 0
    let along = 0.9
    for (const s of [1, -1]) {
      const wi = door.i + ax * s
      const wj = door.j + az * s
      const ri = oi + ax * s
      const rj = oj + az * s
      const open = this.cell[this.k(wi, wj)] !== Cell.Void && !inAlcove(wi, wj)
      if (!open && this.room[this.k(ri, rj)] === room) { along = s * CELL; break }
    }
    const panel = {
      x: fx + ax * along + nx * BUTTON_OFF, y: y + PANEL_Y, z: fz + az * along + nz * BUTTON_OFF, nx, nz
    }
    // The prize: in the alcove cell farthest from the door.
    let pi = door.i
    let pj = door.j
    let far = -1
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const d = Math.abs(i - door.i) + Math.abs(j - door.j)
        if (d > far) { far = d; pi = i; pj = j }
      }
    }
    // A puzzle must ask for something: a key colour no button has, or a
    // target the buttons start on, is no puzzle (the wall would never open,
    // or the first shot would un-solve it).
    if (kind === 'color' && !bs.some(b => b.color === key)) throw new Error(`[builder] secret in room ${room}: no button has the key colour ${key}`)
    if (kind === 'sequence') {
      if (new Set(bs.map(b => b.color)).size !== bs.length) throw new Error(`[builder] sequence secret in room ${room}: two buttons share a colour`)
      if (target.length < 2 || target.some(n => !bs[n])) throw new Error(`[builder] sequence secret in room ${room}: a bad order`)
    }
    // A mirror puzzle's target is the panel beside the false wall (never on
    // it: it sinks), so the beam runs along a line of cell centres to it.
    if (kind === 'mirror' && Math.abs(Math.abs(along) - CELL) > 1e-6) throw new Error(`[builder] mirror secret in room ${room}: no wall beside the false wall for the target`)
    const onFloor = (i: number, j: number, what: string): number => {
      const k = this.k(i, j)
      if (this.room[k] !== room || inAlcove(i, j) || this.pit[k] || this.ramp[k]) throw new Error(`[builder] secret in room ${room}: ${what} (${i},${j}) is not on its floor`)
      return this.floor[k]!
    }
    const extra: Pick<SecretSpec, 'emitter' | 'mirrors' | 'tiles'> = {}
    if (kind === 'mirror') {
      if (!parts.emitter || !parts.mirrors?.length) throw new Error(`[builder] mirror secret in room ${room}: a beam lamp and mirrors`)
      const [ei, ej, side] = parts.emitter
      const [di, dj] = SIDE[side]
      extra.emitter = {
        x: cellCenter(ei) + di * (CELL / 2 - BUTTON_OFF), y: onFloor(ei, ej, 'beam lamp') + PANEL_Y,
        z: cellCenter(ej) + dj * (CELL / 2 - BUTTON_OFF), nx: di ? -di : 0, nz: dj ? -dj : 0
      }
      extra.mirrors = parts.mirrors.map(([i, j, o]) => ({ x: cellCenter(i), y: onFloor(i, j, 'mirror') + PANEL_Y, z: cellCenter(j), o: o ? 1 : 0 }))
    }
    if (kind === 'tiles') {
      if ((parts.tiles?.length ?? 0) < 2) throw new Error(`[builder] tiles secret in room ${room}: no plates`)
      extra.tiles = parts.tiles!.map(([i, j]) => ({ x: cellCenter(i), y: onFloor(i, j, 'plate'), z: cellCenter(j) }))
    }
    const want = target.slice()
    if (kind !== 'color' && kind !== 'sequence' && want.length) {
      const start = bs.map(b => (kind === 'cycle' ? ((b.color % 4) + 4) % 4 : 0))
      if (start.every((v, n) => v === (want[n] ?? 0))) want[0] = kind === 'cycle' ? (start[0]! + 1) % 4 : 1
    }
    const spec: SecretSpec = {
      room, kind, buttons: bs,
      target: kind === 'color' ? bs.map(b => (b.color === key ? 1 : 0)) : want,
      key: kind === 'color' ? key : undefined,
      panel, door: { ...door }, cells, prize,
      prizeAt: { x: cellCenter(pi), y, z: cellCenter(pj) },
      ...extra
    }
    if (spec.key === undefined) delete spec.key
    this.secrets.push(spec)
    return spec
  }
}

/**
 * The finished map: doors lead into rooms, walls and pits get their heights,
 * and the terrain carries every list the builder collected (the optional
 * ones only when something was put in them). `start` is where Flux beams in.
 */
export const finish = (b: Builder, start: { x: number; z: number; yaw: number }, seed: number): MapData => {
  // Doors lead INTO rooms: each room's door index.
  // (A shortcut's way out is a second door into its room, not the one in.)
  for (const d of b.doors) if (!d.shortcut) b.rooms[d.to]!.door = d.id

  const wallTop: number[] = []
  const pitBottom: number[] = []
  b.rooms.forEach((r, id) => {
    let hi = -Infinity
    let lo = Infinity
    for (let j = r.z0; j < r.z0 + r.h; j++) {
      for (let i = r.x0; i < r.x0 + r.w; i++) {
        const k = b.k(i, j)
        if (b.pit[k]) continue
        hi = Math.max(hi, b.floor[k]! + b.rise[k]!)
        lo = Math.min(lo, b.floor[k]!)
      }
    }
    wallTop.push(b.sections[id] === 'arena' ? ARENA_WALL : b.round.some(q => q.room === id) ? lo + ROUND_WALL : hi + WALL_OVER)
    pitBottom.push(lo - (b.shallow[id] ?? PIT_DEPTH))
  })

  const terrain: Terrain = {
    floor: b.floor, ramp: b.ramp, rise: b.rise, pit: b.pit, wallTop, pitBottom, sections: b.sections,
    ladders: b.ladders, lifts: b.lifts, crushers: b.crushers, lanes: b.lanes, checkpoints: b.checkpoints,
    rewards: b.rewards, foes: b.foes
  }
  if (b.chests.length) terrain.chests = b.chests
  if (b.secrets.length) terrain.secrets = b.secrets
  if (b.iceMask) terrain.ice = b.iceMask
  if (b.slideMask) terrain.slide = b.slideMask
  if (b.slideBlocks.length) terrain.slideBlocks = b.slideBlocks
  if (b.slideFoot) terrain.slideFoot = b.slideFoot
  if (b.slideGoal) terrain.slideGoal = b.slideGoal
  if (b.beltMask) {
    terrain.belt = b.beltMask
    terrain.belts = b.belts
  }
  if (b.detours.length) terrain.detours = b.detours
  // A room with no kind of its own keeps the rule (`pitKindOf`: spikes, or
  // the open sky's void). It used to be written out as 'void' here, so one
  // lava room turned every other pit of its stage into a bottomless dark
  // floor with nothing to land on.
  if (b.pitKinds.some(p => p !== undefined)) terrain.pitKind = b.rooms.map((_, id) => b.pitKinds[id])
  if (b.wind.length) terrain.wind = b.wind
  if (b.magnets.length) terrain.magnets = b.magnets
  if (b.water.length) terrain.water = b.water
  if (b.guards.length) terrain.guards = b.guards
  if (b.bossGuard) terrain.bossGuard = b.bossGuard
  if (b.neon.length) terrain.neon = b.neon
  if (b.neonSwitches.length) terrain.neonSwitches = b.neonSwitches
  if (b.flySwitches.length) terrain.flySwitches = b.flySwitches
  if (b.levers.length) terrain.levers = b.levers
  if (b.craneRooms.length) terrain.craneRooms = b.craneRooms
  if (b.dummyDrones.length) terrain.dummyDrones = b.dummyDrones
  if (b.cameo) terrain.cameo = b.cameo
  if (b.blackout) terrain.blackout = b.blackout
  if (b.bossStages.length) terrain.bossStages = b.bossStages
  if (b.rails.length) terrain.rails = b.rails
  if (b.waves.length) terrain.waves = b.waves
  if (b.vents.length) terrain.vents = b.vents
  if (b.links.length) terrain.links = b.links
  // A pillar's cell is no way through for any path (a cracked one's is
  // cleared when it is shot down).
  const navBlock = new Uint8Array(b.W * b.H)
  if (b.icePillars.length) {
    terrain.icePillars = b.icePillars
    for (const p of b.icePillars) navBlock[b.k(p.i, p.j)] = 1
  }
  for (const p of b.slideBlocks) navBlock[b.k(p.i, p.j)] = 1
  if (b.trail.length) terrain.trail = b.trail
  if (b.forge) {
    terrain.forge = b.forge
    navBlock[b.k(Math.floor(b.forge.x / CELL), Math.floor(b.forge.z / CELL))] = 1
  }
  if (b.wallBelts.length) {
    terrain.wallBelts = b.wallBelts
    for (const w of b.wallBelts) for (const r of w.runs) for (const [i, j] of runCells(r)) navBlock[b.k(i, j)] = 1
  }
  for (const p of b.pillars) navBlock[b.k(Math.floor(p.x / CELL), Math.floor(p.z / CELL))] = 1
  if (b.guns.length) {
    terrain.guns = b.guns
    for (const g of b.guns) navBlock[b.k(Math.floor(g.x / CELL), Math.floor(g.z / CELL))] = 1
  }
  if (b.icicles.length) terrain.icicles = b.icicles
  if (b.crumbles.length) terrain.crumbles = b.crumbles
  if (b.drawbridges.length) terrain.drawbridges = b.drawbridges
  if (b.climbs.length) terrain.climbs = b.climbs
  const map: MapData = {
    seed, w: b.W, h: b.H, cell: b.cell, room: b.room, navBlock, rooms: b.rooms,
    doors: b.doors, pillars: b.pillars.map(p => ({ ...p })), start, terrain
  }
  if (b.beam) map.beam = b.beam
  if (b.exit) map.exit = b.exit
  if (b.challenge) map.challenge = b.challenge
  if (b.sideCrates.length) map.sideCrates = b.sideCrates
  if (b.round.length) {
    map.round = b.round
    // A cell whose middle a body cannot stand on is no way through
    for (let j = 0; j < b.H; j++) for (let i = 0; i < b.W; i++) if (behindCurve(map, cellCenter(i), cellCenter(j))) navBlock[b.k(i, j)] = 1
  }
  if (b.skyShoot) map.skyShoot = b.skyShoot
  return map
}

/** The whole map mirrored left-right: same route, the other hand. */
export const mirrorX = (m: MapData): MapData => {
  const W = m.w
  const X = W * CELL
  const t = m.terrain!
  const flip = <A extends Uint8Array | Int16Array | Float32Array>(a: A): A => {
    const out = a.slice() as A
    for (let j = 0; j < m.h; j++) for (let i = 0; i < W; i++) out[j * W + i] = a[j * W + (W - 1 - i)]!
    return out
  }
  const ramp = flip(t.ramp)
  for (let k = 0; k < ramp.length; k++) {
    if (ramp[k] === Ramp.PX) ramp[k] = Ramp.NX
    else if (ramp[k] === Ramp.NX) ramp[k] = Ramp.PX
  }
  const mi = (i: number) => W - 1 - i
  const mk = (k: number) => { const i = k % W; return (k - i) + mi(i) }
  const box = (l: [number, number, number, number]): [number, number, number, number] => [X - l[2], l[1], X - l[0], l[3]]
  const terrain: Terrain = {
    ...t,
    floor: flip(t.floor),
    ramp,
    rise: flip(t.rise),
    pit: flip(t.pit),
    ladders: t.ladders.map(l => ({ ...l, i: mi(l.i), di: -l.di })),
    lifts: t.lifts.map(l => ({ ...l, ax: X - l.ax, bx: X - l.bx })),
    crushers: t.crushers.map(c => ({ ...c, i: mi(c.i), ...(c.dx ? { dx: -c.dx } : {}) })),
    lanes: t.lanes.map(l => ({ ...l, x: X - l.x, dx: -l.dx })),
    checkpoints: t.checkpoints.map(c => ({ ...c, x: X - c.x, yaw: -c.yaw, cells: c.cells.map(mk) })),
    rewards: t.rewards.map(r => ({ ...r, x: X - r.x })),
    foes: t.foes.map(f => ({ ...f, x: X - f.x, yaw: -f.yaw, leash: box(f.leash) }))
  }
  if (t.chests) terrain.chests = t.chests.map(c => ({ ...c, x: X - c.x, yaw: -c.yaw }))
  if (t.secrets) {
    terrain.secrets = t.secrets.map(s => ({
      ...s,
      buttons: s.buttons.map(b => ({ ...b, x: X - b.x, nx: -b.nx })),
      target: s.target.slice(),
      panel: { ...s.panel, x: X - s.panel.x, nx: -s.panel.nx },
      door: { ...s.door, i: mi(s.door.i) },
      cells: s.cells.map(mk),
      prizeAt: { ...s.prizeAt, x: X - s.prizeAt.x },
      // A mirror turned over: the beam it sent to +z it now sends to −z.
      ...(s.emitter ? { emitter: { ...s.emitter, x: X - s.emitter.x, nx: -s.emitter.nx } } : {}),
      ...(s.mirrors ? { mirrors: s.mirrors.map(m => ({ ...m, x: X - m.x, o: 1 - m.o })) } : {}),
      ...(s.tiles ? { tiles: s.tiles.map(p => ({ ...p, x: X - p.x })) } : {})
    }))
  }
  if (t.ice) terrain.ice = flip(t.ice)
  if (t.slide) terrain.slide = flip(t.slide)
  if (t.slideBlocks) terrain.slideBlocks = t.slideBlocks.map(p => ({ ...p, i: mi(p.i) }))
  if (t.slideFoot) terrain.slideFoot = [mi(t.slideFoot[0]), t.slideFoot[1]]
  if (t.slideGoal) terrain.slideGoal = [mi(t.slideGoal[0]), t.slideGoal[1]]
  if (t.belt) terrain.belt = flip(t.belt)
  if (t.belts) {
    terrain.belts = t.belts.map(h => ({
      ...h, ring: { ...h.ring, i0: mi(h.ring.i1), i1: mi(h.ring.i0) },
      loop: h.loop && { ...h.loop, i0: mi(h.loop.i1), i1: mi(h.loop.i0) },
      lanes: h.lanes.map(l => ({ ...l, i0: mi(l.i1), i1: mi(l.i0), dx: -l.dx }))
    }))
  }
  if (t.trail) terrain.trail = t.trail.slice()
  if (t.forge) {
    const f = t.forge
    terrain.forge = { ...f, x: X - f.x, nx: -f.nx, falls: f.falls.map(q => ({ ...q, x: X - q.x, nx: -q.nx })) }
  }
  if (t.wallBelts) {
    terrain.wallBelts = t.wallBelts.map(w => ({
      ...w, wall: [-w.wall[0], w.wall[1]], runs: w.runs.map(r => ({ ...r, x0: X - r.x0, x1: X - r.x1 }))
    }))
  }
  if (t.pitKind) terrain.pitKind = t.pitKind.slice()
  if (t.wind) terrain.wind = t.wind.map(w => ({ ...w, i0: mi(w.i1), i1: mi(w.i0), dx: -w.dx }))
  if (t.guns) terrain.guns = t.guns.map(g => ({ ...g, x: X - g.x, yaw: -g.yaw, signs: g.signs.map(q => ({ ...q, x: X - q.x })) }))
  if (t.magnets) {
    const side = { n: 'n', s: 's', e: 'w', w: 'e' } as const
    terrain.magnets = t.magnets.map(r => ({
      ...r, i0: mi(r.i1), i1: mi(r.i0), dx: -r.dx,
      ...(r.panel ? { panel: { ...r.panel, i: mi(r.panel.i), side: side[r.panel.side] } } : {})
    }))
  }
  if (t.water) {
    const side = { n: 'n', s: 's', e: 'w', w: 'e' } as const
    terrain.water = t.water.map(z => ({
      ...z, i0: mi(z.i1), i1: mi(z.i0),
      ...(z.dx ? { dx: -z.dx } : {}),
      ...(z.valve ? { valve: { ...z.valve, i: mi(z.valve.i), side: side[z.valve.side] } } : {})
    }))
  }
  if (t.neon) terrain.neon = t.neon.map(n => ({ ...n, i: mi(n.i + n.w - 1) }))
  if (t.flySwitches) terrain.flySwitches = t.flySwitches.map(s => ({ ...s, ax: X - s.ax, bx: X - s.bx }))
  if (t.blackout) terrain.blackout = { ...t.blackout }
  if (t.bossStages) terrain.bossStages = t.bossStages.slice()
  if (t.neonSwitches) {
    const side = { n: 'n', s: 's', e: 'w', w: 'e' } as const
    terrain.neonSwitches = t.neonSwitches.map(s => ({ ...s, i: mi(s.i), side: side[s.side] }))
  }
  if (t.dummyDrones) terrain.dummyDrones = t.dummyDrones.map(d => ({ ...d, x: X - d.x }))
  if (t.cameo) {
    const c = t.cameo
    terrain.cameo = {
      ...c, x: X - c.x,
      bed: { x: X - c.bed.x, z: c.bed.z, yaw: -c.bed.yaw },
      queue: { dx: -c.queue.dx, dz: c.queue.dz },
      away: { x: X - c.away.x, z: c.away.z },
      aim: { x: X - c.aim.x, z: c.aim.z }
    }
  }
  if (t.levers) {
    const side = { n: 'n', s: 's', e: 'w', w: 'e' } as const
    terrain.levers = t.levers.map(s => ({ ...s, i: mi(s.i), side: side[s.side] }))
  }
  if (t.rails) {
    terrain.rails = t.rails.map(r => ({
      ...r, points: r.points.map(p => ({ ...p, x: X - p.x })),
      boardAt: { ...r.boardAt, i: mi(r.boardAt.i) }, exitAt: { ...r.exitAt, i: mi(r.exitAt.i) }
    }))
  }
  if (t.waves) terrain.waves = t.waves.map(w => ({ ...w, trigger: w.trigger === 'rail' ? 'rail' : { ...w.trigger, i: mi(w.trigger.i) } }))
  if (t.vents) terrain.vents = t.vents.map(v => ({ ...v, i: mi(v.i), dx: -v.dx }))
  if (t.links) terrain.links = t.links.map(l => ({ ...l, from: [mi(l.from[0]), l.from[1]], to: [mi(l.to[0]), l.to[1]] }))
  if (t.icePillars) terrain.icePillars = t.icePillars.map(p => ({ ...p, i: mi(p.i) }))
  if (t.icicles) terrain.icicles = t.icicles.map(c => ({ ...c, i: mi(c.i) }))
  if (t.crumbles) terrain.crumbles = t.crumbles.map(c => ({ ...c, i: mi(c.i + (c.w ?? 1) - 1) }))
  if (t.drawbridges) terrain.drawbridges = t.drawbridges.map(d => ({ ...d, i: mi(d.i), di: -d.di }))
  if (t.climbs) {
    terrain.climbs = t.climbs.map(c => ({
      ...c, cells: c.cells.map(mk), ladders: c.ladders.slice(), top: { ...c.top, i: mi(c.top.i) },
      ...(c.shortcut ? {
        shortcut: {
          ...c.shortcut, skips: c.shortcut.skips.slice(),
          ...(c.shortcut.sign ? { sign: { ...c.shortcut.sign, x: X - c.shortcut.sign.x, dx: -c.shortcut.sign.dx } } : {})
        }
      } : {})
    }))
  }
  return {
    ...m,
    cell: flip(m.cell),
    room: flip(m.room),
    navBlock: flip(m.navBlock),
    pillars: m.pillars.map(p => ({ ...p, x: X - p.x })),
    rooms: m.rooms.map(r => ({ ...r, x0: W - (r.x0 + r.w) })),
    doors: m.doors.map(d => ({ ...d, i: mi(d.i), dir: (d.axis === 'x' ? -d.dir : d.dir) as 1 | -1 })),
    start: { x: X - m.start.x, z: m.start.z, yaw: -m.start.yaw },
    ...(m.exit ? { exit: { ...m.exit, pad: [mi(m.exit.pad[0]), m.exit.pad[1]] as [number, number] } } : {}),
    ...(m.sideCrates ? { sideCrates: m.sideCrates.map(c => ({ ...c, i: mi(c.i), ox: -c.ox })) } : {}),
    ...(m.challenge ? { challenge: { ...m.challenge, at: [mi(m.challenge.at[0]), m.challenge.at[1]] as [number, number] } } : {}),
    ...(m.skyShoot ? { skyShoot: { ...m.skyShoot, x: X - m.skyShoot.x } } : {}),
    terrain
  }
}

/**
 * The false wall of a secret: the alcove's door cell (i, j) and the step
 * (di, dj) from it to the room cell it faces. The wall face lies between
 * them. Derived from the cells, so it holds for a mirrored map too.
 */
export const secretDoorFace = (map: MapData, s: SecretSpec): { i: number; j: number; di: number; dj: number } => {
  const { i, j, axis } = s.door
  for (const d of [-1, 1]) {
    const di = axis === 'x' ? d : 0
    const dj = axis === 'z' ? d : 0
    const ni = i + di
    const nj = j + dj
    if (ni < 0 || nj < 0 || ni >= map.w || nj >= map.h) continue
    const k = nj * map.w + ni
    if (map.room[k] === s.room && !s.cells.includes(k)) return { i, j, di, dj }
  }
  return { i, j, di: axis === 'x' ? 1 : 0, dj: axis === 'z' ? 1 : 0 }
}
