// Opens every minimal build (dist-min/<name>/) in Chrome and saves a screenshot, to check that the
// page whose size is reported really draws the graph.
// Usage: node bench/check-min.mjs [output directory, default: screenshots/minimal-builds]
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { DEVICE_SCALE_FACTOR, ROOT, VIEWPORT, launchChrome, serveDist } from './lib.mjs';

const PAGES = [
  ['sigma', ''],
  ['cytoscape', ''],
  ['cytoscape', '?webgl'],
  ['reagraph', ''],
  ['cosmos', ''],
  ['3d-force-graph', ''],
];
const outDir = path.resolve(process.argv[2] ?? path.join(ROOT, 'screenshots', 'minimal-builds'));
await mkdir(outDir, { recursive: true });
const browser = await launchChrome();
let failed = false;
try {
  for (const [name, query] of PAGES) {
    const server = await serveDist(path.join(ROOT, 'dist-min', name));
    const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: DEVICE_SCALE_FACTOR });
    const page = await context.newPage();
    const errors = [];
    const external = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    page.on('request', (r) => !r.url().startsWith(server.url) && !/^(data|blob):/.test(r.url()) && external.push(r.url()));
    await page.goto(`${server.url}/index.html${query}`);
    await page.waitForTimeout(6000);
    const canvases = await page.evaluate(() => Array.from(document.querySelectorAll('canvas')).map((c) => `${c.width}x${c.height}`));
    const file = path.join(outDir, `${name}${query ? '-webgl' : ''}.png`);
    await page.screenshot({ path: file, scale: 'css' });
    if (errors.length || canvases.length === 0) failed = true;
    console.log(`${name}${query}: canvases ${canvases.join(', ') || 'none'}; console errors ${errors.length}; external requests ${external.length}${errors.length ? `\n  ${errors.join('\n  ')}` : ''}${external.length ? `\n  ${external.join('\n  ')}` : ''}`);
    await context.close();
    await server.close();
  }
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
