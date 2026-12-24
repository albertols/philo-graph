// Exploratory probe (not part of the measured run): effect of page cache and mmap settings on node:sqlite.
import { DatabaseSync } from 'node:sqlite'
import path from 'node:path'
import { SQL } from '../candidates/sqlite.mjs'
import { dbDir } from '../lib/config.mjs'
import { loadData, summarize } from '../lib/bench.mjs'
const { params } = loadData('large')
for (const pragmas of ['', 'PRAGMA cache_size = -262144;', 'PRAGMA mmap_size = 1073741824;', 'PRAGMA cache_size = -262144; PRAGMA mmap_size = 1073741824;']) {
  const db = new DatabaseSync(path.join(dbDir('sqlite', 'large'), 'graph.sqlite'))
  if (pragmas) db.exec(pragmas)
  const st = db.prepare(SQL.oneHop)
  for (const id of params.hop.warm) st.all(id)
  const s = []
  for (const id of params.hop.runs) { const t = performance.now(); st.all(id); s.push(performance.now() - t) }
  const r = summarize(s)
  // second pass over the same ids: everything is cached now
  const s2 = []
  for (const id of params.hop.runs) { const t = performance.now(); st.all(id); s2.push(performance.now() - t) }
  const r2 = summarize(s2)
  console.log((pragmas || '(defaults)').padEnd(70), `first pass ${r.median_ms}/${r.p95_ms}  second pass ${r2.median_ms}/${r2.p95_ms}`)
  if (!pragmas) console.log(db.prepare('EXPLAIN QUERY PLAN ' + SQL.oneHop).all('x').map((r) => r.detail).join(' | '))
  db.close()
}
