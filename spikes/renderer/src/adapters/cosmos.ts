// @cosmos.gl/graph 3.6.2 (luma.gl 9.3.6, WebGL2).
// API taken from node_modules/@cosmos.gl/graph/dist/{index,config}.d.ts and the package README.
// The simulation is switched off (enableSimulation: false) and positions are passed through
// unscaled (rescalePositions: false), so no force layout runs at any point.
// cosmos.gl has no label renderer; the labels here are a DOM overlay written for this spike.
import { Graph } from '@cosmos.gl/graph';
import { BACKGROUND, EDGE_COLORS, KIND_COLORS, hexToRgb01, type GraphData } from '../gen';
import type { Adapter, MountOptions } from '../harness';

const MAX_LABELS = 150;
const CELL_W = 120;
const CELL_H = 22;

let graph: Graph;
let data: GraphData;
let vw = 0;
let vh = 0;
let origin = 2048; // world origin of cosmos space = spaceSize / 2 (default spaceSize 4096)
let labelsOn = true;
let labelMinRadiusPx = 6;
let overlay: HTMLDivElement | null = null;
const pool: HTMLDivElement[] = [];
let shown = 0;
let bySize: number[] = [];
let highlighted: Set<number> | null = null;

function updateLabels(scale: number) {
  if (!overlay) return;
  const used = new Set<number>();
  let k = 0;
  for (const i of bySize) {
    if (k >= MAX_LABELS) break;
    const n = data.nodes[i];
    const forced = highlighted !== null && highlighted.has(i);
    if (highlighted !== null && !forced) continue;
    // bySize is sorted by size, so once a node is too small on screen all the rest are too.
    if (!forced && n.size * scale < labelMinRadiusPx) break;
    const [sx, sy] = graph.spaceToScreenPosition([n.x + origin, n.y + origin]);
    if (sx < 0 || sx > vw || sy < 0 || sy > vh) continue;
    const cell = Math.floor(sx / CELL_W) * 10000 + Math.floor(sy / CELL_H);
    if (used.has(cell)) continue;
    used.add(cell);
    const el = pool[k++];
    el.textContent = n.label;
    el.style.transform = `translate(${Math.round(sx + n.size * scale + 3)}px, ${Math.round(sy - 8)}px)`;
    el.style.display = 'block';
  }
  for (let j = k; j < shown; j++) pool[j].style.display = 'none';
  shown = k;
}

let lastScale = 1;

