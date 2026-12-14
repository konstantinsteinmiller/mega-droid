#!/usr/bin/env node
// ─── node tools/kongregate/pack.mjs ─────────────────────────────────────────
//
// The tail of `pnpm build:kongregate`: zip `dist/` into
// `dist/mega-droid-kongregate.zip` with the Poki pipeline's own PKZIP writer
// (a shell `tar -a` writes a TAR named .zip whenever GNU tar wins the PATH),
// then refuse an artifact Kongregate review would reject:
//
//   1. a real zip with `index.html` at the archive ROOT. The Developer Portal's
//      "WebGL/HTML5 File" field wants one index.html or one zip holding it at
//      the root, ≤ 1 GB.
//   2. the Kongregate JavaScript API is in the build (stats, guest sign-in).
//   3. NO other portal's SDK or ad host. "Your game cannot include any
//      third-party advertising or sponsorships" and "ads … that do not use
//      Kongregate's APIs" are among the most common first-submission
//      rejections.
//   4. NO external runtime endpoint of our own (the leaderboard worker),
//      because `.env.kongregate` empties it. Kongregate also rejects plain
//      `http://` requests (everything is served over SSL).
//
// No network, no browser: safe to run anywhere.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { packArtifact } from '../poki-deploy/lib/pack.mjs'
import { bytes, die, pass } from '../poki-deploy/lib/log.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(here, '..', '..')
const DIST = 'dist'
const ZIP = 'dist/mega-droid-kongregate.zip'
const MAX_BYTES = 1024 ** 3

const API_URL = 'cdn1.kongregate.com/javascripts/kongregate_api.js'

/** Strings that must not ship: another portal's SDK / ad stack, or our own
 *  external endpoints. Matched case-insensitively in every text file. */
const FORBIDDEN = [
  ['sdk.crazygames.com', 'CrazyGames SDK'],
  ['crazygames-sdk', 'CrazyGames SDK'],
  ['game-cdn.poki.com', 'Poki SDK'],
  ['pokisdk', 'Poki SDK global'],
  ['integration.gamepix.com', 'GamePix SDK'],
  ['api.gamemonetize.com', 'GameMonetize SDK'],
  ['gamedistribution.com', 'GameDistribution SDK'],
  ['youtube.com/game_api', 'YouTube Playables SDK'],
  ['bridge.playgama.com', 'Playgama Bridge'],
  ['yandex.ru/games', 'Yandex SDK'],
  ['imasdk.googleapis.com', 'Google IMA ad SDK'],
  ['googlesyndication.com', 'Google ad stack'],
  ['doubleclick.net', 'Google ad stack'],
  ['workers.dev', 'external leaderboard endpoint'],
  ['clarity.ms', 'third-party analytics']
]
const TEXT = /\.(html?|js|mjs|css|json|txt|webmanifest)$/i

const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const p = join(dir, name)
  return statSync(p).isDirectory() ? walk(p) : [p]
})

const distAbs = join(ROOT, DIST)
if (!existsSync(join(distAbs, 'index.html'))) {
  die(`${DIST}/index.html is missing`, 'run the Vite build first (pnpm build:kongregate does both)')
}

// ── Gates on the built files ────────────────────────────────────────────────
const files = walk(distAbs).filter((p) => TEXT.test(p) && !p.endsWith('.zip'))
let hasApi = false
const hits = []
for (const p of files) {
  const text = readFileSync(p, 'utf8')
  const lower = text.toLowerCase()
  if (text.includes(API_URL)) hasApi = true
  for (const [needle, why] of FORBIDDEN) {
    if (lower.includes(needle)) hits.push(`${relative(ROOT, p)}: "${needle}" (${why})`)
  }
  for (const m of text.matchAll(/["'`(]http:\/\/(?!localhost|127\.0\.0\.1|www\.w3\.org)[^"'`)\s]+/g)) {
    hits.push(`${relative(ROOT, p)}: insecure URL ${m[0].slice(1, 80)}`)
  }
}
if (!hasApi) die('the Kongregate API is not in the build', 'is VITE_APP_KONGREGATE=true in .env.kongregate?')
if (hits.length) die(`the build ships what Kongregate rejects:\n  ${hits.slice(0, 20).join('\n  ')}`)
pass('gates', `Kongregate API present; no foreign SDK, ad host or external endpoint in ${files.length} text files`)

// ── Pack ────────────────────────────────────────────────────────────────────
const r = packArtifact({ root: ROOT, cfg: { dist: DIST, zip: ZIP } })
if (!r.ok) die(`packed ${ZIP}, but it would be rejected: ${r.why}`)
if (r.bytes > MAX_BYTES) die(`${ZIP} is ${bytes(r.bytes)}; Kongregate's upload limit is 1 GB`)
pass(`packed ${ZIP}`, `real PKZIP, index.html at the root, ${r.entries} entries, ${bytes(r.bytes)}, sha1 ${r.sha1}`)
