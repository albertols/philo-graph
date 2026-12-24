// Child for the concurrency test.
// usage: node src/concurrency-child.mjs <candidate> <role> <path>
// roles: hold (opens read-write and stays open, driven over stdin), read, read-ro, write
import path from 'node:path'
import readline from 'node:readline'

const [candidate, role, target] = process.argv.slice(2)
const say = (o) => console.log('MSG ' + JSON.stringify(o))
const first = (e) => String(e.message || e).split('\n')[0].slice(0, 300)
const newId = `concurrency-test-${process.pid}`

async function adapter() {
  if (candidate === 'pglite') {
    const { PGlite } = await import('@electric-sql/pglite')
    const { extensions } = await import('./candidates/pglite.mjs')
    const db = await PGlite.create(target, { extensions })
    return {
      count: async () => (await db.query('select count(*)::int c from nodes')).rows[0].c,
      write: () => db.query(`insert into nodes (id, type, label, year, summary_en, summary_es, summary_fr) values ($1, 'concept', 'Concurrency Test', 2026, '', '', '')`, [newId]),
      close: () => db.close(),
    }
  }
  if (candidate === 'sqlite') {
    const { DatabaseSync } = await import('node:sqlite')
    const db = new DatabaseSync(path.join(target, 'graph.sqlite'), { readOnly: role === 'read-ro' })
    db.exec('PRAGMA busy_timeout = 2000')
    return {
      count: async () => db.prepare('select count(*) c from nodes').get().c,
      write: async () => db.prepare(`insert into nodes (id, type, label, year, summary_en, summary_es, summary_fr, label_norm) values (?, 'concept', 'Concurrency Test', 2026, '', '', '', 'concurrency test')`).run(newId),
      close: async () => db.close(),
    }
  }
  const moduleName = candidate === 'lbug' ? 'lbug' : '@ladybugdb/core'
  const lbug = (await import(moduleName)).default
  const db = new lbug.Database(path.join(target, 'graph.lbug'), undefined, undefined, role === 'read-ro')
  const conn = new lbug.Connection(db)
  const all = async (cypher) => {
    let r = await conn.query(cypher)
    if (Array.isArray(r)) r = r[r.length - 1]
    return r.getAll()
  }
  if (candidate === 'ladybug-core') {
    // a table with FTS indexes can only be written by a session that has the extension loaded
    const { home } = await import('./candidates/ladybug-core.mjs')
    await all(`CALL home_directory='${home}'`)
    await all('LOAD fts').catch(() => {})
  }
  return {
    count: async () => Number((await all('MATCH (n:Node) RETURN count(*) AS c'))[0].c),
    write: () => all(`CREATE (:Node {id: '${newId}', type: 'concept', label: 'Concurrency Test', year: 2026, summary_en: '', summary_es: '', summary_fr: '', label_norm: 'concurrency test'})`),
    close: () => db.close(),
  }
}

let a
try {
  a = await adapter()
} catch (e) {
  say({ step: 'open', ok: false, error: first(e) })
  process.exit(0)
}
if (role === 'hold') {
  say({ step: 'open', ok: true, count: await a.count() })
  const rl = readline.createInterface({ input: process.stdin })
  for await (const line of rl) {
    if (line === 'check') {
      try {
        say({ step: 'check', ok: true, count: await a.count() })
      } catch (e) {
        say({ step: 'check', ok: false, error: first(e) })
      }
    } else if (line === 'write') {
      try {
        await a.write()
        say({ step: 'write', ok: true, count: await a.count() })
      } catch (e) {
        say({ step: 'write', ok: false, error: first(e) })
      }
    } else if (line === 'quit') break
  }
  try {
    await a.close()
    say({ step: 'close', ok: true })
  } catch (e) {
    say({ step: 'close', ok: false, error: first(e) })
  }
  process.exit(0)
}
try {
  if (role === 'write') {
    await a.write()
    say({ step: 'write', ok: true, count: await a.count() })
  } else say({ step: 'read', ok: true, count: await a.count() })
} catch (e) {
  say({ step: role, ok: false, error: first(e) })
}
try {
  await a.close()
} catch {}
process.exit(0)
