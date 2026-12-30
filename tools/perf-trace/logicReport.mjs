// Turns the profiles of logic.mjs into a report of every section of the game's code.
//   node tools/perf-trace/logicReport.mjs <folder with the .json files> <report.html>
// Wants <scene>-<bare|weak>.json (tut, blaze, magnet, boss); the text below belongs to the numbers of 3.5.2.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
const [, , dir, out] = process.argv
const root = resolve(import.meta.dirname, '../..')
const { TraceMap, originalPositionFor } = createRequire(import.meta.url)(root + '/node_modules/.pnpm/@jridgewell+trace-mapping@0.3.31/node_modules/@jridgewell/trace-mapping')
const maps = new Map()
const mapOf = (url) => { const f = url.split('/').pop().split('?')[0]; if (!maps.has(f)) { const q = `${root}/dist-trace-logic/assets/${f}.map`; maps.set(f, existsSync(q) ? new TraceMap(readFileSync(q, 'utf8')) : null) } return maps.get(f) }
const where = (cf) => { const m = cf.url && mapOf(cf.url); if (!m) return ['', 0]; const o = originalPositionFor(m, { line: cf.lineNumber + 1, column: Math.max(0, cf.columnNumber) }); return [(o.source ?? '').split('/').pop(), o.line ?? 0] }
const mission = readFileSync(root + '/src/game/sim/mission.ts', 'utf8').split('\n')

const SCENES = [['tut', 'Tutorial'], ['blaze', 'Blaze'], ['magnet', 'Magnet'], ['boss', 'Boss fight']]
const CASES = ['bare', 'weak'].flatMap(t => SCENES.map(([s]) => `${s}-${t}`))
/** key: [group, name, what it does] */
const G = { draw: 'Drawing with WebGL', prep: 'Getting the picture ready', foes: 'Machines and bosses', hud: 'HUD', flux: 'Flux', tut: 'Tutorial, lessons and hints', shots: 'Shots, pickups, traps, climbing', level: 'Level upkeep', rest: 'Everything else' }
const S = {
  'gl draw': ['draw', 'Drawing the objects', 'Material, textures, positions and the draw order itself, one after the other for every visible object'],
  'gl collect': ['draw', 'Collecting what is visible', 'Walks through all visible objects, checks each against the view and sorts them'],
  'gl rest': ['draw', 'Other WebGL work', 'Setting up the picture, bones, lights'],
  updateVisibleWorld: ['prep', 'Positions of all visible objects', 'Works out where every visible part stands in the world'],
  syncEnemyVisual: ['prep', 'Posing the machines', 'Moves arms, legs and bodies of the normal machines'],
  syncMiniBoss: ['prep', 'Posing the mini-boss', 'The hound in the duel, the golem'],
  syncBossVisual: ['prep', 'Posing the boss', 'Animation of the level boss'],
  syncViewmodel: ['prep', 'Flux’s arm', 'Sway, recoil, charge glow and the charge hum'],
  hideUnseen: ['prep', 'Hiding what is out of view', 'Machines and objects behind walls'],
  wallEyeBack: ['prep', 'Camera away from walls', ''], renderAtlas: ['prep', 'Atlas', 'The companion robot’s place and pose'],
  sync: ['prep', 'Shots and objects in the picture', ''], traverseVisible: ['prep', 'Walk through visible objects', ''], walk: ['prep', 'Positions, second pass', ''],
  'WebGLRenderer.clear': ['draw', 'Clearing the picture', ''],
  moveFoe: ['foes', 'Moving and thinking', 'Path, sight, attack, keeping apart and off the walls'],
  'fine moveFoe': ['foes', 'Moving and thinking', ''], stepFoe: ['foes', 'Moving and thinking', ''],
  mayStop: ['foes', 'Which machines may stand still', 'The check for “more than a room away”'], stopStep: ['foes', 'Machines standing still', ''],
  tickHudPaced: ['hud', 'Moving HUD parts', 'Crosshair, floating numbers, speech bubble, touch layout, charge ring'],
  writeHud: ['hud', 'HUD values', 'Health, compass, minimap and the way to the boss room, 15 times a second at most'],
  tickHud: ['hud', 'Moving HUD parts', ''], vue: ['hud', 'Vue re-rendering', 'Compares and rewrites the components whose values changed'],
  updatePlayer: ['flux', 'Movement, aim and shooting', 'Walking, collisions, picking a target, firing'],
  tickAtlas: ['flux', 'Atlas flying along', ''], updateBorrowed: ['flux', 'Borrowed weapons', ''],
  'fine crimson': ['tut', 'Crimson', 'The red hero, for as long as his duel runs'],
  stepTraining: ['tut', 'Lesson rooms', 'Block, charge and other exercises, the screen in the block room'],
  'update tutorialLife.ts': ['tut', 'Civilians and the pup', ''], updateCoach: ['tut', 'Hints', 'Decides which hint to show and where'],
  'update lessons.ts': ['tut', 'Weapon lessons', ''], 'update objectives.ts': ['tut', 'Goals', ''], updateTrail: ['tut', 'Trail on the floor', 'The way to the next goal'], 'update markers.ts': ['tut', 'Floor marks', ''],
  'fine combat': ['shots', 'Shots and pickups', 'Flight, hits, bolts and capsules'], 'update combat.ts': ['shots', 'Shots and pickups', ''],
  'fine traps': ['shots', 'Traps', ''], 'update climb.ts': ['shots', 'Climbing, vents, ore wagons', 'Ladders, platforms, steam and the wagons on their track'],
  'step foresight.ts': ['shots', 'Warnings of what is about to hit', ''], 'update skyShoot.ts': ['shots', 'Flying targets', ''], 'update particles.ts': ['shots', 'Sparks and smoke', ''],
  updateRoomCulling: ['level', 'Which rooms are drawn', 'Also draws all doors in one go'], updateDoors: ['level', 'Doors', ''], stepBackfill: ['level', 'Building rooms ahead', 'Only while the next rooms are still being built'],
  'get reactivity.esm-bundler.js': ['hud', 'Reading HUD values', 'Vue’s bookkeeping when the game reads its own HUD state'], 'roomsOff mission.ts': ['foes', 'How many rooms away', ''], 'update walkthrough.ts': ['tut', 'Order of the lessons', ''],
  'update bossArena.ts': ['level', 'Boss arena', ''], 'update cityscape.ts': ['level', 'City in the background', '']
}
const FINE = [['crimson', 'fine crimson'], ['system', 'fine combat'], ['traps', 'fine traps'], ['stepFoe', 'fine moveFoe']]

