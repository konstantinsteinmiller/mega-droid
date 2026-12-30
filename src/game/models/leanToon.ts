import {
  MeshToonMaterial, NoColorSpace, type Color, type MeshToonMaterialParameters, type Texture, type WebGLProgramParametersWithUniforms
} from 'three'
import { deviceClass, deviceRenderer } from '@/use/deviceProfile'
import { perfFlag } from '@/use/perfVariants'

/**
 * ─── The toon light, worked out per corner instead of per pixel ──────────────
 *
 * three.js lights a toon surface in the fragment shader: for every pixel it
 * normalises the normal, runs its light loops and looks the band up in a
 * texture. On a budget phone's GPU that was a third of the picture's cost
 * (perf 2026-12-27). But the level is flat faces under one sun and one sky:
 * the angle to them is the same all over a face.
 *
 * So a weak device works the ANGLES out per vertex and hands them down; the
 * pixel only picks its band. A flat face comes out identical; on a round part
 * the band's edge still falls inside the face (the angle is interpolated, not
 * the colour), so it stays as crisp. The lights stay live: a stage that dims
 * its sun needs nothing rebaked.
 *
 * Knows what the game's scenes hold: a sky light, up to two suns, an ambient
 * light. No point or spot lights, no shadow maps.
 */

const PIN_PIXEL = perfFlag('light-pixel')
const PIN_VERTEX = perfFlag('light-vertex')
let lean: boolean | null = null
/** Does this device light per vertex? One answer for the whole session: a
 *  change in mid-play would compile every material again. */
export const leanLight = (): boolean => (lean ??= !PIN_PIXEL && (PIN_VERTEX || deviceClass() === 'weak'))

const VERT_PARS = /* glsl */`
#include <lights_pars_begin>
varying vec3 vLean;
`
const VERT = /* glsl */`
#include <defaultnormal_vertex>
{
  vec3 leanN = normalize(transformedNormal);
  vLean = vec3(0.0);
  #if NUM_DIR_LIGHTS > 0
    vLean.x = dot(leanN, directionalLights[0].direction);
  #endif
  #if NUM_DIR_LIGHTS > 1
    vLean.y = dot(leanN, directionalLights[1].direction);
  #endif
  #if NUM_HEMI_LIGHTS > 0
    vLean.z = dot(leanN, hemisphereLights[0].direction);
  #endif
}
`
// The four bands are the ramp's texels (toonRamp): 128, 190, 236, 255.
const BAND = /* glsl */`
float leanBand(const in float c) {
  return c < 0.0 ? (c < -0.5 ? 0.50196 : 0.74510) : (c < 0.5 ? 0.92549 : 1.0);
}
`
const FRAG_PARS = /* glsl */`
#include <lights_toon_pars_fragment>
varying vec3 vLean;
${BAND}`
const FRAG = /* glsl */`
{
  vec3 lean = vLean;
  #ifdef DOUBLE_SIDED
    lean *= gl_FrontFacing ? 1.0 : -1.0;
  #endif
  vec3 lit = ambientLightColor;
  #if NUM_DIR_LIGHTS > 0
    lit += leanBand(lean.x) * directionalLights[0].color;
  #endif
  #if NUM_DIR_LIGHTS > 1
    lit += leanBand(lean.y) * directionalLights[1].color;
  #endif
  #if NUM_HEMI_LIGHTS > 0
    lit += mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, 0.5 * lean.z + 0.5);
  #endif
  reflectedLight.directDiffuse = lit * RECIPROCAL_PI * diffuseColor.rgb;
}
`

/** The chunks of three's toon fragment shader the angles replace. */
const DROPPED = [
  'normal_fragment_begin', 'normal_fragment_maps', 'lights_fragment_begin', 'lights_fragment_maps', 'lights_fragment_end'
] as const

const put = (src: string, chunk: string, by: string): string => {
  const line = `#include <${chunk}>`
  if (!src.includes(line)) throw new Error(`leanToon: three.js no longer has ${line}`)
  return src.replace(line, () => by)
}

/** The shader pair, rewritten. (Exported for its test.) */
export const leanShaders = (s: { vertexShader: string; fragmentShader: string }): void => {
  s.vertexShader = put(put(s.vertexShader, 'common', '#include <common>' + VERT_PARS), 'defaultnormal_vertex', VERT)
  let f = put(put(s.fragmentShader, 'lights_toon_pars_fragment', FRAG_PARS), 'lights_toon_fragment', FRAG)
  for (const c of DROPPED) f = put(f, c, '')
  s.fragmentShader = f
}

