// Counts the lines of URL-state code each candidate needed.
//
//   node count-loc.mjs
//
// The code is marked in the source with `<url-state part="...">` ... `</url-state>` comments
// (and `<keep-alive ...>` for the code that only the keep-alive variant needs). Counted: lines
// between the markers that are neither blank nor comment-only. The zod schema is shared by both
// candidates and is reported separately.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const FILES = {
  shared: ['shared/src/explore-state.ts'],
  'tanstack-start': [
    'tanstack-start/src/router.tsx',
    'tanstack-start/src/routes/$lang/explore.tsx',
    'tanstack-start/src/components/ExplorerScreen.tsx',
  ],
  astro: ['astro/src/lib/explore-url.ts', 'astro/src/lib/explore-url-keepalive.ts', 'astro/src/components/ExplorerHost.astro'],
}

function count(file, tag) {
  const regions = []
  let open = null
  let inBlockComment = false
  for (const raw of readFileSync(resolve(root, file), 'utf8').split('\n')) {
    const line = raw.trim()
    const start = line.match(new RegExp(`<${tag}(?: part="([^"]*)")?>`))
    if (start) {
      open = { file, part: start[1] ?? '', lines: 0 }
      continue
    }
    if (line.includes(`</${tag}>`)) {
      if (open) regions.push(open)
      open = null
      continue
    }
    if (!open) continue
    if (inBlockComment) {
      if (line.includes('*/')) inBlockComment = false
      continue
    }
    if (line === '' || line === '---' || line.startsWith('//') || line.startsWith('{/*') || line.startsWith('<!--')) continue
    if (line.startsWith('/*')) {
      if (!line.includes('*/')) inBlockComment = true
      continue
    }
    open.lines += 1
  }
  return regions
}

const result = {}
for (const [name, files] of Object.entries(FILES)) {
  const urlState = files.flatMap((f) => count(f, 'url-state'))
  const keepAlive = files.flatMap((f) => count(f, 'keep-alive'))
  result[name] = {
    urlStateLines: urlState.reduce((n, r) => n + r.lines, 0),
    keepAliveOnlyLines: keepAlive.reduce((n, r) => n + r.lines, 0),
    regions: [...urlState, ...keepAlive.map((r) => ({ ...r, keepAliveOnly: true }))],
  }
}
console.log(JSON.stringify(result, null, 2))
