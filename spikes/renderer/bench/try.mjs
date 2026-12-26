// Development helper: run one candidate once and print everything.
// Usage: node bench/try.mjs <lib> [n] [e] [--no-labels] [--headed] [--shot=path.png] [--skip-hover] [--skip-camera] [--query=&apart=1]
import { evalWithTimeout, frameStats, launchChrome, openBenchPage, serveDist } from './lib.mjs';

const [lib = 'sigma', nArg = '3000', eArg = '10000'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const flag = (name) => process.argv.includes(`--${name}`);
const shot = process.argv.find((a) => a.startsWith('--shot='))?.slice(7);
const query = process.argv.find((a) => a.startsWith('--query='))?.slice(8) ?? '';

const T0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - T0) / 1000).toFixed(1)}s]`, ...a);
const server = await serveDist();
const browser = await launchChrome({ headed: flag('headed') });
try {
  const { page, consoleErrors, consoleWarnings, externalRequests } = await openBenchPage(browser, server.url, {
    query,
    lib,
    n: Number(nArg),
    e: Number(eArg),
    labels: !flag('no-labels'),
  });
  const load = await evalWithTimeout(page, () => window.__bench.load(), null, 320_000, 'load').catch(async (err) => {
    log('console errors', [...new Set(consoleErrors)].slice(0, 10));
    log('console warnings', consoleWarnings.length, [...new Set(consoleWarnings)].slice(0, 10));
    if (shot) await page.screenshot({ path: shot.replace('.png', '-failed.png') });
    throw err;
  });
  log('load', JSON.stringify(load));
  if (shot) await page.screenshot({ path: shot.replace('.png', '-first.png') });
  await page.evaluate(() => window.__bench.idle(1500));
  log('heap after load', JSON.stringify(await page.evaluate(() => window.__bench.heap())));
  const info = await page.evaluate(() => window.__bench.info());
  log('info', JSON.stringify({ ...info, notes: undefined, userAgent: undefined }));
  log('labels fit', await page.evaluate(() => window.__bench.labelsAt('fit')));
  if (shot) await page.screenshot({ path: shot.replace('.png', '-fit.png') });
  log('labels zoom', await page.evaluate(() => window.__bench.labelsAt('zoom')));
  if (shot) await page.screenshot({ path: shot.replace('.png', '-zoom.png') });
  if (!flag('skip-camera')) {
    const cam = await evalWithTimeout(page, () => window.__bench.cameraRun(5000), null, 180_000, 'camera');
    log('camera', JSON.stringify(frameStats(cam.deltas)), 'now-based', JSON.stringify(frameStats(cam.nowDeltas)), 'framesWithDraws', cam.framesWithDraws, 'setCamera cost p50/p95', frameStats(cam.updateCosts).p50, frameStats(cam.updateCosts).p95);
  }
  if (!flag('skip-hover')) {
    const hov = await evalWithTimeout(page, () => window.__bench.hoverRun(5000, 100), null, 300_000, 'hover');
    log('hover', JSON.stringify(frameStats(hov.deltas)), 'now-based', JSON.stringify(frameStats(hov.nowDeltas)), 'framesWithDraws', hov.framesWithDraws, 'picks', hov.picks, 'highlight cost p50/p95/max', frameStats(hov.updateCosts).p50, frameStats(hov.updateCosts).p95, frameStats(hov.updateCosts).max);
  }
  log('heap', JSON.stringify(await page.evaluate(() => window.__bench.heap())));
  log('console errors', consoleErrors.slice(0, 10));
  log('console warnings', consoleWarnings.length, [...new Set(consoleWarnings)].slice(0, 10));
  log('external requests', externalRequests.slice(0, 10));
} finally {
  await browser.close();
  await server.close();
}
