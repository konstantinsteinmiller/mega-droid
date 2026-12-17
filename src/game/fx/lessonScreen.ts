import { CanvasTexture, Group, Mesh, MeshBasicMaterial, SRGBColorSpace } from 'three'
import { gameText } from '@/i18n/gameText'
import { boundCode } from '@/game/engine/keyBindings'
import { keyLabel } from '@/game/engine/keyLabels'
import { Toon, INK, toonFlux } from './toon2d'
import { blockScreenParts, drawKeyCap, drawPlateAndFrame, roundRect, TEX_W, TEX_H, type ScreenDevice } from './blockScreen'

/**
 * ─── The lesson wall screens (owner, 2026-12-15) ─────────────────────────────
 *
 * "The shield crest on the wall with the explanation of the perfect block
 * actually does grab the players attention and lead to the player trying out
 * the shield himself": the same screen, with the same polish, in every other
 * lesson room of the tutorial — the charged shot (the Charge room), the slide
 * dodge (the Stomper yard), the wall-kick climb (the Cliff hall) and the
 * copied weapon (the lesson room behind the boss). Each loops its move in
 * the game's toon look (`fx/toon2d.ts`) with its input lit as it is pressed
 * (the keys as bound, or the touch buttons), the move's name on a plate
 * under it in the player's language.
 *
 * The bezel, the bracket, the caption plate and the frame are the Perfect
 * Block screen's (`fx/blockScreen.ts`): one family of screens. The timeline
 * is pure (`lessonInputDown`, `LESSON_LOOP`) so a test pins that each loop
 * presses its input at the moment the move happens.
 */

export type LessonScreenKind = 'charge' | 'slide' | 'kick' | 'weapon'

/** Each loop (s). */
export const LESSON_LOOP: Readonly<Record<LessonScreenKind, number>> = { charge: 4.9, slide: 4.4, kick: 4.6, weapon: 4.4 }

/** Each loop's beats (loop seconds). */
const CH = { TAP: 0.45, TAP_HIT: 0.78, HOLD: 1.35, FULL: 2.45, LET: 2.85, HIT: 3.15, BACK: 4.25 }
const SL = { LEAP: 0.35, PRESS: 1.3, SLID: 1.85, LAND: 1.75 }
const KI = { RUN: 0.15, WALL: 0.95, PRESS: 0.95, TOP: 1.6 }
const WP = { PRESS: 0.85, FIRE: 1.0, BACK: 3.0 }

/** When each loop's input is down: [from, to) loop seconds. */
export const LESSON_PRESS: Readonly<Record<LessonScreenKind, ReadonlyArray<readonly [number, number]>>> = {
  // A quick tap (it TINKs off the shield), then a long hold, let go.
  charge: [[CH.TAP, CH.TAP + 0.14], [CH.HOLD, CH.LET]],
  slide: [[SL.PRESS, SL.PRESS + 0.22]],
  kick: [[KI.PRESS, KI.PRESS + 0.2]],
  weapon: [[WP.PRESS, WP.PRESS + 0.2]]
}

/** The input is down at loop time `u` (pure, tests). */
export const lessonInputDown = (kind: LessonScreenKind, u: number): boolean =>
  LESSON_PRESS[kind].some(([a, b]) => u >= a && u < b)

/** The captions: i18n key and the English fallback (tests, no translator). */
export const LESSON_CAPTION: Readonly<Record<LessonScreenKind, readonly [string, string]>> = {
  charge: ['train.screen.charge', 'Charged shot'],
  slide: ['train.screen.slide', 'Slide dodge'],
  kick: ['train.screen.kick', 'Wall-kick climb'],
  weapon: ['train.screen.weapon', 'Copied weapon']
}

/** Redraws a second at most (the block screen's pace). */
const FPS = 24
/** The stage (canvas px): the floor line. */
const FLOOR = 470
/** The last part of a loop fades out and the first fades in (s). */
const FADE = 0.35

const CYAN = '#5fe8ff'
const GOLD = '#ffd84a'
const RED = '#ff4a5e'
const BLUE = { main: '#3c8dff', deep: '#1f4fb0', metal: '#8fa3c8', eye: '#7ff4ff', accent: '#dff1ff' }
const PURPLE = { main: '#9150e0', deep: '#5c2ca0', metal: '#8a93a8', accent: '#ffd23a' }

const clamp01 = (k: number): number => Math.max(0, Math.min(1, k))
const ease = (k: number): number => { const c = clamp01(k); return c * c * (3 - 2 * c) }
/** A fixed scatter (debris, bolts): the same every loop. */
const SCATTER = Array.from({ length: 14 }, (_, i) => {
  const a = -Math.PI / 2 + (((i * 2654435761) % 1000) / 1000 - 0.5) * 2.6
  const v = 260 + ((i * 40503) % 220)
  return { vx: Math.cos(a) * v, vy: Math.sin(a) * v, spin: ((i * 7) % 5) - 2, r: 5 + (i % 4) * 2.5 }
})

export class LessonScreen {
  readonly root = new Group()
  private readonly g: CanvasRenderingContext2D | null
  private readonly tex: CanvasTexture
  private readonly bezelMat = new MeshBasicMaterial({ color: '#16264f' })
  private readonly screenMat: MeshBasicMaterial
  private readonly toon: Toon
  private clock = 0
  private since = 1
  private device: ScreenDevice = 'mouse'
  private bg: HTMLCanvasElement | null = null

