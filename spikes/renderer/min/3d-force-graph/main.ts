// Minimal 3d-force-graph 1.81.9 page: fixed positions, force engine frozen.
import ForceGraph3D from '3d-force-graph';
import { EDGE_COLORS, KIND_COLORS, container, data } from '../data';

new ForceGraph3D(container)
  .backgroundColor('#fafafa')
  .warmupTicks(0)
  .cooldownTicks(0)
  .linkWidth(0)
  .graphData({
    nodes: data.nodes.map((n) => ({ id: n.id, name: n.label, color: KIND_COLORS[n.kind], val: n.size, fx: n.x, fy: n.y, fz: n.z })),
    links: data.edges.map((e) => ({ source: data.nodes[e.source].id, target: data.nodes[e.target].id, color: EDGE_COLORS[e.typeIndex] })),
  });
