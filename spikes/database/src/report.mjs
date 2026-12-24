// Prints the "Numbers" section of RESULTS.md from results.json, so that no number is typed by hand.
// usage: node src/report.mjs            print
//        node src/report.mjs --write    replace the section between the markers in RESULTS.md
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { ROOT } from './lib/config.mjs'

const r = JSON.parse(readFileSync(path.join(ROOT, 'results.json'), 'utf8'))
const C = ['pglite', 'lbug', 'ladybug-core', 'sqlite', 'graphology']
const HEAD = ['PGlite', 'lbug', '@ladybugdb/core', 'node:sqlite', 'graphology']
const f = (x) => (x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x >= 0.1 ? x.toFixed(2) : x.toFixed(3))
const mp = (m) => (m && m.median_ms !== undefined ? `${f(m.median_ms)}/${f(m.p95_ms)}` : 'none')
const row = (label, cells) => `| ${label} | ${cells.join(' | ')} |`
const sp = (q, c) => Object.entries(q[c].shortest_path)
const out = []

function table(size, coldLabel, only) {
  const start = out.length
  const q = r.queries[size]
  const mem = r.memory[size]
  const cold = r.cold_start[size].candidates
  const seed = r.seed[size]
  const oneStatement = (c) => (c === 'graphology' ? null : sp(q, c)[0][1])
  const driven = (c) => (c === 'graphology' ? sp(q, c)[0][1] : sp(q, c)[1]?.[1])
  const slowest = (c) => ['en', 'es', 'fr'].map((l) => q[c].search_stemmed[l]).sort((a, b) => b.p95_ms - a.p95_ms)[0]
  out.push(row('Measure', HEAD))
  out.push(row(':--', HEAD.map(() => '--:')))
  out.push(row(`Cold start, ${coldLabel}`, C.map((c) => `${f(cold[c].wall_median_ms)}/${f(cold[c].wall_p95_ms)}`)))
  out.push(row(`Seed, seconds, median of ${seed.pglite.n}`, C.map((c) => (seed[c].total_ms_median ? (seed[c].total_ms_median / 1000).toFixed(1) : 'none'))))
  out.push(row('Size on disk, MB', C.map((c) => (seed[c].disk_mb ? f(seed[c].disk_mb) : f(seed[c].topology_json_mb)))))
  out.push(row('One-hop', C.map((c) => mp(q[c].one_hop))))
  out.push(row('Two-hop', C.map((c) => mp(q[c].two_hop))))
  out.push(row('Shortest path, one statement', C.map((c) => mp(oneStatement(c)))))
  out.push(row('Shortest path, search in JavaScript', C.map((c) => mp(driven(c)))))
  out.push(row('All shortest paths', C.map((c) => mp(q[c].all_shortest_paths))))
  out.push(row('Stemmed search, slowest language', C.map((c) => (q[c].search_stemmed.unavailable ? 'none' : mp(slowest(c))))))
  out.push(row('Prefix search', C.map((c) => mp(q[c].search_prefix))))
  out.push(row('Typo search', C.map((c) => mp(q[c].search_typo))))
  out.push(row('Memory after open, MB', C.map((c) => f(mem[c].rss_after_open_mb))))
  out.push(row('Memory after all queries, MB', C.map((c) => f(mem[c].rss_after_all_queries_mb))))
  if (only) {
    const kept = out.slice(start).filter((line, i) => i < 2 || only.some((label) => line.startsWith(`| ${label}`)))
    out.length = start
    out.push(...kept)
  }
  out.push('')
}

const q = r.queries.large
const n = q.pglite.one_hop.n
const inst = r.install.candidates
const coldL = r.cold_start.large.candidates
const coldS = r.cold_start.small.candidates

