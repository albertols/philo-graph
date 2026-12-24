// Checks the entity pages the way a crawler without JavaScript sees them: a plain HTTP GET.
//
//   node html-check.mjs <baseUrl> [apiBase]
//
// For every language and every entity the API lists, the HTML source must contain
// <html lang>, the localized name, the three texts, and one hreflang link per language.
// Exit code 1 if any page fails.
const baseUrl = process.argv[2]
const apiBase = process.argv[3] ?? 'http://127.0.0.1:4300'
if (!baseUrl) {
  console.error('usage: node html-check.mjs <baseUrl> [apiBase]')
  process.exit(2)
}
const LANGS = ['en', 'es', 'fr']

/** Servers escape apostrophes and quotes differently (&#x27; / &#39; / &quot;): compare decoded text. */
function decodeEntities(html) {
  return html
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

const pages = []
for (const lang of LANGS) {
  const list = await (await fetch(`${apiBase}/api/entities?lang=${lang}`)).json()
  for (const summary of list) {
    const entity = await (await fetch(`${apiBase}/api/entities/${summary.id}?lang=${lang}`)).json()
    const path = `/${lang}/${entity.type}s/${entity.slug}`
    const res = await fetch(`${baseUrl}${path}`, { redirect: 'manual' })
    const html = decodeEntities(await res.text())
    const problems = []
    if (res.status !== 200) problems.push(`status ${res.status}`)
    if (!new RegExp(`<html[^>]*\\slang="${lang}"`, 'i').test(html)) problems.push('<html lang> missing or wrong')
    if (!html.includes(entity.name)) problems.push('name not in the HTML source')
    for (const depth of ['intro', 'medium', 'deep']) {
      if (!html.includes(entity.text[depth])) problems.push(`${depth} text not in the HTML source`)
    }
    for (const alt of LANGS) {
      const link = new RegExp(`<link[^>]*rel="alternate"[^>]*hreflang="${alt}"[^>]*href="[^"]*/${alt}/${entity.type}s/${entity.slug}"`, 'i')
      if (!link.test(html)) problems.push(`hreflang link for ${alt} missing`)
    }
    pages.push({ path, status: res.status, htmlBytes: html.length, ok: problems.length === 0, problems })
  }
}

const failed = pages.filter((p) => !p.ok)
console.log(JSON.stringify({ baseUrl, pagesChecked: pages.length, pagesOk: pages.length - failed.length, pages }, null, 2))
process.exit(failed.length ? 1 : 0)
