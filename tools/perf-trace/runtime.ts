// ─── The perf-trace build's clock (see plugin.mjs) ───────────────────────────
//
// Per frame: the time in every wrapped call, the page's own work round it
// (style, layout, paint: the browser's long-animation-frame entries), what
// went to the graphics chip (draws, triangles, uploads, new shaders) and, one
// frame in GPU_EVERY, how long the chip took for each kind of object.
//
// `window.__pt.report()` returns it all; `?traceui=1` puts a button on the
// page that shows the top of it and saves it as a file (a phone has no console).

type GL = WebGL2RenderingContext
const MAX = 700
const inc = new Float64Array(MAX)
const calls = new Uint32Array(MAX)
const open = new Float64Array(MAX)
const now = performance.now.bind(performance)

interface Frame {
  t: number; dt: number; js: number
  /** Id → ms, only what took 0.05 ms and more. */
  s: Record<number, number>
  draws: number; tris: number; progs: number; bufs: number; bufKB: number; texs: number; texKPx: number; links: number; syncs: number; unis: number
  room?: number; phase?: string; foes?: number; heap?: number
}
interface Slow { t: number; dur: number; block: number; style: number; forced: number; scripts: Array<{ who: string; ms: number; at: number; src: string; pos: number }> }

const gl = { draws: 0, tris: 0, progs: 0, bufs: 0, bufKB: 0, texs: 0, texKPx: 0, links: 0, syncs: 0, unis: 0 }
const zeroGl = (): void => { for (const k in gl) gl[k as keyof typeof gl] = 0 }

const frames: Frame[] = []
const slow: Slow[] = []
let on = true
let last = 0
let from = 0

const pt = {
  b: (id: number): void => { open[id] = now() },
  e: <T>(id: number, v: T): T => { inc[id]! += now() - open[id]!; calls[id]!++; return v },
  tick: (id: number, add: (fn: (dt: number) => void, o?: object) => () => void) =>
    (fn: (dt: number) => void, o?: object): (() => void) => add((dt) => { const t = now(); fn(dt); inc[id]! += now() - t; calls[id]!++ }, o),
  renderer: null as null | (() => { getContext(): GL; renderBufferDirect: (...a: unknown[]) => void }),
  names: [] as string[],
  total: new Float64Array(MAX), n: new Uint32Array(MAX),
  startBot: () => import('../../src/game/bot').then(m => m.startBot()),
  /** The HUD's half rate on and off within one run (`state/hud.ts`). */
  lean: () => import('../../src/game/engine/leanTier').then(m => m.lean),
  stopBot: () => import('../../src/game/bot').then(m => m.stopBot()),
  begin: (t: number): void => begin(t),
  finish: (): void => finish(),
  gpu: {} as Record<string, { ms: number; draws: number; tris: number; frames: number }>,
  gpuEvery: 6,
  reset(): void { frames.length = 0; slow.length = 0; pt.total.fill(0); pt.n.fill(0); pt.gpu = {}; from = now() },
  frames, slow,
  report() {
    return {
      ua: navigator.userAgent, seconds: (now() - from) / 1000, isolated: crossOriginIsolated, names: pt.names,
      spans: pt.names.map((name, i) => ({ name, ms: pt.total[i]!, n: pt.n[i]! })).filter(s => s.n),
      frames, slow, gpu: pt.gpu, gpuName: gpuName()
    }
  }
}
export const __pt = pt
;(globalThis as unknown as { __pt: typeof pt }).__pt = pt
void fetch('./perf-names.json').then(r => r.json()).then((n: string[]) => { pt.names = n })

