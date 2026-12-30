// node tools/perf-trace/logic.mjs <out> "<hash>" <bare|weak> <tour|boss> [pictures a room]
// Where the game's own code spends its time, function by function. Opens
// dist-trace-logic (pnpm build:logic; serve.mjs 2098 dist-trace-logic), stops the
// page's own loop and makes the pictures itself, back to back, with the clock of
// a phone at 10 (bare) or 30 (weak) pictures a second: the same steps, slices and
// half rates as there. The sampling profiler runs meanwhile, without a CPU brake
// (the brake would be booked as "program"). Writes <out>.json for logicReport.mjs.
// TRY=name,name: no profile, but each idea of IDEAS switched on and off in turn (rounds: TRY_ROUNDS).
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
import { SPOTS } from './spots.mjs'
const { chromium } = createRequire(import.meta.url)('playwright-core')
const [, , out, hash, tier = 'bare', how = 'tour', per = '90'] = process.argv
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--force_low_power_gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] })
setTimeout(async () => { console.log('DEADLINE', out); await b.close().catch(() => {}); process.exit(1) }, 110000).unref()
try {
  const ctx = await b.newContext({ viewport: { width: 800, height: 390 }, deviceScaleFactor: 2.8125, hasTouch: true, isMobile: true, locale: 'en-US', userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36' })
  const p = await ctx.newPage()
  p.on('pageerror', e => console.log('ERR', e.message.slice(0, 200)))
  await p.addInitScript(() => {
    Element.prototype.requestPointerLock = () => {}
    let a = 7
    Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  })
  await p.addInitScript(SPOTS)
  await p.goto(`http://localhost:${process.env.PORT ?? 2098}/?device=weak${tier === 'bare' ? '&tier=bare' : '&tier=weak'}${process.env.EXTRA ?? ''}${hash}`, { waitUntil: 'domcontentloaded' })
  if (!(await p.title()).includes('Mega Droid')) throw new Error('not the game on this port')
  await p.waitForFunction(() => window.__trailer?.phase?.() === 'play', null, { timeout: 60000, polling: 250 })
  const info = await p.evaluate(async (how) => {
    document.querySelector('.controls-intro .actions button')?.click()
    const T = window.__trailer; T.prepare?.()
    const m = window.m = T.m(); m.hitPlayer = () => 'miss'
    // Lesson freeze-frames end at once: the world would stand still in them
    if (m.freeze.shot) m.freeze.shot = { ...m.freeze.shot, dur: 0.01 }
    const start = m.freeze.start.bind(m.freeze); m.freeze.start = (s) => start({ ...s, dur: 0.01 })
    window.__at = window.__spots(how === 'boss')
    const app = window.app = window.__game.app
    cancelAnimationFrame(app.raf)
    // The page's own loop off: `play` makes the pictures.
    const raf = window.requestAnimationFrame.bind(window), frame = app.frame
    window.requestAnimationFrame = (f) => f === frame ? 1 : raf(f)
    window.__clock = app.last
    // (The same sum as compare.mjs: how fast this PC is, against the modelled phone's 45 ms)
    const f = (n) => { let x = 0; for (let i = 0; i < n; i++) x = Math.imul(x, 31) + i | 0; return x }
    for (let k = 0; k < 300; k++) f(2e4)
    let own = 1e9; for (let i = 0; i < 25; i++) { const t = performance.now(); f(4e6); own = Math.min(own, performance.now() - t) }
    window.__play = async (n, ms, boss) => {
      const t = []
      for (let i = 0; i < n; i++) {
        const s = window.__clock / 1000
        if (boss && m.boss) { m.boss.hp = Math.max(m.boss.hp, m.boss.maxHp * 0.6); m.player.yaw = Math.atan2(-(m.boss.x - m.player.x), -(m.boss.z - m.player.z)) } else m.player.yaw = s * 0.8
        for (const e of m.enemies) if (e.hp > 0 && !e.boss) e.hp = e.maxHp
        m.input.moveX = Math.sin(s * 1.3) * 0.7
        m.input.fireHeld = s % 0.8 < 0.4; m.input.firePressed ||= s % 0.8 < ms / 1000
        window.__clock += ms
        // (With what Vue re-renders right after it)
        const a = performance.now(); frame(window.__clock); await null; t.push(performance.now() - a)
        if (i % 4 === 3) await new Promise(r => setTimeout(r))
      }
      return t
    }
    return { own, rooms: window.__at.length, foes: m.enemies.length }
  }, how)
  const ms = tier === 'bare' ? 100 : 1000 / 30
  // VUE=1: how often each component renders again, and what that costs (with the parts inside it)
  if (process.env.VUE) {
    const r = await p.evaluate(async ([ms, boss]) => {
      const by = {}, done = new WeakSet()
      const hook = (i) => {
        if (!i || done.has(i)) return; done.add(i)
        const n = i.type.__name ?? i.type.name ?? '?', f = i.effect?.fn
        if (f) i.effect.fn = function (...a) { const t = performance.now(); const v = f.apply(this, a); const q = (by[n] ??= [0, 0]); q[0]++; q[1] += performance.now() - t; return v }
      }
      const walk = (v) => { if (!v) return; if (v.component) { hook(v.component); walk(v.component.subTree) } if (Array.isArray(v.children)) v.children.forEach(c => c && typeof c === 'object' && walk(c)); if (v.suspense) walk(v.suspense.activeBranch) }
      const app = [...document.querySelectorAll('*')].find(e => e.__vue_app__).__vue_app__
      const all = () => walk(app._container._vnode)
      let n = 0, sum = 0
      for (let k = 0; k < (boss ? 4 : window.__at.length); k++) { const a = window.__at[k % window.__at.length]; if (!boss || !k) window.__trailer.tp(a[0], a[1]); await window.__play(20, ms, boss); all(); if (!k) for (const q in by) delete by[q]; for (let i = 0; i < 10; i++) { const t = await window.__play(12, ms, boss); n += t.length; sum += t.reduce((x, y) => x + y, 0); all() } }
      return { n, frame: sum / n, by: Object.entries(by).sort((x, y) => y[1][1] - x[1][1]).slice(0, 14).map(([k, [c, t]]) => [k, +(c / n).toFixed(2), +(100 * t / sum).toFixed(2)]) }
    }, [ms, how === 'boss'])
    writeFileSync(out + '.vue.json', JSON.stringify(r)); console.log(out.split(/[\\/]/).pop(), tier, 'picture', r.frame.toFixed(2), 'ms; component, renders a picture, % of the picture:\n' + r.by.map(x => `${x[0]} ${x[1]}x ${x[2]}%`).join(' | '))
    await b.close(); process.exit(0)
  }
  if (process.env.TRY) {
    const res = await p.evaluate(async ([names, rounds, ms, boss, duel]) => {
      const m = window.m
      let on = false
      // In place for good, active only while `on`
      const wrap = (o, k, f) => { const was = o[k]; o[k] = function (...a) { return on ? f.call(this, was, a) : was.apply(this, a) }; return () => { delete o[k]; if (o[k] !== was) o[k] = was } }
      let nth = 0
      const IDEAS = {
        control: () => () => {},
        // Crimson's joints set once a picture instead of in each of its fine slices
        crimsonOnce: () => { const he = m.crimson?.he; if (!he) return () => {}; let i = 0; return wrap(he, 'posed', function (f, [foe, dt]) { const n = m.slices; if (++i % n === 0) f.call(this, foe, dt * n) }) },
        // No fine slices for shots, traps, Crimson and striking machines: the most that could save
        noSlices: () => { let v = m.slices; Object.defineProperty(m, 'slices', { configurable: true, get: () => on ? 1 : v, set: (x) => { v = x } }); return () => { delete m.slices; m.slices = v } },
        // Every second picture
        cull2: () => wrap(m, 'updateRoomCulling', function (f, a) { if (nth % 2 === 0) f.apply(this, a) }),
        coach2: () => wrap(m, 'updateCoach', function (f, a) { if (nth % 2 === 0) f.apply(this, a) }),
        // The small ones together: coach and culling on every second picture, no way to the boss worked out
        small: () => { const o = [IDEAS.cull2(), IDEAS.coach2(), IDEAS.noProgress()]; return () => o.reverse().forEach(f => f()) },
        // Upper bounds: gone altogether
        noProgress: () => wrap(m, 'writeLevelProgress', () => {}),
        noCrimson: () => { const c = m.crimson; return c ? wrap(c, 'update', () => {}) : () => {} },
        noHudValues: () => wrap(m, 'writeHud', () => {}),
        noArm: () => { const r = m.syncViewmodel; m.syncViewmodel = function (...a) { const v = r.apply(this, a); m.vmScene.visible = !on; return v }; return () => { delete m.syncViewmodel; m.vmScene.visible = true } },
        noMachines: () => wrap(m, 'moveFoe', () => {}),
        // What weak devices do without (`engine/leanTier.ts`), one at a time and all that can be switched at once: put back while off
        ...Object.fromEntries(['compass', 'hud', 'small', 'pose', 'steps', 'all'].map(k => ['lean-' + k, () => {
          const keys = k === 'all' ? ['compass', 'hud', 'small', 'pose', 'steps'] : [k], u = m.update
          m.update = function (...a) { for (const q of keys) window.__lean[q] = on; return u.apply(this, a) }
          return () => { delete m.update; for (const q of keys) window.__lean[q] = true }
        }]))
      }
      const out = Object.fromEntries(names.map(n => [n, [[], []]]))
      // DUEL=1: the tutorial's duel does not end while the ideas are tried (it would, long before)
      if (duel && m.crimson) { const c = m.crimson, u = c.update; c.update = function (...a) { if (this.t > 12) this.t = 12; const e = this.foes[0]; if (e && this.started) { e.hp = e.maxHp; this.paid = 0 } return u.apply(this, a) } }
      const mean = (t) => { t.sort((a, z) => a - z); const q = t.slice(Math.floor(t.length * 0.02), Math.ceil(t.length * 0.94)), e = q.reduce((a, z) => a + z, 0) / q.length; return [e, Math.sqrt(q.reduce((a, z) => a + (z - e) ** 2, 0) / q.length / q.length)] }
      for (let k = 0; k < 3; k++) { const a = window.__at[k % window.__at.length]; window.__trailer.tp(a[0], a[1]); await window.__play(50, ms, boss) }
      const T0 = performance.now(); let seen = 0
      for (let r = 0; r < rounds && performance.now() - T0 < 72000; r++) {
        const a = window.__at[r % window.__at.length]; if (!boss) window.__trailer.tp(a[0], a[1])
        await window.__play(12, ms, boss)
        if (m.crimson?.he?.here) seen++
        for (const n of r % 2 ? [...names].reverse() : names) {
          const off = IDEAS[n]()
          // Two pictures with, two without, in an order drawn by lot (two: the HUD moves on every second)
          for (let i = 0; i < 44; i++) { on = i % 2 ? !on : crypto.getRandomValues(new Uint8Array(1))[0] < 128; for (nth = 0; nth < 2; nth++) out[n][+on].push((await window.__play(1, ms, boss))[0]); if (i % 4 === 3) await new Promise(q => setTimeout(q)) }
          on = false; off()
        }
      }
      if (duel) console.log('duel on in', seen, 'rounds')
      return Object.fromEntries(Object.entries(out).map(([n, [o, w]]) => [n, { n: w.length, off: mean(o), on: mean(w) }]))
    }, [process.env.TRY.split(','), +(process.env.TRY_ROUNDS ?? 12), ms, how === 'boss', process.env.DUEL === '1'])
    const rows = Object.entries(res).map(([idea, v]) => ({ idea, pictures: v.n, before: v.off[0], after: v.on[0], change: (v.on[0] / v.off[0] - 1) * 100, se: Math.hypot(v.off[1], v.on[1]) / v.off[0] * 100 }))
    writeFileSync(out + '.try.json', JSON.stringify({ hash, tier, how, own: info.own, rows }))
    console.log(out.split(/[\\/]/).pop()); for (const r of rows) console.log(r.idea.padEnd(16), String(r.pictures).padStart(5), r.before.toFixed(2), '->', r.after.toFixed(2), `${r.change.toFixed(1)} % +-${r.se.toFixed(1)}`)
    await b.close(); process.exit(0)
  }
  const cdp = await ctx.newCDPSession(p)
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 100 })
  const profiles = [], times = []
  // (Warm: the first pictures of a page run in slow, not yet compiled code)
  for (let k = 0; k < Math.min(3, info.rooms); k++) await p.evaluate(([k, ms, boss]) => { const a = window.__at[k]; window.__trailer.tp(a[0], a[1]); return window.__play(60, ms, boss) }, [k, ms, how === 'boss'])
  const turns = how === 'boss' ? 4 : info.rooms
  for (let k = 0; k < turns; k++) {
    await p.evaluate(([k, ms, boss]) => { const a = window.__at[k % window.__at.length]; if (!boss || !k) window.__trailer.tp(a[0], a[1]); return window.__play(15, ms, boss) }, [k, ms, how === 'boss'])
    await cdp.send('Profiler.start')
    const t = await p.evaluate(([n, ms, boss]) => window.__play(n, ms, boss), [Number(per), ms, how === 'boss'])
    profiles.push((await cdp.send('Profiler.stop')).profile); times.push(...t)
  }
  await p.screenshot({ path: out + '.png' })
  const phase = await p.evaluate(() => ({ phase: window.__trailer.phase(), awake: m.enemies.filter(e => e.awake && e.state !== 'dead').length, draws: window.__renderer3?.().info.render.calls }))
  times.sort((a, z) => a - z)
  writeFileSync(out + '.json', JSON.stringify({ hash, tier, how, ms, own: info.own, pictures: times.length, mean: times.reduce((a, z) => a + z, 0) / times.length, median: times[times.length >> 1], rooms: info.rooms, foes: info.foes, ...phase, profiles }))
  console.log(out.split(/[\\/]/).pop(), tier, 'pictures', times.length, 'mean', (times.reduce((a, z) => a + z, 0) / times.length).toFixed(2), 'median', times[times.length >> 1].toFixed(2), 'ms, calc', info.own.toFixed(1), JSON.stringify(phase))
} catch (e) { console.log('FAIL', out, String(e).slice(0, 400)) } finally { await b.close() }
