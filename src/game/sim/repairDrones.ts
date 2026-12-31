import { createEnemy, wake } from './enemies'
import type { Enemy, World } from './world'
import type { Particles } from '../fx/particles'

/**
 * ─── Repair Drones at work (Event-Analysis 2.1.3 follow-up) ──────────────────
 *
 * A green Repair Drone (`Enemy.repair`, its flight in `sim/enemies.ts`) never
 * attacks. When a Rotor Drone of its room falls — red, violet or blue, a
 * champion too — the wreck's spot is noted; the Repair Drone flies there,
 * hovers over it and welds it back together for REPAIR_TIME s (a green beam,
 * sparks on the floor), and the same drone stands up again, at full health,
 * awake. One wreck at a time, so one rebuild every REPAIR_TIME s at best:
 * the room's lesson is "take the green one out first". A rebuilt drone pays
 * nothing when it falls again (no bolt farm), but it can be rebuilt again
 * while the Repair Drone lives. The Repair Drone down, its room's wrecks stay
 * wrecks.
 */

/** Welding a wreck back up takes this long (s), once over it (within REPAIR_REACH m). */
export const REPAIR_TIME = 3
export const REPAIR_REACH = 0.9

/**
 * Whether a level's room gets a Repair Drone (outside the tutorial): about a
 * third of the rooms, picked by a hash of the map seed and the room — no RNG
 * draw, so no other machine's roll moves and a resume rebuilds the same cast.
 * In such a room the second plain Rotor Drone comes as the Repair Drone (one
 * at most: a rarer find than the others).
 */
export const repairRoom = (seed: number, room: number): boolean =>
  ((Math.imul(room + 1, 2654435761) ^ seed) >>> 0) % 3 === 0

/** Counts the plain Rotor Drones a spawner has cast per room, and says when
 *  the next one should be its room's Repair Drone (`repairRoom`). */
export class RepairPicker {
  private readonly plain = new Map<number, number>()
  private readonly done = new Set<number>()
  constructor(private readonly seed: number) {}
  /** A plain Rotor Drone is about to be cast in `room`: true when it comes as
   *  the Repair Drone instead. */
  next(room: number): boolean {
    const n = (this.plain.get(room) ?? 0) + 1
    this.plain.set(room, n)
    if (n < 2 || this.done.has(room) || !repairRoom(this.seed, room)) return false
    this.done.add(room)
    return true
  }
}

export interface Wreck {
  room: number
  x: number
  z: number
  floor: number
  level: number
  maxHp: number
  burst: boolean
  armored: boolean
  champion: boolean
  leash?: [number, number, number, number]
  /** Rebuilt as it fell: holding no door (`Enemy.optional`). */
  optional?: boolean
}

/** A machine a Repair Drone can rebuild: an ordinary Rotor Drone of the fight
 *  (no Repair Drone, no lesson fixture, spy cam, sky target or swarm pest). */
export const rebuildable = (e: Enemy): boolean =>
  e.kind === 'heli' && !e.repair && !e.fixture && !e.spyCam && !e.sky && !e.boss && !e.challenge && !e.bonus && !e.ambush && e.maxHp > 1

/** It gets to a wreck there: in its room, and within its leash (held to a part of
 *  the room, it would hover at the edge of it for ever). */
const tends = (r: Enemy, w: { room: number; x: number; z: number }): boolean => {
  const b = r.leash
  const m = REPAIR_REACH * 0.7
  return r.room === w.room && (!b || (w.x > b[0] - m && w.x < b[2] + m && w.z > b[1] - m && w.z < b[3] + m))
}

export interface RepairHost {
  readonly enemies: readonly Enemy[]
  readonly fx: Particles
  readonly world: World
  sfx(name: string, x?: number, z?: number): void
  addEnemy(e: Enemy): void
}

export class RepairCrews {
  readonly wrecks: Wreck[] = []

  constructor(private readonly h: RepairHost) {}

  /** A Repair Drone that can get to a wreck at (x, z) of `room` still flies. */
  private crewFor(w: { room: number; x: number; z: number }): boolean {
    for (const e of this.h.enemies) if (e.repair && e.state !== 'dead' && tends(e, w)) return true
    return false
  }

