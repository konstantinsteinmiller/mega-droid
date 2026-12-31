import { ICON_PATHS } from '@/components/icons/iconPaths'
import type { GameIconName } from '@/components/icons/iconNames'
import type { BoardModel, BoardPage, BoardRow } from '../state/hubBoards'

/**
 * ─── Painting a rank board's face ────────────────────────────────────────────
 *
 * The game's own plates on a canvas (`tech.sass`'s look): a dark navy panel
 * with cut corners and a cyan edge, a slanted ribbon in the board's colour over
 * its top, hexagon sockets for the places (gold, silver and bronze for the
 * first three, with a bar of that colour down the row's edge) and the player's
 * own line lit cyan. Drawn in units of 1000 across, whatever the canvas has.
 */

export const FACE_W = 1000

const INK = '#070d1c'
const TONES: Record<BoardPage['tone'], [string, string, string]> = {
  gold: ['#ffe98f', '#ffcd00', '#ff9d1c'],
  silver: ['#ffffff', '#d3def2', '#8fa3c7'],
  bronze: ['#ffd9b4', '#f5a05c', '#c96a32'],
  cyan: ['#d6fbff', '#4de8ff', '#2aa4e0']
}
const MEDALS = ['', TONES.gold, TONES.silver, TONES.bronze] as const

type G = CanvasRenderingContext2D

const poly = (g: G, p: ReadonlyArray<readonly [number, number]>): void => {
  g.beginPath()
  p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
  g.closePath()
}
/** A plate with two cut corners (top left, bottom right), as the UI's are. */
const cutPlate = (g: G, x: number, y: number, w: number, h: number, c: number): void =>
  poly(g, [[x + c, y], [x + w, y], [x + w, y + h - c], [x + w - c, y + h], [x, y + h], [x, y + c]])
const hexagon = (g: G, x: number, y: number, r: number): void =>
  poly(g, [[-1, 0], [-0.5, -0.87], [0.5, -0.87], [1, 0], [0.5, 0.87], [-0.5, 0.87]].map(([a, b]) => [x + a! * r, y + b! * r] as const))
const fade = (g: G, y0: number, y1: number, stops: readonly string[]): CanvasGradient => {
  const l = g.createLinearGradient(0, y0, 0, y1)
  stops.forEach((s, i) => l.addColorStop(i / (stops.length - 1), s))
  return l
}

/** Text no wider than `max`: a little smaller first, then cut with "…". */
const text = (g: G, font: string, s: string, x: number, y: number, size: number, max: number, align: CanvasTextAlign = 'left'): void => {
  g.textAlign = align
  g.font = `${size}px ${font}`
  let w = g.measureText(s).width
  if (w > max) {
    const k = Math.max(0.72, max / w)
    g.font = `${Math.floor(size * k)}px ${font}`
    w = g.measureText(s).width
    if (w > max) {
      const all = [...s]
      while (all.length > 1 && g.measureText(all.join('') + '…').width > max) all.pop()
      s = all.join('') + '…'
    }
  }
  g.fillText(s, x, y)
}

const icon = (g: G, name: GameIconName, x: number, y: number, size: number): void => {
  g.save()
  g.translate(x - size / 2, y - size / 2)
  g.scale(size / 24, size / 24)
  g.fill(new Path2D((ICON_PATHS[name] ?? []).join('')))
  g.restore()
}

/** Lines of `s` no wider than `max` (by words; by letters where there are none). */
const wrap = (g: G, s: string, max: number): string[] => {
  const parts = s.includes(' ') ? s.split(' ').map((w, i) => (i ? ` ${w}` : w)) : [...s]
  const out: string[] = ['']
  for (const p of parts) {
    if (out[out.length - 1] && g.measureText(out[out.length - 1] + p).width > max) out.push(p.trimStart())
    else out[out.length - 1] += p
  }
  return out
}

const LEFT = 40
const RIGHT = FACE_W - 40
const TOP = 62
/** The columns: the place's middle, the name's start, the level's middle, the score's end. */
const X_RANK = 112
const X_NAME = 184
const X_LEVEL = 676
const X_SCORE = RIGHT - 26

const row = (g: G, font: string, r: BoardRow, y: number, h: number, even: boolean, foot: boolean): void => {
  const mid = y + h / 2
  const medal = MEDALS[r.medal]
  const x = LEFT + 14
  const w = RIGHT - LEFT - 28
  if (foot || r.you) {
    cutPlate(g, x, y + 3, w, h - 6, 18)
    g.fillStyle = foot ? fade(g, y, y + h, ['#2fb9f2', '#1476c4']) : 'rgba(77, 232, 255, 0.3)'
    g.fill()
    g.lineWidth = 5
    g.strokeStyle = foot ? '#a8f5ff' : '#4de8ff'
    g.stroke()
  } else {
    g.fillStyle = medal ? `${medal[1]}2e` : even ? 'rgba(143, 178, 255, 0.13)' : 'rgba(143, 178, 255, 0.05)'
    g.fillRect(x, y + 3, w, h - 6)
    if (medal) {
      g.fillStyle = medal[1]
      g.fillRect(x, y + 3, 9, h - 6)
    }
  }
  // The place: a hexagon, or a plate as wide as a long number needs (the foot).
  const hr = Math.min(46, h * 0.44)
  const size = Math.min(54, h * 0.5)
  let from = X_NAME
  if (foot) {
    g.font = `${size}px ${font}`
    const pw = Math.min(330, Math.max(hr * 2, g.measureText(r.rank).width + 44))
    cutPlate(g, x + 16, mid - hr * 0.87, pw, hr * 1.74, 14)
    g.fillStyle = INK
    g.fill()
    g.fillStyle = '#ffe98f'
    text(g, font, r.rank, x + 16 + pw / 2, mid, size, pw - 28, 'center')
    from = Math.max(X_NAME, x + 16 + pw + 26)
  } else {
    hexagon(g, X_RANK, mid, hr)
    g.fillStyle = medal ? fade(g, mid - hr, mid + hr, medal) : '#0a1226'
    g.fill()
    g.lineWidth = medal ? 6 : 4
    g.strokeStyle = medal ? INK : '#5a78b8'
    g.stroke()
    g.fillStyle = medal ? INK : '#e3ecff'
    text(g, font, r.rank, X_RANK, mid, r.rank.length > 2 ? size * 0.74 : size * 0.86, hr * 1.7, 'center')
  }
  g.fillStyle = '#ffffff'
  text(g, font, r.name, from, mid, size, (r.level ? X_LEVEL - 52 : X_SCORE - 250) - from)
  // The level in the teal hexagon it wears everywhere else in the game.
  if (r.level) {
    const lr = hr * 0.82
    hexagon(g, X_LEVEL, mid, lr)
    g.fillStyle = fade(g, mid - lr, mid + lr, ['#14554f', '#0a2530'])
    g.fill()
    g.lineWidth = 4
    g.strokeStyle = '#3fe6c6'
    g.stroke()
    g.fillStyle = '#c8fff4'
    text(g, font, r.level, X_LEVEL, mid, size * 0.72, lr * 1.6, 'center')
  }
  g.fillStyle = foot ? '#ffffff' : '#ffe98f'
  text(g, font, r.score, X_SCORE, mid, size, X_SCORE - (r.level ? X_LEVEL + 50 : X_SCORE - 240), 'right')
}