export const adapter: Adapter = {
  name: 'cosmos.gl',
  notes: {
    renderer: 'WebGL2 through luma.gl 9.3.6',
    simulation: 'enableSimulation: false, rescalePositions: false, fitViewOnInit: false, transitionDuration: 0 (no force layout, no animation)',
    sizes: 'scalePointsOnZoom: true and scaleLinksOnZoom: true, so sizes are world units like the other candidates',
    links: 'linkVisibilityDistanceRange fading disabled (linkVisibilityMinTransparency 1) so long links stay opaque like the other candidates',
    labels: `none in the library; spike-written DOM overlay: up to ${MAX_LABELS} divs, biggest nodes first, on-screen radius >= the shared label rule, one label per ${CELL_W}x${CELL_H} px cell`,
    highlight: 'setConfigPartial({ highlightedPointIndices, highlightedLinkIndices, focusedPointIndex }) (config-driven highlighting, v3)',
    camera: 'setViewTransform({ k, x, y }) every frame',
  },

  async mount(container: HTMLElement, d: GraphData, opts: MountOptions) {
    data = d;
    vw = opts.viewport.width;
    vh = opts.viewport.height;
    labelsOn = opts.labels;
    labelMinRadiusPx = opts.labelMinRadiusPx;

    const n = d.nodes.length;
    const positions = new Float32Array(n * 2);
    const colors = new Float32Array(n * 4);
    const sizes = new Float32Array(n);
    const kindRgb = Object.fromEntries(Object.entries(KIND_COLORS).map(([k, v]) => [k, hexToRgb01(v)]));
    for (let i = 0; i < n; i++) {
      const node = d.nodes[i];
      positions[i * 2] = node.x + origin;
      positions[i * 2 + 1] = node.y + origin;
      const c = kindRgb[node.kind];
      colors[i * 4] = c[0];
      colors[i * 4 + 1] = c[1];
      colors[i * 4 + 2] = c[2];
      colors[i * 4 + 3] = 1;
      sizes[i] = node.size * 2; // cosmos sizes are diameters
    }
    const m = d.edges.length;
    const links = new Float32Array(m * 2);
    const linkColors = new Float32Array(m * 4);
    const edgeRgb = EDGE_COLORS.map(hexToRgb01);
    for (let j = 0; j < m; j++) {
      const e = d.edges[j];
      links[j * 2] = e.source;
      links[j * 2 + 1] = e.target;
      const c = edgeRgb[e.typeIndex];
      linkColors[j * 4] = c[0];
      linkColors[j * 4 + 1] = c[1];
      linkColors[j * 4 + 2] = c[2];
      linkColors[j * 4 + 3] = 1;
    }

    graph = new Graph(container as HTMLDivElement, {
      enableSimulation: false,
      rescalePositions: false,
      fitViewOnInit: false,
      transitionDuration: 0,
      backgroundColor: BACKGROUND,
      scalePointsOnZoom: true,
      scaleLinksOnZoom: true,
      linkDefaultWidth: opts.edgeWidth,
      linkDefaultArrows: false,
      curvedLinks: false,
      linkVisibilityDistanceRange: [50, 150],
      linkVisibilityMinTransparency: 1,
      pointGreyoutOpacity: 0.15,
      linkGreyoutOpacity: 0.08,
      pixelRatio: window.devicePixelRatio,
    });
    origin = 2048;
    graph.setPointPositions(positions);
    graph.setPointColors(colors);
    graph.setPointSizes(sizes);
    graph.setLinks(links);
    graph.setLinkColors(linkColors);
    graph.render();
    await graph.ready;
    this.setCamera(opts.fit.cx, opts.fit.cy, opts.fit.scale);

    if (labelsOn) {
      bySize = d.nodes.map((x) => x.index).sort((a, b) => d.nodes[b].size - d.nodes[a].size);
      overlay = document.createElement('div');
      overlay.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;font:12px Helvetica,Arial,sans-serif;color:#1d2330;';
      for (let i = 0; i < MAX_LABELS; i++) {
        const el = document.createElement('div');
        el.style.cssText = 'position:absolute;left:0;top:0;white-space:nowrap;display:none;will-change:transform;';
        overlay.appendChild(el);
        pool.push(el);
      }
      container.appendChild(overlay);
      updateLabels(opts.fit.scale);
    }
    (window as any).__cosmos = graph;
  },

  setCamera(cx, cy, scale) {
    // d3-zoom convention documented on setViewTransform:
    //   screenX = k * (spaceX - ox + w / 2) + x ;  screenY = k * (oy - spaceY + h / 2) + y
    const sx = cx + origin;
    const sy = cy + origin;
    graph.setViewTransform({
      k: scale,
      x: vw / 2 - scale * (sx - origin + vw / 2),
      y: vh / 2 - scale * (origin - sy + vh / 2),
    });
    lastScale = scale;
    if (labelsOn) updateLabels(scale);
  },

  highlight(index) {
    if (index === null) {
      highlighted = null;
      graph.setConfigPartial({ highlightedPointIndices: undefined, highlightedLinkIndices: undefined, focusedPointIndex: undefined });
    } else {
      const points = [index, ...graph.getNeighboringPointIndices(index)];
      highlighted = new Set(points);
      graph.setConfigPartial({
        highlightedPointIndices: points,
        highlightedLinkIndices: graph.getConnectedLinkIndices(index),
        focusedPointIndex: index,
      });
    }
    if (labelsOn) updateLabels(lastScale);
  },

  labelCount() {
    return shown;
  },
};
