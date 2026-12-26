// Runs the measurement matrix and writes raw/<candidate>__<size>__<pass>.json, then results.json.
//
//   node bench/run.mjs                      everything (25 to 40 minutes)
//   node bench/run.mjs --only=sigma,cosmos  some candidates
//   node bench/run.mjs --sizes=small        one size
//   node bench/run.mjs --passes=labels      one pass (labels | nolabels)
//   node bench/run.mjs --runs=5             runs per combination (labels pass; nolabels uses 3)
//   node bench/run.mjs --headed             headed Chrome instead of headless
//
// Every run is a fresh Chrome process and a fresh page. A combination that was already measured
// is overwritten, so the matrix can be produced in several invocations.
import { mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  CHROME_ARGS,
  DEVICE_SCALE_FACTOR,
  ROOT,
  VIEWPORT,
  evalWithTimeout,
  frameStats,
  launchChrome,
  median,
  openBenchPage,
  powerState,
  serveDist,
} from './lib.mjs';
import { collect } from './collect.mjs';

export const SIZES = {
  small: { n: 3000, e: 10000 },
  large: { n: 30000, e: 100000 },
};

// kind 2d: both sizes, both passes. kind 3d: small size, load + camera only (future 3D toggle).
// kind baseline: generator only, gives the heap that is not the library's.
// The four `marks` candidates compare sigma with itself: plain, with arrow heads, with portraits.
// They run in one session, labels on only, so `sigma-plain` is not the older `sigma` run.
export const CANDIDATES = [
  { id: 'sigma', kind: '2d' },
  { id: 'cytoscape-canvas', kind: '2d' },
  { id: 'cytoscape-webgl', kind: '2d' },
  { id: 'reagraph', kind: '2d', cameraAfterLabelRefresh: true },
  { id: 'cosmos', kind: '2d' },
  { id: '3d-force-graph', kind: '3d' },
  { id: '3d-force-graph-instanced', kind: '3d' },
  { id: 'sigma-plain', lib: 'sigma', kind: '2d', marks: true },
  { id: 'sigma-arrows', kind: '2d', marks: true },
  { id: 'sigma-portraits', kind: '2d', marks: true },
  { id: 'sigma-portraits-128', kind: '2d', marks: true },
  { id: 'baseline', kind: 'baseline' },
];

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const only = arg('only')?.split(',');
const sizes = arg('sizes')?.split(',') ?? Object.keys(SIZES);
const passes = arg('passes')?.split(',') ?? ['labels', 'nolabels'];
const runsLabels = Number(arg('runs') ?? 5);
const runsNoLabels = Math.min(3, runsLabels);
const headed = process.argv.includes('--headed');
const MAX_FAILURES = 2;
const SOFTWARE_GL = /swiftshader|llvmpipe|software|basic render/i;

const round1 = (v) => Math.round(v * 10) / 10;
const round2 = (v) => Math.round(v * 100) / 100;
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function mainThread(cdp) {
  const { metrics } = await cdp.send('Performance.getMetrics');
  const get = (name) => metrics.find((m) => m.name === name)?.value ?? NaN;
  return { task: get('TaskDuration'), script: get('ScriptDuration') };
}

/** Frame statistics of one timed run plus how busy the renderer main thread was during it. */
function summariseRun(run, before, after) {
  const seconds = run.durationMs / 1000;
  return {
    ...frameStats(run.deltas),
    nowBased: frameStats(run.nowDeltas),
    framesWithDraws: run.framesWithDraws,
    // Share of wall time the renderer main thread spent in tasks (CDP Performance.getMetrics,
    // TaskDuration and ScriptDuration deltas). GPU-side time is not in it.
    mainThreadBusyPct: round1(((after.task - before.task) / seconds) * 100),
    scriptPct: round1(((after.script - before.script) / seconds) * 100),
    updateCost: frameStats(run.updateCosts),
    frameDeltasMs: run.deltas.map(round1),
  };
}

