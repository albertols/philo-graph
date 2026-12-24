// Candidate 2: LadybugDB (embedded property graph, Cypher). Shared by the pinned package lbug@0.14.3 and by the
// renamed, currently maintained package @ladybugdb/core@0.24.0.
import { rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { ROOT, dataDir, dbDir, MAX_DEPTH } from '../lib/config.mjs'
import { normalize, tokenize } from '../lib/words.mjs'

const STEMMER = { en: 'english', es: 'spanish', fr: 'french' }
const num = (v) => (typeof v === 'bigint' ? Number(v) : v)

export const CYPHER = {
  schema: [
    `CREATE NODE TABLE Node(id STRING PRIMARY KEY, type STRING, label STRING, year INT64, summary_en STRING, summary_es STRING, summary_fr STRING, label_norm STRING)`,
    `CREATE REL TABLE Edge(FROM Node TO Node, type STRING)`,
    // label tokens as their own node table: prefix search and one-edit typo search without any extension
    `CREATE NODE TABLE Token(token STRING PRIMARY KEY)`,
    `CREATE REL TABLE HasToken(FROM Node TO Token)`,
  ],
  oneHop: `
MATCH (a:Node {id: $id})-[e:Edge]->(b:Node) RETURN e.type AS type, 'out' AS dir, b.id AS id, b.label AS label
UNION ALL
MATCH (a:Node {id: $id})<-[e:Edge]-(b:Node) RETURN e.type AS type, 'in' AS dir, b.id AS id, b.label AS label`,
  twoHop: `
MATCH (a:Node {id: $id})-[e:Edge*1..2]-(b:Node)
WHERE b.id <> $id
RETURN b.id AS id, b.label AS label, b.type AS type, min(length(e)) AS dist`,
  shortest: `
MATCH p = (a:Node {id: $a})-[e:Edge* SHORTEST 1..${MAX_DEPTH}]-(b:Node {id: $b})
RETURN properties(nodes(p), 'id') AS ids
LIMIT 1`,
  allShortest: `
MATCH p = (a:Node {id: $a})-[e:Edge* ALL SHORTEST 1..${MAX_DEPTH}]-(b:Node {id: $b})
RETURN count(*) AS paths`,
  search: (lang) => `
CALL QUERY_FTS_INDEX('Node', 'fts_${lang}', $q, conjunctive := true, TOP := 20)
RETURN node.id AS id, node.label AS label, score
ORDER BY score DESC, id`,
  searchAll: (lang) => `CALL QUERY_FTS_INDEX('Node', 'fts_${lang}', $q, conjunctive := true) RETURN node.id AS id`,
  prefix: `
MATCH (t:Token) WHERE t.token STARTS WITH $q
MATCH (n:Node)-[:HasToken]->(t)
RETURN DISTINCT n.label AS label, n.id AS id
ORDER BY label, id
LIMIT 10`,
  prefixAll: `
MATCH (t:Token) WHERE t.token STARTS WITH $q
MATCH (n:Node)-[:HasToken]->(t)
RETURN DISTINCT n.id AS id`,
  prefixFts: `
CALL QUERY_FTS_INDEX('Node', 'fts_label', $q)
RETURN node.label AS label, node.id AS id
ORDER BY label, id
LIMIT 10`,
  typo: `
MATCH (t:Token)
WHERE size(t.token) >= size($q) - 1 AND size(t.token) <= size($q) + 1 AND levenshtein(t.token, $q) <= 1
MATCH (n:Node)-[:HasToken]->(t)
RETURN n.id AS id, n.label AS label, levenshtein(t.token, $q) AS d
ORDER BY d, label
LIMIT 5`,
}

export function make({ moduleName, name }) {
  const file = (size) => path.join(dbDir(name, size), 'graph.lbug')
  // extensions are downloaded into <home>/.lbdb/extension/...; kept inside this spike instead of the user's home
  const home = path.join(ROOT, 'db', `${name}-home`)

  async function connect(size, { readOnly = false, threads } = {}) {
    const lbug = (await import(moduleName)).default
    const db = new lbug.Database(file(size), undefined, undefined, readOnly)
    const conn = threads ? new lbug.Connection(db, threads) : new lbug.Connection(db)
    const all = async (cypher, params) => {
      let r
      if (params) {
        const ps = await conn.prepare(cypher)
        r = await conn.execute(ps, params)
      } else r = await conn.query(cypher)
      if (Array.isArray(r)) r = r[r.length - 1]
      const rows = await r.getAll()
      r.close()
      return rows
    }
    return { lbug, db, conn, all }
  }

  // LOAD is needed in every session. INSTALL (a network download) is only attempted while seeding.
  async function loadFts(all, { install = false } = {}) {
    mkdirSync(home, { recursive: true })
    await all(`CALL home_directory='${home}'`)
    try {
      await all('LOAD fts')
      return { loaded: true, downloaded: false }
    } catch (first) {
      if (!install) return { loaded: false, error: first.message.split('\n')[0] }
      try {
        const t = performance.now()
        const r = await all('INSTALL fts')
        const install_ms = +(performance.now() - t).toFixed(1)
        await all('LOAD fts')
        return { loaded: true, downloaded: true, install_ms, message: r[0]?.result }
      } catch (e) {
        return { loaded: false, error: e.message.split('\n')[0] }
      }
    }
  }

  async function seed(size) {
    const dir = dbDir(name, size)
    rmSync(dir, { recursive: true, force: true })
    mkdirSync(dir, { recursive: true })
    const steps = {}
    const step = async (label, fn) => {
      const t = performance.now()
      const r = await fn()
      steps[label + '_ms'] = +(performance.now() - t).toFixed(1)
      return r
    }
    const t0 = performance.now()
    // CSV files for COPY: the node file gets a normalised label, plus the label-token tables
    const tmp = path.join(dir, 'csv')
    mkdirSync(tmp)
    await step('read_json_write_csv', () => {
      const graph = JSON.parse(readFileSync(path.join(dataDir(size), 'graph.json'), 'utf8'))
      const q = (v) => (typeof v === 'number' ? String(v) : `"${String(v).replaceAll('"', '""')}"`)
      const cols = ['id', 'type', 'label', 'year', 'summary_en', 'summary_es', 'summary_fr']
      const tokens = new Set()
      const has = []
      const lines = graph.nodes.map((n) => {
        const norm = normalize(n.label)
        for (const t of new Set(tokenize(norm))) {
          if (t.length < 2) continue
          tokens.add(t)
          has.push(`${q(n.id)},${q(t)}`)
        }
        return cols.map((c) => q(n[c])).join(',') + ',' + q(norm)
      })
      writeFileSync(path.join(tmp, 'nodes.csv'), cols.join(',') + ',label_norm\n' + lines.join('\n') + '\n')
      writeFileSync(path.join(tmp, 'tokens.csv'), 'token\n' + [...tokens].map(q).join('\n') + '\n')
      writeFileSync(path.join(tmp, 'has_token.csv'), 'from,to\n' + has.join('\n') + '\n')
    })
    const { db, all } = await step('open', () => connect(size))
    await step('schema', async () => {
      for (const s of CYPHER.schema) await all(s)
    })
    await step('copy_nodes', () => all(`COPY Node FROM '${path.join(tmp, 'nodes.csv')}' (HEADER=true)`))
    await step('copy_edges', () => all(`COPY Edge FROM '${path.join(dataDir(size), 'edges.csv')}' (HEADER=true)`))
    await step('copy_tokens', async () => {
      await all(`COPY Token FROM '${path.join(tmp, 'tokens.csv')}' (HEADER=true)`)
      await all(`COPY HasToken FROM '${path.join(tmp, 'has_token.csv')}' (HEADER=true)`)
    })
    const fts = await step('fts_extension_install_load', () => loadFts(all, { install: true }))
    if (fts.loaded) {
      await step('fts_indexes', async () => {
        for (const [lang, stemmer] of Object.entries(STEMMER)) {
          await all(`CALL CREATE_FTS_INDEX('Node', 'fts_${lang}', ['label', 'summary_${lang}'], stemmer := '${stemmer}')`)
        }
        await all(`CALL CREATE_FTS_INDEX('Node', 'fts_label', ['label_norm'], stemmer := 'none')`)
      })
    }
    await step('checkpoint_close', async () => {
      await all('CHECKPOINT')
      await db.close()
    })
    rmSync(tmp, { recursive: true, force: true })
    return { steps, fts, total_ms: +(performance.now() - t0).toFixed(1), path: dir }
  }

  async function open(size, opts = {}) {
    const { lbug, db, conn, all } = await connect(size, opts)
    const fts = opts.skipFts ? { loaded: false, error: 'skipped' } : await loadFts(all)
    const prep = async (cypher) => {
      const ps = await conn.prepare(cypher)
      if (!ps.isSuccess()) throw new Error(ps.getErrorMessage())
      return async (params) => {
        let r = await conn.execute(ps, params)
        if (Array.isArray(r)) r = r[r.length - 1]
        const rows = await r.getAll()
        r.close()
        return rows
      }
    }
    const oneHop = await prep(CYPHER.oneHop)
    const twoHop = await prep(CYPHER.twoHop)
    const shortest = await prep(CYPHER.shortest)
    const allShortest = await prep(CYPHER.allShortest)
    const prefix = await prep(CYPHER.prefix)
    const prefixAll = await prep(CYPHER.prefixAll)
    const typo = await prep(CYPHER.typo)
    const api = {
      db,
      conn,
      all,
      version: `LadybugDB ${lbug.VERSION} (${moduleName}), storage version ${num(lbug.STORAGE_VERSION)}`,
      notes: { fts_extension: fts },
      oneHop: (id) => oneHop({ id }),
      twoHop: (id) => twoHop({ id }),
      shortestPath: {
        'Cypher SHORTEST 1..6 (undirected)': async (a, b) => {
          const r = await shortest({ a, b })
          return r.length ? r[0].ids : null
        },
      },
      allShortestPaths: async (a, b) => num((await allShortest({ a, b }))[0].paths),
      prefix: async (q) => (await prefix({ q })).map((r) => r.id),
      prefixAll: async (q) => (await prefixAll({ q })).map((r) => r.id),
      typo: async (q) => (await typo({ q: normalize(q) })).map((r) => r.id),
      unavailable: {},
      close: () => db.close(),
    }
    if (fts.loaded) {
      const search = {}
      const searchAll = {}
      for (const lang of Object.keys(STEMMER)) {
        search[lang] = await prep(CYPHER.search(lang))
        searchAll[lang] = await prep(CYPHER.searchAll(lang))
      }
      const prefixFts = await prep(CYPHER.prefixFts)
      api.search = async (lang, q) => (await search[lang]({ q })).map((r) => r.id)
      api.searchAll = async (lang, q) => (await searchAll[lang]({ q })).map((r) => r.id)
      api.extraChecks = async ({ params }) => {
        // the FTS index also accepts a trailing wildcard; timed here as an alternative prefix search
        const { measure } = await import('../lib/bench.mjs')
        const m = await measure(params.prefix.warm, params.prefix.runs, async (p) => (await prefixFts({ q: p.q + '*' })).map((r) => r.id))
        return { prefix_via_fts_wildcard: { n: m.n, median_ms: m.median_ms, p95_ms: m.p95_ms, queries_with_results: m.results.filter((r) => r.length).length } }
      }
    } else {
      api.unavailable.search = `FTS extension not available: ${fts.error}`
    }
    return api
  }

  // Cold start path: open the existing file, load the FTS extension if it is installed, answer one query.
  async function coldOneHop(size, id) {
    const { db, all } = await connect(size)
    const fts = await loadFts(all)
    const rows = await all(CYPHER.oneHop, { id })
    return { rows, fts: fts.loaded, close: () => db.close() }
  }

  return { name, seed, open, home, coldOneHop, connect, loadFts }
}
