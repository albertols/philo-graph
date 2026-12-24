// Can a second process (a reseeding CLI) open the database while the API process has it open?
// Works on copies of the small databases under .cache/concurrency so the benchmark databases stay untouched.
import { spawn } from 'node:child_process'
import { cpSync, rmSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { ROOT, dbDir } from './lib/config.mjs'
import { writeOut } from './lib/bench.mjs'

const child = path.join(ROOT, 'src', 'concurrency-child.mjs')
const TIMEOUT = 20000

function start(candidate, role, target) {
  const p = spawn(process.execPath, ['--no-warnings', child, candidate, role, target], { cwd: ROOT })
  const messages = []
  let buf = ''
  let stderr = ''
  const waiters = []
  p.stdout.on('data', (d) => {
    buf += d
    let i
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i)
      buf = buf.slice(i + 1)
      if (line.startsWith('MSG ')) {
        const m = JSON.parse(line.slice(4))
        messages.push(m)
        waiters.shift()?.(m)
      }
    }
  })
  p.stderr.on('data', (d) => (stderr += d))
  const exited = new Promise((res) => p.on('close', (code, signal) => res({ code, signal })))
  const next = () =>
    new Promise((res) => {
      const timer = setTimeout(() => res({ ok: false, error: `no answer within ${TIMEOUT / 1000} s (blocked)` }), TIMEOUT)
      waiters.push((m) => {
        clearTimeout(timer)
        res(m)
      })
      exited.then((e) => {
        clearTimeout(timer)
        res({ ok: false, error: `process ended (code ${e.code}, signal ${e.signal}) ${stderr.split('\n').find((l) => /rror/.test(l))?.slice(0, 200) || ''}`.trim() })
      })
    })
  return { p, next, exited, send: (line) => p.stdin.write(line + '\n'), kill: () => p.kill('SIGKILL') }
}

async function oneShot(candidate, role, target) {
  const c = start(candidate, role, target)
  const m = await c.next()
  const done = await Promise.race([c.exited, new Promise((r) => setTimeout(() => r(null), TIMEOUT))])
  if (!done) c.kill()
  return m
}

const out = { note: 'second process started while a first process holds the database open read-write', candidates: {} }
for (const candidate of ['pglite', 'lbug', 'ladybug-core', 'sqlite']) {
  const target = path.join(ROOT, '.cache', 'concurrency', candidate)
  rmSync(target, { recursive: true, force: true })
  mkdirSync(path.dirname(target), { recursive: true })
  cpSync(dbDir(candidate, 'small'), target, { recursive: true })
  const r = {}
  const holder = start(candidate, 'hold', target)
  r.first_process_open = await holder.next()
  r.second_process_read = await oneShot(candidate, 'read', target)
  if (candidate !== 'pglite') r.second_process_read_only_mode = await oneShot(candidate, 'read-ro', target)
  r.second_process_write = await oneShot(candidate, 'write', target)
  holder.send('check')
  r.first_process_sees_after_second_wrote = await holder.next()
  // the first process now writes one row of its own; with a successful second-process write the final count
  // must be 3002, anything else is a lost write
  holder.send('write')
  r.first_process_write = await holder.next()
  holder.send('quit')
  r.first_process_close = await holder.next()
  await Promise.race([holder.exited, new Promise((res) => setTimeout(res, 5000))])
  holder.kill()
  r.reopen_after_both_closed = await oneShot(candidate, 'read', target)
  const expectedRows = 3000 + (r.second_process_write.ok ? 1 : 0) + (r.first_process_write.ok ? 1 : 0)
  r.verdict = {
    rows_expected: expectedRows,
    rows_found: r.reopen_after_both_closed.count ?? null,
    lost_writes: r.reopen_after_both_closed.ok ? expectedRows - r.reopen_after_both_closed.count : null,
  }
  out.candidates[candidate] = r
  console.log(candidate, JSON.stringify(r))
  rmSync(target, { recursive: true, force: true })
}
out.candidates.graphology = { note: 'not applicable: the graph lives in one process; a second process loads its own copy from the JSON file' }
writeOut('concurrency', out)
