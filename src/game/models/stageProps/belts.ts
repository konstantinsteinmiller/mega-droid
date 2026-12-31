import { BufferAttribute, BufferGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, ShaderMaterial, Sphere, UniformsLib, Vector3, type IUniform } from 'three'
import { TELL_GLSL } from '../../fx/floorTell'
import { CELL, type BeltHall } from '../../world/levelGen'
import { bbox, merge, openPost, paint, plate, topDisc, xform } from '../kit'
import { block } from '../beam'
import { outlineMat, toonVC } from '../toon'
import { buildWallTarget } from './wallTarget'

/**
 * The belt hall's belts, lamp and parcels (#255, `sim/stages/belts.ts`).
 *
 * The belts ARE the floor there (`climbMesh.ts` lays none under them): ribbed
 * rubber between steel edges, and on it the arrows of every lane in the game
 * (`fx/floorTell.ts`'s pen), running at the belt's own speed. A lane that
 * carries him on is green, one that carries him back is amber; the ring is
 * pale: it goes round either way; the loop of the blue switches is blue as
 * they are. All belts are one mesh.
 */

export const BELT_ON = '#4dff9a'
export const BELT_BACK = '#ffb02e'
export const BELT_ROUND = '#a9d4ff'
/** The loop the blue switches ride on, and they themselves. */
export const BELT_RIDE = '#4fa8ff'

const H = CELL / 2

