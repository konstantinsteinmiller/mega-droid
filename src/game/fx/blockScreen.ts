import { BoxGeometry, CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, type BufferGeometry } from 'three'
import { gameText } from '@/i18n/gameText'
import { boundCode } from '@/game/engine/keyBindings'
import { keyLabel } from '@/game/engine/keyLabels'
import { Toon, toonFlux, toonTrooper } from './toon2d'

/**
 * ─── The Perfect Block screen (Event-Analysis 2.1.3) ────────────────────────
 *
 * Beside the door to the tutorial's optional Perfect Block room, on the Shield
 * hall's wall: a screen that loops the move — the Shield Trooper lowers its
 * round shield and fires, the timing ring closes on the shot and it glints
 * white, Flux's honeycomb shield snaps up at the last moment, the gold flash
 * of the perfect block, and the shot flies back and knocks the Trooper about
 * (stars round its head) — with the block input lighting as it is pressed
 * (the right mouse button, or the touch shield button) and "Perfect block"
 * on a plate under it in the player's language. Flux and the Trooper are
 * drawn in the game's toon look (`fx/toon2d.ts`, the loading mini-game's
 * kit), the shield after the real one (`models/barrier.ts`): a playtest
 * called the old silhouettes low-effort (Event-Analysis 2.1.3 follow-up).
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
/** The wall bracket behind the bezel (m): narrower and shorter than the panel,
 *  kept under the wall rail's height, its front sunk in the bezel and its
 *  back in the wall (neither face in another's plane). */
export const MOUNT_W = 0.7
export const MOUNT_H = 0.5
export const MOUNT_SINK = 0.03
/** The canvas (px). */
export const TEX_W = 1024
export const TEX_H = 640
/** One loop (s), and the moments in it: the Trooper lowers its shield and
 *  aims (0.45), its muzzle glows, it fires (FIRE); Flux's shield comes up at
 *  the last moment (PRESS), the perfect block (HIT), the shot flies back and
 *  knocks the Trooper about (BACK); his shield goes down (DOWN). */
export const LOOP = 4.4
const FIRE = 1.05
const PRESS = 1.83
const HIT = 2.05
const BACK = 2.5
const DOWN = 2.75
/** The stage (canvas px): the floor line, where they stand, their scales. */
const FLOOR = 470
const FLUX_X = 230
const FLUX_S = 3.4
const FOE_X = 800
const FOE_S = 3.2
/** Where the shot leaves the Trooper's gun, where it meets the shield, and
 *  the Trooper's chest (it flies back there). */
const MUZZLE_X = FOE_X - 26 * FOE_S
const MUZZLE_Y = FLOOR - 52 * FOE_S
const HIT_X = FLUX_X + 128
const SHOT_Y = FLOOR - 36 * FLUX_S
const FOE_CHEST = FLOOR - 48 * FOE_S
/** Redraws a second at most. */
const FPS = 24
/** Fallback caption without a translator (tests). */
const CAPTION_EN = 'Perfect block'

const CYAN = '#5fe8ff'
const PINK = '#ff5fb0'
const GOLD = '#ffd84a'

export type ScreenDevice = 'mouse' | 'touch'

/** The panel's parts in its own frame (bezel, screen, and the bracket back
 *  to a wall `off` m behind the root, when there is one): for the z-fighting
 *  test. */
