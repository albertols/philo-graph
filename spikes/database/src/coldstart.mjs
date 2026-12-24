// Cold start: process start to first answered query against an existing on-disk database.
// usage: node src/coldstart.mjs [size] [launches]
// "Cold" means a new process. The operating system's file cache is warm (it cannot be flushed without root).
import { spawn } from 'node:child_process'
import path from 'node:path'
import { ROOT, dbDir } from './lib/config.mjs'
import { loadData, summarize, writeOut, readAll } from './lib/bench.mjs'

const size = process.argv[2] || 'large'
const launches = +(process.argv[3] || 30)
const { params, expected } = loadData(size)
const id = params.hop.runs[0]
const expectRows = expected.hop1[0]

function launch(candidate, extra = []) {
  return new Promise((resolve, reject) => {
    const t0 = performance.now()
    const child = spawn(process.execPath, ['--no-warnings', path.join(ROOT, 'src', 'cold.mjs'), candidate, size, id, ...extra], { cwd: ROOT })
    let wall = null
    let inner = null
    let buf = ''
    let err = ''
    child.stdout.on('data', (d) => {
      buf += d
      const m = buf.match(/^COLD (.*)$/m)
      if (m && wall === null) {
        wall = performance.now() - t0
        inner = JSON.parse(m[1])
      }
    })
    child.stderr.on('data', (d) => (err += d))
    child.on('close', (code) => (wall === null ? reject(new Error(`${candidate}: exit ${code} ${err.slice(0, 300)}`)) : resolve({ wall, total: performance.now() - t0, ...inner })))
  })
}

const out = { size, launches, node: process.version, definition: 'wall = parent spawn() until the child prints its first query result; in_process = performance.now() inside the child at that moment', candidates: {} }
for (const candidate of ['node-baseline', 'pglite', 'lbug', 'ladybug-core', 'sqlite', 'graphology']) {
  if (candidate !== 'node-baseline' && candidate !== 'graphology') readAll(dbDir(candidate, size))
  try {
    for (let i = 0; i < 3; i++) await launch(candidate) // discarded: fills the OS file cache and V8 code cache
    const wall = []
    const inner = []
    const total = []
    for (let i = 0; i < launches; i++) {
      const r = await launch(candidate)
      if (candidate !== 'node-baseline' && r.rows !== expectRows) throw new Error(`${candidate}: wrong row count ${r.rows} != ${expectRows}`)
      wall.push(r.wall)
      inner.push(r.ms)
      total.push(r.total)
    }
    const w = summarize(wall)
    const i = summarize(inner)
    const t = summarize(total)
    out.candidates[candidate] = {
      n: launches,
      wall_median_ms: +w.median_ms.toFixed(1), wall_p95_ms: +w.p95_ms.toFixed(1), wall_min_ms: +w.min_ms.toFixed(1), wall_max_ms: +w.max_ms.toFixed(1),
      in_process_median_ms: +i.median_ms.toFixed(1), in_process_p95_ms: +i.p95_ms.toFixed(1),
      until_clean_exit_median_ms: +t.median_ms.toFixed(1),
    }
    console.log(candidate.padEnd(14), JSON.stringify(out.candidates[candidate]))
  } catch (e) {
    out.candidates[candidate] = { error: e.message }
    console.log(candidate, 'ERROR', e.message)
  }
}

// PGlite after an unclean exit: the previous process is ended without close(), the next start has to recover.
try {
  const wall = []
  for (let i = 0; i < 10; i++) {
    await launch('pglite', ['--no-close'])
    const r = await launch('pglite')
    wall.push(r.wall)
  }
  const w = summarize(wall)
  out.pglite_after_unclean_exit = { n: wall.length, wall_median_ms: +w.median_ms.toFixed(1), wall_p95_ms: +w.p95_ms.toFixed(1), wall_max_ms: +w.max_ms.toFixed(1) }
  console.log('pglite after unclean exit', JSON.stringify(out.pglite_after_unclean_exit))
} catch (e) {
  out.pglite_after_unclean_exit = { error: e.message }
  console.log('pglite after unclean exit ERROR', e.message)
}
await launch('pglite') // leave the data directory cleanly shut down
writeOut(`coldstart-${size}`, out)
