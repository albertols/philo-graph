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
const MIN_STEP = 46;
const MAX_STEP = 150;
const TICKS = 500;

interface Body extends SimulationNodeDatum {
  id: string;
  radius: number;
  home: number;
  anchored: boolean;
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
    neighbours.set(source, [...(neighbours.get(source) ?? []), target]);
    neighbours.set(target, [...(neighbours.get(target) ?? []), source]);
  }

  // A node without a place of its own starts at the middle of its anchored neighbours.
  const homeOf = (node: LayoutNode): number => {
    const own = axis.get(node.id);
    if (own !== undefined) return own;
    const near = (neighbours.get(node.id) ?? []).map((id) => axis.get(id)).filter((x) => x !== undefined);
    return near.length === 0 ? 0 : near.reduce((sum, x) => sum + x, 0) / near.length;
  };

  const bodies: Body[] = [...nodes]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((node) => {
      const home = homeOf(node);
      const anchored = axis.has(node.id);
      const side = hash(node.id) < 0.5 ? -1 : 1;
      const body: Body = {
        id: node.id,
        radius: 10 + Math.sqrt(node.degree) * 4,
        home,
        anchored,
        x: home + (hash(`${node.id}/x`) - 0.5) * 40,
        y: anchored ? (hash(`${node.id}/y`) - 0.5) * 120 : side * (120 + hash(`${node.id}/y`) * 260),
      };
      if (anchored) body.fx = home;
      return body;
    });
  const byId = new Map(bodies.map((body) => [body.id, body]));
  const links: SimulationLinkDatum<Body>[] = edges
    .filter(({ source, target }) => byId.has(source) && byId.has(target) && source !== target)
    .map(({ source, target }) => ({ source: byId.get(source) as Body, target: byId.get(target) as Body }));

  const simulation = forceSimulation(bodies)
    .force(
      "link",
      forceLink<Body, SimulationLinkDatum<Body>>(links)
        .distance((link) => ((link.source as Body).anchored && (link.target as Body).anchored ? 150 : 70))
        .strength((link) => ((link.source as Body).anchored && (link.target as Body).anchored ? 0.02 : 0.35)),
    )
    .force("charge", forceManyBody<Body>().strength(-260).distanceMax(700))
    .force("collide", forceCollide<Body>((body) => body.radius + 16).iterations(2))
    .force(
      "home",
      forceX<Body>((body) => body.home).strength((body) => (body.anchored ? 0 : 0.08)),
    )
    .force("level", forceY<Body>(0).strength(0.035))
    .stop();
  for (let tick = 0; tick < TICKS; tick += 1) simulation.tick();

  const round = (value: number | undefined): number => Math.round((value ?? 0) * 10) / 10;
  return new Map(bodies.map((body) => [body.id, { x: round(body.x), y: round(body.y) }]));
}
