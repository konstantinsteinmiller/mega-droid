// ─── The perf-trace build: a timer round every call of the frame loop ────────
//
// Active only in `pnpm build:trace` (PERF_TRACE=1): a player's build never sees
// this file, and the source stays free of timers. In the functions named in
// HUBS every outermost call `f(x)` becomes `__pt.e(id, (__pt.b(id), f(x)))`:
// same value, same order, two clock reads. The id's name is "where > what".
// `runtime.ts` adds them up per frame.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

/** file → its functions whose calls are timed one by one. */
export const HUBS = {
  'src/game/engine/app.ts': ['frameBody'],
  'src/game/sim/mission.ts': ['update', 'render', 'updatePlayer', 'writeHud', 'stepBeamIn', 'updateTrail', 'tickAtlas', 'updateCoach'],
  'src/game/sim/climb.ts': ['update'],
  'src/game/sim/tutorialLife.ts': ['update'],
  'src/game/sim/combat.ts': ['update']
}
/** Reads and one-liners: the timer would cost more than the call. */
const SKIP_ROOT = /^(Math|Number|Object|Array|JSON|String|performance|console|_[a-z]\w*)\b/
const SKIP_CALL = /(^|\.)(push|pop|get|set|has|add|delete|filter|some|find|includes|forEach|map|shift|slice|sort|indexOf|setRGB|setScalar|copy|multiply\w*|toFixed|floor|roomAt|ownerAt|roomsOff|keepsHome|farAlpha|farSeen|mayStop|aiStep|slowAi|napping|bareTier|logicHz|frameStart|frameEnd|phaseStart|phaseEnd|requestAnimationFrame|inRoom|clamp|angDiff|hypot|fn)$/
/** Dev switches the tool needs: level addresses, the staging handle. */
const DEV_ON = ['src/game/flow.ts', 'src/game/trailer.ts', 'src/game/state/profile.ts', 'src/views/GameScene.vue']

const RUNTIME = fileURLToPath(new URL('./runtime.ts', import.meta.url)).replace(/\\/g, '/')
export const names = []
const idOf = (name) => { let i = names.indexOf(name); if (i < 0) i = names.push(name) - 1; return i }

export const instrument = (code, file, fns) => {
  const src = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true)
  const short = file.split('/').pop().replace('.ts', '')
  const edits = []
  const wrapIn = (body, where) => {
    const visit = (n) => {
      if (ts.isFunctionLike(n)) return
      if (ts.isCallExpression(n) && n.expression.kind !== ts.SyntaxKind.SuperKeyword) {
        const what = n.expression.getText(src).replace(/\s+/g, '').replace(/[?!]/g, '')
        if (!SKIP_ROOT.test(what) && !SKIP_CALL.test(what)) {
          const id = idOf(`${where} > ${what.replace(/^this\./, '')}`)
          edits.push([n.getStart(src), `__pt.e(${id},(__pt.b(${id}),`], [n.getEnd(), '))'])
          return
        }
      }
      ts.forEachChild(n, visit)
    }
    ts.forEachChild(body, visit)
  }
  const find = (n) => {
    const name = n.name?.getText?.(src)
    const fn = ts.isMethodDeclaration(n) || ts.isFunctionDeclaration(n) ? n
      : (ts.isVariableDeclaration(n) || ts.isPropertyDeclaration(n)) && n.initializer && ts.isArrowFunction(n.initializer) ? n.initializer : null
    if (fn?.body && fns.includes(name)) wrapIn(fn.body, `${short}.${name}`)
    ts.forEachChild(n, find)
  }
  find(src)
  edits.sort((a, b) => b[0] - a[0])
  let out = code
  for (const [at, text] of edits) out = out.slice(0, at) + text + out.slice(at)
  return out
}

/** `pnpm build:logic`: no timers in it, only what the profiler needs (readable names, every line where it was). */
const PROFILE = process.env.PERF_TRACE_PROFILE === '1'

export const perfTracePlugin = () => ({
  name: 'perf-trace',
  enforce: 'pre',
  transform(code, id) {
    const file = id.replace(/\\/g, '/').split('?')[0]
    const hub = Object.keys(HUBS).find(f => file.endsWith('/' + f))
    let out = code
    if (DEV_ON.some(f => file.endsWith('/' + f))) out = out.replaceAll('import.meta.env.DEV', 'true')
    // (The host check knows localhost only: a phone opens this build by the PC's network address)
    if (file.endsWith('/src/platforms/renderGate.ts')) out = out.replace("location.hostname.includes('localhost')", 'true')
    if (PROFILE) {
      if (file.endsWith('/src/game/engine/renderer.ts')) out += '\n;(globalThis as Record<string, unknown>).__renderer3 = getRenderer\n'
      if (file.endsWith('/src/game/engine/leanTier.ts')) out += '\n;(globalThis as Record<string, unknown>).__lean = lean\n'
      return out === code ? null : { code: out, map: null }
    }
    if (file.endsWith('/src/game/engine/renderer.ts')) out += '\n__pt.renderer = getRenderer as never\n'
    if (file.endsWith('/engine/app.ts')) {
      const head = 'private frame = (now: number): void => {'
      if (!out.includes(head)) throw new Error('[perf-trace] the frame loop has changed')
      out = out.replace(head, 'private frame = (now: number): void => { __pt.begin(now); try { this.frameBody(now) } finally { __pt.finish() } }\n  private frameBody = (now: number): void => {')
    }
    if (hub) out = instrument(out, hub, HUBS[hub])
    // The HUD's own per-frame writers, by component.
    if (/\/src\/.*\.(vue|ts)$/.test(file) && !file.endsWith('/state/hud.ts') && /\baddHudTicker\(/.test(out)) {
      const id = idOf(`hud > ${file.split('/').pop()}`)
      out = out.replace(/\baddHudTicker\(/g, `__pt.tick(${id}, addHudTicker)(`)
    }
    if (file.endsWith('/src/main.ts')) out = `import '${RUNTIME}'\n${out}`
    if (out === code) return null
    // (Imported, not a global: whatever the chunks' order, the clock is there first)
    if (/\b__pt\./.test(out)) {
      const imp = `import { __pt } from '${RUNTIME}'\n`
      out = file.endsWith('.vue') ? out.replace(/(<script setup[^>]*>\r?\n)/, `$1${imp}`) : imp + out
    }
    return { code: out, map: null }
  },
  // The names are complete once every module went through.
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'perf-names.json', source: JSON.stringify(names) }) }
})
export const readNames = (dir) => JSON.parse(readFileSync(`${dir}/perf-names.json`, 'utf8'))