// ── What goes to the graphics chip ──────────────────────────────────────────
const P = WebGL2RenderingContext.prototype as unknown as Record<string, (...a: never[]) => unknown>
const hook = (name: string, before: (a: unknown[]) => void): void => {
  const f = P[name]
  if (!f) return
  P[name] = function (this: GL, ...a: never[]) { before(a); return f.apply(this, a) }
}
const tri = (mode: number, n: number): number => (mode === 4 ? n / 3 : 0)
hook('drawElements', a => { gl.draws++; gl.tris += tri(a[0] as number, a[1] as number) })
hook('drawArrays', a => { gl.draws++; gl.tris += tri(a[0] as number, a[2] as number) })
hook('drawElementsInstanced', a => { gl.draws++; gl.tris += tri(a[0] as number, a[1] as number) * (a[4] as number) })
hook('drawArraysInstanced', a => { gl.draws++; gl.tris += tri(a[0] as number, a[2] as number) * (a[3] as number) })
hook('useProgram', () => { gl.progs++ })
hook('linkProgram', () => { gl.links++ })
const bytes = (v: unknown): number => (typeof v === 'number' ? v : (v as ArrayBufferView | null)?.byteLength ?? 0) / 1024
hook('bufferData', a => { gl.bufs++; gl.bufKB += bytes(a[1]) })
hook('bufferSubData', a => { gl.bufs++; const v = a[2] as { BYTES_PER_ELEMENT?: number }; gl.bufKB += a[4] ? (a[4] as number) * (v.BYTES_PER_ELEMENT ?? 1) / 1024 : bytes(a[2]) })
for (const n of ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D']) {
  hook(n, a => { gl.texs++; const s = a.at(-1) as { width?: number; height?: number }; gl.texKPx += s?.width ? s.width * s.height! / 1000 : n.includes('Sub') ? (a[4] as number) * (a[5] as number) / 1000 : 0 })
}
for (const n of ['uniform1f', 'uniform2f', 'uniform3f', 'uniform4f', 'uniform1i', 'uniform1fv', 'uniform2fv', 'uniform3fv', 'uniform4fv', 'uniformMatrix3fv', 'uniformMatrix4fv']) hook(n, () => { gl.unis++ })
// Each of these waits for the graphics process.
for (const n of ['readPixels', 'finish', 'getError', 'getProgramParameter', 'getShaderParameter', 'getProgramInfoLog', 'getParameter', 'checkFramebufferStatus', 'getUniformLocation', 'getActiveUniform']) hook(n, () => { gl.syncs++ })

const gpuName = (): string => {
  try {
    const g = pt.renderer!().getContext()
    return String(g.getParameter(g.getExtension('WEBGL_debug_renderer_info')!.UNMASKED_RENDERER_WEBGL))
  } catch { return '' }
}

// ── The chip's time, by kind of object ──────────────────────────────────────
type Node3 = { parent: Node3 | null; name: string; userData?: Record<string, unknown>; material?: { type: string; transparent: boolean }; type: string }
const kinds = new WeakMap<object, string>()
let mission: Record<string, never> | null = null
const kindOf = (o: Node3): string => {
  const known = kinds.get(o)
  if (known) return known
  const m = mission as unknown as { scene: Node3; vmScene: Node3; level: { root: Node3; sky: Node3; rooms?: Node3[] }; enemies: Array<{ root: Node3; shadow: Node3; ring: Node3 }>; climb?: object; fx: object } | null
  let k = ''
  let top: Node3 = o
  let under: Node3 = o
  for (let p: Node3 | null = o; p; p = p.parent) {
    if (m) {
      if (p === m.level.sky) k = 'sky'
      else if (p === m.level.root) k ||= 'level'
      else if (p === m.vmScene) k ||= "Flux's arm"
      else for (const e of m.enemies) if (p === e.root) { k = 'machines'; break } else if (p === e.shadow || p === e.ring) { k = 'machine shadows and rings'; break }
    }
    if (p.parent) { under = p; top = p.parent }
  }
  if (!k) k = `other: ${under.name || under.type}${o.material ? ' ' + (o.material.transparent ? 'see-through' : 'solid') : ''}`
  else if (k === 'level' && o.material) k += o.material.transparent ? ', see-through' : ', solid'
  void top
  kinds.set(o, k)
  return k
}
interface Ext { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }
let ext: Ext | null | undefined
let ctx: GL | null = null
let live: WebGLQuery | null = null
let liveKind = ''
let sampling = false
let frameNo = 0
const waiting: Array<{ q: WebGLQuery; kind: string }> = []
const pool: WebGLQuery[] = []
const closeQ = (): void => {
  if (!live) return
  ctx!.endQuery(ext!.TIME_ELAPSED_EXT)
  waiting.push({ q: live, kind: liveKind })
  live = null
}
const openQ = (kind: string): void => {
  closeQ()
  const q = pool.pop() ?? ctx!.createQuery()!
  ctx!.beginQuery(ext!.TIME_ELAPSED_EXT, q)
  live = q
  liveKind = kind
}
const bucket = (k: string): { ms: number; draws: number; tris: number; frames: number } => (pt.gpu[k] ??= { ms: 0, draws: 0, tris: 0, frames: 0 })
const drain = (): void => {
  const bad = ctx!.getParameter(ext!.GPU_DISJOINT_EXT) as boolean
  while (waiting.length && ctx!.getQueryParameter(waiting[0]!.q, ctx!.QUERY_RESULT_AVAILABLE)) {
    const w = waiting.shift()!
    if (!bad) bucket(w.kind).ms += (ctx!.getQueryParameter(w.q, ctx!.QUERY_RESULT) as number) / 1e6
    pool.push(w.q)
  }
}
const hookRenderer = (): void => {
  const r = pt.renderer!()
  ctx = r.getContext()
  ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2') as Ext | null
  const draw = r.renderBufferDirect
  r.renderBufferDirect = (...a: unknown[]) => {
    if (sampling) {
      const k = kindOf(a[4] as Node3)
      if (k !== liveKind || !live) openQ(k)
      const d = gl.draws
      const t = gl.tris
      draw.apply(r, a)
      const b = bucket(k)
      b.draws += gl.draws - d
      b.tris += gl.tris - t
      return
    }
    draw.apply(r, a)
  }
}

