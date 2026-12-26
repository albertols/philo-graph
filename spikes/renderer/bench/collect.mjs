// Merges raw/*.json (written by bench/run.mjs) and raw/bundle-sizes.json (scripts/sizes.mjs) into
// results.json. Can be run on its own: node bench/collect.mjs
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHROME_ARGS, DEVICE_SCALE_FACTOR, ROOT, VIEWPORT } from './lib.mjs';

const require = createRequire(import.meta.url);

const PACKAGES = [
  'sigma',
  '@sigma/node-image',
  'graphology',
  'cytoscape',
  'reagraph',
  '@cosmos.gl/graph',
  '@luma.gl/core',
  '3d-force-graph',
  'react',
  'react-dom',
  'vite',
  'playwright',
  'typescript',
];

async function installedVersion(name) {
  try {
    // Walk up from the resolved entry to the package.json that carries this package name.
    let dir = path.dirname(require.resolve(name, { paths: [ROOT] }));
    for (let i = 0; i < 6; i++) {
      try {
        const pkg = JSON.parse(await readFile(path.join(dir, 'package.json'), 'utf8'));
        if (pkg.name === name) return pkg.version;
      } catch {
        /* keep walking */
      }
      dir = path.dirname(dir);
    }
  } catch {
    /* not resolvable through "main": read it directly */
  }
  try {
    return JSON.parse(await readFile(path.join(ROOT, 'node_modules', name, 'package.json'), 'utf8')).version;
  } catch {
    return null;
  }
}

const uniq = (values) => [...new Set(values.filter((v) => v !== undefined && v !== null))];

