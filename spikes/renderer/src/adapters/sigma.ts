// sigma 4.1.4 + graphology 0.26.0.
// API taken from node_modules/sigma/dist/declarations and https://www.sigmajs.org (v4 docs):
// styles + primitives declaration, custom state flags, camera.setState.
import Graph from 'graphology';
import Sigma from 'sigma';
import { pathLine } from 'sigma/rendering';
import { ACTIVE_EDGE, BACKGROUND, DIM_EDGE, DIM_NODE, EDGE_COLORS, KIND_COLORS, type GraphData } from '../gen';
import type { Adapter, MountOptions } from '../harness';

let renderer: any;
let graph: Graph;
let data: GraphData;
let pxPerUnitAtRatio1 = 1;
let prevNodes: string[] = [];
let prevEdges: string[] = [];

export const adapter: Adapter = {
  name: 'sigma',
  notes: {
    renderer: 'WebGL2 (sigma has no other renderer)',
    labels: 'built in, GPU SDF text, density grid LOD (labelDensity 1 and labelGridCellSize 100: defaults; labelRenderedSizeThreshold = shared label rule, default 6)',
    sizes: 'itemSizesReference "positions" + linear zoomToSizeRatioFunction, so sizes are world units like the other candidates',
    edgePaths: 'only pathLine registered (sigma performance guide: unused paths cost vertices)',
    highlight: 'custom node/edge state isActive + graph state hasActiveSubgraph, conditional style rules (the pattern in the v4 hover guide); only changed elements get setNodesState/setEdgesState',
    camera: 'camera.setState({x, y, ratio}) every frame',
  },

  mount(container: HTMLElement, d: GraphData, opts: MountOptions) {
    data = d;
    graph = new Graph({ type: 'directed', multi: false, allowSelfLoops: false });
    for (const n of d.nodes) {
      graph.addNode(n.id, { x: n.x, y: n.y, size: n.size, label: n.label, color: KIND_COLORS[n.kind], kind: n.kind });
    }
    for (const e of d.edges) {
      graph.addDirectedEdgeWithKey(e.id, d.nodes[e.source].id, d.nodes[e.target].id, {
        size: opts.edgeWidth,
        color: EDGE_COLORS[e.typeIndex],
        etype: e.type,
      });
    }

    renderer = new Sigma(graph, container, {
      customNodeState: { isActive: false },
      customEdgeState: { isActive: false },
      customGraphState: { hasActiveSubgraph: false },
      primitives: {
        edges: { paths: [pathLine()] },
      },
      settings: {
        renderLabels: opts.labels,
        labelRenderedSizeThreshold: opts.labelMinRadiusPx,
        itemSizesReference: 'positions',
        zoomToSizeRatioFunction: (ratio: number) => ratio,
        stagePadding: 30,
        minEdgeThickness: 1,
      },
      styles: {
        stage: { background: BACKGROUND },
        nodes: [
          {
            x: { attribute: 'x' },
            y: { attribute: 'y' },
            size: { attribute: 'size' },
            color: { attribute: 'color' },
            label: { attribute: 'label' },
            labelColor: '#1d2330',
          },
          {
            when: (_attrs, state, graphState) => graphState.hasActiveSubgraph && !state.isActive,
            then: { color: DIM_NODE, label: '' },
          },
          {
            whenState: 'isActive',
            then: { depth: 'topNodes', labelVisibility: 'visible' },
          },
        ],
        edges: [
          {
            size: { attribute: 'size' },
            color: { attribute: 'color' },
          },
          {
            when: (_attrs, state, graphState) => graphState.hasActiveSubgraph && !state.isActive,
            then: { color: DIM_EDGE },
          },
          {
            whenState: 'isActive',
            then: { depth: 'topEdges', color: ACTIVE_EDGE },
          },
        ],
      },
    });

    const a = renderer.graphToViewport({ x: 0, y: 0 });
    const b = renderer.graphToViewport({ x: 1, y: 0 });
    pxPerUnitAtRatio1 = Math.hypot(b.x - a.x, b.y - a.y);
    (window as any).__sigma = renderer;
  },

  setCamera(cx, cy, scale) {
    const f = renderer.graphToFramedGraph({ x: cx, y: cy });
    renderer.getCamera().setState({ x: f.x, y: f.y, ratio: pxPerUnitAtRatio1 / scale });
  },

  highlight(index) {
    if (prevNodes.length) renderer.setNodesState(prevNodes, { isActive: false });
    if (prevEdges.length) renderer.setEdgesState(prevEdges, { isActive: false });
    if (index === null) {
      prevNodes = [];
      prevEdges = [];
      renderer.setGraphState({ hasActiveSubgraph: false });
      return;
    }
    const id = data.nodes[index].id;
    prevNodes = [id, ...graph.neighbors(id)];
    prevEdges = graph.edges(id);
    renderer.setNodesState(prevNodes, { isActive: true });
    renderer.setEdgesState(prevEdges, { isActive: true });
    renderer.setGraphState({ hasActiveSubgraph: true });
  },

  labelCount() {
    return renderer.getNodeDisplayedLabels().size;
  },
};
