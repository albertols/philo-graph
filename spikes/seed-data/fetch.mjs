#!/usr/bin/env node
// Seed-data spike: 32 thinkers from Wikidata, Wikipedia (en/es/fr) and Wikimedia Commons.
// Plain Node >= 22, no dependencies.  Usage:  node fetch.mjs [--refresh]
//
//   --refresh   ignore the on-disk HTTP cache in .cache/ and refetch everything
//
// Output: seed.json and thumbs/<slug>.<ext> next to this file.

import { mkdir, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const CACHE = join(ROOT, '.cache');
const THUMBS = join(ROOT, 'thumbs');
const OUT = join(ROOT, 'seed.json');
const REFRESH = process.argv.includes('--refresh');

// Generic on purpose: no name, e-mail, handle or repository URL goes into any request.
const UA = 'kg-seed-script/0.1 (educational knowledge-graph prototype)';
const LANGS = ['en', 'es', 'fr'];
const MIN_GAP_MS = 220; // one request at a time, at least 220 ms apart: < 5 requests per second
const MAX_RETRIES = 5;
const THUMB_WIDTH = 256;

const WD_API = 'https://www.wikidata.org/w/api.php';
const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
const summaryUrl = (lang, title) =>
  `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`;

// ---------------------------------------------------------------------------
// The set.  `born` is a hand-written expectation used only to check that the
// search hit is the right person; it is never copied into the dataset.
// ---------------------------------------------------------------------------
const THINKERS = [
  { slug: 'whitehead', name: 'Alfred North Whitehead', born: 1861 },
  { slug: 'freud', name: 'Sigmund Freud', born: 1856 },
  { slug: 'ortega-y-gasset', name: 'José Ortega y Gasset', born: 1883 },
  { slug: 'sartre', name: 'Jean-Paul Sartre', born: 1905 },
  { slug: 'camus', name: 'Albert Camus', born: 1913 },
  { slug: 'escohotado', name: 'Antonio Escohotado', born: 1941 },
  { slug: 'heidegger', name: 'Martin Heidegger', born: 1889 },
  { slug: 'nietzsche', name: 'Friedrich Nietzsche', born: 1844 },
  { slug: 'plato', name: 'Plato', born: -427 },
  { slug: 'popper', name: 'Karl Popper', born: 1902 },
  { slug: 'hume', name: 'David Hume', born: 1711 },
  { slug: 'locke', name: 'John Locke', born: 1632 },
  { slug: 'darwin', name: 'Charles Darwin', born: 1809 },
  { slug: 'foucault', name: 'Michel Foucault', born: 1926 },
  { slug: 'chomsky', name: 'Noam Chomsky', born: 1928 },
  { slug: 'marx', name: 'Karl Marx', born: 1818 },
  { slug: 'kant', name: 'Immanuel Kant', born: 1724 },
  { slug: 'hegel', name: 'Georg Wilhelm Friedrich Hegel', born: 1770 },
  { slug: 'marcuse', name: 'Herbert Marcuse', born: 1898 },
  { slug: 'socrates', name: 'Socrates', born: -470 },
  { slug: 'aristotle', name: 'Aristotle', born: -384 },
  { slug: 'descartes', name: 'René Descartes', born: 1596 },
  { slug: 'spinoza', name: 'Baruch Spinoza', born: 1632 },
  { slug: 'leibniz', name: 'Gottfried Wilhelm Leibniz', born: 1646 },
  { slug: 'schopenhauer', name: 'Arthur Schopenhauer', born: 1788 },
  { slug: 'kierkegaard', name: 'Søren Kierkegaard', born: 1813 },
  { slug: 'husserl', name: 'Edmund Husserl', born: 1859 },
  { slug: 'wittgenstein', name: 'Ludwig Wittgenstein', born: 1889 },
  { slug: 'russell', name: 'Bertrand Russell', born: 1872 },
  { slug: 'beauvoir', name: 'Simone de Beauvoir', born: 1908 },
  { slug: 'arendt', name: 'Hannah Arendt', born: 1906 },
  { slug: 'adorno', name: 'Theodor W. Adorno', born: 1903 },
];

// Editorial checklist, hand-written, NOT a source: textbook influences among the 32
// ([A, B] = A influenced B).  Used only to measure what Wikidata is missing.
// `teacher: true` marks pairs with a direct teacher/student or supervisor relation.
const EXPECTED_INFLUENCES = [
  ['socrates', 'plato', { teacher: true }],
  ['plato', 'aristotle', { teacher: true }],
  ['husserl', 'heidegger', { teacher: true }],
  ['heidegger', 'arendt', { teacher: true }],
  ['heidegger', 'marcuse', { teacher: true }],
  ['russell', 'wittgenstein', { teacher: true }],
  ['whitehead', 'russell', { teacher: true }],
  ['descartes', 'spinoza'],
  ['descartes', 'leibniz'],
  ['descartes', 'locke'],
  ['locke', 'hume'],
  ['hume', 'kant'],
  ['leibniz', 'kant'],
  ['kant', 'hegel'],
  ['kant', 'schopenhauer'],
  ['hegel', 'marx'],
  ['hegel', 'kierkegaard'],
  ['schopenhauer', 'nietzsche'],
  ['schopenhauer', 'wittgenstein'],
  ['schopenhauer', 'freud'],
  ['nietzsche', 'heidegger'],
  ['nietzsche', 'foucault'],
  ['nietzsche', 'camus'],
  ['nietzsche', 'freud'],
  ['kierkegaard', 'heidegger'],
  ['kierkegaard', 'sartre'],
  ['husserl', 'sartre'],
  ['heidegger', 'sartre'],
  ['heidegger', 'foucault'],
  ['sartre', 'beauvoir'],
  ['hegel', 'sartre'],
  ['marx', 'sartre'],
  ['marx', 'marcuse'],
  ['freud', 'marcuse'],
  ['hegel', 'marcuse'],
  ['marx', 'adorno'],
  ['hegel', 'adorno'],
  ['hume', 'popper'],
  ['kant', 'popper'],
  ['kant', 'husserl'],
  ['descartes', 'husserl'],
  ['husserl', 'ortega-y-gasset'],
  ['nietzsche', 'ortega-y-gasset'],
  ['kant', 'arendt'],
  ['plato', 'whitehead'],
  ['hume', 'russell'],
  ['spinoza', 'hegel'],
  ['aristotle', 'heidegger'],
  ['descartes', 'chomsky'],
  ['darwin', 'freud'],
];

// ---------------------------------------------------------------------------
// HTTP: throttle, retry with back-off, on-disk cache
// ---------------------------------------------------------------------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const net = { startedAt: new Date().toISOString(), requests: 0, cacheHits: 0, retries: 0, byHost: {}, retryLog: [], firstFetch: null, lastFetch: null };
let lastStart = 0;

async function throttle() {
  const wait = lastStart + MIN_GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastStart = Date.now();
}

function noteFetchTime(iso) {
  if (!net.firstFetch || iso < net.firstFetch) net.firstFetch = iso;
  if (!net.lastFetch || iso > net.lastFetch) net.lastFetch = iso;
}

class RefusedError extends Error {}

const TRANSIENT_API_ERRORS = ['too-busy', 'maxlag', 'ratelimited', 'readonly', 'internal_api_error', 'timeout'];

function apiError(body) {
  if (typeof body !== 'string' || !body.startsWith('{') || !body.includes('"error"')) return null;
  try {
    return JSON.parse(body).error ?? null;
  } catch {
    return null;
  }
}

async function request(url, { binary = false } = {}) {
  const key = createHash('sha1').update(url).digest('hex');
  const metaFile = join(CACHE, `${key}.json`);
  const binFile = join(CACHE, `${key}.bin`);
  if (!REFRESH) {
    try {
      const cached = JSON.parse(await readFile(metaFile, 'utf8'));
      const body = binary && cached.status === 200 ? await readFile(binFile) : cached.body;
      if (!binary && cached.status === 200 && apiError(body)) throw new Error('cached API error, refetch');
      net.cacheHits++;
      noteFetchTime(cached.fetchedAt);
      return { ...cached, body, fromCache: true };
    } catch {
      /* cache miss */
    }
  }
  const host = new URL(url).host;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    await throttle();
    let res;
    try {
      res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: binary ? 'image/*' : 'application/json' },
        signal: AbortSignal.timeout(60_000),
      });
    } catch (err) {
      net.retries++;
      net.retryLog.push({ host, reason: `network error: ${err.message}`, attempt });
      await sleep(Math.min(30_000, 1000 * 2 ** attempt));
      continue;
    }
    net.requests++;
    net.byHost[host] = (net.byHost[host] ?? 0) + 1;
    if (res.status === 429 || res.status >= 500) {
      const retryAfter = Number(res.headers.get('retry-after'));
      const wait = Math.min(60_000, retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** attempt);
      const snippet = stripHtml(await res.text().catch(() => ''))?.slice(0, 240) ?? null;
      net.retries++;
      net.retryLog.push({ host, reason: `HTTP ${res.status}`, attempt, waitMs: wait, retryAfterHeader: res.headers.get('retry-after'), at: new Date().toISOString(), requestNumber: net.requests, body: snippet });
      await sleep(wait);
      continue;
    }
    if (res.status === 403) {
      const text = await res.text().catch(() => '');
      throw new RefusedError(
        `HTTP 403 from ${host} with the generic User-Agent. Stopping; no contact details are added.\n${text.slice(0, 400)}`,
      );
    }
    const entry = { url, status: res.status, fetchedAt: new Date().toISOString(), contentType: res.headers.get('content-type') };
    noteFetchTime(entry.fetchedAt);
    if (binary && res.status === 200) {
      const buf = Buffer.from(await res.arrayBuffer());
      await writeFile(binFile, buf);
      await writeFile(metaFile, JSON.stringify({ ...entry, bytes: buf.length }));
      return { ...entry, body: buf, fromCache: false };
    }
    entry.body = await res.text();
    // The Action API reports some failures as HTTP 200 with an "error" object in the body.
    const err = res.status === 200 ? apiError(entry.body) : null;
    if (err && TRANSIENT_API_ERRORS.some((c) => String(err.code).includes(c))) {
      const wait = Math.min(60_000, 2000 * 2 ** attempt);
      net.retries++;
      net.retryLog.push({ host, reason: `HTTP 200 with API error "${err.code}"`, attempt, waitMs: wait });
      await sleep(wait);
      continue;
    }
    if (err) throw new Error(`API error for ${url}: ${JSON.stringify(err).slice(0, 300)}`);
    if (res.status === 200 || res.status === 404) await writeFile(metaFile, JSON.stringify(entry));
    return { ...entry, fromCache: false };
  }
  throw new Error(`Gave up after ${MAX_RETRIES + 1} attempts: ${url}`);
}