const VERT = /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute vec4 lay;
attribute vec2 belt;
uniform float uRun[6];   // metres run so far: four lanes, the ring, the loop
uniform float uWay[6];   // the way each runs now, -1 .. 1 (2: its own way, but against him)
varying vec2 vW;
varying vec4 vLay;
varying vec2 vBelt;
varying vec2 vNow;
void main() {
  int n = int(belt.x + 0.5);
  vNow = vec2(uRun[n], uWay[n]);
  vW = position.xz;
  vLay = lay;
  vBelt = belt;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`
const FRAG = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform vec3 uOn;
uniform vec3 uBack;
uniform vec3 uRound;
uniform vec3 uRide;
varying vec2 vW;
varying vec4 vLay;       // the cell's middle (a corner's: its pivot), its way
varying vec2 vBelt;      // which run; 1 a corner of a ring
varying vec2 vNow;       // …and how far it has run, and which way
${TELL_GLSL}
const vec3 RUBBER = vec3(0.026, 0.031, 0.055);
const vec3 RIB = vec3(0.058, 0.068, 0.108);
const vec3 STEEL = vec3(0.300, 0.335, 0.420);
void main() {
  vec2 p = vW - vLay.xy;
  float n = vBelt.x;
  float run = vNow.x;
  float way = vNow.y;
  // Across the belt (0 its middle), along it (m, whole at every cell's edge)
  float across = dot(p, vec2(-vLay.w, vLay.z));
  float along = dot(vW, vLay.zw);
  float far = -9.0;
  if (vBelt.y > 0.5) {
    float r = length(p);
    across = r - ${H.toFixed(2)};
    float a = abs(atan(p.x * vLay.w - p.y * vLay.z, dot(p, vLay.zw)));
    along = a / 1.5707963 * ${CELL.toFixed(2)};
    far = r - ${CELL.toFixed(2)};
  }
  float px = max(fwidth(across), 0.0005) * 0.7;
  float py = max(max(abs(dFdx(p.x)) + abs(dFdy(p.x)), abs(dFdx(p.y)) + abs(dFdy(p.y))), 0.0005) * 0.7;
  float x = abs(across);
  float s = along - run;
  // Ribs, gone where they are finer than a pixel
  float rib = abs(fract(s / 0.375) - 0.5) * 0.375;
  vec3 c = mix(RUBBER, RIB, mix(0.5, tellCover(rib - 0.07, py), clamp(1.6 - py * 14.0, 0.0, 1.0)));
  vec3 lit = n > 4.5 ? uRide : n > 3.5 ? uRound : way > 0.0 && way < 1.5 ? uOn : uBack;
  // As a belt turns round it stands still a blink, and its light dips
  float glow = 0.35 + 0.65 * smoothstep(0.0, 0.55, abs(way));
  lit *= glow;
  float dir = way < 0.0 ? -1.0 : 1.0;
  float v = (fract((s * dir + x * 0.7) / 1.5) - 0.5) * 1.5;
  float chev = max(abs(v) - 0.17, x - 0.78) * 0.82;
  float cx = max(px, py);
  c = mix(c, TELL_INK, tellCover(chev - 0.05, cx) * 0.85);
  c = mix(c, lit, tellCover(chev, cx));
  // A line of the same light down each side, then the steel edge
  float side = abs(x - 1.17) - 0.035;
  c = mix(c, TELL_INK, tellCover(1.22 - x, px));
  c = mix(c, lit, tellCover(side, px) * 0.9);
  c = mix(c, STEEL, tellCover(1.30 - x, px));
  // (Past a corner's outer edge, and the seam to the next belt)
  c = mix(c, STEEL, step(0.0, far));
  c = mix(c, TELL_INK, tellCover(1.475 - x, px) * (1.0 - step(0.0, far)) * 0.8);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`

export const RUN_RING = 4
export const RUN_LOOP = 5

export interface BeltFloor {
  mesh: Mesh<BufferGeometry, ShaderMaterial>
  /** Metres run and way now of up to four lanes, the ring (`RUN_RING`) and the loop (`RUN_LOOP`). */
  run: number[]
  way: number[]
}

/** Which way a ring runs at a cell of it with the lamp as it first stands
 *  (clockwise on the map), and a corner's pivot; null off the ring. */
export const ringAt = (h: { ring: BeltHall['ring'] }, i: number, j: number): { dx: number; dz: number; px?: number; pz?: number } | null => {
  const { i0, j0, i1, j1 } = h.ring
  if (i < i0 || i > i1 || j < j0 || j > j1) return null
  const [w, e, n, s] = [i === i0, i === i1, j === j0, j === j1]
  if (!w && !e && !n && !s) return null
  // A corner starts out the way the side before it runs
  if (n && w) return { dx: 0, dz: -1, px: (i + 1) * CELL, pz: (j + 1) * CELL }
  if (n && e) return { dx: 1, dz: 0, px: i * CELL, pz: (j + 1) * CELL }
  if (s && e) return { dx: 0, dz: 1, px: i * CELL, pz: j * CELL }
  if (s && w) return { dx: -1, dz: 0, px: (i + 1) * CELL, pz: j * CELL }
  return n ? { dx: 1, dz: 0 } : e ? { dx: 0, dz: 1 } : s ? { dx: -1, dz: 0 } : { dx: 0, dz: -1 }
}

/** Every belt of the hall over floor `y`, one mesh in the map's own metres. */
export const buildBeltFloor = (h: BeltHall, y: number): BeltFloor => {
  const pos: number[] = []
  const lay: number[] = []
  const belt: number[] = []
  const idx: number[] = []
  const put = (i: number, j: number, cx: number, cz: number, dx: number, dz: number, n: number, corner: number): void => {
    const at = pos.length / 3
    for (const [u, v] of [[0, 0], [0, 1], [1, 1], [1, 0]] as const) {
      pos.push((i + u) * CELL, y, (j + v) * CELL)
      lay.push(cx, cz, dx, dz)
      belt.push(n, corner)
    }
    idx.push(at, at + 1, at + 2, at, at + 2, at + 3)
  }
  h.lanes.forEach((l, n) => {
    for (let j = l.j0; j <= l.j1; j++) for (let i = l.i0; i <= l.i1; i++) put(i, j, (i + 0.5) * CELL, (j + 0.5) * CELL, l.dx, l.dz, n, 0)
  })
  for (const [ring, n] of [[h.ring, RUN_RING], [h.loop, RUN_LOOP]] as const) {
    if (!ring) continue
    for (let j = ring.j0; j <= ring.j1; j++) {
      for (let i = ring.i0; i <= ring.i1; i++) {
        const r = ringAt({ ring }, i, j)
        if (!r) continue
        if (r.px === undefined) put(i, j, (i + 0.5) * CELL, (j + 0.5) * CELL, r.dx, r.dz, n, 0)
        // From the pivot to where a corner begins: a quarter turn back from its way
        else put(i, j, r.px, r.pz!, r.dz, -r.dx, n, 1)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(pos.map((_, k) => (k % 3 === 1 ? 1 : 0))), 3))
  g.setAttribute('lay', new BufferAttribute(new Float32Array(lay), 4))
  g.setAttribute('belt', new BufferAttribute(new Float32Array(belt), 2))
  g.setIndex(idx)
  const run = [0, 0, 0, 0, 0, 0]
  const way = [1, 1, 1, 1, 1, 1]
  const u: Record<string, IUniform> = {
    ...UniformsLib.fog,
    fogColor: { value: new Color() }, fogNear: { value: 1 }, fogFar: { value: 2000 }, fogDensity: { value: 0 },
    uRun: { value: run }, uWay: { value: way },
    uOn: { value: new Color(BELT_ON) }, uBack: { value: new Color(BELT_BACK) }, uRound: { value: new Color(BELT_ROUND) }, uRide: { value: new Color(BELT_RIDE) }
  }
  const mesh = new Mesh(g, new ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, toneMapped: false, fog: true }))
  mesh.name = 'belts'
  return { mesh, run, way }
}

