import {
  DynamicDrawUsage, InstancedMesh, Sphere, type BufferGeometry, type Frustum, type Material, type Matrix4, type Object3D, type Vector3
} from 'three'

/**
 * ─── Many of one thing in one draw ───────────────────────────────────────────
 *
 * The machines' shadows and the bolts lying about were a draw each: up to ten of
 * the forty in a picture of the Blaze and Magnet levels (2026-12-30). Every
 * picture the ones in view are listed again and drawn together.
 */
const _ball = new Sphere()

export class DrawBatch {
  mesh: InstancedMesh
  private n = 0

  constructor(private readonly parent: Object3D, geo: BufferGeometry, mat: Material, private room = 48, private readonly order = 0) {
    this.mesh = this.make(geo, mat)
  }

  private make(geo: BufferGeometry, mat: Material): InstancedMesh {
    const m = new InstancedMesh(geo, mat, this.room)
    m.instanceMatrix.setUsage(DynamicDrawUsage)
    // (Each is held against the view below)
    m.frustumCulled = false
    m.renderOrder = this.order
    m.matrixAutoUpdate = false
    m.count = 0
    m.visible = false
    this.parent.add(m)
    return m
  }

  begin(): void { this.n = 0 }

  /** One of them, `r` metres round `at`; left out where the view does not reach. */
  add(at: Vector3, r: number, matrix: Matrix4, view: Frustum): void {
    _ball.center.copy(at)
    _ball.radius = r
    if (!view.intersectsSphere(_ball)) return
    if (this.n === this.room) {
      const was = this.mesh
      this.room *= 2
      this.mesh = this.make(was.geometry, was.material as Material)
      ;(this.mesh.instanceMatrix.array as Float32Array).set(was.instanceMatrix.array)
      was.removeFromParent()
      was.dispose()
    }
    matrix.toArray(this.mesh.instanceMatrix.array, this.n++ * 16)
  }

  end(): void {
    const m = this.mesh
    m.count = this.n
    m.visible = this.n > 0
    if (!this.n) return
    m.instanceMatrix.clearUpdateRanges()
    m.instanceMatrix.addUpdateRange(0, this.n * 16)
    m.instanceMatrix.needsUpdate = true
  }
}
