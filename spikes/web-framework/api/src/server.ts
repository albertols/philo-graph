import { readFileSync } from 'node:fs'
import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { DEFAULT_LANG, entityRecordListSchema, entitySummarySchema, isLang, localize, type Lang } from '@spike/shared'

const dataUrl = new URL('../data/entities.json', import.meta.url)
// Validated once at start: a malformed record stops the process instead of reaching a page.
const records = entityRecordListSchema.parse(JSON.parse(readFileSync(dataUrl, 'utf8')))

// Only for the build-at-scale measurement: EXTRA_ENTITIES=500 adds 500 copies of the last record
// under generated ids, so that the candidates have 1,500 more pages to prerender.
const template = records[records.length - 1]
for (let i = 1; template && i <= Number(process.env.EXTRA_ENTITIES ?? 0); i++) {
  const id = `synthetic-${String(i).padStart(4, '0')}`
  records.push({ ...template, id, slug: id })
}

function langOf(value: string | undefined): Lang {
  return isLang(value) ? value : DEFAULT_LANG
}

const app = new Hono()

// The web candidates run on other ports, and the browser calls this API from the explorer.
app.use('/api/*', cors())

app.get('/api/health', (c) => c.json({ ok: true }))

app.get('/api/entities', (c) => {
  const lang = langOf(c.req.query('lang'))
  return c.json(records.map((r) => entitySummarySchema.parse(localize(r, lang))))
})

app.get('/api/entities/:id', (c) => {
  const lang = langOf(c.req.query('lang'))
  const record = records.find((r) => r.id === c.req.param('id'))
  if (!record) return c.json({ error: 'not_found' }, 404)
  return c.json(localize(record, lang))
})

const port = Number(process.env.PORT ?? 4300)
serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }, (info) => {
  console.log(`api listening on http://127.0.0.1:${info.port}`)
})