async function oneRun({ cand, size, pass, runIndex, baseUrl, shots }) {
  const { n, e } = SIZES[size];
  const out = { run: runIndex, startedAt: new Date().toISOString() };
  let phase = 'launch';
  const t0 = Date.now();
  const browser = await launchChrome({ headed });
  try {
    out.chrome = browser.version();
    phase = 'open';
    const { context, page, consoleErrors, consoleWarnings, externalRequests } = await openBenchPage(browser, baseUrl, {
      lib: cand.lib ?? cand.id,
      n,
      e,
      labels: pass === 'labels',
    });
    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');

    const pre = await page.evaluate(() => window.__bench.info());
    out.webgl = pre.webgl;
    if (!pre.webgl.renderer || SOFTWARE_GL.test(pre.webgl.renderer)) {
      throw Object.assign(new Error(`software or missing WebGL renderer: ${pre.webgl.renderer}`), { fatal: true });
    }

    if (cand.kind !== 'baseline') {
      phase = 'load';
      const load = await evalWithTimeout(page, () => window.__bench.load(), null, 240_000, 'load');
      if (load.firstFrameMs < 0) throw new Error('no frame with the graph was drawn within 300 s');
      out.load = {
        firstFrameMs: round1(load.firstFrameMs),
        commitMs: round1(load.commitMs),
        mountMs: round1(load.mountMs),
        framesWaited: load.framesWaited,
        drawCallsUntilFirstFrame: load.drawCallsUntilFirstFrame,
        ...(load.content
          ? {
              contentDrawnMs: round1(load.contentDrawnMs),
              longestFrameUntilContentMs: round1(load.longestFrameUntilContentMs),
              content: load.content,
            }
          : {}),
      };
    }

    phase = 'heap';
    await page.evaluate(() => window.__bench.idle(1500));
    const heap = await page.evaluate(() => window.__bench.heap());
    out.heapAfterLoad = { usedMB: round1(heap.usedJSHeapSize / 1048576), totalMB: round1(heap.totalJSHeapSize / 1048576), gcExposed: heap.gcExposed };

    if (cand.kind !== 'baseline') {
      phase = 'camera';
      let before = await mainThread(cdp);
      const cam = await evalWithTimeout(page, () => window.__bench.cameraRun(5000), null, 180_000, 'camera run');
      out.camera = summariseRun(cam, before, await mainThread(cdp));

      if (cand.kind === '2d') {
        phase = 'hover';
        before = await mainThread(cdp);
        const hov = await evalWithTimeout(page, () => window.__bench.hoverRun(5000, 100), null, 240_000, 'hover run');
        out.hover = { ...summariseRun(hov, before, await mainThread(cdp)), picks: hov.picks };
      }

      if (pass === 'labels') {
        phase = 'labels';
        out.labelsAtFit = await evalWithTimeout(page, () => window.__bench.labelsAt('fit'), null, 120_000, 'labels at fit');
        if (shots) await page.screenshot({ path: path.join(ROOT, 'screenshots', `${cand.id}-fit.jpg`), type: 'jpeg', quality: 60, scale: 'css' });
        out.labelsAtZoom4x = await evalWithTimeout(page, () => window.__bench.labelsAt('zoom'), null, 120_000, 'labels at 4x');
        if (shots) {
          // Centre 480x300 CSS px of the viewport at device resolution: 1 image px = 1 device px.
          await page.screenshot({
            path: path.join(ROOT, 'screenshots', `${cand.id}-zoom4x-crop.jpg`),
            type: 'jpeg',
            quality: 80,
            clip: { x: VIEWPORT.width / 2 - 240, y: VIEWPORT.height / 2 - 150, width: 480, height: 300 },
          });
        }
        if (cand.cameraAfterLabelRefresh) {
          // reagraph only: its label set is not re-evaluated while the camera is scripted, so the
          // first camera run draws the label set of the fit view. This one starts after labelsAt()
          // made the library re-evaluate labels at the 4x stop.
          phase = 'camera after label refresh';
          before = await mainThread(cdp);
          const cam2 = await evalWithTimeout(page, () => window.__bench.cameraRun(5000), null, 180_000, 'camera run 2');
          out.cameraAfterLabelRefresh = summariseRun(cam2, before, await mainThread(cdp));
        }
      }
    }

    phase = 'info';
    out.info = await page.evaluate(() => window.__bench.info());
    out.consoleErrors = consoleErrors.slice(0, 20);
    out.consoleWarnings = consoleWarnings.slice(0, 20);
    out.externalRequests = externalRequests.slice(0, 20);
    out.wallMs = Date.now() - t0;
    return out;
  } catch (err) {
    out.error = { phase, message: String(err?.message ?? err).split('\n')[0].slice(0, 400), afterMs: Date.now() - t0 };
    if (err?.fatal) out.fatal = true;
    return out;
  } finally {
    await browser.close().catch(() => {});
  }
}

const pick = (runs, f) => runs.map(f).filter((v) => typeof v === 'number' && !Number.isNaN(v));
const stat = (runs, f) => {
  const v = pick(runs, f);
  return v.length ? { median: median(v), min: round2(Math.min(...v)), max: round2(Math.max(...v)), runs: v } : null;
};
const frameSummary = (runs, key) =>
  runs.some((r) => r[key])
    ? {
        frameP50Ms: stat(runs, (r) => r[key]?.p50),
        frameP95Ms: stat(runs, (r) => r[key]?.p95),
        frameMaxMs: stat(runs, (r) => r[key]?.max),
        fps: stat(runs, (r) => r[key]?.fps),
        frames: stat(runs, (r) => r[key]?.frames),
        framesWithDraws: stat(runs, (r) => r[key]?.framesWithDraws),
        mainThreadBusyPct: stat(runs, (r) => r[key]?.mainThreadBusyPct),
        scriptPct: stat(runs, (r) => r[key]?.scriptPct),
        updateCostP50Ms: stat(runs, (r) => r[key]?.updateCost.p50),
        updateCostP95Ms: stat(runs, (r) => r[key]?.updateCost.p95),
        updateCostMaxMs: stat(runs, (r) => r[key]?.updateCost.max),
        picks: stat(runs, (r) => r[key]?.picks),
      }
    : null;