async function getJson(url) {
  const r = await request(url);
  if (r.status === 404) return { status: 404, json: null, fetchedAt: r.fetchedAt };
  if (r.status !== 200) throw new Error(`HTTP ${r.status} for ${url}: ${String(r.body).slice(0, 200)}`);
  const json = JSON.parse(r.body);
  return { status: 200, json, fetchedAt: r.fetchedAt };
}

const qs = (params) => new URLSearchParams(params).toString();

// ---------------------------------------------------------------------------
// Wikidata helpers
// ---------------------------------------------------------------------------
async function wbGetEntities(ids, props) {
  const out = {};
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const { json } = await getJson(
      `${WD_API}?${qs({
        action: 'wbgetentities',
        ids: chunk.join('|'),
        props,
        languages: [...LANGS, 'mul'].join('|'),
        sitefilter: LANGS.map((l) => `${l}wiki`).join('|'),
        format: 'json',
      })}`,
    );
    Object.assign(out, json.entities);
  }
  return out;
}

async function wbSearch(name) {
  const { json } = await getJson(
    `${WD_API}?${qs({ action: 'wbsearchentities', search: name, language: 'en', uselang: 'en', type: 'item', limit: '5', format: 'json' })}`,
  );
  return json.search.map((s) => ({ qid: s.id, label: s.label ?? null, description: s.description ?? null }));
}

const liveStatements = (entity, prop) => (entity.claims?.[prop] ?? []).filter((s) => s.rank !== 'deprecated');

// "Best" statements the way Wikidata's truthy view picks them: preferred rank if any, else normal.
function bestStatements(entity, prop) {
  const live = liveStatements(entity, prop);
  const preferred = live.filter((s) => s.rank === 'preferred');
  return preferred.length ? preferred : live;
}

const itemId = (stmt) => (stmt.mainsnak.snaktype === 'value' ? stmt.mainsnak.datavalue.value.id : null);
const itemIds = (entity, prop) => [...new Set(liveStatements(entity, prop).map(itemId).filter(Boolean))];

const PRECISION = { 6: 'millennium', 7: 'century', 8: 'decade', 9: 'year', 10: 'month', 11: 'day' };
const Q_JULIAN = 'Q1985786';
const Q_GREGORIAN = 'Q1985727';
const Q_CIRCA = 'Q5727902';

function parseTime(v) {
  const m = /^([+-])(\d+)-(\d\d)-(\d\d)T/.exec(v.time);
  if (!m) return null;
  const year = (m[1] === '-' ? -1 : 1) * Number(m[2]);
  const calendarQid = v.calendarmodel.split('/').pop();
  return {
    year,
    month: v.precision >= 10 ? Number(m[3]) : null,
    day: v.precision >= 11 ? Number(m[4]) : null,
    precision: PRECISION[v.precision] ?? `wikidata-${v.precision}`,
    calendar: calendarQid === Q_JULIAN ? 'julian' : calendarQid === Q_GREGORIAN ? 'gregorian' : calendarQid,
    raw: v.time,
  };
}

function dateStatement(stmt) {
  if (stmt.mainsnak.snaktype !== 'value') return { unknown: true, snaktype: stmt.mainsnak.snaktype, rank: stmt.rank };
  const t = parseTime(stmt.mainsnak.datavalue.value);
  const quals = stmt.qualifiers ?? {};
  const circa = (quals.P1480 ?? []).some((q) => q.snaktype === 'value' && q.datavalue.value.id === Q_CIRCA);
  const bound = (p) => {
    const q = (quals[p] ?? []).find((x) => x.snaktype === 'value');
    return q ? parseTime(q.datavalue.value)?.year ?? null : null;
  };
  return { ...t, circa, earliestYear: bound('P1319'), latestYear: bound('P1326'), rank: stmt.rank, references: (stmt.references ?? []).length };
}

const displayYear = (y) => (y == null ? null : y < 0 ? `${-y} BCE` : `${y}`);

