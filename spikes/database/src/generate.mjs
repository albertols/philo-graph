// Deterministic synthetic graph generator.
// usage: node src/generate.mjs [small|large|all]
// Writes data/<size>/{graph.json,topology.json,nodes.csv,edges.csv,params.json,expected.json,stats.json}
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { makeRng, zipfSampler } from './lib/prng.mjs'
import {
  LANGS, REAL_THINKERS, GIVEN_NAMES, CITIES, LABEL_ADJ, LABEL_NOUN, EDGE_TYPES, NODE_TYPES, normalize, tokenize,
} from './lib/words.mjs'
import { ROOT, SIZES } from './lib/config.mjs'

const SEED = 20261224

const weighted = (rng, pairs) => {
  let x = rng.rand()
  for (const [v, w] of pairs) {
    if ((x -= w) < 0) return v
  }
  return pairs[pairs.length - 1][0]
}
const cap = (s) => s[0].toUpperCase() + s.slice(1)
const slug = (s) => normalize(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

function surnameMaker(rng) {
  const on = 'b br c d dr f g gr h k l m n p r s st t tr v w z sch th ch bl kr fl'.split(' ')
  const nu = 'a e i o u ai ei au ie oe'.split(' ')
  const co = ['', '', '', 'n', 'r', 's', 'l', 'm', 'nd', 'rt', 'ck', 'ld', 'ng', 'x', 'th']
  const su = ['', '', 'er', 'mann', 'ski', 'ini', 'ez', 'ard', 'ius', 'ov', 'sen', 'eau', 'ano', 'berg', 'stein']
  return () => cap(rng.pick(on) + rng.pick(nu) + rng.pick(co) + rng.pick(on) + rng.pick(nu) + rng.pick(su))
}

function makeSummary(rng, lang, sampleFamily) {
  const { stop, families } = LANGS[lang]
  const target = 55 + rng.int(11) // 55..65 words
  const words = []
  let sentenceLeft = 0
  let startSentence = true
  while (words.length < target) {
    if (sentenceLeft === 0) {
      sentenceLeft = 12 + rng.int(9)
      startSentence = true
    }
    let w
    if (rng.chance(0.45)) w = rng.pick(stop)
    else {
      const f = families[sampleFamily()]
      // the lemma gets half of the mass, the other forms share the rest
      w = f.length === 1 || rng.chance(0.5) ? f[0] : f[1 + rng.int(f.length - 1)]
    }
    if (startSentence) {
      w = cap(w)
      startSentence = false
    }
    sentenceLeft--
    if (sentenceLeft === 0 || words.length === target - 1) w += '.'
    else if (rng.chance(0.08)) w += ','
    words.push(w)
  }
  return words.join(' ')
}

function generate(sizeName) {
  const { nodes: N, edges: E } = SIZES[sizeName]
  const rng = makeRng(SEED + N)
  const surname = surnameMaker(rng)

  // --- node types with exact proportions, shuffled
  let types = []
  for (const [t, w] of NODE_TYPES) for (let i = 0; i < Math.round(N * w); i++) types.push(t)
  types = rng.shuffle(types.slice(0, N))
  while (types.length < N) types.push('concept')

  // --- clusters
  const C = Math.max(1, Math.round(N / 100))
  const clusters = Array.from({ length: C }, () => [])
  const clusterOf = new Int32Array(N)

  // real thinkers take the first thinker slots and sit at the head (hub position) of distinct clusters
  const thinkerIdx = []
  for (let i = 0; i < N; i++) if (types[i] === 'thinker') thinkerIdx.push(i)
  const realAt = new Map()
  REAL_THINKERS.forEach((r, k) => realAt.set(thinkerIdx[k], r))
  let k = 0
  for (const idx of realAt.keys()) {
    const c = Math.floor((k++ * C) / REAL_THINKERS.length) % C
    clusterOf[idx] = c
    clusters[c].push(idx)
  }
  for (let i = 0; i < N; i++) {
    if (realAt.has(i)) continue
    const c = rng.int(C)
    clusterOf[i] = c
    clusters[c].push(i)
  }

  // --- labels, years, summaries
  const samplers = {}
  for (const lang of Object.keys(LANGS)) {
    // rank order of the families is shuffled per language so frequency is not tied to list order
    const order = rng.shuffle(LANGS[lang].families.map((_, i) => i))
    const z = zipfSampler(order.length, 0.9, rng.rand)
    samplers[lang] = () => order[z()]
  }
  const surnames = Array.from({ length: Math.max(200, Math.round(N / 12)) }, surname)
  const nodes = []
  for (let i = 0; i < N; i++) {
    const type = types[i]
    const c = clusterOf[i]
    const base = Math.round(-600 + (c / C) * 2580)
    let year = base + rng.int(81) - 40
    let label
    if (realAt.has(i)) {
      ;[label, year] = realAt.get(i)
    } else if (type === 'thinker') {
      label = `${rng.pick(GIVEN_NAMES)} ${rng.pick(surnames)}`
    } else if (type === 'concept') {
      const x = rng.rand()
      if (x < 0.5) label = `${rng.pick(LABEL_ADJ)} ${rng.pick(LABEL_NOUN)}`
      else if (x < 0.75) label = `${rng.pick(LABEL_ADJ)} ${rng.pick(LABEL_NOUN)} of ${rng.pick(LABEL_NOUN)}`
      else label = `${rng.pick(surnames)}'s ${rng.pick(LABEL_NOUN)}`
    } else if (type === 'work') {
      const a = rng.pick(LABEL_ADJ)
      const n1 = rng.pick(LABEL_NOUN)
      const n2 = rng.pick(LABEL_NOUN)
      label = rng.pick([
        `Critique of ${a} ${n1}`, `Treatise on ${n1}`, `Essay concerning ${a} ${n1}`, `On ${n1} and ${n2}`,
        `Dialogues on ${n1}`, `The ${n1} of ${n2}`, `${n1} and ${n2}`, `Meditations on ${a} ${n1}`,
        `Prolegomena to ${a} ${n1}`, `Letters on ${n1}`,
      ])
    } else {
      label = rng.pick([
        `${rng.pick(surnames)}ian School`, `School of ${rng.pick(CITIES)}`, `${rng.pick(CITIES)} Circle`,
        `Neo-${rng.pick(surnames)}ianism`, `${rng.pick(LABEL_ADJ)} ${rng.pick(LABEL_NOUN)} Movement`,
      ])
    }
    nodes.push({
      id: `${slug(label)}-${i}`,
      type,
      label,
      year,
      summary_en: makeSummary(rng, 'en', samplers.en),
      summary_es: makeSummary(rng, 'es', samplers.es),
      summary_fr: makeSummary(rng, 'fr', samplers.fr),
    })
  }

  // --- edges: directed, typed, 85 % inside a cluster, skewed towards the head of each cluster
  const seen = new Set()
  const edges = []
  while (edges.length < E) {
    const c = rng.int(C)
    const a = clusters[c][rng.skewed(clusters[c].length, 1.6)]
    const c2 = rng.chance(0.85) ? c : rng.int(C)
    const b = clusters[c2][rng.skewed(clusters[c2].length, 2.2)]
    if (a === b) continue
    const type = weighted(rng, EDGE_TYPES)
    const key = a * N * 16 + b * 16 + EDGE_TYPES.findIndex((t) => t[0] === type)
    if (seen.has(key)) continue
    seen.add(key)
    edges.push({ src: nodes[a].id, dst: nodes[b].id, type })
  }

  // --- adjacency for the reference answers (plain JS, independent of any candidate)
  const index = new Map(nodes.map((n, i) => [n.id, i]))
  const adj = Array.from({ length: N }, () => [])
  for (const e of edges) {
    const a = index.get(e.src)
    const b = index.get(e.dst)
    adj[a].push(b)
    adj[b].push(a)
  }
  const degree = adj.map((l) => l.length)
  const bfsLen = (a, b, maxDepth) => {
    if (a === b) return 0
    const dist = new Map([[a, 0]])
    let frontier = [a]
    for (let d = 1; d <= maxDepth; d++) {
      const next = []
      for (const u of frontier)
        for (const v of adj[u]) {
          if (dist.has(v)) continue
          if (v === b) return d
          dist.set(v, d)
          next.push(v)
        }
      frontier = next
      if (!frontier.length) break
    }
    return -1
  }
  const twoHop = (a) => {
    const d = new Map([[a, 0]])
    for (const v of adj[a]) if (!d.has(v)) d.set(v, 1)
    for (const v of adj[a]) for (const w of adj[v]) if (!d.has(w)) d.set(w, 2)
    return d.size - 1
  }

  // --- query parameters, fixed seed, shared by every candidate
  const prng = makeRng(SEED * 7 + N)
  const WARM = 30
  const RUNS = 250
  const total = WARM + RUNS
  const split = (arr) => ({ warm: arr.slice(0, WARM), runs: arr.slice(WARM) })
  const hopIds = Array.from({ length: total }, () => prng.int(N))
  const pairIdx = Array.from({ length: total }, () => {
    let a = prng.int(N)
    let b = prng.int(N)
    while (b === a) b = prng.int(N)
    return [a, b]
  })
  const search = {}
  for (const lang of Object.keys(LANGS)) {
    const fams = LANGS[lang].families
    search[lang] = split(
      Array.from({ length: total }, () => {
        const f1 = prng.pick(fams)
        if (prng.chance(0.7)) return prng.pick(f1)
        let f2 = prng.pick(fams)
        while (f2 === f1) f2 = prng.pick(fams)
        return `${prng.pick(f1)} ${prng.pick(f2)}`
      }),
    )
  }
  const prefix = Array.from({ length: total }, () => {
    for (;;) {
      const n = nodes[prng.int(N)]
      const toks = tokenize(normalize(n.label)).filter((t) => t.length >= 3 && !['the', 'and', 'for'].includes(t))
      if (!toks.length) continue
      const t = prng.pick(toks)
      const len = Math.min(t.length, 3 + prng.int(3))
      return { q: t.slice(0, len), id: n.id }
    }
  })
  const realNodes = [...realAt.keys()].map((i) => nodes[i])
  const alphabet = 'abcdefghijklmnopqrstuvwxyz'
  // a typo target must identify one node: only label tokens of 5+ letters that occur in exactly one label
  const tokenFreq = new Map()
  for (const n of nodes) for (const t of new Set(tokenize(n.label))) tokenFreq.set(t, (tokenFreq.get(t) || 0) + 1)
  const typo = Array.from({ length: total }, () => {
    for (;;) {
      const n = prng.pick(realNodes)
      const toks = tokenize(n.label).filter((t) => t.length >= 5 && tokenFreq.get(t) === 1)
      if (!toks.length) continue
      const t = prng.pick(toks)
      const pos = prng.int(t.length)
      const op = prng.pick(['delete', 'substitute', 'insert'])
      let q
      if (op === 'delete') q = t.slice(0, pos) + t.slice(pos + 1)
      else if (op === 'substitute') {
        let ch = prng.pick([...alphabet])
        while (ch === normalize(t[pos])) ch = prng.pick([...alphabet])
        q = t.slice(0, pos) + ch + t.slice(pos + 1)
      } else q = t.slice(0, pos) + prng.pick([...alphabet]) + t.slice(pos)
      if (q === t) continue
      return { q, id: n.id, token: t, op, pos }
    }
  })
  const params = {
    size: sizeName,
    nodes: N,
    edges: E,
    warm: WARM,
    runs: RUNS,
    coldStartNode: nodes[hopIds[0]].id,
    hop: split(hopIds.map((i) => nodes[i].id)),
    pairs: split(pairIdx.map(([a, b]) => [nodes[a].id, nodes[b].id])),
    search,
    prefix: split(prefix),
    typo: split(typo),
    realIds: realNodes.map((n) => n.id),
  }
  const expected = {
    hop1: hopIds.slice(WARM).map((i) => degree[i]), // number of incident edges (both directions)
    hop2: hopIds.slice(WARM).map((i) => twoHop(i)), // distinct nodes within two hops, excluding the start
    pathLen: pairIdx.slice(WARM).map(([a, b]) => bfsLen(a, b, 6)), // -1 = no path within 6 hops
  }
  const sorted = degree.slice().sort((x, y) => x - y)
  const stats = {
    nodes: N,
    edges: E,
    clusters: C,
    degree: {
      mean: +((2 * E) / N).toFixed(2),
      median: sorted[N >> 1],
      p95: sorted[Math.floor(N * 0.95)],
      max: sorted[N - 1],
      isolated: sorted.filter((d) => d === 0).length,
    },
    pathLen: {
      found: expected.pathLen.filter((l) => l > 0).length,
      notFoundWithin6: expected.pathLen.filter((l) => l < 0).length,
      histogram: expected.pathLen.reduce((h, l) => ((h[l] = (h[l] || 0) + 1), h), {}),
    },
    summaryWords: {
      en: +(nodes.reduce((s, n) => s + n.summary_en.split(' ').length, 0) / N).toFixed(1),
      es: +(nodes.reduce((s, n) => s + n.summary_es.split(' ').length, 0) / N).toFixed(1),
      fr: +(nodes.reduce((s, n) => s + n.summary_fr.split(' ').length, 0) / N).toFixed(1),
    },
  }

  // --- write
  const dir = path.join(ROOT, 'data', sizeName)
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, 'graph.json'), JSON.stringify({ nodes, edges }))
  // topology only (no summaries): what an in-memory traversal layer needs
  writeFileSync(
    path.join(dir, 'topology.json'),
    JSON.stringify({ nodes: nodes.map(({ id, type, label, year }) => ({ id, type, label, year })), edges }),
  )
  const csv = (v) => (typeof v === 'number' ? String(v) : `"${String(v).replaceAll('"', '""')}"`)
  const nodeCols = ['id', 'type', 'label', 'year', 'summary_en', 'summary_es', 'summary_fr']
  writeFileSync(
    path.join(dir, 'nodes.csv'),
    nodeCols.join(',') + '\n' + nodes.map((n) => nodeCols.map((c) => csv(n[c])).join(',')).join('\n') + '\n',
  )
  writeFileSync(
    path.join(dir, 'edges.csv'),
    'src,dst,type\n' + edges.map((e) => `${csv(e.src)},${csv(e.dst)},${csv(e.type)}`).join('\n') + '\n',
  )
  writeFileSync(path.join(dir, 'params.json'), JSON.stringify(params))
  writeFileSync(path.join(dir, 'expected.json'), JSON.stringify(expected))
  writeFileSync(path.join(dir, 'stats.json'), JSON.stringify(stats, null, 2))
  console.log(sizeName, JSON.stringify(stats))
}

const arg = process.argv[2] || 'all'
for (const s of arg === 'all' ? Object.keys(SIZES) : [arg]) generate(s)
