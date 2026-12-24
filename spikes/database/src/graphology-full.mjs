// Candidate 4, variant: the whole content file (three summaries per node) held in graphology, i.e. no database
// at all. Measures load time and memory only. usage: node --expose-gc src/graphology-full.mjs [size]
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { MultiDirectedGraph } from 'graphology'
import { dataDir } from './lib/config.mjs'
import { memMB, writeOut } from './lib/bench.mjs'

const size = process.argv[2] || 'large'
const t0 = performance.now()
const text = readFileSync(path.join(dataDir(size), 'graph.json'), 'utf8')
const t1 = performance.now()
let data = JSON.parse(text)
const t2 = performance.now()
const graph = new MultiDirectedGraph()
for (const { id, ...attrs } of data.nodes) graph.addNode(id, attrs)
for (const e of data.edges) graph.addDirectedEdge(e.src, e.dst, { type: e.type })
const t3 = performance.now()
const before = memMB()
data = null
globalThis.gc?.()
globalThis.gc?.()
const out = {
  size,
  file: 'graph.json',
  file_mb: +(text.length / 1048576).toFixed(1),
  load: { read_file_ms: +(t1 - t0).toFixed(1), json_parse_ms: +(t2 - t1).toFixed(1), build_graph_ms: +(t3 - t2).toFixed(1), total_ms: +(t3 - t0).toFixed(1) },
  mem_after_load_mb: before,
  mem_after_load_gc_mb: memMB(),
  max_rss_mb: +(process.resourceUsage().maxRSS / 1024).toFixed(1),
  order: graph.order,
  size_edges: graph.size,
}
writeOut(`graphology-full-${size}`, out)
console.log(JSON.stringify(out))
