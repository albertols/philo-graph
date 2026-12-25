// The landing page: what this is, the map as a picture, and the ways in.

import type { GraphDocument, GraphNode } from "@philo-graph/schema";
import { createFileRoute, Link } from "@tanstack/react-router";
import { STRINGS } from "../../i18n.ts";
import { getGraph, getHealth } from "../../lib/data.ts";

export const Route = createFileRoute("/$lang/")({
  loader: async ({ params }) => {
    const [health, graph] = await Promise.all([getHealth(), getGraph({ data: params.lang })]);
    return { health, graph };
  },
  component: Home,
});

function Home() {
  const { lang } = Route.useParams();
  const { health, graph } = Route.useLoaderData();
  const t = STRINGS[lang];
  const nodes = graph?.nodes ?? [];
  const thinkers = nodes
    .filter((node) => node.type === "Thinker")
    .sort((a, b) => (a.year ?? 0) - (b.year ?? 0));
  const count = (...types: GraphNode["type"][]) => nodes.filter((node) => types.includes(node.type)).length;

  return (
    <main className="home">
      <section className="hero">
        <div className="hero-text">
          <h1>{t.heroTitle}</h1>
          <p className="lead">{t.heroLead}</p>
          {graph === null ? (
            <p className="notice">{t.noDataset}</p>
          ) : (
            <>
              <p className="hero-actions">
                <Link className="button" to="/$lang/explore" params={{ lang }}>
                  {t.openGraph}
                  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                    <path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" />
                  </svg>
                </Link>
              </p>
              <dl className="figures">
                <div>
                  <dt>{t.countThinkers}</dt>
                  <dd>{thinkers.length}</dd>
                </div>
                <div>
                  <dt>{t.countWorks}</dt>
                  <dd>{count("Work")}</dd>
                </div>
                <div>
                  <dt>{t.countIdeas}</dt>
                  <dd>{count("Concept", "Term", "School")}</dd>
                </div>
                <div>
                  <dt>{t.countLinks}</dt>
                  <dd>{graph.edges.length}</dd>
                </div>
              </dl>
            </>
          )}
        </div>
        {graph !== null && <MapPicture graph={graph} />}
      </section>

      <section className="pillars">
        <article>
          <h2>{t.depthsTitle}</h2>
          <p>{t.depthsBody}</p>
        </article>
        <article>
          <h2>{t.sourcesTitle}</h2>
          <p>{t.sourcesBody}</p>
        </article>
        <article>
          <h2>{t.languagesTitle}</h2>
          <p>{t.languagesBody}</p>
        </article>
      </section>

      {thinkers.length > 0 && (
        <section className="thinkers" aria-labelledby="thinkers-title">
          <h2 id="thinkers-title">{t.thinkersTitle}</h2>
          <ul>
            {thinkers.map((thinker) => (
              <li key={thinker.id}>
                <Link
                  to="/$lang/explore"
                  params={{ lang }}
                  search={{ node: thinker.id }}
                  data-era={thinker.era}
                >
                  {thinker.image === undefined ? (
                    <span className="face monogram" aria-hidden="true">
                      {thinker.label.slice(0, 1)}
                    </span>
                  ) : (
                    <img className="face" src={`/api/assets/${thinker.image}`} alt="" loading="lazy" />
                  )}
                  <span>{thinker.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="foot">
        <p>{t.tagline}</p>
        <dl className="status" data-testid="status">
          <dt>{t.status}</dt>
          <dd>{health.status}</dd>
          <dt>{t.version}</dt>
          <dd>{health.version}</dd>
          <dt>{t.store}</dt>
          <dd>
            {health.store.engine} {health.store.version}
          </dd>
          <dt>{t.entities}</dt>
          <dd>{health.store.entities}</dd>
        </dl>
      </footer>
    </main>
  );
}

/** The real graph as a still picture: the same positions that the explorer draws. */
function MapPicture({ graph }: { graph: GraphDocument }) {
  const nodes = graph.nodes.filter((node) => node.type !== "Era" && node.degree > 0);
  const at = new Map(nodes.map((node) => [node.id, node]));
  const xs = nodes.map((node) => node.x);
  const ys = nodes.map((node) => node.y);
  const pad = 40;
  const left = Math.min(...xs) - pad;
  const top = Math.min(...ys) - pad;
  const width = Math.max(...xs) - left + pad;
  const height = Math.max(...ys) - top + pad;
  return (
    <svg className="map-picture" viewBox={`${left} ${top} ${width} ${height}`} aria-hidden="true">
      <g className="map-links">
        {graph.edges.map((edge) => {
          const from = at.get(edge.source);
          const to = at.get(edge.target);
          return from === undefined || to === undefined ? null : (
            <line key={edge.id} x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
          );
        })}
      </g>
      {nodes.map((node) => (
        <circle
          key={node.id}
          cx={node.x}
          cy={node.y}
          r={node.type === "Thinker" ? 24 + Math.min(node.degree, 24) * 0.8 : node.type === "Work" ? 7 : 11}
          data-kind={node.type}
          data-era={node.type === "Thinker" ? node.era : undefined}
        />
      ))}
    </svg>
  );
}
