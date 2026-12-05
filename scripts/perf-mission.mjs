#!/usr/bin/env node
// ─── Perf over REAL mission play, on the BUILT bundle ───────────────────────
//
//   npx vite build --outDir dist           # or any build mode
//   node scripts/perf-mission.mjs [--dist dist] [--throttle 4] [--seconds 25]
//   node scripts/perf-mission.mjs --arms base,noportal --reps 3     # A/B
//
// Serves the built output, opens it headless with the in-page probe on
// (`?perfprobe=1`, see `src/use/usePerfProbe.ts`), throttles the CPU over CDP
// and PLAYS: the first mission's corridor with an in-page driver that walks,
// turns and fires, so the numbers are the game and not an idle title card.
// Reports p50/p95/p99 work-per-frame, RAF interval, long tasks and the
// step/draw split — the rows `PERF-LEDGER.md` records.
//
// Why these choices:
// - BUILT bundle, not the dev server: the dev server runs unminified modules
//   through Vite's transform; its frame times are not the shipping ones.
// - The driver runs IN the page: a CDP round trip per input event is, under
//   throttling, as slow and as noisy as the thing being measured.
// - The probe is RESET after a settle, so boot, shader compile and the JIT
//   warm-up never land in the percentiles.
// - A/B arms are INTERLEAVED (base, variant, base, variant…), each rep in a
//   fresh browser, and compared on medians: background load on the machine
//   drifts during a run, and interleaving spreads it over both arms. An arm
//   is a `?perf=` flag (`src/use/perfVariants.ts`); `base` is no flag.
// - The port is checked by <title>: a stale server from another game answers
//   happily and the run measures the wrong app.

import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join, extname, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')

const argv = process.argv.slice(2)
const arg = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : d }
const ROOT = resolve(arg('dist', 'dist'))
const THROTTLE = Number(arg('throttle', '4'))
const SECONDS = Number(arg('seconds', '25'))
const ARMS = arg('arms', 'base').split(',').map(s => s.trim()).filter(Boolean)
const REPS = Number(arg('reps', '1'))
const CHROME = arg('chrome', process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe')
const VIEW = (arg('view', '1280x720')).split('x').map(Number)
// Phone emulation: `--dpr 3 --touch` opens the touch HUD at a phone's pixel
// ratio. `--gl swiftshader` draws on the CPU: a stand-in for a fill-bound weak
// GPU (every pixel costs real time), where the desktop GPU never is.
const DPR = Number(arg('dpr', '1'))
const TOUCH = argv.includes('--touch')
const GL = arg('gl', 'd3d11')
const SHOT = arg('shot', '')
const EXTRA = arg('query', '')
// `--profile out.cpuprofile`: a CDP CPU profile of the measured window (build
// with `--minify false` to read function names).
const PROFILE = arg('profile', '')
// `--trace out.json`: a Chrome timeline trace of the measured window (style,
// layout, paint, GPU, script per thread).
const TRACE = arg('trace', '')

if (!existsSync(join(ROOT, 'index.html'))) {
  console.error(`no index.html in ${ROOT} — build first`)
  process.exit(2)
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg'
}
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  if (p === '/') p = '/index.html'
  const file = join(ROOT, p.replace(/^\/+/, ''))
  if (!file.startsWith(ROOT) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' })
  res.end(readFileSync(file))
})
const PORT = 8800 + Math.floor(Math.random() * 400)
await new Promise(r => server.listen(PORT, '127.0.0.1', r))

/** One measured run of one arm, in its own browser (Playwright gives every
 *  launch a fresh temporary profile, so no one's open Chrome is touched). */