// Human-readable date that does not claim more precision than the statement has.
function displayDate(d) {
  if (d.unknown) return 'unknown';
  const era = d.year < 0 ? ' BCE' : '';
  const abs = Math.abs(d.year);
  let text;
  if (d.earliestYear != null && d.latestYear != null && d.earliestYear !== d.latestYear) text = `${Math.abs(d.earliestYear)}/${Math.abs(d.latestYear)}${d.earliestYear < 0 ? ' BCE' : ''}`;
  else if (d.precision === 'decade') text = `${Math.floor(abs / 10) * 10}s${era}`;
  // Century and millennium values are shown as a rough year: which century "-0400" names is read both ways.
  else if (d.precision === 'century' || d.precision === 'millennium') return `c. ${abs}${era}`;
  else text = `${abs}${era}`;
  return `${d.circa ? 'c. ' : ''}${text}`;
}

const isApproximate = (d) => Boolean(d.unknown || d.circa || !['day', 'month', 'year'].includes(d.precision) || (d.earliestYear != null && d.latestYear != null && d.earliestYear !== d.latestYear));

// One date per property for the node, every other live value kept under `alternatives`.
function pickDate(entity, prop) {
  const live = liveStatements(entity, prop).map(dateStatement);
  if (!live.length) return null;
  const best = bestStatements(entity, prop).map(dateStatement);
  // among the best-ranked values prefer the most precise one that has a value
  const known = best.filter((d) => !d.unknown);
  const order = ['day', 'month', 'year', 'decade', 'century', 'millennium'];
  known.sort((a, b) => order.indexOf(a.precision) - order.indexOf(b.precision));
  const chosen = known[0] ?? best[0];
  const distinctYears = [...new Set(live.filter((d) => !d.unknown).map((d) => d.year))];
  return {
    ...chosen,
    display: displayDate(chosen),
    approximate: isApproximate(chosen),
    property: prop,
    liveStatements: live.length,
    distinctYears,
    alternatives: live.filter((d) => d !== chosen && !(d.year === chosen.year && d.precision === chosen.precision && d.calendar === chosen.calendar)),
  };
}

function parseReferences(stmt) {
  return (stmt.references ?? []).map((ref) => {
    const snaks = ref.snaks ?? {};
    const vals = (p) => (snaks[p] ?? []).filter((s) => s.snaktype === 'value').map((s) => s.datavalue.value);
    return {
      urls: vals('P854'),
      statedIn: vals('P248').map((v) => v.id),
      importedFromWikimediaProject: vals('P143').map((v) => v.id),
      wikimediaImportUrls: vals('P4656'),
      otherProperties: Object.keys(snaks).filter((p) => !['P854', 'P248', 'P143', 'P4656', 'P813'].includes(p)),
    };
  });
}

// url > stated_in > other > wikimedia_import > none
function referenceQuality(refs) {
  if (!refs.length) return 'none';
  if (refs.some((r) => r.urls.length)) return 'url';
  if (refs.some((r) => r.statedIn.length)) return 'stated_in';
  if (refs.every((r) => (r.importedFromWikimediaProject.length || r.wikimediaImportUrls.length) && !r.otherProperties.length)) return 'wikimedia_import';
  return 'other';
}

function itemStatements(entity, prop) {
  const seen = new Map();
  for (const stmt of liveStatements(entity, prop)) {
    const qid = itemId(stmt);
    if (!qid) continue;
    const references = parseReferences(stmt);
    const rec = {
      qid,
      statementId: stmt.id,
      rank: stmt.rank,
      hasReference: references.length > 0,
      referenceUrls: [...new Set(references.flatMap((r) => r.urls))],
      referenceQuality: referenceQuality(references),
      references,
    };
    if (seen.has(qid)) {
      // same value stated twice on one item: merge so that one edge comes out
      const prev = seen.get(qid);
      prev.references.push(...references);
      prev.hasReference = prev.references.length > 0;
      prev.referenceUrls = [...new Set(prev.references.flatMap((r) => r.urls))];
      prev.referenceQuality = referenceQuality(prev.references);
      prev.duplicateStatements = (prev.duplicateStatements ?? 1) + 1;
    } else seen.set(qid, rec);
  }
  return [...seen.values()];
}

function pickText(map) {
  const text = {};
  const source = {};
  for (const l of LANGS) {
    if (map?.[l]) [text[l], source[l]] = [map[l].value, l];
    else if (map?.mul) [text[l], source[l]] = [map.mul.value, 'mul'];
    else [text[l], source[l]] = [null, null];
  }
  return { text, source };
}

// ---------------------------------------------------------------------------
// Small text helpers
// ---------------------------------------------------------------------------
const ASCII_MAP = { ß: 'ss', ø: 'o', Ø: 'O', æ: 'ae', Æ: 'AE', œ: 'oe', Œ: 'OE', đ: 'd', Đ: 'D', ł: 'l', Ł: 'L', þ: 'th', Þ: 'Th', ð: 'd' };

