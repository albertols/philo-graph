// usage: node --expose-gc src/bench.mjs <candidate> <small|large> [round]
// Opens the already seeded database, runs every query family and writes out/<candidate>-<size>.r<round>.json
import { measure, memMB, loadData, loadGraph, writeOut, agreement, hitRate, summarize, readAll } from './lib/bench.mjs'
import { dbDir } from './lib/config.mjs'
import { LANGS, tokenize } from './lib/words.mjs'

const [candidate, size = 'small', round = '1'] = process.argv.slice(2)
const mod = await import(`./candidates/${candidate}.mjs`)
const { params, expected } = loadData(size)
const out = { candidate, size, round: +round, node: process.version, n_per_metric: params.runs, warmup_per_metric: params.warm }
const samples = {}
const pick = ({ n, median_ms, p95_ms, mean_ms, min_ms, max_ms }) => ({ n, median_ms, p95_ms, mean_ms, min_ms, max_ms })
const keep = (key, m) => {
  samples[key] = m.samples.map((x) => +x.toFixed(4))
  return pick(m)
}
const gcMem = () => {
  if (globalThis.gc) {
    globalThis.gc()
    globalThis.gc()
  }
  return memMB()
}

// Every on-disk candidate starts with its files in the operating system's file cache: a freshly written
// database is otherwise read from disk on first touch, which distorts the first few hundred queries.
out.os_cache_prewarm_bytes = readAll(dbDir(candidate, size))

const tOpen = performance.now()
const api = await mod.open(size)
out.open_ms = +(performance.now() - tOpen).toFixed(1)
out.version = api.version
out.mem_after_open_mb = memMB()
if (api.notes) out.notes = api.notes

// --- graph queries
const hop1 = await measure(params.hop.warm, params.hop.runs, (id) => api.oneHop(id))
out.one_hop = { ...keep('one_hop', hop1), agreement: agreement(hop1.results.map((r) => r.length), expected.hop1) }
const hop2 = await measure(params.hop.warm, params.hop.runs, (id) => api.twoHop(id))
out.two_hop = { ...keep('two_hop', hop2), agreement: agreement(hop2.results.map((r) => r.length), expected.hop2) }

out.shortest_path = {}
const pathResults = {}
for (const [variant, fn] of Object.entries(api.shortestPath)) {
  // a slow variant is measured on fewer pairs; the sample size is recorded
  const limit = api.pathSampleLimit?.[variant]
  const runs = limit ? params.pairs.runs.slice(0, limit) : params.pairs.runs
  const warm = limit ? params.pairs.warm.slice(0, 5) : params.pairs.warm
  const m = await measure(warm, runs, ([a, b]) => fn(a, b))
  pathResults[variant] = { runs, results: m.results }
  const lens = m.results.map((p) => (p ? p.length - 1 : -1))
  const exp = expected.pathLen.slice(0, runs.length)
  const found = m.samples.filter((_, i) => exp[i] > 0)
  const notFound = m.samples.filter((_, i) => exp[i] < 0)
  samples['shortest_path/' + variant] = m.samples.map((x) => +x.toFixed(4))
  out.shortest_path[variant] = {
    ...pick(m),
    agreement_on_length: agreement(lens, exp),
    when_path_exists: found.length ? pick(summarize(found)) : null,
    when_no_path_within_6: notFound.length ? pick(summarize(notFound)) : null,
  }
}
if (api.allShortestPaths) {
  const m = await measure(params.pairs.warm, params.pairs.runs, ([a, b]) => api.allShortestPaths(a, b))
  const counts = m.results.slice().sort((x, y) => x - y)
  out.all_shortest_paths = { ...keep('all_shortest_paths', m), median_paths_per_pair: counts[counts.length >> 1], max_paths_per_pair: counts[counts.length - 1] }
}

// --- text search
if (api.search) {
  out.search_stemmed = {}
  for (const lang of Object.keys(LANGS)) {
    const m = await measure(params.search[lang].warm, params.search[lang].runs, (q) => api.search(lang, q))
    out.search_stemmed[lang] = { ...keep('search_stemmed/' + lang, m), queries_with_results: m.results.filter((r) => r.length).length }
  }
} else out.search_stemmed = { unavailable: api.unavailable?.search || 'not implemented' }

if (api.prefix) {
  const m = await measure(params.prefix.warm, params.prefix.runs, (p) => api.prefix(p.q))
  out.search_prefix = { ...keep('search_prefix', m), queries_with_results: m.results.filter((r) => r.length).length }
} else out.search_prefix = { unavailable: api.unavailable?.prefix || 'not implemented' }

