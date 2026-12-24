// Merges everything under out/ into results.json. Query latencies are pooled over all rounds
// (rounds x 250 parameters) before the median and the 95th percentile are taken.
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { ROOT, outDir, SIZES, dataDir } from './lib/config.mjs'
import { summarize, pathSize, mb } from './lib/bench.mjs'

const read = (f) => JSON.parse(readFileSync(path.join(outDir, f), 'utf8'))
const maybe = (f) => (existsSync(path.join(outDir, f)) ? read(f) : null)
const median = (xs) => {
  const s = xs.slice().sort((a, b) => a - b)
  return s[s.length >> 1]
}
const r1 = (x) => +x.toFixed(1)
const files = readdirSync(outDir)
const CANDIDATES = ['pglite', 'lbug', 'ladybug-core', 'sqlite', 'graphology']
const LABEL = {
  pglite: '@electric-sql/pglite@0.6.4',
  lbug: 'lbug@0.14.3',
  'ladybug-core': '@ladybugdb/core@0.24.0 (not in the brief; current name of the lbug package)',
  sqlite: 'node:sqlite',
  graphology: 'graphology@0.26.0 + graphology-shortest-path@2.1.0',
}

const pool = (rounds, key) => {
  const all = rounds.flatMap((r) => r.samples_ms[key] || [])
  if (!all.length) return null
  const s = summarize(all)
  return { n: s.n, median_ms: s.median_ms, p95_ms: s.p95_ms, min_ms: s.min_ms, max_ms: s.max_ms, median_per_round_ms: rounds.map((r) => summarize(r.samples_ms[key]).median_ms) }
}
const allSame = (rounds, get) => rounds.every((r) => JSON.stringify(get(r)) === JSON.stringify(get(rounds[0])))

const queries = {}
const quality = {}
const memory = {}
for (const size of Object.keys(SIZES)) {
  queries[size] = {}
  memory[size] = {}
  for (const c of CANDIDATES) {
    const rounds = files.filter((f) => f.startsWith(`${c}-${size}.r`)).sort().map(read)
    if (!rounds.length) continue
    const a = rounds[0]
    const q = { candidate: LABEL[c], version: a.version, rounds: rounds.length, samples_per_metric: `${rounds.length} process launches x ${a.n_per_metric} parameters, ${a.warmup_per_metric} warm-up calls each` }
    q.open_ms_median = median(rounds.map((r) => r.open_ms))
    q.one_hop = { ...pool(rounds, 'one_hop'), agrees_with_reference: a.one_hop.agreement, same_in_all_rounds: allSame(rounds, (r) => r.one_hop.agreement) }
    q.two_hop = { ...pool(rounds, 'two_hop'), agrees_with_reference: a.two_hop.agreement }
    q.shortest_path = {}
    for (const [variant, v] of Object.entries(a.shortest_path)) {
      const key = 'shortest_path/' + variant
      // split by outcome, pooled over rounds
      const exp = JSON.parse(readFileSync(path.join(dataDir(size), 'expected.json'), 'utf8')).pathLen
      const found = []
      const none = []
      for (const r of rounds) r.samples_ms[key].forEach((x, i) => (exp[i] > 0 ? found : none).push(x))
      const f = found.length ? summarize(found) : null
      const n = none.length ? summarize(none) : null
      q.shortest_path[variant] = {
        ...pool(rounds, key),
        length_agrees_with_reference: v.agreement_on_length,
        returned_paths_valid: v.paths_valid,
        when_path_exists: f && { n: f.n, median_ms: f.median_ms, p95_ms: f.p95_ms },
        when_no_path_within_6: n && { n: n.n, median_ms: n.median_ms, p95_ms: n.p95_ms },
      }
    }
    if (a.all_shortest_paths) q.all_shortest_paths = { ...pool(rounds, 'all_shortest_paths'), median_paths_per_pair: a.all_shortest_paths.median_paths_per_pair, max_paths_per_pair: a.all_shortest_paths.max_paths_per_pair }
    if (a.search_stemmed.unavailable) q.search_stemmed = a.search_stemmed
    else {
      q.search_stemmed = {}
      for (const lang of ['en', 'es', 'fr']) q.search_stemmed[lang] = { ...pool(rounds, 'search_stemmed/' + lang), queries_with_results: a.search_stemmed[lang].queries_with_results }
      const worst = ['en', 'es', 'fr'].map((l) => q.search_stemmed[l]).sort((x, y) => y.p95_ms - x.p95_ms)[0]
      q.search_stemmed.slowest_language_p95_ms = worst.p95_ms
      q.search_stemmed.matches_per_query = a.search_selectivity
    }
    q.search_prefix = a.search_prefix.unavailable ? a.search_prefix : { ...pool(rounds, 'search_prefix'), queries_with_results: a.search_prefix.queries_with_results, source_label_matched: a.search_prefix.source_label_matched }
    q.search_typo = a.search_typo.unavailable ? a.search_typo : { ...pool(rounds, 'search_typo'), target_in_top5: a.search_typo.target_in_top5 }
    if (a.extra) q.extra = a.extra
    if (a.notes) q.notes = a.notes
    queries[size][c] = q
    if (a.stemming) (quality[c] ??= {})[size] = a.stemming
    memory[size][c] = {
      rss_after_open_mb: median(rounds.map((r) => r.mem_after_open_mb.rss)),
      rss_after_all_queries_mb: median(rounds.map((r) => r.mem_after_bench_mb.rss)),
      rss_after_all_queries_and_gc_mb: median(rounds.map((r) => r.mem_after_bench_gc_mb.rss)),
      js_heap_after_gc_mb: median(rounds.map((r) => r.mem_after_bench_gc_mb.heapUsed)),
      peak_rss_mb: median(rounds.map((r) => r.max_rss_mb)),
      per_round_rss_after_all_queries_mb: rounds.map((r) => r.mem_after_bench_mb.rss),
    }
  }
}

