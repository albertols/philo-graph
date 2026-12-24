// A plain static file server, standing in for a static host or CDN: it runs no application code.
// Used to show that the prerendered entity pages work without the framework's server.
//
//   node static-server.mjs <dir> <port>
//
// `/a/b` is answered with `<dir>/a/b`, `<dir>/a/b.html` or `<dir>/a/b/index.html`, whichever exists.
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize, resolve } from 'node:path'

const [dir, port] = process.argv.slice(2)
if (!dir || !port) {
  console.error('usage: node static-server.mjs <dir> <port>')
  process.exit(2)
}
const root = resolve(dir)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' }
const isFile = (p) => existsSync(p) && statSync(p).isFile()

createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  const base = join(root, normalize(pathname))
  if (!base.startsWith(root)) return res.writeHead(403).end()
  const file = [base, `${base}.html`, join(base, 'index.html')].find(isFile)
  if (!file) return res.writeHead(404, { 'content-type': 'text/plain' }).end('not found')
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' })
  createReadStream(file).pipe(res)
}).listen(Number(port), '127.0.0.1', () => console.log(`static server for ${root} on http://127.0.0.1:${port}`))
