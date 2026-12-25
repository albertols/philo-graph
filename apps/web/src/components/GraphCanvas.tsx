// The graph, drawn by sigma on WebGL (docs/adr/0009-graph-renderer.md). It runs in the browser
// only: the libraries are loaded after the page is shown. The positions come baked from the
// pipeline, so nothing moves while the reader looks.
//
// A colour says when (the era of a thinker); a shape says what (school, work, concept, term).

import type { EdgeType, EntityType, GraphDocument, GraphNode } from "@philo-graph/schema";
import type GraphologyGraph from "graphology";
import { useEffect, useRef, useState } from "react";
import type Sigma from "sigma";
import type { Strings } from "../i18n.ts";
import type { Theme } from "../lib/theme.ts";

interface GraphCanvasProps {
  readonly graph: GraphDocument;
  readonly hidden: ReadonlySet<EntityType>;
  readonly selected: string | undefined;
  readonly theme: Theme;
  readonly t: Strings;
  onSelect(id: string | undefined): void;
}

type Attributes = Record<string, unknown>;

// What the drawing knows about a node, a link and the stage, beyond what sigma tracks itself.
interface NodeFlags {
  isActive: boolean;
  isChosen: boolean;
}
interface EdgeFlags {
  isActive: boolean;
}
interface StageFlags {
  hasFocus: boolean;
  /** The view is so wide that the works would sit on the portrait of their author. */
  isFar: boolean;
}
type Renderer = Sigma<Attributes, Attributes, Attributes, NodeFlags, EdgeFlags, StageFlags>;

interface Live {
  readonly renderer: Renderer;
  readonly graph: GraphologyGraph;
  active: { nodes: string[]; edges: string[] };
  hovered: string | undefined;
}

const SHAPES: Partial<Record<EntityType, string>> = {
  School: "diamond",
  Work: "square",
  Term: "triangle",
};

/** Below this many pixels for one unit of the layout, the works and their links are not drawn. */
const FAR_BELOW = 0.3;

const FLOW: ReadonlySet<EdgeType> = new Set(["influenced_by", "student_of"]);
const CLASH: ReadonlySet<EdgeType> = new Set(["criticised", "opposes"]);

/** The size of a node in pixels at the first zoom. A thinker is large enough for a face. */
function nodeSize(node: GraphNode): number {
  const links = Math.min(node.degree, 24);
  if (node.type === "Thinker") return 9 + links * 0.25;
  if (node.type === "School") return 5 + links * 0.2;
  if (node.type === "Work") return 2.5;
  return 3.5 + links * 0.25;
}

/** The colours of the theme in use, read from the design tokens. */
function palette(): (name: string) => string {
  const style = getComputedStyle(document.documentElement);
  return (name) => style.getPropertyValue(name).trim() || "#888888";
}

function nodeColour(node: GraphNode, colour: (name: string) => string): string {
  if (node.type === "Thinker") {
    return colour(node.era === undefined ? "--node-other" : `--era-${node.era.replace("eras/", "")}`);
  }
  if (node.type === "School") return colour("--node-school");
  if (node.type === "Work") return colour("--node-work");
  if (node.type === "Concept") return colour("--node-concept");
  if (node.type === "Term") return colour("--node-term");
  return colour("--node-other");
}

