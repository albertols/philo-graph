// One graph model for the pipeline, the API and the browser: a graphology multigraph whose nodes
// and edges are the documents of the dataset. Decision: docs/adr/0007-api.md

import type { GraphEdge, GraphNode } from "@philo-graph/schema";
import { MultiDirectedGraph } from "graphology";

export { type GraphPath, INFLUENCE_LINKS, type PathOptions, shortestPaths } from "./paths.ts";

export type PhiloGraph = MultiDirectedGraph<GraphNode, GraphEdge>;

/** Builds the graph. An edge whose end is missing is left out. */
export function buildGraph(nodes: readonly GraphNode[], edges: readonly GraphEdge[]): PhiloGraph {
  const graph: PhiloGraph = new MultiDirectedGraph<GraphNode, GraphEdge>();
  for (const node of nodes) graph.addNode(node.id, node);
  for (const edge of edges) {
    if (graph.hasNode(edge.source) && graph.hasNode(edge.target)) {
      graph.addDirectedEdgeWithKey(edge.id, edge.source, edge.target, edge);
    }
  }
  return graph;
}

/** The node and everything one link away, in both directions. */
export function neighbourhood(graph: PhiloGraph, id: string): { nodes: Set<string>; edges: Set<string> } {
  const nodes = new Set<string>();
  const edges = new Set<string>();
  if (!graph.hasNode(id)) return { nodes, edges };
  nodes.add(id);
  graph.forEachEdge(id, (edge, _attributes, source, target) => {
    edges.add(edge);
    nodes.add(source);
    nodes.add(target);
  });
  return { nodes, edges };
}

/** The number of links of each node, counted in both directions. */
export function degrees(graph: PhiloGraph): Map<string, number> {
  const result = new Map<string, number>();
  graph.forEachNode((node) => result.set(node, graph.degree(node)));
  return result;
}
