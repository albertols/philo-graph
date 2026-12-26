// Measurement harness shared by every candidate. Each candidate implements `Adapter`; the
// harness owns the data, the camera path, the hover script and all timing. Playwright calls
// the functions exposed on `window.__bench`.

import { checksum, generate, mulberry32, type GraphData } from './gen';

export interface MountOptions {
  labels: boolean;
  /** Edge width in world units (about 0.6 CSS px at the fit zoom). */
  edgeWidth: number;
  viewport: { width: number; height: number };
  /** Scale (CSS px per world unit) and centre that show the whole graph with 30 px padding. */
  fit: { cx: number; cy: number; scale: number };
  /**
   * Label level-of-detail rule shared by the candidates that let us configure one: a node gets a
   * label when its on-screen radius is at least this many CSS px.
   */
  labelMinRadiusPx: number;
}

export interface Adapter {
  name: string;
  /** Free-text facts about how the candidate was configured, copied into results.json. */
  notes: Record<string, string | number | boolean>;
  /** Build library structures from the in-memory data and start rendering. */
  mount(container: HTMLElement, data: GraphData, opts: MountOptions): void | Promise<void>;
  /** Put world point (cx, cy) at the viewport centre with `scale` CSS px per world unit. */
  setCamera(cx: number, cy: number, scale: number): void;
  /** Emphasise node `index` and its neighbours and dim everything else; null clears. */
  highlight(index: number | null): void;
  /** Number of node labels currently drawn. */
  labelCount(): number;
  /**
   * Optional: ask the library to re-evaluate which labels are shown after a programmatic camera
   * change. Only used before labels are counted or a screenshot is taken, never in a timed run.
   */
  refreshLabels?(): void | Promise<void>;
  /**
   * Optional: for a candidate whose content arrives after the first frame (pictures). Resolves
   * at the end of the first frame that drew all of it, and rejects when a part can not arrive.
   */
  contentDrawn?(): Promise<ContentReport>;
}

/** What a candidate reports about content that arrived after the first frame. */
export interface ContentReport {
  wanted: number;
  drawn: number;
  failed: number;
  /** How many times the library built its atlas again while the content arrived. */
  atlasUpdates: number;
  atlasTextures: { width: number; height: number }[];
  /** RGBA bytes of all atlas textures, without their mipmaps, in MB. */
  atlasMB: number;
  /** performance.now() at the end of the frame that drew all of it. */
  at: number;
}

interface DrawStats {
  units: number;
  calls: number;
}

const draw: DrawStats = { units: 0, calls: 0 };

/**
 * Counts what is submitted for drawing, without changing it. "units" is vertices x instances for
 * WebGL and one per fill/stroke/drawImage/fillText for Canvas 2D. Used for two things only:
 * (1) detecting the first frame in which the graph was really drawn, and (2) checking that a
 * candidate redraws during the scripted runs instead of skipping frames.
 */
function instrumentDrawCalls(): void {
  const patchGL = (proto: any) => {
    if (!proto) return;
    const wrap = (name: string, unitsOf: (args: any[]) => number) => {
      const orig = proto[name];
      if (typeof orig !== 'function') return;
      proto[name] = function (...args: any[]) {
        draw.units += unitsOf(args);
        draw.calls++;
        return orig.apply(this, args);
      };
    };
    wrap('drawArrays', (a) => a[2]);
    wrap('drawElements', (a) => a[1]);
    wrap('drawArraysInstanced', (a) => a[2] * a[3]);
    wrap('drawElementsInstanced', (a) => a[1] * a[4]);
    wrap('drawRangeElements', (a) => a[3]);
  };
  patchGL((globalThis as any).WebGL2RenderingContext?.prototype);
  patchGL((globalThis as any).WebGLRenderingContext?.prototype);

  // Canvas 2D, on-screen and offscreen (cytoscape rasterises into OffscreenCanvas caches).
  for (const ctor of ['CanvasRenderingContext2D', 'OffscreenCanvasRenderingContext2D']) {
    const c2d = (globalThis as any)[ctor]?.prototype;
    if (!c2d) continue;
    for (const name of ['fill', 'stroke', 'drawImage', 'fillText', 'strokeText', 'fillRect']) {
      const orig = c2d[name];
      if (typeof orig !== 'function') continue;
      c2d[name] = function (...args: any[]) {
        draw.units++;
        draw.calls++;
        return orig.apply(this, args);
      };
    }
  }
}

