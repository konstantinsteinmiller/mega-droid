import { Color, DoubleSide, FrontSide, Group, LessEqualDepth, Mesh, MeshBasicMaterial, NormalBlending, ShaderMaterial, SkinnedMesh, Vector3, type BufferGeometry, type Object3D, type Scene } from 'three'
import { buildVex, poseVex } from '../models/vexMk1'
import { tube, type Rig } from '../models/kit'
import { HOLO_VERT } from './holoMaterial'

/**
 * ─── Dr. Vex, projected under his ship (owner, 2026-12-13) ──────────────────
 *
 * While the encore's ship hangs over the Crossing hall, its belly lens casts
 * Vex himself — the Mk-I, the machine Flux will face at the very end — big
 * and dark red below it, rubbing his claws at the hero: a mockery, and the
 * first look at the final boss.
 *
 * Dark, not glowing: an additive hologram goes pale pink against a bright
 * sky, so this one is drawn with ordinary blending, a deep red body that
 * brightens to crimson where the surface turns away (the silhouette reads in
 * one colour), scan lines and a band sweeping up through it, and a flicker.
 * A faint dark-red cone of light joins it to the lens. A depth-only pass first, so
 * only his outer surface shows: drawn see-through all the way, his inner
 * parts crossed through each other into a red tangle.
 *
 * The rig is built the first time the ship hangs there, not with the mission.
 */

/** How many times the boss's own size (2.2 m) the projection stands. */
export const HOLO_SCALE = 3.6
/** The body's deep red and its crimson rim. */
export const HOLO_DEEP = '#1a0205'
export const HOLO_RIM = '#6e0c1a'
/** The lens under the ship, in the ship's frame (`vexShipParts`). */
const LENS: [number, number, number] = [-0.5, -2.75, 0]
/** From the lens to the top of his head (m). */
const GAP = 0.9
/** The rig's origin sits this far under the top of his head (× scale). */
const HEAD = 1.45
/** …and the bottom of his thrusters this far under it (× scale). */
const FEET = 0.95

const FRAG = /* glsl */`
uniform vec3 uDeep;
uniform vec3 uRim;
uniform float uAlpha;
uniform float uTime;
varying vec3 vN;
varying vec3 vView;
varying float vY;
void main() {
  float f = 1.0 - abs(dot(normalize(vN), normalize(vView)));
  float rim = pow(f, 1.6);
  float scan = 0.84 + 0.16 * step(0.5, fract(vY * 2.5 - uTime * 1.4));
  float band = smoothstep(0.9, 1.0, fract(vY * 0.22 - uTime * 0.45));
  vec3 col = mix(uDeep, uRim, rim) * scan + uRim * band * 0.45;
  float a = (0.72 + 0.28 * rim + 0.2 * band) * scan * uAlpha;
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
  #include <colorspace_fragment>
}
`

const darkHolo = (deep: string, rim: string, time: { value: number }): ShaderMaterial =>
  new ShaderMaterial({
    uniforms: { uDeep: { value: new Color(deep) }, uRim: { value: new Color(rim) }, uAlpha: { value: 1 }, uTime: time },
    vertexShader: HOLO_VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    depthFunc: LessEqualDepth,
    blending: NormalBlending,
    side: FrontSide,
    toneMapped: false
  })

const _lens = new Vector3()

export class VexHologram {
  readonly root = new Group()
  private readonly rig: Rig
  private readonly body: ShaderMaterial
  private readonly glow: ShaderMaterial
  private readonly glass: MeshBasicMaterial
  private readonly depthMat: MeshBasicMaterial
  private readonly beam: Mesh
  private readonly beamGeo: BufferGeometry
  private readonly beamMat: MeshBasicMaterial
  private readonly time = { value: 0 }
  private t = 0