// --- seeds
const seedsRaw = maybe('seeds.json') || {}
const seed = {}
for (const [size, byCand] of Object.entries(seedsRaw)) {
  seed[size] = {}
  for (const [c, runs] of Object.entries(byCand)) {
    const sorted = runs.slice().sort((a, b) => a.total_ms - b.total_ms)
    const mid = sorted[sorted.length >> 1]
    seed[size][c] = {
      n: runs.length,
      total_ms_median: mid.total_ms,
      total_ms_all_runs: runs.map((r) => r.total_ms),
      steps_of_median_run: mid.steps,
      disk_mb: mid.disk_mb,
      rss_after_seed_mb: mid.mem_after_seed_mb.rss,
      ...(runs[0].fts ? { fts_extension_first_run: runs[0].fts, fts_extension_later_runs: runs[runs.length - 1].fts } : {}),
    }
  }
  // PGlite: how much of the directory is table and index data, how much is write-ahead log kept for reuse
  const pgDir = path.join(ROOT, 'db', `pglite-${size}`)
  if (seed[size].pglite && existsSync(pgDir)) {
    seed[size].pglite.directory_after_the_run_mb = { base: mb(pathSize(path.join(pgDir, 'base'))), pg_wal: mb(pathSize(path.join(pgDir, 'pg_wal'))), total: mb(pathSize(pgDir)) }
  }
  seed[size].graphology = { n: 0, note: 'nothing to seed: the JSON file is the store', topology_json_mb: +(readFileSync(path.join(dataDir(size), 'topology.json')).length / 1048576).toFixed(2) }
}

// --- hybrid
const hybridRounds = files.filter((f) => f.startsWith('hybrid-large.r')).sort().map(read)
const hybrid = hybridRounds.length
  ? {
      rounds: hybridRounds.length,
      startup_median: Object.fromEntries(Object.keys(hybridRounds[0].startup).map((k) => [k, median(hybridRounds.map((r) => r.startup[k]))])),
      rss_pglite_open_mb: median(hybridRounds.map((r) => r.mem_pglite_open_mb.rss)),
      rss_after_graph_mb: median(hybridRounds.map((r) => r.mem_after_graph_mb.rss)),
      rss_after_graph_gc_mb: median(hybridRounds.map((r) => r.mem_after_graph_gc_mb.rss)),
      js_heap_pglite_open_mb: median(hybridRounds.map((r) => r.mem_pglite_open_mb.heapUsed)),
      js_heap_after_graph_gc_mb: median(hybridRounds.map((r) => r.mem_after_graph_gc_mb.heapUsed)),
      rss_after_queries_mb: median(hybridRounds.map((r) => r.mem_after_queries_mb.rss)),
      peak_rss_mb: median(hybridRounds.map((r) => r.max_rss_mb)),
      queries_round_1: hybridRounds[0].queries,
      small: maybe('hybrid-small.r1.json'),
    }
  : null