/** Paint `page` over the whole face: `W` × `H` canvas pixels. */
export const paintBoard = (g: G, W: number, H: number, page: BoardPage, model: BoardModel, font: string): void => {
  const k = W / FACE_W
  const h = H / k
  g.setTransform(k, 0, 0, k, 0, 0)
  g.clearRect(0, 0, FACE_W, h)
  g.textBaseline = 'middle'
  g.lineJoin = 'miter'
  const [hi, base, lo] = TONES[page.tone]
  // The panel: ink, navy, a lit edge, the corner brackets.
  const bottom = h - 16
  cutPlate(g, LEFT, TOP, RIGHT - LEFT, bottom - TOP, 40)
  g.fillStyle = fade(g, TOP, bottom, ['#1d3160', '#101c3c', '#0a1228'])
  g.fill()
  g.lineWidth = 16
  g.strokeStyle = INK
  g.stroke()
  g.lineWidth = 7
  g.strokeStyle = '#4de8ff'
  g.stroke()
  // The columns' names, the rows.
  const foot = page.you ? 122 : 0
  const headY = 196
  const y0 = page.place ? headY : headY + 26
  const y1 = bottom - 22 - (foot ? foot + 12 : 0)
  if (page.place) {
    const mid = (y0 + y1) / 2
    g.fillStyle = fade(g, mid - 420, mid - 130, [hi, base, lo])
    icon(g, 'trophy', FACE_W / 2, mid - 270, 270)
    g.fillStyle = '#ffffff'
    text(g, font, page.place.rank, FACE_W / 2, mid + 20, 230, 820, 'center')
    g.fillStyle = '#d3def2'
    text(g, font, page.place.of, FACE_W / 2, mid + 200, 74, 820, 'center')
  } else if (page.note) {
    g.fillStyle = '#d3def2'
    g.font = `60px ${font}`
    const lines = wrap(g, page.note, 760)
    lines.forEach((l, i) => text(g, font, l, FACE_W / 2, (y0 + y1) / 2 + (i - (lines.length - 1) / 2) * 84, 60, 800, 'center'))
  } else {
    g.fillStyle = '#9fb0d0'
    const [name, level, score] = model.cols
    const lv = page.rows.some(r => r.level)
    text(g, font, name, X_NAME, headY, 32, 380)
    if (lv) text(g, font, level, X_LEVEL, headY, 32, 150, 'center')
    text(g, font, score, X_SCORE, headY, 32, 190, 'right')
    const rh = (y1 - y0) / 10
    page.rows.forEach((r, i) => row(g, font, r, y0 + i * rh, rh, i % 2 === 0, false))
  }
  if (page.you) row(g, font, page.you, bottom - 22 - foot, foot, false, true)
  // The ribbon: slanted ends, over both edges of the panel, its tail folded back.
  const [ry, rh] = [14, 140]
  poly(g, [[14, ry + rh], [LEFT + 8, ry + rh], [LEFT + 8, ry + rh + 30]])
  g.fillStyle = lo
  g.fill()
  g.lineWidth = 6
  g.strokeStyle = INK
  g.stroke()
  poly(g, [[14, ry], [FACE_W - 14, ry], [FACE_W - 54, ry + rh], [14, ry + rh]])
  g.fillStyle = fade(g, ry, ry + rh, [hi, base, lo])
  g.fill()
  g.lineWidth = 10
  g.stroke()
  // (A band of light along its top, slanted lines at its end)
  g.fillStyle = 'rgba(255, 255, 255, 0.45)'
  poly(g, [[24, ry + 11], [FACE_W - 32, ry + 11], [FACE_W - 35, ry + 23], [24, ry + 23]])
  g.fill()
  g.fillStyle = 'rgba(7, 13, 28, 0.28)'
  for (const x of [796, 838, 880]) {
    poly(g, [[x + 40, ry + 34], [x + 62, ry + 34], [x + 32, ry + rh - 14], [x + 10, ry + rh - 14]])
    g.fill()
  }
  g.fillStyle = INK
  icon(g, page.icon, 98, ry + rh / 2 + 4, 98)
  text(g, font, page.title, 172, ry + rh / 2 + 6, 78, 610)
}
