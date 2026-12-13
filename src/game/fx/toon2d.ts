/**
 * ─── Canvas 2D in the game's toon look ──────────────────────────────────────
 *
 * The loading mini-game's drawing kit (public/js/mini-game.js: flat fills, a
 * shade tone, a highlight, ink outlines, the light from the upper left), as a
 * module for the bundle's own canvases — the Perfect Block screen
 * (`fx/blockScreen.ts`) draws Flux and the Shield Trooper with it. `toonFlux`
 * is the mini-game's Flux, line for line (feet at (0, 0), facing right, about
 * 75 units tall); scale the context to size him.
 */

export const INK = '#141a33'
const K = '#161a22'
const P = '#f5f4f1'
const SU = '#3a3f4b'
const FD = '#bdbbb6'
const T2 = Math.PI * 2

export class Toon {
  /** The outline width (context units). */
  lw = 1.5
  constructor(readonly c: CanvasRenderingContext2D) {}

  paint(f: string | CanvasGradient | 0, s?: string | 0, lw?: number): void {
    const c = this.c
    if (f) { c.fillStyle = f; c.fill() }
    if (s) { c.lineWidth = lw || this.lw; c.strokeStyle = s; c.stroke() }
  }

  el(x: number, y: number, rx: number, ry: number, f: string | CanvasGradient | 0, s?: string | 0, lw?: number): void {
    this.c.beginPath()
    this.c.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, T2)
    this.paint(f, s, lw)
  }

  rr(x: number, y: number, w: number, h: number, r: number, f: string | CanvasGradient | 0, s?: string | 0, lw?: number): void {
    const c = this.c
    c.beginPath()
    const rad = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2))
    c.moveTo(x + rad, y)
    c.arcTo(x + w, y, x + w, y + h, rad)
    c.arcTo(x + w, y + h, x, y + h, rad)
    c.arcTo(x, y + h, x, y, rad)
    c.arcTo(x, y, x + w, y, rad)
    c.closePath()
    this.paint(f, s, lw)
  }

  /** A toon ellipse: shade, lit base inset toward the light, highlight, ink. */
  te(x: number, y: number, rx: number, ry: number, b: string, d: string, h?: string): void {
    this.el(x, y, rx, ry, d)
    this.el(x - rx * 0.1, y - ry * 0.12, rx * 0.88, ry * 0.86, b)
    if (h) this.el(x - rx * 0.35, y - ry * 0.48, rx * 0.34, ry * 0.2, h)
    this.el(x, y, rx, ry, 0, INK)
  }

  /** A toon rounded box. */
  tr(x: number, y: number, w: number, h: number, r: number, b: string, d: string, hi?: string): void {
    this.rr(x, y, w, h, r, d)
    this.rr(x, y, w * 0.86, h * 0.74, r, b)
    if (hi) this.rr(x + w * 0.15, y + h * 0.14, w * 0.42, Math.max(1, h * 0.13), r / 3, hi)
    this.rr(x, y, w, h, r, 0, INK)
  }

  /** Additive glow: brightens whatever is under it. */
  glow(x: number, y: number, r: number, col: string): void {
    const c = this.c
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, col)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    c.globalCompositeOperation = 'lighter'
    this.el(x, y, r, r, g)
    c.globalCompositeOperation = 'source-over'
  }

  hex(x: number, y: number, r: number, f: string): void {
    const c = this.c
    c.beginPath()
    for (let i = 0; i < 6; i++) c.lineTo(x + Math.cos((i * Math.PI) / 3) * r, y + Math.sin((i * Math.PI) / 3) * r)
    c.closePath()
    this.paint(f, INK, 1)
  }
}

export interface FluxPose {
  /** Seconds (breath, blink). */
  t: number
  /** A shot's kick back, 0–1 (a brace against a hit too). */
  rec: number
  /** A charge held, 0–1. */
  hold: number
}

/** The mini-game's Flux, feet at (0, 0), a three-quarter turn to the right,
 *  his buster raised (`public/js/mini-game.js`'s `flux`). */