  constructor(private readonly scene: Scene) {
    this.rig = buildVex()
    this.body = darkHolo(HOLO_DEEP, HOLO_RIM, this.time)
    this.glow = darkHolo('#4a0610', '#c4142c', this.time)
    this.rig.mesh.material = [this.body, this.glow]
    // The depth pass: the same skinned body, drawn first, into depth only.
    this.depthMat = new MeshBasicMaterial({ colorWrite: false })
    const pre = new SkinnedMesh(this.rig.mesh.geometry, this.depthMat)
    pre.bind(this.rig.mesh.skeleton, this.rig.mesh.bindMatrix)
    pre.frustumCulled = false
    pre.renderOrder = 3
    this.rig.mesh.parent!.add(pre)
    // No ink line round a hologram; the cockpit glass is a faint red film.
    if (this.rig.outline) this.rig.outline.visible = false
    this.glass = new MeshBasicMaterial({ color: '#8a1020', transparent: true, opacity: 0.18, depthWrite: false })
    this.rig.root.traverse((o: Object3D) => { if (o instanceof Mesh && o.name === 'vexGlass') o.material = this.glass })
    this.rig.root.scale.setScalar(HOLO_SCALE)
    this.root.add(this.rig.root)
    // The cone of light, its top at the lens (y 0), one metre long (scaled).
    this.beamGeo = tube(0.2, 1, 1, 24)
    this.beamGeo.translate(0, -0.5, 0)
    this.beamMat = new MeshBasicMaterial({ color: '#7a0c1c', transparent: true, opacity: 0.2, depthWrite: false, side: DoubleSide, fog: false })
    this.beam = new Mesh(this.beamGeo, this.beamMat)
    this.beam.renderOrder = 5
    this.rig.mesh.renderOrder = 4
    this.scene.add(this.root, this.beam)
    this.root.visible = false
    this.beam.visible = false
  }

  /**
   * Each play step: under `ship`, turned to face Flux's eye at (`px`, `py`,
   * `pz`) and tipped down toward him (seen from straight below he is all
   * belly), shown
   * as much as `k` (0 gone … 1 whole: it rises out of the lens downward).
   */
  step(dt: number, ship: Object3D, k: number, px: number, py: number, pz: number): void {
    const on = k > 0.01
    this.root.visible = on
    this.beam.visible = on
    if (!on) return
    this.t += dt
    this.time.value = this.t
    const t = this.t
    ship.updateMatrixWorld()
    ship.localToWorld(_lens.set(LENS[0], LENS[1], LENS[2]))
    const S = HOLO_SCALE
    // Rising out of the lens downward: the head first, the rest under it.
    const y = _lens.y - GAP - HEAD * S * k
    this.root.position.set(_lens.x, y, _lens.z)
    const up = Math.atan2(y - py, Math.hypot(px - _lens.x, pz - _lens.z))
    this.root.rotation.set(Math.max(0, up) * 0.85, Math.atan2(px - _lens.x, pz - _lens.z), 0, 'YXZ')
    // A glitch now and then: a jolt sideways, squashed, dimmer.
    const g = Math.max(0, Math.sin(t * 7.3) * Math.sin(t * 2.1) - 0.82) * 5
    this.root.scale.set(1 + g * 0.18, k * (1 - g * 0.1), 1)
    this.root.position.x += g * 0.6 * Math.sin(t * 40)
    const flick = (0.88 + 0.12 * Math.sin(t * 31)) * (1 - g * 0.5)
    this.body.uniforms.uAlpha!.value = k * flick
    this.glow.uniforms.uAlpha!.value = k * flick
    this.glass.opacity = 0.18 * k
    // Scheming: claws up and rubbing, swelling and easing off in turns; his
    // skull in the dome bobs with the laugh.
    poseVex(this.rig, t, 'tele', 0.55 + 0.45 * Math.sin(t * 1.1))
    // The beam: from the lens down past his thrusters, wide enough to hold him.
    const len = GAP + (HEAD + FEET) * S * k
    this.beam.position.copy(_lens)
    this.beam.scale.set(1.5 * S, len, 1.5 * S)
    this.beamMat.opacity = 0.2 * k * flick
  }

  dispose(): void {
    this.root.removeFromParent()
    this.beam.removeFromParent()
    const o = this.rig.outline
    if (o && o.geometry !== this.rig.mesh.geometry) o.geometry.dispose()
    this.rig.mesh.geometry.dispose()
    this.rig.material.dispose()
    this.rig.glowMaterial.dispose()
    this.body.dispose()
    this.glow.dispose()
    this.glass.dispose()
    this.depthMat.dispose()
    this.beamGeo.dispose()
    this.beamMat.dispose()
  }
}
