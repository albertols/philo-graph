// Cold dev-server start and production build time.
//
//   node timing.mjs dev   <tanstack-start|astro> [runs]
//   node timing.mjs build <tanstack-start|astro> [runs]
//
// "Cold" means: the framework's caches and generated files are deleted before every run
// (node_modules itself stays). The API on :4300 must be running, because both candidates read
// from it while rendering.
//
// dev:   wall-clock time from spawning the dev server to the first HTTP 200 for /en/explore
//        (so it includes compiling and server-rendering that route once).
// build: wall-clock time of the build command, which includes prerendering the 9 entity pages.
//
// The binaries are started directly, not through `pnpm run`, to keep pnpm's own start-up out.
import { spawn } from 'node:child_process'
import { rmSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const CANDIDATES = {
  'tanstack-start': {
    port: 4312,
    dev: ['node_modules/.bin/vite', 'dev', '--port', '4312', '--strictPort', '--host', '127.0.0.1'],
    build: ['node_modules/.bin/vite', 'build'],
    // src/routeTree.gen.ts is generated too, but the TanStack docs say to commit it, so a clean clone has it.
    generated: ['node_modules/.vite', '.tanstack', '.nitro', '.output', 'dist'],
  },
  astro: {
    port: 4320,
    // --ignore-lock keeps the server in the foreground even where Astro 7 would put it in the
    // background by itself (it does that when it detects an AI coding agent's terminal).
    dev: ['node_modules/.bin/astro', 'dev', '--port', '4320', '--host', '127.0.0.1', '--ignore-lock'],
    build: ['node_modules/.bin/astro', 'build'],
    generated: ['node_modules/.vite', 'node_modules/.astro', '.astro', 'dist'],
  },
}

const [mode, name, runsArg] = process.argv.slice(2)
const candidate = CANDIDATES[name]
if (!candidate || !['dev', 'build'].includes(mode)) {
  console.error('usage: node timing.mjs <dev|build> <tanstack-start|astro> [runs]')
  process.exit(2)
}
const runs = Number(runsArg ?? 5)
const cwd = join(root, name)
const env = { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', NO_COLOR: '1' }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const clean = () => candidate.generated.forEach((p) => rmSync(join(cwd, p), { recursive: true, force: true }))
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]

async function portIsFree(port) {
  try {
    await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(300) })
    return false
  } catch (err) {
    return err.cause?.code === 'ECONNREFUSED'
  }
}

async function devRun() {
  if (!(await portIsFree(candidate.port))) throw new Error(`port ${candidate.port} is in use`)
  clean()
  const url = `http://127.0.0.1:${candidate.port}/en/explore`
  const startedAt = performance.now()
  const child = spawn(candidate.dev[0], candidate.dev.slice(1), { cwd, env, stdio: 'ignore' })
  let exited = false
  child.on('exit', () => (exited = true))
  try {
    for (;;) {
      if (exited) throw new Error('the dev server exited before it answered')
      if (performance.now() - startedAt > 60_000) throw new Error('no HTTP 200 within 60 s')
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(30_000) })
        await res.arrayBuffer()
        if (res.status === 200) return Math.round(performance.now() - startedAt)
      } catch {
        // not listening yet
      }
      await sleep(20)
    }
  } finally {
    child.kill('SIGTERM')
    for (let i = 0; i < 100 && !exited; i++) await sleep(50)
    if (!exited) child.kill('SIGKILL')
    for (let i = 0; i < 50 && !(await portIsFree(candidate.port)); i++) await sleep(100)
  }
}

function buildRun() {
  clean()
  const startedAt = performance.now()
  return new Promise((done, fail) => {
    const child = spawn(candidate.build[0], candidate.build.slice(1), { cwd, env, stdio: 'ignore' })
    child.on('exit', (code) =>
      code === 0 ? done(Math.round(performance.now() - startedAt)) : fail(new Error(`build exited with code ${code}`)),
    )
  })
}

const ms = []
for (let i = 0; i < runs; i++) ms.push(await (mode === 'dev' ? devRun() : buildRun()))

console.log(
  JSON.stringify({
    candidate: name,
    measure: mode === 'dev' ? 'cold dev-server start to first HTTP 200 for /en/explore' : 'production build, cold',
    command: candidate[mode].join(' '),
    runs,
    ms,
    medianMs: median(ms),
    minMs: Math.min(...ms),
    maxMs: Math.max(...ms),
  }),
)