  /** `off`: how far the panel's root stands off the wall behind it (m);
   *  `color`: the copied weapon's (the weapon screen). */
  constructor(readonly kind: LessonScreenKind, off = 0, private readonly color = '#ff8a3a') {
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
    this.draw(this.clock % LESSON_LOOP[this.kind])
  }

  dispose(): void {
    this.root.removeFromParent()
    this.tex.dispose()
    this.bezelMat.dispose()
    this.screenMat.dispose()
    this.root.traverse((o) => (o as Mesh).geometry?.dispose())
  }

  // ─── Drawing (canvas px; the stage's floor at y = FLOOR) ─────────────────

  private draw(u: number): void {
    const g = this.g
    if (!g) return
    const bg = this.backdrop()
    if (bg) g.drawImage(bg, 0, 0)
    else {
      g.fillStyle = '#0b1a3a'
      g.fillRect(0, 0, TEX_W, TEX_H)
    }
    // The actors fade at the loop's seam, so the reset never snaps.
    const L = LESSON_LOOP[this.kind]
    const fade = u > L - FADE ? (L - u) / FADE : u < FADE * 0.6 ? u / (FADE * 0.6) : 1
    g.save()
    g.globalAlpha = clamp01(fade)
    if (this.kind === 'charge') this.charge(g, u)
    else if (this.kind === 'slide') this.slide(g, u)
    else if (this.kind === 'kick') this.kick(g, u)
    else this.weapon(g, u)
    g.restore()
    this.input(g, 150, 112, lessonInputDown(this.kind, u), u)
    const [key, en] = LESSON_CAPTION[this.kind]
    drawPlateAndFrame(g, gameText(key, en))
    this.tex.needsUpdate = true
  }

  /** The still parts: the training hall's backdrop (the block screen's), the
   *  pads where the actors stand, and the kick's tower. Drawn once. */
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
    g.fillStyle = 'rgba(95, 232, 255, 0.10)'
    for (let row = 0; row * 26 < FLOOR; row++) {
      for (let x = (row % 2) * 22; x < W; x += 44) {
        g.beginPath()
        g.arc(x, 18 + row * 26, 2.2, 0, Math.PI * 2)
        g.fill()
      }
    }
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
    const pad = (x: number, col: string): void => {
      g.strokeStyle = col
      g.lineWidth = 3
      g.beginPath()
      g.ellipse(x, FLOOR + 14, 92, 16, 0, 0, Math.PI * 2)
      g.stroke()
    }
    if (this.kind === 'charge') { pad(230, 'rgba(95, 232, 255, 0.35)'); pad(790, 'rgba(95, 160, 255, 0.3)') }
    if (this.kind === 'slide') pad(230, 'rgba(95, 232, 255, 0.35)')
    if (this.kind === 'weapon') pad(200, 'rgba(95, 232, 255, 0.35)')
    if (this.kind === 'kick') this.tower(g)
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

  // ─── The charged shot ────────────────────────────────────────────────────
  //
  // A blue training drone in its hex shield on the right. A quick tap: the
  // pellet TINKs off the shield (sparks, it glances away up). Then the long
  // hold: Flux's buster glows green, then cyan, motes stream in, the input's
  // ring fills; let go — the big cyan shot shatters the shield and pops the
  // drone (a flash, a shock ring, debris, bolts), which beams back in.

