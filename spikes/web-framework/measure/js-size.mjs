// Client JavaScript a route makes the browser download on a cold load.
//
//   node js-size.mjs <baseUrl> <path> [<path>...]
//
// Method: load the path in the installed Google Chrome (headless, empty cache), wait until the
// network is idle, and collect every response whose content type is JavaScript (scripts,
// modulepreloads, dynamic imports). No interaction with the page. The bodies are then gzipped
// here with zlib level 9, because neither candidate's Node server compresses responses itself;
// a CDN in front would send about these sizes.
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright-core'

const [baseUrl, ...paths] = process.argv.slice(2)
if (!baseUrl || paths.length === 0) {
  console.error('usage: node js-size.mjs <baseUrl> <path> [<path>...]')
  process.exit(2)
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const result = { baseUrl, method: 'Playwright response list, bodies gzipped with zlib level 9', routes: {} }

for (const path of paths) {
  const context = await browser.newContext()
  const page = await context.newPage()
  const pending = []
  let htmlBytes = 0
  page.on('response', (res) => {
    const type = res.headers()['content-type'] ?? ''
    if (res.request().isNavigationRequest()) {
      pending.push(res.body().then((b) => void (htmlBytes = b.length)).catch(() => {}))
    }
    if (!type.includes('javascript')) return
    pending.push(
      res.body().then((body) => ({
        file: new URL(res.url()).pathname,
        rawBytes: body.length,
        gzipBytes: gzipSync(body, { level: 9 }).length,
      })),
    )
  })
  const response = await page.goto(`${baseUrl}${path}`, { waitUntil: 'networkidle' })
  const files = (await Promise.all(pending)).filter(Boolean).sort((a, b) => b.gzipBytes - a.gzipBytes)
  result.routes[path] = {
    status: response.status(),
    htmlBytes,
    jsFiles: files.length,
    jsRawBytes: files.reduce((sum, f) => sum + f.rawBytes, 0),
    jsGzipBytes: files.reduce((sum, f) => sum + f.gzipBytes, 0),
    files,
  }
  await context.close()
}

await browser.close()
console.log(JSON.stringify(result, null, 2))
