// The graph, drawn by sigma on WebGL (docs/adr/0009-graph-renderer.md). It runs in the browser
// only: the libraries are loaded after the page is shown. The positions come baked from the
// pipeline, so nothing moves while the reader looks.
//
// A colour says when (the era of a thinker); a shape says what (school, work, concept, term).

import type { EdgeType, EntityType, GraphDocument, GraphNode } from "@philo-graph/schema";
import type GraphologyGraph from "graphology";
import { useEffect, useRef, useState } from "react";
import type Sigma from "sigma";
import type { FragmentLayer } from "sigma/rendering";
import type { Strings } from "../i18n.ts";
import { type Box, type Candidate, frame, placeNames, type Side } from "../lib/stage.ts";
import type { Theme } from "../lib/theme.ts";
import { usePointAt } from "./HoverCards.tsx";

/** Nodes and links that stand in the foreground. */
interface Marked {
  readonly nodes: readonly string[];
  readonly edges: readonly string[];
}

interface GraphCanvasProps {
  readonly graph: GraphDocument;
  readonly hidden: ReadonlySet<EntityType>;
  readonly selected: string | undefined;
  /** A path between two entities. It stands in the foreground in the place of one entity. */
  readonly path?: Marked | undefined;
  readonly theme: Theme;
  readonly t: Strings;
  onSelect(id: string | undefined): void;
}

type Attributes = Record<string, unknown>;

// What the drawing knows about a node, a link and the stage, beyond what sigma tracks itself.
interface NodeFlags {
  isActive: boolean;
  isChosen: boolean;
  /** Where the name of the node stands. A node whose name has no room shows none. */
  name: Side | "none";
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
  active: Marked;
  chosen: string | undefined;
  path: Marked | undefined;
  hovered: string | undefined;
  /** The names on the stage. */
  names: Map<string, Side>;
  /** The view that choosing an entity gave. The reader has not moved the camera while it is this one. */
  framed: View | undefined;
}
type View = { x: number; y: number; ratio: number };

/** The room of a name under its node, in pixels. */
const NAME_HEIGHT = 20;

const SHAPES: Partial<Record<EntityType, string>> = {
  School: "diamond",
  Work: "square",
  Term: "triangle",
};

/**
 * The baked layout is much wider than high, because time runs across it. The stage is not, so the
 * drawing takes more height: the nodes stand further apart and more names have room.
 */
const STRETCH = 1.5;

/** On a narrow stage, such as a phone, the nodes are smaller, so that the faces do not overlap. */
const NARROW = { below: 600, scale: 0.65 };

/** Below this many pixels for one unit of the layout, the works and their links are not drawn. */
const FAR_BELOW = 0.3;

const NAME_FONT = '"Inter Variable", system-ui, sans-serif';
const nameSize = (isChosen: boolean): number => (isChosen ? 14 : 12);
/** Without a focus, only a thinker and a node of at least this many pixels show a name. */
const NAMED_FROM = 8;

/** A ring in the colour of the node over the edge of its portrait, so that the picture is round. */
const portraitRing: FragmentLayer = {
  name: "ring",
  uniforms: [],
  // 5121 is UNSIGNED_BYTE: the colour comes as four bytes.
  attributes: [{ name: "ringColor", size: 4, type: 5121, normalized: true, source: "color" }],
  glsl: `
vec4 layer_ring(vec4 v_ringColor) {
  return vec4(v_ringColor.rgb, v_ringColor.a * smoothstep(0.83, 0.88, length(context.uv)));
}
`,
};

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

