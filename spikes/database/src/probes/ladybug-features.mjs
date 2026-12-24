// Feature probe: do the LadybugDB extensions install and load, per package? Writes out/probe-ladybug-features.json
// usage: node src/probes/ladybug-features.mjs <lbug|@ladybugdb/core>
// One package per process: loading both native addons into one process ends in a segmentation fault.
import { rmSync, mkdirSync, readdirSync, statSync, existsSync } from 'node:fs'
import path from 'node:path'
import { ROOT } from '../lib/config.mjs'
import { writeOut } from '../lib/bench.mjs'

const out = {}
const first = (e) => String(e.message).split('\n')[0].slice(0, 300)
const moduleName = process.argv[2] || 'lbug'
{
  const lbug = (await import(moduleName)).default
  const key = `${moduleName}@${lbug.VERSION}`
  const tag = moduleName.replace(/[^a-z]/g, '')
  const dir = path.join(ROOT, '.cache', 'probe')
  mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `${tag}.lbug`)
  for (const f of [file, file + '.wal', file + '.shadow']) rmSync(f, { recursive: true, force: true })
  // a fresh home directory, so INSTALL really has to download
  const home = path.join(dir, `home-${tag}`)
  rmSync(home, { recursive: true, force: true })
  mkdirSync(home, { recursive: true })
  const db = new lbug.Database(file)
  const conn = new lbug.Connection(db)
  const all = async (cy, params) => {
    let r = params ? await conn.execute(await conn.prepare(cy), params) : await conn.query(cy)
    if (Array.isArray(r)) r = r[r.length - 1]
    return r.getAll()
  }
  const res = { version: lbug.VERSION, extensions: {} }
  await all(`CALL home_directory='${home}'`)
  res.official_extensions = (await all('CALL SHOW_OFFICIAL_EXTENSIONS() RETURN name')).map((r) => r.name)
  res.preloaded_extensions = (await all('CALL SHOW_LOADED_EXTENSIONS() RETURN *')).map((r) => Object.values(r)[0])
  for (const ext of ['fts', 'vector', 'algo']) {
    const e = {}
    const t = performance.now()
    try {
      e.install = (await all(`INSTALL ${ext}`))[0]?.result || 'ok'
      e.install_ms = +(performance.now() - t).toFixed(0)
    } catch (err) {
      e.install_error = first(err)
    }
    try {
      await all(`LOAD ${ext}`)
      e.load = 'ok'
    } catch (err) {
      e.load_error = first(err)
    }
    res.extensions[ext] = e
  }
  const sizeOf = (p) => (statSync(p).isDirectory() ? readdirSync(p).reduce((s, f) => s + sizeOf(path.join(p, f)), 0) : statSync(p).size)
  res.downloaded_bytes = existsSync(home) ? sizeOf(home) : 0
  await all(`CREATE NODE TABLE Doc(id STRING PRIMARY KEY, body STRING, emb FLOAT[3])`)
  await all(`CREATE (:Doc {id:'a', body:'la ética y los conocimientos de la filosofía', emb:[1.0,0.0,0.0]})`)
  await all(`CREATE (:Doc {id:'b', body:'las éticas y el conocimiento, razones; éthique', emb:[0.0,1.0,0.0]})`)
  try {
    await all(`CALL CREATE_FTS_INDEX('Doc', 'fts', ['body'], stemmer := 'spanish')`)
    const probe = {}
    for (const term of ['conocimiento', 'etica', 'razon', 'ethique', 'conoc*', 'etika']) {
      probe[term] = (await all(`CALL QUERY_FTS_INDEX('Doc', 'fts', $q) RETURN node.id AS id ORDER BY id`, { q: term })).map((r) => r.id)
    }
    res.fts_smoke_test = probe
  } catch (err) {
    res.fts_smoke_test = { error: first(err) }
  }
  try {
    await all(`CALL CREATE_VECTOR_INDEX('Doc', 'vec', 'emb')`)
    res.vector_smoke_test = (await all(`CALL QUERY_VECTOR_INDEX('Doc', 'vec', [0.9, 0.1, 0.0], 1) RETURN node.id AS id`)).map((r) => r.id)
  } catch (err) {
    res.vector_smoke_test = { error: first(err) }
  }
  res.path_functions = { shortest: 'SHORTEST', all_shortest: 'ALL SHORTEST', weighted: 'WSHORTEST(prop) / ALL WSHORTEST(prop)', k_shortest: 'not in the grammar' }
  await db.close()
  out[key] = res
}
writeOut(`probe-ladybug-features-${moduleName.replace(/[^a-z]/g, '')}`, out)
console.log(JSON.stringify(out, null, 1))
