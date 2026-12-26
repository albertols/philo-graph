// The baked layout. Positions are computed when the database is built, not in the browser, so a
// node stays where a reader last saw it. Thinkers are fixed on a time axis from left to right;
// everything else settles around them. The same input gives the same output.
// Spec: specs/004-dataset.md (AC-004-06). Decision: docs/adr/0015-baked-layout.md

import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from "d3-force";

export interface LayoutNode {
  readonly id: string;
  /** A thinker with a year is fixed on the time axis. */
  readonly anchored: boolean;
  readonly year?: number | undefined;
  readonly degree: number;
}
export interface LayoutEdge {
  readonly source: string;
  readonly target: string;
}
export interface Position {
  readonly x: number;
  readonly y: number;
}

/** The step between two thinkers on the axis: it follows the years between them, within limits. */
const UNITS_PER_YEAR = 1.6;
const MIN_STEP = 58;
const MAX_STEP = 150;
const TICKS = 600;
/** The room that a node keeps free around itself, in the units of the layout. */
const ROOM_ANCHORED = 46;
const ROOM_OTHER = 20;
/** Nodes without a link do not take part: they stand in rows under the rest. */
const SHELF_GAP = 120;
const SHELF_STEP = 44;

interface Body extends SimulationNodeDatum {
  id: string;
  radius: number;
  home: number;
  anchored: boolean;
  /** True for a node with one link that is not on the axis. */
  leaf: boolean;
}

/** A number from 0 to 1 that depends on the text only. */
function hash(text: string): number {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return ((value >>> 0) % 100000) / 100000;
}

/** The place of each anchored node on the axis, by id. */
export function timeAxis(nodes: readonly LayoutNode[]): Map<string, number> {
  const dated = nodes
    .filter((node) => node.anchored && node.year !== undefined)
    .sort((a, b) => (a.year as number) - (b.year as number) || a.id.localeCompare(b.id));
  const axis = new Map<string, number>();
  let x = 0;
  let previous: number | undefined;
  for (const node of dated) {
    const year = node.year as number;
    if (previous !== undefined) {
      x += Math.min(MAX_STEP, Math.max(MIN_STEP, (year - previous) * UNITS_PER_YEAR));
    }
    axis.set(node.id, x);
    previous = year;
  }
  const middle = x / 2;
  for (const [id, value] of axis) axis.set(id, value - middle);
  return axis;
}

export function layout(nodes: readonly LayoutNode[], edges: readonly LayoutEdge[]): Map<string, Position> {
  const axis = timeAxis(nodes);
  const neighbours = new Map<string, string[]>();
  for (const { source, target } of edges) {
    if (source === target) continue;
    neighbours.set(source, [...(neighbours.get(source) ?? []), target]);
    neighbours.set(target, [...(neighbours.get(target) ?? []), source]);
  }
  const linked = (id: string): boolean => (neighbours.get(id) ?? []).length > 0;

  // A node without a place of its own starts at the middle of its anchored neighbours.
  const homeOf = (node: LayoutNode): number => {
    const own = axis.get(node.id);
    if (own !== undefined) return own;
    const near = (neighbours.get(node.id) ?? []).map((id) => axis.get(id)).filter((x) => x !== undefined);
    return near.length === 0 ? 0 : near.reduce((sum, x) => sum + x, 0) / near.length;
  };

  const sorted = [...nodes].sort((a, b) => a.id.localeCompare(b.id));
  const bodies: Body[] = sorted
    .filter((node) => axis.has(node.id) || linked(node.id))
    .map((node) => {
      const home = homeOf(node);
      const anchored = axis.has(node.id);
      const links = (neighbours.get(node.id) ?? []).length;
      const side = hash(node.id) < 0.5 ? -1 : 1;
      const body: Body = {
        id: node.id,
        radius: anchored ? ROOM_ANCHORED + Math.sqrt(links) * 3 : ROOM_OTHER + Math.sqrt(links) * 5,
        home,
        anchored,
        leaf: !anchored && links === 1,
        x: home + (hash(`${node.id}/x`) - 0.5) * 40,
        y: anchored ? (hash(`${node.id}/y`) - 0.5) * 700 : side * (80 + hash(`${node.id}/y`) * 260),
      };
      if (anchored) body.fx = home;
      return body;
    });
  const byId = new Map(bodies.map((body) => [body.id, body]));
  const links: SimulationLinkDatum<Body>[] = edges
    .filter(({ source, target }) => byId.has(source) && byId.has(target) && source !== target)
    .map(({ source, target }) => ({ source: byId.get(source) as Body, target: byId.get(target) as Body }));

  // Two thinkers pull on each other weakly: the axis already places them. A node with one
  // link, such as a work, stays close to what it belongs to. The rest finds a middle.
  const kind = (link: SimulationLinkDatum<Body>): "axis" | "leaf" | "shared" => {
    const from = link.source as Body;
    const to = link.target as Body;
    if (from.anchored && to.anchored) return "axis";
    return from.leaf || to.leaf ? "leaf" : "shared";
  };
  const simulation = forceSimulation(bodies)
    .force(
      "link",
      forceLink<Body, SimulationLinkDatum<Body>>(links)
        .distance((link) => ({ axis: 220, leaf: 66, shared: 120 })[kind(link)])
        .strength((link) => ({ axis: 0.012, leaf: 0.9, shared: 0.22 })[kind(link)]),
    )
    .force(
      "charge",
      forceManyBody<Body>()
        .strength((body) => (body.anchored ? -700 : -90))
        .distanceMax(520),
    )
    .force("collide", forceCollide<Body>((body) => body.radius).iterations(3))
    .force(
      "home",
      forceX<Body>((body) => body.home).strength((body) => (body.anchored ? 0 : 0.06)),
    )
    .force(
      "level",
      forceY<Body>(0).strength((body) => (body.anchored ? 0.018 : 0.012)),
    )
    .stop();
  for (let tick = 0; tick < TICKS; tick += 1) simulation.tick();

  const round = (value: number | undefined): number => Math.round((value ?? 0) * 10) / 10;
  const positions = new Map(bodies.map((body) => [body.id, { x: round(body.x), y: round(body.y) }]));

  // The shelf: what has no link yet, in rows under the graph, in the order of the ids.
  const alone = sorted.filter((node) => !byId.has(node.id));
  if (alone.length > 0) {
    const placed = [...positions.values()];
    const left = placed.length === 0 ? 0 : Math.min(...placed.map((position) => position.x));
    const right = placed.length === 0 ? 0 : Math.max(...placed.map((position) => position.x));
    const floor = placed.length === 0 ? 0 : Math.max(...placed.map((position) => position.y));
    const columns = Math.max(1, Math.min(alone.length, Math.floor((right - left) / SHELF_STEP) + 1));
    const start = (left + right) / 2 - ((columns - 1) * SHELF_STEP) / 2;
    alone.forEach((node, index) => {
      positions.set(node.id, {
        x: round(start + (index % columns) * SHELF_STEP),
        y: round(floor + SHELF_GAP + Math.floor(index / columns) * SHELF_STEP),
      });
    });
  }
  return positions;
}