function slugify(s) {
  let out = String(s ?? '')
    .replace(/[ßøØæÆœŒđĐłŁþÞð]/g, (c) => ASCII_MAP[c])
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`´]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (out.length > 70) out = out.slice(0, 70).replace(/-[^-]*$/, '');
  return out;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', copy: '©' };

function stripHtml(html) {
  if (html == null) return null;
  return String(html)
    .replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

// Width and height from the bytes of a PNG, JPEG, GIF or WebP file (no dependency).
function imageSize(buf) {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), format: 'png' };
  if (buf.length > 10 && buf.toString('ascii', 0, 3) === 'GIF') return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8), format: 'gif' };
  if (buf.length > 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return { width: null, height: null, format: 'webp' };
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      if (marker === 0xff) { i++; continue; }
      if (marker >= 0xd0 && marker <= 0xd9) { i += 2; continue; }
      const len = buf.readUInt16BE(i + 2);
      const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
      if (isSof) return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5), format: 'jpeg' };
      i += 2 + len;
    }
    return { width: null, height: null, format: 'jpeg' };
  }
  return { width: null, height: null, format: null };
}

// Matches the English label of a Wikidata class that denotes a text ("written work", "Platonic dialogue", ...).
const TEXT_CLASS = /\b(work|dialogue|article|monograph|book|thesis|letter|apologia|manifesto|text|lecture|literature|edition|redaction|volume|essay|treatise|novel|play|pamphlet|speech|poem|autobiography)\b/i;

// Commons categories that say why a file is in the public domain.
const LICENCE_CATEGORY = /^(PD|CC|Public domain|Author died|Works copyrighted|GFDL|FAL|Flickr images reviewed|No known)/i;
const PD_BY_AGE = /^(PD[- ]old|PD-Art|Author died|PD US expired|PD-anon-70)/i;
const PD_BY_COUNTRY = /^PD[- ](US|UK|[A-Z][a-z]+)\b/;

function pdBasis(categories) {
  const cats = categories.filter((c) => !/missing SDC/i.test(c)); // maintenance categories say nothing about the basis
  if (cats.some((c) => PD_BY_AGE.test(c))) return 'age';
  if (cats.some((c) => PD_BY_COUNTRY.test(c) && !/^PD[- ](Old|Art|Self|Mark)/i.test(c))) return 'country-specific';
  return 'unstated';
}

// ---------------------------------------------------------------------------
// Licence gate for images: only public domain, CC0, CC BY and CC BY-SA pass.
// ---------------------------------------------------------------------------
function classifyLicence(shortName, code) {
  const s = (shortName ?? '').trim();
  const c = (code ?? '').trim().toLowerCase();
  if (!s && !c) return { accepted: false, family: 'unreadable', reason: 'licence could not be read from Commons extmetadata' };
  const sl = s.toLowerCase();
  if (c === 'cc0' || /^cc0\b/.test(sl) || /^cc[- ]zero/.test(sl)) return { accepted: true, family: 'CC0' };
  if (c === 'pd' || /^pd([- ]|$)/.test(c) || /public domain/.test(sl) || /^pd([- ]|$)/.test(sl)) return { accepted: true, family: 'public domain' };
  const cc = /^cc[- ]by((?:[- ](?:sa|nc|nd))*)(?=[- ]|$)/.exec(sl) ?? /^cc-by((?:-(?:sa|nc|nd))*)(?=-|$)/.exec(c);
  if (cc) {
    const mods = cc[1].split(/[- ]/).filter(Boolean);
    if (mods.includes('nc') || mods.includes('nd')) return { accepted: false, family: `CC BY-${mods.join('-').toUpperCase()}`, reason: `licence "${s || c}" has a non-commercial or no-derivatives clause` };
    return { accepted: true, family: mods.includes('sa') ? 'CC BY-SA' : 'CC BY' };
  }
  return { accepted: false, family: s || c, reason: `licence "${s || c}" is not public domain, CC0, CC BY or CC BY-SA` };
}

// Network numbers of every run that touched the network are kept in .cache/runs.jsonl, so the
// cost of the cold fetch stays visible in seed.json after later, fully cached runs.
async function recordRun() {
  const file = join(CACHE, 'runs.jsonl');
  const thisRun = { startedAt: net.startedAt, durationSeconds: Math.round((Date.now() - Date.parse(net.startedAt)) / 1000), minGapMs: MIN_GAP_MS, requests: net.requests, cacheHits: net.cacheHits, retries: net.retries, waitedOnRetrySeconds: Math.round(net.retryLog.reduce((a, r) => a + (r.waitMs ?? 0), 0) / 1000), byHost: net.byHost, retryLog: net.retryLog };
  let previous = [];
  try {
    previous = (await readFile(file, 'utf8')).split('\n').filter(Boolean).map((l) => JSON.parse(l));
  } catch {
    /* first run */
  }
  const runs = net.requests > 0 ? [...previous, thisRun] : previous;
  if (net.requests > 0) await writeFile(file, runs.map((r) => JSON.stringify(r)).join('\n') + '\n');
  return { note: 'runsWithNetwork lists every run that made at least one HTTP request (kept in .cache/runs.jsonl)', thisRun: { ...thisRun, retryLog: undefined }, runsWithNetwork: runs };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  await mkdir(CACHE, { recursive: true });
  await mkdir(THUMBS, { recursive: true });
  const log = (...a) => console.error(...a);

  // 1. Resolve names to QIDs -------------------------------------------------
  log('1/6 resolving 32 names on Wikidata');
  const candidates = {};
  for (const t of THINKERS) candidates[t.slug] = await wbSearch(t.name);

  const ENTITY_PROPS = 'labels|descriptions|claims|sitelinks';
  const firstHits = THINKERS.map((t) => candidates[t.slug][0]?.qid).filter(Boolean);
  const full = await wbGetEntities([...new Set(firstHits)], ENTITY_PROPS);

  const checkPerson = (t, entity) => {
    const isHuman = itemIds(entity, 'P31').includes('Q5');
    const years = liveStatements(entity, 'P569').map(dateStatement).filter((d) => !d.unknown).map((d) => d.year);
    const tolerance = t.born < 0 ? 3 : 0;
    const birthYearMatch = years.some((y) => Math.abs(y - t.born) <= tolerance);
    return { isHuman, birthYearExpected: t.born, birthYearsFound: [...new Set(years)], birthYearTolerance: tolerance, birthYearMatch, ok: isHuman && birthYearMatch };
  };

  const resolved = [];
  for (const t of THINKERS) {
    let hit = null;
    const rejectedCandidates = [];
    for (const [rank, cand] of candidates[t.slug].entries()) {
      if (!full[cand.qid]) Object.assign(full, await wbGetEntities([cand.qid], ENTITY_PROPS));
      const checks = checkPerson(t, full[cand.qid]);
      if (checks.ok) { hit = { cand, rank, checks }; break; }
      rejectedCandidates.push({ qid: cand.qid, label: cand.label, description: cand.description, checks });
    }
    if (!hit) throw new Error(`No search hit for "${t.name}" passed the person check: ${JSON.stringify(rejectedCandidates)}`);
    resolved.push({ ...t, qid: hit.cand.qid, entity: full[hit.cand.qid], resolution: { query: t.name, method: 'wbsearchentities (en), then checked: instance of human (Q5) and expected birth year', searchRank: hit.rank + 1, searchLabel: hit.cand.label, searchDescription: hit.cand.description, checks: hit.checks, rejectedCandidates } });
  }
  const bySlug = Object.fromEntries(resolved.map((t) => [t.slug, t]));
  const thinkerQids = new Set(resolved.map((t) => t.qid));
  if (thinkerQids.size !== THINKERS.length) throw new Error('Two names resolved to the same QID');

  // 2. Read the statements we need ---------------------------------------------
  log('2/6 reading statements');
  for (const t of resolved) {
    const e = t.entity;
    t.movements = itemStatements(e, 'P135');
    t.influencedBy = itemStatements(e, 'P737');
    t.studentOf = itemStatements(e, 'P1066');
    // The next three are only used to cross-check P1066; no edges are built from them.
    t.students = itemStatements(e, 'P802');
    t.doctoralAdvisors = itemStatements(e, 'P184');
    t.doctoralStudents = itemStatements(e, 'P185');
    t.notableWorks = itemStatements(e, 'P800');
    t.fields = itemStatements(e, 'P101');
    const p18 = bestStatements(e, 'P18').filter((s) => s.mainsnak.snaktype === 'value');
    t.imageFile = p18[0]?.mainsnak.datavalue.value ?? null;
    t.imageStatements = liveStatements(e, 'P18').length;
  }

  // 3. Secondary entities: schools, works, fields, outside targets, reference sources
  log('3/6 fetching schools, works and labels of linked items');
  const schoolQids = [...new Set(resolved.flatMap((t) => t.movements.map((s) => s.qid)))];
  const workQids = [...new Set(resolved.flatMap((t) => t.notableWorks.map((s) => s.qid)))];
  const secondary = await wbGetEntities([...new Set([...schoolQids, ...workQids])], 'labels|descriptions|claims');

  const labelOnly = new Set();
  for (const t of resolved) {
    for (const s of [...t.influencedBy, ...t.studentOf, ...t.students, ...t.fields]) if (!thinkerQids.has(s.qid)) labelOnly.add(s.qid);
    for (const s of [...t.influencedBy, ...t.studentOf, ...t.movements, ...t.notableWorks]) for (const r of s.references) for (const q of [...r.statedIn, ...r.importedFromWikimediaProject]) labelOnly.add(q);
  }
  for (const q of [...schoolQids, ...workQids]) for (const c of itemIds(secondary[q], 'P31')) labelOnly.add(c);
  for (const q of Object.keys(secondary)) labelOnly.delete(q);
  const labels = await wbGetEntities([...labelOnly], 'labels');
  const enLabel = (qid) => {
    const e = secondary[qid] ?? labels[qid] ?? full[qid];
    return e?.labels?.en?.value ?? e?.labels?.mul?.value ?? null;
  };

  // 4. Nodes -----------------------------------------------------------------
  const usedSlugs = new Map(resolved.map((t) => [t.slug, t.qid]));
  const uniqueSlug = (base, type, qid) => {
    let slug = base || qid.toLowerCase();
    if (usedSlugs.has(slug)) slug = `${slug}-${type}`;
    if (usedSlugs.has(slug)) slug = `${slug}-${qid.toLowerCase()}`;
    usedSlugs.set(slug, qid);
    return slug;
  };

  const nodes = [];
  for (const t of resolved) {
    const e = t.entity;
    const lab = pickText(e.labels);
    const desc = pickText(e.descriptions);
    const refShape = (s) => ({ qid: s.qid, label: enLabel(s.qid), inDataset: thinkerQids.has(s.qid), rank: s.rank, hasReference: s.hasReference, referenceUrls: s.referenceUrls, referenceQuality: s.referenceQuality, references: s.references });
    nodes.push({
      id: t.qid,
      type: 'thinker',
      slug: t.slug,
      label: lab.text,
      labelSource: lab.source,
      description: desc.text,
      birth: pickDate(e, 'P569'),
      death: pickDate(e, 'P570'),
      movements: t.movements.map((s) => s.qid),
      fields: t.fields.map((s) => ({ qid: s.qid, label: pickText((labels[s.qid] ?? secondary[s.qid] ?? full[s.qid])?.labels).text })),
      notableWorks: t.notableWorks.map((s) => s.qid),
      influencedBy: t.influencedBy.map(refShape),
      studentOf: t.studentOf.map(refShape),
      image: t.imageFile ? { file: t.imageFile, statements: t.imageStatements } : null,
      wikipedia: Object.fromEntries(LANGS.map((l) => [l, e.sitelinks?.[`${l}wiki`]?.title ?? null])),
      wikidataUrl: `https://www.wikidata.org/wiki/${t.qid}`,
      resolution: t.resolution,
    });
  }

  const instanceOf = (qid) => itemIds(secondary[qid], 'P31').map((c) => ({ qid: c, label: enLabel(c) }));

  for (const qid of schoolQids) {
    const e = secondary[qid];
    const lab = pickText(e.labels);
    const desc = pickText(e.descriptions);
    nodes.push({
      id: qid,
      type: 'school',
      slug: uniqueSlug(slugify(lab.text.en ?? lab.text.es ?? lab.text.fr), 'school', qid),
      label: lab.text,
      labelSource: lab.source,
      description: desc.text,
      instanceOf: instanceOf(qid),
      wikidataUrl: `https://www.wikidata.org/wiki/${qid}`,
    });
  }

  for (const qid of workQids) {
    const e = secondary[qid];
    const lab = pickText(e.labels);
    let publication = null;
    for (const prop of ['P577', 'P571']) {
      const dates = bestStatements(e, prop).map(dateStatement).filter((d) => !d.unknown && d.year != null);
      if (dates.length) {
        dates.sort((a, b) => a.year - b.year);
        publication = { year: dates[0].year, display: displayDate(dates[0]), approximate: isApproximate(dates[0]), precision: dates[0].precision, calendar: dates[0].calendar, property: prop, distinctYears: [...new Set(dates.map((d) => d.year))] };
        break;
      }
    }
    const classes = instanceOf(qid);
    nodes.push({
      id: qid,
      type: 'work',
      slug: uniqueSlug(slugify(lab.text.en ?? lab.text.es ?? lab.text.fr), 'work', qid),
      label: lab.text,
      labelSource: lab.source,
      publicationYear: publication?.year ?? null,
      publication,
      // Heuristic on the English class labels: P800 also lists theories, concepts and inventions.
      looksLikeText: classes.some((c) => TEXT_CLASS.test(c.label ?? '')),
      instanceOf: classes,
      wikidataUrl: `https://www.wikidata.org/wiki/${qid}`,
    });
  }
  const nodeById = Object.fromEntries(nodes.map((n) => [n.id, n]));

  // 5. Edges -----------------------------------------------------------------
  const edges = [];
  const addEdge = (type, from, to, property, statedOn, s) =>
    edges.push({
      id: `${type}:${from}:${to}`,
      type,
      from,
      to,
      fromSlug: nodeById[from].slug,
      toSlug: nodeById[to].slug,
      source: 'wikidata',
      property,
      statedOn,
      statementId: s.statementId,
      rank: s.rank,
      hasReference: s.hasReference,
      referenceUrls: s.referenceUrls,
      referenceQuality: s.referenceQuality,
      verified: false,
    });
  for (const t of resolved) {
    // P737 sits on the influenced person, so the edge runs value -> subject: "A influenced B"
    for (const s of t.influencedBy) if (thinkerQids.has(s.qid)) addEdge('influenced', s.qid, t.qid, 'P737', t.qid, s);
    for (const s of t.studentOf) if (thinkerQids.has(s.qid)) addEdge('student_of', t.qid, s.qid, 'P1066', t.qid, s);
    for (const s of t.movements) addEdge('member_of', t.qid, s.qid, 'P135', t.qid, s);
    for (const s of t.notableWorks) addEdge('authored', t.qid, s.qid, 'P800', t.qid, s);
  }
  const edgeIds = new Set(edges.map((e) => e.id));
  if (edgeIds.size !== edges.length) throw new Error('Duplicate edge ids');

  // 6. Wikipedia summaries ------------------------------------------------------
  log('4/6 fetching Wikipedia summaries (en, es, fr)');
  const CC_BY_SA_4 = { name: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' };
  const WIKI_NAME = { en: 'English Wikipedia', es: 'Wikipedia en español', fr: 'Wikipédia en français' };
  const summaries = {};
  const summaryProblems = [];
  for (const t of resolved) {
    summaries[t.qid] = {};
    for (const lang of LANGS) {
      const title = t.entity.sitelinks?.[`${lang}wiki`]?.title ?? null;
      if (!title) {
        summaries[t.qid][lang] = null;
        summaryProblems.push({ qid: t.qid, slug: t.slug, lang, problem: 'no sitelink on Wikidata' });
        continue;
      }
      const { status, json, fetchedAt } = await getJson(summaryUrl(lang, title));
      if (status === 404 || !json?.extract) {
        summaries[t.qid][lang] = null;
        summaryProblems.push({ qid: t.qid, slug: t.slug, lang, problem: status === 404 ? 'summary endpoint returned 404' : 'empty extract' });
        continue;
      }
      if (json.type !== 'standard') summaryProblems.push({ qid: t.qid, slug: t.slug, lang, problem: `page type is "${json.type}"` });
      if (json.wikibase_item && json.wikibase_item !== t.qid) summaryProblems.push({ qid: t.qid, slug: t.slug, lang, problem: `page is linked to ${json.wikibase_item}, not ${t.qid}` });
      const url = json.content_urls?.desktop?.page ?? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
      summaries[t.qid][lang] = {
        lang,
        title: json.title,
        wikidataDescription: json.description ?? null,
        extract: json.extract,
        extractWords: json.extract.trim().split(/\s+/).length,
        url,
        revision: json.revision,
        timestamp: json.timestamp,
        wikibaseItem: json.wikibase_item ?? null,
        fetchedAt,
        licence: CC_BY_SA_4.name,
        licenceUrl: CC_BY_SA_4.url,
        attribution: `"${json.title}", ${WIKI_NAME[lang]}, by Wikipedia contributors, revision ${json.revision} of ${json.timestamp}, ${url} — text under ${CC_BY_SA_4.name} (${CC_BY_SA_4.url})`,
      };
    }
  }

  // 7. Images -------------------------------------------------------------------
  log('5/6 reading image licences on Commons and downloading the allowed thumbnails');
  const images = {};
  const keepThumbs = new Set();
  for (const t of resolved) {
    if (!t.imageFile) {
      images[t.qid] = { qid: t.qid, slug: t.slug, file: null, accepted: false, downloaded: false, rejectionReason: 'no image (P18) on Wikidata' };
      continue;
    }
    const { json } = await getJson(
      `${COMMONS_API}?${qs({ action: 'query', titles: `File:${t.imageFile}`, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: String(THUMB_WIDTH), iiextmetadatalanguage: 'en', format: 'json', formatversion: '2' })}`,
    );
    const page = json.query?.pages?.[0];
    const info = page?.imageinfo?.[0];
    if (!info) {
      images[t.qid] = { qid: t.qid, slug: t.slug, file: t.imageFile, accepted: false, downloaded: false, rejectionReason: 'Commons returned no imageinfo for this file; licence could not be read' };
      continue;
    }
    const md = info.extmetadata ?? {};
    const val = (k) => (md[k]?.value === undefined || md[k]?.value === '' ? null : String(md[k].value));
    const verdict = classifyLicence(val('LicenseShortName'), val('License'));
    const author = stripHtml(val('Artist'));
    const licenceCategories = (val('Categories') ?? '').split('|').filter((c) => LICENCE_CATEGORY.test(c));
    const record = {
      qid: t.qid,
      slug: t.slug,
      file: t.imageFile,
      descriptionUrl: info.descriptionurl,
      thumbUrl: info.thumburl ?? null,
      thumbRequestedWidth: THUMB_WIDTH,
      thumbApiWidth: info.thumbwidth ?? null,
      thumbApiHeight: info.thumbheight ?? null,
      originalWidth: info.width,
      originalHeight: info.height,
      originalMime: info.mime,
      licenceShortName: val('LicenseShortName'),
      licenceCode: val('License'),
      licenceUrl: val('LicenseUrl'),
      licenceFamily: verdict.family,
      usageTerms: val('UsageTerms'),
      copyrighted: val('Copyrighted'),
      attributionRequired: val('AttributionRequired') == null ? null : val('AttributionRequired').toLowerCase() === 'true',
      author,
      credit: stripHtml(val('Credit')),
      restrictions: val('Restrictions'),
      licenceCategories,
      publicDomainBasis: verdict.family === 'public domain' ? pdBasis(licenceCategories) : null,
      accepted: verdict.accepted,
      rejectionReason: verdict.reason ?? null,
      downloaded: false,
      localPath: null,
    };
    record.attribution = `${author ?? 'Unknown author'}, ${record.licenceShortName ?? 'licence unknown'}${record.licenceUrl ? ` (${record.licenceUrl})` : ''}, via Wikimedia Commons: ${info.descriptionurl}`;
    if (verdict.accepted && info.thumburl) {
      const r = await request(info.thumburl, { binary: true });
      if (r.status === 200 && /^image\//.test(r.contentType ?? '')) {
        const size = imageSize(r.body);
        const ext = { jpeg: 'jpg', png: 'png', gif: 'gif', webp: 'webp' }[size.format] ?? (r.contentType.includes('png') ? 'png' : 'jpg');
        const name = `${t.slug}.${ext}`;
        await writeFile(join(THUMBS, name), r.body);
        keepThumbs.add(name);
        Object.assign(record, { downloaded: true, localPath: `thumbs/${name}`, thumbServedWidth: size.width, thumbServedHeight: size.height, thumbBytes: r.body.length, thumbSha256: createHash('sha256').update(r.body).digest('hex') });
      } else {
        record.downloadError = `thumbnail request returned HTTP ${r.status} (${r.contentType})`;
      }
    }
    images[t.qid] = record;
  }
  for (const f of await readdir(THUMBS)) if (!keepThumbs.has(f)) await rm(join(THUMBS, f));

  // 8. Statistics ----------------------------------------------------------------
  log('6/6 computing statistics');
  const count = (arr, keyFn) => arr.reduce((acc, x) => { const k = keyFn(x); acc[k] = (acc[k] ?? 0) + 1; return acc; }, {});
  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
  const thinkerNodes = nodes.filter((n) => n.type === 'thinker');

  const statementStats = (field) => {
    const all = resolved.flatMap((t) => t[field].map((s) => ({ ...s, subject: t.qid })));
    const inside = all.filter((s) => thinkerQids.has(s.qid));
    const outside = all.filter((s) => !thinkerQids.has(s.qid));
    const outsideCounts = count(outside, (s) => s.qid);
    return {
      statements: all.length,
      withReference: all.filter((s) => s.hasReference).length,
      withReferencePct: pct(all.filter((s) => s.hasReference).length, all.length),
      withReferenceUrl: all.filter((s) => s.referenceUrls.length).length,
      withNonWikipediaReference: all.filter((s) => ['url', 'stated_in', 'other'].includes(s.referenceQuality)).length,
      withNonWikipediaReferencePct: pct(all.filter((s) => ['url', 'stated_in', 'other'].includes(s.referenceQuality)).length, all.length),
      byReferenceQuality: count(all, (s) => s.referenceQuality),
      bothEndsInDataset: inside.length,
      bothEndsInDatasetWithReference: inside.filter((s) => s.hasReference).length,
      otherEndOutsideDataset: outside.length,
      distinctOutsideTargets: Object.keys(outsideCounts).length,
      topOutsideTargets: Object.entries(outsideCounts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 15).map(([qid, n]) => ({ qid, label: enLabel(qid), statements: n })),
      thinkersWithNoStatement: resolved.filter((t) => !t[field].length).map((t) => t.slug),
      perThinker: Object.fromEntries(resolved.map((t) => [t.slug, { statements: t[field].length, withReference: t[field].filter((s) => s.hasReference).length, withNonWikipediaReference: t[field].filter((s) => ['url', 'stated_in', 'other'].includes(s.referenceQuality)).length }])),
    };
  };

  const referenceSources = {};
  for (const t of resolved) for (const s of t.influencedBy) for (const r of s.references) {
    for (const q of r.statedIn) referenceSources[`stated in: ${enLabel(q) ?? q}`] = (referenceSources[`stated in: ${enLabel(q) ?? q}`] ?? 0) + 1;
    for (const q of r.importedFromWikimediaProject) referenceSources[`imported from: ${enLabel(q) ?? q}`] = (referenceSources[`imported from: ${enLabel(q) ?? q}`] ?? 0) + 1;
    for (const u of r.urls) { const h = new URL(u).host; referenceSources[`url: ${h}`] = (referenceSources[`url: ${h}`] ?? 0) + 1; }
  }

  const has = (field, a, b) => bySlug[b][field].some((s) => s.qid === bySlug[a].qid);
  const expected = EXPECTED_INFLUENCES.map(([a, b, opts]) => {
    const via = [];
    if (has('influencedBy', a, b)) via.push('P737');
    if (has('studentOf', a, b)) via.push('P1066');
    if (has('students', b, a)) via.push('P802 student (on the teacher)');
    if (has('doctoralAdvisors', a, b)) via.push('P184 doctoral advisor');
    if (has('doctoralStudents', b, a)) via.push('P185 doctoral student (on the teacher)');
    return { influencer: a, influenced: b, teacherStudent: Boolean(opts?.teacher), inWikidataAsP737: via.includes('P737'), foundVia: via, reverseP737Exists: has('influencedBy', b, a) };
  });

  // Teacher -> student pairs among the 32, per property (only P1066 becomes edges).
  const teacherPairs = { P1066: [], P802: [], P184: [], P185: [] };
  for (const t of resolved) {
    for (const s of t.studentOf) if (thinkerQids.has(s.qid)) teacherPairs.P1066.push(`${nodeById[s.qid].slug} -> ${t.slug}`);
    for (const s of t.doctoralAdvisors) if (thinkerQids.has(s.qid)) teacherPairs.P184.push(`${nodeById[s.qid].slug} -> ${t.slug}`);
    for (const s of t.students) if (thinkerQids.has(s.qid)) teacherPairs.P802.push(`${t.slug} -> ${nodeById[s.qid].slug}`);
    for (const s of t.doctoralStudents) if (thinkerQids.has(s.qid)) teacherPairs.P185.push(`${t.slug} -> ${nodeById[s.qid].slug}`);
  }
  const teacherUnion = [...new Set(Object.values(teacherPairs).flat())].sort();

  const influenced = edges.filter((e) => e.type === 'influenced');
  const touched = new Set(influenced.flatMap((e) => [e.from, e.to]));
  const mutual = influenced.filter((e) => edgeIds.has(`influenced:${e.to}:${e.from}`) && e.from < e.to).map((e) => `${e.fromSlug} <-> ${e.toSlug}`);

  const missingText = (type, field) => Object.fromEntries(LANGS.map((l) => [l, nodes.filter((n) => n.type === type && !n[field]?.[l]).map((n) => n.slug)]));
  const mulFallback = (type) => Object.fromEntries(LANGS.map((l) => [l, nodes.filter((n) => n.type === type && n.labelSource?.[l] === 'mul').length]));

  const dateQuirks = [];
  for (const n of thinkerNodes) for (const k of ['birth', 'death']) {
    const d = n[k];
    if (!d) { if (k === 'birth') dateQuirks.push({ slug: n.slug, field: k, quirk: 'no date on Wikidata' }); continue; }
    if (d.unknown) dateQuirks.push({ slug: n.slug, field: k, quirk: 'value is "unknown" (somevalue)' });
    if (d.year < 0) dateQuirks.push({ slug: n.slug, field: k, quirk: `BCE year (${d.display})` });
    if (!d.unknown && d.precision !== 'day') dateQuirks.push({ slug: n.slug, field: k, quirk: `precision is ${d.precision}, not day` });
    if (d.calendar === 'julian') dateQuirks.push({ slug: n.slug, field: k, quirk: `Julian calendar (${d.raw})` });
    if (d.circa) dateQuirks.push({ slug: n.slug, field: k, quirk: 'marked circa' });
    if (d.distinctYears.length > 1) dateQuirks.push({ slug: n.slug, field: k, quirk: `${d.liveStatements} statements with different years: ${d.distinctYears.map(displayYear).join(', ')}` });
    else if (d.liveStatements > 1) dateQuirks.push({ slug: n.slug, field: k, quirk: `${d.liveStatements} statements, same year, different precision or calendar` });
  }

  const imageList = Object.values(images);
  const workNodes = nodes.filter((n) => n.type === 'work');
  const stats = {
    nodes: { total: nodes.length, ...count(nodes, (n) => n.type) },
    edges: { total: edges.length, ...count(edges, (e) => e.type) },
    edgesWithReference: Object.fromEntries(['influenced', 'student_of', 'member_of', 'authored'].map((ty) => { const es = edges.filter((e) => e.type === ty); return [ty, { edges: es.length, withReference: es.filter((e) => e.hasReference).length, withReferenceUrl: es.filter((e) => e.referenceUrls.length).length }]; })),
    p737: { ...statementStats('influencedBy'), referenceSources },
    p1066: statementStats('studentOf'),
    teacherLinksAmongThe32: {
      note: 'teacher -> student. Only P1066 is turned into student_of edges; the other properties are listed to show what P1066 alone misses.',
      byProperty: teacherPairs,
      distinctPairsAcrossAllFour: teacherUnion,
      notInP1066: teacherUnion.filter((p) => !teacherPairs.P1066.includes(p)),
    },
    influenceAmongThe32: {
      edges: influenced.length,
      possibleOrderedPairs: THINKERS.length * (THINKERS.length - 1),
      densityPct: pct(influenced.length, THINKERS.length * (THINKERS.length - 1)),
      mutualPairs: mutual,
      thinkersWithNoInfluenceEdge: thinkerNodes.filter((n) => !touched.has(n.id)).map((n) => n.slug),
      outDegree: Object.fromEntries(Object.entries(count(influenced, (e) => e.fromSlug)).sort((a, b) => b[1] - a[1])),
      inDegree: Object.fromEntries(Object.entries(count(influenced, (e) => e.toSlug)).sort((a, b) => b[1] - a[1])),
    },
    expectedInfluenceChecklist: {
      note: 'Hand-written editorial checklist of textbook influences, not a source. It measures recall of Wikidata P737 against well-known pairs only.',
      pairs: expected.length,
      presentAsP737: expected.filter((x) => x.inWikidataAsP737).length,
      missingAsP737: expected.filter((x) => !x.inWikidataAsP737).length,
      missingAsP737ButOtherLinkExists: expected.filter((x) => !x.inWikidataAsP737 && x.foundVia.length).map((x) => `${x.influencer} -> ${x.influenced} (${x.foundVia.join(', ')})`),
      missingEverywhere: expected.filter((x) => !x.foundVia.length).map((x) => `${x.influencer} -> ${x.influenced}${x.teacherStudent ? ' (teacher-student)' : ''}`),
      teacherStudentPairs: expected.filter((x) => x.teacherStudent).map((x) => ({ pair: `${x.influencer} -> ${x.influenced}`, asStudentOfP1066: x.foundVia.includes('P1066'), foundVia: x.foundVia })),
      detail: expected,
    },
    images: {
      thinkers: imageList.length,
      withP18: imageList.filter((i) => i.file).length,
      accepted: imageList.filter((i) => i.accepted).length,
      downloaded: imageList.filter((i) => i.downloaded).length,
      rejected: imageList.filter((i) => !i.accepted).map((i) => ({ slug: i.slug, file: i.file, licence: i.licenceShortName ?? null, reason: i.rejectionReason })),
      acceptedByFamily: count(imageList.filter((i) => i.accepted), (i) => i.licenceFamily),
      acceptedByShortName: count(imageList.filter((i) => i.accepted), (i) => i.licenceShortName),
      attributionRequired: imageList.filter((i) => i.accepted && i.attributionRequired).length,
      publicDomainBasis: count(imageList.filter((i) => i.accepted && i.publicDomainBasis), (i) => i.publicDomainBasis),
      publicDomainOnCountrySpecificGrounds: imageList.filter((i) => i.accepted && i.publicDomainBasis === 'country-specific').map((i) => ({ slug: i.slug, categories: i.licenceCategories })),
      publicDomainBasisUnstated: imageList.filter((i) => i.accepted && i.publicDomainBasis === 'unstated').map((i) => i.slug),
      nonCopyrightRestrictions: imageList.filter((i) => i.restrictions).map((i) => ({ slug: i.slug, restrictions: i.restrictions })),
      largestThumbs: imageList.filter((i) => i.downloaded).sort((a, b) => b.thumbBytes - a.thumbBytes).slice(0, 3).map((i) => ({ slug: i.slug, bytes: i.thumbBytes, file: i.localPath })),
      servedWidths: count(imageList.filter((i) => i.downloaded), (i) => `${i.thumbServedWidth}px`),
      thumbBytesTotal: imageList.reduce((a, i) => a + (i.thumbBytes ?? 0), 0),
      downloadErrors: imageList.filter((i) => i.downloadError).map((i) => ({ slug: i.slug, error: i.downloadError })),
    },
    missing: {
      thinkerLabels: missingText('thinker', 'label'),
      thinkerLabelsFromMulFallback: mulFallback('thinker'),
      thinkerDescriptions: missingText('thinker', 'description'),
      thinkerSitelinks: Object.fromEntries(LANGS.map((l) => [l, thinkerNodes.filter((n) => !n.wikipedia[l]).map((n) => n.slug)])),
      thinkerSummaries: Object.fromEntries(LANGS.map((l) => [l, resolved.filter((t) => !summaries[t.qid][l]).map((t) => t.slug)])),
      summaryProblems,
      schoolLabels: missingText('school', 'label'),
      schoolLabelsFromMulFallback: mulFallback('school'),
      schoolDescriptions: missingText('school', 'description'),
      workLabels: missingText('work', 'label'),
      workLabelsFromMulFallback: mulFallback('work'),
      worksWithoutPublicationYear: workNodes.filter((n) => n.publicationYear == null).map((n) => n.slug),
      worksYearFromInception: workNodes.filter((n) => n.publication?.property === 'P571').map((n) => n.slug),
      worksYearCoarserThanYear: workNodes.filter((n) => n.publication && !['day', 'month', 'year'].includes(n.publication.precision)).map((n) => `${n.slug} (${n.publication.precision}, shown as "${n.publication.display}")`),
      worksWithSeveralPublicationYears: workNodes.filter((n) => (n.publication?.distinctYears.length ?? 0) > 1).map((n) => `${n.slug} (${n.publication.distinctYears.join(', ')})`),
      thinkersWithoutMovement: resolved.filter((t) => !t.movements.length).map((t) => t.slug),
      thinkersWithoutNotableWork: resolved.filter((t) => !t.notableWorks.length).map((t) => t.slug),
    },
    summaries: {
      fetched: Object.fromEntries(LANGS.map((l) => [l, resolved.filter((t) => summaries[t.qid][l]).length])),
      medianWords: Object.fromEntries(LANGS.map((l) => { const w = resolved.map((t) => summaries[t.qid][l]?.extractWords).filter(Boolean).sort((a, b) => a - b); return [l, w.length ? w[Math.floor(w.length / 2)] : null]; })),
      minWords: Object.fromEntries(LANGS.map((l) => [l, Math.min(...resolved.map((t) => summaries[t.qid][l]?.extractWords ?? Infinity))])),
      maxWords: Object.fromEntries(LANGS.map((l) => [l, Math.max(...resolved.map((t) => summaries[t.qid][l]?.extractWords ?? 0))])),
    },
    works: {
      total: workNodes.length,
      looksLikeText: workNodes.filter((n) => n.looksLikeText).length,
      notText: workNodes.filter((n) => !n.looksLikeText).map((n) => `${n.slug} (${n.instanceOf.map((c) => c.label ?? c.qid).join(', ') || 'no instance of'})`),
      perThinker: Object.fromEntries(resolved.map((t) => [t.slug, t.notableWorks.length]).sort((a, b) => b[1] - a[1])),
      withPublicationYear: workNodes.filter((n) => n.publicationYear != null).length,
      byInstanceOf: Object.fromEntries(Object.entries(count(workNodes.flatMap((n) => (n.instanceOf.length ? n.instanceOf.map((c) => c.label ?? c.qid) : ['(no instance of)'])), (x) => x)).sort((a, b) => b[1] - a[1])),
      sharedByTwoThinkers: workNodes.filter((n) => edges.filter((e) => e.type === 'authored' && e.to === n.id).length > 1).map((n) => n.slug),
    },
    schools: {
      total: schoolQids.length,
      membersPerSchool: Object.fromEntries(Object.entries(count(edges.filter((e) => e.type === 'member_of'), (e) => e.toSlug)).sort((a, b) => b[1] - a[1])),
    },
    dateQuirks,
    resolution: { searchRankNot1: resolved.filter((t) => t.resolution.searchRank !== 1).map((t) => ({ slug: t.slug, rank: t.resolution.searchRank, rejected: t.resolution.rejectedCandidates.map((c) => `${c.qid} ${c.label} (${c.description})`) })) },
    http: await recordRun(),
  };

  const seed = {
    meta: {
      title: 'Knowledge-graph seed dataset (spike): 32 thinkers, their schools and notable works',
      schemaVersion: '0.1-spike',
      fetchDate: net.lastFetch?.slice(0, 10) ?? null,
      fetchedBetween: [net.firstFetch, net.lastFetch],
      generator: 'fetch.mjs',
      userAgent: UA,
      languages: LANGS,
      endpoints: [
        { name: 'Wikidata Action API, wbsearchentities', url: `${WD_API}?action=wbsearchentities`, use: 'resolve a name to a QID' },
        { name: 'Wikidata Action API, wbgetentities', url: `${WD_API}?action=wbgetentities`, use: 'labels, descriptions, statements, sitelinks' },
        { name: 'Wikipedia REST API, page summary', url: 'https://{en|es|fr}.wikipedia.org/api/rest_v1/page/summary/{title}', use: 'plain-text extract, revision, timestamp' },
        { name: 'Wikimedia Commons Action API, imageinfo with extmetadata', url: `${COMMONS_API}?action=query&prop=imageinfo`, use: 'thumbnail URL, licence, author, credit' },
        { name: 'Wikimedia thumbnail host', url: 'https://thumb.wikimedia.org/', use: 'download of the thumbnails that passed the licence gate' },
      ],
      licences: {
        wikidata: { name: 'CC0 1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/', appliesTo: 'QIDs, labels, descriptions, dates, statements and everything in nodes and edges' },
        wikipedia: { name: CC_BY_SA_4.name, url: CC_BY_SA_4.url, appliesTo: 'summaries[*][*].extract; each summary carries its own attribution string and revision id' },
        commons: { name: 'per file', appliesTo: 'thumbs/*; see images[*].licenceShortName, licenceUrl, author, credit, attributionRequired. Only public domain, CC0, CC BY and CC BY-SA files are downloaded.' },
      },
      conventions: {
        keys: 'nodes[].id, edges[].from and edges[].to are Wikidata QIDs; images and summaries are objects keyed by the thinker QID',
        slugs: 'ascii, lower case, hyphenated, unique across all node types; thinker slugs are hand-picked short names, the others come from the English label',
        edges: 'influenced: from influenced to (reverse of P737). student_of: from student to teacher (P1066). member_of: thinker to school (P135). authored: thinker to work (P800). Every edge has verified:false until a human checks it.',
        years: 'negative year = BCE, with no year zero (Wikidata JSON: -0427 is 427 BCE). Dates keep the precision and calendar model stated on Wikidata; Julian dates are not converted.',
        labels: 'label[lang] is null when Wikidata has no label in that language; labelSource says "mul" when the value comes from the language-neutral default label',
        ranks: 'deprecated statements are skipped; for dates the preferred-rank value wins, other live values are kept under alternatives',
      },
      stats,
    },
    nodes,
    edges,
    images,
    summaries,
  };
  await writeFile(OUT, `${JSON.stringify(seed, null, 2)}\n`);

  const { detail, ...checklist } = stats.expectedInfluenceChecklist;
  console.log(JSON.stringify({ ...stats, expectedInfluenceChecklist: checklist, p737: { ...stats.p737, perThinker: undefined }, p1066: { ...stats.p1066, perThinker: undefined } }, null, 2));
  log(`\nWrote ${OUT}\n${net.requests} HTTP requests, ${net.cacheHits} cache hits, ${net.retries} retries`);
}

main().catch((err) => {
  console.error(err instanceof RefusedError ? `REFUSED: ${err.message}` : err);
  process.exit(1);
});
