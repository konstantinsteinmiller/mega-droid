import { BoxGeometry, CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, type BufferGeometry } from 'three'
import { gameText } from '@/i18n/gameText'

/**
 * ─── The Perfect Block screen (Event-Analysis 2.1.3) ────────────────────────
 *
 * Beside the door to the tutorial's optional Perfect Block room, on the Shield
 * hall's wall: a screen that loops the move — a red Trooper fires, the timing
 * ring closes on the shot, Flux's shield comes up at the last moment, a white
 * flash, and the shot flies back and knocks the Trooper about — with the
 * block input lighting as it is pressed (the right mouse button, or the touch
 * shield button) and "Perfect block" written under it in the player's
 * language. It says "this door teaches something" from across the hall.
 *
 * Drawn into a canvas a little over 20 times a second while Flux is near,
 * at 1024 × 640 for a 2.2 m panel: sharp from the doorway. Built in its own
 * frame (the panel faces +z, its middle at the origin) so a test can check
 * its faces; the mission places it.
 */

/** The panel's size (m), the bezel's border and depth, and how far the screen
 *  stands proud of the bezel's face (m: never one plane with it). */
export const SCREEN_W = 2.2
export const SCREEN_H = 1.375
export const BEZEL_PAD = 0.1
export const BEZEL_D = 0.08
export const SCREEN_PROUD = 0.03
/** The canvas (px). */
export const TEX_W = 1024
export const TEX_H = 640
/** One loop (s), and the moments in it. */
export const LOOP = 3.4
const FIRE = 0.35
const HIT = 1.45
const PRESS = 1.2
const BACK = 2.2
/** Redraws a second at most. */
const FPS = 24
/** Fallback caption without a translator (tests). */
const CAPTION_EN = 'Perfect block'

const CYAN = '#5fe8ff'
const RED = '#ff5a4a'

export type ScreenDevice = 'mouse' | 'touch'

/** The panel's parts in its own frame (bezel, screen): for the z-fighting test. */
export const blockScreenParts = (): BufferGeometry[] => {
  const bezel = new BoxGeometry(SCREEN_W + BEZEL_PAD * 2, SCREEN_H + BEZEL_PAD * 2, BEZEL_D)
  bezel.translate(0, 0, -BEZEL_D / 2)
  const screen = new PlaneGeometry(SCREEN_W, SCREEN_H)
  screen.translate(0, 0, SCREEN_PROUD)
  return [bezel, screen]
}

export class BlockScreen {
  readonly root = new Group()
  private readonly g: CanvasRenderingContext2D | null
  private readonly tex: CanvasTexture
  private readonly bezelMat = new MeshBasicMaterial({ color: '#16264f' })
  private readonly screenMat: MeshBasicMaterial
  private clock = 0
  private since = 1
  private device: ScreenDevice = 'mouse'

  constructor() {
    const c = document.createElement('canvas')
    c.width = TEX_W
    c.height = TEX_H
    this.g = c.getContext('2d')
    this.tex = new CanvasTexture(c)
    this.tex.colorSpace = SRGBColorSpace
    this.tex.anisotropy = 8
    this.screenMat = new MeshBasicMaterial({ map: this.tex, toneMapped: false })
    const [bezel, screen] = blockScreenParts()
    this.root.add(new Mesh(bezel, this.bezelMat), new Mesh(screen, this.screenMat))
    this.draw(0)
  }

  /** Stand it with the panel's middle at (x, y, z), facing `yaw` (0: +z). */
  place(parent: Group | { add(o: Group): unknown }, x: number, y: number, z: number, yaw: number): void {
    parent.add(this.root)
    this.root.position.set(x, y, z)
    this.root.rotation.y = yaw
  }

  /** One frame; `live` while Flux can see it (it stops drawing otherwise). */
  update(dt: number, live: boolean, device: ScreenDevice): void {
    if (!live) return
    this.clock += dt
    this.since += dt
    if (device !== this.device) {
      this.device = device
      this.since = 1
    }
    if (this.since < 1 / FPS) return
    this.since = 0
    this.draw(this.clock % LOOP)
  }

  dispose(): void {
    this.root.removeFromParent()
    this.tex.dispose()
    this.bezelMat.dispose()
    this.screenMat.dispose()
    this.root.traverse((o) => (o as Mesh).geometry?.dispose())
  }

  // ─── Drawing (canvas px; the stage's floor at y = 430) ───────────────────

