import {
  WebGLRenderer, SRGBColorSpace, NoToneMapping, PerspectiveCamera, Vector2
} from 'three'
import { deviceClass } from '@/use/deviceProfile'
import { watchContextLoss } from './glContext'

/**
 * The one WebGL renderer, owned by a module singleton rather than by the
 * scene component.
 *
 * The loader (`useAssets.preloadAssets` → `boot.primeGame`) has to build the
 * first scene and compile its shaders WHILE the splash is up, and that is only
 * possible if the renderer exists before `GameScene.vue` mounts. So the canvas
 * is created here, detached, and the scene component simply adopts it into
 * its container when it mounts.
 */
let renderer: WebGLRenderer | null = null

/**
 * The canvas's pixel ratio: always the display's own ratio, EXCEPT on a weak
 * device that has been measured running under 15 fps in a mission (the
 * frame watchdog, `outlineWatch.ts`) on a display above 2.5x. Only then is
 * it capped at 2 (user
 * decision 2026-12-05: a 2.625x phone at 60 fps was drawn soft by a blanket
 * weak-device cap). The HUD and all text are DOM and stay sharp. Never below 1.
 */
export const WEAK_DPR_CAP = 2
/** Displays at or below this ratio are never capped, however slow. */
export const DPR_CAP_FLOOR = 2.5
export const pixelRatioFor = (deviceRatio: number, capped: boolean): number => {
  const native = Math.max(1, deviceRatio || 1)
  return capped && native > DPR_CAP_FLOOR ? WEAK_DPR_CAP : native
}

let ratioCapped = false
export const dprCap = (): number =>
  pixelRatioFor(window.devicePixelRatio || 1, ratioCapped)

/** The watchdog measured a slow weak device: draw at most 2x from now on.
 *  Returns whether that changed anything (false on a <= 2x display). */
export const capPixelRatio = (): boolean => {
  if (ratioCapped) return false
  ratioCapped = true
  if (!renderer) return false
  const dpr = dprCap()
  if (renderer.getPixelRatio() === dpr) return false
  const size = renderer.getSize(new Vector2())
  renderer.setPixelRatio(dpr)
  renderer.setSize(size.x, size.y, false)
  return true
}

export const getRenderer = (): WebGLRenderer => {
  if (renderer) return renderer
  const canvas = document.createElement('canvas')
  canvas.className = 'game-canvas'
  watchContextLoss(canvas)
  const dpr = dprCap()
  renderer = new WebGLRenderer({
    canvas,
    // MSAA only where it is cheap and visible: at DPR ≥ 1.5 the outlines are
    // already smooth, and on a weak GPU the extra samples cost real frames.
    antialias: dpr < 1.5 && deviceClass() !== 'weak',
    alpha: false,
    powerPreference: 'high-performance',
    stencil: false,
    preserveDrawingBuffer: false
  })
  // The info-log reads after every link are synchronous: each new program
  // stalls the main thread until the GPU has compiled it. Dev keeps them
  // (shader errors are worth seeing); a build does not pay for them.
  renderer.debug.checkShaderErrors = !import.meta.env.PROD
  renderer.setPixelRatio(dpr)
  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = NoToneMapping
  renderer.autoClear = false
  renderer.shadowMap.enabled = false
  renderer.info.autoReset = false
  const w = Math.max(1, window.innerWidth)
  const h = Math.max(1, window.innerHeight)
  renderer.setSize(w, h, false)
  return renderer
}

export const hasRenderer = (): boolean => renderer !== null

/**
 * Vertical FOV that keeps the HORIZONTAL field of view playable in portrait.
 *
 * A fixed 70° vertical FOV on a 9:19.5 phone leaves ~35° horizontally — a
 * tunnel in which an enemy one step to the side is off-screen. Blades solves
 * this by widening in portrait; we pin the horizontal FOV to at least 62° and
 * cap the vertical at 92° so it never fish-eyes.
 */
export const fovForAspect = (aspect: number): number => {
  const minHorizontal = 64 * Math.PI / 180
  const maxHorizontal = 92 * Math.PI / 180
  const baseVertical = 60
  const vFromMinH = 2 * Math.atan(Math.tan(minHorizontal / 2) / Math.max(0.2, aspect)) * 180 / Math.PI
  // On ultra-wide screens cap the HORIZONTAL fov too, or the edges fish-eye.
  const vFromMaxH = 2 * Math.atan(Math.tan(maxHorizontal / 2) / Math.max(0.2, aspect)) * 180 / Math.PI
  return Math.min(96, Math.max(baseVertical, vFromMinH), Math.max(40, vFromMaxH))
}

export const resizeRenderer = (camera: PerspectiveCamera, w: number, h: number): void => {
  const r = getRenderer()
  const width = Math.max(1, Math.floor(w))
  const height = Math.max(1, Math.floor(h))
  // Browser zoom or a move to another screen changes the ratio after boot.
  const dpr = dprCap()
  if (r.getPixelRatio() !== dpr) r.setPixelRatio(dpr)
  r.setSize(width, height, false)
  camera.aspect = width / height
  camera.fov = fovForAspect(camera.aspect)
  camera.updateProjectionMatrix()
}
