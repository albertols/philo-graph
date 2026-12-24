// cytoscape 3.35.1, canvas renderer and its WebGL mode (renderer: { name: 'canvas', webgl: true }).
// API taken from node_modules/cytoscape/index.d.ts, the v3.35.1 docs (performance.md) and the
// WebGL preview post on blog.js.cytoscape.org.
import cytoscape from 'cytoscape';
import { ACTIVE_EDGE, DIM_EDGE, DIM_NODE, EDGE_COLORS, KIND_COLORS, type GraphData } from '../gen';
import type { Adapter, MountOptions } from '../harness';

const FONT_PER_RADIUS = 1.2;

/** The scale cytoscape uses when it tests min-zoomed-font-size (see eleTextBiggerThanMin). */
function textureScale(zoom: number): number {
  return Math.pow(2, Math.ceil(Math.log2(zoom * window.devicePixelRatio)));
}

export function makeCytoscapeAdapter(webgl: boolean): Adapter {
  let cy: cytoscape.Core;
  let data: GraphData;
  let vw = 0;
  let vh = 0;
  let dimmed = false;
  let prev: cytoscape.CollectionReturnValue | null = null;
  let labelsOn = true;
  let minZoomedFont = 7;

  return {
    name: webgl ? 'cytoscape-webgl' : 'cytoscape-canvas',
    notes: {
      renderer: webgl
        ? 'canvas renderer with webgl: true (WebGL2; marked experimental in index.d.ts; falls back to Canvas 2D above zoom 7.99)'
        : 'default Canvas 2D renderer',
      webglOptions: webgl ? 'webglTexSize 4096, webglTexRows 24, webglBatchSize 2048, webglTexPerBatch 16 (values from the WebGL preview post)' : 'n/a',
      layout: 'preset (positions supplied, no layout run)',
      edges: "curve-style 'haystack' (cheapest; haystack cannot draw arrows)",
      labels: `built in; LOD through font-size in model units (${FONT_PER_RADIUS} x node radius) + min-zoomed-font-size, set so the shared label rule holds at the fit zoom (cytoscape tests it at power-of-two texture levels in device px); labels scale with zoom; no collision avoidance`,
      labelLod: webgl ? 'NOT applied: the WebGL mode ignores min-zoomed-font-size, so all labels are drawn at every zoom' : 'applied (min-zoomed-font-size)',
      highlight: "class toggles inside cy.batch(): one-time addClass('dim') on all elements, then 'hl' on the closed neighbourhood only",
      camera: 'cy.viewport({ zoom, pan }) every frame',
      pixelRatio: 'auto (device pixel ratio)',
    },

    mount(container: HTMLElement, d: GraphData, opts: MountOptions) {
      data = d;
      vw = opts.viewport.width;
      vh = opts.viewport.height;
      labelsOn = opts.labels;
      // cytoscape compares font-size x 2^ceil(log2(zoom x pixelRatio)) (its texture level, in
      // device px) with min-zoomed-font-size, not the on-screen CSS size. The value is chosen so
      // that the shared rule (on-screen radius >= labelMinRadiusPx) holds at the fit zoom; the
      // 4x stop of the camera script is two whole levels away, so it holds there too.
      minZoomedFont = (FONT_PER_RADIUS * opts.labelMinRadiusPx * textureScale(opts.fit.scale)) / opts.fit.scale;
      const nodes = d.nodes.map((n) => ({
        group: 'nodes' as const,
        data: { id: n.id, label: n.label, color: KIND_COLORS[n.kind], d: n.size * 2, fs: n.size * FONT_PER_RADIUS, kind: n.kind },
        position: { x: n.x, y: -n.y },
      }));
      const edges = d.edges.map((e) => ({
        group: 'edges' as const,
        data: { id: e.id, source: d.nodes[e.source].id, target: d.nodes[e.target].id, color: EDGE_COLORS[e.typeIndex], etype: e.type },
      }));

      cy = cytoscape({
        container,
        elements: { nodes, edges },
        layout: { name: 'preset' },
        minZoom: 1e-3,
        maxZoom: 50,
        pixelRatio: 'auto',
        renderer: webgl
          ? { name: 'canvas', webgl: true, webglTexSize: 4096, webglTexRows: 24, webglBatchSize: 2048, webglTexPerBatch: 16 }
          : { name: 'canvas' },
        style: [
          {
            selector: 'node',
            style: {
              width: 'data(d)',
              height: 'data(d)',
              'background-color': 'data(color)',
              label: opts.labels ? 'data(label)' : '',
              'font-size': 'data(fs)',
              'min-zoomed-font-size': minZoomedFont,
              color: '#1d2330',
            },
          },
          {
            selector: 'edge',
            style: { width: opts.edgeWidth, 'line-color': 'data(color)', 'curve-style': 'haystack' },
          },
          { selector: 'node.dim', style: { 'background-color': DIM_NODE, label: '' } },
          { selector: 'edge.dim', style: { 'line-color': DIM_EDGE } },
          {
            selector: 'node.hl',
            style: { 'background-color': 'data(color)', label: 'data(label)', 'min-zoomed-font-size': 0, 'z-index': 10 },
          },
          { selector: 'edge.hl', style: { 'line-color': ACTIVE_EDGE, 'z-index': 10 } },
        ],
      } as cytoscape.CytoscapeOptions);
      (window as any).__cy = cy;
    },

    setCamera(cx, cy_, scale) {
      cy.viewport({ zoom: scale, pan: { x: vw / 2 - cx * scale, y: vh / 2 + cy_ * scale } });
    },

    highlight(index) {
      cy.batch(() => {
        if (index === null) {
          if (dimmed) cy.elements().removeClass('dim hl');
          dimmed = false;
          prev = null;
          return;
        }
        if (!dimmed) {
          cy.elements().addClass('dim');
          dimmed = true;
        }
        if (prev) prev.removeClass('hl');
        prev = cy.getElementById(data.nodes[index].id).closedNeighborhood();
        prev.addClass('hl');
      });
    },

    labelCount() {
      if (!labelsOn) return 0;
      const scale = textureScale(cy.zoom());
      const ext = cy.extent();
      let count = 0;
      for (const n of data.nodes) {
        const y = -n.y;
        if (n.x < ext.x1 || n.x > ext.x2 || y < ext.y1 || y > ext.y2) continue;
        // WebGL mode never consults min-zoomed-font-size (no reference to it in
        // src/extensions/renderer/canvas/webgl/), so every labelled node in view is drawn.
        if (webgl || n.size * FONT_PER_RADIUS * scale >= minZoomedFont) count++;
      }
      return count;
    },
  };
}