  private draw(u: number): void {
    const g = this.g
    if (!g) return
    const W = TEX_W
    const H = TEX_H
    const bg = g.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#0f2c52')
    bg.addColorStop(1, '#081a33')
    g.fillStyle = bg
    g.fillRect(0, 0, W, H)
    // The floor line and a grid on it: a training stage.
    g.strokeStyle = 'rgba(95, 232, 255, 0.35)'
    g.lineWidth = 3
    g.beginPath()
    g.moveTo(40, 430)
    g.lineTo(W - 40, 430)
    g.stroke()
    g.lineWidth = 1
    for (let x = 60; x < W - 40; x += 48) {
      g.beginPath()
      g.moveTo(x, 430)
      g.lineTo(W / 2 + (x - W / 2) * 1.3, 470)
      g.stroke()
    }

    const fluxX = 250
    const foeX = 790
    const hitX = fluxX + 95
    const shotY = 330
    // The shot: out from the Trooper to the shield, then back.
    let sx = -1
    let back = false
    if (u >= FIRE && u < HIT) sx = foeX - 70 + ((hitX - (foeX - 70)) * (u - FIRE)) / (HIT - FIRE)
    else if (u >= HIT && u < BACK) {
      sx = hitX + ((foeX - hitX) * (u - HIT)) / (BACK - HIT)
      back = true
    }
    const knocked = u >= BACK && u < BACK + 0.5 ? Math.sin(((u - BACK) / 0.5) * Math.PI) : 0
    const press = u >= PRESS && u < HIT + 0.45

    this.drawFlux(g, fluxX, 430, press)
    this.drawTrooper(g, foeX + knocked * 34, 430, knocked, u >= FIRE - 0.15 && u < FIRE + 0.1)

    // The timing ring closing on the shot: it meets the shot as it touches the shield.
    if (sx >= 0 && !back) {
      const k = Math.max(0, (HIT - u) / (HIT - FIRE))
      g.strokeStyle = `rgba(255, 216, 74, ${0.35 + 0.65 * (1 - k)})`
      g.lineWidth = 6
      g.beginPath()
      g.arc(sx, shotY, 22 + k * 90, 0, Math.PI * 2)
      g.stroke()
    }
    if (sx >= 0) this.orb(g, sx, shotY, back ? CYAN : RED)

    // The flash: the parry.
    const f = u >= HIT && u < HIT + 0.35 ? 1 - (u - HIT) / 0.35 : 0
    if (f > 0) {
      g.fillStyle = `rgba(255, 255, 255, ${0.85 * f})`
      g.beginPath()
      g.arc(hitX, shotY, 40 + (1 - f) * 70, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = `rgba(191, 246, 255, ${f})`
      g.lineWidth = 5
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2
        const r0 = 50 + (1 - f) * 60
        g.beginPath()
        g.moveTo(hitX + Math.cos(a) * r0, shotY + Math.sin(a) * r0)
        g.lineTo(hitX + Math.cos(a) * (r0 + 34), shotY + Math.sin(a) * (r0 + 34))
        g.stroke()
      }
    }

    // The input, over Flux's head, lit while it is pressed.
    this.drawInput(g, fluxX, 120, press)

    // The caption.
    const text = gameText('train.screen.block', CAPTION_EN)
    let size = 92
    g.font = `900 ${size}px system-ui, 'Segoe UI', sans-serif`
    const fit = g.measureText(text).width
    if (fit > W - 120) {
      size = Math.floor((size * (W - 120)) / fit)
      g.font = `900 ${size}px system-ui, 'Segoe UI', sans-serif`
    }
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.shadowColor = CYAN
    g.shadowBlur = 22
    g.fillStyle = '#ffffff'
    g.fillText(text, W / 2, 555)
    g.shadowBlur = 0
    // The frame: a cyan rim.
    g.strokeStyle = CYAN
    g.lineWidth = 10
    g.strokeRect(5, 5, W - 10, H - 10)
    this.tex.needsUpdate = true
  }

