import { CanvasTexture, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderChunk, SRGBColorSpace } from 'three'
import { boardModel, type BoardModel, type BoardPage } from '../state/hubBoards'
import { FACE_OVER, LAB_BOARDS } from '../world/labBoards'
import { paintBoard } from './boardPaint'

/**
 * ─── The rank boards' faces in the lab ───────────────────────────────────────
 *
 * One painted picture a board, on a plane in front of its frame
 * (`models/hubHall.ts` buildBoardFrames, part of the lab's one mesh): up to
 * three draws, and only while the lab is in view. A face is painted once, somewhat
 * finer than it is seen when the camera reads it (never softer than the display),
 * and again only when what it says changes, one a frame.
 */

/** The face stands this far in front of its screen (m). */
export const FACE_PROUD = 0.09
/** A face's picture: no smaller, no larger than this across (px). */
const MIN_W = 512
const MAX_W = 1536
/** Painted this much finer than it is seen, and read from the finer of its
 *  smaller copies: at the display's own size a board seen from an angle comes
 *  out soft (measured: 0.146 against 0.18 for sharp). */
const FINER = 1.4
const BIAS = -0.6

interface Face { i: number; mesh: Mesh; mat: MeshBasicMaterial; canvas: HTMLCanvasElement | null; tex: CanvasTexture | null; page: BoardPage | null }

export class LabBoards {
  readonly group = new Group()
  private readonly faces: Face[] = []
  private model: BoardModel | null = null
  private width = 0

  constructor(which: readonly number[]) {
    for (const i of which) {
      const b = LAB_BOARDS[i]!
      const mat = new MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false })
      mat.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', `texture2D( map, vMapUv, ${BIAS} )`))
      }
      mat.customProgramCacheKey = () => 'rank-board'
      const mesh = new Mesh(new PlaneGeometry(b.w + FACE_OVER, b.h).translate(0, 0, FACE_PROUD), mat)
      mesh.position.set(b.x, b.y, b.z)
      mesh.rotation.y = b.yaw
      mesh.visible = false
      this.group.add(mesh)
      this.faces.push({ i, mesh, mat, canvas: null, tex: null, page: null })
    }
  }

  /** Something to read on it. */
  get lit(): boolean {
    return this.faces.some(f => f.mesh.visible)
  }

  /**
   * A frame: paint what changed, one face at a time, the middle one first.
   * `px`: how many of the display's pixels the middle face covers in the view
   * that reads it.
   */
  tick(px: number): void {
    const want = Math.min(MAX_W, Math.max(MIN_W, Math.ceil((px * FINER) / 64) * 64))
    // (A window grown a little is not worth a repaint)
    if (want > this.width * 1.06) this.width = want
    this.model = boardModel.value
    let next: Face | null = null
    for (const f of this.faces) {
      const page = this.model?.pages[f.i] ?? null
      if (!page) {
        f.mesh.visible = false
        f.page = null
      } else if ((page !== f.page || f.canvas?.width !== this.width) && (!next || f.i === 1)) next = f
    }
    if (next) this.paint(next)
  }

  private paint(f: Face): void {
    const page = this.model!.pages[f.i]!
    f.page = page
    const b = LAB_BOARDS[f.i]!
    if (f.canvas?.width !== this.width) {
      f.tex?.dispose()
      f.canvas = document.createElement('canvas')
      f.canvas.width = this.width
      f.canvas.height = Math.round((this.width * b.h) / (b.w + FACE_OVER))
      f.tex = new CanvasTexture(f.canvas)
      f.tex.colorSpace = SRGBColorSpace
      f.tex.minFilter = LinearMipmapLinearFilter
      f.tex.magFilter = LinearFilter
      f.tex.anisotropy = 4
      f.mat.map = f.tex
      f.mat.needsUpdate = true
    }
    const g = f.canvas.getContext('2d')
    if (!g) return
    // The UI's own font for this language (`fonts.sass` sets it on <html>).
    const font = getComputedStyle(document.documentElement).getPropertyValue('--font-ui').trim() || 'sans-serif'
    paintBoard(g, f.canvas.width, f.canvas.height, page, this.model!, font)
    f.tex!.needsUpdate = true
    f.mesh.visible = true
  }

  dispose(): void {
    for (const f of this.faces) {
      f.tex?.dispose()
      f.mat.dispose()
      f.mesh.geometry.dispose()
      // (The canvas's own memory, at once rather than with the next collection)
      if (f.canvas) f.canvas.width = f.canvas.height = 0
    }
    this.group.removeFromParent()
  }
}
