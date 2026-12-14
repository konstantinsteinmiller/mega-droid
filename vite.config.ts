import { fileURLToPath, URL } from 'node:url'
import { resolve, dirname } from 'node:path'
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { scanVoiceFiles } from './tools/voice/hash.mjs'

import { defineConfig, loadEnv, type Plugin } from 'vite'

// ─── The baked leaderboard ─────────────────────────────────────────────────
//
// Ships a board inside the bundle as `virtual:leaderboard-snapshot`. Every
// build carries one, but not the same one:
//
//   • a build WITH an endpoint bakes `data/leaderboard-snapshot.json`, the live
//     board as last fetched: the bottom rung of `useLeaderboard`'s offline
//     ladder, for a device whose fetch failed and that has no cache yet;
//   • a build WITHOUT one (Poki, Yandex, Playgama: `VITE_LEADERBOARD_URL`
//     empty) can neither read nor write the live board, so it bakes the
//     MODELLED `data/leaderboard-seed.json`, which is the whole board for the
//     life of that build. On those builds the game shows only the rank badge;
//     the top-100 list is hidden, so no invented player is ever shown.
//
// The refresh runs as a CHILD PROCESS of `scripts/leaderboard-snapshot.mjs` —
// the same code path `pnpm leaderboard:snapshot` runs, so the build cannot
// drift from the manual command, and a fetch that hangs or throws cannot take
// the vite process with it. It is allowed to fail: the file is committed, so a
// build with no network bakes the last known board instead of quietly shipping
// without the feature.
const SNAPSHOT_VIRTUAL_ID = 'virtual:leaderboard-snapshot'
const SNAPSHOT_RESOLVED = '\0' + SNAPSHOT_VIRTUAL_ID
const SNAPSHOT_FILE = resolve(
  fileURLToPath(new URL('./data/leaderboard-snapshot.json', import.meta.url))
)
/**
 * The SEEDED board, for builds that can never write to the real one.
 *
 * Poki forbids every external runtime request and Yandex rejects third-party
 * storage URLs, so neither can post a score — their baked copy is not a stale
 * view of a living board, it is the entire board for the life of the build.
 * Seeding those from the live snapshot ranks their players against a 2 422-row
 * sample of everyone who ever opened the game once, 56 % of whom never passed
 * stage 2. `scripts/leaderboard-seed.mjs` builds a modelled retention curve
 * instead; the file it writes is committed and deterministic.
 */
const SEED_FILE = resolve(
  fileURLToPath(new URL('./data/leaderboard-seed.json', import.meta.url))
)
const SNAPSHOT_SCRIPT = resolve(
  fileURLToPath(new URL('./scripts/leaderboard-snapshot.mjs', import.meta.url))
)

interface LeaderboardSnapshotFile {
  /** When this process last pulled it off the Worker — the freshness clock. */
  fetchedAt: number
  updatedAt: number
  total: number
  entries: { rank: number; name: string; score: number; flair: number }[]
  dist: [number, number][]
}

/** How recently the file must have been fetched for the build to accept it as
 *  already current. Long enough that `build:poki`'s own refresh (and a run of
 *  several portal builds back to back) costs the Worker ONE request. */
const SNAPSHOT_FRESH_MS = 10 * 60_000

const readSnapshotFile = (file: string): LeaderboardSnapshotFile | null => {
  if (!existsSync(file)) return null
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf-8')) as Partial<LeaderboardSnapshotFile>
    if (!Array.isArray(parsed.entries) || !Array.isArray(parsed.dist)) return null
    if (!(Number(parsed.total) > 0)) return null
    return {
      fetchedAt: Number(parsed.fetchedAt) || 0,
      updatedAt: Number(parsed.updatedAt) || 0,
      total: Number(parsed.total),
      entries: parsed.entries,
      dist: parsed.dist
    }
  } catch {
    return null
  }
}

/**
 * @param seeded whether this build can never gain a real player (Poki, Yandex —
 *   no endpoint, so no writes). Those bake the modelled board; every other
 *   target bakes the real snapshot as the bottom rung of its offline ladder.
 */
// ─── Drop-in asset overrides ─────────────────────────────────────────────────
//
// Everything the game draws and plays is procedural (canvas textures, a
// chiptune synth). A file dropped into one of these folders REPLACES the
// procedural version of the thing it is named after (`art-todo.md`,
// `sound-todo.md` list the names):
//
//   public/audio/sfx/<sfx name>.ogg|mp3|m4a|wav
//   public/audio/music/<track id>.ogg|mp3|m4a
//   public/images/textures/floor|wall.webp|png|jpg
//
// The folders are listed HERE, at build time, into `virtual:asset-overrides`,
// so the game only ever requests files that exist: probing at runtime would
// put a 404 in the console for every missing asset, on every portal, on
// every load. Dev re-scans when a file is added or removed.
const OVERRIDE_DIRS = {
  sfx: { dir: 'public/audio/sfx', exts: ['.ogg', '.mp3', '.m4a', '.wav'] },
  music: { dir: 'public/audio/music', exts: ['.ogg', '.mp3', '.m4a'] },
  textures: { dir: 'public/images/textures', exts: ['.webp', '.png', '.jpg'] }
} as const
/** Voice-overs: public/audio/voice/<lang>/<line file>.ogg, one folder per
 *  voiced language (see `src/game/audio/voice.ts` and voice-todo.md). Each is
 *  listed with its content hash (`?v=`, tools/voice/hash.mjs): a re-voiced
 *  line gets a new URL, so no cache plays the old take. */
