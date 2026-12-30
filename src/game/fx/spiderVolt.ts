import {
  BufferAttribute, CircleGeometry, Group, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3, type BufferGeometry, type Color
} from 'three'
import { sceneQuality } from '../engine/quality'
import { carve } from '../models/carve'
import { merge, paint, rcyl, sph, staticProp, tagOutlinePull, type Rig } from '../models/kit'
import { glowVC, outlineMat, toonVC } from '../models/toon'
import { arcGeometry, arcMaterial, arcTime, buildArcs } from './arcs'

/**
 * ─── The Arc Spider's lightning and webs ─────────────────────────────────────
 *
 * The Volt Master's lightning (`arcs.ts`: its white heart, its cyan and
 * violet, its strikes), where the spider has it: the fence between its pylons
 * (`fence`), a bolt that leaps and dies (`strike`), the thread it comes down on
 * (`thread`). Its pylons are its own coil, stood on end on a steel foot
 * (`pylon`; drawn in code: a copper post). Its webs are spun, thread by
 * thread, by the shader (`web`), out of a ball of the same thread (`ball`).
 */

/** The most pylons, lines between them, balls in the air and webs at once. */
export const PYLONS = 3
const LINES = 3
const STRIKES = 4
/** Threads its brood comes down on, or its bolts are about to. */
export const THREADS = 4
export const BALLS = 3
export const WEBS = 6
/** A pylon's drawn column (m): how thick it is, how high, and its lens, where the lightning leaves it. */
export const PYLON_R = 0.34
export const PYLON_TOP = 1.29
const LENS = 1.16
const FOOT = 0.26
/** From how high it drops (m), and how deep it sinks when it is done. */
const DROP = 7
/** How long a bolt that leaps hangs in the air (s). */
const STRIKE_S = 0.24
/** A web lies this far over the floor (m), each a hair over the last. */
const WEB_UP = 0.035
const BALL_R = 0.2

// ─── The lightning ───────────────────────────────────────────────────────────

const PIECES = 16
/** `uLive` 0: the warning, one thin thread that flickers; 1: the fence.
 *  aA: 0 a strand lens to lens, 1 one lower down, 2 a leap to the floor (where along it, how far to the side); a random. */
const LINE_VERT = /* glsl */`
uniform vec3 uA;
uniform vec3 uB;
uniform float uFloor;
uniform float uPower;
uniform float uLive;
attribute vec4 aArc; // which ribbon, how far along it, side, one piece
attribute vec4 aA;
attribute vec4 aB;
float seed;
vec3 path(float t) {
  float i = floor(t / aArc.w + 0.5);
  float len = length(uB - uA);
  vec3 jag = way(seed + i * 5.3);
  if (aA.x > 1.5) {
    // Down to the floor, beside the line
    vec3 on = mix(uA, uB, aA.y);
    vec3 d = (uB - uA) / max(0.01, len);
    vec3 foot = vec3(on.x - d.z * aA.z, uFloor + 0.03, on.z + d.x * aA.z) + d * (rnd(seed) - 0.5) * 0.7;
    return mix(on, foot, t) + jag * 0.13 * min(1.0, 4.0 * min(t, 1.0 - t));
  }
  float tied = min(1.0, 7.0 * min(t, 1.0 - t));
  vec3 p = mix(uA, uB, t);
  if (aA.x > 0.5) p.y = mix(p.y, uFloor, 0.62);
  return p + jag * tied * mix(0.035, min(0.24, 0.06 + len * 0.03), uLive);
}
void main() {
  float strike = mod(floor(uTime * (16.0 + 5.0 * aB.x) + aArc.x * 0.37), 83.0);
  seed = aArc.x * 3.1 + strike * 1.31;
  float power = uPower;
  if (aArc.x > 0.5) power *= uLive;
  if (aA.x > 1.5) power *= rnd(seed + 4.4) < 0.45 ? 0.0 : 1.0;
  else power *= mix(0.35 + 0.65 * rnd(seed + 2.2), 1.0, uLive);
  float w = aA.x > 1.5 ? 0.05 * (1.0 - 0.6 * aArc.y) : mix(0.045, aArc.x < 0.5 ? 0.13 : 0.08, uLive);
  bool last = aArc.y > 1.0 - aArc.w * 0.5;
  vec3 a = (viewMatrix * vec4(path(aArc.y), 1.0)).xyz;
  vec3 b = (viewMatrix * vec4(path(last ? aArc.y - aArc.w : aArc.y + aArc.w), 1.0)).xyz;
  if (last) b = a * 2.0 - b;
  ribbon(a, b, aArc.z, w, power);
}
`