export function GraphCanvas({ graph, hidden, selected, theme, t, onSelect }: GraphCanvasProps) {
  const container = useRef<HTMLDivElement>(null);
  const live = useRef<Live | null>(null);
  const select = useRef(onSelect);
  select.current = onSelect;
  const chosen = useRef(selected);
  chosen.current = selected;
  const [failed, setFailed] = useState(false);
  const hiddenKey = [...hidden].sort().join(",");

  // Builds the drawing. It is built again when the data, the filter or the theme changes;
  // the camera keeps its place.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `theme` is read through the CSS variables, `hiddenKey` stands for `hidden`
  useEffect(() => {
    const element = container.current;
    if (element === null) return;
    let cancelled = false;
    let renderer: Renderer | undefined;
    let observer: ResizeObserver | undefined;
    const camera = live.current?.renderer.getCamera().getState();

    void (async () => {
      const [{ default: SigmaClass }, { MultiDirectedGraph }, rendering, { layerImage }] = await Promise.all([
        import("sigma"),
        import("graphology"),
        import("sigma/rendering"),
        import("@sigma/node-image"),
      ]);
      if (cancelled) return;

      const colour = palette();
      const data = new MultiDirectedGraph();
      for (const node of graph.nodes) {
        if (hidden.has(node.type)) continue;
        data.addNode(node.id, {
          x: node.x,
          y: -node.y,
          size: nodeSize(node),
          label: node.label,
          color: nodeColour(node, colour),
          shape: SHAPES[node.type] ?? "circle",
          image: node.image === undefined ? "" : `/api/assets/${node.image}`,
          kind: node.type,
        });
      }
      const works = new Set(graph.nodes.filter((node) => node.type === "Work").map((node) => node.id));
      for (const edge of graph.edges) {
        if (!data.hasNode(edge.source) || !data.hasNode(edge.target)) continue;
        const flow = FLOW.has(edge.type);
        data.addDirectedEdgeWithKey(edge.id, edge.source, edge.target, {
          size: flow ? 1.8 : 1.1,
          color: colour(CLASH.has(edge.type) ? "--edge-clash" : flow ? "--edge-flow" : "--edge"),
          unverified: edge.unverified,
          // A link to a work goes with the work when the view is far.
          minor: works.has(edge.source) || works.has(edge.target),
        });
      }

      const dim = colour("--graph-dim");
      const active = colour("--edge-active");
      try {
        // The type of the drawing is read from these options: the states and the variable `image`.
        const drawing = new SigmaClass(data, element, {
          customNodeState: { isActive: false, isChosen: false },
          customEdgeState: { isActive: false },
          customGraphState: { hasFocus: false, isFar: false },
          primitives: {
            nodes: {
              // The image layer reads the address of the portrait from this variable.
              variables: { image: { type: "string", default: "" } },
              shapes: [
                rendering.sdfCircle(),
                rendering.sdfDiamond(),
                rendering.sdfSquare(),
                rendering.sdfTriangle(),
              ],
              layers: [rendering.layerFill(), layerImage({ padding: 0.1 })],
            },
            edges: {
              paths: [rendering.pathLine()],
              extremities: [rendering.extremityArrow()],
              defaultHead: "arrow",
            },
          },
          settings: {
            // Sizes are pixels on the screen. They grow more slowly than the zoom, so a
            // close view has room for the labels.
            itemSizesReference: "screen",
            zoomToSizeRatioFunction: (ratio: number) => ratio ** 0.5,
            labelRenderedSizeThreshold: 8,
            labelDensity: 0.9,
            stagePadding: 56,
            minCameraRatio: 0.04,
            maxCameraRatio: 2,
          },
          // A value is a function of the state: with a focus, what is not active fades.
          styles: {
            nodes: {
              x: { attribute: "x" },
              y: { attribute: "y" },
              size: { attribute: "size" },
              shape: { attribute: "shape" },
              image: { attribute: "image" },
              color: (node, own, stage) => (stage.hasFocus && !own.isActive ? dim : String(node.color)),
              opacity: (_node, own, stage) => (stage.hasFocus && !own.isActive ? 0.35 : 1),
              label: (node, own, stage) => (stage.hasFocus && !own.isActive ? "" : String(node.label)),
              // The chosen node and the one under the pointer always show their name; the others
              // show it where there is room.
              labelVisibility: (_node, own) => (own.isChosen || own.isHovered ? "visible" : "auto"),
              labelSize: (_node, own) => (own.isChosen ? 14 : 12),
              labelColor: colour("--graph-label"),
              labelFont: "Inter Variable, system-ui, sans-serif",
              // A name sits under its node, on a ground of its own: a line or another name that
              // crosses it stays behind it.
              labelPosition: "below",
              labelBackgroundColor: colour("--graph-label-ground"),
              labelBackgroundPadding: 2,
              depth: (_node, own) => (own.isActive ? "topNodes" : "nodes"),
              visibility: (node, own, stage) =>
                stage.isFar && node.kind === "Work" && !own.isActive ? "hidden" : "visible",
              cursor: "pointer",
            },
            edges: {
              size: { attribute: "size" },
              color: (edge, own, stage) =>
                own.isActive ? active : stage.hasFocus ? dim : String(edge.color),
              opacity: (edge, own, stage) =>
                own.isActive ? 1 : stage.hasFocus ? 0.4 : edge.unverified === true ? 0.55 : 1,
              depth: (_edge, own) => (own.isActive ? "topEdges" : "edges"),
              visibility: (edge, own, stage) =>
                stage.isFar && edge.minor === true && !own.isActive ? "hidden" : "visible",
            },
          },
        });
        renderer = drawing as unknown as Renderer;
      } catch {
        // No WebGL: the list beside the graph still holds every entity.
        setFailed(true);
        return;
      }

      const state: Live = { renderer, graph: data, active: { nodes: [], edges: [] }, hovered: undefined };
      live.current = state;
      if (camera !== undefined) renderer.getCamera().setState(camera);

      keepPickingApart(renderer, element);
      watchDistance(renderer);
      renderer.on("clickNode", ({ node }) => select.current(node));
      renderer.on("clickStage", () => select.current(undefined));
      renderer.on("enterNode", ({ node }) => {
        state.hovered = node;
        focus(state, node, chosen.current);
      });
      renderer.on("leaveNode", () => {
        state.hovered = undefined;
        focus(state, chosen.current, chosen.current);
      });
      focus(state, chosen.current, chosen.current);
      if (camera === undefined) centre(state, chosen.current, 0);

      // A pane that opens or closes changes the room of the stage without a resize of the window.
      observer = new ResizeObserver(() => renderer?.resize().scheduleRender());
      observer.observe(element);

      element.dataset.nodes = String(data.order);
      element.dataset.edges = String(data.size);
      element.dataset.ready = "true";
      // For a test and for a person at the console: the drawing, and where a node is on the screen.
      (window as typeof window & { philoGraph?: unknown }).philoGraph = {
        renderer,
        position: (id: string) => {
          const at = renderer?.getNodeDisplayData(id);
          return at === undefined ? undefined : renderer?.framedGraphToViewport(at);
        },
      };
    })();

    return () => {
      cancelled = true;
      observer?.disconnect();
      delete element.dataset.ready;
      renderer?.kill();
      if (live.current?.renderer === renderer) live.current = null;
    };
  }, [graph, hiddenKey, theme]);

  // Shows the chosen entity and what it touches, and moves the camera to it.
  useEffect(() => {
    const state = live.current;
    if (state === null) return;
    focus(state, state.hovered ?? selected, selected);
    centre(state, selected, 450);
  }, [selected]);

  const zoom = (action: "in" | "out" | "fit") => {
    const camera = live.current?.renderer.getCamera();
    if (camera === undefined) return;
    if (action === "in") void camera.zoomIn({ duration: 200 });
    else if (action === "out") void camera.zoomOut({ duration: 200 });
    else void camera.reset({ duration: 300 });
  };

  return (
    <div className="graph">
      <div
        ref={container}
        className="graph-canvas"
        role="img"
        aria-label={t.graphLabel}
        data-testid="graph"
      />
      {failed && <p className="graph-failed">{t.noGraph}</p>}
      <div className="graph-controls">
        <button
          type="button"
          className="icon-button"
          aria-label={t.zoomIn}
          title={t.zoomIn}
          onClick={() => zoom("in")}
        >
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={t.zoomOut}
          title={t.zoomOut}
          onClick={() => zoom("out")}
        >
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M3 8h10" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={t.fit}
          title={t.fit}
          onClick={() => zoom("fit")}
        >
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path
              d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}

/** Brings a node to the middle of the stage, close enough to read the names around it. */
function centre(state: Live, id: string | undefined, duration: number): void {
  if (id === undefined || !state.graph.hasNode(id)) return;
  const at = state.renderer.getNodeDisplayData(id);
  if (at === undefined) return;
  const camera = state.renderer.getCamera();
  const target = { x: at.x, y: at.y, ratio: Math.min(camera.ratio, 0.5) };
  if (duration === 0) camera.setState(target);
  else void camera.animate(target, { duration });
}

/**
 * Sigma makes a new picking texture for each frame, binds it to the texture unit that happens to
 * be active and leaves it there. A layer that samples that unit and has no texture of its own (the
 * image layer, until the first portrait has loaded) then reads the texture that the frame draws
 * into. WebGL refuses such a draw, and no node answers a click. So a spare unit is made active
 * before each frame: the picking texture lands where no layer reads.
 */
/** Tells the stage when the view becomes far or near, at each move of the camera and each resize. */
function watchDistance(renderer: Renderer): void {
  let far = false;
  const look = () => {
    const now = renderer.getGraphToViewportRatio() < FAR_BELOW;
    if (now === far) return;
    far = now;
    renderer.setGraphState({ isFar: now });
  };
  renderer.getCamera().on("updated", look);
  renderer.on("resize", look);
  look();
}

function keepPickingApart(renderer: Renderer, element: HTMLElement): void {
  const gl = element.querySelector("canvas")?.getContext("webgl2");
  if (!gl) return;
  const spare = gl.TEXTURE0 + gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) - 1;
  renderer.on("beforeRender", () => gl.activeTexture(spare));
}

/** Marks one node and what it touches as active. With no node, nothing is dimmed. */
function focus(state: Live, id: string | undefined, chosen: string | undefined): void {
  const { renderer, graph } = state;
  if (state.active.nodes.length > 0)
    renderer.setNodesState(state.active.nodes, { isActive: false, isChosen: false });
  if (state.active.edges.length > 0) renderer.setEdgesState(state.active.edges, { isActive: false });
  if (id === undefined || !graph.hasNode(id)) {
    state.active = { nodes: [], edges: [] };
    renderer.setGraphState({ hasFocus: false });
    return;
  }
  state.active = { nodes: [id, ...graph.neighbors(id)], edges: graph.edges(id) };
  renderer.setNodesState(state.active.nodes, { isActive: true });
  renderer.setEdgesState(state.active.edges, { isActive: true });
  if (chosen !== undefined && graph.hasNode(chosen)) {
    if (!state.active.nodes.includes(chosen)) state.active.nodes.push(chosen);
    renderer.setNodeState(chosen, { isChosen: true });
  }
  renderer.setGraphState({ hasFocus: true });
}
