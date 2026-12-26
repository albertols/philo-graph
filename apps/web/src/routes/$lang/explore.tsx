// The explorer: what to show, the graph, the text. The address holds the whole state
// (the entity, the depth, the hidden types), so every view is a link.
// Spec: specs/006-explorer.md

import {
  type Depth,
  ENTITY_DIRECTORIES,
  ENTITY_ID,
  type EntityType,
  type GraphDocument,
  type GraphNode,
  type Language,
} from "@philo-graph/schema";
import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { GraphCanvas } from "../../components/GraphCanvas.tsx";
import { Reading, type ReadingLinks } from "../../components/Reading.tsx";
import { STRINGS, type Strings } from "../../i18n.ts";
import { getEntity, getGraph } from "../../lib/data.ts";
import { entityParams, isDepth } from "../../lib/entities.ts";
import { useNarrow } from "../../lib/screen.ts";
import { useTheme } from "../../lib/theme.ts";

interface ExploreSearch {
  /** The id of the entity in the reading pane: "thinkers/kant". */
  node?: string;
  depth?: Depth;
  /** The directories of the types that are not shown, separated by commas: "works,terms". */
  hide?: string;
}

/** The types that the explorer shows, in the order of the list. An era is a colour, not a node. */
const KINDS: readonly EntityType[] = ["Thinker", "School", "Concept", "Term", "Work"];

function hiddenKinds(hide: string | undefined): EntityType[] {
  const names = (hide ?? "").split(",");
  return KINDS.filter((kind) => names.includes(ENTITY_DIRECTORIES[kind]));
}

// In the browser the graph of a language is asked for once: it does not change while the
// server runs. The server reads it from the store on each request.
const graphs = new Map<Language, Promise<GraphDocument | null>>();
function graphOf(language: Language): Promise<GraphDocument | null> {
  if (typeof window === "undefined") return getGraph({ data: language });
  let graph = graphs.get(language);
  if (graph === undefined) {
    graph = getGraph({ data: language });
    graphs.set(language, graph);
  }
  return graph;
}

export const Route = createFileRoute("/$lang/explore")({
  validateSearch: (search: Record<string, unknown>): ExploreSearch => {
    const result: ExploreSearch = {};
    if (typeof search.node === "string" && ENTITY_ID.test(search.node)) result.node = search.node;
    if (isDepth(search.depth)) result.depth = search.depth;
    const hidden = hiddenKinds(typeof search.hide === "string" ? search.hide : undefined);
    if (hidden.length > 0) result.hide = hidden.map((kind) => ENTITY_DIRECTORIES[kind]).join(",");
    return result;
  },
  loaderDeps: ({ search }) => ({ node: search.node }),
  loader: async ({ params, deps }) => {
    const [graph, entity] = await Promise.all([
      graphOf(params.lang),
      deps.node === undefined ? null : getEntity({ data: { id: deps.node, language: params.lang } }),
    ]);
    return { graph, entity };
  },
  head: ({ params }) => ({ meta: [{ title: `${STRINGS[params.lang].explore} · philo-graph` }] }),
  component: Explore,
});