  private charge(g: CanvasRenderingContext2D, u: number): void {
    const o = this.toon
    const FX = 230
    const DX = 790
    const DY = FLOOR - 190
    const hold = u >= CH.HOLD && u < CH.LET ? clamp01((u - CH.HOLD) / (CH.FULL - CH.HOLD)) : 0
    const full = hold >= 1
    const rec = u >= CH.LET ? Math.exp(-7 * (u - CH.LET)) : u >= CH.TAP ? Math.exp(-12 * (u - CH.TAP)) * 0.5 : 0
    const muzzle = { x: FX + 27 * 3.4, y: FLOOR - 34.5 * 3.4 }
    // Flux.
    g.save()
    g.translate(FX, FLOOR)
    g.scale(3.4, 3.4)
    toonFlux(o, { t: this.clock, rec, hold })
    g.restore()
    // The charge at the muzzle: a glow that grows, motes drawn in, a ring when full.
    if (hold > 0) {
      const col = full ? 'rgba(127, 244, 255, 0.9)' : 'rgba(200, 255, 122, 0.8)'
      o.glow(muzzle.x, muzzle.y, 18 + hold * 46 + (full ? Math.sin(this.clock * 30) * 6 : 0), col)
      for (let k = 0; k < 8; k++) {
        const a = k * 0.785 + this.clock * 2
        const r = 90 * (1 - ((this.clock * 1.6 + k / 8) % 1))
        g.fillStyle = full ? CYAN : '#c8ff7a'
        g.globalAlpha = 0.8
        g.beginPath()
        g.arc(muzzle.x + Math.cos(a) * r, muzzle.y + Math.sin(a) * r, 4, 0, Math.PI * 2)
        g.fill()
      }
      g.globalAlpha = 1
      if (full) {
        g.strokeStyle = CYAN
        g.lineWidth = 4
        g.beginPath()
        g.arc(muzzle.x, muzzle.y, 34 + ((this.clock * 3) % 1) * 22, 0, Math.PI * 2)
        g.stroke()
      }
    }
    // The drone, its shield, its fall and its beam back.
    const popped = u >= CH.HIT && u < CH.BACK
    const back = u >= CH.BACK ? ease((u - CH.BACK) / 0.4) : 1
    const bob = Math.sin(this.clock * 2.4) * 6
    if (!popped) {
      const tink = u >= CH.TAP_HIT && u < CH.TAP_HIT + 0.3 ? 1 - (u - CH.TAP_HIT) / 0.3 : 0
      g.save()
      g.globalAlpha *= back
      this.shadow(g, DX, 0.5)
      drawDrone(o, DX, DY + bob, 2.6, this.clock, BLUE, -tink * 0.12)
      this.hexShield(g, DX, DY + bob, 96, tink, u >= CH.LET && u < CH.HIT ? clamp01((u - CH.LET) / (CH.HIT - CH.LET)) : 0)
      g.restore()
      if (u >= CH.BACK) this.beamIn(g, DX, DY, 1 - back)
    } else {
      this.burst(g, DX, DY, u - CH.HIT, BLUE.main)
    }
    // The quick pellet: out to the shield, then glancing off up and away.
    if (u >= CH.TAP && u < CH.TAP_HIT) {
      const k = (u - CH.TAP) / (CH.TAP_HIT - CH.TAP)
      this.pellet(g, muzzle.x + (DX - 100 - muzzle.x) * k, muzzle.y + (DY + 10 - muzzle.y) * k, '#ffa733', 11)
    } else if (u >= CH.TAP_HIT && u < CH.TAP_HIT + 0.45) {
      const k = (u - CH.TAP_HIT) / 0.45
      g.globalAlpha = 1 - k
      this.pellet(g, DX - 100 - k * 120, DY + 10 - k * 260, '#ffa733', 10)
      g.globalAlpha = 1
      if (k < 0.5) this.sparks(g, DX - 96, DY + 10, k * 2, '#ffffff', 8)
    }
    // The charged shot: big, cyan, a streak behind it.
    if (u >= CH.LET && u < CH.HIT) {
      const k = (u - CH.LET) / (CH.HIT - CH.LET)
      const x = muzzle.x + (DX - muzzle.x) * k
      const y = muzzle.y + (DY - muzzle.y) * k
      for (let s = 1; s <= 6; s++) {
        g.globalAlpha = 0.5 - s * 0.07
        g.fillStyle = CYAN
        g.beginPath()
        g.arc(x - s * 26, y - (DY - muzzle.y) * 0.04 * s, 30 - s * 3, 0, Math.PI * 2)
        g.fill()
      }
      g.globalAlpha = 1
      this.pellet(g, x, y, CYAN, 30)
    }
  }

