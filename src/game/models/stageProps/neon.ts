import {
  AdditiveBlending, BoxGeometry, Color, DoubleSide, FrontSide, Group, Mesh, MeshBasicMaterial, NormalBlending,
  PlaneGeometry, ShaderMaterial, UniformsLib, Vector2, type BufferGeometry, type Side
} from 'three'
import { rbox, rcyl, torus, xform, paint, merge } from '../kit'
import { toonVC, outlineMat } from '../toon'

/**
 * The Blackout Boulevard's props (`sim/stages/neon.ts`):
 *
 *  - a bridge of light: a hard-light deck projected between two emitters
 *    under its ends, rails whose glow is its clock, a sheet of light under
 *    each side; solid only while lit. Dark, a dashed ghost of it stays (so a
 *    player still sees where it will be), charging back in from the ends;
 *  - a light switch: a round wall plate whose ring shows which group of its
 *    room's bridges is lit (magenta: group 0, cyan: group 1).
 */

export const NEON_A = '#ff3fd2'
export const NEON_B = '#3ff4ff'

/** Every bridge's pattern clock (s): the sim sets it once a frame. */
export const NEON_TIME = { value: 0 }

/** What the sim drives on a bridge each frame. */
export interface BridgeState {
  /** 1 = lit (solid), 0 = dark (only the dashed ghost of it). */
  level: { value: number }
  /** Lit: the share of its light still to go (the rails drain from both
   *  ends to the middle). Dark: how far it has charged back (the ghost's
   *  dashes fill in from the emitters). */
  timer: { value: number }
  /** 0..1: the stutter before it goes dark (rows tear, the light dips). */
  glitch: { value: number }
  /** 0..1 the power-on wave running in from the emitters; 1 = done. */
  wave: { value: number }
}

export interface BridgeMesh {
  root: Group
  u: BridgeState
  /** The emitters' lenses (the sim dims them with the bridge). */
  lens: MeshBasicMaterial
}

const CHUNKS_V = /* glsl */`
#include <common>
#include <fog_pars_vertex>
varying vec3 vP;
varying vec2 vUv;
void main() {
  vP = position;
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`

