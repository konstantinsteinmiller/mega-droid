// node tools/perf-trace/ab.mjs <out> "<hash>" <tour|boss|stand|tutorial> <variant,variant,…> [rounds] [cpu slow-down]
// Switches one cost off and on again, in turns of 1.5 s within ONE run (other
// jobs on the machine then hit both sides alike). With BENCH=1 it plays frames
// of a 10 fps phone (3 logic steps and a picture) back to back instead: steadier,
// for the game's own code only, going round several rooms (<how> cranes, wagons or tour). Prints what each saves:
// the main thread's own processor time a frame, and the time between frames.
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
import { SPOTS } from './spots.mjs'
const { chromium } = createRequire(import.meta.url)('playwright-core')
const [, , out, hash, how, list, rounds = '4', slow = '4'] = process.argv
const names = list.split(',')
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--force_low_power_gpu', '--mute-audio'] })
setTimeout(async () => { console.log('DEADLINE'); await b.close().catch(() => {}); process.exit(1) }, +(process.env.LIMIT ?? 110) * 1000).unref()
const VARIANTS = () => {
  const m = window.m, T = window.__trailer
  // Work that need not run in every step of the game logic, once a picture instead (its time added up).
  let fresh = true
  const real = m.render
  // (BENCH: only its own frames count, the page's own loop stands still)
  const idle = () => window.__bench && !window.__mine
  m.render = function (...a) { if (idle()) return; fresh = true; return real.apply(this, a) }
  const up = m.update
  m.update = function (dt, first) { if (idle()) return; if (first) fresh = true; const r = up.call(this, dt, first); fresh = false; return r }
  const perPicture = (o, k, dtAt) => {
    if (!o?.[k]) return () => {}
    const f = o[k]; let owed = 0
    o[k] = function (...a) { if (!fresh) { if (dtAt >= 0) owed += a[dtAt]; return } if (dtAt >= 0) { a[dtAt] += owed; owed = 0 } return f.apply(this, a) }
    return () => { delete o[k]; if (o[k] !== f) o[k] = f }
  }
  const many = (fs) => { const un = fs.map(([o, k, at]) => perPicture(o, k, at)); return () => un.forEach(u => u()) }
  const css = (t) => { const s = document.createElement('style'); s.textContent = t; document.head.append(s); return () => s.remove() }
  const noop = (o, k) => { const own = Object.hasOwn(o, k), f = o[k]; o[k] = () => {}; return () => { if (own) o[k] = f; else delete o[k] } }
  const r = window.__pt.renderer()
  // One go every `sec` seconds of play (or every n-th go), its time added up.
  const every = (o, k, sec, dtAt, n = 0) => {
    if (!o?.[k]) return () => {}
    const own = Object.hasOwn(o, k), f = o[k]; let owed = 0, at = -1e9, i = 0
    o[k] = function (...a) {
      if (dtAt >= 0) owed += a[dtAt]
      if (n ? i++ % n : m.time - at < sec) return
      at = m.time
      if (dtAt >= 0) { a[dtAt] = owed; owed = 0 }
      return f.apply(this, a)
    }
    return () => { if (own) o[k] = f; else delete o[k] }
  }
  const all = (...un) => () => un.reverse().forEach(u => u())
  const hide = (os) => { const was = os.map(o => o.visible); os.forEach(o => { o.visible = false }); return () => os.forEach((o, i) => { o.visible = was[i] }) }
  const V = window.V = {
    // What the owner asked about (2026-12-30), each on its own and together.
    nocranes: () => all(noop(m, 'stepCraneSupply'), ...(m.roomCranes ?? []).flatMap(c => [noop(c, 'update'), hide([c.crane.root])])),
    // Which half of it costs: cranes that stand still but are drawn, or drawn no more but moving.
    cranestill: () => all(noop(m, 'stepCraneSupply'), ...(m.roomCranes ?? []).map(c => noop(c, 'update'))),
    cranehide: () => all(...(m.roomCranes ?? []).map(c => hide([c.crane.root]))),
    nowagons: () => { const o = []; m.scene.traverse(x => { if (/wagon/i.test(x.name)) o.push(x) }); return all(hide(o), ...(m.climb?.features ?? []).filter(f => f.wagons).map(f => noop(f, 'update'))) },
    trail2s: () => every(m, 'updateTrail', 2, 0),
    rooms21: () => every(m, 'updateRoomCulling', 2.1, -1),
    lock3: () => every(m, 'updateTargeting', 0, 0, 3),
    atlas115: () => all(every(m, 'tickAtlas', 1.15, 0), every(m, 'updateCoach', 1.15, -1)),
    // The lessons' own beats and holograms (they also open the doors).
    lessons115: () => every(m, 'stepTraining', 1.15, 1),
    timers: () => all(...['trail2s', 'rooms21', 'lock3', 'atlas115'].map(k => V[k]())),
    allnew: () => all(...['nocranes', 'nowagons', 'timers'].map(k => V[k]())),
    // Things that show or decide only at the picture: one go a picture is the same game.
    once: () => many([[m, 'updateRoomCulling', -1], [m, 'updateTargeting', 0], [m, 'updateCoach', -1], [m, 'updateTrail', 0], [m, 'updateDoorPrompt', 0], [m, 'tickAtlas', 0], [m, 'stepBackfill', 0], [m, 'stepTraining', 1], [m, 'stepTeases', -1], [m, 'stepCraneSupply', 0], [m, 'arenaDressing', 0], [m, 'applyStageLight', 0], [m.foresight, 'step', 1], [m.fx, 'update', 0], [m.life, 'update', 0], [m.walk, 'update', -1], [m.objects, 'update', 0], [m.lessons, 'update', 0], [m.markers, 'update', 0], ...(m.roomCranes ?? []).map(c => [c, 'update', 0])]),
    // Upper bounds: what is there to win at most.
    nomusic: () => { window.__noMusic = true; return () => { window.__noMusic = false } },
    nologic: () => { const f = m.update; m.update = () => {}; return () => { m.update = f } },
    nodraw: () => noop(r, 'render'),
    nohud: () => css('.hud-layer { display: none !important }'),
    nooverlay: () => css('.hud-layer, .pf-backdrop, .input-surface { display: none !important }'),
    // (`none` runs at every picture here, so that this one shows what the half rate saves)
    hud2: () => { window.__lean.hud = true; return () => { window.__lean.hud = false } },
    hud2still: () => all(V.hud2(), V.stillhud()),
    nohudwrite: () => noop(m, 'writeHud'),
    noenemies: () => { const e = m.enemies; m.enemies = e.filter(x => x.boss); return () => { m.enemies = e } },
    noclimb: () => (m.climb ? noop(m.climb, 'update') : () => {}),
    nocrimson: () => (m.crimson ? noop(m.crimson, 'update') : () => {}),
    // An element's size read from memory for half a second instead of asking the page to lay itself out.
    sizes: () => {
      const un = []
      for (const k of ['offsetWidth', 'offsetHeight']) {
        const d = Object.getOwnPropertyDescriptor(HTMLElement.prototype, k), kept = new WeakMap()
        Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get() { const c = kept.get(this), t = performance.now(); if (c && t - c[1] < 500) return c[0]; const v = d.get.call(this); kept.set(this, [v, t]); return v } })
        un.push(() => Object.defineProperty(HTMLElement.prototype, k, d))
      }
      return () => un.forEach(u => u())
    },
    noculling: () => noop(m, 'updateRoomCulling'),
    // Everything see-through but the shots and the marks on the floor.
    noglass: () => { const h = []; m.scene.traverseVisible(o => { if (o.isMesh && o.material?.transparent) h.push(o) }); h.forEach(o => { o.visible = false }); return () => h.forEach(o => { o.visible = true }) },
    noarm: () => { const v = m.vmScene.visible; m.vmScene.visible = false; return () => { m.vmScene.visible = v } },
    all: () => { const un = ['once', 'stillhud', 'nomusic', 'noclimb', 'sizes', 'skyshell'].map(k => window.V[k]()); return () => un.reverse().forEach(u => u()) },
    // The HUD's own CSS animations stopped where they stand.
    stillhud: () => css('.hud-layer *, .hud-layer *::before, .hud-layer *::after { animation-play-state: paused !important; transition: none !important }'),
    // No touch hints (the pointing hand and its rings) at all.
    nohints: () => css('.hud-layer .hint, .hud-layer .glyph, .hud-layer .glyph-box { display: none !important }'),
    // The HUD on a layer of its own that cannot reach the rest of the page.
    contain: () => css('.hud-layer { contain: strict }'),
    // A sky level's rooms past the next door as plain shells, as every other level has them.
    skyshell: () => { const t = m.map.terrain, c = t?.clouds; if (!c) return () => {}; t.clouds = undefined; return () => { t.clouds = c } },
    half: () => { let odd = false; const f = m.update; let owed = 0; m.update = (dt, first) => { owed += dt; odd = !odd; if (odd && !first) return; const d = owed; owed = 0; f.call(m, Math.min(d, 1 / 15), first) }; return () => { m.update = f } },
    none: () => () => {}
  }
}
try {
  const ctx = await b.newContext({ viewport: { width: 800, height: 390 }, deviceScaleFactor: 2.8125, hasTouch: true, isMobile: true, locale: 'en-US', userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36' })
  const p = await ctx.newPage()
  p.on('pageerror', e => console.log('ERR', e.message.slice(0, 200)))
  await p.addInitScript(() => {
    Element.prototype.requestPointerLock = () => {}
    const si = window.setInterval
    window.setInterval = (f, ...a) => { const music = /currentTime\s*\+\s*0?\.15/.test(String(f)); if (music) window.__music = true; return si(music ? () => { if (!window.__noMusic) f() } : f, ...a) }
  })
  await p.addInitScript(SPOTS)
  await p.goto(`http://localhost:${process.env.PORT ?? 2096}/?device=weak${process.env.TIER === 'weak' ? '' : '&tier=bare'}${hash}`, { waitUntil: 'domcontentloaded' })
  await p.waitForFunction(() => window.__trailer?.phase?.() === 'play', null, { timeout: 45000, polling: 250 })
  await p.evaluate((how) => {
    document.querySelector('.controls-intro .actions button')?.click()
    const T = window.__trailer; T.prepare?.()
    const m = window.m = T.m(); m.hitPlayer = () => 'miss'
    window.__pt.gpuEvery = 0
    const spots = window.__spots(how === 'boss'), at = spots[Math.min(1, spots.length - 1)]
    // BENCH goes round these: `tour` rooms with machines, `cranes` under each crane, `wagons` the rooms with the trail.
    const rooms = (ids) => ids.map(id => { const e = m.enemies.find(x => x.room === id && x.y < 0.6 && !x.boss); const r = m.map.rooms[id]; return e ? [e.x + 0.6, e.z + 0.6] : [(r.x0 + r.w / 2) * 3, (r.z0 + r.h / 2) * 3] })
    window.__at = how === 'cranes' ? rooms([...new Set(m.roomCranes.map(c => c.spot.room))]) : how === 'wagons' ? rooms([...new Set((m.climb.features.find(f => f.wagons)?.trail.rooms ?? []).map(r => r.room))]) : spots
    if (how !== 'tutorial') T.tp(at[0], at[1])
    const go = () => { const t = performance.now() / 1000; if (how === 'boss' && m.boss) { m.boss.hp = Math.max(m.boss.hp, m.boss.maxHp * 0.6); T.face(m.boss.x, m.boss.z) } else m.player.yaw = t * 1.05; m.input.moveX = Math.sin(t * 2.1) * 0.7; for (const e of m.enemies) if (e.hp > 0 && !e.boss) e.hp = e.maxHp; setTimeout(go, 50) }
    go()
  }, how)
  await p.evaluate(async () => { window.__lean = await window.__pt.lean(); window.__lean.hud = false })
  await p.evaluate(VARIANTS)
  const cdp = await ctx.newCDPSession(p)
  await cdp.send('Performance.setTimeDomain', { timeDomain: 'threadTicks' }).catch(() => {})
  await cdp.send('Performance.enable', { timeDomain: 'threadTicks' })
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(slow) })
  await p.waitForTimeout(3000)
  const met = async () => { const o = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value])); return { cpu: o.TaskDuration, script: o.ScriptDuration, layout: o.LayoutDuration + o.RecalcStyleDuration } }
  const block = async (v, k) => {
    // (cranes, wagons: another of their rooms each round)
    await p.evaluate(([v, k, go]) => { if (go && window.__k !== k) { window.__k = k; const at = window.__at[k % window.__at.length]; window.__trailer.tp(at[0], at[1]) } window.off = window.V[v]() }, [v, k, how === 'cranes' || how === 'wagons'])
    await p.waitForTimeout(150)
    await p.evaluate(() => window.__pt.reset()); const a = await met()
    await p.waitForTimeout(+(process.env.BLOCK ?? 1350))
    const z = await met(); const f = await p.evaluate(() => { const f = window.__pt.frames; const r = { n: f.length, ms: f.length ? (f.at(-1).t - f[0].t) / Math.max(1, f.length - 1) : 0, js: f.reduce((a, x) => a + x.js, 0) / Math.max(1, f.length) }; window.off(); return r })
    return { cpu: (z.cpu - a.cpu) * 1000 / Math.max(1, f.n), ms: f.ms, js: f.js }
  }
  const bench = async (v, k) => {
    const t = await p.evaluate(async ([v, k]) => {
      const m = window.m, t = [], at = window.__at[k % window.__at.length], T = window.__trailer
      window.__bench = true; window.__mine = true
      if (window.__k !== k) { window.__k = k; T.tp(at[0], at[1]); for (let i = 0; i < 12; i++) { m.update(0.1, true); m.render(0.5, 0.1) } }
      const off = window.V[v](), info = window.__pt.renderer().info
      info.autoReset = false; let draws = 0, tris = 0
      // (Frames of a 10 fps phone: one step and a picture, the same turn of the head every time)
      for (let i = 0; i < 88; i++) {
        m.player.yaw = i * 0.15
        for (const e of m.enemies) if (e.hp > 0 && !e.boss) e.hp = e.maxHp
        info.reset()
        window.__mine = true
        const a = performance.now()
        m.update(0.1, true)
        m.render(0.5, 0.1)
        const z = performance.now() - a
        window.__mine = false
        if (i >= 4) { t.push(z); draws += info.render.calls; tris += info.render.triangles }
        if (i % 4 === 3) await new Promise(r => setTimeout(r))
      }
      // (Mean of all but the slowest tenth: work done every 2 s must count, a clean-up of memory must not)
      off(); info.autoReset = true
      const n = t.length; t.sort((a, b) => a - b); return { ms: t.slice(0, Math.floor(n * 0.93)).reduce((a, b) => a + b, 0) / Math.floor(n * 0.93), draws: draws / n, tris: tris / n }
    }, [v, k])
    return { cpu: t.ms, ms: t.ms, js: t.ms, draws: t.draws, tris: t.tris }
  }
  if (process.env.BENCH) { await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await p.evaluate(() => { const g = window.__game?.app; g?.setWanted?.(false) }) }
  const res = Object.fromEntries(names.map(n => [n, []]))
  const run = process.env.BENCH ? bench : block
  let base = await run('none', 0)
  for (let k = 0; k < Number(rounds); k++) for (const n of k % 2 ? [...names].reverse() : names) {
    if (n === (k % 2 ? names.at(-1) : names[0])) base = await run('none', k)
    const v = await run(n, k); const next = await run('none', k)
    res[n].push({ d0: (base.draws + next.draws) / 2, d: v.draws, t0: (base.tris + next.tris) / 2, t: v.tris, cpu0: (base.cpu + next.cpu) / 2, cpu: v.cpu, ms0: (base.ms + next.ms) / 2, ms: v.ms }); base = next
  }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
  const table = names.map(n => {
    const d = res[n], s = d.map(x => x.cpu0 - x.cpu), sd = Math.sqrt(mean(s.map(x => (x - mean(s)) ** 2)) / Math.max(1, s.length - 1))
    return { variant: n, cpu0: mean(d.map(x => x.cpu0)), cpu: mean(d.map(x => x.cpu)), se: sd, ms0: mean(d.map(x => x.ms0)), ms: mean(d.map(x => x.ms)), d0: mean(d.map(x => x.d0)), d: mean(d.map(x => x.d)), t0: mean(d.map(x => x.t0)), t: mean(d.map(x => x.t)), rounds: d, better: s.filter(x => x > 0).length + '/' + s.length }
  })
  await p.screenshot({ path: out + '.png' })
  writeFileSync(out + '.ab.json', JSON.stringify(table))
  console.log(out.split(/[\\/]/).pop(), 'music timer', await p.evaluate(() => !!window.__music))
  for (const t of table) console.log(t.variant.padEnd(10), 'cpu', t.cpu0.toFixed(2), '→', t.cpu.toFixed(2), `(${(100 * (t.cpu / t.cpu0 - 1)).toFixed(0)} % ±${(100 * t.se / t.cpu0).toFixed(0)}, ${t.better})`, 'frame', t.ms0.toFixed(0), '→', t.ms.toFixed(0), `(${(1000 / t.ms0).toFixed(1)} → ${(1000 / t.ms).toFixed(1)} fps)`, process.env.BENCH ? `draws ${t.d0.toFixed(1)} → ${t.d.toFixed(1)}, triangles ${t.t0.toFixed(0)} → ${t.t.toFixed(0)}` : '')
} catch (e) { console.log('FAIL', out, String(e).slice(0, 400)) } finally { await b.close() }
