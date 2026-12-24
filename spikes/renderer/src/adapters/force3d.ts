// 3d-force-graph 1.81.9 (three.js). Measured only for the future 3D toggle: load time and camera
// FPS at the small size. API taken from the package README and dist/3d-force-graph.d.ts.
// The force engine is frozen with cooldownTicks(0) and fixed fx/fy/fz, so no layout runs.
import ForceGraph3D from '3d-force-graph';
import { BACKGROUND, EDGE_COLORS, KIND_COLORS, type GraphData } from '../gen';
import type { Adapter, MountOptions } from '../harness';

const REL_SIZE = 4;

export function makeForce3dAdapter(instanced: boolean): Adapter {
  let fg: any;
  let vh = 0;

  return {
    name: instanced ? '3d-force-graph-instanced' : '3d-force-graph',
    notes: {
      renderer: 'three.js WebGLRenderer (library defaults: antialias, alpha)',
      layout: 'cooldownTicks(0), warmupTicks(0) and fixed fx/fy/fz on every node (no simulation); z is Gaussian per node',
      nodes: instanced
        ? 'optimizeNodeRendering(true): default spheres bundled into InstancedMesh (node drag disabled for bundled nodes)'
        : 'library default: one sphere Mesh per node, nodeResolution 8',
      links: 'linkWidth 0 (constant 1 px THREE.Line), linkOpacity 0.5',
      labels: 'not measured: nodeLabel is a hover tooltip; always-on labels need a sprite package such as three-spritetext',
      highlight: 'not measured (3D candidate: load and camera FPS only)',
      camera: 'cameraPosition({x, y, z}, lookAt, 0) every frame',
    },

    mount(container: HTMLElement, d: GraphData, opts: MountOptions) {
      vh = opts.viewport.height;
      const nodes = d.nodes.map((n) => ({
        id: n.id,
        name: n.label,
        color: KIND_COLORS[n.kind],
        val: Math.pow(n.size / REL_SIZE, 3), // sphere volume, so radius = n.size
        x: n.x,
        y: n.y,
        z: n.z,
        fx: n.x,
        fy: n.y,
        fz: n.z,
      }));
      const links = d.edges.map((e) => ({ source: d.nodes[e.source].id, target: d.nodes[e.target].id, color: EDGE_COLORS[e.typeIndex] }));
      fg = new ForceGraph3D(container, { controlType: 'orbit' })
        .width(opts.viewport.width)
        .height(opts.viewport.height)
        .backgroundColor(BACKGROUND)
        .showNavInfo(false)
        .nodeRelSize(REL_SIZE)
        .nodeOpacity(1)
        .linkWidth(0)
        .linkOpacity(0.5)
        .enableNodeDrag(false)
        .warmupTicks(0)
        .cooldownTicks(0);
      if (instanced) fg.optimizeNodeRendering(true);
      fg.graphData({ nodes, links });
      // Start at the same fit view as the 2D candidates (otherwise the library picks its own
      // default distance on the first data load).
      this.setCamera(opts.fit.cx, opts.fit.cy, opts.fit.scale);
    },

    setCamera(cx, cy, scale) {
      const fov = (fg.camera().fov as number) ?? 50;
      const dist = vh / (2 * scale * Math.tan((fov * Math.PI) / 360));
      fg.cameraPosition({ x: cx, y: cy, z: dist }, { x: cx, y: cy, z: 0 }, 0);
    },

    highlight() {
      /* not measured for the 3D candidate */
    },

    labelCount() {
      return 0;
    },
  };
}
