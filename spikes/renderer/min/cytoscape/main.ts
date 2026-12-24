// Minimal cytoscape 3.35.1 page. The WebGL mode ships in the same bundle (webgl: true), so one
// build stands for both modes; add ?webgl to the URL to switch it on.
import cytoscape from 'cytoscape';
import { EDGE_COLORS, KIND_COLORS, container, data } from '../data';

cytoscape({
  container,
  elements: {
    nodes: data.nodes.map((n) => ({ data: { id: n.id, label: n.label, color: KIND_COLORS[n.kind], d: n.size * 2 }, position: { x: n.x, y: -n.y } })),
    edges: data.edges.map((e) => ({ data: { id: e.id, source: data.nodes[e.source].id, target: data.nodes[e.target].id, color: EDGE_COLORS[e.typeIndex] } })),
  },
  layout: { name: 'preset' },
  webgl: new URLSearchParams(location.search).has('webgl'),
  style: [
    { selector: 'node', style: { width: 'data(d)', height: 'data(d)', 'background-color': 'data(color)', label: 'data(label)', 'font-size': 14, 'min-zoomed-font-size': 9 } },
    { selector: 'edge', style: { width: 1, 'line-color': 'data(color)', 'curve-style': 'haystack' } },
  ],
});
