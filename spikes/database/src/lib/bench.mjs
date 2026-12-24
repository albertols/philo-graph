// Shared measurement helpers.
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync, existsSync, openSync, readSync, closeSync } from 'node:fs'
import path from 'node:path'
import { dataDir, outDir } from './config.mjs'

const round = (x, d = 3) => +x.toFixed(d)

export function summarize(samples) {
  const s = Float64Array.from(samples).sort()
  const q = (p) => s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)]
  return {
    n: s.length,
    median_ms: round(q(0.5)),
    p95_ms: round(q(0.95)),
    mean_ms: round(s.reduce((a, b) => a + b, 0) / s.length),
    min_ms: round(s[0]),
    max_ms: round(s[s.length - 1]),
  }
}

// Runs fn over the warm-up parameters (not timed), then times one call per measured parameter.
export async function measure(warm, runs, fn) {
  for (const p of warm) await fn(p)
  const samples = new Array(runs.length)
  const results = new Array(runs.length)
  for (let i = 0; i < runs.length; i++) {
    const t0 = performance.now()
    results[i] = await fn(runs[i])
    samples[i] = performance.now() - t0
  }
  return { ...summarize(samples), results, samples }
}

export const rssMB = () => round(process.memoryUsage().rss / 1048576, 1)
export const memMB = () => {
  const m = process.memoryUsage()
  return {
    rss: round(m.rss / 1048576, 1),
    heapUsed: round(m.heapUsed / 1048576, 1),
    external: round(m.external / 1048576, 1),
    arrayBuffers: round(m.arrayBuffers / 1048576, 1),
  }
}

export function pathSize(p) {
  if (!existsSync(p)) return 0
  const st = statSync(p)
  if (!st.isDirectory()) return st.size
  let total = 0
  for (const f of readdirSync(p)) total += pathSize(path.join(p, f))
  return total
}
export const mb = (bytes) => round(bytes / 1048576, 2)

export function loadData(size) {
  const dir = dataDir(size)
  return {
    dir,
    params: JSON.parse(readFileSync(path.join(dir, 'params.json'), 'utf8')),
    expected: JSON.parse(readFileSync(path.join(dir, 'expected.json'), 'utf8')),
  }
}
export const loadGraph = (size) => JSON.parse(readFileSync(path.join(dataDir(size), 'graph.json'), 'utf8'))

export function writeOut(name, obj) {
  mkdirSync(outDir, { recursive: true })
  const strip = (k, v) => (k === 'results' || k === 'samples' ? undefined : v)
  writeFileSync(path.join(outDir, name + '.json'), JSON.stringify(obj, strip))
}

// Reads every file under p once, to pull it into the OS file cache, through one fixed 1 MiB buffer so that
// the reading process's own memory does not grow. Returns the number of bytes read.
const scratch = Buffer.allocUnsafe(1 << 20)
export function readAll(p) {
  if (!existsSync(p)) return 0
  const st = statSync(p)
  if (st.isDirectory()) {
    let total = 0
    for (const f of readdirSync(p)) total += readAll(path.join(p, f))
    return total
  }
  const fd = openSync(p, 'r')
  let total = 0
  for (let n; (n = readSync(fd, scratch, 0, scratch.length, null)) > 0; ) total += n
  closeSync(fd)
  return total
}

// Compares candidate answers with the reference answers computed by the generator.
export function agreement(actual, expected) {
  let ok = 0
  const diffs = []
  for (let i = 0; i < expected.length; i++) {
    if (actual[i] === expected[i]) ok++
    else if (diffs.length < 5) diffs.push({ i, actual: actual[i], expected: expected[i] })
  }
  return { ok, of: expected.length, ...(diffs.length ? { firstDiffs: diffs } : {}) }
}

// Fraction of queries whose expected node id is in the returned ids.
export function hitRate(results, params, top) {
  let hits = 0
  for (let i = 0; i < params.length; i++) if (results[i].slice(0, top).includes(params[i].id)) hits++
  return { hits, of: params.length, rate: round(hits / params.length, 3) }
}

export function levenshtein(a, b) {
  if (a === b) return 0
  const m = a.length
  const n = b.length
  if (!m) return n
  if (!n) return m
  let prev = new Array(n + 1)
  for (let j = 0; j <= n; j++) prev[j] = j
  for (let i = 1; i <= m; i++) {
    const cur = [i]
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1))
    }
    prev = cur
  }
  return prev[n]
}

// Bidirectional breadth-first search, level by level, with a total depth limit.
// neighbours(frontier: string[]) resolves to [from, to] pairs for every edge touching the frontier (either direction).
// Returns the node ids of one shortest path, or null.
export async function bidirectionalBfs(a, b, maxDepth, neighbours) {
  if (a === b) return [a]
  const parentF = new Map([[a, null]])
  const parentB = new Map([[b, null]])
  let frontF = [a]
  let frontB = [b]
  let dF = 0
  let dB = 0
  const build = (u, v, forward) => {
    // u is on the expanding side, v on the other side
    const left = []
    for (let x = forward ? u : v; x !== null; x = parentF.get(x)) left.push(x)
    left.reverse()
    for (let x = forward ? v : u; x !== null; x = parentB.get(x)) left.push(x)
    return left
  }
  while (frontF.length && frontB.length && dF + dB < maxDepth) {
    const forward = frontF.length <= frontB.length
    const mine = forward ? parentF : parentB
    const other = forward ? parentB : parentF
    const pairs = await neighbours(forward ? frontF : frontB)
    const next = []
    for (const [u, v] of pairs) {
      if (mine.has(v)) continue
      if (other.has(v)) return build(u, v, forward)
      mine.set(v, u)
      next.push(v)
    }
    if (forward) {
      frontF = next
      dF++
    } else {
      frontB = next
      dB++
    }
  }
  return null
}