export const blockScreenParts = (off = 0): BufferGeometry[] => {
  const bezel = new BoxGeometry(SCREEN_W + BEZEL_PAD * 2, SCREEN_H + BEZEL_PAD * 2, BEZEL_D)
  bezel.translate(0, 0, -BEZEL_D / 2)
  const screen = new PlaneGeometry(SCREEN_W, SCREEN_H)
  screen.translate(0, 0, SCREEN_PROUD)
  const front = -BEZEL_D + MOUNT_SINK
  const back = -off - MOUNT_SINK
  if (back >= front - MOUNT_SINK * 2) return [bezel, screen]
  const mount = new BoxGeometry(MOUNT_W, MOUNT_H, front - back)
  mount.translate(0, 0, (front + back) / 2)
  return [bezel, screen, mount]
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
  private readonly toon: Toon
  private bg: HTMLCanvasElement | null = null
  private hexTile: HTMLCanvasElement | null = null

  /** `off`: how far the panel's root stands off the wall behind it (m); its
   *  bracket reaches back into the wall. */
  constructor(off = 0) {
    const c = document.createElement('canvas')
    c.width = TEX_W
    c.height = TEX_H
    this.g = c.getContext('2d')
    this.toon = new Toon(this.g as CanvasRenderingContext2D)
    this.tex = new CanvasTexture(c)
    this.tex.colorSpace = SRGBColorSpace
    this.tex.anisotropy = 8
    this.screenMat = new MeshBasicMaterial({ map: this.tex, toneMapped: false })
    const [bezel, screen, mount] = blockScreenParts(off)
    this.root.add(new Mesh(bezel, this.bezelMat), new Mesh(screen, this.screenMat))
    if (mount) this.root.add(new Mesh(mount, this.bezelMat))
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

  // ─── Drawing (canvas px; the stage's floor at y = FLOOR) ─────────────────

  /** The still parts (backdrop, floor grid, vignette), drawn once. */
  private backdrop(): HTMLCanvasElement | null {
    if (this.bg) return this.bg
    const c = document.createElement('canvas')
    c.width = TEX_W
    c.height = TEX_H
    const g = c.getContext('2d')
    if (!g) return null
    const W = TEX_W
    const H = TEX_H
    const sky = g.createLinearGradient(0, 0, 0, FLOOR)
    sky.addColorStop(0, '#0b1a3a')
    sky.addColorStop(1, '#14305e')
    g.fillStyle = sky
    g.fillRect(0, 0, W, H)
    // A honeycomb of faint dots: the training hall's wall.
    g.fillStyle = 'rgba(95, 232, 255, 0.10)'
    for (let row = 0; row * 26 < FLOOR; row++) {
      for (let x = (row % 2) * 22; x < W; x += 44) {
        g.beginPath()
        g.arc(x, 18 + row * 26, 2.2, 0, Math.PI * 2)
        g.fill()
      }
    }
    // The horizon's glow and the floor, a perspective grid toward it.
    const hz = g.createLinearGradient(0, FLOOR - 60, 0, FLOOR + 10)
    hz.addColorStop(0, 'rgba(95, 232, 255, 0)')
    hz.addColorStop(1, 'rgba(95, 232, 255, 0.22)')
    g.fillStyle = hz
    g.fillRect(0, FLOOR - 60, W, 70)
    const fl = g.createLinearGradient(0, FLOOR, 0, H)
    fl.addColorStop(0, '#123a6a')
    fl.addColorStop(1, '#06142c')
    g.fillStyle = fl
    g.fillRect(0, FLOOR, W, H - FLOOR)
    g.strokeStyle = 'rgba(95, 232, 255, 0.28)'
    g.lineWidth = 1.5
    for (let x = -W; x <= W * 2; x += 64) {
      g.beginPath()
      g.moveTo(W / 2 + (x - W / 2) * 0.35, FLOOR)
      g.lineTo(x, H)
      g.stroke()
    }
    for (let k = 1; k < 7; k++) {
      const y = FLOOR + (H - FLOOR) * (k / 7) ** 1.6
      g.globalAlpha = 0.25 + k * 0.05
      g.beginPath()
      g.moveTo(0, y)
      g.lineTo(W, y)
      g.stroke()
    }
    g.globalAlpha = 1
    g.strokeStyle = CYAN
    g.lineWidth = 3
    g.shadowColor = CYAN
    g.shadowBlur = 12
    g.beginPath()
    g.moveTo(0, FLOOR)
    g.lineTo(W, FLOOR)
    g.stroke()
    g.shadowBlur = 0
    // Two pads on the floor, where the two of them stand.
    for (const [x, col] of [[FLUX_X, 'rgba(95, 232, 255, 0.35)'], [FOE_X, 'rgba(255, 95, 176, 0.3)']] as const) {
      g.strokeStyle = col
      g.lineWidth = 3
      g.beginPath()
      g.ellipse(x, FLOOR + 14, 92, 16, 0, 0, Math.PI * 2)
      g.stroke()
    }
    // Scanlines and a vignette: a screen, not a window.
    g.fillStyle = 'rgba(0, 0, 0, 0.10)'
    for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1.5)
    const v = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62)
    v.addColorStop(0, 'rgba(0, 0, 0, 0)')
    v.addColorStop(1, 'rgba(0, 4, 16, 0.55)')
    g.fillStyle = v
    g.fillRect(0, 0, W, H)
    this.bg = c
    return c
  }

  /** Flux's shield's honeycomb, drawn once (cyan lines on clear). */
  private honeycomb(): HTMLCanvasElement | null {
    if (this.hexTile) return this.hexTile
    const c = document.createElement('canvas')
    c.width = 260
    c.height = 300
    const g = c.getContext('2d')
    if (!g) return null
    const r = 15
    const w = r * Math.sqrt(3)
    g.strokeStyle = 'rgba(191, 246, 255, 0.55)'
    g.lineWidth = 2
    for (let row = -1; row * r * 1.5 < c.height + r; row++) {
      for (let col = -1; col * w < c.width + w; col++) {
        const x = col * w + (row % 2 ? w / 2 : 0)
        const y = row * r * 1.5
        g.beginPath()
        for (let i = 0; i < 6; i++) {
          const a = Math.PI / 6 + (i * Math.PI) / 3
          g.lineTo(x + Math.cos(a) * (r - 1.5), y + Math.sin(a) * (r - 1.5))
        }
        g.closePath()
        g.stroke()
      }
    }
    this.hexTile = c
    return c
  }

  private draw(u: number): void {
    const g = this.g
    if (!g) return
    const W = TEX_W
    const H = TEX_H
    const bg = this.backdrop()
    if (bg) g.drawImage(bg, 0, 0)
    else {
      g.fillStyle = '#0b1a3a'
      g.fillRect(0, 0, W, H)
    }

    // ── The beats ──
    const ease = (k: number): number => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c) }
    // The Trooper: guard up, then down to fire; thrown back by its own shot; guard up again.
    let guard = 1 - ease((u - 0.45) / 0.35)
    if (u >= BACK) guard = ease((u - BACK - 0.9) / 0.4)
    const aim = u < BACK ? ease((u - 0.45) / 0.35) : 1 - ease((u - BACK) / 0.5)
    const charge = u >= 0.8 && u < FIRE ? (u - 0.8) / (FIRE - 0.8) : 0
    const flinch = u >= BACK ? Math.exp(-4 * (u - BACK)) : 0
    // The shot: out of the gun to the shield, then back, faster.
    let sx = -1
    let sy = SHOT_Y
    let back = false
    if (u >= FIRE && u < HIT) {
      const k = (u - FIRE) / (HIT - FIRE)
      sx = MUZZLE_X + (HIT_X - MUZZLE_X) * k
      sy = MUZZLE_Y + (SHOT_Y - MUZZLE_Y) * k
    } else if (u >= HIT && u < BACK) {
      const k = (u - HIT) / (BACK - HIT)
      sx = HIT_X + (FOE_X - 30 - HIT_X) * k
      sy = SHOT_Y + (FOE_CHEST - SHOT_Y) * k
      back = true
    }
    // Flux's shield: up at PRESS with an overshoot, down after the parry.
    const up = u >= PRESS && u < DOWN + 0.15
    const raise = Math.min(1, (u - PRESS) / 0.12)
    const lower = u >= DOWN ? Math.min(1, (u - DOWN) / 0.15) : 0
    const parry = u >= HIT && u < HIT + 0.45 ? 1 - (u - HIT) / 0.45 : 0
    const brace = u >= HIT ? Math.exp(-6 * (u - HIT)) : 0

    // ── The two of them ──
    g.save()
    g.translate(FLUX_X, FLOOR)
    g.scale(FLUX_S, FLUX_S)
    toonFlux(this.toon, { t: this.clock, rec: brace, hold: 0 })
    g.restore()
    g.save()
    g.translate(FOE_X + flinch * 26, FLOOR)
    g.scale(FOE_S, FOE_S)
    toonTrooper(this.toon, { t: this.clock, guard, aim, charge, flinch })
    g.restore()
    // The muzzle flash.
    if (u >= FIRE && u < FIRE + 0.12) this.toon.glow(MUZZLE_X, MUZZLE_Y, 46, 'rgba(255, 210, 235, 0.9)')
    // Struck by its own shot: a flash, sparks, and stars round its head.
    if (u >= BACK && u < BACK + 0.25) {
      const f = 1 - (u - BACK) / 0.25
      this.toon.glow(FOE_X - 20, FOE_CHEST, 90 * f + 20, `rgba(255, 236, 160, ${f})`)
    }
    if (u >= BACK && u < BACK + 1.1) this.stars(FOE_X + flinch * 26, FLOOR - 92 * FOE_S, u - BACK)

    // ── The shot ──
    if (sx >= 0 && !back) {
      // The timing ring closes on it, and it glints white once a block now
      // would be perfect (the game's own cue).
      const k = Math.max(0, (HIT - u) / (HIT - FIRE))
      g.strokeStyle = `rgba(255, 216, 74, ${0.3 + 0.7 * (1 - k)})`
      g.lineWidth = 6
      g.beginPath()
      g.arc(sx, sy, 24 + k * 80, 0, Math.PI * 2)
      g.stroke()
      const glint = HIT - u < 0.26
      this.orb(g, sx, sy, glint ? '#ffffff' : PINK, 0)
    } else if (sx >= 0) {
      this.orb(g, sx, sy, GOLD, 1)
    }

    // ── Flux's shield ──
    if (up || parry > 0) this.shield(g, raise, lower, parry)

    // The input, over Flux's head, lit while it is pressed.
    this.drawInput(g, FLUX_X - 10, 110, up && lower < 1)

    // The caption, on its plate, and the frame.
    drawPlateAndFrame(g, gameText('train.screen.block', CAPTION_EN))
    this.tex.needsUpdate = true
  }

  /**
   * Flux's block shield as the game draws it (`models/barrier.ts`): a rounded
   * hexagon of honeycomb cells with a bright rim and an energy wave running
   * up through it, seen a little from the side. `raise` 0→1 snaps it up with
   * an overshoot, `lower` 0→1 collapses it to a sliver; `parry` 1→0 is the
   * perfect block's gold-and-white flash and the ring bursting past the rim.
   */
  private shield(g: CanvasRenderingContext2D, raise: number, lower: number, parry: number): void {
    const over = raise < 1 ? 0.15 + raise * 0.95 : 1 + Math.max(0, 0.08 * Math.sin(Math.min(1, raise) * Math.PI))
    const sy = Math.max(0.04, over * (1 - lower * 0.96))
    const alpha = 1 - lower
    if (alpha <= 0) return
    const cx = HIT_X - 8
    const cy = SHOT_Y
    const hw = 62
    const hh = 132
    g.save()
    g.globalAlpha = alpha
    g.translate(cx, cy)
    g.scale(1, sy)
    // The silhouette: between a circle and a flat-topped hexagon (the shader's shapeM).
    const outline = (k: number): void => {
      g.beginPath()
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * Math.PI * 2
        const qx = Math.abs(Math.sin(a))
        const qy = Math.abs(Math.cos(a))
        const hd = Math.max(qx * 0.5 + qy * 0.8660254, qx)
        const r = k / (0.4 + 0.6 * hd)
        const x = Math.cos(a) * r * hw
        const y = Math.sin(a) * r * hh
        if (i) g.lineTo(x, y)
        else g.moveTo(x, y)
      }
      g.closePath()
    }
    const rim = parry > 0 ? GOLD : '#7ff4ff'
    // The body: see-through in the middle, brighter toward the rim.
    outline(1)
    const fill = g.createRadialGradient(0, 0, 10, 0, 0, hh)
    fill.addColorStop(0, `rgba(95, 232, 255, ${0.06 + parry * 0.5})`)
    fill.addColorStop(1, parry > 0 ? `rgba(255, 236, 160, ${0.4 + parry * 0.4})` : 'rgba(95, 232, 255, 0.42)')
    g.fillStyle = fill
    g.globalCompositeOperation = 'lighter'
    g.fill()
    // The cells, and the energy wave scrolling up through them.
    g.save()
    outline(1)
    g.clip()
    const tile = this.honeycomb()
    if (tile) {
      g.globalAlpha = alpha * (0.75 + parry * 0.25)
      g.drawImage(tile, -hw * 1.1, -hh * 1.1, hw * 2.2, hh * 2.2)
      g.globalAlpha = alpha
    }
    const wy = hh - ((this.clock * 0.9) % 1) * hh * 2.4
    const wave = g.createLinearGradient(0, wy - 34, 0, wy + 34)
    wave.addColorStop(0, 'rgba(191, 246, 255, 0)')
    wave.addColorStop(0.5, 'rgba(191, 246, 255, 0.45)')
    wave.addColorStop(1, 'rgba(191, 246, 255, 0)')
    g.fillStyle = wave
    g.fillRect(-hw, wy - 34, hw * 2, 68)
    g.restore()
    // The rim.
    outline(1)
    g.strokeStyle = rim
    g.lineWidth = 7
    g.shadowColor = rim
    g.shadowBlur = 24
    g.stroke()
    outline(0.93)
    g.strokeStyle = 'rgba(255, 255, 255, 0.65)'
    g.lineWidth = 2
    g.stroke()
    g.shadowBlur = 0
    // The perfect block: a ring bursting out past the rim, white sparks.
    if (parry > 0) {
      outline(1 + (1 - parry) * 0.7)
      g.strokeStyle = `rgba(255, 246, 208, ${parry})`
      g.lineWidth = 8
      g.stroke()
      g.strokeStyle = `rgba(255, 255, 255, ${parry})`
      g.lineWidth = 4
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2
        const r0 = 0.9 + (1 - parry) * 0.6
        g.beginPath()
        g.moveTo(Math.cos(a) * hw * r0, Math.sin(a) * hh * r0)
        g.lineTo(Math.cos(a) * hw * (r0 + 0.35), Math.sin(a) * hh * (r0 + 0.25))
        g.stroke()
      }
    }
    g.restore()
  }

  /** Stun stars circling over the Trooper's head (`k`: seconds into it). */
  private stars(x: number, y: number, k: number): void {
    const g = this.g!
    const a0 = k * 7
    g.save()
    g.globalAlpha = Math.min(1, (1.1 - k) * 3)
    for (let n = 0; n < 3; n++) {
      const a = a0 + (n * Math.PI * 2) / 3
      const px = x + Math.cos(a) * 44
      const py = y + Math.sin(a) * 12
      g.fillStyle = '#ffd84a'
      g.strokeStyle = '#141a33'
      g.lineWidth = 3
      g.beginPath()
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 6 : 15
        const b = -Math.PI / 2 + (i * Math.PI) / 5
        g.lineTo(px + Math.cos(b) * r, py + Math.sin(b) * r)
      }
      g.closePath()
      g.fill()
      g.stroke()
    }
    g.restore()
  }

  /** A shot: a glowing ball with a white core; `trail` 1 draws its streak
   *  (the reflected shot flies back fast). */
  private orb(g: CanvasRenderingContext2D, x: number, y: number, color: string, trail: number): void {
    if (trail) {
      for (let k = 1; k <= 5; k++) {
        g.globalAlpha = 0.5 - k * 0.08
        g.fillStyle = color
        g.beginPath()
        g.arc(x - k * 22, y + k * 1.5, 16 - k * 2, 0, Math.PI * 2)
        g.fill()
      }
      g.globalAlpha = 1
    }
    this.toon.glow(x, y, 46, color === '#ffffff' ? 'rgba(255,255,255,.9)' : color === GOLD ? 'rgba(255,216,74,.85)' : 'rgba(255,95,176,.85)')
    g.fillStyle = color
    g.beginPath()
    g.arc(x, y, 17, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = '#141a33'
    g.lineWidth = 3
    g.stroke()
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.arc(x - 4, y - 4, 7, 0, Math.PI * 2)
    g.fill()
  }

  /** The block input: the mouse with its right button lit, or the touch
   *  shield button pressed in; a pulse ring round it while pressed. */
  private drawInput(g: CanvasRenderingContext2D, x: number, y: number, down: boolean): void {
    const lit = '#ffd84a'
    if (down) {
      g.strokeStyle = 'rgba(255, 216, 74, 0.6)'
      g.lineWidth = 5
      g.beginPath()
      g.arc(x, y, 70 + ((this.clock * 3) % 1) * 18, 0, Math.PI * 2)
      g.stroke()
    }
    if (this.device === 'touch') {
      const r = down ? 46 : 52
      g.fillStyle = down ? '#3cc8ff' : '#1f7fd0'
      g.strokeStyle = down ? lit : '#141a33'
      g.lineWidth = down ? 8 : 6
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
      g.stroke()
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
    this.drawKey(g, x + 112, y + 6, down)
  }

  /** The block key beside the mouse, after a slash: Shift (as bound), for a
   *  trackpad or a school Chromebook with no right button to hold. Lit with
   *  the mouse button. */
  private drawKey(g: CanvasRenderingContext2D, x: number, y: number, down: boolean): void {
    const code = boundCode('ShiftLeft')
    // The slash between the mouse and the key: either works.
    g.strokeStyle = '#ffffff'
    g.lineWidth = 6
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(x - 14, y - 26)
    g.lineTo(x - 30, y + 26)
    g.stroke()
    drawKeyCap(g, x, y, code.startsWith('Shift') ? 'Shift' : keyLabel(code), down)
  }
}

/** A keyboard key cap, its left edge at x, its middle at y, sunk in and lit
 *  gold while `down`; returns its width (canvas px). */
export const drawKeyCap = (g: CanvasRenderingContext2D, x: number, y: number, text: string, down: boolean): number => {
  g.font = "800 34px system-ui, 'Segoe UI', sans-serif"
  const w = Math.max(64, g.measureText(text).width + 36)
  const h = 58
  const cut = 14
  const cap = (yy: number): void => {
    g.beginPath()
    g.moveTo(x + cut, yy)
    g.lineTo(x + w, yy)
    g.lineTo(x + w, yy + h - cut)
    g.lineTo(x + w - cut, yy + h)
    g.lineTo(x, yy + h)
    g.lineTo(x, yy + cut)
    g.closePath()
  }
  const top = y - h / 2 + (down ? 4 : 0)
  g.fillStyle = '#070d1c'
  cap(y - h / 2 + 8)
  g.fill()
  g.fillStyle = down ? '#ffcd00' : '#1b2c52'
  g.strokeStyle = down ? '#ffe98f' : '#4de8ff'
  g.lineWidth = 4
  cap(top)
  g.fill()
  g.stroke()
  g.fillStyle = down ? '#070d1c' : '#a8f5ff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, x + w / 2, top + h / 2 + 1)
  return w
}

/** A wall screen's caption on its plate (the move's name, in the player's
 *  language, fitted to the width) and the frame: a cyan rim with bright
 *  corner brackets. Shared by every lesson screen (`fx/lessonScreen.ts`). */
export const drawPlateAndFrame = (g: CanvasRenderingContext2D, text: string): void => {
  const W = TEX_W
  const H = TEX_H
  let size = 78
  g.font = `900 ${size}px system-ui, 'Segoe UI', sans-serif`
  const fit = g.measureText(text).width
  if (fit > W - 200) {
    size = Math.floor((size * (W - 200)) / fit)
    g.font = `900 ${size}px system-ui, 'Segoe UI', sans-serif`
  }
  const pw = Math.min(W - 80, g.measureText(text).width + 120)
  g.fillStyle = 'rgba(6, 16, 38, 0.82)'
  roundRect(g, (W - pw) / 2, 528, pw, 88, 22)
  g.strokeStyle = CYAN
  g.lineWidth = 4
  g.shadowColor = CYAN
  g.shadowBlur = 14
  g.stroke()
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.shadowBlur = 22
  g.fillStyle = '#ffffff'
  g.fillText(text, W / 2, 573)
  g.shadowBlur = 0
  // The frame: a cyan rim with bright corner brackets.
  g.strokeStyle = 'rgba(95, 232, 255, 0.55)'
  g.lineWidth = 6
  g.strokeRect(5, 5, W - 10, H - 10)
  g.strokeStyle = CYAN
  g.lineWidth = 10
  g.shadowColor = CYAN
  g.shadowBlur = 12
  for (const [x, y, dx, dy] of [[10, 10, 1, 1], [W - 10, 10, -1, 1], [10, H - 10, 1, -1], [W - 10, H - 10, -1, -1]] as const) {
    g.beginPath()
    g.moveTo(x, y + dy * 70)
    g.lineTo(x, y)
    g.lineTo(x + dx * 70, y)
    g.stroke()
  }
  g.shadowBlur = 0
}

export const roundRect = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, stroke = false): void => {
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