function Explore() {
  const { lang } = Route.useParams();
  const search = Route.useSearch();
  const { graph, entity } = Route.useLoaderData();
  const navigate = Route.useNavigate();
  const theme = useTheme();
  const t = STRINGS[lang];
  // The list starts open beside the graph, and folded where it would stand above it.
  const narrow = useNarrow();
  const [filtersChoice, setFiltersChoice] = useState<boolean>();
  const filtersOpen = filtersChoice ?? !narrow;
  // The text opens when an entity is chosen, and the graph gets its room when none is. The reader
  // may fold or open the pane; that choice holds until another entity is chosen.
  const [readingChoice, setReadingChoice] = useState<{ node: string | undefined; open: boolean }>();
  const readingOpen =
    readingChoice !== undefined && readingChoice.node === search.node
      ? readingChoice.open
      : search.node !== undefined;

  // Another entity starts at its beginning. Beside the graph the pane scrolls; on a phone the page
  // does, and it moves only when the beginning is above the screen.
  const reader = useRef<HTMLElement>(null);
  const read = useRef(entity?.id);
  useEffect(() => {
    if (read.current === entity?.id) return;
    read.current = entity?.id;
    reader.current?.querySelector(".pane-body")?.scrollTo(0, 0);
    if ((reader.current?.getBoundingClientRect().top ?? 0) < 0) reader.current?.scrollIntoView();
  }, [entity?.id]);

  const hidden = useMemo(() => new Set(hiddenKinds(search.hide)), [search.hide]);
  const shown = useMemo(() => {
    const nodes = (graph?.nodes ?? []).filter((node) => KINDS.includes(node.type) && !hidden.has(node.type));
    const ids = new Set(nodes.map((node) => node.id));
    const edges = (graph?.edges ?? []).filter((edge) => ids.has(edge.source) && ids.has(edge.target));
    return { nodes, edges };
  }, [graph, hidden]);
  // The drawing gets the kinds of the explorer only; the canvas hides what the reader unticked.
  const drawn = useMemo(
    () =>
      graph === null ? null : { ...graph, nodes: graph.nodes.filter((node) => KINDS.includes(node.type)) },
    [graph],
  );

  if (graph === null || drawn === null) {
    return (
      <main className="explore-empty">
        <p className="notice">{t.noDataset}</p>
      </main>
    );
  }

  const select = (id: string | undefined) => {
    void navigate({
      search: (previous) => ({
        ...previous,
        node: id,
        depth: id === previous.node ? previous.depth : undefined,
      }),
    });
  };
  const toggle = (kind: EntityType) => {
    const next = new Set(hidden);
    if (next.has(kind)) next.delete(kind);
    else next.add(kind);
    const hide = KINDS.filter((item) => next.has(item))
      .map((item) => ENTITY_DIRECTORIES[item])
      .join(",");
    void navigate({ search: (previous) => ({ ...previous, hide: hide === "" ? undefined : hide }) });
  };

  const links: ReadingLinks = {
    depth: (option, children, current) => (
      <Link
        key={option}
        className="depth"
        to="."
        search={(previous) => ({ ...previous, depth: option })}
        aria-current={current ? "true" : undefined}
        data-depth={option}
        resetScroll={false}
      >
        {children}
      </Link>
    ),
    entity: (id, children) => (
      <Link to="." search={(previous) => ({ ...previous, node: id, depth: undefined })} resetScroll={false}>
        {children}
      </Link>
    ),
    open: select,
  };

  return (
    <main
      className="explore"
      data-filters={filtersChoice === undefined ? "auto" : filtersOpen ? "open" : "closed"}
      data-reading={readingOpen ? "open" : "closed"}
    >
      <h1 className="visually-hidden">{t.explore}</h1>

      <aside className="pane filters" aria-label={t.browse}>
        <PaneToggle
          open={filtersOpen}
          side="left"
          label={filtersOpen ? t.collapseFilters : t.openFilters}
          testid="toggle-filters"
          onClick={() => setFiltersChoice(!filtersOpen)}
        />
        {filtersOpen && (
          <div className="pane-body" data-testid="filters">
            <fieldset className="kinds">
              <legend>{t.show}</legend>
              {KINDS.map((kind) => {
                const count = graph.nodes.filter((node) => node.type === kind).length;
                return (
                  <label key={kind} data-kind={kind}>
                    <input
                      type="checkbox"
                      name="kind"
                      value={ENTITY_DIRECTORIES[kind]}
                      checked={!hidden.has(kind)}
                      onChange={() => toggle(kind)}
                    />
                    <span className="dot" />
                    {t.types[kind]}
                    <span className="count">{count}</span>
                  </label>
                );
              })}
            </fieldset>
            <EntityList nodes={shown.nodes} selected={search.node} t={t} />
          </div>
        )}
      </aside>

      <section className="stage" aria-label={t.explore}>
        <ClientOnly fallback={<p className="graph-failed">{t.noGraph}</p>}>
          <GraphCanvas
            graph={drawn}
            hidden={hidden}
            selected={search.node}
            theme={theme}
            t={t}
            onSelect={select}
          />
        </ClientOnly>
        <p className="counts" data-testid="counts">
          <span data-testid="count-nodes">{shown.nodes.length}</span> {t.nodes} ·{" "}
          <span data-testid="count-links">{shown.edges.length}</span> {t.links}
        </p>
        {search.node === undefined && (
          <p className="hint" data-testid="hint">
            {t.pickBody}
          </p>
        )}
        <Legend graph={graph} t={t} />
      </section>

      <aside ref={reader} className="pane reader" aria-label={t.openReading}>
        <PaneToggle
          open={readingOpen}
          side="right"
          label={readingOpen ? t.collapseReading : t.openReading}
          testid="toggle-reading"
          onClick={() => setReadingChoice({ node: search.node, open: !readingOpen })}
        />
        {readingOpen && (
          <div className="pane-body" data-testid="reader">
            {entity === null ? (
              <div className="pick">
                <h2>{t.pick}</h2>
                <p>{t.pickBody}</p>
              </div>
            ) : (
              <Reading
                key={entity.id}
                entity={entity}
                depth={search.depth}
                t={t}
                links={links}
                level={2}
                actions={
                  <Link
                    className="open-page"
                    to="/$lang/$directory/$slug"
                    params={{ lang, ...entityParams(entity.id) }}
                    search={search.depth === undefined ? {} : { depth: search.depth }}
                    target="_blank"
                  >
                    {t.openPage}
                    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                      <path d="M6 3h7v7M13 3L4 12" fill="none" stroke="currentColor" strokeWidth="1.6" />
                    </svg>
                  </Link>
                }
              />
            )}
          </div>
        )}
      </aside>
    </main>
  );
}

