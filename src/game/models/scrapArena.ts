import { BoxGeometry, type BufferGeometry } from 'three'
import { rbox, rcyl, rcone, torus, sph, xform, paint, stripUv } from './kit'

/**
 * ─── The Scrapper's arena, seen through the charge room's window ────────────
 * (#Event-Analysis: "a visible goal from the first room")
 *
 * A replica of the Scrapyard boss room as the fight shows it: navy panel
 * walls under a gold rail, the round blue vault in the back wall, slate
 * pillars with orange bands, crane hooks on chains with yellow tips, cyan-lit
 * consoles in the corners, a tiled floor. Only its look: nothing here is
 * solid or reachable (`sim/stages/bossPreview.ts`).
 *
 * Frame: x across the window, z toward the viewer (the window wall at
 * SCRAP_NEAR), y up from the floor. No two faces share a plane: every piece
 * sinks into or stands centimetres off what it rests on
 * (`tests/game/eventAnalysis.test.ts`).
 */

export const SCRAP_HALF_W = 10.5
export const SCRAP_NEAR = 3
export const SCRAP_FAR = 7.2
export const SCRAP_CEIL = 4.6
/** Where the boss stands and paces (the stage's middle, in front of the vault). */
export const SCRAP_STAGE_Z = -2.4

const C = {
  wall: '#2e3a63', panel: '#3c4a7a', panelDark: '#26305270', deep: '#161b33', ceil: '#1d2442',
  tileA: '#4b5574', tileB: '#3f4864', gold: '#e8b03a', goldDark: '#b9862a', slate: '#4a5577', slateDark: '#363f5c',
  orange: '#ffa53a', cyan: '#5fe2ff', vaultRim: '#8b93ad', vaultA: '#2d6bb4', vaultB: '#3f8fd6', vaultC: '#62b9ee',
  hub: '#d9f6ff', spoke: '#141a30', iron: '#6a7186', yellow: '#f2b21b', console: '#3a4466', red: '#9b1d26'
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number): BufferGeometry =>
  xform(stripUv(new BoxGeometry(w, h, d)), [x, y, z])

export interface ScrapArenaParts {
  /** Lit, no outline (floor, walls, ceiling). */
  flat: BufferGeometry[]
  /** Lit, inked (pillars, rails, vault, hooks, consoles). */
  inked: BufferGeometry[]
  glow: BufferGeometry[]
}