  /** The drone's hex shield: faint cells, a bright rim; `tink` 1→0 flashes
   *  it white (a quick shot off it); `crack` 0→1 lights it up before it
   *  shatters to the charged shot. */
  private hexShield(g: CanvasRenderingContext2D, x: number, y: number, r: number, tink: number, crack: number): void {
    g.save()
    g.globalCompositeOperation = 'lighter'
    const body = g.createRadialGradient(x, y, r * 0.2, x, y, r)
    body.addColorStop(0, 'rgba(95, 232, 255, 0.02)')
    body.addColorStop(1, `rgba(${tink ? '255, 255, 255' : '95, 232, 255'}, ${0.28 + tink * 0.5 + crack * 0.4})`)
    g.fillStyle = body
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
    // A ring of hex cells round the rim.
    g.strokeStyle = `rgba(191, 246, 255, ${0.35 + tink * 0.6})`
    g.lineWidth = 2
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2 + this.clock * 0.3
      const cx = x + Math.cos(a) * r * 0.82
      const cy = y + Math.sin(a) * r * 0.82
      g.beginPath()
      for (let i = 0; i < 6; i++) g.lineTo(cx + Math.cos(i * Math.PI / 3) * 11, cy + Math.sin(i * Math.PI / 3) * 11)
      g.closePath()
      g.stroke()
    }
    g.strokeStyle = tink ? '#ffffff' : crack ? '#bff6ff' : CYAN
    g.lineWidth = 5 + tink * 4
    g.shadowColor = CYAN
    g.shadowBlur = 18
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.stroke()
    g.restore()
  }

  // ─── The slide dodge ─────────────────────────────────────────────────────
  //
  // The purple Stomper leaps from the right, high over Flux; its red ring
  // opens on the floor under him and closes. A beat before it lands Flux
  // slides out from under it (low, leaning back, a cyan after-image, dust,
  // speed lines); it slams down where he stood: a shock ring, dust, a shake.

  private slide(g: CanvasRenderingContext2D, u: number): void {
    const o = this.toon
    const FX0 = 230
    const FX1 = 820
    // The Stomper's leap: from the right, over to where Flux stood.
    const SX0 = 840
    const leap = clamp01((u - SL.LEAP) / (SL.LAND - SL.LEAP))
    const sx = u < SL.LEAP ? SX0 : SX0 + (FX0 - SX0) * ease(leap)
    const sy = u < SL.LEAP || u >= SL.LAND ? 0 : -Math.sin(leap * Math.PI) * 300
    const crouch = u < SL.LEAP ? clamp01((u - 0.05) / 0.3) : u >= SL.LAND ? Math.exp(-6 * (u - SL.LAND)) : 0
    const slam = u >= SL.LAND ? u - SL.LAND : -1
    // Shake on the slam.
    const shake = slam >= 0 && slam < 0.3 ? (1 - slam / 0.3) * 8 : 0
    g.save()
    g.translate(Math.sin(this.clock * 90) * shake, Math.cos(this.clock * 77) * shake * 0.6)
    // The red ring under where Flux stands, closing as it falls.
    if (u >= SL.LEAP + 0.15 && u < SL.LAND) {
      const k = clamp01((u - SL.LEAP - 0.15) / (SL.LAND - SL.LEAP - 0.15))
      g.fillStyle = `rgba(255, 74, 94, ${0.18 + 0.12 * Math.sin(this.clock * 20)})`
      g.beginPath()
      g.ellipse(FX0, FLOOR + 10, 150, 26, 0, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = RED
      g.lineWidth = 6
      g.shadowColor = RED
      g.shadowBlur = 16
      g.beginPath()
      g.ellipse(FX0, FLOOR + 10, 150, 26, 0, 0, Math.PI * 2)
      g.stroke()
      g.lineWidth = 3
      g.beginPath()
      g.ellipse(FX0, FLOOR + 10, 150 * (1 - k * 0.85), 26 * (1 - k * 0.85), 0, 0, Math.PI * 2)
      g.stroke()
      g.shadowBlur = 0
    }
    // Flux: standing, then the slide (out along the floor), then up again.
    const s = clamp01((u - SL.PRESS) / (SL.SLID - SL.PRESS))
    const fx = u < SL.PRESS ? FX0 : FX0 + (FX1 - FX0) * (1 - (1 - s) * (1 - s))
    const low = u < SL.PRESS ? 0 : u < SL.SLID ? 1 : Math.max(0, 1 - (u - SL.SLID) / 0.25)
    if (u >= SL.PRESS && u < SL.SLID + 0.2) {
      // The after-image and the speed lines behind him.
      for (let k = 3; k >= 1; k--) {
        g.save()
        g.globalAlpha *= 0.16 * (4 - k) * (1 - clamp01((u - SL.SLID) / 0.2))
        this.fluxAt(g, fx - k * 70, low, 'ghost')
        g.restore()
      }
      g.strokeStyle = 'rgba(191, 246, 255, 0.7)'
      g.lineWidth = 3
      for (let k = 0; k < 5; k++) {
        const y = FLOOR - 20 - k * 22
        g.beginPath()
        g.moveTo(fx - 120 - k * 30, y)
        g.lineTo(fx - 220 - k * 30, y)
        g.stroke()
      }
      this.dust(g, fx - 20, (u - SL.PRESS) % 0.3, 4)
    }
    this.fluxAt(g, fx, low, 'solid')
    // The Stomper (over him while airborne: drawn after).
    this.shadow(g, sx, 0.9 - Math.min(0.6, -sy / 500))
    drawStomper(o, sx, FLOOR + sy, 3, this.clock, crouch, u >= SL.LEAP && u < SL.LAND ? 1 : 0)
    if (slam >= 0 && slam < 0.6) {
      const k = slam / 0.6
      g.strokeStyle = `rgba(255, 200, 120, ${1 - k})`
      g.lineWidth = 8 * (1 - k) + 2
      g.beginPath()
      g.ellipse(FX0, FLOOR + 10, 60 + k * 260, 10 + k * 40, 0, 0, Math.PI * 2)
      g.stroke()
      this.dust(g, FX0 - 80, slam, 3)
      this.dust(g, FX0 + 80, slam, 3)
    }
    g.restore()
  }

  /** Flux at x: `low` 0 standing … 1 in the slide (low, leaning back). */
  private fluxAt(g: CanvasRenderingContext2D, x: number, low: number, look: 'solid' | 'ghost'): void {
    g.save()
    g.translate(x, FLOOR - low * 10)
    g.rotate(-0.95 * low)
    g.scale(3.4, 3.4 * (1 - low * 0.08))
    if (look === 'ghost') g.globalCompositeOperation = 'lighter'
    toonFlux(this.toon, { t: this.clock, rec: 0, hold: 0 })
    g.restore()
  }

  // ─── The wall-kick climb ─────────────────────────────────────────────────
  //
  // A tower a kick high on the right. Flux runs at it; at the wall the slide
  // key: his foot plants on the face (a cyan kick ring) and he springs up in
  // a front flip, onto the top, and lands there (dust, a sparkle). A dotted
  // arc shows the way the whole loop long.

  private static readonly TOWER = { x0: 600, x1: 900, top: FLOOR - 150 }
  private static readonly KS = 2.4

  private tower(g: CanvasRenderingContext2D): void {
    const { x0, x1, top } = LessonScreen.TOWER
    const body = g.createLinearGradient(x0, 0, x1, 0)
    body.addColorStop(0, '#2b4f86')
    body.addColorStop(1, '#1a3360')
    g.fillStyle = body
    g.fillRect(x0, top, x1 - x0, FLOOR - top)
    // Its panels and the hazard band on its lip.
    g.strokeStyle = 'rgba(95, 232, 255, 0.35)'
    g.lineWidth = 2
    for (let y = top + 50; y < FLOOR; y += 50) {
      g.beginPath()
      g.moveTo(x0, y)
      g.lineTo(x1, y)
      g.stroke()
    }
    for (let x = x0 + 75; x < x1; x += 75) {
      g.beginPath()
      g.moveTo(x, top)
      g.lineTo(x, FLOOR)
      g.stroke()
    }
    for (let x = x0; x < x1; x += 30) {
      g.fillStyle = Math.floor((x - x0) / 30) % 2 ? '#141a33' : GOLD
      g.fillRect(x, top - 12, 30, 12)
    }
    g.strokeStyle = CYAN
    g.lineWidth = 3
    g.shadowColor = CYAN
    g.shadowBlur = 10
    g.strokeRect(x0, top - 12, x1 - x0, FLOOR - top + 12)
    g.shadowBlur = 0
  }

  private kick(g: CanvasRenderingContext2D, u: number): void {
    const { x0, top } = LessonScreen.TOWER
    const S = LessonScreen.KS
    const X0 = 170
    const WALLX = x0 - 26 * S
    const LANDX = x0 + 120
    // The way, dotted.
    g.save()
    g.strokeStyle = 'rgba(95, 232, 255, 0.35)'
    g.lineWidth = 4
    g.setLineDash([4, 14])
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(X0 + 40, FLOOR - 4)
    g.lineTo(WALLX, FLOOR - 4)
    g.quadraticCurveTo(WALLX - 20, top - 170, LANDX, top - 4)
    g.stroke()
    g.restore()
    let x = X0
    let y = FLOOR
    let rot = 0
    let lean = 0
    if (u >= KI.RUN && u < KI.WALL) {
      x = X0 + (WALLX - X0) * ease((u - KI.RUN) / (KI.WALL - KI.RUN))
      lean = 0.12
    } else if (u >= KI.WALL && u < KI.TOP) {
      // The spring: up and over, in a front flip, onto the top.
      const k = (u - KI.WALL) / (KI.TOP - KI.WALL)
      x = WALLX + (LANDX - WALLX) * ease(k)
      y = FLOOR + (top - FLOOR) * k - Math.sin(k * Math.PI) * 170
      rot = k * Math.PI * 2
    } else if (u >= KI.TOP) {
      x = LANDX
      y = top
    }
    // The kick on the face: a cyan ring where his foot planted.
    if (u >= KI.WALL && u < KI.WALL + 0.45) {
      const k = (u - KI.WALL) / 0.45
      g.strokeStyle = `rgba(127, 244, 255, ${1 - k})`
      g.lineWidth = 6
      g.beginPath()
      g.ellipse(x0, FLOOR - 40, 14 + k * 30, 30 + k * 60, 0, 0, Math.PI * 2)
      g.stroke()
      this.sparks(g, x0, FLOOR - 40, k, '#bff6ff', 10)
    }
    if (u >= KI.RUN && u < KI.WALL) this.dust(g, x - 30, (u - KI.RUN) % 0.25, 2)
    g.save()
    g.translate(x, y)
    if (rot) {
      // Round his middle, not his feet.
      g.translate(0, -38 * S)
      g.rotate(rot)
      g.translate(0, 38 * S)
    } else g.rotate(lean)
    g.scale(S, S)
    toonFlux(this.toon, { t: this.clock, rec: 0, hold: 0 })
    g.restore()
    // Landed: dust, and a sparkle.
    if (u >= KI.TOP && u < KI.TOP + 0.5) this.dust(g, LANDX, u - KI.TOP, 3, top)
    if (u >= KI.TOP + 0.1 && u < KI.TOP + 1.3) this.twinkle(g, LANDX + 70, top - 190, u - KI.TOP - 0.1)
  }

  // ─── The copied weapon ───────────────────────────────────────────────────
  //
  // Three blue training drones in a row. The weapon key: Flux's buster flashes
  // to the weapon's colour and fires its big shot, which runs through all
  // three, popping each in turn; they beam back in.

  private weapon(g: CanvasRenderingContext2D, u: number): void {
    const o = this.toon
    const FX = 200
    const DRONES = [[560, FLOOR - 200], [720, FLOOR - 170], [880, FLOOR - 210]] as const
    const muzzle = { x: FX + 27 * 3.4, y: FLOOR - 34.5 * 3.4 }
    const armed = u >= WP.PRESS ? clamp01((u - WP.PRESS) / 0.15) : 0
    const rec = u >= WP.FIRE ? Math.exp(-6 * (u - WP.FIRE)) : 0
    g.save()
    g.translate(FX, FLOOR)
    g.scale(3.4, 3.4)
    toonFlux(o, { t: this.clock, rec, hold: 0 })
    g.restore()
    // The buster in the weapon's colour: a ring burst as it arms.
    if (armed > 0 && u < WP.FIRE + 0.3) {
      o.glow(muzzle.x, muzzle.y, 30 + armed * 30, hexA(this.color, 0.85))
      if (u < WP.PRESS + 0.4) {
        const k = (u - WP.PRESS) / 0.4
        g.strokeStyle = hexA(this.color, 1 - k)
        g.lineWidth = 6
        g.beginPath()
        g.arc(muzzle.x, muzzle.y, 20 + k * 70, 0, Math.PI * 2)
        g.stroke()
      }
    }
    // The shot: a big ball of the weapon's colour, straight through the row.
    const SPEED = 900
    const shotX = u >= WP.FIRE ? muzzle.x + (u - WP.FIRE) * SPEED : -1
    if (shotX >= 0 && shotX < TEX_W + 80) {
      const y = muzzle.y - 50 + Math.max(0, shotX - muzzle.x) * -0.02
      for (let s = 1; s <= 7; s++) {
        g.globalAlpha = 0.55 - s * 0.07
        g.fillStyle = this.color
        g.beginPath()
        g.arc(shotX - s * 24, y + s * 1.5, 34 - s * 3.5, 0, Math.PI * 2)
        g.fill()
      }
      g.globalAlpha = 1
      this.pellet(g, shotX, y, this.color, 34)
    }
    // The drones: popped as the shot reaches each, back in at BACK.
    DRONES.forEach(([dx, dy], i) => {
      const hitAt = WP.FIRE + (dx - muzzle.x) / SPEED
      const back = u >= WP.BACK + i * 0.15 ? ease((u - WP.BACK - i * 0.15) / 0.4) : 1
      const bob = Math.sin(this.clock * 2.4 + i * 1.3) * 6
      if (u >= hitAt && u < WP.BACK + i * 0.15) {
        this.burst(g, dx, dy, u - hitAt, BLUE.main)
        return
      }
      g.save()
      g.globalAlpha *= back
      this.shadow(g, dx, 0.4)
      drawDrone(o, dx, dy + bob, 2.1, this.clock + i, BLUE, 0)
      g.restore()
      if (u >= WP.BACK + i * 0.15) this.beamIn(g, dx, dy, 1 - back)
    })
  }

  // ─── Shared bits ─────────────────────────────────────────────────────────

  /** A machine's shadow on the floor at x (`k` its size). */
  private shadow(g: CanvasRenderingContext2D, x: number, k: number): void {
    g.fillStyle = 'rgba(0, 0, 0, 0.3)'
    g.beginPath()
    g.ellipse(x, FLOOR + 6, 70 * k, 12 * k, 0, 0, Math.PI * 2)
    g.fill()
  }

  /** A shot: a glowing ball, a white core, an ink rim. */
  private pellet(g: CanvasRenderingContext2D, x: number, y: number, color: string, r: number): void {
    this.toon.glow(x, y, r * 2.6, hexA(color, 0.85))
    g.fillStyle = color
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = INK
    g.lineWidth = 3
    g.stroke()
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.arc(x - r * 0.25, y - r * 0.25, r * 0.42, 0, Math.PI * 2)
    g.fill()
  }

  /** A machine popped `t` s ago at (x, y): a flash, a shock ring, debris
   *  in its colour tumbling down, gold bolts. */
  private burst(g: CanvasRenderingContext2D, x: number, y: number, t: number, color: string): void {
    if (t < 0.25) this.toon.glow(x, y, 160 * (1 - t / 0.25) + 40, `rgba(255, 246, 208, ${1 - t / 0.25})`)
    if (t < 0.5) {
      g.strokeStyle = `rgba(191, 246, 255, ${1 - t / 0.5})`
      g.lineWidth = 6
      g.beginPath()
      g.arc(x, y, 30 + t * 320, 0, Math.PI * 2)
      g.stroke()
    }
    const G = 900
    SCATTER.forEach((p, i) => {
      const px = x + p.vx * t
      const py = Math.min(FLOOR - 4, y + p.vy * t + 0.5 * G * t * t)
      if (t > 1.4) return
      g.save()
      g.globalAlpha *= clamp01(1.4 - t)
      g.translate(px, py)
      g.rotate(p.spin * t * 4)
      if (i % 3 === 0) {
        // A bolt: a gold hex nut.
        g.fillStyle = GOLD
        g.strokeStyle = INK
        g.lineWidth = 2.5
        g.beginPath()
        for (let k = 0; k < 6; k++) g.lineTo(Math.cos(k * Math.PI / 3) * 9, Math.sin(k * Math.PI / 3) * 9)
        g.closePath()
        g.fill()
        g.stroke()
        g.fillStyle = INK
        g.beginPath()
        g.arc(0, 0, 3, 0, Math.PI * 2)
        g.fill()
      } else {
        g.fillStyle = i % 3 === 1 ? color : '#8fa3c8'
        g.strokeStyle = INK
        g.lineWidth = 2.5
        g.fillRect(-p.r, -p.r * 0.6, p.r * 2, p.r * 1.2)
        g.strokeRect(-p.r, -p.r * 0.6, p.r * 2, p.r * 1.2)
      }
      g.restore()
    })
  }

  /** A machine beaming back in: a cyan column narrowing to nothing (`k` 1→0). */
  private beamIn(g: CanvasRenderingContext2D, x: number, y: number, k: number): void {
    if (k <= 0) return
    const w = 70 * k
    const col = g.createLinearGradient(x - w, 0, x + w, 0)
    col.addColorStop(0, 'rgba(95, 232, 255, 0)')
    col.addColorStop(0.5, `rgba(191, 246, 255, ${0.7 * k})`)
    col.addColorStop(1, 'rgba(95, 232, 255, 0)')
    g.fillStyle = col
    g.fillRect(x - w, 0, w * 2, FLOOR)
    g.strokeStyle = `rgba(191, 246, 255, ${k})`
    g.lineWidth = 3
    g.beginPath()
    g.ellipse(x, y, 80 * (1.4 - k), 16 * (1.4 - k), 0, 0, Math.PI * 2)
    g.stroke()
  }

  /** White sparks flying out from (x, y), `k` 0→1 through them. */
  private sparks(g: CanvasRenderingContext2D, x: number, y: number, k: number, color: string, n: number): void {
    g.strokeStyle = color
    g.lineWidth = 3
    g.globalAlpha = 1 - k
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.3
      const r0 = 10 + k * 40
      g.beginPath()
      g.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0)
      g.lineTo(x + Math.cos(a) * (r0 + 18), y + Math.sin(a) * (r0 + 18))
      g.stroke()
    }
    g.globalAlpha = 1
  }

  /** Dust puffs off the floor at x, `t` s into them (`floor`: their ground). */
  private dust(g: CanvasRenderingContext2D, x: number, t: number, n: number, floor = FLOOR): void {
    for (let i = 0; i < n; i++) {
      const k = clamp01(t / 0.5)
      const dx = (i - (n - 1) / 2) * 34 * (0.5 + k)
      g.fillStyle = `rgba(200, 214, 240, ${0.55 * (1 - k)})`
      g.beginPath()
      g.arc(x + dx, floor - 10 - k * 26, 12 + k * 18, 0, Math.PI * 2)
      g.fill()
    }
  }

  /** A four-point sparkle, `t` s into it. */
  private twinkle(g: CanvasRenderingContext2D, x: number, y: number, t: number): void {
    const k = Math.sin(clamp01(t / 1.2) * Math.PI)
    g.save()
    g.translate(x, y)
    g.rotate(t * 2)
    g.fillStyle = `rgba(255, 246, 208, ${k})`
    g.beginPath()
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? 6 : 30 * k
      const a = (i * Math.PI) / 4
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    g.closePath()
    g.fill()
    g.restore()
  }

  // ─── The input, over Flux's head ─────────────────────────────────────────

  /** What this lesson presses, lit while it is down: the mouse's left button
   *  and E (the charge: a ring round it fills while held), the slide key, the
   *  weapon key — or the touch button for each. */
  private input(g: CanvasRenderingContext2D, x: number, y: number, down: boolean, u: number): void {
    const kind = this.kind
    const hold = kind === 'charge' && u >= CH.HOLD && u < CH.LET ? clamp01((u - CH.HOLD) / (CH.FULL - CH.HOLD)) : 0
    if (down) {
      g.strokeStyle = 'rgba(255, 216, 74, 0.6)'
      g.lineWidth = 5
      g.beginPath()
      g.arc(x, y, 70 + ((this.clock * 3) % 1) * 18, 0, Math.PI * 2)
      g.stroke()
    }
    if (hold > 0) {
      // The charge ring: green, then cyan when full (the HUD's).
      g.strokeStyle = hold >= 1 ? CYAN : '#c8ff7a'
      g.lineWidth = 9
      g.lineCap = 'round'
      g.beginPath()
      g.arc(x, y, 62, -Math.PI / 2, -Math.PI / 2 + hold * Math.PI * 2)
      g.stroke()
      g.lineCap = 'butt'
    }
    if (this.device === 'touch') {
      const col = kind === 'charge' ? '#ff8a2a' : kind === 'weapon' ? this.color : '#2fbf8a'
      const r = down ? 46 : 52
      g.fillStyle = col
      g.strokeStyle = down ? GOLD : INK
      g.lineWidth = down ? 8 : 6
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
      g.stroke()
      g.fillStyle = '#ffffff'
      g.strokeStyle = '#ffffff'
      if (kind === 'charge') {
        // A burst: the fire button.
        g.beginPath()
        for (let i = 0; i < 16; i++) {
          const rr = i % 2 ? 10 : 24
          const a = (i * Math.PI) / 8
          g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
        }
        g.closePath()
        g.fill()
      } else if (kind === 'weapon') {
        g.beginPath()
        for (let i = 0; i < 10; i++) {
          const rr = i % 2 ? 10 : 24
          const a = -Math.PI / 2 + (i * Math.PI) / 5
          g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
        }
        g.closePath()
        g.fill()
      } else {
        // The slide: two chevrons.
        g.lineWidth = 7
        g.lineCap = 'round'
        for (const dx of [-10, 8]) {
          g.beginPath()
          g.moveTo(x + dx - 8, y - 14)
          g.lineTo(x + dx + 6, y)
          g.lineTo(x + dx - 8, y + 14)
          g.stroke()
        }
        g.lineCap = 'butt'
      }
      return
    }
    if (kind === 'charge') {
      drawMouse(g, x, y, down)
      // The slash, and E (as bound).
      g.strokeStyle = '#ffffff'
      g.lineWidth = 6
      g.lineCap = 'round'
      g.beginPath()
      g.moveTo(x + 98, y - 20)
      g.lineTo(x + 82, y + 32)
      g.stroke()
      g.lineCap = 'butt'
      drawKeyCap(g, x + 112, y + 6, keyLabel(boundCode('KeyE')), down)
      return
    }
    if (kind === 'weapon') {
      const w = drawKeyCap(g, x - 40, y, keyLabel(boundCode('Digit1')), down)
      g.strokeStyle = '#ffffff'
      g.lineWidth = 6
      g.lineCap = 'round'
      g.beginPath()
      g.moveTo(x - 40 + w + 30, y - 26)
      g.lineTo(x - 40 + w + 14, y + 26)
      g.stroke()
      g.lineCap = 'butt'
      drawKeyCap(g, x - 40 + w + 44, y, keyLabel('KeyQ'), down)
      return
    }
    // The slide and the wall-kick: the slide key (Space, as bound).
    const code = boundCode('Space')
    drawKeyCap(g, x - 70, y, code === 'Space' ? gameText('pause.keys.space', 'Space') : keyLabel(code), down)
  }
}

