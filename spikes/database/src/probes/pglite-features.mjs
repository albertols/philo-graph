// Feature probe: which PGlite 0.6.4 extensions load and what they offer for this project.
// Writes out/probe-pglite-features.json
import { PGlite } from '@electric-sql/pglite'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { unaccent } from '@electric-sql/pglite/contrib/unaccent'
import { fuzzystrmatch } from '@electric-sql/pglite/contrib/fuzzystrmatch'
import { ltree } from '@electric-sql/pglite/contrib/ltree'
import { vector } from '@electric-sql/pglite-pgvector'
import { age } from '@electric-sql/pglite-age'
import { pg_textsearch } from '@electric-sql/pglite-pg_textsearch'
import { writeOut, loadGraph, loadData, summarize } from '../lib/bench.mjs'

const db = await PGlite.create({ extensions: { pg_trgm, unaccent, fuzzystrmatch, ltree, vector, age, pg_textsearch } })
const first = (e) => String(e.message).split('\n')[0].slice(0, 240)
const q = async (sql, p) => {
  try {
    return { ok: true, rows: (await db.query(sql, p)).rows }
  } catch (e) {
    return { ok: false, error: first(e) }
  }
}
const x = async (sql) => {
  try {
    await db.exec(sql)
    return { ok: true }
  } catch (e) {
    return { ok: false, error: first(e) }
  }
}
const out = { version: (await q('select version() v')).rows[0].v, extensions: {} }
for (const ext of ['pg_trgm', 'unaccent', 'fuzzystrmatch', 'ltree', 'vector', 'age', 'pg_textsearch']) {
  const r = await q(`create extension if not exists ${ext}`)
  const v = await q(`select extversion from pg_extension where extname = $1`, [ext])
  out.extensions[ext] = r.ok ? { loads: true, version: v.rows[0]?.extversion } : { loads: false, error: r.error }
}
out.text_search_configs = (await q(`select cfgname from pg_ts_config order by 1`)).rows.map((r) => r.cfgname)
out.sample = (await q(`select unaccent('Søren Kierkegaard ética éthique') unaccent, levenshtein('nietzche','nietzsche') levenshtein, round(similarity('nietzche','nietzsche')::numeric, 3) trigram_similarity, to_tsvector('spanish','los conocimientos éticos y las razones')::text es, to_tsvector('french','les connaissances éthiques généraux')::text fr`)).rows[0]

// SQL/PGQ (property graph queries in the SQL standard)
await x(`create table pgq_n(id int primary key); create table pgq_e(id int primary key, src int references pgq_n, dst int references pgq_n)`)
const pgq = await x(`create property graph pgq_g vertex tables (pgq_n) edge tables (pgq_e source key (src) references pgq_n (id) destination key (dst) references pgq_n (id))`)
out.sql_pgq_property_graph = pgq.ok ? { available: true } : { available: false, error: pgq.error }

// pgvector smoke test
await x(`create table vec_t (id int primary key, v vector(3)); insert into vec_t values (1,'[1,0,0]'),(2,'[0,1,0]'),(3,'[0.9,0.1,0]'); create index on vec_t using hnsw (v vector_cosine_ops)`)
const knn = await q(`select id from vec_t order by v <=> '[1,0,0]' limit 2`)
out.extensions.vector.knn_smoke_test = knn.ok ? knn.rows.map((r) => r.id) : knn.error

// pg_textsearch (BM25 index) smoke test
await x(`create table bm_t (id int primary key, body text); insert into bm_t values (1,'la ética y los conocimientos'),(2,'las razones del conocimiento'),(3,'el ser y la nada')`)
const bmIdx = await x(`create index bm_idx on bm_t using bm25 (body) with (text_config = 'spanish')`)
const bm = await q(`select id from bm_t order by body <@> to_bm25query('conocimiento', 'bm_idx') limit 2`)
out.extensions.pg_textsearch.bm25_smoke_test = { index: bmIdx.ok ? 'created' : bmIdx.error, query: bm.ok ? bm.rows.map((r) => r.id) : bm.error }