export const toonFlux = (o: Toon, s: FluxPose): void => {
  const c = o.c
  const hold = s.hold
  const b = Math.sin(s.t * 2.2) * 0.7 + hold * 2.4
  const k = -s.rec * 2.5 - hold
  const bl = s.t % 4 > 3.86 ? 0.15 : 1
  o.lw = 1.1
  o.el(1, 0, 15, 2.6, 'rgba(0,0,0,.3)')
  const bend = hold * 1.3 + s.rec * 0.9
  const leg = (x: number, w: number, far: boolean): void => {
    const base = far ? '#d8d7d4' : P
    const hi = far ? undefined : '#fff'
    o.rr(x - 2.4, -21, 4.8, 15, 2.4, SU)
    o.te(x, -16.4, 4.3 * w, 4.7, base, FD, hi)
    o.te(x + 0.6 + bend, -10.6, 3.5 * w, 3.5, base, FD, hi)
    o.te(x + 2.4, -3.6, 5.2 * w, 3.5, base, FD, hi)
    o.rr(x - 3, -1.7, 11.2 * w, 2.2, 1.1, K)
  }
  leg(-6, 0.92, true)
  leg(4.2, 1, false)
  c.save()
  c.translate(k * 0.5, b * 0.5)
  o.tr(-7.5, -28, 17, 9, 4, P, FD)
  c.translate(k * 0.5, b * 0.5)
  // The far arm hangs: pearl segments, the gunmetal fist.
  o.te(-10, -29.5, 3, 4, P, FD)
  o.te(-9.8, -24, 2.8, 3.4, P, FD)
  o.tr(-12.6, -22.6, 6.4, 6, 2.4, '#5a606e', '#2e323c', '#8a90a0')
  c.beginPath(); c.moveTo(-8.4, -21.6); c.lineTo(-8.4, -17.6); o.paint(0, INK, 0.8)
  o.rr(-5.5, -30.5, 13, 4.5, 2, SU, INK, 1)
  o.rr(-2.5, -43, 8, 4, 2, SU)
  o.tr(-8, -41, 21, 12.5, 5, P, FD, '#fff')
  o.hex(2.4, -35, 3.2, K)
  o.hex(2.4, -35, 1.9, '#ffa733')
  o.el(2, -35.5, 0.7, 0.7, '#fff0cc')
  o.glow(2.4, -35, 5, 'rgba(255,167,51,.5)')
  o.te(-9.5, -36, 4.6, 3.8, P, FD, '#fff')
  // The head: dome, crest seam, visor band, ear disc.
  c.save()
  c.translate(-k * 0.2, b * 0.4)
  o.te(-1, -56, 16, 16.5, P, FD, '#fff')
  c.beginPath(); c.moveTo(1, -72.4); c.quadraticCurveTo(11, -70, 14.5, -60); o.paint(0, 'rgba(22,26,34,.55)', 1)
  const win = (): void => { c.beginPath(); c.moveTo(-6, -60); c.quadraticCurveTo(-5, -46, 8.5, -40.6); c.lineTo(20, -40); c.lineTo(20, -60) }
  c.save()
  o.el(-1, -56, 16, 16.5, 0)
  c.clip()
  win(); o.paint(K)
  o.el(9, -46, 7, 4, '#232a36')
  c.restore()
  c.beginPath(); c.moveTo(-5.8, -54); c.quadraticCurveTo(-5, -46, 8.5, -40.6); o.paint(0, INK, 1.2)
  c.beginPath(); c.moveTo(-13.5, -51.5); c.lineTo(-8.5, -44.5); c.lineTo(4, -40.2); c.moveTo(-8.5, -44.5); c.lineTo(-5.5, -48); o.paint(0, 'rgba(22,26,34,.75)', 0.9)
  const eye = (x: number, rx: number, ry: number): void => {
    o.glow(x, -49.4, ry * 2.1, 'rgba(255,167,51,.65)')
    o.el(x, -49.4, rx, ry * bl, '#c24a08')
    o.el(x - rx * 0.1, -49.6, rx * 0.78, ry * 0.8 * bl, '#ffb21e')
    o.el(x - rx * 0.25, -50.3, rx * 0.4, ry * 0.42 * bl, '#fff3c4')
  }
  eye(4.4, 4.2, 4.3)
  eye(12.4, 2.1, 3.8)
  o.rr(-18.5, -60, 35, 7, 3.5, K, INK)
  o.rr(-12, -59, 24, 1.3, 0.6, '#3a4250')
  o.te(-16.6, -56.4, 3.8, 4.8, P, FD, '#fff')
  o.el(-16.4, -56.4, 2, 2.8, '#d9dbe0', INK, 1)
  c.restore()
  // The buster arm, raised: shoulder ball, the pearl cannon with its two dark
  // bands, the dark muzzle with its plasma ring.
  o.te(10, -35.5, 4.4, 4.2, P, FD, '#fff')
  o.tr(12, -42, 15.5, 15, 7.5, P, FD, '#fff')
  o.rr(16.5, -42.3, 3.4, 15.6, 1.2, K)
  o.rr(23.5, -42, 1.8, 15, 0.9, K)
  o.el(27, -34.5, 4, 7.5, P, INK)
  o.el(27.4, -34.5, 3, 6.2, K)
  o.el(27.6, -34.5, 2.2, 4.8, 0, hold >= 1 ? '#7ff4ff' : hold ? '#c8ff7a' : '#ffa733', 1.4)
  c.restore()
  o.lw = 1.5
}

