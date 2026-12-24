// Candidate 1: PGlite 0.6.4 (PostgreSQL 19 compiled to WASM), on-disk data directory.
import { openAsBlob, rmSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { unaccent } from '@electric-sql/pglite/contrib/unaccent'
import { fuzzystrmatch } from '@electric-sql/pglite/contrib/fuzzystrmatch'
import { dataDir, dbDir, MAX_DEPTH } from '../lib/config.mjs'
import { bidirectionalBfs } from '../lib/bench.mjs'

export const name = 'pglite'
export const extensions = { pg_trgm, unaccent, fuzzystrmatch }
const CFG = { en: 'en_u', es: 'es_u', fr: 'fr_u' }
const STEM = { en: 'english_stem', es: 'spanish_stem', fr: 'french_stem' }
const TOKENS = 'asciiword, asciihword, hword_asciipart, word, hword, hword_part'

export const SCHEMA = `
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS fuzzystrmatch;

-- unaccent() is only STABLE; this wrapper pins the dictionary so it can be used in generated columns
CREATE FUNCTION f_unaccent(text) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent', $1) $$;

-- accent-insensitive stemming configurations: unaccent runs first, then the Snowball stemmer
${Object.entries(CFG)
  .map(
    ([lang, cfg]) => `CREATE TEXT SEARCH CONFIGURATION ${cfg} (COPY = ${STEM[lang].replace('_stem', '')});
ALTER TEXT SEARCH CONFIGURATION ${cfg} ALTER MAPPING FOR ${TOKENS} WITH unaccent, ${STEM[lang]};`,
  )
  .join('\n')}
CREATE TEXT SEARCH CONFIGURATION simple_u (COPY = simple);
ALTER TEXT SEARCH CONFIGURATION simple_u ALTER MAPPING FOR ${TOKENS} WITH unaccent, simple;

CREATE TABLE nodes (
  id         text PRIMARY KEY,
  type       text NOT NULL,
  label      text NOT NULL,
  year       int,
  summary_en text NOT NULL,
  summary_es text NOT NULL,
  summary_fr text NOT NULL,
  label_norm text GENERATED ALWAYS AS (lower(f_unaccent(label))) STORED,
  label_tsv  tsvector GENERATED ALWAYS AS (to_tsvector('simple_u', label)) STORED
);
CREATE TABLE edges (
  src  text NOT NULL,
  dst  text NOT NULL,
  type text NOT NULL
);
-- One narrow search table per language. Keeping the tsvector out of the wide content row matters:
-- ranking has to read the tsvector of every match (see src/probes/pglite-fts-layout.mjs for the comparison).
${Object.keys(CFG)
  .map(
    (lang) => `CREATE TABLE search_${lang} (id text PRIMARY KEY, label text NOT NULL, tsv tsvector NOT NULL);
ALTER TABLE search_${lang} ALTER COLUMN tsv SET STORAGE MAIN;`,
  )
  .join('\n')}
`
// label tokens for typo-tolerant lookup (filled in SQL from label_norm)
export const TOKEN_TABLES = `
CREATE TABLE label_tokens (token text NOT NULL, id text NOT NULL, PRIMARY KEY (token, id));
INSERT INTO label_tokens
  SELECT DISTINCT t.token, n.id
  FROM nodes n, regexp_split_to_table(n.label_norm, '[^a-z0-9]+') AS t(token)
  WHERE length(t.token) >= 2;
CREATE TABLE tokens AS SELECT token FROM label_tokens GROUP BY token;
CREATE INDEX tokens_trgm ON tokens USING gin (token gin_trgm_ops);
`
export const tsvExpr = (lang) =>
  `setweight(to_tsvector('${CFG[lang]}', label), 'A') || setweight(to_tsvector('${CFG[lang]}', summary_${lang}), 'B')`
export const FILL_SEARCH = Object.keys(CFG)
  .map((lang) => `INSERT INTO search_${lang} SELECT id, label, ${tsvExpr(lang)} FROM nodes;`)
  .join('\n')
export const INDEXES = `
ALTER TABLE edges ADD PRIMARY KEY (src, dst, type);
CREATE INDEX edges_dst ON edges (dst, src, type);
${Object.keys(CFG)
  .map((lang) => `CREATE INDEX search_${lang}_gin ON search_${lang} USING gin (tsv);`)
  .join('\n')}
CREATE INDEX nodes_label_tsv ON nodes USING gin (label_tsv);
`

export const SQL = {
  oneHop: `
SELECT e.type, 'out' AS dir, n.id, n.label FROM edges e JOIN nodes n ON n.id = e.dst WHERE e.src = $1
UNION ALL
SELECT e.type, 'in' AS dir, n.id, n.label FROM edges e JOIN nodes n ON n.id = e.src WHERE e.dst = $1`,
  twoHop: `
WITH h1 AS (
  SELECT dst AS id FROM edges WHERE src = $1 UNION SELECT src FROM edges WHERE dst = $1
), h2 AS (
  SELECT e.dst AS id FROM edges e JOIN h1 ON e.src = h1.id
  UNION
  SELECT e.src FROM edges e JOIN h1 ON e.dst = h1.id
), reach AS (
  SELECT id, 1 AS d FROM h1 UNION ALL SELECT id, 2 FROM h2
)
SELECT n.id, n.label, n.type, min(r.d) AS dist
FROM reach r JOIN nodes n ON n.id = r.id
WHERE r.id <> $1
GROUP BY n.id, n.label, n.type`,
  // Form A: one statement. Breadth-first recursive CTE, edges taken in both directions, the path array is the
  // visited check, DISTINCT ON keeps one row per node and level, LIMIT 1 stops at the first (shortest) hit.
  pathCte: `
WITH RECURSIVE bfs(node, depth, path) AS (
  SELECT $1::text, 0, ARRAY[$1::text]
  UNION ALL
  SELECT * FROM (
    SELECT DISTINCT ON (nb.node) nb.node, b.depth + 1, b.path || nb.node
    FROM bfs b
    CROSS JOIN LATERAL (
      SELECT e.dst AS node FROM edges e WHERE e.src = b.node
      UNION ALL
      SELECT e.src FROM edges e WHERE e.dst = b.node
    ) nb
    WHERE b.depth < ${MAX_DEPTH} AND nb.node <> ALL (b.path)
  ) level
)
SELECT path FROM bfs WHERE node = $2 LIMIT 1`,
  // Form B: one statement per level of a bidirectional search that is driven from Node.
  frontier: `
SELECT src AS u, dst AS v FROM edges WHERE src = ANY($1::text[])
UNION ALL
SELECT dst AS u, src AS v FROM edges WHERE dst = ANY($1::text[])`,
  search: (lang) => `
SELECT id, label, ts_rank(tsv, q) AS rank
FROM search_${lang}, plainto_tsquery('${CFG[lang]}', $1) q
WHERE tsv @@ q
ORDER BY rank DESC, id
LIMIT 20`,
  searchAll: (lang) => `SELECT id FROM search_${lang} WHERE tsv @@ plainto_tsquery('${CFG[lang]}', $1)`,
  prefix: `
SELECT id, label FROM nodes
WHERE label_tsv @@ to_tsquery('simple_u', $1 || ':*')
ORDER BY label, id
LIMIT 10`,
  prefixAll: `SELECT id FROM nodes WHERE label_tsv @@ to_tsquery('simple_u', $1 || ':*')`,
  // typo tolerance: the trigram index proposes label tokens, levenshtein keeps those within one edit
  typo: `
SELECT n.id, n.label
FROM (SELECT lower(f_unaccent($1)) AS s) q
JOIN tokens t ON t.token % q.s AND levenshtein_less_equal(t.token, q.s, 1) <= 1
JOIN label_tokens lt ON lt.token = t.token
JOIN nodes n ON n.id = lt.id
ORDER BY levenshtein(t.token, q.s), n.label, n.id
LIMIT 5`,
}

export async function seed(size, { relaxedDurability = false } = {}) {
  const dir = dbDir(name, size)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(path.dirname(dir), { recursive: true })
  const steps = {}
  const step = async (label, fn) => {
    const t = performance.now()
    await fn()
    steps[label + '_ms'] = +(performance.now() - t).toFixed(1)
  }
  const t0 = performance.now()
  let db
  await step('initdb_open', async () => {
    db = await PGlite.create(dir, { extensions, relaxedDurability })
  })
  await step('schema', () => db.exec(SCHEMA))
  await step('copy_nodes', async () => {
    const blob = await openAsBlob(path.join(dataDir(size), 'nodes.csv'))
    await db.query(
      `COPY nodes (id, type, label, year, summary_en, summary_es, summary_fr) FROM '/dev/blob' WITH (FORMAT csv, HEADER true)`,
      [],
      { blob },
    )
  })
  await step('copy_edges', async () => {
    const blob = await openAsBlob(path.join(dataDir(size), 'edges.csv'))
    await db.query(`COPY edges (src, dst, type) FROM '/dev/blob' WITH (FORMAT csv, HEADER true)`, [], { blob })
  })
  await step('fill_search_tables', () => db.exec(FILL_SEARCH))
  await step('token_tables', () => db.exec(TOKEN_TABLES))
  await step('indexes', () => db.exec(INDEXES))
  await step('vacuum_analyze', () => db.exec('VACUUM (ANALYZE)'))
  await step('checkpoint_close', async () => {
    await db.exec('CHECKPOINT')
    await db.close()
  })
  return { steps, total_ms: +(performance.now() - t0).toFixed(1), path: dir }
}

export async function open(size, { dir = dbDir(name, size) } = {}) {
  const db = await PGlite.create(dir, { extensions })
  await db.exec(`SET pg_trgm.similarity_threshold = 0.2`)
  const rows = async (sql, params) => (await db.query(sql, params)).rows
  const ids = async (sql, params) => (await db.query(sql, params, { rowMode: 'array' })).rows.map((r) => r[0])
  const api = {
    db,
    version: (await rows('select version() v'))[0].v,
    oneHop: (id) => rows(SQL.oneHop, [id]),
    twoHop: (id) => rows(SQL.twoHop, [id]),
    shortestPath: {
      'recursive CTE (one statement)': async (a, b) => {
        const r = await rows(SQL.pathCte, [a, b])
        return r.length ? r[0].path : null
      },
      'bidirectional BFS driven from Node (one statement per level)': (a, b) =>
        bidirectionalBfs(a, b, MAX_DEPTH, async (frontier) =>
          (await db.query(SQL.frontier, [frontier], { rowMode: 'array' })).rows,
        ),
    },
    search: (lang, q) => ids(SQL.search(lang), [q]),
    searchAll: (lang, q) => ids(SQL.searchAll(lang), [q]),
    prefix: (q) => ids(SQL.prefix, [q]),
    prefixAll: (q) => ids(SQL.prefixAll, [q]),
    typo: (q) => ids(SQL.typo, [q]),
    close: () => db.close(),
  }
  return api
}

// Cold start path: open the existing data directory with the search extensions and answer one query.
export async function coldOneHop(size, id) {
  const db = await PGlite.create(dbDir(name, size), { extensions })
  const rows = (await db.query(SQL.oneHop, [id])).rows
  return { rows, close: () => db.close() }
}