const HEAD_F = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform vec3 uColor;
uniform float uLevel;
uniform float uTimer;
uniform float uGlitch;
uniform float uWave;
uniform float uTime;
uniform vec2 uSize;
varying vec3 vP;
varying vec2 vUv;
float hash(float n) { return fract(sin(n) * 43758.5453); }
`

/**
 * The deck: one flat face (no back face and no second layer under it, so
 * nothing shows through or seams), drawn as hard light — a bright band
 * along each side, panel lines across, chevrons flowing in from both
 * emitters, a power-on wave; dark, a dashed outline that fills back in
 * from the ends as it charges. Mostly opaque: the sky under the gap no
 * longer shows through the floor.
 */
const DECK_F = HEAD_F + /* glsl */`
void main() {
  vec2 h = uSize * 0.5;
  vec2 p = vec2(vP.x, vP.z);
  // The stutter: rows slide sideways for a beat.
  float row = floor(p.y * 5.0 + floor(uTime * 6.0) * 3.1);
  p.x += uGlitch * 0.35 * (step(0.62, hash(row)) * 2.0 - 1.0) * step(0.5, hash(row + 7.0));
  float ax = abs(p.x);
  float az = abs(p.y);
  float side = h.y - az;
  float end = h.x - ax;
  // How far out from the middle the timer still reaches (both ends drain in).
  float reach = uTimer * h.x + 0.001;
  if (uLevel < 0.5) {
    // Dark: a dashed outline, charging back in from the emitters.
    float edge = 1.0 - smoothstep(0.05, 0.09, min(side, end));
    float dash = step(0.5, fract((p.x + p.y) * 1.6));
    float charged = step(h.x - uTimer * h.x - 0.001, ax);
    float a = edge * dash * mix(0.18, 0.6, charged) + 0.035;
    gl_FragColor = vec4(uColor * (0.5 + 0.6 * charged * edge), a);
  } else {
    float band = 1.0 - smoothstep(0.0, 0.3, side);
    float rim = 1.0 - smoothstep(0.0, 0.06, side);
    float endBand = 1.0 - smoothstep(0.0, 0.22, end);
    float panel = 1.0 - smoothstep(0.012, 0.03, abs(fract(p.x * 1.5) - 0.5) / 1.5);
    panel *= step(0.12, side);
    float f = fract(ax * 0.9 + az * 0.55 + uTime * 0.75);
    float chev = smoothstep(0.0, 0.05, f) * (1.0 - smoothstep(0.12, 0.2, f));
    float live = step(ax, reach);
    float scan = 0.94 + 0.06 * sin(p.x * 30.0 - uTime * 5.0);
    float wave = uWave < 1.0 ? (1.0 - smoothstep(0.0, 0.5, abs(ax - h.x * (1.0 - uWave)))) : 0.0;
    vec3 col = uColor * (0.48 + 0.28 * chev + 0.22 * panel) * scan;
    col += uColor * band * (0.35 + 0.45 * live);
    col += vec3(1.0) * (rim * (0.25 + 0.5 * live) + endBand * 0.18 + wave * 0.9);
    float a = 0.9 + 0.1 * max(band, endBand) + wave * 0.1;
    float dip = 1.0 - uGlitch * 0.4;
    gl_FragColor = vec4(col * dip, min(1.0, a) * mix(1.0, 0.75, uGlitch));
  }
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`

/** The side rails: solid light, their glow running from the middle out to
 *  where the timer still reaches — the bridge's clock, readable at a
 *  glance from either roof. */
const RAIL_F = HEAD_F + /* glsl */`
void main() {
  float ax = abs(vP.x);
  float live = step(ax, uTimer * uSize.x * 0.5 + 0.001);
  float lit = step(0.5, uLevel);
  float dip = 1.0 - uGlitch * 0.5;
  vec3 hot = mix(uColor, vec3(1.0), 0.45) * dip;
  vec3 col = mix(uColor * mix(0.16, 0.3, lit), hot, live * lit);
  col = mix(col, uColor * 0.8, live * (1.0 - lit));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`

/** Under each side, a sheet of light falling away into the gap — the
 *  bridge's thickness, fading out a metre down. Additive: it only adds. */
const CURTAIN_F = HEAD_F + /* glsl */`
void main() {
  float down = clamp(-vP.y / 0.9, 0.0, 1.0);
  float fade = pow(1.0 - down, 2.2);
  float lines = 0.65 + 0.35 * step(0.5, fract(vP.y * 9.0 + uTime * 1.6));
  float a = fade * lines * 0.55 * step(0.5, uLevel) * (1.0 - uGlitch * 0.5);
  gl_FragColor = vec4(uColor * a, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`

const shader = (frag: string, uniforms: Record<string, { value: unknown }>, o: { transparent?: boolean; additive?: boolean; side?: Side }) =>
  new ShaderMaterial({
    uniforms: { ...UniformsLib.fog, ...uniforms },
    vertexShader: CHUNKS_V,
    fragmentShader: frag,
    fog: true,
    transparent: !!o.transparent,
    depthWrite: !o.transparent,
    blending: o.additive ? AdditiveBlending : NormalBlending,
    side: o.side ?? FrontSide,
    toneMapped: false
  })

/** The emitter under one end of a bridge (local +X end; its back 2 cm short
 *  of the roof's cliff: clear of the wall's plane, and not into its mass). */
const emitterParts = (wid: number): { body: BufferGeometry[]; lens: BufferGeometry[] } => {
  const body: BufferGeometry[] = []
  const lens: BufferGeometry[] = []
  const w = wid - 0.3
  body.push(xform(paint(rbox(0.5, 0.36, w, 0.3), '#262a3a'), [0.05, -0.3, 0]))
  body.push(xform(paint(rbox(0.16, 0.44, w + 0.14, 0.4), '#3c4258'), [-0.18, -0.3, 0]))
  for (const s of [-1, 1]) {
    body.push(xform(paint(rcyl(0.06, 0.06, 0.02, 10), '#8a93ad'), [-0.27, -0.3, s * (w / 2 - 0.02)], [0, 0, Math.PI / 2]))
    body.push(xform(paint(rbox(0.3, 0.1, 0.12, 0.4), '#3c4258'), [0.12, -0.52, s * (w / 2 - 0.14)]))
  }
  // The lens: a slot of light across the inner face, sunk half into the
  // bezel (its back face inside the bezel, not on it).
  lens.push(xform(rbox(0.1, 0.12, w - 0.3, 0.3, 8, 6), [-0.27, -0.26, 0]))
  return { body, lens }
}

interface BridgeGeo { deck: BufferGeometry; rails: BufferGeometry; sheet: BufferGeometry; body: BufferGeometry | null; lens: BufferGeometry | null }

/** A bridge's geometry, built once per size and shared (a stage has a few
 *  sizes; a reload or a restart builds the same ones again). */
const geoCache = new Map<string, BridgeGeo>()

const bridgeGeo = (L: number, W: number, ends: [boolean, boolean]): BridgeGeo => {
  const key = `${L.toFixed(3)},${W.toFixed(3)},${+ends[0]}${+ends[1]}`
  const hit = geoCache.get(key)
  if (hit) return hit
  const deck = new PlaneGeometry(L, W, 1, 1)
  deck.rotateX(-Math.PI / 2)
  const rails: BufferGeometry[] = []
  for (const s of [-1, 1]) rails.push(xform(new BoxGeometry(L, 0.08, 0.09), [0, 0.005, s * (W / 2 - 0.045)]))
  const sheet: BufferGeometry[] = []
  for (const s of [-1, 1]) sheet.push(xform(new PlaneGeometry(L - 0.1, 0.9, 1, 1), [0, -0.475, s * (W / 2 - 0.045)]))
  const body: BufferGeometry[] = []
  const lens: BufferGeometry[] = []
  ends.forEach((on, k) => {
    if (!on) return
    const sx = k === 0 ? -1 : 1
    const e = emitterParts(W)
    // Local +X end; the −X one turned round.
    const r: [number, number, number] = [0, k === 0 ? Math.PI : 0, 0]
    for (const g of e.body) body.push(xform(g, [sx * (L / 2 - 0.29), 0, 0], r))
    for (const g of e.lens) lens.push(xform(g, [sx * (L / 2 - 0.29), 0, 0], r))
  })
  const out: BridgeGeo = {
    deck, rails: merge(rails), sheet: merge(sheet),
    body: body.length ? merge(body) : null, lens: lens.length ? merge(lens) : null
  }
  geoCache.set(key, out)
  return out
}

/**
 * A bridge of light `len` long (local X, the way across) and `wid` wide,
 * its top at the group's origin: the deck, two rails, a light sheet under
 * each side and an emitter under each end that meets a roof (`ends`: the
 * −X end, the +X end). The sim turns it to its axis.
 */
export const buildBridge = (len: number, wid: number, color: string, ends: [boolean, boolean] = [true, true]): BridgeMesh => {
  const root = new Group()
  const c = new Color(color)
  const u: BridgeState = { level: { value: 1 }, timer: { value: 1 }, glitch: { value: 0 }, wave: { value: 1 } }
  const L = len - 0.06
  const W = wid - 0.06
  const uni = {
    uColor: { value: c }, uLevel: u.level, uTimer: u.timer, uGlitch: u.glitch, uWave: u.wave,
    uTime: NEON_TIME, uSize: { value: new Vector2(L, W) }
  }
  const geo = bridgeGeo(L, W, ends)
  const deck = new Mesh(geo.deck, shader(DECK_F, uni, { transparent: true }))
  deck.renderOrder = 1
  root.add(deck)
  root.add(new Mesh(geo.rails, shader(RAIL_F, uni, {})))
  const curtain = new Mesh(geo.sheet, shader(CURTAIN_F, uni, { transparent: true, additive: true, side: DoubleSide }))
  curtain.renderOrder = 1
  root.add(curtain)
  const lensMat = new MeshBasicMaterial({ color: c.clone(), toneMapped: false })
  if (geo.body && geo.lens) {
    root.add(new Mesh(geo.body, toonVC()))
    const o = new Mesh(geo.body, outlineMat(0.02))
    o.renderOrder = -1
    root.add(o)
    root.add(new Mesh(geo.lens, lensMat))
  }
  return { root, u, lens: lensMat }
}

export interface SwitchMesh {
  root: Group
  ring: MeshBasicMaterial
}

let plateGeo: BufferGeometry | null = null

/** A light switch facing +Z. */
export const buildSwitch = (): SwitchMesh => {
  if (!plateGeo) {
    plateGeo = merge([
      xform(paint(rcyl(0.4, 0.1, 0.03, 24), '#20202e'), [0, 0, 0.05], [Math.PI / 2, 0, 0]),
      xform(paint(rbox(0.16, 0.32, 0.08, 0.3), '#d8dde8'), [0, 0.06, 0.12], [0.35, 0, 0])
    ])
  }
  const root = new Group()
  root.add(new Mesh(plateGeo, toonVC()))
  const o = new Mesh(plateGeo, outlineMat(0.02))
  o.renderOrder = -1
  root.add(o)
  const ring = new MeshBasicMaterial({ color: new Color(NEON_A), toneMapped: false })
  const r = new Mesh(torus(0.42, 0.045, 6, 28), ring)
  r.position.z = 0.12
  root.add(r)
  return { root, ring }
}
