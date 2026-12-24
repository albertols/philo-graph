// Exploratory probe (not part of the measured run): typo-tolerant label search variants in PGlite.
import { cpSync, rmSync } from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { extensions } from '../candidates/pglite.mjs'
import { dbDir, ROOT } from '../lib/config.mjs'
import { loadData, summarize } from '../lib/bench.mjs'

const size = process.argv[2] || 'large'
const copy = path.join(ROOT, '.cache', 'pglite-typo')
rmSync(copy, { recursive: true, force: true })
cpSync(dbDir('pglite', size), copy, { recursive: true })
const db = await PGlite.create(copy, { extensions })
const { params } = loadData(size)
await db.exec(`
CREATE TABLE label_tokens (token text NOT NULL, id text NOT NULL, PRIMARY KEY (token, id));
INSERT INTO label_tokens SELECT DISTINCT t.token, n.id FROM nodes n, regexp_split_to_table(n.label_norm, '[^a-z0-9]+') AS t(token) WHERE length(t.token) >= 2;
CREATE TABLE tokens AS SELECT token, length(token) AS len FROM label_tokens GROUP BY token;
CREATE INDEX tokens_trgm ON tokens USING gin (token gin_trgm_ops);
CREATE INDEX tokens_len ON tokens (len);
ANALYZE label_tokens; ANALYZE tokens;`)
console.log((await db.query('select count(*) c from tokens')).rows[0].c, 'distinct tokens')
const run = async (label, setup, sql) => {
  if (setup) await db.exec(setup)
  for (const p of params.typo.warm) await db.query(sql, [p.q])
  const s = []
  let hits = 0
  for (const p of params.typo.runs) {
    const t = performance.now()
    const r = await db.query(sql, [p.q])
    s.push(performance.now() - t)
    if (r.rows.slice(0, 5).some((x) => x.id === p.id)) hits++
  }
  const r = summarize(s)
  console.log(label.padEnd(66), `median ${r.median_ms} p95 ${r.p95_ms}  target in top 5: ${hits}/${params.typo.runs.length}`)
}
const wordSim = `SELECT id, label, word_similarity(q.s, label_norm) AS sim FROM nodes, (SELECT lower(f_unaccent($1)) AS s) q WHERE q.s <% label_norm ORDER BY sim DESC, label LIMIT 5`
for (const th of [0.6, 0.45, 0.35, 0.3]) await run(`A: label_norm <% q, word_similarity threshold ${th}`, `SET pg_trgm.word_similarity_threshold = ${th}`, wordSim)
await run(
  'B: scan token vocabulary with levenshtein_less_equal <= 1',
  null,
  `SELECT n.id, n.label FROM (SELECT lower(f_unaccent($1)) AS s) q
   JOIN tokens t ON t.len BETWEEN length(q.s) - 1 AND length(q.s) + 1 AND levenshtein_less_equal(t.token, q.s, 1) <= 1
   JOIN label_tokens lt ON lt.token = t.token JOIN nodes n ON n.id = lt.id
   ORDER BY levenshtein(t.token, q.s), n.label LIMIT 5`,
)
for (const th of [0.3, 0.2]) {
  await run(
    `C: trigram index on tokens (similarity >= ${th}) + levenshtein <= 1`,
    `SET pg_trgm.similarity_threshold = ${th}`,
    `SELECT n.id, n.label FROM (SELECT lower(f_unaccent($1)) AS s) q
     JOIN tokens t ON t.token % q.s AND levenshtein_less_equal(t.token, q.s, 1) <= 1
     JOIN label_tokens lt ON lt.token = t.token JOIN nodes n ON n.id = lt.id
     ORDER BY levenshtein(t.token, q.s), n.label LIMIT 5`,
  )
}
await db.close()
rmSync(copy, { recursive: true, force: true })