interface TrackedContext {
  canvas: HTMLCanvasElement;
  type: string;
  ctx: any;
}
const contexts: TrackedContext[] = [];

/** Remembers every canvas context the candidate creates, so the GPU can be synchronised later. */
function trackContexts(): void {
  const seen = new WeakSet<object>();
  const orig = HTMLCanvasElement.prototype.getContext as any;
  (HTMLCanvasElement.prototype as any).getContext = function (this: HTMLCanvasElement, type: string, ...rest: any[]) {
    const ctx = orig.call(this, type, ...rest);
    if (ctx && !seen.has(ctx)) {
      seen.add(ctx);
      contexts.push({ canvas: this, type, ctx });
    }
    return ctx;
  };
}

/** Resolves when the GPU process has executed everything submitted so far on a WebGL2 context. */
function fence(gl: WebGL2RenderingContext): Promise<void> {
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  if (!sync) return Promise.resolve();
  return new Promise((res) => {
    const poll = () => {
      const st = gl.clientWaitSync(sync, 0, 0);
      if (st === gl.TIMEOUT_EXPIRED) {
        setTimeout(poll, 0);
      } else {
        gl.deleteSync(sync);
        res();
      }
    };
    setTimeout(poll, 0);
  });
}

/**
 * Waits until the GPU work behind every on-screen canvas is finished. WebGL2: fence sync.
 * Canvas 2D: a 1x1 ImageBitmap of the canvas is read back through a separate software canvas,
 * which forces the deferred 2D raster without reading from (and de-accelerating) the candidate's
 * own canvas. Used once, for the first-frame time.
 */
async function gpuSync(): Promise<void> {
  for (const { canvas, type, ctx } of contexts) {
    if (!canvas.isConnected || canvas.width === 0 || canvas.height === 0) continue;
    try {
      if (type === 'webgl2') {
        await fence(ctx as WebGL2RenderingContext);
      } else if (type === 'webgl' || type === 'experimental-webgl') {
        ctx.readPixels(0, 0, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, new Uint8Array(4));
      } else if (type === '2d') {
        const bmp = await createImageBitmap(canvas, 0, 0, 1, 1);
        const probe = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!;
        probe.drawImage(bmp, 0, 0);
        probe.getImageData(0, 0, 1, 1);
        bmp.close();
      }
    } catch {
      /* a context we cannot sync is skipped; the commit time is still recorded */
    }
  }
}

const nextFrame = () => new Promise<number>((res) => requestAnimationFrame(res));

/**
 * Resolves with performance.now() in a task that runs right after the next frame has been
 * produced by the main thread (rAF callbacks, style, layout, paint, commit).
 */
const afterNextFrame = () =>
  new Promise<number>((res) =>
    requestAnimationFrame(() => {
      const ch = new MessageChannel();
      ch.port1.onmessage = () => res(performance.now());
      ch.port2.postMessage(0);
    }),
  );

function webglInfo() {
  const c = document.createElement('canvas');
  const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
  if (!gl) return { vendor: null, renderer: null };
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const out = {
    vendor: ext ? (gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) as string) : null,
    renderer: ext ? (gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) as string) : null,
  };
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return out;
}

export interface FrameRun {
  /** Deltas between consecutive requestAnimationFrame timestamps, ms. */
  deltas: number[];
  /** Same frames, timed with performance.now() inside the rAF callback (cross-check). */
  nowDeltas: number[];
  /** Frames in which the candidate submitted at least one draw call. */
  framesWithDraws: number;
  /** Synchronous JS time of each scripted update (camera set or highlight), ms. */
  updateCosts: number[];
  durationMs: number;
}

