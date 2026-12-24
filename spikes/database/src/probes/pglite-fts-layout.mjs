// Probe: where should the tsvector live? Compares, on a copy of the seeded large database,
//   (a) the layout used by the benchmark: a narrow search table per language
//   (b) a generated tsvector column on the wide content row (nodes)
//   (c) a BM25 index from the pg_textsearch extension (ranks any-term matches, not all-terms)
// Writes out/probe-pglite-fts-layout.json
import { cpSync, rmSync } from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { pg_textsearch } from '@electric-sql/pglite-pg_textsearch'
import { extensions, tsvExpr, SQL } from '../candidates/pglite.mjs'
import { dbDir, ROOT } from '../lib/config.mjs'
import { loadData, summarize, writeOut } from '../lib/bench.mjs'

const size = process.argv[2] || 'large'
const copy = path.join(ROOT, '.cache', 'pglite-fts-layout')
rmSync(copy, { recursive: true, force: true })
cpSync(dbDir('pglite', size), copy, { recursive: true })
const db = await PGlite.create(copy, { extensions: { ...extensions, pg_textsearch } })
const { params } = loadData(size)
const out = { size, language: 'es', n: params.search.es.runs.length, variants: {} }
const time = async (label, sql, note) => {
  for (const q of params.search.es.warm) await db.query(sql, [q])
  const s = []
  for (const q of params.search.es.runs) {
    const t = performance.now()
    await db.query(sql, [q])
    s.push(performance.now() - t)
  }
  const r = summarize(s)
  out.variants[label] = { median_ms: r.median_ms, p95_ms: r.p95_ms, max_ms: r.max_ms, ...(note ? { note } : {}) }
  console.log(label.padEnd(64), `median ${r.median_ms}  p95 ${r.p95_ms}`)
}
await time('narrow search table (benchmark layout), ts_rank top 20', SQL.search('es'))

await db.exec(`ALTER TABLE nodes ADD COLUMN fts_es tsvector GENERATED ALWAYS AS (${tsvExpr('es')}) STORED`)
await db.exec(`CREATE INDEX nodes_fts_es ON nodes USING gin (fts_es)`)
await db.exec(`VACUUM (ANALYZE) nodes`)
await time(
  'generated tsvector column on the wide nodes row, ts_rank top 20',
  `SELECT id, label, ts_rank(fts_es, q) AS rank FROM nodes, plainto_tsquery('es_u', $1) q WHERE fts_es @@ q ORDER BY rank DESC, id LIMIT 20`,
)
await time('narrow search table, match only, no ranking, LIMIT 20', `SELECT id FROM search_es WHERE tsv @@ plainto_tsquery('es_u', $1) LIMIT 20`)

try {
  await db.exec(`CREATE EXTENSION IF NOT EXISTS pg_textsearch`)
  await db.exec(`CREATE TABLE bm_es AS SELECT id, label || ' ' || summary_es AS body FROM nodes`)
  const t = performance.now()
  await db.exec(`CREATE INDEX bm_es_idx ON bm_es USING bm25 (body) WITH (text_config = 'public.es_u')`) // unqualified 'es_u' is rejected: "text search configuration does not exist"
  out.bm25_index_build_ms = +(performance.now() - t).toFixed(0)
  await db.exec(`VACUUM (ANALYZE) bm_es`)
  await time(
    'pg_textsearch BM25 index, top 20',
    `SELECT id, body <@> to_bm25query($1, 'bm_es_idx') AS score FROM bm_es ORDER BY body <@> to_bm25query($1, 'bm_es_idx') LIMIT 20`,
    'ranks documents that contain any of the terms (rows without a match come back with score 0); not the same result set as the all-terms tsquery',
  )
} catch (e) {
  out.variants['pg_textsearch BM25 index, top 20'] = { error: String(e.message).split('\n')[0].slice(0, 240) }
  console.log('bm25 error', out.variants['pg_textsearch BM25 index, top 20'].error)
}
await db.close()
rmSync(copy, { recursive: true, force: true })
writeOut('probe-pglite-fts-layout', out)
