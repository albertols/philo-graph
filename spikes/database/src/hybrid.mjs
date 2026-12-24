// The design under review, in one process:
//   PGlite holds content and search; the traversal graph is loaded from it into graphology at start-up.
// usage: node --expose-gc src/hybrid.mjs [size] [round]
import { PGlite } from '@electric-sql/pglite'
import { extensions, SQL } from './candidates/pglite.mjs'
import { build, api as graphApi, limitedBidirectional } from './candidates/graphology.mjs'
import { dbDir, MAX_DEPTH } from './lib/config.mjs'
import { measure, memMB, loadData, agreement, writeOut, readAll } from './lib/bench.mjs'

const [size = 'large', round = '1'] = process.argv.slice(2)
const { params, expected } = loadData(size)
const gcMem = () => {
  globalThis.gc?.()
  globalThis.gc?.()
  return memMB()
}
const pick = ({ n, median_ms, p95_ms }) => ({ n, median_ms, p95_ms })
readAll(dbDir('pglite', size))
const out = { size, round: +round }

const t0 = performance.now()
const db = await PGlite.create(dbDir('pglite', size), { extensions })
await db.query('select 1')
const t1 = performance.now()
out.mem_pglite_open_mb = memMB()
const nodes = (await db.query('SELECT id, type, label, year FROM nodes', [], { rowMode: 'array' })).rows
const t2 = performance.now()
const edges = (await db.query('SELECT src, dst, type FROM edges', [], { rowMode: 'array' })).rows
const t3 = performance.now()
const graph = build({
  nodes: nodes.map(([id, type, label, year]) => ({ id, type, label, year })),
  edges: edges.map(([src, dst, type]) => ({ src, dst, type })),
})
const t4 = performance.now()
out.startup = {
  pglite_open_ms: +(t1 - t0).toFixed(1),
  fetch_nodes_ms: +(t2 - t1).toFixed(1),
  fetch_edges_ms: +(t3 - t2).toFixed(1),
  build_graphology_ms: +(t4 - t3).toFixed(1),
  graph_load_total_ms: +(t4 - t1).toFixed(1),
  process_ready_ms: +performance.now().toFixed(1), // since process start
  nodes: graph.order,
  edges: graph.size,
}
out.mem_after_graph_mb = memMB()
out.mem_after_graph_gc_mb = gcMem()

const g = graphApi(graph, null)
const hop = await measure(params.hop.warm, params.hop.runs, (id) => g.oneHop(id))
const path = await measure(params.pairs.warm, params.pairs.runs, ([a, b]) => limitedBidirectional(graph, a, b, MAX_DEPTH))
const search = await measure(params.search.es.warm, params.search.es.runs, (q) => db.query(SQL.search('es'), [q]))
out.queries = {
  one_hop_graphology: { ...pick(hop), agreement: agreement(hop.results.map((r) => r.length), expected.hop1) },
  shortest_path_graphology: { ...pick(path), agreement_on_length: agreement(path.results.map((p) => (p ? p.length - 1 : -1)), expected.pathLen) },
  search_es_pglite: pick(search),
}
out.mem_after_queries_mb = memMB()
out.max_rss_mb = +(process.resourceUsage().maxRSS / 1024).toFixed(1)
await db.close()
writeOut(`hybrid-${size}.r${round}`, out)
console.log(JSON.stringify(out))