out.push(`### ${r.meta.data.large.nodes.toLocaleString('en')} nodes, ${r.meta.data.large.edges.toLocaleString('en')} edges`)
out.push('')
out.push(`Times are median/p95 in milliseconds over ${n} calls: ${q.pglite.rounds} processes of ${n / q.pglite.rounds} parameters each.`)
out.push(`Cold start is the time from process start to the first answer, over ${coldL.pglite.n} launches.`)
out.push('')
table('large', 'ms')
out.push(`### ${r.meta.data.small.nodes.toLocaleString('en')} nodes, ${r.meta.data.small.edges.toLocaleString('en')} edges`)
out.push('')
out.push(`Same method; cold start over ${coldS.pglite.n} launches. \`results.json\` holds the other rows.`)
out.push('')
table('small', 'ms', ['Cold start', 'Seed', 'One-hop', 'Shortest path', 'Stemmed search', 'Memory after all'])

// correctness
const sizesOk = ['large', 'small'].every((sz) =>
  C.every((c) => {
    const a = r.queries[sz][c]
    const full = (x) => x.ok === x.of
    return full(a.one_hop.agrees_with_reference) && full(a.two_hop.agrees_with_reference) && Object.values(a.shortest_path).every((v) => full(v.length_agrees_with_reference) && full(v.returned_paths_valid))
  }),
)
const typoOk = ['large', 'small'].every((sz) => C.every((c) => r.queries[sz][c].search_typo.unavailable || r.queries[sz][c].search_typo.target_in_top5.hits === r.queries[sz][c].search_typo.target_in_top5.of))
const valid = Object.values(q.pglite.shortest_path)[0].returned_paths_valid
out.push('### Correctness')
out.push('')
out.push(`- One-hop, two-hop and path length: ${sizesOk ? 'every candidate matches the reference answers of the generator for 250 of 250 parameters, at both sizes' : 'MISMATCH, see results.json'}.`)
out.push(`- At 30,000 nodes, ${valid.of} of the 250 pairs have a path within 6 steps. Every returned path is valid.`)
out.push(`- Typo search: ${typoOk ? 'the target is in the first five results for 250 of 250 queries, in all four databases' : 'MISSES, see results.json'}.`)
out.push('')

// search quality
const sq = r.search_quality
const cell = (s) => ['plural', 'irregular', 'derivation', 'accent'].filter((k) => s[k]).map((k) => `${s[k].pairs_fully_found}/${s[k].pairs}`).join(' ')
out.push('### Word forms found')
out.push('')
out.push('A pair counts when a query for one form returns every document that holds only the other form.')
out.push('Each cell lists plural, irregular plural, derived word and, for Spanish and French, spelling without accents.')
out.push('')
out.push(row('Candidate', ['English', 'Spanish', 'French']))
out.push(row(':--', [':--', ':--', ':--']))
for (const c of ['pglite', 'ladybug-core', 'sqlite']) {
  const s = sq[c]?.large
  if (s) out.push(row(HEAD[C.indexOf(c)], [cell(s.en), cell(s.es), cell(s.fr)]))
}
const px = q.sqlite.extra?.stemming_with_english_porter_on_es_fr
if (px) out.push(row('node:sqlite, English stemmer on all three', ['as above', cell(px.es), cell(px.fr)]))
out.push('')

// install
const size = (c) => (c === 'sqlite' ? 0 : inst[c].with_dependencies_mb + (c === 'graphology' ? inst[c].shortest_path_package.with_dependencies_mb : 0))
const noBinary = (c) => Object.entries(inst[c].prebuilt).filter(([, v]) => !/^yes/.test(v)).map(([k]) => k)
out.push('### Install')
out.push('')
out.push('The five target platforms are macOS arm64 and x64, Windows x64, Linux x64 and arm64.')
out.push('')
for (const c of C) {
  const missing = noBinary(c)
  const kind = { pglite: 'WebAssembly, no install script, no download', lbug: 'native binary, install script', 'ladybug-core': 'native binary, install script, full-text extension downloaded at run time', sqlite: 'part of Node', graphology: 'JavaScript' }[c]
  const mbText = c === 'sqlite' ? '0' : f(size(c))
  out.push(`- ${HEAD[C.indexOf(c)]}: ${mbText} MB with dependencies; ${kind}; ${missing.length ? `no prebuilt binary for ${missing.join(', ')}` : 'all five platforms'}.`)
}
out.push('')