const VOICE_DIR = 'public/audio/voice'
const scanOverrides = (skipVoiceLangs: readonly string[] = []): Record<keyof typeof OVERRIDE_DIRS | 'voice', string[]> => {
  const out = { sfx: [] as string[], music: [] as string[], textures: [] as string[], voice: [] as string[] }
  out.voice = scanVoiceFiles(fileURLToPath(new URL(`./${VOICE_DIR}`, import.meta.url)))
    .filter(f => !skipVoiceLangs.includes(f.slice(0, f.indexOf('/'))))
  for (const [key, { dir, exts }] of Object.entries(OVERRIDE_DIRS)) {
    const abs = fileURLToPath(new URL(`./${dir}`, import.meta.url))
    if (!existsSync(abs)) continue
    out[key as keyof typeof out] = readdirSync(abs)
      .filter(f => (exts as readonly string[]).includes(f.slice(f.lastIndexOf('.')).toLowerCase()))
      .sort()
  }
  return out
}
/** CrazyGames caps an upload at 1500 files: its build leaves out these voice
 *  languages (their players hear English if they opt in, `useEnglishVoice`). */
const CRAZY_SKIPPED_VOICE_LANGS = ['fr', 'zh'] as const
const assetOverridesPlugin = (skipVoiceLangs: readonly string[] = []): Plugin => {
  const ID = 'virtual:asset-overrides'
  const RESOLVED = '\0' + ID
  let outDirAbs = ''
  return {
    name: 'asset-overrides',
    resolveId: (id) => (id === ID ? RESOLVED : null),
    load: (id) => (id === RESOLVED ? `export default ${JSON.stringify(scanOverrides(skipVoiceLangs))}` : null),
    // `public/` is copied whole; the skipped languages are removed from the output.
    configResolved(cfg) { outDirAbs = resolve(cfg.root, cfg.build.outDir) },
    closeBundle: {
      order: 'post',
      handler() {
        if (!outDirAbs) return
        for (const l of skipVoiceLangs) rmSync(resolve(outDirAbs, 'audio', 'voice', l), { recursive: true, force: true })
      }
    },
    configureServer(server) {
      const dirs = [...Object.values(OVERRIDE_DIRS).map(d => d.dir), VOICE_DIR].map(d => fileURLToPath(new URL(`./${d}`, import.meta.url)))
      server.watcher.add(dirs)
      const onChange = (file: string) => {
        if (!dirs.some(d => file.startsWith(d))) return
        const mod = server.moduleGraph.getModuleById(RESOLVED)
        if (mod) server.moduleGraph.invalidateModule(mod)
        server.ws.send({ type: 'full-reload' })
      }
      server.watcher.on('add', onChange)
      server.watcher.on('unlink', onChange)
      // A re-voiced line keeps its name but gets a new hash, so a new URL.
      server.watcher.on('change', (file: string) => { if (file.includes('voice')) onChange(file) })
    }
  }
}

// ─── Engine chunk preload ───────────────────────────────────────────────────
//
// The engine (`src/game/boot.ts`: three.js plus the sim, ~1 MB) and the scene
// route are DYNAMIC imports, so by default their download only starts once
// main.ts has finished its portal-SDK and save init and App has mounted the
// loader — seconds of waiting on a slow network with an idle pipe. These
// `modulepreload` hints start the download alongside the entry chunk. Preload
// only fetches and parses; nothing is evaluated before the app asks for it, so
// the save hydrate still runs before any game module reads state.
const ENGINE_CHUNKS = [/src[\\/]game[\\/]boot\.ts$/, /src[\\/]views[\\/]GameScene\.vue$/]
const preloadEngineChunksPlugin = (): Plugin => {
  let base = '/'
  return {
    name: 'preload-engine-chunks',
    apply: 'build',
    configResolved(c) { base = c.base },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const bundle = ctx.bundle
        if (!bundle) return html
        const files = new Set<string>()
        const add = (name: string): void => {
          const c = bundle[name]
          if (!c || c.type !== 'chunk' || files.has(name)) return
          files.add(name)
          c.imports.forEach(add)
        }
        for (const c of Object.values(bundle)) {
          if (c.type === 'chunk' && c.facadeModuleId && ENGINE_CHUNKS.some(r => r.test(c.facadeModuleId!))) add(c.fileName)
        }
        // The two UI fonts: their @font-face sits in the entry CSS, but a browser
        // asks for a face only once text that uses it is laid out (the Vue loader,
        // seconds in), so each one arrived late and the text reflowed.
        const fonts = Object.keys(bundle)
          .filter(f => /(?:russo-one|press-start-2p)-latin-400-normal[^/]*\.woff2$/.test(f))
          .filter(f => !html.includes(f))
          .map(f => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href: base + f }, injectTo: 'head' as const }))
        return [...fonts, ...[...files]
          .filter(f => !html.includes(f))
          .map(f => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: '', href: base + f }, injectTo: 'head' as const }))]
      }
    }
  }
}