  private orb(g: CanvasRenderingContext2D, x: number, y: number, color: string): void {
    g.shadowColor = color
    g.shadowBlur = 26
    g.fillStyle = color
    g.beginPath()
    g.arc(x, y, 17, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.arc(x - 4, y - 4, 7, 0, Math.PI * 2)
    g.fill()
    g.shadowBlur = 0
  }

  /** Flux: a cyan silhouette, facing right, his shield up when `shield`. */
  private drawFlux(g: CanvasRenderingContext2D, x: number, floor: number, shield: boolean): void {
    g.fillStyle = CYAN
    g.shadowColor = CYAN
    g.shadowBlur = 16
    // Legs, body, head with a visor, the arm cannon.
    g.fillRect(x - 34, floor - 70, 24, 70)
    g.fillRect(x + 10, floor - 70, 24, 70)
    roundRect(g, x - 48, floor - 190, 96, 128, 26)
    g.beginPath()
    g.arc(x, floor - 228, 42, 0, Math.PI * 2)
    g.fill()
    roundRect(g, x + 30, floor - 160, 70, 34, 14)
    g.shadowBlur = 0
    g.fillStyle = '#0a2040'
    roundRect(g, x - 6, floor - 242, 40, 22, 9)
    if (shield) {
      g.strokeStyle = 'rgba(191, 246, 255, 0.95)'
      g.shadowColor = CYAN
      g.shadowBlur = 28
      g.lineWidth = 12
      g.beginPath()
      g.arc(x + 20, floor - 120, 110, -0.95, 0.95)
      g.stroke()
      g.shadowBlur = 0
    }
  }

  /** The Trooper: a red silhouette facing left behind its shield plate. */
  private drawTrooper(g: CanvasRenderingContext2D, x: number, floor: number, knocked: number, muzzle: boolean): void {
    g.save()
    g.translate(x, floor)
    g.rotate(knocked * 0.25)
    g.fillStyle = RED
    g.shadowColor = RED
    g.shadowBlur = 16
    g.fillRect(-34, -72, 24, 72)
    g.fillRect(10, -72, 24, 72)
    roundRect(g, -50, -200, 100, 136, 22)
    g.beginPath()
    g.arc(0, -236, 38, 0, Math.PI * 2)
    g.fill()
    // Its gun and its shield plate, out front (to the left).
    roundRect(g, -110, -168, 72, 30, 12)
    g.fillStyle = '#ff8a7a'
    roundRect(g, -80, -150, 26, 120, 10)
    g.shadowBlur = 0
    if (muzzle) {
      g.fillStyle = '#ffd84a'
      g.beginPath()
      g.arc(-118, -153, 18, 0, Math.PI * 2)
      g.fill()
    }
    g.restore()
  }

  /** The block input: the mouse with its right button lit, or the touch
   *  shield button pressed in. */
  private drawInput(g: CanvasRenderingContext2D, x: number, y: number, down: boolean): void {
    const lit = '#ffd84a'
    if (this.device === 'touch') {
      const r = down ? 44 : 50
      g.fillStyle = down ? '#3cc8ff' : '#1f7fd0'
      g.strokeStyle = down ? lit : '#141a33'
      g.lineWidth = down ? 8 : 6
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
      g.stroke()
      // A shield glyph on it.
      g.fillStyle = '#ffffff'
      g.beginPath()
      g.moveTo(x - 20, y - 20)
      g.lineTo(x + 20, y - 20)
      g.lineTo(x + 20, y + 2)
      g.quadraticCurveTo(x + 18, y + 20, x, y + 28)
      g.quadraticCurveTo(x - 18, y + 20, x - 20, y + 2)
      g.closePath()
      g.fill()
      return
    }
    // The mouse: body, the split between its buttons, the right one lit.
    g.fillStyle = '#e9f6fb'
    g.strokeStyle = '#141a33'
    g.lineWidth = 6
    roundRect(g, x - 38, y - 58, 76, 116, 36, true)
    g.fillStyle = down ? lit : '#9fb4cc'
    g.beginPath()
    g.moveTo(x + 2, y - 54)
    g.arcTo(x + 34, y - 54, x + 34, y - 22, 32)
    g.lineTo(x + 34, y - 8)
    g.lineTo(x + 2, y - 8)
    g.closePath()
    g.fill()
    g.beginPath()
    g.moveTo(x, y - 58)
    g.lineTo(x, y - 8)
    g.moveTo(x - 38, y - 8)
    g.lineTo(x + 38, y - 8)
    g.stroke()
    if (down) {
      g.strokeStyle = lit
      g.lineWidth = 4
      for (let k = 0; k < 3; k++) {
        const a = -0.9 + k * 0.45
        g.beginPath()
        g.moveTo(x + 40 + Math.cos(a) * 14, y - 40 + Math.sin(a) * 14)
        g.lineTo(x + 40 + Math.cos(a) * 32, y - 40 + Math.sin(a) * 32)
        g.stroke()
      }
    }
  }
}

const roundRect = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, stroke = false): void => {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
  g.fill()
  if (stroke) g.stroke()
}
