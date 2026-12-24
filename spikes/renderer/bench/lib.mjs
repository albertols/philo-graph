// Shared pieces of the benchmark driver: static server for dist/, Chrome launch, statistics.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

export const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
export const VIEWPORT = { width: 1440, height: 900 };
export const DEVICE_SCALE_FACTOR = 2;

// Flags used for every measured run. None of them forces a renderer: headless Chrome on this
// machine already reports the hardware ANGLE Metal renderer (checked on every page).
export const CHROME_ARGS = [
  '--enable-precise-memory-info', // unbucketed performance.memory
  '--js-flags=--expose-gc', // gc() before reading the heap
  '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows',
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
};

/** Serves the production build in dist/ on 127.0.0.1 (random free port). */
export async function serveDist(dir = join(ROOT, 'dist')) {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      let rel = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
      if (rel === '/' || rel === '') rel = '/index.html';
      const file = join(dir, rel);
      if (!file.startsWith(dir)) throw new Error('outside root');
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  return { url: `http://127.0.0.1:${port}`, close: () => new Promise((r) => server.close(r)) };
}

export async function launchChrome({ headed = false, extraArgs = [] } = {}) {
  return chromium.launch({ channel: 'chrome', headless: !headed, args: [...CHROME_ARGS, ...extraArgs] });
}

/** Opens a fresh context + page on a benchmark URL and waits for the harness. */
export async function openBenchPage(browser, baseUrl, { lib, n, e, labels = true }) {
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: DEVICE_SCALE_FACTOR });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 500));
  });
  page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${String(err).slice(0, 500)}`));
  const requests = [];
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith(baseUrl) && !u.startsWith('data:') && !u.startsWith('blob:')) requests.push(u);
  });
  await page.goto(`${baseUrl}/index.html?lib=${lib}&n=${n}&e=${e}&labels=${labels ? 1 : 0}`);
  await page.waitForFunction(() => window.__benchReady || window.__benchError, null, { timeout: 120_000 });
  const err = await page.evaluate(() => window.__benchError ?? null);
  if (err) throw new Error(`page failed to start: ${err}`);
  return { context, page, consoleErrors, externalRequests: requests };
}

export function percentile(sorted, p) {
  if (sorted.length === 0) return NaN;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function frameStats(deltas) {
  const s = [...deltas].sort((a, b) => a - b);
  const sum = s.reduce((a, b) => a + b, 0);
  const round = (v) => Math.round(v * 100) / 100;
  return {
    frames: s.length,
    p50: round(percentile(s, 0.5)),
    p95: round(percentile(s, 0.95)),
    max: round(s[s.length - 1] ?? NaN),
    mean: round(sum / s.length),
    fps: round((1000 * s.length) / sum),
  };
}

export function median(values) {
  const s = values.filter((v) => typeof v === 'number' && !Number.isNaN(v)).sort((a, b) => a - b);
  if (s.length === 0) return null;
  return Math.round(percentile(s, 0.5) * 100) / 100;
}

/** Runs an in-page async bench function with a wall-clock timeout. */
export async function evalWithTimeout(page, fn, arg, timeoutMs, label) {
  let timer;
  const timeout = new Promise((_, rej) => {
    timer = setTimeout(() => rej(new Error(`${label} timed out after ${timeoutMs} ms`)), timeoutMs);
  });
  try {
    return await Promise.race([page.evaluate(fn, arg), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
