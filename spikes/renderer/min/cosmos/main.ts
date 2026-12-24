// Minimal @cosmos.gl/graph 3.6.2 page: fixed positions, simulation off. cosmos.gl draws no labels.
import { Graph } from '@cosmos.gl/graph';
import { EDGE_COLORS, KIND_COLORS, container, data, hexToRgb01 } from '../data';

const ORIGIN = 2048; // centre of the default 4096 space
const positions = new Float32Array(data.nodes.length * 2);
const colors = new Float32Array(data.nodes.length * 4);
const sizes = new Float32Array(data.nodes.length);
data.nodes.forEach((n, i) => {
  positions.set([n.x + ORIGIN, n.y + ORIGIN], i * 2);
  colors.set([...hexToRgb01(KIND_COLORS[n.kind]), 1], i * 4);
  sizes[i] = n.size * 2;
});
const links = new Float32Array(data.edges.length * 2);
const linkColors = new Float32Array(data.edges.length * 4);
data.edges.forEach((e, j) => {
  links.set([e.source, e.target], j * 2);
  linkColors.set([...hexToRgb01(EDGE_COLORS[e.typeIndex]), 1], j * 4);
});

const graph = new Graph(container, { enableSimulation: false, rescalePositions: false, backgroundColor: '#fafafa', fitViewOnInit: true });
graph.setPointPositions(positions);
graph.setPointColors(colors);
graph.setPointSizes(sizes);
graph.setLinks(links);
graph.setLinkColors(linkColors);
graph.render();
