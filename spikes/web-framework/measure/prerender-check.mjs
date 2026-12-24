// Does the candidate's own Node server answer an entity page from the prerendered file,
// or does it render the page again for every request?
//
//   node prerender-check.mjs <baseUrl> <path-to-prerendered-html-file> <url-path>
//
// Method: change one word inside the built HTML file without changing the file's length
// ("philo-graph" -> "PHILO-GRAPH" in the <title>), request the page, look for the changed word,
// then put the original file back. If the changed word comes back, the server read the file.
import { readFileSync, writeFileSync } from 'node:fs'

const [baseUrl, file, urlPath] = process.argv.slice(2)
if (!baseUrl || !file || !urlPath) {
  console.error('usage: node prerender-check.mjs <baseUrl> <html-file> <url-path>')
  process.exit(2)
}
const original = readFileSync(file, 'utf8')
if (!original.includes('philo-graph</title>')) {
  console.error(`${file} does not look like a prerendered entity page`)
  process.exit(2)
}
let body = ''
let headers = {}
try {
  writeFileSync(file, original.replace('philo-graph</title>', 'PHILO-GRAPH</title>'))
  const res = await fetch(`${baseUrl}${urlPath}`)
  headers = Object.fromEntries(['etag', 'last-modified', 'content-length', 'transfer-encoding'].map((h) => [h, res.headers.get(h)]))
  body = await res.text()
} finally {
  writeFileSync(file, original)
}
console.log(
  JSON.stringify({
    baseUrl,
    urlPath,
    prerenderedFile: file,
    prerenderedFileBytes: Buffer.byteLength(original),
    nodeServerServesThePrerenderedFile: body.includes('PHILO-GRAPH</title>'),
    responseHeaders: headers,
  }),
)
