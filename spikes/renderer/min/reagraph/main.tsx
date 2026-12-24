// Minimal reagraph 4.32.0 page (React 19): fixed positions through the custom layout, labels on.
// The label font is bundled; without labelFontUrl reagraph fetches Roboto from a CDN at run time.
import { createRoot } from 'react-dom/client';
import { GraphCanvas } from 'reagraph';
import robotoUrl from '@fontsource/roboto/files/roboto-latin-400-normal.woff?url';
import { EDGE_COLORS, KIND_COLORS, container, data } from '../data';

const byId = new Map(data.nodes.map((n) => [n.id, n]));
const nodes = data.nodes.map((n) => ({ id: n.id, label: n.label, fill: KIND_COLORS[n.kind], size: n.size }));
const edges = data.edges.map((e) => ({ id: e.id, source: data.nodes[e.source].id, target: data.nodes[e.target].id, fill: EDGE_COLORS[e.typeIndex] }));
const layoutOverrides = {
  getNodePosition: (id: string) => {
    const n = byId.get(id)!;
    return { id, x: n.x, y: n.y, z: 0, vx: 0, vy: 0, index: n.index, data: undefined, links: [] };
  },
};

createRoot(container).render(
  <GraphCanvas
    nodes={nodes}
    edges={edges}
    layoutType="custom"
    layoutOverrides={layoutOverrides as never}
    cameraMode="pan"
    labelFontUrl={robotoUrl}
    edgeArrowPosition="none"
    animated={false}
    maxDistance={200000}
  />,
);