/** `#rrggbb` at alpha `a`, for canvas gradients and glows. */
const hexA = (hex: string, a: number): string => {
  const n = parseInt(hex.slice(1, 7), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

/** The mouse with its LEFT button lit while down (the charge's fire). */
const drawMouse = (g: CanvasRenderingContext2D, x: number, y: number, down: boolean): void => {
  g.fillStyle = '#e9f6fb'
  g.strokeStyle = INK
  g.lineWidth = 6
  roundRect(g, x - 38, y - 58, 76, 116, 36, true)
  g.fillStyle = down ? GOLD : '#9fb4cc'
  g.beginPath()
  g.moveTo(x - 2, y - 54)
  g.arcTo(x - 34, y - 54, x - 34, y - 22, 32)
  g.lineTo(x - 34, y - 8)
  g.lineTo(x - 2, y - 8)
  g.closePath()
  g.fill()
  g.beginPath()
  g.moveTo(x, y - 58)
  g.lineTo(x, y - 8)
  g.moveTo(x - 38, y - 8)
  g.lineTo(x + 38, y - 8)
  g.stroke()
  if (down) {
    g.strokeStyle = GOLD
    g.lineWidth = 4
    for (let k = 0; k < 3; k++) {
      const a = Math.PI + 0.9 - k * 0.45
      g.beginPath()
      g.moveTo(x - 40 + Math.cos(a) * 14, y - 40 + Math.sin(a) * 14)
      g.lineTo(x - 40 + Math.cos(a) * 32, y - 40 + Math.sin(a) * 32)
      g.stroke()
    }
  }
}

/**
 * A Rotor Drone in the toon look (`models/enemies.ts`, buildHeli), its eye to
 * the left (toward Flux): the round body with its band and its dark belly,
 * the mast and the two blades spinning, two little claws. Its middle at
 * (x, y), `s` the scale (about 50 units wide), `tilt` a lean (rad).
 */
export const drawDrone = (o: Toon, x: number, y: number, s: number, t: number, c: { main: string; deep: string; metal: string; eye: string; accent: string }, tilt: number): void => {
  const g = o.c
  g.save()
  g.translate(x, y)
  g.rotate(tilt)
  g.scale(s, s)
  o.lw = 1.3
  // The claws, under the body.
  for (const dx of [-7, 7]) {
    o.rr(dx - 2, 10, 4, 9, 2, c.metal, INK, 1)
    o.el(dx + (dx < 0 ? -1 : 1), 19.5, 3.4, 2.4, c.deep, INK, 1)
  }
  // The belly, the body, the band.
  o.te(0, 7, 17, 8, c.metal, '#5d6a82')
  o.te(0, -1, 22, 17, c.main, c.deep, 'rgba(255,255,255,.55)')
  o.rr(-22, -1.5, 44, 3.6, 1.8, c.deep, INK, 0.8)
  // The eye, to the left.
  o.el(-11, -4, 7, 7, INK)
  o.glow(-11, -4, 12, hexA(c.eye, 0.7))
  o.el(-11.5, -4, 4.6, 4.6, c.eye)
  o.el(-12.6, -5.4, 1.6, 1.6, '#ffffff')
  // The mast and the rotor: blades seen edge-on as they spin.
  o.rr(-2.2, -24, 4.4, 8, 1.5, c.metal, INK, 0.8)
  o.el(0, -26, 34, 3.2, 'rgba(223, 241, 255, 0.22)')
  const a = Math.cos(t * 31)
  const b = Math.sin(t * 31)
  o.el(0, -26, 30 * Math.abs(a) + 2, 2.4, c.accent, INK, 0.8)
  o.el(0, -26.4, 30 * Math.abs(b) + 2, 2.1, c.accent, INK, 0.8)
  o.el(0, -26, 3.6, 3, c.accent, INK, 1)
  o.lw = 1.5
  g.restore()
}

/**
 * The Stomper (the one-eyed hopper, `models/enemies.ts`) in the toon look:
 * a big purple dome on two spring legs, one red eye to the left, yellow
 * stripes, a grille. Feet at (x, y), `s` the scale (about 80 units tall);
 * `crouch` 0..1 squashes it for a leap, `air` 1 tucks the feet in the air.
 */
export const drawStomper = (o: Toon, x: number, y: number, s: number, t: number, crouch: number, air: number): void => {
  const g = o.c
  g.save()
  g.translate(x, y)
  g.scale(s, s)
  o.lw = 1.4
  const leg = 26 * (1 - crouch * 0.45) - air * 4
  // The legs: springs, then fat feet.
  for (const dx of [-12, 12]) {
    g.beginPath()
    for (let k = 0; k <= 6; k++) g.lineTo(dx + (k % 2 ? 4 : -4), -k * (leg / 6) - 2)
    o.paint(0, '#8a93a8', 3)
    o.te(dx, -3, 9, 4.2, PURPLE.deep, '#3a1c6a')
  }
  const by = -leg - 26 + Math.sin(t * 3) * 0.6
  // The dome.
  o.te(0, by, 30, 26 * (1 - crouch * 0.12), PURPLE.main, PURPLE.deep, 'rgba(255,255,255,.5)')
  // Yellow stripes on its brow, a grille under the eye.
  g.save()
  o.el(0, by, 30, 26 * (1 - crouch * 0.12), 0)
  g.clip()
  for (let k = 0; k < 4; k++) o.rr(-26 + k * 14, by - 24, 7, 6, 1, PURPLE.accent)
  for (let k = 0; k < 3; k++) o.rr(-20, by + 10 + k * 4, 18, 1.8, 0.9, INK)
  g.restore()
  o.el(0, by, 30, 26 * (1 - crouch * 0.12), 0, INK)
  // The one eye, to the left.
  o.el(-13, by - 4, 9, 9, INK)
  o.glow(-13, by - 4, 16, 'rgba(255, 74, 94, .75)')
  o.el(-13.5, by - 4, 6, 6, '#ff4a5e')
  o.el(-15, by - 6, 2, 2, '#ffffff')
  o.lw = 1.5
  g.restore()
}
