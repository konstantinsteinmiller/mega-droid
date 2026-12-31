import type { Object3D } from 'three'
import { buildCrate } from '../models/props'
import type { CraneSpot } from '../world/decor'
import type { Theme } from '../world/themes'
import { CRANE_G, SHOW_TRAVEL, type RoomCrane, type RoomCraneHost } from './roomCrane'

/**
 * ─── Crates out of the high sky ──────────────────────────────────────────────
 *
 * The first level has no cranes on weak and very weak devices (`decor.ts`
 * craneless: they cost too much to draw). What a crane would bring there falls
 * out of the sky instead (owner, 2026-12-31): from far over the walls' tops,
 * onto a marked spot, down with the same thud and dust. The same rooms, the
 * same spots under them and the same rules as the cranes': one crate a room,
 * and one after another over the round hall's duel. Nothing of it is there
 * until a crate falls, and then it is that one crate.
 */

/** What brings crates into a room: a crane, or the sky. */
export type CrateBringer = Pick<RoomCrane, 'canDrop' | 'covers' | 'dropLoad' | 'deliver' | 'update' | 'resting' | 'dispose' | 'feed' | 'stop' | 'unpark'> & {
  readonly spot: CraneSpot
}

/** How high over its landing spot a crate comes into being (m): out of the
 *  view of anyone who does not look straight up, small to who does. */
export const SKY_HIGH = 34
/** How long it falls (s). */
export const SKY_FALL = Math.sqrt((2 * SKY_HIGH) / CRANE_G)

/** From the call to the landing (s): how long the spot is marked. `reach`: how
 *  far a crane's load falls. */
export const bringTime = (sky: boolean, reach: number): number =>
  sky ? SKY_FALL : SHOW_TRAVEL + Math.sqrt((2 * Math.max(0, reach)) / CRANE_G)

export class SkyDrop implements CrateBringer {
  private job: { obj: Object3D; x: number; z: number; groundY: number; y: number; vy: number; yaw: number; onLand?: () => void } | null = null
  private left: number

  constructor(private readonly host: RoomCraneHost, readonly spot: CraneSpot, private readonly theme: Theme) {
    // One crate for its room; the round hall's duel has as many as it lasts.
    this.left = spot.inside ? Infinity : spot.carry === 'crate' ? 1 : 0
  }

  get canDrop(): boolean {
    return this.left > 0 && !this.job
  }

  /** Whether (x, z) is in its reach (a crane's own: `RoomCrane.covers`). */
  covers(x: number, z: number): boolean {
    const s = this.spot
    const m = s.inside ? 1 : 0
    return x > s.x0 + m && x < s.x1 - m && z > s.z0 + m && z < s.z1 - m
  }

  dropLoad(x: number, z: number, groundY: number, onLand: () => void): boolean {
    if (!this.canDrop) return false
    const obj = buildCrate(this.theme).root
    this.host.propParent(x, z).add(obj)
    this.left--
    this.deliver(obj, x, z, groundY, 0, () => {
      obj.removeFromParent()
      onLand()
    })
    return true
  }

  deliver(obj: Object3D, x: number, z: number, groundY: number, _height: number, onLand?: () => void): void {
    this.job = { obj, x, z, groundY, y: groundY + SKY_HIGH, vy: 0, yaw: obj.rotation.y, onLand }
    obj.position.set(x, this.job.y, z)
    this.host.sfx('alert', x, z)
  }

  update(dt: number): void {
    const j = this.job
    if (!j) return
    j.vy += CRANE_G * dt
    j.y -= j.vy * dt
    const up = j.y - j.groundY
    if (up > 0) {
      j.obj.position.set(j.x, j.y, j.z)
      // Turning slowly, square again as it lands.
      j.obj.rotation.y = j.yaw + (up / SKY_HIGH) * 1.4
      return
    }
    j.obj.position.set(j.x, j.groundY, j.z)
    j.obj.rotation.y = j.yaw
    this.job = null
    const { fx, player } = this.host
    fx.riseRing(j.x, j.groundY + 0.08, j.z, '#d8c8a8', 1, 14)
    fx.sparks(j.x, j.groundY + 0.2, j.z, '#c8b898', 8, 4, 0.2)
    this.host.sfx('door', j.x, j.z)
    if (Math.hypot(player.x - j.x, player.z - j.z) < 9) this.host.shake(0.22)
    j.onLand?.()
  }

  get resting(): boolean {
    return !this.job
  }

  /** (A crane's: nothing to fetch, to hold or to let go up there) */
  feed(): void {}
  stop(): void { this.left = 0 }
  unpark(): void {}

  dispose(): void {
    this.job?.obj.removeFromParent()
    this.job = null
  }
}