/** `low`: with a strand near the floor (a fence; a bolt has none). */
const lineGeometry = (leaps: number, low: boolean): BufferGeometry => {
  const list: Array<readonly [readonly number[], readonly number[]]> = [
    [[0, 0, 0, 0], [0.2, 0, 0, 0]], [[0, 0, 0, 0], [0.9, 0, 0, 0]], ...(low ? [[[1, 0, 0, 0], [0.5, 0, 0, 0]] as const] : [])
  ]
  const strands = list.length
  for (let k = 0; k < leaps; k++) list.push([[2, (k + 0.5) / leaps, (k % 2 ? 1 : -1) * 0.38, 0], [(k * 0.37) % 1, 0, 0, 0]])
  return arcGeometry(list, k => (k < strands ? PIECES : 5))
}

class Line {
  readonly mesh: Mesh
  readonly mat: ShaderMaterial
  readonly a: Vector3
  readonly b: Vector3
  left = 0

  constructor(geo: BufferGeometry, parent: Group) {
    this.mat = arcMaterial(LINE_VERT, { uA: { value: new Vector3() }, uB: { value: new Vector3() }, uFloor: { value: 0 }, uPower: { value: 0 }, uLive: { value: 0 } })
    this.a = this.mat.uniforms.uA!.value as Vector3
    this.b = this.mat.uniforms.uB!.value as Vector3
    this.mesh = new Mesh(geo, this.mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 7
    this.mesh.visible = false
    this.mesh.onBeforeRender = () => {
      this.mat.uniforms.uTime!.value = arcTime()
      this.mat.uniformsNeedUpdate = true
    }
    parent.add(this.mesh)
  }

  set(power: number, live: number, floor: number): void {
    this.mat.uniforms.uPower!.value = power
    this.mat.uniforms.uLive!.value = live
    this.mat.uniforms.uFloor!.value = floor
    this.mesh.visible = power > 0
  }
}

// The light it throws on the floor: as wide as it hurts
const POOL_VERT = /* glsl */`
varying vec2 vAt;
void main() {
  vAt = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`
const POOL_FRAG = /* glsl */`
uniform float uTime;
uniform float uPower;
uniform float uLong;
varying vec2 vAt;
float rnd(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
void main() {
  float s = abs(vAt.y * 2.0 - 1.0);
  float k = floor(vAt.x * uLong * 1.6) + floor(uTime * 14.0) * 7.0;
  float ends = smoothstep(0.0, 0.05, min(vAt.x, 1.0 - vAt.x));
  float a = (0.34 + 0.2 * rnd(k)) * (1.0 - smoothstep(0.35, 1.0, s)) + 0.5 * (1.0 - smoothstep(0.0, 0.05, abs(s - 0.86)));
  gl_FragColor = vec4(mix(vec3(0.16, 0.46, 1.0), vec3(0.62, 0.93, 1.0), 1.0 - s), a * ends * uPower);
  #include <colorspace_fragment>
}
`

// ─── The web ─────────────────────────────────────────────────────────────────

const WEB_VERT = /* glsl */`
varying vec2 vAt;
void main() {
  vAt = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`
const WEB_FRAG = /* glsl */`
uniform float uTime;
uniform float uSeed;
uniform float uSpun; // how far out it is spun (0..1)
uniform float uFade; // 1, and 0 when it is gone
varying vec2 vAt;
const float SPOKES = 11.0;
float hash(float n) { return fract(sin(n * 12.9898 + uSeed) * 43758.5453); }
// A thread w wide, d away: never thinner than a pixel, only fainter
float thread(float d, float w) {
  float px = max(fwidth(d), 1e-4);
  float half_ = max(w, px * 0.75);
  return (1.0 - smoothstep(half_ - px * 0.5, half_ + px, d)) * min(1.0, w / px + 0.35);
}
void main() {
  float r = length(vAt);
  float turn = atan(vAt.y, vAt.x) / 6.2831853 + 0.5;
  // Spokes, no two the same way apart
  float s = turn * SPOKES + 0.22 * sin(turn * 18.849556 + uSeed);
  float f = fract(s);
  float id = mod(floor(s), SPOKES);
  float spoke = min(f, 1.0 - f) / SPOKES * 6.2831853 * r;
  // The threads between them sag towards the middle; one long spiral
  float sag = 4.0 * f * (1.0 - f);
  float e = r * (1.0 + 0.20 * sag);
  float n = e * 7.5 + turn;
  float ring = abs(fract(n) - 0.5) / 7.5;
  // Its rim: the last thread, and the spokes that hold it reach beyond
  float rim = 0.90;
  float in_ = 1.0 - smoothstep(rim - 0.005, rim + 0.005, e);
  float hub = smoothstep(0.05, 0.10, r);
  float lines = max(thread(spoke, 0.011) * (1.0 - smoothstep(0.97, 1.0, r)), max(thread(ring, 0.008) * hub, 0.0) * in_);
  lines = max(lines, thread(abs(e - rim), 0.013));
  // Dew of light where they cross
  float knot = (1.0 - smoothstep(0.012, 0.034, length(vec2(spoke, ring)))) * in_ * hub;
  // Current: it runs out along the threads, and a field or two flashes
  float run = pow(0.5 + 0.5 * sin(r * 13.0 - uTime * 7.0 + id * 1.7), 6.0);
  float flash = step(0.86, hash(id + floor(uTime * 9.0) * 3.1));
  vec3 c = mix(vec3(0.44, 0.84, 1.0), vec3(1.0), clamp(0.35 + 0.6 * run + flash + knot, 0.0, 1.0));
  float a = max(lines * (0.72 + 0.28 * max(run, flash)), knot * 0.95);
  // A breath of a film, so it reads as a floor not to stand on
  float film = in_ * (0.13 + 0.10 * flash);
  c = mix(vec3(0.20, 0.42, 0.95), c, clamp(a / max(0.001, a + film), 0.0, 1.0));
  a = min(1.0, a + film * (1.0 - a));
  a *= 1.0 - smoothstep(uSpun - 0.06, uSpun, r);
  a *= smoothstep(0.0, 0.35, uFade * 1.35 - r * 0.6);
  if (a < 0.01) discard;
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}
`

const BALL_VERT = /* glsl */`
varying vec3 vP;
varying vec3 vN;
void main() {
  vP = normalize(position);
  vN = normalMatrix * normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`
const BALL_FRAG = /* glsl */`
varying vec3 vP;
varying vec3 vN;
// Thread wound round it, a skein over a skein, each its own way
float skein(vec3 way) { return abs(fract(dot(vP, normalize(way)) * 5.5) - 0.5) * 2.0; }
void main() {
  float a = skein(vec3(1.0, 0.35, 0.2));
  if (abs(dot(vP, normalize(vec3(0.8, -0.4, 0.5)))) < 0.42) a = skein(vec3(0.5, 0.2, -1.0));
  if (abs(dot(vP, normalize(vec3(-0.3, 1.0, 0.25)))) < 0.34) a = skein(vec3(-0.5, 0.1, 0.9) + vec3(0.6, 0.0, 0.9));
  if (abs(dot(vP, normalize(vec3(0.7, 0.6, -0.5)))) < 0.22) a = skein(vec3(0.2, -0.9, 0.5));
  float lit = 0.78 + 0.22 * normalize(vN).y;
  vec3 col = mix(vec3(0.24, 0.50, 0.92), vec3(0.88, 0.97, 1.0), smoothstep(0.12, 0.5, a)) * lit;
  // Its own dark edge, as everything here is inked
  col = mix(vec3(0.03, 0.06, 0.20), col, smoothstep(0.18, 0.34, normalize(vN).z));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`

// ─── The pylons ──────────────────────────────────────────────────────────────

const COIL = [/^(core|wind\d|hub|tailring|lens|claw\d)/] as const
const inkOf = (rig: Rig): number => ((rig.outline as Mesh | undefined)?.material as ShaderMaterial | undefined)?.uniforms?.uThickness?.value as number | undefined ?? 0.02

/** What a pylon stands on: a steel foot in hazard yellow, three spikes driven into the floor. */
const foot = (r: number): BufferGeometry[] => {
  const base = paint(rcyl(r, 0.13, 0.04, 10), '#59627a')
  base.translate(0, 0.075, 0)
  const band = paint(rcyl(r * 0.86, 0.1, 0.03, 10), '#f0b41e')
  band.translate(0, 0.17, 0)
  const neck = paint(rcyl(r * 0.6, 0.12, 0.03, 10), '#39415a')
  neck.translate(0, 0.24, 0)
  return [base, band, neck]
}

/** `g` with just what `ref` carries, to be one with it. */
const like = (ref: BufferGeometry, g: BufferGeometry): BufferGeometry => {
  const out = g.index ? g.toNonIndexed() : g.clone()
  for (const name of Object.keys(out.attributes)) if (!ref.attributes[name]) out.deleteAttribute(name)
  for (const [name, a] of Object.entries(ref.attributes)) {
    if (!out.attributes[name]) out.setAttribute(name, new BufferAttribute(new Float32Array(out.attributes.position!.count * a.itemSize), a.itemSize))
  }
  return out
}

/** Its own coil on end, its lens on top, on that foot: three draws; null: it is drawn in code. */
const coilOf = (rig: Rig): Group | null => {
  const c = carve(rig, 'abdomen', COIL)?.[0]
  if (!c) return null
  // (Its colours as its body wears them: `extra.light`)
  const by = rig.material.color as Color | undefined
  const col = c.toon.attributes.color
  if (by && col) for (let i = 0; i < col.count; i++) col.setXYZ(i, col.getX(i) * by.r, col.getY(i) * by.g, col.getZ(i) * by.b)
  for (const g of [c.toon, c.glow, c.hull]) g.rotateX(Math.PI / 2)
  c.toon.computeBoundingBox()
  c.glow.computeBoundingBox()
  const lo = Math.min(c.toon.boundingBox!.min.y, c.glow.boundingBox!.min.y)
  const hi = Math.max(c.toon.boundingBox!.max.y, c.glow.boundingBox!.max.y)
  const wide = c.toon.boundingBox!.max.x
  const [sx, sy] = [(PYLON_R - 0.05) / wide, (PYLON_TOP - 0.06 - FOOT) / (hi - lo)]
  const g = new Group()
  const ink = inkOf(rig)
  const base = foot(PYLON_R - 0.02)
  for (const b of base) tagOutlinePull(b, ink)
  for (const [geo, mat] of [[c.toon, toonVC()], [c.glow, glowVC()], [c.hull, outlineMat(ink)]] as const) {
    geo.translate(0, -lo, 0).scale(sx, sy, sx).translate(0, FOOT, 0)
    g.add(new Mesh(geo === c.glow ? geo : merge([geo, ...base.map(b => like(geo, b))]), mat))
  }
  g.children[g.children.length - 1]!.renderOrder = -1
  return g
}

const makePylons = (rig: Rig): Group[] => {
  let one = coilOf(rig)
  if (!one) {
    const post = paint(rcyl(0.11, 0.8, 0.03, 10), '#c9772f')
    post.translate(0, 0.62, 0)
    const top = paint(sph(0.17, 12, 8), '#86ecff')
    top.translate(0, PYLON_TOP - 0.17, 0)
    one = staticProp([...foot(PYLON_R - 0.02), post], [top], toonVC(), glowVC(), 0.02)
  }
  // (Its first draw is out of sight: `warmUp`)
  for (const m of one.children) m.frustumCulled = false
  return [one, ...Array.from({ length: PYLONS - 1 }, () => one.clone())]
}

export class SpiderVolt {
  readonly root = new Group()
  readonly pylons: Group[]
  private readonly lines: Line[]
  private readonly strikes: Line[]
  private readonly rope: Line
  private readonly threads: Line[]
  private readonly pools: Array<{ mesh: Mesh; mat: ShaderMaterial }> = []
  readonly webs: Array<{ mesh: Mesh; mat: ShaderMaterial }> = []
  private readonly balls: Group[] = []
  private readonly low = sceneQuality() === 'low'
  /** Drawn once out of sight, so nothing is compiled in the fight. */
  private warm = 2