function summarise(ok) {
  return {
    firstFrameMs: stat(ok, (r) => r.load?.firstFrameMs),
    commitMs: stat(ok, (r) => r.load?.commitMs),
    mountMs: stat(ok, (r) => r.load?.mountMs),
    contentDrawnMs: stat(ok, (r) => r.load?.contentDrawnMs),
    longestFrameUntilContentMs: stat(ok, (r) => r.load?.longestFrameUntilContentMs),
    atlasMB: stat(ok, (r) => r.load?.content?.atlasMB),
    picturesDrawn: stat(ok, (r) => r.load?.content?.drawn),
    heapAfterLoadMB: stat(ok, (r) => r.heapAfterLoad?.usedMB),
    camera: frameSummary(ok, 'camera'),
    hover: frameSummary(ok, 'hover'),
    cameraAfterLabelRefresh: frameSummary(ok, 'cameraAfterLabelRefresh'),
    labelsAtFit: stat(ok, (r) => r.labelsAtFit),
    labelsAtZoom4x: stat(ok, (r) => r.labelsAtZoom4x),
  };
}

await mkdir(path.join(ROOT, 'raw'), { recursive: true });
await mkdir(path.join(ROOT, 'screenshots'), { recursive: true });
const server = await serveDist();
let fatal = null;

// One discarded page load first. The first WebGL shader compilation after the machine has been
// idle took about 0.6 s longer in our trials (it hit whichever candidate ran first), so it is
// kept out of the measured runs. Measured runs are still fresh processes with empty profiles.
{
  const browser = await launchChrome({ headed });
  try {
    const { page } = await openBenchPage(browser, server.url, { lib: 'sigma', ...SIZES.small, labels: true });
    const warm = await evalWithTimeout(page, () => window.__bench.load(), null, 120_000, 'warm-up');
    log(`warm-up load (discarded): first frame ${round1(warm.firstFrameMs)} ms`);
  } finally {
    await browser.close().catch(() => {});
  }
}

try {
  outer: for (const cand of CANDIDATES) {
    if (only && !only.includes(cand.id)) continue;
    for (const size of sizes) {
      if (cand.kind === '3d' && size !== 'small') continue;
      for (const pass of passes) {
        if (pass === 'nolabels' && (cand.kind !== '2d' || cand.marks)) continue;
        const wanted = pass === 'labels' ? runsLabels : runsNoLabels;
        const loadavgAtStart = os.loadavg().map(round2);
        const power = powerState();
        const runs = [];
        let failures = 0;
        for (let i = 1; runs.filter((r) => !r.error).length < wanted && failures < MAX_FAILURES; i++) {
          const first = runs.every((r) => r.error);
          const r = await oneRun({ cand, size, pass, runIndex: i, baseUrl: server.url, shots: first && size === 'small' && pass === 'labels' && cand.kind !== 'baseline' });
          runs.push(r);
          if (r.error) {
            failures++;
            log(`${cand.id} ${size} ${pass} run ${i}: FAILED in ${r.error.phase} after ${r.error.afterMs} ms: ${r.error.message}`);
            if (r.fatal) {
              fatal = r.error.message;
              break outer;
            }
          } else {
            log(
              `${cand.id} ${size} ${pass} run ${i}: first frame ${r.load?.firstFrameMs ?? '-'} ms, heap ${r.heapAfterLoad.usedMB} MB, ` +
                `camera p50/p95 ${r.camera?.p50 ?? '-'}/${r.camera?.p95 ?? '-'} ms, hover p50/p95 ${r.hover?.p50 ?? '-'}/${r.hover?.p95 ?? '-'} ms, ` +
                `labels ${r.labelsAtFit ?? '-'}/${r.labelsAtZoom4x ?? '-'}`,
            );
          }
        }
        const ok = runs.filter((r) => !r.error);
        const result = {
          candidate: cand.id,
          kind: cand.kind,
          size,
          nodes: SIZES[size].n,
          edges: SIZES[size].e,
          pass,
          measuredAt: new Date().toISOString(),
          loadavgAtStart,
          power,
          headed,
          runsWanted: wanted,
          runsOk: ok.length,
          runsFailed: runs.length - ok.length,
          status: ok.length >= wanted ? 'ok' : ok.length > 0 ? 'partial' : 'failed',
          errors: runs.filter((r) => r.error).map((r) => r.error),
          summary: ok.length ? summarise(ok) : null,
          runs,
        };
        await writeFile(path.join(ROOT, 'raw', `${cand.id}__${size}__${pass}.json`), JSON.stringify(result));
      }
    }
  }
} finally {
  await server.close();
}

if (fatal) {
  console.error(`ABORTED: ${fatal}. Nothing measured on a software renderer is kept; relaunch with --headed.`);
  process.exit(1);
}

const meta = {
  viewport: VIEWPORT,
  deviceScaleFactor: DEVICE_SCALE_FACTOR,
  chromeArgs: CHROME_ARGS,
};
const results = await collect(meta);
log(`wrote results.json (${Object.keys(results.candidates).length} candidates)`);