if (api.typo) {
  const m = await measure(params.typo.warm, params.typo.runs, (p) => api.typo(p.q))
  out.search_typo = { ...keep('search_typo', m), target_in_top5: hitRate(m.results, params.typo.runs, 5) }
} else out.search_typo = { unavailable: api.unavailable?.typo || 'not implemented' }

out.mem_after_bench_mb = memMB()
out.mem_after_bench_gc_mb = gcMem()
out.max_rss_mb = +(process.resourceUsage().maxRSS / 1024).toFixed(1)

// --- functional checks (not timed). The graph file is loaded only now so it does not distort the memory numbers.
const graph = loadGraph(size)
const adj = new Set()
for (const e of graph.edges) {
  adj.add(e.src + '\u0000' + e.dst)
  adj.add(e.dst + '\u0000' + e.src)
}
for (const [variant, { runs, results }] of Object.entries(pathResults)) {
  let valid = 0
  let total = 0
  results.forEach((p, i) => {
    if (!p) return
    total++
    let ok = p[0] === runs[i][0] && p[p.length - 1] === runs[i][1]
    for (let k = 1; k < p.length && ok; k++) ok = adj.has(p[k - 1] + '\u0000' + p[k])
    if (ok) valid++
  })
  out.shortest_path[variant].paths_valid = { ok: valid, of: total }
}

if (api.searchAll) {
  // token sets per node and language, for ground truth
  const tokens = {}
  for (const lang of Object.keys(LANGS)) {
    tokens[lang] = graph.nodes.map((n) => new Set(tokenize(n.label + ' ' + n['summary_' + lang])))
  }
  const idIndex = new Map(graph.nodes.map((n, i) => [n.id, i]))
  out.stemming = {}
  for (const lang of Object.keys(LANGS)) {
    const res = {}
    for (const [kind, pairs] of Object.entries(LANGS[lang].tests)) {
      if (!pairs.length) continue
      const perPair = []
      for (const [query, variant] of pairs) {
        // documents that contain the other form but not the query form itself
        const target = new Set()
        tokens[lang].forEach((set, i) => {
          if (set.has(variant) && !set.has(query)) target.add(i)
        })
        let got = []
        let error
        try {
          got = await api.searchAll(lang, query)
        } catch (e) {
          error = e.message
        }
        let hit = 0
        for (const id of got) if (target.has(idIndex.get(id))) hit++
        perPair.push({ query, variant, docs_with_variant_only: target.size, found: hit, recall: target.size ? +(hit / target.size).toFixed(3) : null, ...(error ? { error } : {}) })
      }
      const valid = perPair.filter((p) => p.recall !== null)
      res[kind] = {
        pairs: perPair.length,
        pairs_fully_found: valid.filter((p) => p.recall === 1).length,
        mean_recall: +(valid.reduce((s, p) => s + p.recall, 0) / (valid.length || 1)).toFixed(3),
        detail: perPair,
      }
    }
    out.stemming[lang] = res
  }
  // selectivity of the timed queries: how many documents match, to put the latencies in context
  out.search_selectivity = {}
  for (const lang of Object.keys(LANGS)) {
    const counts = []
    for (const q of params.search[lang].runs.slice(0, 60)) counts.push((await api.searchAll(lang, q)).length)
    counts.sort((a, b) => a - b)
    out.search_selectivity[lang] = { sample: counts.length, median_matches: counts[counts.length >> 1], max_matches: counts[counts.length - 1] }
  }
}
if (api.prefixAll) {
  let hits = 0
  for (const p of params.prefix.runs) if ((await api.prefixAll(p.q)).includes(p.id)) hits++
  out.search_prefix.source_label_matched = { hits, of: params.prefix.runs.length }
}
if (api.extraChecks) out.extra = await api.extraChecks({ params, graph })

await api.close()
out.samples_ms = samples
writeOut(`${candidate}-${size}.r${round}`, out)
const brief = (o) => (o && o.median_ms !== undefined ? `${o.median_ms}/${o.p95_ms}` : 'n/a')
console.log(
  `${candidate} ${size}: open ${out.open_ms} ms | 1-hop ${brief(out.one_hop)} | 2-hop ${brief(out.two_hop)} | path ${Object.values(out.shortest_path).map(brief).join(' ; ')} | fts en ${brief(out.search_stemmed.en)} es ${brief(out.search_stemmed.es)} fr ${brief(out.search_stemmed.fr)} | prefix ${brief(out.search_prefix)} | typo ${brief(out.search_typo)} | rss ${out.mem_after_bench_mb.rss} MB  (median/p95 ms)`,
)