export async function collect(meta = { viewport: VIEWPORT, deviceScaleFactor: DEVICE_SCALE_FACTOR, chromeArgs: CHROME_ARGS }) {
  const rawDir = path.join(ROOT, 'raw');
  const files = (await readdir(rawDir)).filter((f) => f.includes('__') && f.endsWith('.json')).sort();
  const candidates = {};
  const datasets = {};
  const chrome = [];
  const webgl = [];
  const userAgents = [];
  const headed = [];
  const measuredAt = [];
  const loadavg = [];

  for (const f of files) {
    const r = JSON.parse(await readFile(path.join(rawDir, f), 'utf8'));
    const c = (candidates[r.candidate] ??= { kind: r.kind, notes: null });
    const okRuns = r.runs.filter((x) => !x.error);
    const info = okRuns[0]?.info;
    if (info) {
      c.notes ??= info.notes;
      c.contexts ??= info.contexts;
      c.canvases ??= info.canvases;
      datasets[r.size] ??= {
        nodes: info.nNodes,
        edges: info.nEdges,
        clusters: info.nClusters,
        checksum: info.checksum,
        fitScalePxPerUnit: info.fitScale,
        edgeWidthWorldUnits: info.edgeWidthWorld,
        labelMinRadiusPx: info.labelMinRadiusPx,
      };
      if (datasets[r.size].checksum !== info.checksum) throw new Error(`dataset checksum differs in ${f}`);
      userAgents.push(info.userAgent);
    }
    for (const x of r.runs) {
      chrome.push(x.chrome);
      if (x.webgl) webgl.push(`${x.webgl.vendor} | ${x.webgl.renderer}`);
    }
    headed.push(r.headed);
    measuredAt.push(r.measuredAt);
    loadavg.push(r.loadavgAtStart[0]);
    ((c[r.size] ??= {})[r.pass]) = {
      status: r.status,
      runsOk: r.runsOk,
      runsFailed: r.runsFailed,
      errors: r.errors,
      measuredAt: r.measuredAt,
      loadavgAtStart: r.loadavgAtStart,
      power: r.power ?? null,
      consoleErrors: uniq(okRuns.flatMap((x) => x.consoleErrors ?? [])),
      consoleWarnings: uniq(okRuns.flatMap((x) => x.consoleWarnings ?? [])),
      externalRequests: uniq(okRuns.flatMap((x) => x.externalRequests ?? [])),
      genMs: okRuns.map((x) => Math.round(x.info.genMs * 10) / 10),
      ...r.summary,
    };
  }

  let bundleSizes = null;
  try {
    bundleSizes = JSON.parse(await readFile(path.join(rawDir, 'bundle-sizes.json'), 'utf8'));
  } catch {
    /* scripts/sizes.mjs has not been run yet */
  }

  const versions = {};
  for (const p of PACKAGES) versions[p] = await installedVersion(p);

  const results = {
    generatedAt: new Date().toISOString(),
    measuredBetween: [measuredAt.sort()[0] ?? null, measuredAt[measuredAt.length - 1] ?? null],
    environment: {
      cpu: os.cpus()[0]?.model,
      logicalCores: os.cpus().length,
      memoryGB: Math.round(os.totalmem() / 2 ** 30),
      os: `${os.type()} ${os.release()} ${os.arch()}`,
      node: process.version,
      browser: uniq(chrome),
      userAgent: uniq(userAgents),
      headless: uniq(headed).map((h) => !h),
      webglVendorAndRenderer: uniq(webgl),
      viewportCssPx: meta.viewport,
      deviceScaleFactor: meta.deviceScaleFactor,
      chromeArgs: meta.chromeArgs,
      loadavg1mAtStartOfEachCombination: { min: Math.min(...loadavg), max: Math.max(...loadavg) },
    },
    versions,
    method: {
      runs: 'every run is a fresh Chrome process and page; summary values are medians over the successful runs, with min, max and every per-run value next to them',
      firstFrameMs:
        'from just before adapter.mount() (generated data already in memory) to the end of the first frame in which at least one draw primitive per node had been submitted, followed by a GPU sync (WebGL2 fenceSync, or a 1x1 read-back for Canvas 2D); commitMs is the same without the GPU sync; mountMs is the synchronous part of the library call',
      camera: '5 s scripted move through the library camera API, set every requestAnimationFrame: 2.5 s zoom from fit to 4x on one cluster, then 2.5 s pan to another cluster; frame time = delta of consecutive rAF timestamps',
      hover: '5 s at the fit view; every 100 ms a seeded random non-isolated node is emphasised with its neighbours and incident edges and the rest is dimmed; frame time as above; updateCost = synchronous JS time of the highlight call',
      mainThreadBusyPct: 'renderer main-thread task time during the run / wall time (CDP Performance.getMetrics TaskDuration); GPU time is not included',
      contentDrawnMs:
        'portrait candidates only: from just before adapter.mount() to the end of the frame that drew every picture, after a GPU sync; longestFrameUntilContentMs is the longest gap between two animation frames on the way there; atlasMB is the RGBA size of the atlas textures without mipmaps',
      heapAfterLoadMB: 'performance.memory.usedJSHeapSize 1.5 s after the first frame, after two gc() calls (--expose-gc, --enable-precise-memory-info); the baseline candidate is the same page with the data only',
      labels: 'node labels on screen at the fit view and at the 4x stop of the camera script, counted through each library (see notes.labels of each candidate)',
      passes: 'labels = labels on (primary); nolabels = same page with labels off (camera and hover only matter)',
      frameCap: 'the display pipeline is capped at 60 Hz (16.7 ms): a candidate at 16.7 ms is at the cap, not at its limit',
    },
    datasets,
    bundleSizes,
    candidates,
  };
  // Pretty-printed, with arrays of plain numbers kept on one line.
  const json = JSON.stringify(results, null, 1).replace(/\[\s+(-?[\d.]+(?:,\s+-?[\d.]+)*)\s+\]/g, (_m, inner) => `[${inner.replace(/\s+/g, ' ')}]`);
  await writeFile(path.join(ROOT, 'results.json'), `${json}\n`);
  return results;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = await collect();
  console.log(`results.json: ${Object.keys(r.candidates).join(', ')}`);
}
