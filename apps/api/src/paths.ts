// The path finder: it walks the graph in memory and reads the words of each step from the store.
// Decision: docs/adr/0017-api-finds-paths.md. Spec: specs/008-paths.md

import { buildGraph, type GraphPath, type PhiloGraph, shortestPaths } from "@philo-graph/graph";
import {
  CANONICAL_LANGUAGE,
  EDGE_TYPES,
  type EntitySummary,
  type EntityType,
  type GraphNode,
  type Language,
  type PathStep,
  type PathsDocument,
  type PathVia,
} from "@philo-graph/schema";
import type { Store } from "@philo-graph/store";

export interface PathQuestion {
  readonly from: string;
  readonly to: string;
  readonly language: Language;
  readonly via: PathVia;
  /** The types that may not stand in the middle. */
  readonly avoid: ReadonlySet<EntityType>;
}

const summary = ({ id, type, label, era, year, image }: GraphNode): EntitySummary => ({
  id,
  type,
  label,
  ...(era === undefined ? {} : { era }),
  ...(year === undefined ? {} : { year }),
  ...(image === undefined ? {} : { image }),
});

/** Answers a question with the chains, or with nothing when one of the two ends does not exist. */
export function createPathFinder(store: Store) {
  // The links are the same in every language, and the dataset does not change under an open store.
  let walked: Promise<PhiloGraph | undefined> | undefined;
  const graph = () => {
    walked ??= store
      .graph(CANONICAL_LANGUAGE)
      .then((document) => document && buildGraph(document.nodes, document.edges));
    return walked;
  };

  return async ({ from, to, language, via, avoid }: PathQuestion): Promise<PathsDocument | undefined> => {
    const [walk, drawn] = await Promise.all([graph(), store.graph(language)]);
    if (walk === undefined || drawn === undefined || !walk.hasNode(from) || !walk.hasNode(to))
      return undefined;
    const nodes = new Map(drawn.nodes.map((node) => [node.id, summary(node)]));
    const summaryOf = (id: string) => nodes.get(id) as EntitySummary;

    const steps = async ({ nodes: chain, edges }: GraphPath): Promise<PathStep[]> =>
      Promise.all(
        edges.map(async (edge, index): Promise<PathStep> => {
          const { type, source, target } = walk.getEdgeAttributes(edge);
          const [subject, object] =
            EDGE_TYPES[type].flow === "to-subject" ? [target, source] : [source, target];
          const document = await store.entity(subject, language);
          const link = document?.links.find(
            (candidate) =>
              candidate.relation === type && candidate.direction === "out" && candidate.entity.id === object,
          );
          return {
            edge,
            relation: type,
            direction: chain[index] === subject ? "out" : "in",
            unverified: link?.unverified ?? true,
            ...(link?.contested === undefined ? {} : { contested: link.contested }),
            ...(link?.note === undefined ? {} : { note: link.note }),
            sources: link?.sources ?? [],
          };
        }),
      );

    const chains = shortestPaths(walk, from, to, { via, avoid });
    const paths = await Promise.all(
      chains.map(async (chain) => ({ nodes: chain.nodes.map(summaryOf), steps: await steps(chain) })),
    );
    const exists = (a: string, b: string, how: PathVia) =>
      shortestPaths(walk, a, b, { via: how, avoid, limit: 1 }).length > 0;
    return {
      from: summaryOf(from),
      to: summaryOf(to),
      via,
      paths,
      ...(paths.length > 0
        ? {}
        : {
            elsewhere: {
              any: via === "influence" && exists(from, to, "any"),
              back: via === "influence" && exists(to, from, "influence"),
            },
          }),
    };
  };
}