// Apache AGE: Cypher inside Postgres
if (out.extensions.age.loads) {
  const a = { }
  await x(`LOAD 'age'`)
  await x(`SET search_path = ag_catalog, "$user", public`)
  a.create_graph = (await q(`select create_graph('philo')`)).ok
  const cy = (c, cols = 'r agtype') => q(`select * from cypher('philo', $$ ${c} $$) as (${cols})`)
  a.create = (await cy(`CREATE (a:Node {id:'a'})-[:REL {type:'influenced'}]->(b:Node {id:'b'})<-[:REL {type:'criticised'}]-(c:Node {id:'c'}) RETURN 1`)).ok
  const vle = await cy(`MATCH p = (a:Node {id:'a'})-[*1..6]-(c:Node {id:'c'}) RETURN length(p)`)
  a.variable_length_match = vle.ok ? `ok, path length ${vle.rows[0]?.r}` : vle.error
  const sp = await cy(`MATCH p = shortestPath((a:Node {id:'a'})-[*..6]-(c:Node {id:'c'})) RETURN length(p)`)
  a.shortestPath_function = sp.ok ? 'available' : sp.error

  // small benchmark: the 3,000 node graph, one-hop and bounded variable-length search
  try {
    const graph = loadGraph('small')
    const { params } = loadData('small')
    const esc = (s) => s.replaceAll('\\', '\\\\').replaceAll("'", "\\'")
    let t = performance.now()
    for (let i = 0; i < graph.nodes.length; i += 500) {
      const part = graph.nodes.slice(i, i + 500).map((n) => `(:Node {id:'${esc(n.id)}', label:'${esc(n.label)}'})`).join(', ')
      const r = await cy(`CREATE ${part}`)
      if (!r.ok) throw new Error('node load: ' + r.error)
    }
    a.load_3000_nodes_ms = +(performance.now() - t).toFixed(0)
    await x(`CREATE INDEX age_node_id ON philo."Node" USING btree (agtype_access_operator(VARIADIC ARRAY[properties, '"id"'::agtype]))`)
    t = performance.now()
    const sample = graph.edges.slice(0, 2000)
    for (const e of sample) {
      const r = await cy(`MATCH (a:Node {id:'${esc(e.src)}'}), (b:Node {id:'${esc(e.dst)}'}) CREATE (a)-[:REL {type:'${e.type}'}]->(b)`)
      if (!r.ok) throw new Error('edge load: ' + r.error)
    }
    a.load_2000_edges_one_statement_each_ms = +(performance.now() - t).toFixed(0)
    const ids = [...new Set(sample.map((e) => e.src))].slice(0, 60)
    const s = []
    for (const id of ids) {
      t = performance.now()
      const r = await cy(`MATCH (a:Node {id:'${esc(id)}'})-[e:REL]-(b:Node) RETURN b.id, b.label, e.type`, 'id agtype, label agtype, type agtype')
      if (!r.ok) throw new Error('one-hop: ' + r.error)
      s.push(performance.now() - t)
    }
    const h = summarize(s)
    a.one_hop_on_partial_graph = { n: h.n, median_ms: h.median_ms, p95_ms: h.p95_ms, note: '3,000 nodes, first 2,000 edges only' }
    const s2 = []
    for (const e of sample.slice(0, 30)) {
      t = performance.now()
      const r = await cy(`MATCH p = (a:Node {id:'${esc(e.src)}'})-[*1..3]-(b:Node {id:'${esc(sample[(sample.indexOf(e) + 7) % sample.length].dst)}'}) RETURN length(p) ORDER BY length(p) LIMIT 1`, 'len agtype')
      if (!r.ok) throw new Error('vle: ' + r.error)
      s2.push(performance.now() - t)
    }
    const v = summarize(s2)
    a.shortest_via_variable_length_depth3 = { n: v.n, median_ms: v.median_ms, p95_ms: v.p95_ms, note: 'no shortest path operator: enumerate paths up to depth 3 and keep the shortest; depth 6 was not attempted' }
  } catch (e) {
    a.benchmark_error = first(e)
  }
  out.extensions.age.detail = a
}
await db.close()
writeOut('probe-pglite-features', out)
console.log(JSON.stringify(out, null, 1))