const runOnce = async (arm) => {
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: [`--use-angle=${GL}`, '--mute-audio', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']
  })
  const page = await (await browser.newContext({
    locale: 'en-US',
    viewport: { width: VIEW[0], height: VIEW[1] },
    deviceScaleFactor: DPR,
    ...(TOUCH ? { hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (Linux; Android 11; SM-A125F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' } : {})
  })).newPage()
  await page.addInitScript(() => { Element.prototype.requestPointerLock = function () {} })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  try {
    const q = (arm === 'base' ? '?perfprobe=1' : `?perfprobe=1&perf=${arm}`) + (EXTRA ? `&${EXTRA}` : '')
    await page.goto(`http://127.0.0.1:${PORT}/${q}`)
    const title = await page.title()
    if (!/Mega Droid/i.test(title)) throw new Error(`wrong app on the port (title "${title}")`)

    // Boot and beam in, unthrottled: loading is not what this measures.
    // A fresh profile opens on the intro cutscene: skip it like a player.
    // (A tap-to-start gate may come first; it is what unlocks audio.)
    for (let i = 0; i < 3; i++) {
      const first = await page.waitForSelector('.start-gate, .cutscene-skip, .hud-layer', { timeout: 30000 })
      if (await first.evaluate(el => el.classList.contains('hud-layer'))) break
      await first.click({ force: true }).catch(() => {})
      await sleep(800)
    }
    await page.waitForSelector('.hud-layer', { timeout: 30000 })
    // Touch: the controls legend opens once after the beam-in and freezes the
    // game until it is closed, like a first-time player would.
    for (let i = 0; i < 10; i++) {
      await sleep(1000)
      const btn = await page.$('.controls-intro .actions button')
      if (btn) { await btn.click({ force: true }).catch(() => {}); break }
      if (!TOUCH && i >= 6) break
    }
    await sleep(3000)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE })

    // The in-page driver: walk the corridor, sweep the view, fire in bursts
    // (charge and release), so enemies wake, shoot back and die on camera.
    await page.evaluate(() => {
      const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }))
      const surface = document.querySelector('.input-surface')
      let t = 0
      let fireHeld = false
      const id = setInterval(() => {
        t += 0.1
        // The touch controls legend freezes the game whenever it opens.
        document.querySelector('.controls-intro .actions button')?.click()
        key('keydown', 'KeyW')
        if (Math.sin(t * 0.7) > 0.6) key('keydown', 'KeyA'); else key('keyup', 'KeyA')
        if (Math.sin(t * 0.7) < -0.6) key('keydown', 'KeyD'); else key('keyup', 'KeyD')
        const wantFire = Math.sin(t * 2.3) > 0
        if (wantFire !== fireHeld) { key(wantFire ? 'keydown' : 'keyup', 'Space'); fireHeld = wantFire }
        if (surface) {
          const r = surface.getBoundingClientRect()
          const dx = Math.sin(t * 0.9) * 14
          surface.dispatchEvent(new PointerEvent('pointermove', {
            pointerId: 1, pointerType: 'mouse', clientX: r.width * 0.7 + dx, clientY: r.height * 0.5, movementX: dx, buttons: 0, bubbles: true
          }))
        }
      }, 100)
      window.__perfDriver = () => clearInterval(id)
    })
    await sleep(TOUCH ? 12000 : 3000)
    await page.evaluate(() => {
      window.__perfProbe?.reset()
      // Raw presented frames, no warm-up: a slow arm may never reach the
      // probe's 120-frame warm-up, and a slow arm is exactly what we compare.
      const ivs = []
      let last = 0
      const tick = (t) => { if (last) ivs.push(t - last); last = t; window.__fpsRaf = requestAnimationFrame(tick) }
      window.__fpsRaf = requestAnimationFrame(tick)
      window.__fpsRead = () => {
        cancelAnimationFrame(window.__fpsRaf)
        const a = [...ivs].sort((x, y) => x - y)
        const sum = ivs.reduce((x, y) => x + y, 0)
        return { fps: sum ? ivs.length / (sum / 1000) : 0, p50: a[Math.floor(a.length / 2)] ?? 0, p95: a[Math.floor(a.length * 0.95)] ?? 0,
          canvas: (() => { const c = document.querySelector('canvas.game-canvas'); return c ? `${c.width}x${c.height}` : '' })() }
      }
    })
    if (TRACE) await browser.startTracing(page, { path: TRACE.replace('.json', `-${arm}.json`), categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.stack', 'devtools.timeline.invalidationTracking', 'toplevel', 'blink', 'cc', 'gpu', 'v8'] })
    if (PROFILE) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start') }
    await sleep(SECONDS * 1000)
    if (TRACE) await browser.stopTracing()
    if (PROFILE) {
      const { profile } = await cdp.send('Profiler.stop')
      ;(await import('node:fs')).writeFileSync(PROFILE.replace('.cpuprofile', `-${arm}.cpuprofile`), JSON.stringify(profile))
    }
    if (argv.includes('--domdump')) {
      const rows = await page.evaluate(async () => {
        const path = (el) => { const out = []; for (let e = el, k = 0; e && k < 3; e = e.parentElement, k++) out.push(e.tagName.toLowerCase() + (e.classList.length ? '.' + [...e.classList].slice(0, 2).join('.') : '')); return out.reverse().join(' > ') }
        const anims = new Map()
        for (const a of document.getAnimations()) {
          if (a.playState !== 'running') continue
          const k = `${a.constructor.name} ${a.animationName ?? ''} @ ${path(a.effect?.target)}`
          anims.set(k, (anims.get(k) ?? 0) + 1)
        }
        // Layout reads per caller (each one after a DOM write forces a recalc).
        const reads = new Map()
        const wrap = (proto, name, getter) => {
          const d = Object.getOwnPropertyDescriptor(proto, name); if (!d) return () => {}
          const orig = getter ? d.get : d.value
          const hook = function (...a) { const st = ((new Error().stack || '').split(String.fromCharCode(10))[2] || '?').trim().split('/assets/').pop(); const k = `${name} ${st}`; reads.set(k, (reads.get(k) ?? 0) + 1); return orig.apply(this, a) }
          Object.defineProperty(proto, name, getter ? { ...d, get: hook } : { ...d, value: hook })
          return () => Object.defineProperty(proto, name, d)
        }
        const undo = [wrap(Element.prototype, 'getBoundingClientRect'), wrap(Element.prototype, 'clientWidth', true), wrap(Element.prototype, 'clientHeight', true),
          wrap(HTMLElement.prototype, 'offsetWidth', true), wrap(HTMLElement.prototype, 'offsetHeight', true), wrap(window, 'getComputedStyle')]
        const muts = new Map()
        const mo = new MutationObserver((list) => { for (const m of list) { const k = `${m.type}:${m.attributeName ?? ''} @ ${path(m.target.nodeType === 1 ? m.target : m.target.parentElement)}`; muts.set(k, (muts.get(k) ?? 0) + 1) } })
        mo.observe(document.body, { subtree: true, attributes: true, childList: true, characterData: true })
        await new Promise(r => setTimeout(r, 2000))
        mo.disconnect()
        for (const u of undo) u()
        return ['-- layout reads in 2 s', ...[...reads].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${v} ${k}`), '-- running animations', ...[...anims].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${v}x ${k}`),
          '-- DOM mutations in 2 s', ...[...muts].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => `${v} ${k}`)]
      })
      for (const r of rows) console.log(r)
    }
    if (argv.includes('--dump')) {
      // What the frame draws: visible meshes inside the camera's frustum,
      // grouped by name chain, with triangles (x instances) and draw count.
      const rows = await page.evaluate(() => {
        const m = window.__perfMode
        if (!m) return ['no mode']
        const cam = m.camera
        cam.updateMatrixWorld()
        const groups = new Map()
        const proj = cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse)
        const inFrustum = (o) => {
          const g = o.geometry; if (!g) return false
          if (!g.boundingSphere) g.computeBoundingSphere()
          const sp = g.boundingSphere.clone().applyMatrix4(o.matrixWorld)
          // clip-space test of the sphere centre with a radius margin
          const e = proj.elements, c = sp.center
          const x = e[0]*c.x+e[4]*c.y+e[8]*c.z+e[12], y = e[1]*c.x+e[5]*c.y+e[9]*c.z+e[13], w = e[3]*c.x+e[7]*c.y+e[11]*c.z+e[15]
          if (o.isInstancedMesh || o.frustumCulled === false) return true
          const r = sp.radius * 2.5
          return w > -sp.radius && Math.abs(x) <= w + r && Math.abs(y) <= w + r
        }
        let total = 0, draws = 0
        m.scene.traverseVisible((o) => {
          if (!(o.isMesh || o.isLine || o.isPoints || o.isSprite)) return
          if (!inFrustum(o)) return
          const g = o.geometry
          const per = g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3
          const inst = o.isInstancedMesh ? o.count : 1
          const tris = Math.round(per * inst)
          const chain = []; let p = o
          for (let k = 0; p && k < 9; k++, p = p.parent) chain.push(p.name || (p.userData && (p.userData.kind || p.userData.id)) || p.type)
          chain[0] += ` {${(Array.isArray(o.material) ? o.material[0] : o.material)?.type}${(Array.isArray(o.material) ? o.material[0] : o.material)?.side === 1 ? "-back" : ""}}`
          const key = chain.reverse().join(' > ')
          const gr = groups.get(key) ?? { tris: 0, draws: 0, perMax: 0 }
          gr.dist = Math.round(o.getWorldPosition(o.position.clone()).distanceTo(cam.getWorldPosition(cam.position.clone())) * 10) / 10
          gr.tris += tris; gr.draws += Array.isArray(o.material) ? o.material.length : 1; gr.perMax = Math.max(gr.perMax, per)
          groups.set(key, gr); total += tris; draws++
        })
        return [`estimated visible: ${draws} objects, ${total} tris`, ...[...groups].sort((a, b) => b[1].tris - a[1].tris).slice(0, 40)
          .map(([k, v]) => `${String(v.tris).padStart(8)} tris  ${String(v.draws).padStart(3)} draws  max/mesh ${Math.round(v.perMax)}  d ${v.dist}  ${k}`)]
      })
      for (const r of rows) console.log(r)
    }
    if (argv.includes('--progs')) console.log('programs', JSON.stringify(await page.evaluate(() => ({ log: window.__progLog, fresh: window.__progNew||[], loader: performance.getEntriesByType('mark').filter(m => /loader|setMode/i.test(m.name)).map(m => [m.name, Math.round(m.startTime)]) }))))
    const raw = { ...(await page.evaluate(() => window.__fpsRead())), draws: await page.evaluate(() => window.__draws ?? null) }
    const s = { ...(await page.evaluate(() => window.__perfProbe?.summary())), raw }
    if (SHOT) await page.screenshot({ path: SHOT.replace('.png', `-${arm}.png`) })
    await page.evaluate(() => window.__perfDriver?.())
    if (!s) throw new Error('perf probe not installed')
    if (arm !== 'base' && !s.variants.includes(arm)) throw new Error(`arm "${arm}" did not take (variants ${JSON.stringify(s.variants)})`)
    if (errors.length) console.log(`  page errors (${arm}): ${errors.slice(0, 3).join(' | ')}`)
    return s
  } finally {
    await browser.close()
  }
}