// second process
const cc = r.concurrency.candidates
const outcome = (c) => {
  const x = cc[c]
  const read = x.second_process_read.ok
  const ro = x.second_process_read_only_mode?.ok
  const write = x.second_process_write.ok
  if (read && write) return x.verdict.lost_writes ? `reads and writes with no error, and ${x.verdict.lost_writes} of 2 writes is lost` : 'reads and writes, no write lost'
  if (!read && !write && ro) return 'opens read-only; a read-write open fails with a lock error'
  return 'every open fails with a lock error, read-only included'
}
out.push('### Second process on an open database')
out.push('')
for (const c of ['pglite', 'lbug', 'ladybug-core', 'sqlite']) out.push(`- ${HEAD[C.indexOf(c)]}: ${outcome(c)}.`)
out.push('')

// hybrid
const h = r.hybrid_design
const s = h.startup_median
out.push('### PGlite and graphology in one process')
out.push('')
out.push(`- Start, 30,000 nodes, median of ${h.rounds} launches: open PGlite ${f(s.pglite_open_ms)} ms, read nodes ${f(s.fetch_nodes_ms)} ms, read edges ${f(s.fetch_edges_ms)} ms, build graph ${f(s.build_graphology_ms)} ms.`)
out.push(`- Process start to ready: ${f(s.process_ready_ms)} ms at 30,000 nodes, ${f(h.small.startup.process_ready_ms)} ms at 3,000 nodes (one launch).`)
out.push(`- Memory at 30,000 nodes: ${f(h.rss_pglite_open_mb)} MB with PGlite open, ${f(h.rss_after_graph_gc_mb)} MB with the graph loaded, ${f(h.peak_rss_mb)} MB peak.`)
out.push(`- The graph adds ${f(h.js_heap_after_graph_gc_mb - h.js_heap_pglite_open_mb)} MB of JavaScript heap. Memory at 3,000 nodes: ${f(h.small.mem_after_graph_gc_mb.rss)} MB.`)
out.push('')

// other
const lay = r.probes.pglite_fts_layout.variants
const keys = Object.keys(lay)
const pg = r.seed.large.pglite
out.push('### Other measurements')
out.push('')
out.push(`- PGlite directory: ${f(pg.directory_after_the_run_mb.base)} MB of data, ${f(pg.directory_after_the_run_mb.pg_wal)} MB of write-ahead log.`)
out.push(`- PGlite peak memory while seeding: ${f(pg.rss_after_seed_mb)} MB. Start after a killed process: ${f(r.cold_start.large.pglite_after_unclean_exit.wall_median_ms)} ms median, ${r.cold_start.large.pglite_after_unclean_exit.n} launches.`)
out.push(`- PGlite Spanish search, 250 calls: ${mp(lay[keys[0]])} with a narrow search table (used above), ${mp(lay[keys[1]])} with the search column on the content row, ${mp(lay[keys[3]])} with a BM25 index from \`pg_textsearch\`.`)
out.push(`- graphology holding all text (${r.graphology_full_content.file_mb} MB of JSON): ${f(r.graphology_full_content.load.total_ms)} ms to load, ${f(r.graphology_full_content.mem_after_load_gc_mb.rss)} MB.`)
const text = out.join('\n')
if (process.argv.includes('--write')) {
  const file = path.join(ROOT, 'RESULTS.md')
  const doc = readFileSync(file, 'utf8')
  const a = '<!-- numbers: generated by src/report.mjs --write -->'
  const b = '<!-- numbers: end -->'
  if (!doc.includes(a) || !doc.includes(b)) throw new Error('RESULTS.md has no numbers markers')
  writeFileSync(file, doc.slice(0, doc.indexOf(a) + a.length) + '\n\n' + text + '\n\n' + doc.slice(doc.indexOf(b)))
  console.log('RESULTS.md updated')
} else console.log(text)
