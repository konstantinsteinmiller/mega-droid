// What of Flux's first-person cannon can be seen: a small depth-buffer renderer over every pose
// the game puts it in (src/game/sim/mission.ts `syncViewmodel`, src/game/sim/hub.ts).
let seed = 7
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
const S = (a, b) => a + (b - a) * rnd()
/** One pose: where the arm is and through which screen. `calm`: the plain walk. */
export const pose = (calm = false) => {
  const aspect = [0.45, 0.5, 0.56, 0.62, 0.75, 1, 1.25, 1.34, 1.6, 1.78, 2.05, 2.2, 2.4][Math.floor(rnd() * 13)], portrait = aspect < 1
  const bob = S(0, 6.3), amp = rnd(), rattle = calm ? 0 : Math.max(0, S(-1, 1)), beam = calm ? 0 : Math.max(0, S(-1, 1)), block = rnd() < 0.3 ? 1 : 0, recoil = Math.max(0, S(-0.5, 1.2)), fl = calm ? 0 : Math.max(0, S(-0.5, 1))
  const u = () => S(-1, 1)
  return {
    aspect, fov: portrait ? 58 : 50, scale: portrait ? 0.62 : 0.82, flash: rnd() < 0.3 ? rnd() : 0,
    p: [(portrait ? 0.15 : 0.25) + Math.cos(bob) * 0.012 * amp + u() * 0.019 * rattle - block * 0.05 + fl * u() * 0.08, (portrait ? -0.3 : -0.27) + Math.abs(Math.sin(bob)) * 0.014 * amp + rnd() * 0.022 * rattle - beam * 0.5 - block * 0.04 + fl * u() * 0.08, -0.62 + recoil * 0.07 + fl * u() * 0.04 + rnd() * 0.035],
    r: [0.05 + u() * 0.012 + recoil * 0.12 + fl * u() * 0.2, (portrait ? 0.16 : 0.1) + fl * u() * 0.22, fl * u() * 0.42 + u() * 0.02]
  }
}
const place = (q) => { // three's XYZ Euler
  const [x, y, z] = q.r, a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z), s = q.scale
  return [c * e, -c * f, d, a * f + b * e * d, a * e - b * f * d, -b * c, b * f - a * e * d, b * e + a * f * d, a * c].map(v => v * s)
}
/** Draws `list` ({pos: Float32Array, idx, back?: only its far sides, thick?, nor?, id: first number, clear?: hides nothing}) and gives the numbers seen, or the buffer. */
export const draw = (list, q, H = 300) => {
  const W = Math.round(H * q.aspect), z = new Float32Array(W * H).fill(-1e9), ids = new Int32Array(W * H).fill(-1), m = place(q), f = 1 / Math.tan(q.fov * Math.PI / 360)
  for (const g of list) {
    const n = g.pos.length / 3, P = new Float32Array(n * 3), k = g.scale ?? 1
    for (let i = 0; i < n; i++) { let X = g.pos[i * 3] * k, Y = g.pos[i * 3 + 1] * k, Z = g.pos[i * 3 + 2] * k; if (g.at) { X += g.at[0]; Y += g.at[1]; Z += g.at[2] } if (g.thick) { X += g.nor[i * 3] * g.thick; Y += g.nor[i * 3 + 1] * g.thick; Z += g.nor[i * 3 + 2] * g.thick } const x = m[0] * X + m[1] * Y + m[2] * Z + q.p[0], y = m[3] * X + m[4] * Y + m[5] * Z + q.p[1], w = -(m[6] * X + m[7] * Y + m[8] * Z + q.p[2]); P[i * 3] = w > 0.01 ? (x * f / q.aspect / w * 0.5 + 0.5) * W : NaN; P[i * 3 + 1] = (0.5 - y * f / w * 0.5) * H; P[i * 3 + 2] = 1 / w }
    for (let t = 0; t < g.idx.length; t += 3) {
      const a = g.idx[t] * 3, b = g.idx[t + 1] * 3, c = g.idx[t + 2] * 3, ax = P[a], ay = P[a + 1], bx = P[b], by = P[b + 1], cx = P[c], cy = P[c + 1]
      const A = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      if (!(A === A) || Math.abs(A) < 1e-9 || (g.back ? A < 0 : A > 0)) continue
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)))
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + 0.5, py = y + 0.5, u = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / A, v = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / A, w = 1 - u - v; if (u < 0 || v < 0 || w < 0) continue; const d = u * P[a + 2] + v * P[b + 2] + w * P[c + 2], i = y * W + x; if (d > z[i]) { z[i] = d; ids[i] = g.id + t / 3 } }
    }
  }
  return { ids, z, W, H }
}
export const points = (m, head) => { const p = new Float32Array(m.v * 3), n = new Float32Array(m.v * 3); for (let i = 0; i < m.v; i++) for (let a = 0; a < 3; a++) { p[i * 3 + a] = m.p16[i * 4 + a] * head.scale; n[i * 3 + a] = m.n8[i * 4 + a] / 127 } return { pos: p, nor: n } }
/** How many of `n` poses each triangle is seen in; `list` as for `draw`. */
export const seenIn = (list, n, H, calm) => { const total = Math.max(...list.map(g => g.id + g.idx.length / 3)), hits = new Uint32Array(total); for (let k = 0; k < n; k++) { const q = pose(calm), s = new Set(draw(list.map(g => g.flash ? { ...g, scale: 1 + 0.8 * q.flash } : g), q, H).ids); s.delete(-1); for (const t of s) hits[t]++ } return hits }