const rows = new Map(), meta = {}
for (const c of CASES) {
  const j = JSON.parse(readFileSync(`${dir}/${c}.json`, 'utf8')), put = (k, v) => { const r = rows.get(k) ?? {}; r[c] = (r[c] ?? 0) + v; rows.set(k, r) }
  let total = 0
  for (const pr of j.profiles) {
    const by = new Map(pr.nodes.map(n => [n.id, n])), self = new Map()
    pr.samples.forEach((s, i) => self.set(s, (self.get(s) ?? 0) + Math.max(0, pr.timeDeltas[i])))
    const sum = (n) => (self.get(n.id) ?? 0) + (n.children ?? []).reduce((a, k) => a + sum(by.get(k)), 0)
    const kids = (n) => (n.children ?? []).map(k => by.get(k)), nm = (n) => n.callFrame.functionName
    const gl = (n) => { const all = sum(n); let d = 0, c2 = 0; const go = (x) => { for (const k of kids(x)) { if (nm(k) === 'renderObjects') d += sum(k); else if (nm(k) === 'projectObject' || nm(k) === 'sort') c2 += sum(k); else go(k) } }; go(n); put('gl draw', d); put('gl collect', c2); put('gl rest', all - d - c2) }
    const section = (n, side) => {
      const f = nm(n), [file] = where(n.callFrame)
      if (f === 'WebGLRenderer.render') return gl(n)
      if (f === 'fine') { put('own ' + side, self.get(n.id) ?? 0); for (const k of kids(n)) { const t = mission[where(k.callFrame)[1] - 1] ?? ''; put(FINE.find(([a]) => t.includes(a))?.[1] ?? 'fine ' + nm(k), sum(k)) } return }
      put(S[f] ? f : `${f} ${file}`, sum(n))
    }
    const frame = (n) => { total += sum(n); put('own frame', self.get(n.id) ?? 0); for (const k of kids(n)) { const [file] = where(k.callFrame); if (file === 'mission.ts' && (nm(k) === 'update' || nm(k) === 'render')) { put('own ' + nm(k), self.get(k.id) ?? 0); for (const q of kids(k)) section(q, nm(k)) } else put('own frame', sum(k)) } }
    const walk = (n) => { if (nm(n) === 'frame' && where(n.callFrame)[0] === 'app.ts') return frame(n); if (nm(n) === 'flushJobs') { const v = sum(n); total += v; put('vue', v); return } for (const k of kids(n)) walk(k) }
    walk(pr.nodes[0])
  }
  meta[c] = { total, ms: total / 1000 / j.pictures, own: j.own }
}
for (const r of rows.values()) for (const c of CASES) r[c] = 100 * (r[c] ?? 0) / meta[c].total
S['own update'] = ['rest', 'The step’s own code', 'Order of the step, timers, small checks']; S['own render'] = ['rest', 'The picture’s own code', '']; S['own frame'] = ['rest', 'Around the step', 'Clock, input, sound listener, quality watch']
const sec = new Map(), avg = (r, t) => SCENES.reduce((a, [s]) => a + r[`${s}-${t}`], 0) / 4
for (const [k, r] of rows) { const [g, n, d] = S[k] ?? ['rest', '', '']; const small = !n && Math.max(...CASES.map(c => r[c])) < 0.25; const id = n ? g + n : small ? 'small' : k; const e = sec.get(id) ?? { g: n ? g : 'rest', n: n || (small ? 'Many small parts' : k.replace(/ (\S+)\.(ts|js)$/, ' ($1)')), d: '', r: {}, count: 0 }; e.d ||= d; e.count++; for (const c of CASES) e.r[c] = (e.r[c] ?? 0) + r[c]; sec.set(id, e) }
const small = sec.get('small'); if (small) small.d = `${small.count} functions, each under 0.25 %`
const groups = Object.entries(G).map(([g, n]) => { const list = [...sec.values()].filter(e => e.g === g).sort((a, b) => avg(b.r, 'bare') - avg(a.r, 'bare')), r = {}; for (const c of CASES) r[c] = list.reduce((a, e) => a + e.r[c], 0); return { g, n, list, r } }).sort((a, b) => (a.g === 'rest') - (b.g === 'rest') || avg(b.r, 'bare') - avg(a.r, 'bare'))

