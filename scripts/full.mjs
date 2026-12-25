// Runs the built app together with its server functions on this computer, with the same headers as Vercel.
//   npm run build && APP_PASSWORD='a long password' npm run dev:full
// Data goes to ./.data (ignored by git), or nowhere when APP_PASSWORD isn't set (sample data).
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { createServer as vite } from 'vite'

const port = Number(process.env.PORT ?? 4180)
const env = { APP_PASSWORD: process.env.APP_PASSWORD, DATA_DIR: process.env.DATA_DIR ?? '.data' }
const v = await vite({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' })
const { handle } = await v.ssrLoadModule('/server/handler.ts')
const rules = JSON.parse(await readFile('vercel.json', 'utf8')).headers
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`)
  for (const r of rules) if (new RegExp(`^${r.source}$`).test(url.pathname)) for (const h of r.headers) if (h.key !== 'Strict-Transport-Security') res.setHeader(h.key, h.value)
  const api = /^\/api\/(\w+)$/.exec(url.pathname)
  if (api) {
    const chunks = []
    for await (const c of req) chunks.push(c)
    const headers = new Headers(Object.entries(req.headers).filter(([, x]) => typeof x === 'string'))
    headers.set('x-forwarded-for', '127.0.0.1')
    const r = await handle(api[1], new Request(url, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined }), env)
    r.headers.forEach((x, k) => res.setHeader(k, x))
    res.writeHead(r.status)
    res.end(Buffer.from(await r.arrayBuffer()))
    return
  }
  const file = normalize(url.pathname).replace(/^([/\\.])+/, '')
  let body, name = file
  try { body = await readFile(join('dist', file || 'index.html')) } catch { name = 'index.html'; body = await readFile('dist/index.html') }
  res.setHeader('content-type', TYPES[extname(name || 'index.html')] ?? 'application/octet-stream')
  res.end(body)
}).listen(port, () => console.log(`http://localhost:${port}`))
