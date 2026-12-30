// node tools/perf-trace/workers.mjs <out> <core mask hex, 0 = all> <hash> <rounds> (serve.mjs on 2096)
// The same extra work per picture: none, on the main thread, or on 1..3 real workers.
import { createRequire } from 'node:module'
import { writeFileSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const { chromium } = createRequire(import.meta.url)('playwright-core')
const SPOTS = (await import('./spots.mjs')).SPOTS
const [, , out, mask, hash, rounds = '3', loads = '20,60'] = process.argv
if (mask !== '0') execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${process.pid}).ProcessorAffinity = [IntPtr][int64]0x${mask}`])
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--force_low_power_gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] })
setTimeout(async () => { console.log('DEADLINE', out); await b.close().catch(() => {}); process.exit(1) }, 270000).unref()
const ctx = await b.newContext({ viewport: { width: 800, height: 390 }, deviceScaleFactor: 2.8125, hasTouch: true, isMobile: true, locale: 'en-US', userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36' })
const p = await ctx.newPage()
p.on('crash', () => { console.log('CRASH', out); process.exit(1) })
p.on('pageerror', e => console.log('ERR', e.message.slice(0, 200)))
await p.addInitScript(() => { Element.prototype.requestPointerLock = () => {} })
await p.addInitScript(SPOTS)
await p.goto(`http://localhost:2096/?device=weak&tier=bare${hash}`, { waitUntil: 'commit' })
await p.waitForLoadState('domcontentloaded')
if (!(await p.title()).includes('Mega Droid')) throw new Error('not the game on this port')
await p.waitForFunction(() => window.__trailer?.phase?.() === 'play' || document.querySelector('.controls-intro .actions button'), null, { timeout: 60000, polling: 250 })
const cdp = await ctx.newCDPSession(p)
const own = await p.evaluate(async () => {
  document.querySelector('.controls-intro .actions button')?.click()
  window.__f = (n) => { let x = 0; for (let i = 0; i < n; i++) x = Math.imul(x, 31) + i | 0; return x }; window.__spin = (n) => { let x = 0; for (let k = Math.round(n / 2e4); k > 0; k--) x ^= window.__f(20000); return x }
  window.__speed = async () => { for (let k = 0; k < 600; k++) __f(20000); const t = []; for (let k = 0; k < 15; k++) { const a = performance.now(); __spin(4e6); t.push(performance.now() - a); if (k % 3 === 2) await new Promise(r => setTimeout(r, 20)) } return Math.min(...t) }
  const T = window.__trailer; T.prepare?.(); const m = window.m = T.m(); m.hitPlayer = () => 'miss'; window.__pt.gpuEvery = 0
  if (m.freeze.shot) m.freeze.shot = { ...m.freeze.shot, dur: .01 }
  const st = m.freeze.start.bind(m.freeze); m.freeze.start = s => st({ ...s, dur: .01 })
  const t0 = performance.now(); while ((m.level.pending?.size ?? 0) && performance.now() - t0 < 20000) await new Promise(r => setTimeout(r, 200))
  const spots = window.__spots(false), at = spots[Math.min(1, spots.length - 1)]; T.tp(at[0], at[1])
  return await window.__speed()
})
const rate = 1, HOLD = +(process.env.HOLD ?? 95), BG = (process.env.BG ?? '0.6,0.4').split(',').map(Number)
await p.waitForTimeout(1500)
const setup = await p.evaluate(async ({ own, rate, HOLD, BG }) => {
  const perMs = 4e6 / own                      // turns of the loop a real ms takes here, unbraked
  const src = 'let warm=0;const cal=()=>{let b=1e9;for(let r=0;r<12;r++){const a=performance.now();for(let k=0;k<200;k++)f(20000);b=Math.min(b,performance.now()-a)}return b};' + 'const f=(n)=>{let x=0;for(let i=0;i<n;i++)x=Math.imul(x,31)+i|0;return x};for(let k=0;k<300;k++)f(2e4);onmessage=e=>{if(e.data===\'cal\'){postMessage({cal:cal()});return}const a=performance.now();for(let k=Math.round(e.data.n/2e4);k>0;k--)f(20000);postMessage({s:e.data.s,t:performance.now()-a,frame:e.data.frame})}'
  const mk = () => { const w = new Worker(URL.createObjectURL(new Blob([src]))); const o = { w, busy: false, frame: 0, took: [], age: [] }; w.onmessage = e => { if (e.data.cal) { o.per = 4e6 / e.data.cal; o.done(); return } o.busy = false; o.frame = e.data.frame; o.took.push(e.data.t); o.got = e.data.s }; return o }
  const W = window.W = [mk(), mk(), mk()], bg = [mk(), mk()]
  // Each against its own speed, one after the other, with nothing else going on
  for (const o of [...W, ...bg]) { await new Promise(r => { o.done = r; o.w.postMessage('cal') }) }
  const speeds = [perMs, ...[...W, ...bg].map(o => o.per)].map(x => +(4e6 / x).toFixed(1))
  // What a real one would send: Flux, the doors and 43 machines out, their answers back.
  const state = new Float32Array(400), into = new Float32Array(400)
  let frame = 0
  window.arm = { ms: 0, on: 0 }
  const m = window.m, up = m.update
  m.update = function (dt, first) {
    const { ms, on } = window.arm
    m.player.yaw = (frame++ % 60) * Math.PI / 30
    for (const e of m.enemies) if (e.hp > 0 && !e.boss) e.hp = e.maxHp
    // The rest of a very weak phone's picture: the core is really busy, as there.
    window.__spin((HOLD + (frame % 14) * 16.7 / 14 - 8) * perMs)
    // The graphics driver and the compositor of such a phone.
    bg.forEach((o, i) => { if (!o.busy && BG[i]) { o.busy = true; o.w.postMessage({ s: 0, n: BG[i] * (HOLD + 15) * o.per, frame }) } })
    if (ms && !on) window.__spin(ms / rate * perMs)
    if (ms && on) for (let i = 0; i < on; i++) {
      const o = W[i]
      if (o.got) { into.set(o.got); o.got = null }
      o.age.push(frame - o.frame)
      if (!o.busy) { o.busy = true; for (let k = 0; k < 400; k++) state[k] = k * .5; o.w.postMessage({ s: state, n: ms / on * o.per, frame }) }
    }
    return up.call(this, dt, first)
  }
  return { cores: navigator.hardwareConcurrency, speeds }
}, { own, rate, HOLD, BG })
const arms = [['none', 0, 0]]
for (const L of loads.split(',').map(Number)) arms.push([`main ${L}`, L, 0], [`1 worker ${L}`, L, 1], [`2 workers ${L}`, L, 2], [`3 workers ${L}`, L, 3])
if (process.env.LOOK) {
  await p.waitForTimeout(1500)
  console.log(JSON.stringify(await p.evaluate(async () => { const n0 = [window.__pt.frames.length, m.time, performance.now()]; await new Promise(r => setTimeout(r, 3000)); const f = window.__pt.frames; return { phase: __trailer.phase(), frames: f.length - n0[0], gameTime: m.time - n0[1], wall: performance.now() - n0[2], braked: await __speed(), pending: m.level.pending?.size, last: { ...f.at(-1), s: 0 }, foes: m.enemies.length, at: [m.player.x, m.player.z], freeze: !!m.freeze.shot, vis: document.visibilityState } })))
  await p.screenshot({ path: out + '.png' }); await b.close(); process.exit(0)
}
console.log('ms for the same sum: page, 3 workers, 2 others', JSON.stringify(setup.speeds))
const rows = []
for (let r = 0; r < Number(rounds); r++) for (const [name, ms, on] of r % 2 ? [...arms].reverse() : arms) {
  rows.push({ name, r, ...await p.evaluate(async ({ ms, on }) => {
    window.arm = { ms, on }
    const wait = n => new Promise(r => { const f0 = window.__pt.frames; const from = f0.length; const q = () => window.__pt.frames.length >= from + n ? r() : setTimeout(q, 0); q() })
    window.__pt.reset(); await wait(3); for (const o of W) { o.age.length = 0; o.took.length = 0 }
    window.__pt.reset(); await wait(15)
    const f = window.__pt.frames.slice(1), age = W.flatMap(o => o.age), took = W.flatMap(o => o.took)
    const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0
    return { dt: mean(f.map(x => x.dt)), js: mean(f.map(x => x.js)), age: mean(age), took: mean(took) }
  }, { ms, on }) })
  writeFileSync(out + '.json', JSON.stringify({ own, rate, cores: setup.cores, mask, hash, rows }))
}
await b.close()
writeFileSync(out + '.json', JSON.stringify({ own, rate, cores: setup.cores, mask, hash, rows }))
const mean = a => a.reduce((x, y) => x + y, 0) / a.length
console.log(out.split('/').pop(), 'mask', mask, 'calc', own.toFixed(1), 'ms brake', rate.toFixed(1))
for (const [name] of arms) { const v = rows.filter(q => q.name === name); console.log(name.padEnd(13), 'frame', mean(v.map(q => q.dt)).toFixed(1).padStart(6), 'js', mean(v.map(q => q.js)).toFixed(1).padStart(6), 'answer age', mean(v.map(q => q.age)).toFixed(2), 'worker took', mean(v.map(q => q.took)).toFixed(1), '|', v.map(q => q.dt.toFixed(0)).join(' ')) }