export function startBench(adapter: Adapter | null): void {
  const params = new URLSearchParams(location.search);
  const nNodes = Number(params.get('n') ?? 3000);
  const nEdges = Number(params.get('e') ?? 10000);
  const labels = params.get('labels') !== '0';
  const seed = Number(params.get('seed') ?? 42);

  instrumentDrawCalls();
  trackContexts();

  const container = document.getElementById('graph') as HTMLElement;
  const width = container.clientWidth;
  const height = container.clientHeight;

  const tGen = performance.now();
  const data = generate(nNodes, nEdges, seed);
  const genMs = performance.now() - tGen;

  const PAD = 30;
  const bw = data.bbox.maxX - data.bbox.minX;
  const bh = data.bbox.maxY - data.bbox.minY;
  const fit = {
    cx: (data.bbox.minX + data.bbox.maxX) / 2,
    cy: (data.bbox.minY + data.bbox.maxY) / 2,
    scale: Math.min((width - 2 * PAD) / bw, (height - 2 * PAD) / bh),
  };
  const edgeWidth = 0.6 / fit.scale;
  let maxSize = 0;
  for (const n of data.nodes) if (n.size > maxSize) maxSize = n.size;
  // 6 px (sigma's default threshold), lowered when even the biggest node is smaller than that at
  // the fit zoom, so that the overview of the large graph still labels its hubs.
  const labelMinRadiusPx = Math.min(6, 0.8 * maxSize * fit.scale);

  // Camera targets: the clusters nearest to two fixed points left and right of the centre.
  const nearestCluster = (x: number, y: number) => {
    let best = data.clusters[0];
    let bd = Infinity;
    for (const c of data.clusters) {
      const d = (c.x - x) ** 2 + (c.y - y) ** 2;
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best;
  };
  const A = nearestCluster(fit.cx - 0.22 * bw, fit.cy + 0.12 * bh);
  const B = nearestCluster(fit.cx + 0.22 * bw, fit.cy - 0.12 * bh);
  const ZOOM = 4;

  /** Camera state at progress p in [0, 1]: first half zooms to 4x on cluster A, second half pans A -> B. */
  const cameraAt = (p: number) => {
    if (p <= 0.5) {
      const u = p / 0.5;
      const scale = fit.scale * Math.pow(ZOOM, u);
      // Keep A's on-screen offset shrinking linearly, so the zoom homes in on the cluster.
      const k = (fit.scale * (1 - u)) / scale;
      return { cx: A.x - (A.x - fit.cx) * k, cy: A.y - (A.y - fit.cy) * k, scale };
    }
    const v = (p - 0.5) / 0.5;
    return { cx: A.x + (B.x - A.x) * v, cy: A.y + (B.y - A.y) * v, scale: fit.scale * ZOOM };
  };

  async function load() {
    if (!adapter) return { firstFrameMs: 0, commitMs: 0, mountMs: 0, framesWaited: 0, drawCallsUntilFirstFrame: 0 };
    const opts: MountOptions = { labels, edgeWidth, viewport: { width, height }, fit, labelMinRadiusPx };
    // "The graph was drawn" = at least one primitive per node has been submitted since t0, so an
    // early cleared-but-empty frame does not count.
    const threshold = nNodes;
    draw.units = 0;
    draw.calls = 0;
    const t0 = performance.now();
    await adapter.mount(container, data, opts);
    const mountMs = performance.now() - t0;
    let framesWaited = 0;
    let commitMs = -1;
    let firstFrameMs = -1;
    const deadline = t0 + 300_000;
    for (;;) {
      // Checked right after a frame has been committed: if the draw calls are in by then, that
      // frame contained the graph.
      const now = await afterNextFrame();
      framesWaited++;
      if (draw.units >= threshold) {
        commitMs = now - t0;
        const drawCallsUntilFirstFrame = draw.calls;
        await gpuSync();
        firstFrameMs = performance.now() - t0;
        const first = { firstFrameMs, commitMs, mountMs, framesWaited, drawCallsUntilFirstFrame };
        if (!adapter.contentDrawn) return first;
        // A second moment, for content that arrives after the first frame: the end of the frame
        // that drew all of it, after a GPU sync. The longest gap between two animation frames
        // on the way there shows what the reader feels while the content arrives.
        let watching = true;
        let previous = 0;
        let longestFrameMs = 0;
        const watch = (ts: number) => {
          if (!watching) return;
          if (previous > 0 && ts - previous > longestFrameMs) longestFrameMs = ts - previous;
          previous = ts;
          requestAnimationFrame(watch);
        };
        requestAnimationFrame(watch);
        try {
          const content = await adapter.contentDrawn();
          await gpuSync();
          const contentDrawnMs = performance.now() - t0;
          // Two more frames, so that the gap around the last atlas update is seen as well.
          await nextFrame();
          await nextFrame();
          return { ...first, contentDrawnMs, contentRenderedMs: content.at - t0, longestFrameUntilContentMs: longestFrameMs, content };
        } finally {
          watching = false;
        }
      }
      if (now > deadline) break;
    }
    return { firstFrameMs, commitMs, mountMs, framesWaited, drawCallsUntilFirstFrame: draw.calls };
  }

  async function runFrames(durationMs: number, onFrame: (elapsed: number) => void): Promise<FrameRun> {
    const deltas: number[] = [];
    const nowDeltas: number[] = [];
    const updateCosts: number[] = [];
    let framesWithDraws = 0;
    const start = await nextFrame();
    let last = start;
    let lastNow = performance.now();
    let callsAtLast = draw.calls;
    for (;;) {
      const elapsed = last - start;
      if (elapsed >= durationMs) break;
      const c0 = performance.now();
      onFrame(elapsed);
      updateCosts.push(performance.now() - c0);
      const ts = await nextFrame();
      const now = performance.now();
      deltas.push(ts - last);
      nowDeltas.push(now - lastNow);
      if (draw.calls > callsAtLast) framesWithDraws++;
      callsAtLast = draw.calls;
      last = ts;
      lastNow = now;
    }
    return { deltas, nowDeltas, framesWithDraws, updateCosts, durationMs: last - start };
  }

  async function idle(ms: number) {
    const start = await nextFrame();
    while ((await nextFrame()) - start < ms) {
      /* let the candidate finish async work (fonts, atlases, React commits) */
    }
  }

  async function cameraRun(durationMs = 5000): Promise<FrameRun> {
    if (!adapter) throw new Error('no adapter');
    adapter.setCamera(fit.cx, fit.cy, fit.scale);
    await idle(300);
    const run = await runFrames(durationMs, (elapsed) => {
      const s = cameraAt(Math.min(1, elapsed / durationMs));
      adapter.setCamera(s.cx, s.cy, s.scale);
    });
    return run;
  }

  async function hoverRun(durationMs = 5000, everyMs = 100): Promise<FrameRun & { picks: number }> {
    if (!adapter) throw new Error('no adapter');
    adapter.setCamera(fit.cx, fit.cy, fit.scale);
    await idle(300);
    const rand = mulberry32(7);
    let nextPickAt = 0;
    let picks = 0;
    const highlightCosts: number[] = [];
    const run = await runFrames(durationMs, (elapsed) => {
      if (elapsed >= nextPickAt) {
        nextPickAt += everyMs;
        // Skip isolated nodes: hovering them highlights nothing.
        let idx = Math.floor(rand() * nNodes);
        for (let tries = 0; tries < 20 && data.adjacency[idx].length === 0; tries++) {
          idx = Math.floor(rand() * nNodes);
        }
        const c0 = performance.now();
        adapter.highlight(idx);
        highlightCosts.push(performance.now() - c0);
        picks++;
      }
    });
    adapter.highlight(null);
    await idle(200);
    return { ...run, updateCosts: highlightCosts, picks };
  }

  async function labelsAt(where: 'fit' | 'zoom'): Promise<number> {
    if (!adapter) return 0;
    const s = where === 'fit' ? { cx: fit.cx, cy: fit.cy, scale: fit.scale } : cameraAt(0.5);
    adapter.setCamera(s.cx, s.cy, s.scale);
    await idle(300);
    if (adapter.refreshLabels) {
      await adapter.refreshLabels();
      await idle(1500);
    }
    await idle(400);
    return adapter.labelCount();
  }

  async function heap() {
    const g = (globalThis as any).gc;
    if (typeof g === 'function') {
      g();
      await idle(100);
      g();
    }
    const m = (performance as any).memory;
    return m
      ? { usedJSHeapSize: m.usedJSHeapSize as number, totalJSHeapSize: m.totalJSHeapSize as number, gcExposed: typeof g === 'function' }
      : null;
  }

  function info() {
    const canvases = Array.from(document.querySelectorAll('canvas')).map((c) => ({
      width: c.width,
      height: c.height,
      cssWidth: c.clientWidth,
      cssHeight: c.clientHeight,
    }));
    return {
      candidate: adapter?.name ?? 'baseline',
      notes: adapter?.notes ?? {},
      nNodes: data.nodes.length,
      nEdges: data.edges.length,
      nClusters: data.clusters.length,
      checksum: checksum(data),
      genMs,
      labels,
      viewport: { width, height },
      devicePixelRatio: window.devicePixelRatio,
      fitScale: fit.scale,
      edgeWidthWorld: edgeWidth,
      labelMinRadiusPx,
      contexts: contexts.filter((c) => c.canvas.isConnected).map((c) => c.type),
      canvases,
      webgl: webglInfo(),
      userAgent: navigator.userAgent,
    };
  }

  (window as any).__bench = { load, cameraRun, hoverRun, labelsAt, heap, info, idle, setCamera: (p: number) => {
    const s = cameraAt(p);
    adapter?.setCamera(s.cx, s.cy, s.scale);
  } };
  (window as any).__benchReady = true;
}
