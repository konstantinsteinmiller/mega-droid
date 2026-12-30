// pnpm build:trace — the game with timers in it, into dist-trace/. Never uploaded.
// pnpm build:logic (`--profile`) — readable names instead of timers, into dist-trace-logic/, for logic.mjs.
import { spawnSync } from 'node:child_process'
const profile = process.argv.includes('--profile')
const r = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--mode', 'itch', '--base=./', `--outDir=dist-trace${profile ? '-logic' : ''}`, '--emptyOutDir', '--sourcemap', ...(profile ? ['--minify=false'] : [])], {
  stdio: 'inherit',
  // (No board to fetch, no analytics: nothing leaves the machine)
  env: { ...process.env, PERF_TRACE: '1', ...(profile ? { PERF_TRACE_PROFILE: '1' } : {}), VITE_LEADERBOARD_URL: '' }
})
process.exit(r.status ?? 1)
