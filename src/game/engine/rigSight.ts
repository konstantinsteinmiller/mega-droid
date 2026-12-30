import { Box3, Vector3, type BufferGeometry, type Frustum, type Matrix4, type SkinnedMesh } from 'three'
import { perfFlag } from '@/use/perfVariants'
import { behindWalls, type WallGrid } from '../world/wallSight'

/**
 * ─── Machines out of view are not drawn ─────────────────────────────────────
 *
 * three.js cannot tell where a skinned body is (its box is that of the pose it
 * was built in), so every machine was drawn wherever Flux looked. Its joints
 * know: each vertex hangs on its bones, so a ball round what hangs on a bone,
 * carried by the bone, holds it in every pose, leap and squash. The box round
 * those balls is tested against the view, then against the walls
 * (`world/wallSight.ts`).
 *
 * Hidden by its layer for the one render and put back after it: `visible`
 * belongs to the game, and what hangs on the machine (its warning ring, its
 * effects) is still drawn. A body that is not drawn costs no upload of its
 * joints either. `?perf=rigsight-legacy`: every one is drawn.
 */
export const RIGSIGHT_LEGACY = perfFlag('rigsight-legacy')

/** Room for its ink outline (m). */
const INK = 0.06

/** Per bone: the middle and the radius of what hangs on it, in the bone's own space. */
const known = new WeakMap<BufferGeometry, Float32Array>()

export const boneBalls = (mesh: SkinnedMesh): Float32Array => {
  const g = mesh.geometry
  const had = known.get(g)
  if (had) return had
  const pos = g.getAttribute('position')
  const idx = g.getAttribute('skinIndex')
  const wgt = g.getAttribute('skinWeight')
  const inv = mesh.skeleton.boneInverses
  const n = inv.length
  const boxes = Array.from({ length: n }, () => new Box3())
  const v = new Vector3()
  const q = new Vector3()
  const each = (f: (b: number, at: Vector3) => void): void => {
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix)
      for (let k = 0; k < 4; k++) {
        const b = idx.getComponent(i, k)
        if (wgt.getComponent(i, k) > 0 && b < n) f(b, q.copy(v).applyMatrix4(inv[b]!))
      }
    }
  }
  each((b, at) => boxes[b]!.expandByPoint(at))
  const out = new Float32Array(n * 4).fill(-1)
  boxes.forEach((x, b) => { if (!x.isEmpty()) { x.getCenter(q); q.toArray(out, b * 4); out[b * 4 + 3] = 0 } })
  each((b, at) => {
    const k = b * 4
    out[k + 3] = Math.max(out[k + 3]!, Math.hypot(at.x - out[k]!, at.y - out[k + 1]!, at.z - out[k + 2]!))
  })
  known.set(g, out)
  return out
}

/** The box round a posed body (its joints' world matrices up to date). */
export const rigBox = (mesh: SkinnedMesh, box: Box3): Box3 => {
  const balls = boneBalls(mesh)
  const bones = mesh.skeleton.bones
  box.makeEmpty()
  const { min, max } = box
  for (let b = 0; b < bones.length; b++) {
    const own = balls[b * 4 + 3]!
    if (own < 0) continue
    const e = (bones[b]!.matrixWorld as Matrix4).elements
    const lx = balls[b * 4]!
    const ly = balls[b * 4 + 1]!
    const lz = balls[b * 4 + 2]!
    const x = e[0]! * lx + e[4]! * ly + e[8]! * lz + e[12]!
    const y = e[1]! * lx + e[5]! * ly + e[9]! * lz + e[13]!
    const z = e[2]! * lx + e[6]! * ly + e[10]! * lz + e[14]!
    const s = Math.sqrt(Math.max(
      e[0]! * e[0]! + e[1]! * e[1]! + e[2]! * e[2]!,
      e[4]! * e[4]! + e[5]! * e[5]! + e[6]! * e[6]!,
      e[8]! * e[8]! + e[9]! * e[9]! + e[10]! * e[10]!
    ))
    const r = own * s + INK
    if (x - r < min.x) min.x = x - r
    if (y - r < min.y) min.y = y - r
    if (z - r < min.z) min.z = z - r
    if (x + r > max.x) max.x = x + r
    if (y + r > max.y) max.y = y + r
    if (z + r > max.z) max.z = z + r
  }
  return box
}

const _box = new Box3()

interface Body { mesh: SkinnedMesh; outline?: SkinnedMesh | null }

/** Hides what is out of view for one render (`hide` … render … `restore`). */
export class RigSight {
  private readonly hidden: SkinnedMesh[] = []
  private readonly masks: number[] = []

  private off(m: SkinnedMesh): void {
    this.hidden.push(m)
    this.masks.push(m.layers.mask)
    m.layers.mask = 0
  }

  /** `walls` null: the view alone decides. True when it is hidden. */
  hide(rig: Body, view: Frustum, eye: Vector3, walls: WallGrid | null): boolean {
    const b = rigBox(rig.mesh, _box)
    if (b.isEmpty()) return false
    // (A joint gone wrong, not a number: drawn, as three would)
    if (!Number.isFinite(b.min.x + b.max.x + b.min.y + b.max.y + b.min.z + b.max.z)) return false
    if (view.intersectsBox(b)) {
      if (!walls) return false
      const r = Math.hypot(b.max.x - b.min.x, b.max.z - b.min.z) / 2
      if (!behindWalls(walls, eye.x, eye.y, eye.z, (b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2, r, b.max.y)) return false
    }
    this.off(rig.mesh)
    if (rig.outline) this.off(rig.outline)
    return true
  }

  restore(): void {
    for (let i = 0; i < this.hidden.length; i++) this.hidden[i]!.layers.mask = this.masks[i]!
    this.hidden.length = this.masks.length = 0
  }
}