const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex')
const ver = (pkg) => JSON.parse(readFileSync(path.join(ROOT, 'node_modules', pkg, 'package.json'), 'utf8')).version
let pnpm = null
try {
  pnpm = execFileSync('pnpm', ['--version'], { encoding: 'utf8' }).trim()
} catch {}
const results = {
  meta: {
    generated_at: new Date().toISOString(),
    machine: { cpu: os.cpus()[0].model, cores: os.cpus().length, memory_gb: Math.round(os.totalmem() / 2 ** 30), os: `${os.type()} ${os.release()}`, platform: `${process.platform}-${process.arch}` },
    node: process.version,
    pnpm,
    packages: {
      '@electric-sql/pglite': ver('@electric-sql/pglite'),
      lbug: ver('lbug'),
      '@ladybugdb/core': ver('@ladybugdb/core'),
      graphology: ver('graphology'),
      'graphology-shortest-path': ver('graphology-shortest-path'),
      '@electric-sql/pglite-age': ver('@electric-sql/pglite-age'),
      '@electric-sql/pglite-pgvector': ver('@electric-sql/pglite-pgvector'),
      '@electric-sql/pglite-pg_textsearch': ver('@electric-sql/pglite-pg_textsearch'),
    },
    data: Object.fromEntries(
      Object.keys(SIZES).map((s) => [s, { ...JSON.parse(readFileSync(path.join(dataDir(s), 'stats.json'), 'utf8')), graph_json_sha256: sha(path.join(dataDir(s), 'graph.json')), params_json_sha256: sha(path.join(dataDir(s), 'params.json')) }]),
    ),
    method: {
      latency: 'performance.now() around one call including result materialisation in JS; median and p95 over the pooled samples of all rounds',
      warm_up: '30 calls per metric and round, not timed; database files are read once before opening so the OS file cache is warm',
      parameters: 'drawn once by the generator from a seeded PRNG and shared by every candidate (data/<size>/params.json)',
      correctness: 'one-hop and two-hop row counts and shortest path lengths are compared with reference answers computed by the generator in plain JS; every returned path is checked edge by edge',
      shared_machine: 'other processes were running on the machine during the run; rounds are separate process launches and their medians are listed per metric',
      timer_resolution: 'values under 0.01 ms are close to the resolution of performance.now()',
    },
    run: maybe('run-log.json'),
  },
  install: maybe('install.json'),
  cold_start: { large: maybe('coldstart-large.json'), small: maybe('coldstart-small.json') },
  seed,
  queries,
  search_quality: quality,
  memory,
  graphology_full_content: maybe('graphology-full-large.json'),
  concurrency: maybe('concurrency.json'),
  hybrid_design: hybrid,
  probes: {
    pglite_features: maybe('probe-pglite-features.json'),
    pglite_fts_layout: maybe('probe-pglite-fts-layout.json'),
    ladybug_features: { ...(maybe('probe-ladybug-features-lbug.json') || {}), ...(maybe('probe-ladybug-features-ladybugdbcore.json') || {}) },
  },
  portability: JSON.parse(readFileSync(path.join(ROOT, 'src', 'portability.json'), 'utf8')),
}
// The repository is public: error messages quote absolute paths, so the checkout location and the home
// directory are replaced before anything is written.
const scrub = (text) => text.replaceAll(ROOT, '<spike>').replaceAll(os.homedir(), '~')
writeFileSync(path.join(ROOT, 'results.json'), scrub(JSON.stringify(results, null, 2)) + '\n')
console.log('results.json', (JSON.stringify(results).length / 1024).toFixed(0), 'KB')
