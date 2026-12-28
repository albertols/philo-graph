// The explorer: what to show, the graph, the text. The address holds the whole state
// (the entity, the depth, the hidden types), so every view is a link.
// Specs: specs/006-explorer.md, specs/008-paths.md, specs/009-timeline.md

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
import { PathPane } from "../../components/PathPane.tsx";
import { CopyButton, Reading, type ReadingLinks } from "../../components/Reading.tsx";
import { SearchDialog } from "../../components/SearchDialog.tsx";
import { Timeline } from "../../components/Timeline.tsx";
import { STRINGS, type Strings } from "../../i18n.ts";
import { getEntity, getGraph, getPaths } from "../../lib/data.ts";
import { entityParams, isDepth } from "../../lib/entities.ts";
import { useNarrow } from "../../lib/screen.ts";
import { useTheme } from "../../lib/theme.ts";

interface ExploreSearch {
  /** The id of the entity in the reading pane: "thinkers/kant". */
  node?: string;
  depth?: Depth;
  /** The directories of the types that are not shown, separated by commas: "works,terms". */
  hide?: string;
  /** What stands on the stage: the graph, or the timeline. */
  view?: "timeline";
  /** The two ends of a path. With `node` too, the pane shows an entity that stands on it. */
  from?: string;
  to?: string;
  via?: "influence";
  /** Which of the equally short chains, from 1. The first is not named. */
  chain?: number;
}

const isEntity = (value: unknown): value is string => typeof value === "string" && ENTITY_ID.test(value);

/** The address without its path. */
const noPath = { from: undefined, to: undefined, via: undefined, chain: undefined };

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
    if (isEntity(search.node)) result.node = search.node;
    if (isDepth(search.depth)) result.depth = search.depth;
    const hidden = hiddenKinds(typeof search.hide === "string" ? search.hide : undefined);
    if (hidden.length > 0) result.hide = hidden.map((kind) => ENTITY_DIRECTORIES[kind]).join(",");
    if (search.view === "timeline") result.view = search.view;
    if (isEntity(search.from) && isEntity(search.to) && search.from !== search.to) {
      result.from = search.from;
      result.to = search.to;
      if (search.via === "influence") result.via = "influence";
      const chain = Number(search.chain);
      if (Number.isInteger(chain) && chain > 1) result.chain = chain;
    }
    return result;
  },
  // Only a path depends on the hidden types. Without one, a tick in the list asks the server nothing.
  loaderDeps: ({ search: { node, from, to, via, hide } }) => ({
    node,
    from,
    to,
    via,
    hide: from === undefined ? undefined : hide,
  }),
  loader: async ({ params, deps: { node, from, to, via, hide } }) => {
    const language = params.lang;
    const [graph, entity, found] = await Promise.all([
      graphOf(language),
      node === undefined ? null : getEntity({ data: { id: node, language } }),
      from === undefined || to === undefined
        ? null
        : getPaths({
            data: {
              from,
              to,
              language,
              ...(via === undefined ? {} : { via }),
              ...(hide === undefined ? {} : { hide }),
            },
          }),
    ]);
    // The page is drawn on the server and again in the browser: both must know the same year.
    return { graph, entity, found, now: new Date().getUTCFullYear() };
  },
  head: ({ params }) => ({ meta: [{ title: `${STRINGS[params.lang].explore} · philo-graph` }] }),
  component: Explore,
});

