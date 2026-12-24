// Runs every measurement of the spike and writes ../results.json.
//
//   node run-all.mjs            (from spikes/web-framework/measure, with the API running on :4300)
//
// It builds each candidate several times (default variant, keep-alive variant, and for TanStack
// Start the alternative prerender option), starts and stops the production servers itself, and
// leaves both candidates built in their default variant. Raw output of every step is kept in ./out.
// Ports used: 4312/4311 (TanStack Start dev/prod), 4320/4321 (Astro dev/prod), 4330 (static files),
// 4301 (a second API with generated entities, for the build-at-scale extra).
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import { join, resolve } from 'node:path'

const here = import.meta.dirname
const root = resolve(here, '..')
const out = join(here, 'out')
mkdirSync(out, { recursive: true })
const API = 'http://127.0.0.1:4300'
const STATIC_PORT = 4330
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (msg) => console.error(`[run-all] ${msg}`)

const CANDIDATES = {
  'tanstack-start': {
    port: 4311,
    build: ['node_modules/.bin/vite', 'build'],
    serve: ['node', '.output/server/index.mjs'],
    keepAliveEnv: { VITE_KEEP_CANVAS_ALIVE: '1' },
    staticDir: '.output/public',
    prerenderedFile: '.output/public/fr/thinkers/plato/index.html',
    typosFile: 'typo-checks/url-state-typos.tsx',
  },
  astro: {
    port: 4321,
    build: ['node_modules/.bin/astro', 'build'],
    serve: ['node', 'dist/server/entry.mjs'],
    keepAliveEnv: { PUBLIC_KEEP_CANVAS_ALIVE: '1' },
    staticDir: 'dist/client',
    prerenderedFile: 'dist/client/fr/thinkers/plato.html',
    typosFile: 'typo-checks/url-state-typos.tsx',
  },
}

const baseEnv = { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', NO_COLOR: '1', FORCE_COLOR: '0' }

/** Runs a command to the end. Returns exit code, duration and combined output; never throws. */
function run(cwd, [cmd, ...args], env = {}) {
  const startedAt = performance.now()
  const res = spawnSync(cmd, args, { cwd, env: { ...baseEnv, ...env }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  return {
    exitCode: res.status,
    ms: Math.round(performance.now() - startedAt),
    output: `${res.stdout ?? ''}${res.stderr ?? ''}`.replace(/\u001b\[[0-9;]*m/g, ''),
  }
}
const lastLines = (text, n) => text.trimEnd().split('\n').slice(-n)

async function isUp(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2000), redirect: 'manual' })
    await res.arrayBuffer()
    return res.status < 500
  } catch {
    return false
  }
}

/** Starts a long-running process, waits until `url` answers, and returns a function that stops it by pid. */
async function start(cwd, [cmd, ...args], env, url) {
  if (await isUp(url)) throw new Error(`something already answers on ${url}; stop it first`)
  const child = spawn(cmd, args, { cwd, env: { ...baseEnv, ...env }, stdio: 'ignore' })
  let exited = false
  child.on('exit', () => (exited = true))
  for (let i = 0; i < 200 && !(await isUp(url)); i++) {
    if (exited) throw new Error(`${cmd} ${args.join(' ')} exited before answering on ${url}`)
    await sleep(100)
  }
  return async () => {
    child.kill('SIGTERM')
    for (let i = 0; i < 100 && !exited; i++) await sleep(50)
    if (!exited) child.kill('SIGKILL')
    for (let i = 0; i < 50 && (await isUp(url)); i++) await sleep(100)
  }
}

/** How long the server takes to answer one URL, body included: 5 sequential requests, in ms. */
async function serverAnswerMs(url) {
  const ms = []
  for (let i = 0; i < 5; i++) {
    const startedAt = performance.now()
    await (await fetch(url)).arrayBuffer()
    ms.push(Math.round((performance.now() - startedAt) * 10) / 10)
  }
  return { url, ms, medianMs: [...ms].sort((a, b) => a - b)[2] }
}

/** Runs one of the measure scripts and stores its JSON output in ./out. */
function measure(script, args, outName, env = {}) {
  const res = run(here, ['node', script, ...args], env)
  writeFileSync(join(out, outName), res.output)
  let json = null
  try {
    json = JSON.parse(res.output)
  } catch {
    log(`${script} ${args.join(' ')} did not print JSON, see out/${outName}`)
  }
  return { exitCode: res.exitCode, json }
}

function build(name, env, label) {
  const c = CANDIDATES[name]
  const res = run(join(root, name), c.build, env)
  writeFileSync(join(out, `build-log-${name}-${label}.txt`), res.output)
  if (res.exitCode !== 0) throw new Error(`build of ${name} (${label}) failed, see out/build-log-${name}-${label}.txt`)
  return res
}