const leaderboardSnapshotPlugin = (seeded: boolean): Plugin => ({
  name: 'mega-leaderboard-snapshot',
  buildStart() {
    if (seeded) {
      // Nothing to fetch: the seed is generated from a curve, committed, and
      // deterministic. Re-running `pnpm leaderboard:seed` reproduces it byte for
      // byte, so a build never needs to and never should.
      const seed = readSnapshotFile(SEED_FILE)
      if (seed) {
        console.log(
          `[leaderboard] baking the SEEDED board — ${seed.total} players / `
          + `${seed.entries.length} rows, top score ${seed.dist[0]?.[0] ?? 0}. `
          + 'This build cannot post scores, so the board is modelled.'
        )
      } else {
        console.warn(
          `[leaderboard] no seed at ${SEED_FILE} — run \`pnpm leaderboard:seed\`. `
          + 'This build has no leaderboard.'
        )
      }
      return
    }

    // The `build:*` scripts refresh it themselves, so the file is usually
    // seconds old by the time this runs. Refetching would be a second round
    // trip for the same bytes — and building five portal targets in a row would
    // be five. This hook is the SAFETY NET for anyone invoking `vite build
    // --mode <x>` directly, which is why it stays.
    const onDisk = readSnapshotFile(SNAPSHOT_FILE)
    const fresh = onDisk !== null && Date.now() - onDisk.fetchedAt < SNAPSHOT_FRESH_MS
    if (!fresh) {
      try {
        execFileSync(process.execPath, [SNAPSHOT_SCRIPT], { stdio: 'inherit', timeout: 60_000 })
      } catch {
        // Offline, or the Worker is down. The committed file stands in.
        console.warn(
          '[leaderboard] could not refresh the snapshot — building with the committed copy.'
        )
      }
    }
    const snap = readSnapshotFile(SNAPSHOT_FILE)
    if (snap) {
      console.log(
        `[leaderboard] baking ${snap.total} players / ${snap.entries.length} rows `
        + `(board of ${new Date(snap.updatedAt).toISOString().slice(0, 10)})`
      )
    } else {
      // Not a build failure. A build WITH an endpoint still has its live
      // board (`leaderboardEnabled` is true on `LIVE` alone); it only lacks the
      // offline fallback, which is normal until a new board has players.
      console.warn(
        `[leaderboard] no usable snapshot at ${SNAPSHOT_FILE} — the live board still works; `
        + 'this build just has no offline fallback yet (a new board with no players).'
      )
    }
  },
  resolveId(id) {
    if (id === SNAPSHOT_VIRTUAL_ID) return SNAPSHOT_RESOLVED
    return null
  },
  load(id) {
    if (id !== SNAPSHOT_RESOLVED) return null
    return `export default ${JSON.stringify(readSnapshotFile(seeded ? SEED_FILE : SNAPSHOT_FILE))}`
  }
})

// Read the package version directly so APP_VERSION resolves regardless of
// how vite is invoked. `process.env.npm_package_version` is only set when
// vite runs via `pnpm run <script>` — running `pnpm vite` directly leaves
// it undefined, which makes Vite log the literal define entry as a warning.
const pkg = JSON.parse(
  readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf-8')
) as { version?: string }
const appVersion: string = pkg.version ?? '0.0.0'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import VueI18nPlugin from '@intlify/unplugin-vue-i18n/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { miniGamePlugin } from './vite.config.miniGame'
import { buildPlaygamaBridgeConfig, playgamaLeaderboardEnv } from './src/platforms/playgama/bridgeConfig'
import { PLAYGAMA_BRIDGE_CHUNK, PLAYGAMA_OUT_DIR } from './src/platforms/playgama/release'
import { devToolAliases, resolvePlatformPolicy } from './src/platforms/policy'

