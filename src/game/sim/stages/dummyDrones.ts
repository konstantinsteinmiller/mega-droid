import type { Terrain } from '../../world/levelGen'
import { TRAINING_DRONE } from '../../models/props'
import type { ClimbBody, ClimbHost } from '../climb'
import { createEnemy } from '../enemies'
import type { StageFeature } from '../stageFeatures'

/**
 * ─── Blue drones held in the air (#220, the supply corridor) ────────────────
 *
 * A harmless Rotor Drone in the blue of the practice machines, held where it
 * hovers (it never wakes, never shoots, and one hit takes it): a target to
 * pop on the way, nothing waits on it. Spawned when play begins; no state
 * rides in a snapshot (a resumed stage has them back, as a crate on a floor
 * is rebuilt).
 */

/** A metre higher than a drone usually hovers: it reads against the ceiling. */
const HOVER_UP = 1.1

export class DummyDrones implements StageFeature {
  private spawned = false

  constructor(private readonly host: ClimbHost, private readonly t: Terrain) {}

  update(_dt: number, _time: number, _p: ClimbBody, playing: boolean): void {
    if (this.spawned || !playing) return
    this.spawned = true
    const host = this.host
    for (const d of this.t.dummyDrones ?? []) {
      const e = createEnemy('heli', host.enemyLevel, d.x, d.z, d.room, { colors: TRAINING_DRONE, harmless: true })
      e.hold = true
      e.fixture = true
      e.hp = e.maxHp = 1
      e.floor = d.y + HOVER_UP
      e.hover = [d.y + HOVER_UP, d.y + HOVER_UP]
      e.leash = [d.x - 1, d.z - 1, d.x + 1, d.z + 1]
      host.addEnemy(e)
      host.fx.riseRing(d.x, d.y, d.z, '#3c8dff', 0.8, 14)
    }
  }
}