export const scrapArenaParts = (): ScrapArenaParts => {
  const flat: BufferGeometry[] = []
  const inked: BufferGeometry[] = []
  const glow: BufferGeometry[] = []
  const W = SCRAP_HALF_W
  const back = -SCRAP_FAR
  const depth = SCRAP_NEAR + SCRAP_FAR
  const mid = (SCRAP_NEAR - SCRAP_FAR) / 2

  // ── Floor: a dark slab, tiles standing just proud of it ──
  flat.push(paint(box(2 * W + 0.44, 0.4, depth + 0.36, 0, -0.3, mid), C.deep))
  const NX = 10
  const NZ = 5
  const tw = (2 * W - 0.4) / NX
  const td = (depth - 0.6) / NZ
  for (let i = 0; i < NX; i++) {
    for (let j = 0; j < NZ; j++) {
      flat.push(paint(box(tw - 0.07, 0.1, td - 0.07, -W + 0.2 + tw * (i + 0.5), -0.04, back + 0.3 + td * (j + 0.5)), (i + j) & 1 ? C.tileA : C.tileB))
    }
  }
  // A gold kerb along the window's side.
  inked.push(paint(box(2 * W - 0.3, 0.16, 0.3, 0, 0.03, SCRAP_NEAR - 0.35), C.gold))

  // ── Walls: back and sides, navy, under a flat ceiling ──
  flat.push(paint(box(2 * W + 0.7, SCRAP_CEIL + 0.56, 0.4, 0, SCRAP_CEIL / 2 - 0.1, back - 0.2), C.wall))
  for (const s of [-1, 1]) flat.push(paint(box(0.4, SCRAP_CEIL + 0.5, depth + 0.3, s * (W + 0.2), SCRAP_CEIL / 2 - 0.1, mid), C.wall))
  flat.push(paint(box(2 * W + 0.9, 0.4, depth + 0.7, 0, SCRAP_CEIL + 0.18, mid), C.ceil))
  // Panels on the back wall: two rows, each standing 3 cm proud.
  const PN = 8
  const pw = (2 * W - 1) / PN
  for (let i = 0; i < PN; i++) {
    const x = -W + 0.5 + pw * (i + 0.5)
    if (Math.abs(x) < 2.6) continue // the vault's place
    for (const [y, h] of [[0.95, 1.3], [2.65, 1.5]] as const) flat.push(paint(xform(rbox(pw - 0.22, h, 0.08, 0.1), [x, y, back + 0.03]), C.panel))
  }
  // Panels down the side walls.
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const z = back + 1.3 + k * 2.3
      flat.push(paint(xform(rbox(0.08, 1.4, 1.9, 0.1), [s * (W - 0.03), 2.4, z]), C.panel))
    }
  }

  // ── The gold rails: along the top and at waist height ──
  inked.push(paint(xform(rbox(2 * W - 0.2, 0.34, 0.3, 0.14), [0, SCRAP_CEIL - 0.32, back + 0.13]), C.gold))
  for (const s of [-1, 1]) inked.push(paint(xform(rbox(0.3, 0.34, depth - 0.4, 0.14), [s * (W - 0.13), SCRAP_CEIL - 0.36, mid + 0.05]), C.gold))
  for (const s of [-1, 1]) {
    // The waist pipe either side of the vault, a lit strip under it.
    const x0 = s * 2.95
    const x1 = s * (W - 0.4)
    const len = Math.abs(x1 - x0)
    inked.push(paint(xform(rcyl(0.09, len, 0.03, 10, 2), [(x0 + x1) / 2, 1.75, back + 0.32], [0, 0, Math.PI / 2]), C.iron))
    glow.push(paint(xform(rbox(len * 0.4, 0.06, 0.05, 0.02), [(x0 + x1) / 2 + s * 1.2, 1.5, back + 0.12]), s < 0 ? C.cyan : C.orange))
  }

  // ── The vault: rim, gold ring, three blue bands, eight spokes, a white hub ──
  const vy = 2.05
  const vz = back + 0.12
  inked.push(paint(xform(rcyl(2.2, 0.24, 0.05, 40, 2), [0, vy, vz], [Math.PI / 2, 0, 0]), C.vaultRim))
  inked.push(paint(xform(torus(1.92, 0.13, 10, 48), [0, vy, vz + 0.17]), C.gold))
  flat.push(paint(xform(rcyl(1.8, 0.06, 0.02, 40, 1), [0, vy, vz + 0.15], [Math.PI / 2, 0, 0]), C.vaultA))
  flat.push(paint(xform(rcyl(1.3, 0.06, 0.02, 40, 1), [0, vy, vz + 0.19], [Math.PI / 2, 0, 0]), C.vaultB))
  glow.push(paint(xform(rcyl(0.85, 0.06, 0.02, 40, 1), [0, vy, vz + 0.23], [Math.PI / 2, 0, 0]), C.vaultC))
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2
    inked.push(paint(xform(rbox(0.13, 1.7, 0.07, 0.03), [Math.sin(a) * 0.95, vy + Math.cos(a) * 0.95, vz + 0.28 + k * 0.004], [0, 0, -a]), C.spoke))
  }
  inked.push(paint(xform(rcyl(0.5, 0.16, 0.04, 24, 2), [0, vy, vz + 0.36], [Math.PI / 2, 0, 0]), C.spoke))
  glow.push(paint(xform(rcyl(0.38, 0.1, 0.03, 24, 2), [0, vy, vz + 0.42], [Math.PI / 2, 0, 0]), C.hub))
  // Two red lamps on the rim.
  for (const s of [-1, 1]) glow.push(paint(xform(sph(0.17, 10, 8), [s * 2.18, vy + 0.25, vz + 0.24]), C.red))

  // ── Pillars: a slate post, two orange bands, a footing ──
  for (const x of [-3.05, 3.05, -8.6, 8.6]) {
    const z = Math.abs(x) < 5 ? back + 0.55 : back + 2.2
    inked.push(paint(xform(rcyl(0.36, SCRAP_CEIL - 0.3, 0.06, 14, 2), [x, (SCRAP_CEIL - 0.3) / 2 + 0.02, z]), C.slate))
    inked.push(paint(xform(rcyl(0.48, 0.32, 0.06, 14, 2), [x, 0.17, z]), C.slateDark))
    for (const y of [1.6, 3.2]) {
      inked.push(paint(xform(rcyl(0.44, 0.26, 0.05, 14, 2), [x, y, z]), C.slateDark))
      glow.push(paint(xform(torus(0.42, 0.035, 6, 20), [x, y + 0.19, z], [Math.PI / 2, 0, 0]), C.orange))
    }
  }

  // ── Crane hooks on chains from the ceiling, a yellow tip on each ──
  for (const [x, z, len] of [[-6.5, -1.2, 0.9], [-1.6, -0.4, 0.6], [4.2, -1.6, 1.1], [7.9, -0.6, 0.7]] as const) {
    const top = SCRAP_CEIL - 0.02
    for (let n = 0; n < 4; n++) inked.push(paint(xform(torus(0.07, 0.02, 4, 10), [x, top - 0.1 - n * (len / 4), z], [0, n * Math.PI / 2, 0]), C.iron))
    const hy = top - len - 0.35
    inked.push(paint(xform(torus(0.16, 0.04, 6, 14, Math.PI * 1.4), [x, hy, z], [0, 0, Math.PI * 0.3]), C.iron))
    inked.push(paint(xform(rcone(0.2, 0.02, 0.42, 0.02, 14), [x, hy - 0.34, z], [Math.PI, 0, 0]), C.yellow))
  }

  // ── Consoles in the back corners, cyan lit ──
  for (const s of [-1, 1]) {
    const x = s * (W - 1.3)
    const z = back + 0.85
    inked.push(paint(xform(rbox(2.0, 1.5, 1.3, 0.12), [x, 0.76, z]), C.console))
    inked.push(paint(xform(rbox(2.2, 0.16, 1.5, 0.06), [x, 1.6, z + 0.04], [0.12, 0, 0]), C.iron))
    for (const dx of [-0.55, 0.55]) glow.push(paint(xform(rbox(0.07, 1.0, 0.05, 0.02), [x + dx, 0.78, z + 0.68]), C.cyan))
    glow.push(paint(xform(rbox(0.6, 0.12, 0.05, 0.03), [x, 1.05, z + 0.69]), C.yellow))
  }
  return { flat, inked, glow }
}