// https://vite.dev/config/
export default defineConfig(({ mode, command }) => {
  // Load env file based on `mode` in the current working directory.
  // The third parameter '' loads all env vars regardless of VITE_ prefix.
  const env = loadEnv(mode, process.cwd(), '')

  // ─── Exactly ONE platform flag per build ──────────────────────────────
  // Vite MERGES `.env` with `.env.<mode>`, so any platform flag set in the
  // base `.env` stays true for every mode that does not explicitly clear it.
  // That is not cosmetic: `resolveSaveStrategy` and `resolveAdProvider` both
  // take the FIRST matching arm, so an inherited flag silently HIJACKS the
  // build — the portal's own strategy/provider never loads, and on a
  // CrazyGames leak `persistToRaw=false` (CG cloud-only mode) additionally
  // scrubs local state on every boot. Nothing in the build output hints at it.
  // Fail loudly at config time instead: the fix is to set the other flags to
  // `false` in that mode's env file (see `.env.yandex.local` / `.env.poki.local`
  // for the pattern) or to clear them in the base `.env` before building.
  const PLATFORM_FLAGS = [
    'VITE_APP_CRAZY_WEB', 'VITE_APP_WAVEDASH', 'VITE_APP_ITCH', 'VITE_APP_GLITCH',
    'VITE_APP_GAME_DISTRIBUTION', 'VITE_APP_PLAYGAMA', 'VITE_APP_GAMEPIX',
    'VITE_APP_GAME_MONETIZE', 'VITE_APP_YANDEX', 'VITE_APP_POKI', 'VITE_APP_KONGREGATE'
  ] as const
  const activePlatformFlags = PLATFORM_FLAGS.filter((f) => env[f] === 'true')
  if (activePlatformFlags.length > 1) {
    throw new Error(
      `[vite] ${activePlatformFlags.join(', ')} are ALL true in mode "${mode}". `
      + 'Exactly one platform flag may be set per build — the save strategy and '
      + 'ad provider both take the first matching arm, so the extra flag would '
      + 'hijack this build. Set the others to false in the mode env file.'
    )
  }

  // A real production build (never dev). Nothing is obfuscated: it tripled the
  // code the browser parses (PERF-LEDGER.md), for no protection.
  const isProduction = (mode === 'production' || env.VITE_NODE_ENV === 'production') && command === 'build'

  // Initialize plugins array
  const plugins = []

  // Drop-in art/audio overrides (see `assetOverridesPlugin`).
  plugins.push(assetOverridesPlugin(env.VITE_APP_CRAZY_WEB === 'true' ? CRAZY_SKIPPED_VOICE_LANGS : []))

  // The baked board. EVERY build carries one — but not the same one, and the
  // difference is whether the build can ever write to the real board.
  //
  // Poki and Yandex cannot: they forbid the request outright, which `loadEnv`
  // surfaces here as an empty `VITE_LEADERBOARD_URL`. Their copy is the WHOLE
  // board for the life of the build and no player of theirs will ever join it,
  // so it is the modelled one — see `SEED_FILE`.
  //
  // Every other build bakes the real snapshot as the bottom rung of
  // `useLeaderboard`'s offline ladder: what a player sees when the fetch fails
  // and their device has no cache yet. Not hypothetical — the Worker's D1
  // row-read allowance ran out mid-afternoon and `/top` threw for every live
  // build, which without this shows a first-time player "Couldn't reach the
  // leaderboard". It costs ~2 kB gzipped per build.
  plugins.push(leaderboardSnapshotPlugin((env.VITE_LEADERBOARD_URL ?? '').trim().length === 0))


  // ─── CSP generation ────────────────────────────────────────────────
  // The whole per-platform CSP shape lives in `src/platforms/csp.ts`
  // — extracted so it's unit-testable. Adding a new platform's CSP
  // contribution = edit that file, not this one.
  //
  // YANDEX EXCEPTION: do NOT inject a CSP meta tag on Yandex builds. The
  // game runs inside Yandex's own iframe wrapper, which injects its own
  // production CSP (that's exactly what `@yandex-games/sdk-dev-proxy --csp`
  // fetches + applies during local testing). Our own meta tag is therefore
  // redundant — AND it's the last place in the bundle that names Yandex
  // service hostnames like `yastatic.net` (Yandex's static-storage CDN),
  // `an.yandex.ru`, `yandexadexchange.net`. Yandex's moderation auto-check
  // flags those as "Service storage URL detected" (requirement: no absolute
  // URLs to Yandex service storage in the game's own code). Omitting the
  // meta tag entirely leaves index.html with ZERO Yandex-service URLs and
  // lets Yandex's wrapper own the security policy. The placeholder comment
  // is simply removed so it doesn't ship either.
  const isYandexBuild = env.VITE_APP_YANDEX === 'true'
  // GamePix, like Yandex, hosts the game in its own environment and applies its
  // own CSP. Our meta tag is redundant there and the GamePix testing toolkit's
  // wrapper surfaced it as a `script-src` "blocks the use of 'eval'" violation
  // (the GamePix SDK + its Google ad-creative chain need `eval`/`Function`).
  // Skipping our meta tag on the GamePix build lets GamePix's environment own
  // the policy — same exception we already make for Yandex.
  const isGamepixBuild = env.VITE_APP_GAMEPIX === 'true'
  // POKI: same exception, stronger reason — and this is the single most
  // important line of the Poki integration. Poki applies a PER-GAME allowlist
  // server-side (P4D -> Settings -> CSP) and its core SDK injects an entire ad
  // stack INTO OUR IFRAME: Google Publisher Tag, IMA, Amazon TAM and a prebid
  // waterfall (securepubads.g.doubleclick.net, imasdk.googleapis.com,
  // prebid.adnxs.com, aax.amazon-adsystem.com, onetag-sys.com, ...). Our own
  // meta tag would block the whole waterfall and report NOTHING: the game runs,
  // `commercialBreak()` resolves, and no ad ever plays. Whitelisting those hosts
  // is the wrong fix too — the list rotates with Poki's ad partners. Emit no
  // meta tag and let P4D own the policy.
  const isPokiBuild = env.VITE_APP_POKI === 'true'
  const isPlaygamaBuild = env.VITE_APP_PLAYGAMA === 'true'
  // Portal rules that decide what ships — resolved ONCE, here, for this build.
  // The dev-tooling aliases below read it, and the app gets the very same
  // object as the `__PLATFORM_POLICY__` constant (see `define`), so the two can
  // never disagree. Poki and Playgama are both clean releases; `VITE_QA_TOOLS`
  // (the Poki-era `VITE_POKI_QA_TOOLS` still works) builds the QA twin that
  // keeps the tooling, which both portals' release gates then refuse.
  const platformPolicy = resolvePlatformPolicy({
    isPoki: isPokiBuild,
    isPlaygama: isPlaygamaBuild,
    qaTools: env.VITE_POKI_QA_TOOLS === 'true' || env.VITE_QA_TOOLS === 'true'
  })
  // PLAYGAMA / YOUTUBE PLAYABLES: same exception again, and the reason is the
  // strongest of the four. This archive is also the YouTube Playables
  // submission, and Playables runs the game under YOUTUBE'S OWN CSP inside a
  // document it shares with YouTube's runtime. A game-authored policy fights
  // the host's, and CSP violations are a named Playables rejection reason
  // (YT-FAQ) — dynamically created script tags that lack YouTube's nonce get
  // blocked at runtime, which is invisible to every local test.
  //
  // It also removes the last place in the bundle that names every OTHER
  // portal's hosts: the meta tag is a single string listing crazygames,
  // gamedistribution, wavedash, clarity.ms, jsonbin.io and the rest, and a
  // reviewer grepping the archive finds all of them there and nowhere else.
  // Dropping the tag takes those strings out with it.
  // KONGREGATE: no tag either. Kongregate hosts the upload and asks for no
  // policy, and the tag is the one place in the build that names every OTHER
  // portal's ad hosts (gamemonetize, gamedistribution, crazygames…), which is exactly
  // what a reviewer enforcing "no third-party ad systems" should not find.
  // `tools/kongregate/pack.mjs` greps the artifact for those names.
  const isKongregateBuild = env.VITE_APP_KONGREGATE === 'true'
  const skipCspMeta = isYandexBuild || isGamepixBuild || isPokiBuild || isPlaygamaBuild || isKongregateBuild
  // Writes the CSP meta tag and inlines the loading mini-game, whose hash it
  // adds to script-src (vite.config.miniGame.ts). Not inlined on
  // Playgama: Playables applies YouTube's own CSP, which our hash cannot open.
  plugins.push(miniGamePlugin(env, { inline: !isPlaygamaBuild, skipCspMeta }))

  // Strip the CrazyGames SDK <script> tag from index.html for non-CrazyGames builds
  // so it doesn't block or error on other platforms (e.g. Wavedash).
  const isCrazyWeb = env.VITE_APP_CRAZY_WEB === 'true'
  if (!isCrazyWeb) {
    plugins.push({
      name: 'strip-crazygames-sdk',
      transformIndexHtml(html: string) {
        return html.replace(
          /<!-- Load the SDK before your game code -->\s*<script[^>]*sdk\.crazygames\.com[^>]*><\/script>\s*/,
          ''
        )
      }
    })
  }

  // No Playgama <script> tag to strip any more: Bridge v2 is bundled from the
  // `@playgama/bridge` npm package behind a build-gated dynamic import
  // (`src/utils/playgamaBridgeLoader.ts`), so it only exists in this build.
  const isPlaygama = env.VITE_APP_PLAYGAMA === 'true'

  // Strip YouTube's Playables SDK tag from every build EXCEPT Playgama's.
  //
  // This is the inverse of the other strips in spirit: the tag is not a perf
  // shave we can take or leave, it is mandatory on the one build that reaches
  // Playables. `build:playgama` IS the Playables submission — Playgama is an
  // official partner and forwards that single archive to YouTube — so the tag
  // must survive exactly there and nowhere else. On other portals a foreign
  // SDK URL in index.html is at best a stray DNS lookup and at worst a
  // moderation flag (Yandex rejects absolute foreign service URLs outright).
  if (!isPlaygama) {
    plugins.push({
      name: 'strip-youtube-sdk',
      transformIndexHtml(html: string) {
        return html.replace(
          /<!--\s*YouTube Playables SDK[^]*?-->\s*<script[^>]*youtube\.com\/game_api[^>]*><\/script>\s*/,
          ''
        )
      }
    })
  }

  // Strip the GamePix SDK <script> tag from non-GamePix builds. Same reason
  // as the Playgama strip — we don't want an extra DNS lookup to
  // integration.gamepix.com on other portals. The plugin polls for
  // `window.GamePix` after init and stays inert if it never appears.
  const isGamepix = env.VITE_APP_GAMEPIX === 'true'
  if (!isGamepix) {
    plugins.push({
      name: 'strip-gamepix-sdk',
      transformIndexHtml(html: string) {
        return html.replace(
          /<!-- Load the SDK before your game code -->\s*<script[^>]*integration\.gamepix\.com[^>]*><\/script>\s*/,
          ''
        )
      }
    })
  }

  // Strip the Poki SDK <script> tag from non-Poki builds. Same reason as the
  // Playgama / GamePix strips — no extra DNS lookup to game-cdn.poki.com on
  // other portals, and (unlike those two) a foreign SDK URL left in index.html
  // is exactly what Yandex moderation rejects as "Service storage URL detected".
  // The plugin re-injects the tag at runtime if a QA wrapper serves its own
  // index.html, so stripping it here is safe.
  const isPoki = env.VITE_APP_POKI === 'true'
  if (!isPoki) {
    plugins.push({
      name: 'strip-poki-sdk',
      transformIndexHtml(html: string) {
        return html.replace(
          /<!-- Poki SDK[^>]*-->\s*<script[^>]*game-cdn\.poki\.com[^>]*><\/script>\s*/,
          ''
        )
      }
    })
  }

  // ─── GamePix single-file bundle ─────────────────────────────────────────
  // The GamePix build CDN serves the root `index.html` (200) but intermittently
  // 403s the hashed `assets/*.js` / `assets/*.css` chunks — the 403 body is XML,
  // so the browser refuses the ES module ("blocked due to MIME application/xml")
  // and the app never finishes loading → dead UI, no ad calls. Verified end-to-
  // end in a real browser that the ad chain itself works when assets load, so
  // this is purely the CDN refusing separate chunks. Inline the ENTIRE app
  // (JS + CSS) into index.html for the GamePix build so there are no separate
  // code chunks to refuse — the one file the CDN already serves carries
  // everything. Runtime-URL assets (`images/`, `audio/`, fetched by string URL,
  // not build-time imports) stay external and load fine. GamePix-only; other
  // platforms keep normal code-splitting. Obfuscation is off for GamePix, and
  // the CSP already allows `'unsafe-inline'` scripts on this ad-waterfall build,
  // so the inlined bundle isn't a CSP regression.
  if (isGamepix) {
    // Cast to `any` — the plugin ships its own (mismatched) Vite Plugin types,
    // same reason the obfuscator plugin above is cast.
    plugins.push(viteSingleFile() as any)
  } else {
    // Everything is inlined on the single-file build; elsewhere the engine
    // chunks start downloading with the entry (see the plugin).
    plugins.push(preloadEngineChunksPlugin())
  }

  // Emit `playgama-bridge-config.json` ONLY for the Playgama mode — into the
  // build, and answered by the dev server under `vite --mode playgama`. NOT
  // served from `public/` because Vite would expose it in every other
  // mode's dev server and `dist/` — which historically baked
  // `forciblySetPlatformId: 'playgama'` and made the bridge hang in
  // localhost / QA-tool contexts (which speak different protocols than
  // the production portal). The config here intentionally OMITS
  // `forciblySetPlatformId` so the bridge auto-detects the right protocol.
  //
  // The config also switches on Playgama's SaaS leaderboard when `.env.playgama`
  // carries both its id and the dashboard's public token — see
  // `src/platforms/playgama/bridgeConfig.ts`.
  if (isPlaygama) {
    const playgamaBoard = playgamaLeaderboardEnv(env)
    if ((playgamaBoard.id.length > 0) !== (playgamaBoard.token.length > 0)) {
      console.warn(
        '[playgama] VITE_PLAYGAMA_LEADERBOARD_ID and PLAYGAMA_SAAS_PUBLIC_TOKEN must be set together — '
        + 'building WITHOUT the Playgama leaderboard.'
      )
    }
    const playgamaBridgeConfigJson = JSON.stringify(buildPlaygamaBridgeConfig(env), null, 2)
    const playgamaBridgeConfigPlugin: Plugin = {
      name: 'emit-playgama-bridge-config',
      // The bridge fetches `./playgama-bridge-config.json` on every boot. With
      // no file there, the dev server's SPA fallback answers with index.html
      // and the bridge logs "Config parsing error. SyntaxError: Unexpected
      // token '<'" and boots on its defaults — so the dev server serves the
      // same bytes the build ships.
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (!(req.url ?? '').split('?')[0].endsWith('/playgama-bridge-config.json')) { next(); return }
          res.setHeader('Content-Type', 'application/json')
          res.setHeader('Cache-Control', 'no-cache')
          res.end(playgamaBridgeConfigJson)
        })
      },
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'playgama-bridge-config.json',
          source: playgamaBridgeConfigJson
        })
      }
    }
    plugins.push(playgamaBridgeConfigPlugin)
  }

  // Foreign-platform code is kept out of the Yandex bundle via `resolve.alias`
  // stubs (see the resolve.alias block below), NOT by deleting emitted chunks.
  //
  // The previous approach — a `generateBundle` hook that DELETED chunks like
  // `gamepixPlugin-*.js` — was fundamentally unsafe: `MawScene.vue` STATICALLY
  // imports `gamePixHappyMoment` from `@/utils/gamepixPlugin`, so Rollup emits
  // gamepixPlugin as a shared chunk that MawScene depends on. Deleting that
  // chunk left MawScene's import dangling → 404 at runtime → "Failed to fetch
  // dynamically imported module: MawScene" → the whole game failed to load on
  // Yandex. Stub-aliasing instead swaps the real module (with its SDK URL) for
  // a tiny no-op module BEFORE bundling, so the URL never enters the build AND
  // the import resolves to a valid chunk. No chunk deletion, no 404.

  return {
    base: '/',
    // The video recorder's dev server keeps its own pre-bundle cache
    // (tools/preview-video/preview.config.mjs), so starting it never re-bundles
    // the deps under a `pnpm dev` that is already open.
    cacheDir: process.env.VITE_CACHE_DIR || 'node_modules/.vite',
    server: {
      port: 2194
    },
    define: {
      APP_VERSION: JSON.stringify(appVersion),
      // This build's platform policy as a literal (see `policy.ts`): the app
      // reads the result instead of re-resolving it from the env flags.
      __PLATFORM_POLICY__: JSON.stringify(platformPolicy)
    },
    plugins: [
      tailwindcss(),
      vue(),
      // vueDevTools(),
      VueI18nPlugin({
        // 1. Tell the plugin where your global translation files are
        include: resolve(dirname(fileURLToPath(import.meta.url)), './src/locales/**'),

        // 2. This allows you to use YAML in the <i18n> block
        // The plugin usually detects yaml automatically, but you can force
        // strict behavior if needed by ensuring the 'yaml' loader is available.
        defaultSFCLang: 'yaml'
      }),
      ...plugins
    ],
    resolve: {
      alias: {
        // On non-CrazyGames builds, redirect `@/use/useCrazyGames` to a
        // no-op stub. The real module contains the literal SDK environment
        // identifier 'crazygames' + `[crazygames]` console log prefixes;
        // many components statically import from it, so its strings end up
        // in the bundle of every build even when the functions are no-ops
        // at runtime. Yandex's moderator flags those non-Yandex identifier
        // strings as "Service storage URL detected", so the alias forces
        // the bundle to use the stub on non-CG builds and the strings stay
        // out entirely. MUST appear BEFORE the `@` / `@/` catch-alls so the
        // more-specific path wins resolution.
        // The other-portal Ad/Save providers are STATICALLY imported by
        // `resolveAdProvider` / `resolveSaveStrategy`. Even on a Yandex build
        // where every `createXxxProvider()` function is dead code (the
        // env-gated arm never executes), the function BODIES — including
        // their `name: 'crazygames'` / `name: 'gamemonetize'` / etc. string
        // literals — live in the chunk. Yandex's moderator flags non-Yandex
        // identifier strings as "Service storage URL detected". Aliasing each
        // foreign-portal provider to a no-op stub on non-active builds keeps
        // the strings out of the bundle entirely. Same pattern for the heavy
        // `useCrazyGames` module which is statically imported by many Vue
        // components for `stopGameplay` / `triggerHappytime` etc.
        ...(env.VITE_APP_CRAZY_WEB === 'true' ? {} : {
          '@/use/useCrazyGames': fileURLToPath(new URL('./src/use/useCrazyGames.stub.ts', import.meta.url)),
          '@/use/ads/CrazyGamesProvider': fileURLToPath(new URL('./src/use/ads/CrazyGamesProvider.stub.ts', import.meta.url))
        }),
        ...(env.VITE_APP_GAME_DISTRIBUTION === 'true' ? {} : {
          '@/use/ads/GameDistributionProvider': fileURLToPath(new URL('./src/use/ads/GameDistributionProvider.stub.ts', import.meta.url))
        }),
        ...(env.VITE_APP_PLAYGAMA === 'true' ? {} : {
          '@/use/ads/PlaygamaProvider': fileURLToPath(new URL('./src/use/ads/PlaygamaProvider.stub.ts', import.meta.url)),
          // The provider stub closes the STATIC path only: `main.ts`,
          // `FLogoProgress.vue` and the gameplay-lifecycle fan-out still
          // `await import('@/utils/playgamaPlugin')`, and each dynamic import is
          // a chunk that ships in every other portal's archive. Same stub-swap
          // as yandexPlugin below.
          '@/utils/playgamaPlugin': fileURLToPath(new URL('./src/utils/playgamaPlugin.stub.ts', import.meta.url))
        }),
        ...(env.VITE_APP_GAMEPIX === 'true' ? {} : {
          '@/use/ads/GamepixProvider': fileURLToPath(new URL('./src/use/ads/GamepixProvider.stub.ts', import.meta.url)),
          // gamepixPlugin is STATICALLY imported by MawScene.vue (for
          // gamePixHappyMoment), so Rollup emits it as a shared chunk MawScene
          // depends on. The real module hardcodes the GamePix SDK URL
          // (integration.gamepix.com) which Yandex moderation flags. Alias to
          // the stub so the URL never enters the bundle AND MawScene's import
          // resolves to a valid no-op chunk (no 404 — the bug that broke game
          // loading when we tried deleting the chunk instead).
          '@/utils/gamepixPlugin': fileURLToPath(new URL('./src/utils/gamepixPlugin.stub.ts', import.meta.url))
        }),
        ...(env.VITE_APP_GAME_MONETIZE === 'true' ? {} : {
          '@/use/ads/GameMonetizeProvider': fileURLToPath(new URL('./src/use/ads/GameMonetizeProvider.stub.ts', import.meta.url))
        }),
        ...(env.VITE_APP_YANDEX === 'true' ? {} : {
          // YandexProvider statically imports `@/utils/yandexPlugin`, which
          // hardcodes `an.yandex.ru` / `yandex.ru` ad-system URLs — and
          // `resolveAdProvider` statically imports the provider, so those hosts
          // were landing in EVERY other platform's bundle (found in the Poki
          // entry chunk). Same stub-swap fix as the four providers above.
          '@/use/ads/YandexProvider': fileURLToPath(new URL('./src/use/ads/YandexProvider.stub.ts', import.meta.url)),
          // The provider stub above only closed the STATIC path. `main.ts` and
          // `FLogoProgress.vue` still `await import('@/utils/yandexPlugin')`,
          // and a dynamic import is a chunk — so every build was emitting a
          // `yandexPlugin-*.js` carrying the `yandex.ru/ads/system` URL even
          // though nothing called it. Found in the Playgama archive, which is
          // also the YouTube Playables submission, where another portal's ad
          // stack in the bundle is a certification finding. Same stub-swap.
          '@/utils/yandexPlugin': fileURLToPath(new URL('./src/utils/yandexPlugin.stub.ts', import.meta.url))
        }),
        // INVERTED POLARITY versus every other alias here: this one swaps out
        // ON a platform rather than off it. The analytics probe walks other
        // portals' globals (`PokiSDK`, `GamePix`) plus `gtag` / `dataLayer`,
        // and the Playgama archive is also the YouTube Playables submission —
        // where external analytics are banned outright and those names are
        // precisely what a reviewer greps for. A guard inside the probe was
        // measured and did NOT keep the literals out (stringArray hoists before
        // the env fold), so the whole module is aliased away instead.
        // Kongregate too: its review rejects third-party ad/analytics systems,
        // and its own analytics are the stats API (kongregatePlugin), so the
        // probe has nothing to find there and only names other portals' SDKs.
        ...(env.VITE_APP_PLAYGAMA === 'true' || env.VITE_APP_KONGREGATE === 'true' ? {
          '@/use/analyticsSink': fileURLToPath(new URL('./src/use/analyticsSink.stub.ts', import.meta.url))
        } : {}),
        // LevelPlay (Tauri plugin ids, ad-unit env, `plugin:levelplay|…` command
        // strings) belongs in the native store build only.
        ...(env.VITE_APP_NATIVE === 'true' ? {} : {
          '@/use/ads/LevelPlayProvider': fileURLToPath(new URL('./src/use/ads/LevelPlayProvider.stub.ts', import.meta.url))
        }),
        ...(env.VITE_APP_POKI === 'true' ? {} : {
          '@/use/ads/PokiProvider': fileURLToPath(new URL('./src/use/ads/PokiProvider.stub.ts', import.meta.url)),
          // pokiPlugin is STATICALLY imported by `useGameplayLifecycle.ts` (which
          // GameScene depends on) and re-exported by the `platforms/poki` barrel,
          // so it lands in every build's module graph. The real module hardcodes
          // the PokiSDK URL, and the env-literal `if` at the call site is NOT
          // enough to keep it out: the obfuscator's stringArray pass hoists
          // string literals into its indirection table BEFORE esbuild folds the
          // env comparison, so the URL survives DCE. Same mechanism, and the same
          // reason, as the gamepixPlugin alias above.
          '@/utils/pokiPlugin': fileURLToPath(new URL('./src/utils/pokiPlugin.stub.ts', import.meta.url))
        }),
        // Dev tooling OUT of builds whose platform policy forbids it — today the
        // Poki and Playgama releases: "no debug code, no dev artifacts" (see
        // `src/platforms/policy.ts`, the same resolver the app reads). The
        // dev cheat shortcuts and the typed "cmarc" debug toggle are swapped
        // for no-op stubs, so their code and labels never enter the bundle.
        // (The cheat panel and its "cmonc" toggle, #Cheat1, ship everywhere.) (The hidden
        // 30-tap interstitial is not dev tooling and ships everywhere.)
        // `VITE_QA_TOOLS=true` builds a QA twin that keeps them; the release
        // gates refuse that artifact.
        ...Object.fromEntries(Object.entries(devToolAliases(platformPolicy))
          .map(([id, stub]) => [id, fileURLToPath(new URL(`./${stub}`, import.meta.url))])),
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        '@/': fileURLToPath(new URL('./src/', import.meta.url)),
        '#': fileURLToPath(new URL('./src/assets', import.meta.url))
      },
      extensions: ['.mjs', '.js', '.ts', '.jsx', '.tsx', '.json', '.vue']
    },
    build: {
      minify: 'esbuild',
      // Playgama has its OWN output folder, never `dist/` — Vite empties its
      // outDir on every build, and `dist/` holds the other portals' archives
      // (the Poki upload among them). A CLI `--outDir` still wins, for scratch
      // builds. See `src/platforms/playgama/release.ts`.
      ...(isPlaygama ? { outDir: PLAYGAMA_OUT_DIR } : {}),
      rollupOptions: {
        output: {
          // Playgama only (a group named on every build would be created and
          // then filled with whatever shares its signature — see the playbook):
          // pin the vendored Bridge SDK into ONE honestly named chunk that holds
          // nothing else. The purity gate exempts that chunk and only that one —
          // the npm Bridge carries every portal adapter as dead code by design —
          // which is safe only while no game module can end up inside it.
          //
          // three.js goes into two chunks of its own, along the seam its build
          // ships (`three.core.js` + the renderer/addons that import it). This
          // archive is also the YouTube Playables submission, which asks every
          // file to stay under 512 KiB; with three inside it the boot chunk was
          // ~800 KiB. Both are static imports of the engine chunk, so the
          // modulepreload plugin above fetches them alongside it, and three is
          // reached on every run — a named group here is never an empty one.
          ...(isPlaygama
            ? {
                // A no-op stub chunk keeps its source name (`useCrazyGames.stub`),
                // and every chunk importing it repeats that file name, so the
                // purity gate reads another portal in the archive. Give any
                // portal-named chunk a neutral name; its code is already a stub.
                chunkFileNames: (chunk: { name: string }) =>
                  /crazy|poki|gamepix|monetize|distribution|yandex|wavedash|glitch|itch|levelplay|ironsource/i.test(chunk.name)
                    ? 'assets/stub-[hash].js'
                    : 'assets/[name]-[hash].js',
                manualChunks: (id: string) => {
                  if (id.includes('@playgama/bridge')) return PLAYGAMA_BRIDGE_CHUNK
                  if (/node_modules[\\/]three[\\/]build[\\/]three\.core\.js$/.test(id)) return 'three-core'
                  if (/node_modules[\\/]three[\\/]/.test(id)) return 'three'
                  return undefined
                }
              }
            : {})
        }
      },
      // Never publish the source: a portal build is served from a public URL,
      // and maps add megabytes to an archive measured against a size budget.
      sourcemap: !isProduction
    }
  }
})
