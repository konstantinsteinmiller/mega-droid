// Flux's cannon as he sees it himself, for the play view: out of the full sculpt
// (src/assets/models/figures/fluxArm.bin, tools/blender/flux_arm.py), thinned out,
// and without whatever no pose of the game ever shows (its belly, its far side, the
// bore). Not for the weapon's hologram, the lab or a film: those keep the full one.
//   node tools/models/cannonArm.mjs [--dry]
// Run it again after a new export of fluxArm.bin.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readSculpt, trimMesh, writeSculpt } from './sculptFile.mjs'
import { draw, points, pose, seenIn } from './armView.mjs'
const root = resolve(import.meta.dirname, '../..'), dir = root + '/src/assets/models/figures/'
const pnpm = readdirSync(root + '/node_modules/.pnpm').find(d => d.startsWith('meshoptimizer@'))
const { MeshoptSimplifier } = await import(pathToFileURL(`${root}/node_modules/.pnpm/${pnpm}/node_modules/meshoptimizer/meshopt_simplifier.js`))
await MeshoptSimplifier.ready
/** How much of each piece stays before the unseen goes (its round edges are the picture's outline). */
const KEEP = JSON.parse(process.env.KEEP ?? '{"gunroot":0.3,"buster:butt":0.6,"gunband":0.7,"buster:barrel":0.42,"gunlip":0.3,"sight":0.25,"arm":0.4,"hull":0.36}')
const POSES = 1500, H = 420
const src = readSculpt(readFileSync(dir + 'fluxArm.bin')), { toon, hull } = src.meshes

/** Fewer triangles over the same corners; normals and paint count as well as the shape. */
const thin = (m, idx, ratio) => {
  const { pos, nor } = points(m, src.head), at = new Float32Array(m.v * 6)
  for (let i = 0; i < m.v; i++) for (let a = 0; a < 3; a++) { at[i * 6 + a] = nor[i * 3 + a]; at[i * 6 + 3 + a] = m.c8[i * 4 + a] / 255 }
  const [out] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(idx), pos, 3, at, 6, [0.25, 0.25, 0.25, 0.4, 0.4, 0.4], null, Math.max(3, Math.floor(idx.length / 3 * ratio) * 3), 1, ['Permissive'])
  return out
}
const thinned = (m, parts) => { const idx = [], list = []; let at = 0; for (const [n, k] of parts) { const out = thin(m, m.idx.slice(at * 3, (at + k) * 3), KEEP[n] ?? 0); at += k; if (!KEEP[n]) continue; idx.push(...out); list.push([n, out.length / 3]) } return { ...m, idx: new Uint16Array(idx), parts: list } }
const T = thinned(toon, toon.parts), U = thinned(hull, [['hull', hull.idx.length / 3]])
const nt = T.idx.length / 3
const hits = seenIn([{ ...points(T, src.head), idx: T.idx, id: 0 }, { ...points(U, src.head), idx: U.idx, id: nt, back: true, thick: src.head.outline }], POSES, H)
const body = trimMesh(T, t => hits[t] > 0), line = { ...trimMesh(U, t => hits[nt + t] > 0) }
const none = { v: 0, p16: new Int16Array(0), n8: new Int8Array(0), c8: new Uint8Array(0), q8: null, idx: new Uint16Array(0), parts: [] }
const out = { head: src.head, meshes: { toon: body, glow: none, hull: { ...line, parts: hull.parts } } }

// How far off is the picture? The outline of the body, in poses of its own
const A = [{ ...points(toon, src.head), idx: toon.idx, id: 0 }], B = [{ ...points(body, src.head), idx: body.idx, id: 0 }]
// (…and the lines between its pieces: a cornered band shows as much as a cornered edge)
const names = (m) => m.parts.flatMap(([n, k]) => Array(k).fill(n)), NA = names(toon), NB = names(body)
let seam = 0, area = 0, off = 0, hole = 0, worst = 0
for (let k = 0; k < 250; k++) { const q = pose(), a = draw(A, q, 600), b = draw(B, q, 600); let d = 0; for (let i = 0; i < a.ids.length; i++) { const x = a.ids[i] >= 0, y = b.ids[i] >= 0; if (x) area++; if (x !== y) d++; else if (x && NA[a.ids[i]] !== NB[b.ids[i]]) seam++; else if (x && Math.abs(1 / a.z[i] - 1 / b.z[i]) > 0.03) hole++ } off += d; worst = Math.max(worst, d) }
console.log(`body ${toon.idx.length / 3} -> thinned ${nt} -> ${body.idx.length / 3} (${body.parts.map(p => p.join(' ')).join(', ')}); outline ${hull.idx.length / 3} -> ${line.idx.length / 3}`)
console.log(`pixels off at the edge ${(off / area * 100).toFixed(2)} % (worst picture ${worst} of 600 lines' screen), between its pieces ${(seam / area * 100).toFixed(2)} %, seen into ${(hole / area * 100).toFixed(3)} %`)
if (!process.argv.includes('--dry')) { const file = writeSculpt(out); writeFileSync(dir + 'fluxArmView.bin', file); console.log(`fluxArmView.bin ${file.length} bytes`) }