/** Which numbered cases of the typo file the compiler reported. */
function typoCases(name, tscOutput) {
  const file = CANDIDATES[name].typosFile
  const lines = readFileSync(join(root, name, file), 'utf8').split('\n')
  const caseAtLine = []
  let current = null
  const titles = {}
  lines.forEach((line, i) => {
    const m = line.match(/^\s*\/\/ (\d+)\. (.*)$/)
    if (m) {
      current = Number(m[1])
      titles[current] = m[2]
    }
    caseAtLine[i + 1] = current
  })
  const reported = new Set()
  for (const m of tscOutput.matchAll(new RegExp(`${file.replace(/[.\/]/g, '\\$&')}\\((\\d+),\\d+\\): error`, 'g'))) {
    const n = caseAtLine[Number(m[1])]
    if (n) reported.add(n)
  }
  return Object.entries(titles).map(([n, title]) => ({ case: Number(n), mistake: title, failsTypecheck: reported.has(Number(n)) }))
}

const installed = (name, pkg) => JSON.parse(readFileSync(join(root, name, 'node_modules', pkg, 'package.json'), 'utf8')).version

// ── Preconditions ───────────────────────────────────────────────────────────
if (!(await isUp(`${API}/api/health`))) {
  console.error(`The API is not running on ${API}. Start it first: (cd ../api && pnpm start)`)
  process.exit(2)
}
const identical = run(here, ['node', 'check-identical.mjs'])
if (identical.exitCode !== 0) {
  console.error(`The shared React components differ between the candidates:\n${identical.output}`)
  process.exit(2)
}

const results = {
  generatedAt: new Date().toISOString(),
  machine: {
    os: `${os.type()} ${os.release()} ${os.arch()}`,
    cpu: os.cpus()[0]?.model,
    cores: os.cpus().length,
    memoryGb: Math.round(os.totalmem() / 2 ** 30),
    node: process.version,
    pnpm: execFileSync('pnpm', ['--version'], { encoding: 'utf8' }).trim(),
  },
  notes: [
    'All browser measurements: installed Google Chrome, headless, driven by playwright-core; production builds, not dev servers.',
    'Mount counts come from a sessionStorage counter that <GraphCanvas> increments in its mount effect; every flow starts in a fresh browser context.',
    'Client JS: every JavaScript response of a cold page load until network idle, body gzipped with zlib level 9. Neither Node server compresses by itself.',
    'Timings are wall-clock on a developer laptop that was running other work at the same time; see the individual runs.',
    'The fixture has 3 entities in 3 languages (9 entity pages). `buildAtScale` repeats the build once with 1,509 generated pages.',
  ],
  sharedComponentsIdentical: true,
  candidates: {},
}

