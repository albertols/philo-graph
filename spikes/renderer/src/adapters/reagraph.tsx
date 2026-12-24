// reagraph 4.32.0 (React 19 + @react-three/fiber + three.js), 2D mode: cameraMode "pan".
// API taken from node_modules/reagraph/dist/*.d.ts. Positions come from layoutType "custom"
// (layoutOverrides.getNodePosition), so no reagraph layout or force simulation runs.
import { useMemo, useRef, useState, useImperativeHandle, forwardRef, type Ref } from 'react';
import { createRoot } from 'react-dom/client';
import { GraphCanvas, calcLabelVisibility, lightTheme, type GraphCanvasRef, type GraphEdge, type GraphNode, type Theme } from 'reagraph';
import robotoUrl from '@fontsource/roboto/files/roboto-latin-400-normal.woff?url';
import { BACKGROUND, EDGE_COLORS, KIND_COLORS, type GraphData } from '../gen';
import type { Adapter, MountOptions } from '../harness';

interface Api {
  canvas: () => GraphCanvasRef | null;
  setHighlight: (sel: { selections: string[]; actives: string[] }) => void;
  rerender: () => void;
}

const theme: Theme = { ...lightTheme, canvas: { ...lightTheme.canvas, background: BACKGROUND } };

const App = forwardRef(function App(
  props: { data: GraphData; opts: MountOptions; minSize: number; maxSize: number },
  ref: Ref<Api>,
) {
  const { data, opts } = props;
  const canvasRef = useRef<GraphCanvasRef | null>(null);
  const [sel, setSel] = useState<{ selections: string[]; actives: string[] }>({ selections: [], actives: [] });
  const [, setTick] = useState(0);
  useImperativeHandle(
    ref,
    () => ({ canvas: () => canvasRef.current, setHighlight: setSel, rerender: () => setTick((t) => t + 1) }),
    [],
  );

  const nodes = useMemo<GraphNode[]>(
    () => data.nodes.map((n) => ({ id: n.id, label: n.label, fill: KIND_COLORS[n.kind], size: n.size, data: { index: n.index } })),
    [data],
  );
  const edges = useMemo<GraphEdge[]>(
    () =>
      data.edges.map((e) => ({
        id: e.id,
        source: data.nodes[e.source].id,
        target: data.nodes[e.target].id,
        fill: EDGE_COLORS[e.typeIndex],
        size: opts.edgeWidth,
      })),
    [data, opts.edgeWidth],
  );
  const layoutOverrides = useMemo(() => {
    const byId = new Map(data.nodes.map((n) => [n.id, n]));
    return {
      getNodePosition: (id: string) => {
        const n = byId.get(id)!;
        return { id, x: n.x, y: n.y, z: 0, vx: 0, vy: 0, index: n.index, data: undefined, links: [] };
      },
    };
  }, [data]);

  return (
    <GraphCanvas
      ref={canvasRef}
      nodes={nodes}
      edges={edges}
      theme={theme}
      layoutType="custom"
      layoutOverrides={layoutOverrides as any}
      cameraMode="pan"
      labelType={opts.labels ? 'auto' : 'none'}
      labelFontUrl={robotoUrl}
      sizingType="default"
      minNodeSize={props.minSize}
      maxNodeSize={props.maxSize}
      edgeArrowPosition="none"
      animated={false}
      draggable={false}
      maxDistance={200000}
      selections={sel.selections}
      actives={sel.actives}
    />
  );
});

let api: Api | null = null;
let data: GraphData;
let vh = 0;
let vw = 0;
let labelsOn = true;
let cam = { cx: 0, cy: 0, scale: 1 };
let minSize = 1;
let maxSize = 1;

export const adapter: Adapter = {
  name: 'reagraph',
  notes: {
    renderer: 'three.js WebGL through @react-three/fiber; cameraMode "pan" (perspective camera, fov 10, looking down -z)',
    layout: 'layoutType "custom" with layoutOverrides.getNodePosition (no simulation)',
    sizes: 'sizingType "default": node.size is rescaled by reagraph to integers in [minNodeSize, maxNodeSize], set here to the rounded data range',
    labels: 'built in (troika-three-text); labelType "auto" = node size > 7 or camera distance < 3000, and none beyond 6000; Roboto served locally through labelFontUrl (the default fetches it from the Google Fonts CDN)',
    labelLod: 'reagraph re-evaluates label visibility in a React effect, so only when the graph scene re-renders; a camera move through getControls().setLookAt does not re-render it. The timed camera run therefore keeps the label set of the fit view (none). Before labels are counted and before screenshots the spike forces one React re-render of the host component',
    highlight: 'selections=[node], actives=[neighbour nodes + incident edges] props (what useSelection sets); the theme dims the rest',
    camera: 'getControls().setLookAt(x, y, d, x, y, 0, false) every frame (camera-controls)',
  },

  mount(container: HTMLElement, d: GraphData, opts: MountOptions) {
    data = d;
    vw = opts.viewport.width;
    vh = opts.viewport.height;
    labelsOn = opts.labels;
    cam = { ...opts.fit };
    minSize = Math.max(1, Math.round(Math.min(...d.nodes.map((n) => n.size))));
    maxSize = Math.round(Math.max(...d.nodes.map((n) => n.size)));
    const root = createRoot(container);
    root.render(<App data={d} opts={opts} minSize={minSize} maxSize={maxSize} ref={(a) => { api = a; }} />);
  },

  setCamera(cx, cy, scale) {
    cam = { cx, cy, scale };
    const controls = api?.canvas()?.getControls();
    if (!controls) return;
    const fov = ((controls.camera as any).fov as number) ?? 10;
    const dist = vh / (2 * scale * Math.tan((fov * Math.PI) / 360));
    void controls.setLookAt(cx, cy, dist, cx, cy, 0, false);
  },

  highlight(index) {
    if (!api) return;
    if (index === null) {
      api.setHighlight({ selections: [], actives: [] });
      return;
    }
    const actives = [
      ...data.adjacency[index].map((i) => data.nodes[i].id),
      ...data.incident[index].map((j) => data.edges[j].id),
    ];
    api.setHighlight({ selections: [data.nodes[index].id], actives });
  },

  refreshLabels() {
    api?.rerender();
  },

  labelCount() {
    // Counted with reagraph's own rule (calcLabelVisibility) for nodes inside the viewport.
    const controls = api?.canvas()?.getControls();
    if (!labelsOn || !controls) return 0;
    const camera = controls.camera as any;
    const isVisible = calcLabelVisibility({ nodeCount: data.nodes.length, labelType: 'auto', camera });
    const halfW = vw / 2 / cam.scale;
    const halfH = vh / 2 / cam.scale;
    const span = maxSize - minSize || 1;
    const lo = Math.min(...data.nodes.map((n) => n.size));
    const hi = Math.max(...data.nodes.map((n) => n.size));
    let count = 0;
    for (const n of data.nodes) {
      if (Math.abs(n.x - cam.cx) > halfW || Math.abs(n.y - cam.cy) > halfH) continue;
      const scaled = Math.round(minSize + ((n.size - lo) / (hi - lo || 1)) * span);
      if (isVisible('node', scaled, { x: n.x, y: n.y, z: 0 })) count++;
    }
    return count;
  },
};
