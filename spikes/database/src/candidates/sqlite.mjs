// Candidate 3 (baseline): node:sqlite, built into Node 22. FTS5 + recursive CTEs. One file on disk, WAL mode.
import { DatabaseSync } from 'node:sqlite'
import { rmSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { dataDir, dbDir, MAX_DEPTH } from '../lib/config.mjs'
import { bidirectionalBfs, levenshtein } from '../lib/bench.mjs'
import { normalize, tokenize } from '../lib/words.mjs'

export const name = 'sqlite'
const file = (size) => path.join(dbDir(name, size), 'graph.sqlite')

export const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
CREATE TABLE nodes (
  rowid      INTEGER PRIMARY KEY,
  id         TEXT NOT NULL UNIQUE,
  type       TEXT NOT NULL,
  label      TEXT NOT NULL,
  year       INTEGER,
  summary_en TEXT NOT NULL,
  summary_es TEXT NOT NULL,
  summary_fr TEXT NOT NULL,
  label_norm TEXT NOT NULL            -- lower case, accents stripped in JS (also maps ø, ł, ß)
);
CREATE TABLE edges (
  src TEXT NOT NULL, dst TEXT NOT NULL, type TEXT NOT NULL,
  PRIMARY KEY (src, dst, type)
) WITHOUT ROWID;
CREATE INDEX edges_dst ON edges (dst, src, type);
-- undirected adjacency projection used by the traversals (both directions, de-duplicated)
CREATE TABLE adj (src TEXT NOT NULL, dst TEXT NOT NULL, PRIMARY KEY (src, dst)) WITHOUT ROWID;

-- FTS5 ships one stemmer: porter (English). Spanish and French get accent folding only.
CREATE VIRTUAL TABLE fts_en USING fts5(label, summary_en, content='nodes', content_rowid='rowid', tokenize='porter unicode61 remove_diacritics 2');
CREATE VIRTUAL TABLE fts_es USING fts5(label, summary_es, content='nodes', content_rowid='rowid', tokenize='unicode61 remove_diacritics 2');
CREATE VIRTUAL TABLE fts_fr USING fts5(label, summary_fr, content='nodes', content_rowid='rowid', tokenize='unicode61 remove_diacritics 2');
CREATE VIRTUAL TABLE fts_label USING fts5(label_norm, content='nodes', content_rowid='rowid', tokenize='unicode61', prefix='3 4 5');
-- label tokens for typo-tolerant lookup; the trigram index is over the distinct tokens
CREATE TABLE label_tokens (token TEXT NOT NULL, id TEXT NOT NULL, PRIMARY KEY (token, id)) WITHOUT ROWID;
-- padded = '^' || token || '$': the FTS5 trigram tokenizer does not pad, so word boundaries are marked explicitly
CREATE TABLE tokens (rowid INTEGER PRIMARY KEY, token TEXT NOT NULL UNIQUE, padded TEXT NOT NULL);
CREATE VIRTUAL TABLE fts_trgm USING fts5(padded, content='tokens', content_rowid='rowid', tokenize='trigram');
`
// For comparison only, built after the timed seed and not counted in its time or size:
// the English stemmer misapplied to Spanish and French.
export const EXTRA_SCHEMA = `
CREATE VIRTUAL TABLE fts_es_porter USING fts5(label, summary_es, content='nodes', content_rowid='rowid', tokenize='porter unicode61 remove_diacritics 2');
CREATE VIRTUAL TABLE fts_fr_porter USING fts5(label, summary_fr, content='nodes', content_rowid='rowid', tokenize='porter unicode61 remove_diacritics 2');
`
const FTS_TABLES = ['fts_en', 'fts_es', 'fts_fr', 'fts_label', 'fts_trgm']
const EXTRA_TABLES = ['fts_es_porter', 'fts_fr_porter']

export const SQL = {
  oneHop: `
SELECT e.type, 'out' AS dir, n.id, n.label FROM edges e JOIN nodes n ON n.id = e.dst WHERE e.src = ?1
UNION ALL
SELECT e.type, 'in' AS dir, n.id, n.label FROM edges e JOIN nodes n ON n.id = e.src WHERE e.dst = ?1`,
  twoHop: `
WITH h1 AS (SELECT dst AS id FROM adj WHERE src = ?1),
     h2 AS (SELECT DISTINCT a.dst AS id FROM adj a JOIN h1 ON a.src = h1.id),
     reach AS (SELECT id, 1 AS d FROM h1 UNION ALL SELECT id, 2 FROM h2)
SELECT n.id, n.label, n.type, min(r.d) AS dist
FROM reach r JOIN nodes n ON n.id = r.id
WHERE r.id <> ?1
GROUP BY n.id`,
  // Form A: one statement. UNION de-duplicates (node, depth), which bounds the search to 7 rows per node;
  // the second recursive CTE walks back from the target, depth-first, along strictly decreasing distances.
  pathCte: `
WITH RECURSIVE
  bfs(node, depth) AS (
    SELECT ?1, 0
    UNION
    SELECT a.dst, bfs.depth + 1 FROM bfs JOIN adj a ON a.src = bfs.node WHERE bfs.depth < ${MAX_DEPTH}
  ),
  dist(node, d) AS MATERIALIZED (SELECT node, min(depth) FROM bfs GROUP BY node),
  back(node, d, path) AS (
    SELECT node, d, node FROM dist WHERE node = ?2
    UNION ALL
    SELECT p.node, p.d, p.node || char(31) || back.path
    FROM back JOIN adj a ON a.src = back.node JOIN dist p ON p.node = a.dst AND p.d = back.d - 1
    ORDER BY 2 ASC
  )
SELECT path FROM back WHERE d = 0 LIMIT 1`,
  // Form B: one statement per level of a bidirectional search that is driven from Node.
  frontier: `SELECT src, dst FROM adj WHERE src IN (SELECT value FROM json_each(?1))`,
  search: (t) => `
SELECT n.id, n.label FROM ${t} JOIN nodes n ON n.rowid = ${t}.rowid
WHERE ${t} MATCH ?1 ORDER BY ${t}.rank LIMIT 20`,
  searchAll: (t) => `SELECT n.id FROM ${t} JOIN nodes n ON n.rowid = ${t}.rowid WHERE ${t} MATCH ?1`,
  prefix: `
SELECT n.id, n.label FROM fts_label JOIN nodes n ON n.rowid = fts_label.rowid
WHERE fts_label MATCH ?1 ORDER BY n.label, n.id LIMIT 10`,
  prefixAll: `SELECT n.id FROM fts_label JOIN nodes n ON n.rowid = fts_label.rowid WHERE fts_label MATCH ?1`,
  // typo tolerance: FTS5 has no fuzzy operator. A trigram index over the distinct label tokens proposes
  // candidates (OR of the query's trigrams); Node keeps the tokens within one edit; a second statement
  // fetches the nodes that carry those tokens.
  typoCandidates: `SELECT t.token FROM fts_trgm JOIN tokens t ON t.rowid = fts_trgm.rowid WHERE fts_trgm MATCH ?1`,
  typoNodes: `
SELECT n.id, n.label FROM label_tokens lt JOIN nodes n ON n.id = lt.id
WHERE lt.token IN (SELECT value FROM json_each(?1))
ORDER BY n.label, n.id LIMIT 5`,
}

const quoteTerms = (q) => tokenize(q).map((t) => `"${t}"`).join(' ')
const trigrams = (s) => {
  const out = new Set()
  for (let i = 0; i + 3 <= s.length; i++) out.add(s.slice(i, i + 3))
  return [...out]
}

export async function seed(size) {
  const dir = dbDir(name, size)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const steps = {}
  const step = (label, fn) => {
    const t = performance.now()
    const r = fn()
    steps[label + '_ms'] = +(performance.now() - t).toFixed(1)
    return r
  }
  const t0 = performance.now()
  const graph = step('read_json', () => JSON.parse(readFileSync(path.join(dataDir(size), 'graph.json'), 'utf8')))
  const db = step('open', () => new DatabaseSync(file(size)))
  step('schema', () => db.exec(SCHEMA))
  step('insert', () => {
    db.exec('BEGIN')
    const insN = db.prepare(
      'INSERT INTO nodes (id, type, label, year, summary_en, summary_es, summary_fr, label_norm) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
    for (const n of graph.nodes) insN.run(n.id, n.type, n.label, n.year, n.summary_en, n.summary_es, n.summary_fr, normalize(n.label))
    const insE = db.prepare('INSERT INTO edges (src, dst, type) VALUES (?, ?, ?)')
    const insA = db.prepare('INSERT OR IGNORE INTO adj (src, dst) VALUES (?, ?)')
    for (const e of graph.edges) {
      insE.run(e.src, e.dst, e.type)
      insA.run(e.src, e.dst)
      insA.run(e.dst, e.src)
    }
    const insT = db.prepare(`INSERT OR IGNORE INTO tokens (token, padded) VALUES (?1, '^' || ?1 || '$')`)
    const insLT = db.prepare('INSERT OR IGNORE INTO label_tokens (token, id) VALUES (?, ?)')
    for (const n of graph.nodes)
      for (const t of new Set(tokenize(normalize(n.label)))) {
        if (t.length < 2) continue
        insT.run(t)
        insLT.run(t, n.id)
      }
    db.exec('COMMIT')
  })
  step('fts_rebuild', () => {
    for (const t of FTS_TABLES) db.exec(`INSERT INTO ${t}(${t}) VALUES('rebuild')`)
  })
  step('analyze_checkpoint', () => {
    db.exec('ANALYZE; PRAGMA wal_checkpoint(TRUNCATE);')
  })
  const total_ms = +(performance.now() - t0).toFixed(1)
  const disk_bytes = statSync(file(size)).size
  // not part of the measured seed
  db.exec(EXTRA_SCHEMA)
  for (const t of EXTRA_TABLES) db.exec(`INSERT INTO ${t}(${t}) VALUES('rebuild')`)
  db.exec('PRAGMA wal_checkpoint(TRUNCATE);')
  db.close()
  return { steps, total_ms, path: dir, disk_bytes_measured_before_extras: disk_bytes }
}

export async function open(size, { readOnly = false } = {}) {
  const db = new DatabaseSync(file(size), { readOnly })
  const st = {
    oneHop: db.prepare(SQL.oneHop),
    twoHop: db.prepare(SQL.twoHop),
    pathCte: db.prepare(SQL.pathCte),
    frontier: db.prepare(SQL.frontier),
    prefix: db.prepare(SQL.prefix),
    prefixAll: db.prepare(SQL.prefixAll),
    typoCandidates: db.prepare(SQL.typoCandidates),
    typoNodes: db.prepare(SQL.typoNodes),
  }
  st.frontier.setReturnArrays?.(true)
  const search = {}
  const searchAll = {}
  for (const t of ['fts_en', 'fts_es', 'fts_fr', ...EXTRA_TABLES]) {
    search[t] = db.prepare(SQL.search(t))
    searchAll[t] = db.prepare(SQL.searchAll(t))
  }
  const stemmingWith = async (suffix, { graph }) => {
    // recall of the same singular/plural test with the English porter stemmer applied to es and fr
    const { LANGS } = await import('../lib/words.mjs')
    const res = {}
    for (const lang of ['es', 'fr']) {
      const tokens = graph.nodes.map((n) => new Set(tokenize(n.label + ' ' + n['summary_' + lang])))
      const idx = new Map(graph.nodes.map((n, i) => [n.id, i]))
      res[lang] = {}
      for (const [kind, pairs] of Object.entries(LANGS[lang].tests)) {
        let full = 0
        let sum = 0
        for (const [query, variant] of pairs) {
          const target = new Set()
          tokens.forEach((s, i) => s.has(variant) && !s.has(query) && target.add(i))
          const got = searchAll[`fts_${lang}${suffix}`].all(quoteTerms(query))
          const hit = got.filter((r) => target.has(idx.get(r.id))).length
          const recall = target.size ? hit / target.size : 0
          sum += recall
          if (recall === 1) full++
        }
        res[lang][kind] = { pairs: pairs.length, pairs_fully_found: full, mean_recall: +(sum / pairs.length).toFixed(3) }
      }
    }
    return res
  }
  return {
    db,
    version: 'SQLite ' + db.prepare('select sqlite_version() v').get().v + ' (node:sqlite)',
    oneHop: (id) => st.oneHop.all(id),
    twoHop: (id) => st.twoHop.all(id),
    shortestPath: {
      'recursive CTE (one statement)': (a, b) => {
        const r = st.pathCte.get(a, b)
        return r ? r.path.split('\u001f') : null
      },
      'bidirectional BFS driven from Node (one statement per level)': (a, b) =>
        bidirectionalBfs(a, b, MAX_DEPTH, (frontier) => {
          const rows = st.frontier.all(JSON.stringify(frontier))
          return rows.length && !Array.isArray(rows[0]) ? rows.map((r) => [r.src, r.dst]) : rows
        }),
    },
    search: (lang, q) => search['fts_' + lang].all(quoteTerms(q)).map((r) => r.id),
    searchAll: (lang, q) => searchAll['fts_' + lang].all(quoteTerms(q)).map((r) => r.id),
    prefix: (q) => st.prefix.all(`"${normalize(q)}"*`).map((r) => r.id),
    prefixAll: (q) => st.prefixAll.all(`"${normalize(q)}"*`).map((r) => r.id),
    typo: (q) => {
      const s = normalize(q)
      const near = st.typoCandidates
        .all(trigrams(`^${s}$`).map((t) => `"${t}"`).join(' OR '))
        .map((r) => r.token)
        .filter((t) => Math.abs(t.length - s.length) <= 1 && levenshtein(t, s) <= 1)
      if (!near.length) return []
      return st.typoNodes.all(JSON.stringify(near)).map((r) => r.id)
    },
    extraChecks: async (ctx) => ({ stemming_with_english_porter_on_es_fr: await stemmingWith('_porter', ctx) }),
    close: () => db.close(),
  }
}

// Cold start path: open the existing file and answer one query.
export async function coldOneHop(size, id) {
  const db = new DatabaseSync(file(size))
  const rows = db.prepare(SQL.oneHop).all(id)
  return { rows, close: () => db.close() }
}