for (const [name, c] of Object.entries(CANDIDATES)) {
  log(`── ${name} ──`)
  const cwd = join(root, name)
  const base = `http://127.0.0.1:${c.port}`
  const r = (results.candidates[name] = {})

  r.versions =
    name === 'tanstack-start'
      ? Object.fromEntries(['@tanstack/react-start', '@tanstack/react-router', 'nitro', 'vite', 'react', 'react-dom', 'typescript'].map((p) => [p, installed(name, p)]))
      : Object.fromEntries(['astro', '@astrojs/react', '@astrojs/node', '@astrojs/ts-content-mapper', 'react', 'react-dom', 'typescript'].map((p) => [p, installed(name, p)]))
  r.versions.zod = installed('shared', 'zod')

  log('build (default variant)')
  const firstBuild = build(name, {}, 'default')

  log('typecheck')
  const typecheck = run(cwd, ['pnpm', 'run', 'typecheck'])
  writeFileSync(join(out, `typecheck-${name}.txt`), typecheck.output)
  r.typecheck = { command: 'pnpm typecheck', exitCode: typecheck.exitCode, passes: typecheck.exitCode === 0, lastLines: lastLines(typecheck.output, 4) }

  log('typecheck of the deliberate mistakes')
  const typos = run(cwd, ['pnpm', 'run', 'typecheck:typos'])
  writeFileSync(join(out, `typos-${name}.txt`), typos.output)
  const cases = typoCases(name, typos.output)
  r.urlStateTypeSafety = {
    command: 'pnpm typecheck:typos',
    file: `${name}/${c.typosFile}`,
    exitCode: typos.exitCode,
    casesThatFailTypecheck: cases.filter((x) => x.failsTypecheck).length,
    casesThatCompile: cases.filter((x) => !x.failsTypecheck).map((x) => `${x.case}. ${x.mistake}`),
    cases,
    // One line per compiler error, cut at 260 characters (TanStack's generic types run to several lines).
    compilerOutput: typos.output
      .split('\n')
      .filter((line) => /\): error TS\d+/.test(line))
      .map((line) => (line.length > 260 ? `${line.slice(0, 260)}…` : line)),
  }

  r.build = { command: c.build.join(' '), exitCode: firstBuild.exitCode, lastLines: lastLines(firstBuild.output, 4) }

  log('production server: mounts, HTML, JS size, prerendered file')
  let stop = await start(cwd, c.serve, { PORT: String(c.port), HOST: '127.0.0.1' }, `${base}/en/explore`)
  try {
    r.mounts = measure('mounts.mjs', [base, name], `mounts-${name}.json`).json
    r.entityHtml = measure('html-check.mjs', [base, API], `html-${name}.json`).json
    r.clientJs = measure('js-size.mjs', [base, '/en/explore', '/en/thinkers/kant'], `js-${name}.json`).json
    r.prerender = measure('prerender-check.mjs', [base, `../${name}/${c.prerenderedFile}`, '/fr/thinkers/plato'], `prerender-${name}.json`).json
    r.explorerPageServerAnswer = await serverAnswerMs(`${base}/en/explore?depth=deep&view=timeline`)
    if (name === 'astro') {
      r.mountsWithBackForwardCache = measure('mounts.mjs', [base, `${name} (bfcache on)`], `mounts-${name}-bfcache.json`, { BFCACHE: '1' }).json
    }
  } finally {
    await stop()
  }

  log('prerendered files behind a plain static file server')
  stop = await start(here, ['node', 'static-server.mjs', join(cwd, c.staticDir), String(STATIC_PORT)], {}, `http://127.0.0.1:${STATIC_PORT}/fr/thinkers/plato`)
  try {
    r.entityHtmlFromStaticFiles = measure('html-check.mjs', [`http://127.0.0.1:${STATIC_PORT}`, API], `html-static-${name}.json`).json
  } finally {
    await stop()
  }

  log('keep-alive variant')
  build(name, c.keepAliveEnv, 'keepalive')
  stop = await start(cwd, c.serve, { PORT: String(c.port), HOST: '127.0.0.1' }, `${base}/en/explore`)
  try {
    r.keepAliveVariant = {
      buildEnv: c.keepAliveEnv,
      mounts: measure('mounts.mjs', [base, `${name} (keep-alive)`], `mounts-${name}-keepalive.json`).json,
      clientJs: measure('js-size.mjs', [base, '/en/explore', '/en/thinkers/kant'], `js-${name}-keepalive.json`).json,
      entityHtml: measure('html-check.mjs', [base, API], `html-${name}-keepalive.json`).json,
      explorerPageServerAnswer: await serverAnswerMs(`${base}/en/explore?depth=deep&view=timeline`),
    }
    if (name === 'astro') {
      // Is the time per URL-state change the view-transition animation? Repeat with animations off.
      const reduced = measure('mounts.mjs', [base, `${name} (keep-alive, reduced motion)`], `mounts-${name}-keepalive-reduced-motion.json`, { REDUCED_MOTION: '1' }).json
      r.keepAliveVariant.fiveUrlStateChangesWithReducedMotion = reduced?.fiveUrlStateChanges
    }
  } finally {
    await stop()
  }

  if (name === 'tanstack-start') {
    log("TanStack Start's own prerender option")
    build(name, { PRERENDER_WITH: 'start' }, 'prerender-start')
    stop = await start(cwd, c.serve, { PORT: String(c.port), HOST: '127.0.0.1' }, `${base}/en/explore`)
    try {
      r.prerenderWithStartOption = {
        buildEnv: { PRERENDER_WITH: 'start' },
        ...measure('prerender-check.mjs', [base, `../${name}/${c.prerenderedFile}`, '/fr/thinkers/plato'], `prerender-${name}-start-option.json`).json,
      }
    } finally {
      await stop()
    }
  }

  log('timings: cold dev start, cold build (5 runs each)')
  r.devColdStart = measure('timing.mjs', ['dev', name, '5'], `dev-${name}.json`).json
  r.buildTime = measure('timing.mjs', ['build', name, '5'], `build-${name}.json`).json
  // timing.mjs leaves a default build behind; make that explicit.
  build(name, {}, 'default-final')
}

log('extra: build with 1,509 entity pages')
results.buildAtScale = {
  note: 'Extra, three runs per candidate: 503 entities (3 real, 500 generated copies) in 3 languages. Tiny identical pages, so this exercises the prerender machinery, not real content.',
  ...measure('scale-build.mjs', ['500', '3'], 'scale-build.json').json,
}

log('lines of URL-state code')
results.urlStateLinesOfCode = measure('count-loc.mjs', [], 'loc.json').json
log('npm release facts')
results.maturity = measure('maturity.mjs', [], 'maturity.json').json

// Hand-written parts: i18n notes, friction, what was not measured, and the two candidates that were not built.
Object.assign(results, JSON.parse(readFileSync(join(here, 'assessments.json'), 'utf8')))

writeFileSync(join(root, 'results.json'), `${JSON.stringify(results, null, 2)}\n`)
log(`wrote ${join(root, 'results.json')}`)

const failed = Object.entries(results.candidates).flatMap(([name, r]) => [
  ...(r.typecheck.passes ? [] : [`${name}: typecheck failed`]),
  ...(r.mounts?.failures?.length ? [`${name}: ${r.mounts.failures.join('; ')}`] : []),
  ...(r.entityHtml?.pagesOk === r.entityHtml?.pagesChecked ? [] : [`${name}: entity HTML check failed`]),
])
if (failed.length) {
  console.error(failed.join('\n'))
  process.exit(1)
}