const f = (v) => (typeof v === 'number' ? v.toFixed(1) : String(v))
const median = (xs) => { const a = [...xs].sort((x, y) => x - y); return a[Math.floor(a.length / 2)] }
const results = Object.fromEntries(ARMS.map(a => [a, []]))
try {
  console.log(`serving ${ROOT} · ${THROTTLE}x CPU · ${SECONDS}s per run · arms ${ARMS.join(' / ')} × ${REPS}`)
  for (let r = 0; r < REPS; r++) {
    for (const arm of ARMS) {
      const s = await runOnce(arm)
      results[arm].push(s)
      console.log(`  ${arm.padEnd(10)} rep ${r + 1}: frames ${s.frames}  work p50 ${f(s.workP50)} p95 ${f(s.workP95)}`
        + `  interval p50 ${f(s.intervalP50)} p95 ${f(s.intervalP95)}  step ${f(s.phases.step)} draw ${f(s.phases.draw)}  long ${s.longTasks}  | fps ${f(s.raw.fps)} frame p50 ${f(s.raw.p50)} p95 ${f(s.raw.p95)} canvas ${s.raw.canvas} draws ${s.raw.draws?.calls ?? '?'} tris ${s.raw.draws?.triangles ?? '?'}`)
    }
  }
  console.log('\nmedians')
  for (const arm of ARMS) {
    const rs = results[arm]
    const m = (k) => f(median(rs.map(s => s[k])))
    const mp = (k) => f(median(rs.map(s => s.phases[k])))
    console.log(`  ${arm.padEnd(10)} work p50 ${m('workP50')} p95 ${m('workP95')}  interval p50 ${m('intervalP50')} p95 ${m('intervalP95')}`
      + `  step ${mp('step')} draw ${mp('draw')}  long tasks ${m('longTasks')}`
      + `  | fps ${f(median(rs.map(s => s.raw.fps)))} frame p95 ${f(median(rs.map(s => s.raw.p95)))}`)
  }
} finally {
  server.close()
}