// ─── The lamp ───────────────────────────────────────────────────────────────

/** Its size over a wall switch's, and its middle over the block it stands on (m). */
export const LAMP_SCALE = 1.5
export const LAMP_UP = 1.08

export interface BeltLamp {
  root: Group
  /** The plate: turned toward Flux, so it reads as a target from everywhere. */
  head: Group
  ring: ReturnType<typeof buildWallTarget>['ring']
}

/** The sorter's lamp: a drum on the block, its big plate on a swivel (origin: the block's top). */
export const buildBeltLamp = (): BeltLamp => {
  const root = new Group()
  const g = merge([
    xform(paint(topDisc(1.15, 0.2, 12, 0.06), '#3f465c'), [0, -0.01, 0]),
    xform(paint(topDisc(0.85, 0.07, 12, 0.03), '#ffb81f'), [0, 0.18, 0]),
    xform(paint(topDisc(0.78, 0.2, 12, 0.06), '#6b7389'), [0, 0.16, 0]),
    xform(paint(openPost(0.34, 0.9, 0.34), '#4d566e'), [0, 0.7, 0])
  ])
  const o = new Mesh(g, outlineMat(0.03))
  o.renderOrder = -1
  root.add(new Mesh(g, toonVC()), o)
  const t = buildWallTarget('turn', BELT_BACK)
  t.root.scale.setScalar(LAMP_SCALE)
  t.root.position.z = 0.2
  const head = new Group()
  head.position.y = LAMP_UP
  head.add(t.root)
  root.add(head)
  return { root, head, ring: t.ring }
}

// ─── The riding switches ─────────────────────────────────────────────────────

/** A riding switch's plate over its belt (m), and its size over a wall switch's. */
export const RIDER_UP = 1.32
export const RIDER_SCALE = 1.05

export interface BeltRider {
  root: Group
  /** Turned toward Flux as the lamp is. */
  head: Group
  ring: ReturnType<typeof buildWallTarget>['ring']
}

/** A blue switch on a parcel's sled (origin: the belt under it): a post, a plate with the power sign. */
export const buildBeltRider = (): BeltRider => {
  const root = new Group()
  const g = merge([
    xform(block(1.0, 0.2, 1.0, 0.12, '#2c3f78', 'Y'), [0, 0.16, 0]),
    xform(paint(topDisc(0.34, 0.14, 8, 0.05), '#7d8dbd'), [0, 0.255, 0]),
    xform(paint(openPost(0.22, 0.62, 0.22), '#4d566e'), [0, 0.68, 0]),
    ...[-1, 1].map(s => plate(0.16, 0.1, 1.06, '#ffd84d', [0.36 * s, 0.24, 0], 'xXYzZ'))
  ])
  const o = new Mesh(g, outlineMat(0.025))
  o.renderOrder = -1
  root.add(new Mesh(g, toonVC()), o)
  const t = buildWallTarget('power', BELT_RIDE)
  t.root.scale.setScalar(RIDER_SCALE)
  t.root.position.z = 0.14
  const head = new Group()
  head.position.y = RIDER_UP
  head.add(t.root)
  root.add(head)
  return { root, head, ring: t.ring }
}