function Explore() {
  const { lang } = Route.useParams();
  const search = Route.useSearch();
  const { graph, entity, found, now } = Route.useLoaderData();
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
  const shownText = search.node ?? (found === null ? undefined : `${search.from} ${search.to}`);
  const readingOpen =
    readingChoice !== undefined && readingChoice.node === shownText
      ? readingChoice.open
      : shownText !== undefined;
  // The search box asks for one end of a path. The other end is known.
  const [asking, setAsking] = useState<{ known: { id: string; label: string }; end: "from" | "to" }>();

  const chain = Math.min(search.chain ?? 1, Math.max(found?.paths.length ?? 1, 1)) - 1;
  const path = found?.paths[chain];
  const drawnPath = useMemo(() => {
    if (found === null) return undefined;
    // Without a chain the two ends stand alone.
    if (path === undefined) return { nodes: [found.from.id, found.to.id], edges: [] };
    return { nodes: path.nodes.map((node) => node.id), edges: path.steps.map((step) => step.edge) };
  }, [found, path]);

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

  // An entity of the path opens beside it. Any other entity, or none, leaves the path.
  const leaving = (id: string | undefined) =>
    id !== undefined && drawnPath?.nodes.includes(id) === true ? {} : noPath;
  const select = (id: string | undefined) => {
    void navigate({
      search: (previous) => ({
        ...previous,
        node: id,
        depth: id === previous.node ? previous.depth : undefined,
        ...leaving(id),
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
      <Link
        to="."
        search={(previous) => ({ ...previous, node: id, depth: undefined, ...leaving(id) })}
        resetScroll={false}
        data-entity={id}
      >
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
            <EntityList nodes={shown.nodes} selected={search.node} t={t} leaving={leaving} />
          </div>
        )}
      </aside>

      <section className="stage" aria-label={t.explore}>
        {search.view === "timeline" ? (
          <Timeline
            graph={drawn}
            hidden={hidden}
            selected={search.node}
            path={drawnPath?.nodes}
            now={now}
            t={t}
            link={(id, children, more) => (
              <Link
                to="."
                search={(previous) => ({ ...previous, node: id, depth: undefined, ...leaving(id) })}
                resetScroll={false}
                data-entity={id}
                activeOptions={{ exact: true }}
                {...more}
              >
                {children}
              </Link>
            )}
          />
        ) : (
          <ClientOnly fallback={<p className="graph-failed">{t.noGraph}</p>}>
            <GraphCanvas
              graph={drawn}
              hidden={hidden}
              selected={search.node}
              path={drawnPath}
              theme={theme}
              t={t}
              onSelect={select}
            />
          </ClientOnly>
        )}
        <div className="stage-bar">
          <p className="counts" data-testid="counts">
            {search.view === "timeline" ? (
              <>
                <span data-testid="count-lives">
                  {shown.nodes.filter((node) => node.type === "Thinker" && node.year !== undefined).length}
                </span>{" "}
                {t.lives}
              </>
            ) : (
              <>
                <span data-testid="count-nodes">{shown.nodes.length}</span> {t.nodes}
                <small>
                  {" · "}
                  <span data-testid="count-links">{shown.edges.length}</span> {t.links}
                </small>
              </>
            )}
          </p>
          <nav className="view-switch" aria-label={t.view}>
            {([undefined, "timeline"] as const).map((view) => (
              <Link
                key={view ?? "graph"}
                to="."
                search={(previous) => ({ ...previous, view })}
                resetScroll={false}
                data-testid={`view-${view ?? "graph"}`}
                // The router marks the link that leads to the same address, and no other.
                activeOptions={{ exact: true }}
              >
                {view === undefined ? t.viewGraph : t.viewTimeline}
              </Link>
            ))}
          </nav>
          <CopyButton value={() => location.href} t={t} words={[t.copyView, t.copiedView]} />
          {shownText === undefined && search.view === undefined && (
            <p className="hint" data-testid="hint">
              {t.pickBody}
            </p>
          )}
        </div>
        {search.view === undefined && <Legend graph={graph} t={t} />}
      </section>

      <aside ref={reader} className="pane reader" aria-label={t.openReading}>
        <PaneToggle
          open={readingOpen}
          side="right"
          label={readingOpen ? t.collapseReading : t.openReading}
          testid="toggle-reading"
          onClick={() => setReadingChoice({ node: shownText, open: !readingOpen })}
        />
        {readingOpen && (
          <div className="pane-body" data-testid="reader">
            {found !== null && entity !== null && (
              <p className="path-strip">
                <button
                  type="button"
                  className="path-back"
                  data-testid="path-back"
                  onClick={() =>
                    void navigate({
                      search: (previous) => ({ ...previous, node: undefined, depth: undefined }),
                    })
                  }
                >
                  ← {t.pathBack}
                </button>
                <span>
                  {found.from.label} – {found.to.label}
                </span>
              </p>
            )}
            {found !== null && entity === null ? (
              <PathPane
                found={found}
                chain={chain}
                t={t}
                entity={links.entity}
                onChain={(place) =>
                  void navigate({
                    search: (previous) => ({ ...previous, chain: place === 0 ? undefined : place + 1 }),
                  })
                }
                onVia={(via) =>
                  void navigate({
                    search: (previous) => ({
                      ...previous,
                      via: via === "influence" ? via : undefined,
                      chain: undefined,
                    }),
                  })
                }
                onSwap={() =>
                  void navigate({
                    search: (previous) => ({
                      ...previous,
                      from: previous.to,
                      to: previous.from,
                      chain: undefined,
                    }),
                  })
                }
                onChange={(end) => setAsking({ known: end === "to" ? found.from : found.to, end })}
                onLeave={() =>
                  void navigate({ search: (previous) => ({ ...previous, ...noPath, node: previous.from }) })
                }
              />
            ) : entity === null ? (
              <div className="pick">
                <h2>{t.pick}</h2>
                <p>{search.view === "timeline" ? t.timelineHint : t.pickBody}</p>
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
                  <>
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
                    <button
                      type="button"
                      data-testid="find-path"
                      onClick={() => setAsking({ known: { id: entity.id, label: entity.title }, end: "to" })}
                    >
                      {t.findPath} ⇢
                    </button>
                  </>
                }
              />
            )}
          </div>
        )}
      </aside>

      {asking !== undefined && (
        <SearchDialog
          language={lang}
          t={t}
          purpose={asking.end === "to" ? t.pathTo(asking.known.label) : t.pathFromTo(asking.known.label)}
          exclude={asking.known.id}
          onClose={() => setAsking(undefined)}
          onPick={(hit) => {
            const ends =
              asking.end === "to"
                ? { from: asking.known.id, to: hit.id }
                : { from: hit.id, to: asking.known.id };
            void navigate({
              search: (previous) => ({
                ...previous,
                ...ends,
                node: undefined,
                depth: undefined,
                chain: undefined,
              }),
            });
          }}
        />
      )}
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
  leaving,
}: {
  nodes: readonly GraphNode[];
  selected: string | undefined;
  t: Strings;
  /** What the address loses when this entity is chosen. */
  leaving(id: string): Partial<ExploreSearch>;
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
                    search={(previous) => ({
                      ...previous,
                      node: node.id,
                      depth: undefined,
                      ...leaving(node.id),
                    })}
                    data-entity={node.id}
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