/**
 * The same with a figure's glowing parts in it: `aLit` is 1 at a lit corner and 0
 * at a glowing one, which keeps its own colour times `glow` and takes no light and
 * no hit flash, as `rigGlow` draws it. One draw in place of two (`oneDraw.ts`).
 */
export const glowInOne = (m: LeanToonMaterial, glow: Color): void => {
  m.onBeforeCompile = (s) => {
    leanShaders(s)
    s.uniforms.uGlow = { value: glow }
    s.vertexShader = put(put(s.vertexShader, 'common', '#include <common>\nattribute float aLit;\nvarying float vLit;'), 'fog_vertex', '#include <fog_vertex>\nvLit = aLit;')
    s.fragmentShader = put(put(s.fragmentShader, 'common', '#include <common>\nuniform vec3 uGlow;\nvarying float vLit;'),
      'opaque_fragment', 'if (vLit < 0.5) outgoingLight = vColor.rgb * uGlow;\n#include <opaque_fragment>')
  }
  m.customProgramCacheKey = () => 'lean-toon-glow'
}

/** A class, not a patched instance: `clone()` keeps the shader (the scene
 *  copies and the morph and skin twins are clones). */
export class LeanToonMaterial extends MeshToonMaterial {
  override onBeforeCompile(s: WebGLProgramParametersWithUniforms): void { leanShaders(s) }
  override customProgramCacheKey(): string { return 'lean-toon' }
}

// ── Floors, walls and doors: flat faces with a texture ───────────────────────
//
// They fill most of the picture, so they go one step further: a flat face has
// ONE band, so its whole colour is worked out at its corners, already in the
// screen's gamma. In that space a product of two colours is still a product
// (above the first few of 255 steps), so the pixel reads the texture as it is
// stored, multiplies once and adds the fog: no light, no colour conversion.
// Not for round parts: there the band would smear across the face.
//
// Measured (perf 2026-12-27): 42 % less time a picture on a renderer limited by
// its arithmetic, as phone chips are; Intel's laptop chips read the texture
// slower from so short a shader (+6 to +20 %) and keep the light above.

const FLAT_VERT = /* glsl */`
#include <fog_vertex>
{
  vec3 leanN = normalize(transformedNormal);
  vec3 lit = ambientLightColor;
  #if NUM_DIR_LIGHTS > 0
    lit += leanBand(dot(leanN, directionalLights[0].direction)) * directionalLights[0].color;
  #endif
  #if NUM_DIR_LIGHTS > 1
    lit += leanBand(dot(leanN, directionalLights[1].direction)) * directionalLights[1].color;
  #endif
  #if NUM_HEMI_LIGHTS > 0
    lit += mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, 0.5 * dot(leanN, hemisphereLights[0].direction) + 0.5);
  #endif
  vShade = pow(vColor.rgb * lit * RECIPROCAL_PI, vec3(1.0 / 2.4));
}
`
const FLAT_FRAG = /* glsl */`
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
varying vec3 vShade;
void main() {
  // sRGB(a * b), with a's root in vShade and b as stored in the texture.
  gl_FragColor = vec4(vShade * (texture2D(map, vMapUv).rgb + 0.055) - 0.055, 1.0);
  #include <fog_fragment>
}
`
export const leanFlatShaders = (s: { vertexShader: string; fragmentShader: string }): void => {
  s.vertexShader = put(put(s.vertexShader, 'common', '#include <common>\n#include <lights_pars_begin>\nvarying vec3 vShade;' + BAND), 'fog_vertex', FLAT_VERT)
  s.fragmentShader = FLAT_FRAG
}

export class LeanFlatMaterial extends MeshToonMaterial {
  override onBeforeCompile(s: WebGLProgramParametersWithUniforms): void { leanFlatShaders(s) }
  override customProgramCacheKey(): string { return 'lean-flat' }
}

/** The level's vertex-coloured, textured material (`toonVCMap`). The lean one
 *  has its own copy of the texture, read without the sRGB conversion. */
export const flatToonMaterial = (p: MeshToonMaterialParameters & { map: Texture }): MeshToonMaterial => {
  if (!leanLight() || /intel/i.test(deviceRenderer())) return toonMaterial(p)
  const map = p.map.clone()
  map.colorSpace = NoColorSpace
  map.needsUpdate = true
  return new LeanFlatMaterial({ ...p, map })
}

/** Every other toon material of the game comes from here. */
export const toonMaterial = (p: MeshToonMaterialParameters): MeshToonMaterial =>
  leanLight() ? new LeanToonMaterial(p) : new MeshToonMaterial(p)