export interface TrooperPose {
  t: number
  /** The shield: 1 raised in front of it, 0 carried at its side. */
  guard: number
  /** The gun arm: 0 low, 1 aimed level at Flux. */
  aim: number
  /** Its muzzle glowing before the shot, 0–1. */
  charge: number
  /** Thrown back by a hit, 0–1 (decays). */
  flinch: number
}

const TG = '#3fae4a'
const TGD = '#26732f'
const TGH = '#86dc8f'
const TPINK = '#ff5fb0'
const TACC = '#b8f06a'
const TMETAL = '#7f8ba3'
const DISC = '#aeb8cc'
const DISCD = '#7e8aa3'

/**
 * The Shield Trooper (`models/enemies.ts`, buildTrooper) in the same toon
 * look, feet at (0, 0), facing left (toward Flux), about 82 units tall: green
 * armour, a helmet with a dark visor band and one pink eye, the lime crest,
 * the big round steel shield on its near arm, the arm gun on the far one.
 */
export const toonTrooper = (o: Toon, s: TrooperPose): void => {
  const c = o.c
  const breathe = Math.sin(s.t * 2.4) * 0.6
  o.lw = 1.1
  o.el(0, 0, 17, 2.8, 'rgba(0,0,0,.3)')
  c.save()
  // A hit throws the upper body back from the hips.
  const leg = (x: number, far: boolean): void => {
    const m = far ? TGD : TG
    const d = far ? '#1d5a25' : TGD
    o.rr(x - 3.3, -31, 6.6, 15, 3.3, m, INK, 1)
    o.rr(x - 3, -17.5, 6, 11, 3, m, INK, 1)
    o.te(x - 1.5, -4.2, 7.2, 4.6, d, '#163f1b', far ? undefined : TGH)
  }
  leg(4, true)
  leg(-4, false)
  c.translate(0, -33)
  c.rotate(s.flinch * 0.35)
  c.translate(0, 33 + breathe * 0.4)
  o.te(0, -33, 10.5, 6.2, TGD, '#1d5a25')
  // The chest: green armour, the dark plate, the pink core.
  o.te(0, -48, 13.5, 12.5, TG, TGD, TGH)
  o.el(-4, -44, 7.5, 4.6, TGD, INK, 1)
  o.glow(-8.5, -48, 5, 'rgba(255,95,176,.6)')
  o.el(-8.5, -48, 2, 2, TPINK, INK, 0.8)
  // The head: green dome, the dark visor band, one pink eye, the crest.
  c.save()
  c.translate(-s.flinch * 1.5, breathe * 0.3)
  c.beginPath(); c.moveTo(-2.4, -74); c.lineTo(2.4, -74); c.lineTo(0.6, -84); c.closePath(); o.paint(TACC, INK, 1)
  o.te(0, -65, 10.5, 10.5, TG, TGD, TGH)
  o.rr(-11.5, -68, 14, 5.2, 2.6, '#1d2438', INK, 1)
  o.glow(-8.5, -65.4, 5, 'rgba(255,95,176,.75)')
  o.el(-8.3, -65.4, 2.3, 1.9, TPINK)
  o.el(-8.8, -65.9, 0.8, 0.7, '#ffe0f0')
  o.rr(-10.5, -60.5, 21, 2.2, 1.1, TGD, INK, 0.8)
  c.restore()
  // The gun arm, swung up to aim: level at Flux when `aim` is 1, its muzzle
  // (the lime ring) at (-22, -52).
  c.save()
  c.translate(4, -52)
  c.rotate(-(1 - s.aim) * 1.0 + s.flinch * 0.7)
  o.te(0, 0, 4.8, 4.8, TGD, '#1d5a25')
  o.rr(-24, -3.4, 22, 6.8, 3.2, TMETAL, INK, 1)
  o.rr(-23, -3.4, 20, 2.4, 1.2, '#a3adc2')
  o.rr(-11, -4.2, 2.2, 8.4, 1, '#5d6a82')
  o.el(-24, 0, 2.4, 3.8, TACC, INK, 1)
  o.el(-24.6, 0, 1.3, 2.3, '#2a3042')
  if (s.charge > 0) {
    o.glow(-25, 0, 4 + s.charge * 9, `rgba(255,95,176,${0.5 + 0.4 * s.charge})`)
    o.el(-25, 0, 1.2 + s.charge * 2.2, 1.2 + s.charge * 2.2, '#ffe0f0')
  }
  c.restore()
  // The near arm and its big round shield, strapped to the forearm as on the
  // model (TROOPER_SHIELD_UP / _DOWN): raised, the arm bent up across the
  // chest and the disc's face toward Flux, the visor peeking over its rim;
  // lowered, the arm hanging and the disc carried at the hip, its face out
  // toward the viewer. The arm runs behind the disc into its grip; the disc's
  // edge shows on the side toward the body (its thickness).
  const g = s.guard
  const L = (a: number, b: number): number => b + (a - b) * g
  const sx = -3, sy = L(-53, -51)
  const ex = L(-9, -1.5), ey = L(-44, -40)
  const hx = L(-15, 3), hy = L(-41, -31)
  const cx = L(-15.5, 3.5), cy = L(-41, -31)
  const rx = L(10.5, 11.5), ry = L(17.5, 14.5)
  const edge = L(2.6, 1.8)
  const limb = (ax: number, ay: number, bx: number, by: number, w: number): void => {
    c.lineCap = 'round'
    c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by)
    c.strokeStyle = INK; c.lineWidth = w + 2; c.stroke()
    c.strokeStyle = TG; c.lineWidth = w; c.stroke()
  }
  limb(sx, sy, ex, ey, 6.2)
  limb(ex, ey, hx, hy, 5.6)
  o.te(sx, sy, 4.8, 4.8, TGD, '#1d5a25')
  // The disc's thickness, then its rim, face, highlight, boss and stud.
  o.el(cx + edge, cy, rx + 2.2, ry + 2.2, '#1d5a25', INK)
  o.el(cx, cy, rx + 2.2, ry + 2.2, TGD, INK)
  o.el(cx - 0.4, cy, rx, ry, DISC)
  o.el(cx - 0.4, cy + ry * 0.12, rx * 0.86, ry * 0.8, DISCD)
  o.el(cx - 0.8, cy - ry * 0.06, rx * 0.84, ry * 0.82, DISC)
  o.el(cx - rx * 0.32, cy - ry * 0.38, rx * 0.34, ry * 0.26, '#d3dbea')
  o.el(cx - 0.4, cy, rx * 0.42, ry * 0.3, TG, INK, 0.8)
  o.el(cx - 0.9, cy - ry * 0.08, rx * 0.2, ry * 0.12, TGH)
  if (g > 0.5) o.glow(cx - 0.6, cy, 5, 'rgba(184,240,106,.7)')
  o.el(cx - 0.6, cy, rx * 0.17, ry * 0.12, TACC, INK, 0.6)
  o.el(cx, cy, rx + 2.2, ry + 2.2, 0, INK)
  o.el(cx, cy, rx, ry, 0, '#1d5a25', 0.8)
  c.restore()
  o.lw = 1.5
}
