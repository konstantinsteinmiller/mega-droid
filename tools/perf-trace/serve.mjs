// pnpm trace:serve [port] [folder] — dist-trace on this PC and on the local network (a phone on the same Wi-Fi).
import http from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { networkInterfaces } from 'node:os'
const port = Number(process.argv[2] ?? 2096)
const root = join(process.cwd(), process.argv[3] ?? 'dist-trace')
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.map': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary' }
http.createServer((q, s) => {
  const path = normalize(decodeURIComponent((q.url ?? '/').split('?')[0])).replace(/^([/\\]|\.\.)+/, '')
  const file = join(root, path || 'index.html')
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) { s.writeHead(404); s.end(); return }
  // (Isolated, so the page's clock ticks in 5 µs instead of 100)
  s.writeHead(200, { 'Content-Type': TYPE[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' })
  createReadStream(file).pipe(s)
}).listen(port, '0.0.0.0', () => {
  const lan = Object.values(networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address)
  console.log(`trace build: http://localhost:${port}/?tier=bare&traceui=1#/?level=tutorial`)
  for (const a of lan) console.log(`on the phone: http://${a}:${port}/?tier=bare&traceui=1#/?level=tutorial`)
})