  /** A machine fell: a drone with a Repair Drone in its room leaves a wreck. */
  onKill(e: Enemy): void {
    if (e.repair) {
      // Its wrecks stay wrecks, unless another one gets to them.
      for (let k = this.wrecks.length - 1; k >= 0; k--) if (this.wrecks[k]!.room === e.room && !this.crewFor(this.wrecks[k]!)) this.wrecks.splice(k, 1)
      return
    }
    if (!rebuildable(e) || !this.crewFor(e)) return
    this.wrecks.push({
      room: e.room, x: e.x, z: e.z, floor: e.floor ?? 0, level: e.level, maxHp: e.maxHp,
      burst: !!e.burst, armored: !!e.armored, champion: !!e.champion, leash: e.leash, optional: e.optional
    })
  }

  /** Per sim step. */
  update(dt: number): void {
    if (!this.wrecks.length) return
    for (const r of this.h.enemies) {
      if (!r.repair || r.state === 'dead' || r.offstage) continue
      const w = this.wrecks.find(o => tends(r, o))
      if (!w) {
        r.repairTo = null
        r.repairT = 0
        continue
      }
      if (!r.awake) wake(this.h.world, r)
      if (!r.repairTo || r.repairTo.x !== w.x || r.repairTo.z !== w.z) {
        r.repairTo = { x: w.x, z: w.z }
        r.repairT = 0
      }
      if (Math.hypot(r.x - w.x, r.z - w.z) > REPAIR_REACH) continue
      r.repairT = (r.repairT ?? 0) + dt
      this.weld(r, w)
      if (r.repairT >= REPAIR_TIME) this.rebuild(r, w)
    }
  }

  /** The welding look: a green beam from its belly to the floor, sparks. */
  private weld(r: Enemy, w: Wreck): void {
    const fx = this.h.fx
    const top = r.y + (r.floor ?? 0) - 0.25
    const k = Math.random()
    fx.emit({ x: w.x + (Math.random() - 0.5) * 0.1, y: w.floor + 0.1 + (top - w.floor - 0.1) * k, z: w.z + (Math.random() - 0.5) * 0.1, color: '#b8ff6a', size: 0.22, sizeEnd: 0.05, life: 0.18 })
    if (Math.random() < 0.5) fx.sparks(w.x, w.floor + 0.25, w.z, Math.random() < 0.5 ? '#ffd23a' : '#d8ff6a', 2, 3, 0.12)
    // The drone taking shape: motes rising round the spot, faster near the end.
    const t = (r.repairT ?? 0) / REPAIR_TIME
    if (Math.random() < 0.3 + t * 0.6) {
      const a = Math.random() * Math.PI * 2
      fx.emit({ x: w.x + Math.cos(a) * 0.5, y: w.floor + 1.2 + t, z: w.z + Math.sin(a) * 0.5, vy: 0.8, color: '#6cc94a', size: 0.18, sizeEnd: 0.02, life: 0.35 })
    }
  }

  private rebuild(r: Enemy, w: Wreck): void {
    this.wrecks.splice(this.wrecks.indexOf(w), 1)
    r.repairTo = null
    r.repairT = 0
    const e = createEnemy('heli', w.level, w.x, w.z, w.room, { burst: w.burst, armored: w.armored, champion: w.champion })
    e.floor = w.floor
    e.leash = w.leash
    e.rebuilt = true
    if (w.optional) e.optional = true
    this.h.addEnemy(e)
    // As it was: the mission's toughening must not stack on the old figure.
    e.hp = e.maxHp = w.maxHp
    wake(this.h.world, e)
    const fx = this.h.fx
    fx.riseRing(w.x, w.floor + 0.1, w.z, '#6cc94a', 0.9, 18)
    fx.flash(w.x, w.floor + e.def.fly, w.z, '#d8ff6a', 1.6, 0.18)
    this.h.sfx('beamIn', w.x, w.z)
  }

  clear(): void {
    this.wrecks.length = 0
  }
}