  constructor(rig: Rig) {
    this.pylons = makePylons(rig)
    this.root.add(...this.pylons)
    const geo = lineGeometry(this.low ? 6 : 12, true)
    const bolt = lineGeometry(1, false)
    this.lines = Array.from({ length: LINES }, () => new Line(geo, this.root))
    this.strikes = Array.from({ length: STRIKES }, () => new Line(bolt, this.root))
    this.rope = new Line(bolt, this.root)
    this.threads = Array.from({ length: THREADS }, () => new Line(bolt, this.root))
    const strip = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    for (let k = 0; k < LINES; k++) {
      const mat = new ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uPower: { value: 0 }, uLong: { value: 1 } }, vertexShader: POOL_VERT, fragmentShader: POOL_FRAG,
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
      })
      this.pools.push({ mesh: this.flat(strip, mat), mat })
    }
    const disc = new CircleGeometry(1, 36)
    for (let k = 0; k < WEBS; k++) {
      const mat = new ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uSeed: { value: k * 1.7 }, uSpun: { value: 0 }, uFade: { value: 0 } }, vertexShader: WEB_VERT, fragmentShader: WEB_FRAG,
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
      })
      const mesh = this.flat(disc, mat)
      mesh.rotation.x = -Math.PI / 2
      this.webs.push({ mesh, mat })
    }
    const ball = new SphereGeometry(BALL_R, 18, 12)
    const thread = new ShaderMaterial({ vertexShader: BALL_VERT, fragmentShader: BALL_FRAG })
    for (let k = 0; k < BALLS; k++) {
      const g = new Group()
      const m = new Mesh(ball, thread)
      m.frustumCulled = false
      g.add(m, buildArcs([{ x: 0, y: 0, z: 0, r: BALL_R, dx: 0, dy: 0, dz: 0, len: 0.22, n: this.low ? 3 : 6 }]))
      g.visible = false
      this.balls.push(g)
      this.root.add(g)
    }
    this.hidePylons()
  }

  private flat(geo: BufferGeometry, mat: ShaderMaterial): Mesh {
    const mesh = new Mesh(geo, mat)
    mesh.renderOrder = 1
    mesh.frustumCulled = false
    mesh.visible = false
    mesh.onBeforeRender = () => {
      mat.uniforms.uTime!.value = arcTime()
      mat.uniformsNeedUpdate = true
    }
    this.root.add(mesh)
    return mesh
  }

  /** Pylon `k` over the floor at `y`: `down` 0 (up in the air) … 1 (it stands), `sunk` 0 … 1 (gone into the floor). */
  pylon(k: number, x: number, y: number, z: number, down: number, sunk = 0): Group {
    const p = this.pylons[k]!
    p.visible = down > 0 && sunk < 1
    p.position.set(x, y + DROP * (1 - down) - (PYLON_TOP + 0.1) * sunk, z)
    p.rotation.y = k * 2.1
    return p
  }

  hidePylons(): void {
    for (const p of this.pylons) p.visible = false
    for (const l of this.lines) l.set(0, 0, 0)
    for (const p of this.pools) p.mesh.visible = false
  }

  /** The line from (ax, az) to (bx, bz), pylon to pylon: its warning (`live` 0) or the fence. */
  fence(k: number, ax: number, az: number, bx: number, bz: number, y: number, live: number, half: number, power = 1): void {
    const l = this.lines[k]!
    l.a.set(ax, y + LENS, az)
    l.b.set(bx, y + LENS, bz)
    l.set(power, live, y)
    const p = this.pools[k]!
    const len = Math.hypot(bx - ax, bz - az)
    p.mesh.visible = live > 0 && power > 0
    p.mesh.position.set((ax + bx) / 2, y + WEB_UP, (az + bz) / 2)
    p.mesh.rotation.y = -Math.atan2(bz - az, bx - ax)
    p.mesh.scale.set(len, 1, half * 2)
    p.mat.uniforms.uPower!.value = live * power
    p.mat.uniforms.uLong!.value = len
  }

  /** A bolt from one place to another, there at once and gone in a quarter of a second. */
  strike(ax: number, ay: number, az: number, bx: number, by: number, bz: number, floor: number): void {
    const s = this.strikes.reduce((p, q) => (q.left < p.left ? q : p))
    s.a.set(ax, ay, az)
    s.b.set(bx, by, bz)
    s.left = STRIKE_S
    s.set(1, 0.6, floor)
  }

  /** The thread it hangs on, from the ceiling (`top`) to (x, y, z). */
  thread(x: number, y: number, z: number, top: number, power: number): void {
    this.rope.a.set(x, top, z)
    this.rope.b.set(x, y, z)
    this.rope.set(power, 0, y)
  }

  /** The same thread shot out along the floor, from its jaws to (bx, by, bz). */
  cord(ax: number, ay: number, az: number, bx: number, by: number, bz: number, power: number, live = 0): void {
    this.rope.a.set(ax, ay, az)
    this.rope.b.set(bx, by, bz)
    this.rope.set(power, live, Math.min(ay, by) - 1)
  }

  /** Thread `k` from its coil to what it lets down on it; `power` 0: none. */
  dangle(k: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, power: number): void {
    const l = this.threads[k]
    if (!l) return
    l.a.set(ax, ay, az)
    l.b.set(bx, by, bz)
    l.set(power, 0, Math.min(ay, by) - 1)
  }

  /** Ball `k` at (x, y, z), turned by `spin`; not there: `null`. */
  ball(k: number, at: readonly [number, number, number] | null, spin = 0): void {
    const b = this.balls[k]
    if (!b) return
    b.visible = !!at
    if (!at) return
    b.position.set(...at)
    b.rotation.set(spin, spin * 0.6, 0)
  }

  /** Web `k`, `r` m wide on the floor at `y`: `spun` 0..1 from its middle out, `fade` 1..0 at its end. */
  web(k: number, x: number, y: number, z: number, r: number, spun: number, fade: number): void {
    const q = this.webs[k]!
    q.mesh.visible = fade > 0
    q.mesh.position.set(x, y + WEB_UP + k * 0.004, z)
    q.mesh.rotation.z = k * 1.9 + x
    q.mesh.scale.setScalar(r)
    q.mat.uniforms.uSpun!.value = spun * 1.08
    q.mat.uniforms.uFade!.value = fade
  }

  hideWeb(k: number): void {
    this.webs[k]!.mesh.visible = false
  }

  /** Everything gone, at once. */
  clear(): void {
    this.hidePylons()
    for (const s of [...this.strikes, this.rope, ...this.threads]) { s.left = 0; s.set(0, 0, 0) }
    for (const w of this.webs) w.mesh.visible = false
    for (const b of this.balls) b.visible = false
  }

  update(dt: number): void {
    for (const s of this.strikes) {
      if (s.left <= 0) continue
      s.left -= dt
      s.mat.uniforms.uPower!.value = Math.min(1, Math.max(0, s.left) / (STRIKE_S * 0.6))
      s.mesh.visible = s.left > 0
    }
    if (this.warm > 0) this.warmUp(--this.warm > 0)
  }

  private warmUp(on: boolean): void {
    if (!on) return this.clear()
    this.pylon(0, 0, -50, 0, 1)
    this.fence(0, 0, 0, 1, 0, -50, 1, 0.4)
    this.web(0, 0, -50, 0, 1, 1, 1)
    this.ball(0, [0, -50, 0])
  }
}