export function GraphCanvas({ graph, hidden, selected, path, theme, t, onSelect }: GraphCanvasProps) {
  const container = useRef<HTMLDivElement>(null);
  const live = useRef<Live | null>(null);
  const select = useRef(onSelect);
  select.current = onSelect;
  const pointing = useRef(usePointAt());
  const wanted = useRef({ chosen: selected, path });
  wanted.current = { chosen: selected, path };
  const [failed, setFailed] = useState(false);
  // A path shows its ends even when their type is hidden, so such a path needs a new drawing.
  const types = new Map(graph.nodes.map((node) => [node.id, node.type]));
  const kept = (path?.nodes ?? []).filter((id) => hidden.has(types.get(id) as EntityType));
  const hiddenKey = [...hidden, ...kept].sort().join(",");

  // Builds the drawing. It is built again when the data, the filter or the theme changes;
  // the camera keeps its place.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `theme` is read through the CSS variables, `hiddenKey` stands for `hidden`
  useEffect(() => {
    const element = container.current;
    if (element === null) return;
    let cancelled = false;
    let renderer: Renderer | undefined;
    let observer: ResizeObserver | undefined;
    let rest: ReturnType<typeof setTimeout> | undefined;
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
      const scale = element.clientWidth < NARROW.below ? NARROW.scale : 1;
      for (const node of graph.nodes) {
        if (hidden.has(node.type) && !kept.includes(node.id)) continue;
        data.addNode(node.id, {
          x: node.x,
          y: -node.y * STRETCH,
          size: nodeSize(node) * scale,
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
          customNodeState: { isActive: false, isChosen: false, name: "none" as NodeFlags["name"] },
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
              layers: [rendering.layerFill(), layerImage(), portraitRing],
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
              // `nameNodes` finds the names that have room, and the side of the node they stand on.
              labelVisibility: (_node, own) => (own.name === "none" ? "hidden" : "visible"),
              labelPosition: (_node, own) => (own.name === "none" ? "below" : own.name),
              labelSize: (_node, own) => nameSize(own.isChosen),
              labelColor: colour("--graph-label"),
              labelFont: NAME_FONT,
              // A name has a ground of its own: a line that crosses it stays behind it.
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

      const state: Live = {
        renderer,
        graph: data,
        active: { nodes: [], edges: [] },
        ...wanted.current,
        hovered: undefined,
        names: new Map(),
        framed: undefined,
      };
      live.current = state;
      if (camera !== undefined) renderer.getCamera().setState(camera);

      keepPickingApart(renderer, element);
      watchDistance(renderer);
      renderer.on("clickNode", ({ node }) => select.current(node));
      renderer.on("clickStage", () => select.current(undefined));
      renderer.on("enterNode", ({ node }) => {
        state.hovered = node;
        focus(state);
        pointing.current({ id: node, box: () => boxOf(state, node, element) });
      });
      renderer.on("leaveNode", () => {
        state.hovered = undefined;
        focus(state);
        pointing.current(undefined);
      });
      focus(state);
      if (camera === undefined) centre(state, 0);

      // The names are placed again when the camera comes to rest.
      renderer.getCamera().on("updated", () => {
        clearTimeout(rest);
        rest = setTimeout(() => nameNodes(state), 80);
      });
      // A name is measured with its own font.
      void document.fonts.ready.then(() => {
        if (!cancelled) nameNodes(state);
      });

      // A pane that opens or closes changes the room of the stage without a resize of the window.
      observer = new ResizeObserver(() => {
        state.renderer.resize().scheduleRender();
        const now = state.renderer.getCamera().getState();
        const { framed } = state;
        const isUntouched =
          framed !== undefined && framed.x === now.x && framed.y === now.y && framed.ratio === now.ratio;
        if (isUntouched) centre(state, 0);
        nameNodes(state);
      });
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
        names: () => [...state.names.keys()],
        active: () => state.active,
      };
    })();

    return () => {
      cancelled = true;
      clearTimeout(rest);
      observer?.disconnect();
      delete element.dataset.ready;
      renderer?.kill();
      if (live.current?.renderer === renderer) live.current = null;
    };
  }, [graph, hiddenKey, theme]);

  // Shows the chosen entity and what it touches, or the path, and moves the camera to it.
  useEffect(() => {
    const state = live.current;
    if (state === null) return;
    const isOnPath = path !== undefined && path === state.path;
    Object.assign(state, { chosen: selected, path });
    focus(state);
    // An entity that opens beside the path does not move the path.
    if (!isOnPath) centre(state, 450);
  }, [selected, path]);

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

/** Where a node and its name are in the window, for the card beside it. */
function boxOf({ renderer }: Live, node: string, element: HTMLElement): Box | undefined {
  const at = renderer.getNodeDisplayData(node);
  if (at === undefined) return undefined;
  const { x, y } = renderer.framedGraphToViewport(at);
  const stage = element.getBoundingClientRect();
  const radius = renderer.scaleSize(at.size, renderer.getCamera().getState().ratio);
  const [left, top] = [stage.left + x, stage.top + y];
  return { left: left - radius, right: left + radius, top: top - radius, bottom: top + radius + NAME_HEIGHT };
}

/** What stands in the foreground when the pointer is on no node: the path, or the chosen entity. */
function atRest({ graph, chosen, path }: Live): Marked {
  if (path !== undefined) {
    return {
      nodes: path.nodes.filter((id) => graph.hasNode(id)),
      edges: path.edges.filter((id) => graph.hasEdge(id)),
    };
  }
  return around(graph, chosen);
}

/** A node and everything it links to. */
function around(graph: GraphologyGraph, id: string | undefined): Marked {
  if (id === undefined || !graph.hasNode(id)) return { nodes: [], edges: [] };
  return { nodes: [id, ...graph.neighbors(id)], edges: graph.edges(id) };
}

/** Moves the camera so that the path, or the chosen entity and everything it links to, is in view. */
function centre(state: Live, duration: number): void {
  const { nodes } = atRest(state);
  if (nodes.length === 0) return;
  const { renderer } = state;
  // The reading pane may have just opened and taken a part of the stage.
  renderer.resize();
  const stage = renderer.getDimensions();
  const whole = { cameraState: { x: 0.5, y: 0.5, ratio: 1, angle: 0 } };
  const from = renderer.viewportToFramedGraph({ x: 0, y: 0 }, whole);
  const to = renderer.viewportToFramedGraph({ x: stage.width, y: stage.height }, whole);
  const points = nodes.flatMap((node) => renderer.getNodeDisplayData(node) ?? []);
  if (points.length === 0) return;
  const target = frame(points, { width: Math.abs(to.x - from.x), height: Math.abs(to.y - from.y) }, stage);
  state.framed = target;
  const camera = renderer.getCamera();
  if (duration === 0) camera.setState(target);
  else void camera.animate(target, { duration });
  // The names of the view that comes, so that they do not change when it is there.
  nameNodes(state, target);
}

let ruler: CanvasRenderingContext2D | null | undefined;

/** Shows the names that have room: of the active nodes, or without a focus of the large ones. */
function nameNodes(state: Live, view?: View): void {
  const { renderer, graph, chosen, path } = state;
  const camera = { ...renderer.getCamera().getState(), ...view };
  const hasFocus = state.active.nodes.length > 0;
  ruler ??= document.createElement("canvas").getContext("2d");

  const candidates: Candidate[] = [];
  const portraits: { left: number; right: number; top: number; bottom: number }[] = [];
  for (const id of hasFocus ? state.active.nodes : graph.nodes()) {
    const at = renderer.getNodeDisplayData(id);
    if (at === undefined) continue;
    const { x, y } = renderer.framedGraphToViewport(at, { cameraState: camera });
    const size = Number(graph.getNodeAttribute(id, "size"));
    const radius = renderer.scaleSize(size, camera.ratio);
    const isThinker = graph.getNodeAttribute(id, "kind") === "Thinker";
    if (isThinker)
      portraits.push({ left: x - radius, right: x + radius, top: y - radius, bottom: y + radius });
    if (!hasFocus && !isThinker && radius < NAMED_FROM) continue;
    const pixels = nameSize(id === chosen);
    if (ruler) ruler.font = `${pixels}px ${NAME_FONT}`;
    const label = String(graph.getNodeAttribute(id, "label"));
    candidates.push({
      id,
      x,
      y,
      radius,
      width: ruler?.measureText(label).width ?? label.length * 7,
      height: pixels * 1.25,
      rank: (isThinker ? 100 : 0) + size,
      forced: id === chosen || id === state.hovered || path?.nodes.includes(id) === true,
    });
  }

  const names = placeNames(candidates, portraits, renderer.getDimensions());
  const gone = [...state.names.keys()].filter((id) => !names.has(id) && graph.hasNode(id));
  if (gone.length > 0) renderer.setNodesState(gone, { name: "none" });
  for (const side of ["below", "above", "right", "left"] as const) {
    const moved = [...names].filter(([id, at]) => at === side && state.names.get(id) !== side);
    if (moved.length > 0)
      renderer.setNodesState(
        moved.map(([id]) => id),
        { name: side },
      );
  }
  state.names = names;
}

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

/**
 * Sigma makes a new picking texture for each frame, binds it to the texture unit that happens to
 * be active and leaves it there. A layer that samples that unit and has no texture of its own (the
 * image layer, until the first portrait has loaded) then reads the texture that the frame draws
 * into. WebGL refuses such a draw, and no node answers a click. So a spare unit is made active
 * before each frame: the picking texture lands where no layer reads.
 */
function keepPickingApart(renderer: Renderer, element: HTMLElement): void {
  const gl = element.querySelector("canvas")?.getContext("webgl2");
  if (!gl) return;
  const spare = gl.TEXTURE0 + gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) - 1;
  renderer.on("beforeRender", () => gl.activeTexture(spare));
}

/** Marks what stands in the foreground. With nothing there, nothing is dimmed. */
function focus(state: Live): void {
  const { renderer, graph, chosen, hovered } = state;
  const { nodes, edges } = state.active;
  if (nodes.length > 0) renderer.setNodesState([...nodes], { isActive: false, isChosen: false });
  if (edges.length > 0) renderer.setEdgesState([...edges], { isActive: false });

  const front = hovered !== undefined && graph.hasNode(hovered) ? around(graph, hovered) : atRest(state);
  const isKept = chosen !== undefined && graph.hasNode(chosen) && front.nodes.length > 0;
  state.active = {
    nodes: isKept && !front.nodes.includes(chosen) ? [...front.nodes, chosen] : front.nodes,
    edges: front.edges,
  };
  if (front.nodes.length > 0) renderer.setNodesState([...front.nodes], { isActive: true });
  if (front.edges.length > 0) renderer.setEdgesState([...front.edges], { isActive: true });
  if (isKept) renderer.setNodeState(chosen, { isChosen: true });
  renderer.setGraphState({ hasFocus: front.nodes.length > 0 });
  nameNodes(state);
}