function PaneToggle(props: {
  open: boolean;
  side: "left" | "right";
  label: string;
  testid: string;
  onClick(): void;
}) {
  // The arrow points where the pane goes.
  const pointsLeft = (props.side === "left") === props.open;
  return (
    <button
      type="button"
      className="icon-button pane-toggle"
      aria-expanded={props.open}
      aria-label={props.label}
      title={props.label}
      data-testid={props.testid}
      onClick={props.onClick}
    >
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path
          d={pointsLeft ? "M10 3L5 8l5 5" : "M6 3l5 5-5 5"}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        />
      </svg>
    </button>
  );
}

/** Every entity that the graph shows, as links that a keyboard reaches (AC-006-01). */
function EntityList({
  nodes,
  selected,
  t,
}: {
  nodes: readonly GraphNode[];
  selected: string | undefined;
  t: Strings;
}) {
  return (
    <nav className="entity-list" aria-label={t.browse} data-testid="entity-list">
      {KINDS.map((kind) => {
        const items = nodes
          .filter((node) => node.type === kind)
          .sort((a, b) =>
            kind === "Thinker" ? (a.year ?? 0) - (b.year ?? 0) : a.label.localeCompare(b.label),
          );
        if (items.length === 0) return null;
        return (
          <details key={kind} open={kind === "Thinker" || items.some((node) => node.id === selected)}>
            <summary>
              {t.types[kind]} <span className="count">{items.length}</span>
            </summary>
            <ul>
              {items.map((node) => (
                <li key={node.id}>
                  <Link
                    to="."
                    search={(previous) => ({ ...previous, node: node.id, depth: undefined })}
                    aria-current={node.id === selected ? "true" : undefined}
                    data-kind={node.type}
                    data-era={kind === "Thinker" ? node.era : undefined}
                    resetScroll={false}
                  >
                    <span className="dot" />
                    {node.label}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        );
      })}
    </nav>
  );
}

function Legend({ graph, t }: { graph: GraphDocument; t: Strings }) {
  return (
    <details className="legend">
      <summary>{t.legend}</summary>
      <ul>
        {graph.eras.map((era) => (
          <li key={era.id} data-era={era.id}>
            <span className="dot" />
            {era.label}
          </li>
        ))}
      </ul>
      <ul>
        {(["School", "Concept", "Term", "Work"] as const).map((kind) => (
          <li key={kind} data-kind={kind}>
            <span className="dot" data-shape={kind} />
            {t.type[kind]}
          </li>
        ))}
      </ul>
      <ul>
        <li>
          <span className="line" />
          {t.legendSolid}
        </li>
        <li>
          <span className="line faint" />
          {t.legendDashed}
        </li>
      </ul>
      <p>{t.legendTime}</p>
    </details>
  );
}
