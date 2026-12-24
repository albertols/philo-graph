// Minimal sigma 4.1.4 + graphology 0.26.0 page: library defaults, labels on.
import Graph from 'graphology';
import Sigma from 'sigma';
import { EDGE_COLORS, KIND_COLORS, container, data } from '../data';

const graph = new Graph();
for (const n of data.nodes) graph.addNode(n.id, { x: n.x, y: n.y, size: 2 + n.size / 3, label: n.label, color: KIND_COLORS[n.kind] });
for (const e of data.edges) graph.addEdgeWithKey(e.id, data.nodes[e.source].id, data.nodes[e.target].id, { size: 1, color: EDGE_COLORS[e.typeIndex] });
new Sigma(graph, container);
