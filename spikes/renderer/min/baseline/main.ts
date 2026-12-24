// No library: the generator and nothing else. Its size is subtracted from the other builds.
import { EDGE_COLORS, KIND_COLORS, container, data, hexToRgb01 } from '../data';

container.textContent = `${data.nodes.length} nodes, ${data.edges.length} edges, ${Object.keys(KIND_COLORS).length} kinds, ${EDGE_COLORS.length} edge types, ${hexToRgb01(EDGE_COLORS[0]).length} channels`;
