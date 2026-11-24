import { CELL, cellCenter, type LeverSpec, type Terrain } from '../../world/levelGen'
import { BUTTON_Y } from '../../world/stages/builder'
import { buildSwitch, type SwitchMesh } from '../../models/stageProps/neon'
import type { ClimbBody, ClimbHost } from '../climb'
import type { Shot } from '../world'
import { segNear } from '../secrets'
import type { StageFeature, StageRun } from '../stageFeatures'
import { Color } from 'three'

/**
 * ─── Levers that stop the hammers (#219, the Meltdown's hidden run) ──────────
 *
 * A lever on a wall of a hammer gallery: shot, it holds every crusher of its
 * room up for `hold` seconds (the crushers' own cycle, `ClimbRun.holdCrushers`:
 * their lamps go green, the walkway is safe), then lets them go, each one
 * starting again at its warning. A second shot while it holds starts the time
 * over. The lamp ring on the lever is amber at rest, green while it holds, and
 * flashes white when it is hit. No state rides in the snapshot: a resumed
 * stage has its hammers going again.
 */

/** A lever's hit radius (m) over the shot's own. */
const LEVER_R = 0.45
const IDLE = new Color('#ffb02a')
const HELD = new Color('#8dff7a')
const SIDE = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] } as const

interface LeverRt {
  def: LeverSpec
  mesh: SwitchMesh
  x: number
  y: number
  z: number
  nx: number
  nz: number
  flash: number
}

export class LeverFeature implements StageFeature {
  readonly levers: LeverRt[] = []
  private time = 0

  constructor(private readonly host: ClimbHost, t: Terrain, private readonly run: Pick<StageRun, 'holdCrushers' | 'crushersHeld'>) {
    for (const d of t.levers ?? []) {
      const [sx, sz] = SIDE[d.side]
      const x = cellCenter(d.i) + sx * ((CELL / 2) - 0.08)
      const z = cellCenter(d.j) + sz * ((CELL / 2) - 0.08)
      const y = t.floor[d.j * host.map.w + d.i]! + BUTTON_Y
      const mesh = buildSwitch()
      mesh.ring.color.copy(IDLE)
      mesh.root.position.set(x, y, z)
      mesh.root.rotation.y = Math.atan2(-sx, -sz)
      host.propParent(x, z).add(mesh.root)
      this.levers.push({ def: d, mesh, x, y, z, nx: -sx, nz: -sz, flash: 0 })
    }
  }

  update(dt: number, time: number, _p: ClimbBody, _playing: boolean): void {
    this.time = time
    for (const l of this.levers) {
      l.flash = Math.max(0, l.flash - dt)
      const held = this.run.crushersHeld(l.def.room, time)
      l.mesh.ring.color.copy(held ? HELD : IDLE).multiplyScalar(1 + l.flash * 3)
    }
  }

  shot(s: Shot): boolean {
    for (const l of this.levers) {
      // Only from the lever's own side of its wall
      if ((s.px - l.x) * l.nx + (s.pz - l.z) * l.nz < -0.05) continue
      if (!segNear(s.px, s.py, s.pz, s.x, s.y, s.z, l.x, l.y, l.z, LEVER_R + s.radius)) continue
      this.run.holdCrushers(l.def.room, this.time + l.def.hold)
      l.flash = 0.3
      this.host.sfx('uiClick', l.x, l.z)
      this.host.sfx('energy', l.x, l.z)
      return true
    }
    return false
  }
}
