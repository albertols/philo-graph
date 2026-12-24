// Runs the whole spike, one process per measurement, strictly in sequence, then aggregates into results.json.
// usage: node src/run-all.mjs            (about 12 minutes on the reference machine)
//        ROUNDS=1 SEED_RUNS=1 COLD_LAUNCHES=5 node src/run-all.mjs   (quick pass, about 3 minutes)
import { spawnSync } from 'node:child_process'
import { rmSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { ROOT, outDir, SIZES } from './lib/config.mjs'

const ROUNDS = +(process.env.ROUNDS || 3)
const SEED_RUNS = +(process.env.SEED_RUNS || 5)
const COLD_LAUNCHES = +(process.env.COLD_LAUNCHES || 200) // large size; the small size gets at most 30
const DB_CANDIDATES = ['pglite', 'lbug', 'ladybug-core', 'sqlite']
const ALL = [...DB_CANDIDATES, 'graphology']
const sizes = Object.keys(SIZES)
const log = []

function run(label, args, { tolerateExit = false } = {}) {
  const t = performance.now()
  const r = spawnSync(process.execPath, ['--no-warnings', ...args], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 })
  const ms = Math.round(performance.now() - t)
  const entry = { label, exit: r.status, signal: r.signal, ms }
  log.push(entry)
  const lastLine = (r.stdout || '').trim().split('\n').pop() || ''
  console.log(`[${String(ms).padStart(6)} ms] ${label}${r.status === 0 ? '' : `  (exit ${r.status}${r.signal ? ', ' + r.signal : ''})`}  ${lastLine.slice(0, 150)}`)
  if (r.status !== 0 && !tolerateExit) {
    console.error((r.stderr || '').split('\n').slice(0, 12).join('\n'))
    throw new Error(`${label} failed`)
  }
  return r
}

rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })
// start from nothing: databases, downloaded extensions and scratch copies are all rebuilt
rmSync(path.join(ROOT, 'db'), { recursive: true, force: true })
rmSync(path.join(ROOT, '.cache'), { recursive: true, force: true })

run('generate data', ['src/generate.mjs', 'all'])

// --- seed: SEED_RUNS fresh builds per candidate and size; the last build stays for the query runs
const seeds = {}
for (const size of sizes) {
  for (const c of DB_CANDIDATES) {
    for (let i = 1; i <= SEED_RUNS; i++) {
      const r = run(`seed ${c} ${size} #${i}`, ['src/seed.mjs', c, size])
      const line = r.stdout.split('\n').find((l) => l.startsWith('RESULT '))
      ;((seeds[size] ??= {})[c] ??= []).push(JSON.parse(line.slice(7)))
    }
  }
}
writeFileSync(path.join(outDir, 'seeds.json'), JSON.stringify(seeds))

// --- queries: ROUNDS process launches per candidate and size
for (const size of sizes) for (let round = 1; round <= ROUNDS; round++) for (const c of ALL) run(`bench ${c} ${size} round ${round}`, ['--expose-gc', 'src/bench.mjs', c, size, String(round)])
// graphology with the full content file (summaries included) instead of the topology file: memory and load only
run('graphology full-content load', ['--expose-gc', 'src/graphology-full.mjs', 'large'])

// --- the design under review: PGlite + graphology in one process
for (let round = 1; round <= ROUNDS; round++) run(`hybrid large round ${round}`, ['--expose-gc', 'src/hybrid.mjs', 'large', String(round)])
run('hybrid small', ['--expose-gc', 'src/hybrid.mjs', 'small', '1'])

// --- cold start, concurrency
run('cold start large', ['src/coldstart.mjs', 'large', String(COLD_LAUNCHES)])
run('cold start small', ['src/coldstart.mjs', 'small', String(Math.min(30, COLD_LAUNCHES))])
run('concurrency', ['src/concurrency.mjs'])

// --- feature probes
run('probe pglite features', ['src/probes/pglite-features.mjs'])
run('probe pglite fts layout', ['src/probes/pglite-fts-layout.mjs', 'large'])
run('probe ladybug features (lbug)', ['src/probes/ladybug-features.mjs', 'lbug'], { tolerateExit: true })
run('probe ladybug features (@ladybugdb/core)', ['src/probes/ladybug-features.mjs', '@ladybugdb/core'], { tolerateExit: true })
run('install info', ['src/install-info.mjs'])

writeFileSync(path.join(outDir, 'run-log.json'), JSON.stringify({ rounds: ROUNDS, seed_runs: SEED_RUNS, cold_launches: COLD_LAUNCHES, steps: log }))
run('aggregate', ['src/aggregate.mjs'])
console.log('done: results.json written')
