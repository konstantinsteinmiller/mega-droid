// Reads and writes the packed sculpts (layout: tools/blender/export_sculpt.py,
// reader of the game: src/game/models/sculpted.ts `parseSculpt`).
const pad4 = (n) => (n + 3) & ~3
export const readSculpt = (file) => {
  const buf = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n, meshes = {}
  for (const k of ['toon', 'glow', 'hull']) {
    const m = head.meshes[k], v = m.verts; let at = base + m.at
    const p16 = new Int16Array(buf.slice(at, at + v * 8)); at += v * 8
    const n8 = new Int8Array(buf.slice(at, at + v * 4)); at += v * 4
    const c8 = new Uint8Array(buf.slice(at, at + v * 4)); at += v * 4
    let q8 = null
    if (k === 'hull') { q8 = new Uint8Array(buf.slice(at, at + v)); at += pad4(v) }
    meshes[k] = { v, p16, n8, c8, q8, idx: new Uint16Array(buf.slice(at, at + m.tris * 6)), parts: m.parts }
  }
  return { head, meshes }
}
export const writeSculpt = ({ head, meshes }) => {
  const chunks = []; let at = 0
  const out = { ...head, meshes: {} }
  for (const k of ['toon', 'glow', 'hull']) {
    const m = meshes[k]; out.meshes[k] = { at, verts: m.v, tris: m.idx.length / 3, parts: m.parts }
    for (const a of [m.p16, m.n8, m.c8, ...(k === 'hull' ? [m.q8] : []), m.idx]) { const b = new Uint8Array(pad4(a.byteLength)); b.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); chunks.push(b); at += b.length }
  }
  let json = new TextEncoder().encode(JSON.stringify(out)); const len = pad4(json.length), j = new Uint8Array(len).fill(32); j.set(json); json = j
  const all = new Uint8Array(4 + len + at); new DataView(all.buffer).setUint32(0, len, true); all.set(json, 4); let o = 4 + len
  for (const c of chunks) { all.set(c, o); o += c.length }
  return all
}
/** Keep the triangles `keep` says (index order, parts with it) and drop the corners nobody uses. */
export const trimMesh = (m, keep) => {
  const map = new Map(), idx = [], parts = []; let t = 0
  for (const [name, n] of m.parts) { let k = 0; for (let e = t + n; t < e; t++) if (keep(t)) { k++; for (let a = 0; a < 3; a++) { const i = m.idx[t * 3 + a]; if (!map.has(i)) map.set(i, map.size); idx.push(map.get(i)) } } if (k) parts.push([name, k]) }
  const v = map.size, pick = (src, s) => { if (!src) return null; const o = new src.constructor(v * s); for (const [i, j] of map) for (let a = 0; a < s; a++) o[j * s + a] = src[i * s + a]; return o }
  return { v, p16: pick(m.p16, 4), n8: pick(m.n8, 4), c8: pick(m.c8, 4), q8: pick(m.q8, 1), idx: new Uint16Array(idx), parts }
}