// ─── Parcels ────────────────────────────────────────────────────────────────

/** Half a riding parcel's width (m). */
export const PARCEL_R = 0.38

const parcel = (w: number, h: number, d: number, at: [number, number, number], yaw: number, hex: string, tape: string): BufferGeometry[] => [
  // Cut corners, no underside; its tape stands proud of it, over the top and
  // down front and back: 28 triangles (owner, 2026-12-29: 160)
  xform(block(w, h, d, 0.07, hex, 'Y'), [at[0], at[1] + h / 2, at[2]], [0, yaw, 0]),
  plate(w * 0.2, h, d + 0.03, tape, [at[0], at[1] + h / 2 + 0.015, at[2]], 'YzZ', [0, yaw, 0])
]

let ride: BufferGeometry | null = null
const _m = new Matrix4()

/** The parcels that ride the ring, bolts in them: `n` at most, two draws. */
export class RidingParcels {
  readonly root = new Group()
  private readonly meshes: InstancedMesh[]
  private used = 0

  /** `x`, `z`, `r`: the circle none of them leaves (m). `load`: something else than a parcel. */
  constructor(n: number, x: number, y: number, z: number, r: number, load?: BufferGeometry) {
    ride ??= merge(parcel(PARCEL_R * 2, 0.58, PARCEL_R * 2, [0, 0.02, 0], 0, '#e2a55c', '#fff3d0'))
    const geo = load ?? ride
    const ink = new InstancedMesh(geo, outlineMat(0.025), n)
    ink.renderOrder = -1
    this.meshes = [new InstancedMesh(geo, toonVC(), n), ink]
    for (const m of this.meshes) {
      m.count = 0
      m.boundingSphere = new Sphere(new Vector3(x, y, z), r + 1)
      this.root.add(m)
    }
  }

  begin(): void {
    this.used = 0
  }

  put(x: number, y: number, z: number, yaw: number): void {
    _m.makeRotationY(yaw).setPosition(x, y, z)
    for (const m of this.meshes) m.setMatrixAt(this.used, _m)
    this.used++
  }

  end(): void {
    for (const m of this.meshes) {
      m.count = this.used
      m.visible = this.used > 0
      m.instanceMatrix.needsUpdate = true
    }
  }
}

/** Parcels waiting on the blocks beside the belts, one mesh. */
export const buildParcelStacks = (at: ReadonlyArray<{ x: number; y: number; z: number }>): Group => {
  const root = new Group()
  root.name = 'parcelStacks'
  if (!at.length) return root
  const parts: BufferGeometry[] = []
  at.forEach((p, n) => {
    const t = (n * 7) % 5
    const yaw = 0.12 * (t - 2)
    parts.push(...parcel(1.3, 0.8, 1.1, [p.x - 0.45, p.y - 0.02, p.z + 0.35], yaw, '#c98a4a', '#f2dcae'))
    parts.push(...parcel(0.85, 0.6, 0.85, [p.x + 0.72, p.y - 0.02, p.z - 0.45], -yaw * 2 + 0.2, '#e2a55c', '#ff7f5c'))
    if (t !== 1) parts.push(...parcel(0.75, 0.5, 0.7, [p.x - 0.4, p.y + 0.77, p.z + 0.32], 0.5 - yaw, '#d99b55', '#7fd8ff'))
  })
  const g = merge(parts)
  const o = new Mesh(g, outlineMat(0.03))
  o.renderOrder = -1
  root.add(new Mesh(g, toonVC()), o)
  return root
}
