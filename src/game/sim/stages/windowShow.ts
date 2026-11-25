import { BoxGeometry, Color, Group, Mesh, MeshBasicMaterial, TorusGeometry, Vector3, type Object3D } from 'three'
import { CELL, cellCenter, type Terrain } from '../../world/levelGen'
import { BURST_AT, HITS, SHOW_LEN, showAt } from '../../world/showFight'
import { buildRival, poseRival } from '../../models/rival'
import { buildSteelHound, HOUND_SCALE, poseSteelHound } from '../../models/miniBoss/steelHound'
import type { Rig } from '../../models/kit'
import type { ClimbBody, ClimbHost } from '../climb'
import type { StageFeature } from '../stageFeatures'

/**
 * ─── The window show (#221, the Wake-Up Call's second room) ──────────────────
 *
 * Through the window in the second room's wall, a sealed arena: the Crimson
 * (a grown-up, red-armoured Flux-alike) fighting a Steel Hound, on a loop
 * (`world/showFight.ts`: SHOW_LEN s). The player may only watch: the arena
 * lies beyond the wall (outside the map's cells, nothing of it is solid or
 * reachable) and holds nothing the sim knows. It hangs on the room's own
 * prop group, so it is drawn only while that room is, and it is not stepped
 * while Flux is far from it. Silent, as through glass.
 */

/** Arena half-width, near and far depth over its middle (m), its height. */
const HALF_W = 10
const NEAR = 3.6
const FAR = 9
const HEIGHT = 6.5
/** Not stepped (nor drawn: the room's group is hidden) when Flux is this far (m). */
const AWAKE_R = 48

const ink = (hex: string) => new MeshBasicMaterial({ color: new Color(hex) })
const slab = (w: number, h: number, d: number, mat: MeshBasicMaterial, x: number, y: number, z: number): Mesh => {
  const m = new Mesh(new BoxGeometry(w, h, d), mat)
  m.position.set(x, y, z)
  return m
}

export class WindowShow implements StageFeature {
  private readonly arena = new Group()
  private readonly rival: Rig
  private readonly hound: Rig
  private readonly crescent: Mesh
  private readonly mats: MeshBasicMaterial[] = []
  private readonly parent: Object3D
  private last = -1
  private readonly _v = new Vector3()

  constructor(private readonly host: ClimbHost, t: Terrain) {
    const w = t.windows![0]!
    const cells = t.windows!.filter(q => q.room === w.room && q.side === w.side && (w.side === 'n' || w.side === 's' ? q.j === w.j : q.i === w.i))
    const north = w.side === 'n'
    // The window's middle, on the wall's plane.
    const cx = cells.reduce((s, q) => s + cellCenter(q.i), 0) / cells.length
    const wallZ = (north ? w.j : w.j + 1) * CELL
    const floorY = t.floor[w.j * host.map.w + w.i]!
    this.arena.position.set(cx, floorY, wallZ + (north ? -NEAR : NEAR))
    this.arena.rotation.y = north ? 0 : Math.PI
    // The room's own group: drawn with the room, hidden with it.
    this.parent = host.propParent(cx, wallZ + (north ? CELL : -CELL))

    const floor = ink('#4a526a')
    const wall = ink('#38425c')
    const trim = ink('#5a6486')
    const furnace = ink('#7a3a2c')
    const red = new MeshBasicMaterial({ color: new Color('#ff4a3a') })
    const lamp = new MeshBasicMaterial({ color: new Color('#ffe9b0') })
    this.mats.push(floor, wall, trim, furnace, red, lamp)
    const a = this.arena
    const depth = NEAR + FAR
    // Floor (a hair under the sill's floor: nothing of the level is coplanar with it), back and side walls, ceiling.
    a.add(slab(2 * HALF_W, 0.5, depth + 0.6, floor, 0, -0.25, (NEAR - FAR) / 2))
    a.add(slab(2 * HALF_W + 0.8, HEIGHT, 0.4, wall, 0, HEIGHT / 2, -FAR - 0.2))
    for (const s of [-1, 1]) {
      a.add(slab(0.4, HEIGHT, depth + 0.6, wall, s * (HALF_W + 0.2), HEIGHT / 2, (NEAR - FAR) / 2))
      a.add(slab(0.3, 0.3, depth, trim, s * (HALF_W - 0.1), 0.15, (NEAR - FAR) / 2))
    }
    a.add(slab(2 * HALF_W + 0.8, 0.4, depth + 0.6, wall, 0, HEIGHT + 0.2, (NEAR - FAR) / 2))
    // Ceiling lamps, a red band along the back wall, a ring on the floor.
    for (const z of [-6, -1.5, 3]) a.add(slab(7, 0.12, 0.5, lamp, 0, HEIGHT - 0.05, z))
    // A furnace glow behind the fight (the actors read against it), and the red band over it.
    a.add(slab(14, 3.6, 0.1, furnace, 0, 2.4, -FAR + 0.02))
    a.add(slab(2 * HALF_W, 0.3, 0.12, red, 0, 4.4, -FAR + 0.03))
    // An oval ring: wide across the fight, short of the window (nothing of it pokes into the room).
    const ring = new Mesh(new TorusGeometry(3.0, 0.05, 4, 48), red)
    ring.scale.set(1.8, 1, 1)
    ring.rotation.x = Math.PI / 2
    ring.position.y = 0.04
    a.add(ring)

    this.rival = buildRival()
    this.hound = buildSteelHound()
    a.add(this.rival.root, this.hound.root)
    const glow = new MeshBasicMaterial({ color: new Color('#bfffe0'), transparent: true, opacity: 0, depthWrite: false })
    this.mats.push(glow)
    this.crescent = new Mesh(new TorusGeometry(1.15, 0.04, 5, 20, Math.PI * 0.75), glow)
    this.crescent.visible = false
    a.add(this.crescent)
    this.parent.add(a)
    this.frame(0)
  }

