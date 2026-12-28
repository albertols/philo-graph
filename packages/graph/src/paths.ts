// The shortest chains between two entities. Spec: specs/008-paths.md

import type { EdgeType, EntityType } from "@philo-graph/schema";
import type { PhiloGraph } from "./index.ts";

export interface GraphPath {
  /** From the first end to the other. */
  readonly nodes: readonly string[];
  /** The link between each pair, so one fewer than the nodes. */
  readonly edges: readonly string[];
}

export interface PathOptions {
  /** "influence" follows the links of influence and of teaching, and only the way the idea travels. */
  readonly via?: "any" | "influence";
  /** The types that may not stand in the middle of a chain. */
  readonly avoid?: ReadonlySet<EntityType>;
  readonly limit?: number;
}

/** The links that carry an idea from one thinker to another. */
export const INFLUENCE_LINKS: ReadonlySet<EdgeType> = new Set(["influenced_by", "student_of"]);

interface Partial extends GraphPath {
  readonly unverified: number;
  readonly contested: number;
  readonly influence: number;
}

/** Fewer unverified links first, then fewer contested, then more of influence, then the order of the ids. */
function compare(a: Partial, b: Partial): number {
  if (a.unverified !== b.unverified) return a.unverified - b.unverified;
  if (a.contested !== b.contested) return a.contested - b.contested;
  if (a.influence !== b.influence) return b.influence - a.influence;
  const [left, right] = [[...a.nodes, ...a.edges].join("\n"), [...b.nodes, ...b.edges].join("\n")];
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * The shortest chains, best first. The walk goes out from the first end one step at a time. Each
 * node keeps the best chains that reach it in the fewest steps, never more than the limit, so a
 * graph with many equal chains costs no more than one with few.
 */
export function shortestPaths(
  graph: PhiloGraph,
  from: string,
  to: string,
  { via = "any", avoid = new Set(), limit = 5 }: PathOptions = {},
): GraphPath[] {
  if (from === to || !graph.hasNode(from) || !graph.hasNode(to)) return [];

  let layer = new Map<string, Partial[]>([
    [from, [{ nodes: [from], edges: [], unverified: 0, contested: 0, influence: 0 }]],
  ]);
  const seen = new Set([from]);
  while (layer.size > 0 && !layer.has(to)) {
    const next = new Map<string, Partial[]>();
    for (const [node, chains] of layer) {
      for (const [other, link] of bestLinks(graph, node, via)) {
        if (seen.has(other)) continue;
        if (other !== to && avoid.has(graph.getNodeAttribute(other, "type"))) continue;
        const { type, unverified, contested } = graph.getEdgeAttributes(link);
        const reached = next.get(other) ?? [];
        for (const chain of chains) {
          reached.push({
            nodes: [...chain.nodes, other],
            edges: [...chain.edges, link],
            unverified: chain.unverified + Number(unverified),
            contested: chain.contested + Number(contested === true),
            influence: chain.influence + Number(INFLUENCE_LINKS.has(type)),
          });
        }
        next.set(other, reached);
      }
    }
    for (const [node, chains] of next) {
      seen.add(node);
      next.set(node, chains.sort(compare).slice(0, limit));
    }
    layer = next;
  }
  return (layer.get(to) ?? []).map(({ nodes, edges }) => ({ nodes, edges }));
}

/** The neighbours of a node, each with the link to it that is the least in doubt. */
function bestLinks(graph: PhiloGraph, node: string, via: "any" | "influence"): Map<string, string> {
  const best = new Map<string, string>();
  const doubt = (edge: string): [number, string] => {
    const { type, unverified, contested } = graph.getEdgeAttributes(edge);
    const other = Number(!INFLUENCE_LINKS.has(type));
    return [Number(unverified) * 4 + Number(contested === true) * 2 + other, edge];
  };
  graph.forEachEdge(node, (edge, attributes, source, target) => {
    if (via === "influence" && (source !== node || !INFLUENCE_LINKS.has(attributes.type))) return;
    const other = source === node ? target : source;
    const known = best.get(other);
    if (known !== undefined) {
      const [a, b] = [doubt(edge), doubt(known)];
      if (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])) return;
    }
    best.set(other, edge);
  });
  return best;
}
