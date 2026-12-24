// Extra measurement, not part of the slice: how long does the build take when there are many
// entity pages to prerender?
//
//   node scale-build.mjs [extraEntities=500] [runs=3]
//
// Starts a second API on :4301 that serves the 3 real entities plus N generated copies, builds
// each candidate against it from a clean state (`runs` times, alternating between the candidates),
// counts the HTML files written, and stops the API again. The pages are tiny and identical, so this measures the frameworks' prerender
// machinery, not real content. Afterwards it rebuilds both candidates against the normal API.
import { spawn, spawnSync } from 'node:child_process'
import { readdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const extra = Number(process.argv[2] ?? 500)
const runs = Number(process.argv[3] ?? 3)
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
const API = 'http://127.0.0.1:4301'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const env = { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', NO_COLOR: '1' }

const CANDIDATES = {
  'tanstack-start': { build: ['node_modules/.bin/vite', 'build'], apiEnv: 'VITE_API_BASE', out: '.output/public', clean: ['node_modules/.vite', '.tanstack', '.nitro', '.output'] },
  astro: { build: ['node_modules/.bin/astro', 'build'], apiEnv: 'PUBLIC_API_BASE', out: 'dist/client', clean: ['node_modules/.vite', 'node_modules/.astro', '.astro', 'dist'] },
}

const countHtml = (dir) =>
  readdirSync(dir, { withFileTypes: true, recursive: true }).filter((e) => e.isFile() && e.name.endsWith('.html')).length

function buildOnce(name, apiBase) {
  const c = CANDIDATES[name]
  const cwd = join(root, name)
  c.clean.forEach((p) => rmSync(join(cwd, p), { recursive: true, force: true }))
  const startedAt = performance.now()
  const res = spawnSync(c.build[0], c.build.slice(1), { cwd, env: { ...env, [c.apiEnv]: apiBase }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
  const ms = Math.round(performance.now() - startedAt)
  if (res.status !== 0) return { candidate: name, error: `build exited with code ${res.status}`, lastLines: `${res.stdout}${res.stderr}`.trimEnd().split('\n').slice(-8) }
  return { candidate: name, buildMs: ms, htmlFilesWritten: countHtml(join(cwd, c.out)) }
}

const api = spawn('node_modules/.bin/tsx', ['src/server.ts'], { cwd: join(root, 'api'), env: { ...env, PORT: '4301', EXTRA_ENTITIES: String(extra) }, stdio: 'ignore' })
let entities = 0
try {
  for (let i = 0; i < 100; i++) {
    try {
      entities = (await (await fetch(`${API}/api/entities?lang=en`)).json()).length
      break
    } catch {
      await sleep(100)
    }
  }
  if (!entities) throw new Error('the scale API did not start on :4301')
  const all = Object.fromEntries(Object.keys(CANDIDATES).map((name) => [name, []]))
  for (let i = 0; i < runs; i++) for (const name of Object.keys(CANDIDATES)) all[name].push(buildOnce(name, API))
  const builds = Object.entries(all).map(([candidate, rs]) =>
    rs.some((r) => r.error)
      ? rs.find((r) => r.error)
      : { candidate, buildMs: rs.map((r) => r.buildMs), medianBuildMs: median(rs.map((r) => r.buildMs)), htmlFilesWritten: rs[0].htmlFilesWritten },
  )
  console.log(JSON.stringify({ entities, languages: 3, entityPages: entities * 3, runsPerCandidate: runs, builds }, null, 2))
} finally {
  api.kill('SIGTERM')
  await sleep(300)
  // Leave both candidates built against the normal API again.
  Object.keys(CANDIDATES).forEach((name) => buildOnce(name, 'http://127.0.0.1:4300'))
}