  update(_dt: number, time: number, p: ClimbBody, _playing: boolean): void {
    const dx = p.x - this.arena.position.x
    const dz = p.z - this.arena.position.z
    if (dx * dx + dz * dz > AWAKE_R * AWAKE_R) return
    this.frame(time)
  }

  private frame(time: number): void {
    const f = showAt(time)
    const phase = ((time % SHOW_LEN) + SHOW_LEN) % SHOW_LEN
    this.rival.root.position.set(f.rival.x, f.rival.y, f.rival.z)
    this.rival.root.rotation.y = f.rival.yaw
    poseRival(this.rival, f.rival.pose)
    this.hound.root.position.set(f.hound.x, f.hound.y, f.hound.z)
    this.hound.root.rotation.y = f.hound.yaw
    this.hound.root.scale.setScalar(HOUND_SCALE * f.hound.scale)
    this.hound.root.visible = f.hound.scale > 0.01
    poseSteelHound(this.hound, f.hound.pose)
    // The cut's crescent in front of him, brightest at the stroke.
    const c = this.crescent
    c.visible = f.cut > 0.02
    if (c.visible) {
      ;(c.material as MeshBasicMaterial).opacity = Math.min(1, f.cut * 1.2)
      c.position.set(f.rival.x + Math.sin(f.rival.yaw) * 0.85, f.rival.y + 1.15, f.rival.z + Math.cos(f.rival.yaw) * 0.85)
      c.rotation.set(0, f.rival.yaw + Math.PI / 2, 0.5 * (f.rival.pose.swing > 0 ? 1 : -1))
    }
    // Sparks where a cut lands, a burst where the hound goes; fire from its jaws.
    const fx = this.host.fx
    if (this.last >= 0) {
      const crossed = (at: number) => (this.last <= phase ? this.last < at && at <= phase : at > this.last || at <= phase)
      for (const h of HITS) {
        if (!crossed(h)) continue
        this.world(f.hound.x, 1.0, f.hound.z)
        fx.sparks(this._v.x, this._v.y, this._v.z, '#ffd9a0', 14, 6, 0.2)
      }
      if (crossed(BURST_AT)) {
        this.world(f.hound.x, 0.9, f.hound.z)
        fx.sparks(this._v.x, this._v.y, this._v.z, '#ff7a1a', 40, 9, 0.5)
        fx.riseRing(this._v.x, this._v.y - 0.8, this._v.z, '#ffb04a', 1.4, 20)
      }
    }
    if (f.breath > 0.3) {
      this.world(f.hound.x + Math.sin(f.hound.yaw) * 1.5, 1.0, f.hound.z + Math.cos(f.hound.yaw) * 1.5)
      fx.sparks(this._v.x, this._v.y, this._v.z, '#ff8a2a', 2, 3, 0.25)
    }
    this.last = phase
  }

  /** A point of the arena's frame, in the world. */
  private world(x: number, y: number, z: number): void {
    this._v.set(x, y, z)
    this.arena.localToWorld(this._v)
  }

  dispose(): void {
    this.arena.removeFromParent()
    for (const m of this.mats) m.dispose()
  }
}
