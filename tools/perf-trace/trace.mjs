// node tools/perf-trace/trace.mjs <out> "<hash>" [seconds] [cpu slow-down] [bot|tour|boss|stand] [extra query]
// Opens dist-trace (served by serve.mjs) in its own Chrome as a very weak
// phone, lets the bot play and writes <out>.json (spans, frames, long frames,
// the chip's time), <out>.trace.json (the browser's own tasks), <out>.cpuprofile
// and <out>.png.
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
import { SPOTS } from './spots.mjs'
const { chromium } = createRequire(import.meta.url)('playwright-core')
const [, , out, hash, sec = '25', slow = '4', how = 'bot', extra = ''] = process.argv
const port = process.env.PORT ?? 2096
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--force_low_power_gpu', '--mute-audio', '--enable-precise-memory-info'] })
setTimeout(async () => { console.log('DEADLINE'); await b.close().catch(() => {}); process.exit(1) }, (Number(sec) + 90) * 1000).unref()
try {
  const ctx = await b.newContext({ viewport: { width: 800, height: 390 }, deviceScaleFactor: 2.8125, hasTouch: true, isMobile: true, locale: 'en-US', userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36' })
  const p = await ctx.newPage()
  p.on('pageerror', e => console.log('ERR', e.message.slice(0, 300)))
  await p.addInitScript(() => { Element.prototype.requestPointerLock = () => {} })
  await p.addInitScript(SPOTS)
  await p.goto(`http://localhost:${port}/?device=weak&tier=${process.env.TIER ?? "bare"}${extra}${hash}`, { waitUntil: 'commit' })
  await p.waitForLoadState('domcontentloaded')
  if (!(await p.title()).includes('Mega Droid')) throw new Error('not the game on this port')
  await p.waitForFunction(() => window.__trailer?.phase?.() === 'play' || document.querySelector('.controls-intro .actions button'), null, { timeout: 45000, polling: 250 })
  await p.evaluate(() => document.querySelector('.controls-intro .actions button')?.click())
  if (how !== 'bot') await p.evaluate(async (how) => {
    const T = window.__trailer
    T.prepare?.()
    const m = T.m()
    m.hitPlayer = () => 'miss'
    const spots = window.__spots(how === 'boss')
    // Flux walks and looks round by himself, a new room every four seconds.
    let k = -1
    const go = () => {
      const t = performance.now() / 1000
      const at = how === 'boss' ? 0 : Math.floor(t / 4) % spots.length
      if (how !== 'stand' && at !== k && spots.length) { k = at; T.tp(spots[at][0], spots[at][1]) }
      if (how !== 'stand') { m.player.yaw = how === 'boss' ? Math.atan2(-(m.boss.x - m.player.x), -(m.boss.z - m.player.z)) : t * 0.8; m.input.moveX = Math.sin(t * 1.3) * 0.7; m.input.fireHeld = t % 0.8 < 0.4; m.input.firePressed ||= t % 0.8 < 0.05 }
      if (how === 'boss' && m.boss) m.boss.hp = Math.max(m.boss.hp, m.boss.maxHp * 0.6)
      setTimeout(go, 50)
    }
    go()
  }, how)
  const cdp = await ctx.newCDPSession(p)
  if (how === 'bot') await p.evaluate(() => window.__pt.startBot())
  await p.waitForFunction(() => window.__trailer.phase() === 'play', null, { timeout: 30000, polling: 250 })
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(slow) })
  await p.waitForTimeout(4000)
  // The chip's timers make the page wait for the chip: they get a turn of their own.
  await p.evaluate(() => { window.__pt.gpuEvery = 0; window.__pt.reset() })
  await p.waitForTimeout(Number(sec) * 1000)
  const r = await p.evaluate(() => window.__pt.report())
  r.clock = await p.evaluate(() => { const t = performance.now(); for (let i = 0; i < 20000; i++) window.__pt.e(699, (window.__pt.b(699), 0)); return (performance.now() - t) / 20000 })
  r.slowDown = Number(slow)
  await p.screenshot({ path: out + '.png' })
  await b.startTracing(p, { categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'toplevel', 'gpu', 'v8', 'viz', 'cc'] })
  await p.waitForTimeout(4000)
  writeFileSync(out + '.trace.json', await b.stopTracing())
  // (Slowed down, the profiler books the brake itself as "program": full speed for this part)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start')
  await p.waitForTimeout(6000)
  writeFileSync(out + '.cpuprofile', JSON.stringify((await cdp.send('Profiler.stop')).profile))
  await p.evaluate(() => { window.__pt.reset(); window.__pt.gpuEvery = 2 })
  await p.waitForTimeout(4000)
  r.gpu = await p.evaluate(() => window.__pt.report().gpu)
  writeFileSync(out + '.json', JSON.stringify(r))
  const f = r.frames
  console.log(out.split(/[\\/]/).pop(), r.gpuName, 'isolated', r.isolated, 'frames', f.length, 'fps', (f.length / r.seconds).toFixed(1), 'js', (f.reduce((a, x) => a + x.js, 0) / f.length).toFixed(1), 'draws', (f.reduce((a, x) => a + x.draws, 0) / f.length).toFixed(0), 'slow', r.slow.length, 'timer cost/frame', (r.clock * r.spans.reduce((a, s) => a + s.n, 0) / f.length).toFixed(2), 'canvas', await p.evaluate(() => [...document.querySelectorAll('canvas')].map(c => c.width + 'x' + c.height).join()))
} catch (e) { console.log('FAIL', out, String(e).slice(0, 400)) } finally { await b.close() }