const f1 = (v) => v.toFixed(1), esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
const rng = (r, t) => { const v = SCENES.map(([s]) => r[`${s}-${t}`]); return `${Math.round(Math.min(...v))}–${Math.round(Math.max(...v))}` }
const text = JSON.parse(readFileSync(`${dir}/text.json`, 'utf8'))
const css = readFileSync(root + '/reports/weak-phone-trace-3.4.3.html', 'utf8').match(/<style>([\s\S]*?)<\/style>/)[1]
// Groups: two bars each
const W = 1000, L = 250, max = Math.max(...groups.map(g => Math.max(avg(g.r, 'bare'), avg(g.r, 'weak')))) * 1.12, H = 46
const chart = `<svg viewBox="0 0 ${W} ${groups.length * H + 4}" role="img" aria-label="Share of the game code by group, table below">` + groups.map((g, i) => { const y = i * H + 4; return `<text x="${L - 12}" y="${y + 21}" text-anchor="end" class="lb">${g.n}</text>` + ['bare', 'weak'].map((t, k) => { const v = avg(g.r, t), w = v / max * (W - L - 60); return `<g class="m" data-t="${g.n}, ${t === 'bare' ? 'very weak' : 'weak'} phone: ${f1(v)} % on average, ${rng(g.r, t)} % by scene"><rect x="${L}" y="${y + k * 17}" width="${w}" height="15" rx="3" fill="var(--s${k + 1})"/><text x="${L + w + 7}" y="${y + k * 17 + 12}" class="an">${f1(v)} %</text></g>` }).join('') }).join('') + '</svg>'
// Whole picture: stacked
const PART = [['Game logic', '--s1'], ['Picture and HUD code', '--s2'], ['Browser: styles and layout', '--s3'], ['Browser: painting and layers', '--s4'], ['Browser: the rest', '--rest']]
const whole = `<svg viewBox="0 0 1000 ${text.whole.length * 40}" role="img" aria-label="Whole picture, table below">` + text.whole.map((w, i) => { let x = 215; const sum = w.v.reduce((a, b) => a + b, 0); return `<text x="205" y="${i * 40 + 24}" text-anchor="end" class="lb">${w.n}</text>` + w.v.map((v, k) => { const q = v / sum * 780, s = `<g class="m" data-t="${w.n}: ${PART[k][0]}, ${Math.round(v / sum * 100)} %, about ${v < 10 ? f1(v) : Math.round(v)} ms a picture"><rect x="${x}" y="${i * 40 + 6}" width="${Math.max(0, q - 2)}" height="26" rx="2" fill="var(${PART[k][1]})"/>${q > 34 ? `<text x="${x + q / 2}" y="${i * 40 + 24}" text-anchor="middle" class="in">${Math.round(v / sum * 100)} %</text>` : ''}</g>`; x += q; return s }).join('') }).join('') + '</svg>'
const cell = (v) => `<td class="n" style="background:color-mix(in srgb,var(--s1) ${Math.min(60, v * 2.4).toFixed(0)}%,transparent)">${v < 0.05 ? '–' : f1(v)}</td>`
const table = `<div class="card x"><table class="all"><thead><tr><th rowspan="2">Section</th><th colspan="4">Very weak phone, %</th><th colspan="4">Weak phone, %</th></tr><tr>${CASES.map(c => `<th class="n">${SCENES.find(([s]) => c.startsWith(s))[1]}</th>`).join('')}</tr></thead><tbody>` + groups.map(g => `<tr class="gr"><td><b>${g.n}</b></td>${CASES.map(c => `<td class="n"><b>${f1(g.r[c])}</b></td>`).join('')}</tr>` + g.list.map(e => `<tr><td>${esc(e.n)}${e.d ? `<br><small>${esc(e.d)}</small>` : ''}</td>${CASES.map(c => cell(e.r[c])).join('')}</tr>`).join('')).join('') + '</tbody></table></div>'
const legend = (a) => `<div class="lg">${a.map(([n, c]) => `<span><i style="background:var(${c})"></i>${n}</span>`).join('')}</div>`
const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${text.title}</title><style>${css}
.all td{padding:5px 8px}.all td:first-child{min-width:230px}.gr td{padding-top:16px;border-bottom:2px solid var(--line)}thead th{vertical-align:bottom}</style></head><body><main><h1>${text.title}</h1><div class="sub">${text.sub}</div>${text.body.replace('{{whole}}', legend(PART) + whole).replace('{{chart}}', legend([['Very weak phone', '--s1'], ['Weak phone', '--s2']]) + chart).replace('{{table}}', table)}</main><div id="tip"></div><script>const t=document.getElementById('tip');document.addEventListener('pointermove',e=>{const m=e.target.closest?.('.m');t.style.opacity=m?1:0;if(m){t.textContent=m.dataset.t;t.style.left=Math.min(innerWidth-t.offsetWidth-8,e.clientX+12)+'px';t.style.top=e.clientY+16+'px'}})</script></body></html>`
writeFileSync(out, html)
console.log(CASES.map(c => `${c} ${meta[c].ms.toFixed(2)}`).join(' | ')); for (const g of groups) { console.log(g.n.padEnd(34), CASES.map(c => f1(g.r[c]).padStart(6)).join('')); for (const e of g.list) console.log('   ' + e.n.padEnd(34).slice(0, 40), CASES.map(c => f1(e.r[c]).padStart(6)).join('')) }