// ── The frame ───────────────────────────────────────────────────────────────
type HasGame = { __game?: { mission(): Record<string, never> | null } }
/** Called by the game's loop (`app.frame`) before anything else in it. */
const begin = (t: number): void => {
  const m = (window as unknown as HasGame).__game?.mission() ?? null
  if (m !== mission) mission = m
  const dt = last ? t - last : 0
  last = t
  const js0 = now()
  inc.fill(0)
  calls.fill(0)
  zeroGl()
  if (ext === undefined && pt.renderer && m) hookRenderer()
  sampling = !!ext && on && pt.gpuEvery > 0 && ++frameNo % pt.gpuEvery === 0 && waiting.length < 200
  if (sampling) bucket('*').frames++
  end.js0 = js0
  end.dt = dt
  end.t = t
}
const end = { js0: 0, dt: 0, t: 0 }
/** …and after everything in it. */
const finish = (): void => {
  if (sampling) { closeQ(); sampling = false }
  if (ext && waiting.length) drain()
  if (!on) return
  const js = now() - end.js0
  const s: Record<number, number> = {}
  for (let i = 0; i < pt.names.length; i++) {
    const v = inc[i]!
    if (!calls[i]) continue
    pt.total[i]! += v
    pt.n[i]! += calls[i]!
    if (v >= 0.05) s[i] = +v.toFixed(3)
  }
  const m = mission as unknown as { player: { x: number; z: number }; roomAtXZ(x: number, z: number): number; enemies: Array<{ root: { visible: boolean }; state: string }> } | null
  const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize
  if (frames.length < 20000) {
    frames.push({ t: end.t, dt: end.dt, js, s, ...gl, tris: Math.round(gl.tris), bufKB: +gl.bufKB.toFixed(1), texKPx: Math.round(gl.texKPx),
      room: m?.roomAtXZ(m.player.x, m.player.z), foes: m?.enemies.filter(e => e.root.visible && e.state !== 'dead').length, heap: heap ? Math.round(heap / 1024) : undefined })
  }
}
try {
  new PerformanceObserver((l) => {
    for (const e of l.getEntries() as unknown as Array<PerformanceEntry & { blockingDuration: number; styleAndLayoutStart: number; scripts: Array<{ duration: number; invoker: string; sourceFunctionName: string; sourceURL: string; sourceCharPosition: number; startTime: number; forcedStyleAndLayoutDuration: number }> }>) {
      slow.push({
        t: e.startTime, dur: e.duration, block: e.blockingDuration,
        style: e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0,
        forced: e.scripts.reduce((a, s) => a + s.forcedStyleAndLayoutDuration, 0),
        scripts: e.scripts.map(s => ({ who: `${s.invoker} ${s.sourceFunctionName}`, ms: Math.round(s.duration), at: s.startTime, src: s.sourceURL.split('/').pop() ?? '', pos: s.sourceCharPosition }))
      })
    }
  }).observe({ type: 'long-animation-frame', buffered: true })
} catch { /* not in this browser */ }

// ── On a phone: a button, the top of it, and the file ───────────────────────
if (new URLSearchParams(location.search).has('traceui')) {
  addEventListener('DOMContentLoaded', () => {
    const btn = document.createElement('button')
    btn.textContent = 'TRACE'
    btn.style.cssText = 'position:fixed;left:50%;bottom:4px;z-index:99999;font:700 13px system-ui;padding:8px 14px;background:#0a0e1e;color:#7df;border:2px solid #7df;border-radius:8px'
    btn.onclick = () => {
      const r = pt.report()
      const n = Math.max(1, frames.length)
      const dts = frames.map(f => f.dt).sort((a, b) => a - b)
      const top = r.spans.map(s => ({ ...s, per: s.ms / n })).sort((a, b) => b.per - a.per).slice(0, 24)
      const box = document.createElement('pre')
      box.style.cssText = 'position:fixed;inset:0;z-index:100000;margin:0;padding:12px;overflow:auto;background:#0a0e1e;color:#e8eefc;font:12px/1.5 ui-monospace,monospace'
      box.textContent = `${r.gpuName}\n${n} frames, median ${(1000 / (dts[n >> 1] || 1)).toFixed(1)} fps\n\nms per frame\n` + top.map(s => `${s.per.toFixed(2).padStart(7)}  ${s.name}`).join('\n') + '\n\n(tap to close; the full file has been saved)'
      box.onclick = () => box.remove()
      document.body.append(box)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([JSON.stringify(r)], { type: 'application/json' }))
      a.download = 'mega-droid-trace.json'
      a.click()
    }
    document.body.append(btn)
  })
}
