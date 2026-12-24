// The explorer: filters, the graph with zoom and pan, and a reading pane.
// One structure, three looks: the stylesheet of the theme moves the panes.

import { type PointerEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { type Lang, type LinkType, type Model, type Node, search, type Thinker, years } from "./data.ts";
import { STRINGS, type Strings } from "./i18n.ts";
import { ERAS, type Era, era, MiniGraph, type Point } from "./minigraph.tsx";
import { Portrait } from "./parts.tsx";
import { link, type Theme } from "./route.ts";

const LINK_TYPES: readonly LinkType[] = ["influenced", "member_of", "student_of"];
const DEPTH_KEYS = ["intro", "medium", "deep"] as const;

interface Props {
  model: Model;
  theme: Theme;
  lang: Lang;
  select: string | undefined;
}

interface View {
  k: number;
  x: number;
  y: number;
}

export function Explorer({ model, theme, lang, select }: Props) {
  const t = STRINGS[lang];
  const [eras, setEras] = useState<ReadonlySet<Era>>(new Set(ERAS));
  const [types, setTypes] = useState<ReadonlySet<LinkType>>(new Set(LINK_TYPES));
  const [showSchools, setShowSchools] = useState(true);
  const [panes, setPanes] = useState({ filters: true, detail: true });
  const [query, setQuery] = useState("");
  const [hover, setHover] = useState<{ id: string; at: Point }>();
  const [view, setView] = useState<View>({ k: 1, x: 0, y: 0 });
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | undefined>(undefined);

  const selected = useMemo(
    () => [...model.nodes.values()].find((node) => node.slug === select),
    [model, select],
  );
  const go = (node: Node | undefined) => {
    window.location.hash = link({ theme, page: "explore", lang, select: node?.slug });
  };

  /** The model after the filters. */
  const shown = useMemo<Model>(() => {
    const thinkers = model.thinkers.filter((thinker) => eras.has(era(thinker.born)));
    const schools = showSchools ? model.schools : [];
    const ids = new Set([...thinkers, ...schools].map((node) => node.id));
    const links = model.links.filter(
      (item) => types.has(item.type) && ids.has(item.from) && ids.has(item.to),
    );
    return { ...model, thinkers, schools, links };
  }, [model, eras, types, showSchools]);

  const hits = useMemo(() => search(model, query).slice(0, 6), [model, query]);

  // The wheel zooms at the pointer. React listens passively, so the listener is set by hand.
  useEffect(() => {
    const element = stage.current;
    if (element === null) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const box = element.getBoundingClientRect();
      const px = event.clientX - box.left - box.width / 2;
      const py = event.clientY - box.top - box.height / 2;
      setView((old) => {
        const k = Math.min(4, Math.max(0.6, old.k * Math.exp(-event.deltaY * 0.0015)));
        const ratio = k / old.k;
        return { k, x: px - (px - old.x) * ratio, y: py - (py - old.y) * ratio };
      });
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    drag.current = { x: event.clientX, y: event.clientY, moved: false };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const from = drag.current;
    if (from === undefined || event.buttons === 0) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (!from.moved && Math.hypot(dx, dy) < 4) return;
    drag.current = { x: event.clientX, y: event.clientY, moved: true };
    setView((old) => ({ ...old, x: old.x + dx, y: old.y + dy }));
  };
  const zoom = (factor: number) =>
    setView((old) => {
      const k = Math.min(4, Math.max(0.6, old.k * factor));
      return { k, x: (old.x * k) / old.k, y: (old.y * k) / old.k };
    });

  const toggle = <T,>(set: ReadonlySet<T>, value: T): ReadonlySet<T> => {
    const next = new Set(set);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    return next;
  };
  const hovered = hover === undefined ? undefined : model.nodes.get(hover.id);
  const typeLabel: Record<LinkType, string> = {
    influenced: t.filters.influence,
    member_of: t.filters.member,
    student_of: t.filters.student,
  };

  return (
    <main className={`explorer${panes.filters ? "" : " no-filters"}${panes.detail ? "" : " no-detail"}`}>
      <aside className="pane filters" aria-label={t.filters.title}>
        <div className="pane-head">
          <h2>{t.filters.title}</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Collapse"
            onClick={() => setPanes({ ...panes, filters: false })}
          >
            ‹
          </button>
        </div>
        <fieldset>
          <legend>{t.filters.thinkers}</legend>
          {ERAS.map((name) => (
            <label key={name} className={`check era-${name}`}>
              <input type="checkbox" checked={eras.has(name)} onChange={() => setEras(toggle(eras, name))} />
              <i className="swatch" />
              <span>{t.eras[name]}</span>
              <small>{model.thinkers.filter((thinker) => era(thinker.born) === name).length}</small>
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>{t.filters.schools}</legend>
          <label className="check">
            <input type="checkbox" checked={showSchools} onChange={() => setShowSchools(!showSchools)} />
            <i className="swatch diamond" />
            <span>{t.filters.schools}</span>
            <small>{model.schools.length}</small>
          </label>
        </fieldset>
        <fieldset>
          <legend>{t.filters.edges}</legend>
          {LINK_TYPES.map((name) => (
            <label key={name} className="check">
              <input
                type="checkbox"
                checked={types.has(name)}
                onChange={() => setTypes(toggle(types, name))}
              />
              <i className={`stroke stroke-${name}`} />
              <span>{typeLabel[name]}</span>
              <small>{model.links.filter((item) => item.type === name).length}</small>
            </label>
          ))}
        </fieldset>
      </aside>

      <section className="stage-wrap">
        <div className="toolbar">
          {!panes.filters && (
            <button type="button" className="chip-btn" onClick={() => setPanes({ ...panes, filters: true })}>
              {t.filters.title} ›
            </button>
          )}
          <div className="tabs" role="tablist">
            <button type="button" role="tab" aria-selected="true" className="tab is-on">
              {t.views.network}
            </button>
            {[t.views.timeline, t.views.schools, t.views.tours].map((name) => (
              <button key={name} type="button" role="tab" aria-selected="false" className="tab" disabled>
                {name}
              </button>
            ))}
          </div>
          <div className="finder">
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t.hero.search}
              aria-label={t.hero.search}
            />
            {hits.length > 0 && (
              <ul className="hits">
                {hits.map((node) => (
                  <li key={node.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        go(node);
                      }}
                    >
                      <b>{node.name[lang]}</b>
                      <small>{node.kind === "thinker" ? years(node) : t.filters.schools}</small>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {!panes.detail && (
            <button type="button" className="chip-btn" onClick={() => setPanes({ ...panes, detail: true })}>
              ‹ {selected?.name[lang] ?? t.panel.resources}
            </button>
          )}
        </div>

        <div
          className={`stage${drag.current?.moved === true ? " is-panning" : ""}`}
          ref={stage}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => {
            drag.current = undefined;
          }}
        >
          <div
            className="stage-inner"
            style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}
          >
            <MiniGraph
              model={shown}
              lang={lang}
              width={1200}
              height={820}
              pad={70}
              selected={selected?.id}
              labels={view.k >= 1.35 ? "all" : "big"}
              onSelect={(id) => go(id === selected?.id ? undefined : model.nodes.get(id))}
              onHover={(id, at) => setHover(id === undefined ? undefined : { id, at })}
            />
          </div>
          <div className="zoom">
            <button type="button" aria-label="Zoom in" onClick={() => zoom(1.3)}>
              +
            </button>
            <button type="button" aria-label="Zoom out" onClick={() => zoom(1 / 1.3)}>
              −
            </button>
            <button type="button" aria-label="Fit" onClick={() => setView({ k: 1, x: 0, y: 0 })}>
              ⤢
            </button>
          </div>
          <p className="plate-caption">
            <b>Fig. 1.</b> {t.statsNote}.
          </p>
        </div>

        {hovered !== undefined && hover !== undefined && hovered.id !== selected?.id && (
          <div className="hovercard" style={{ left: hover.at.x + 14, top: hover.at.y + 14 }}>
            <b>{hovered.name[lang]}</b>
            {hovered.kind === "thinker" && <span>{years(hovered)}</span>}
            <p>{hovered.description[lang]}</p>
          </div>
        )}
      </section>

      <aside className="pane detail" aria-live="polite">
        <button
          type="button"
          className="icon-btn pane-close"
          aria-label="Collapse"
          onClick={() => setPanes({ ...panes, detail: false })}
        >
          ›
        </button>
        {selected === undefined ? (
          <p className="empty">{t.panel.noSelection}</p>
        ) : selected.kind === "thinker" ? (
          <ThinkerDetail key={selected.id} thinker={selected} model={model} lang={lang} t={t} go={go} />
        ) : (
          <div className="detail-body">
            <header className="detail-head">
              <span className="portrait school-mark" />
              <div>
                <h2>{selected.name[lang]}</h2>
                <p className="desc">{selected.description[lang]}</p>
              </div>
            </header>
            <Related title={t.panel.members} ids={selected.members} model={model} lang={lang} go={go} />
            <Resources t={t} items={[["Wikidata", `https://www.wikidata.org/wiki/${selected.id}`]]} />
          </div>
        )}
      </aside>
    </main>
  );
}

interface DetailProps {
  thinker: Thinker;
  model: Model;
  lang: Lang;
  t: Strings;
  go: (node: Node | undefined) => void;
}

function ThinkerDetail({ thinker, model, lang, t, go }: DetailProps) {
  const [depth, setDepth] = useState(0);
  const summary = thinker.summary[lang] ?? thinker.summary.en;
  const of = (type: LinkType, side: "from" | "to") =>
    model.links
      .filter((item) => item.type === type && item[side] === thinker.id)
      .map((item) => (side === "from" ? item.to : item.from));
  const resources: [string, string][] = [];
  if (summary !== undefined) resources.push(["Wikipedia", summary.url]);
  resources.push(["Wikidata", `https://www.wikidata.org/wiki/${thinker.id}`]);

  return (
    <div className="detail-body">
      <header className="detail-head">
        <Portrait thinker={thinker} lang={lang} />
        <div>
          <h2>{thinker.name[lang]}</h2>
          <p className="years">{years(thinker)}</p>
          <p className="desc">{thinker.description[lang]}</p>
        </div>
      </header>

      <div className="depth-tabs" role="tablist">
        {t.depths.items.map((item, index) => (
          <button
            key={item.name}
            type="button"
            role="tab"
            aria-selected={depth === index}
            className={depth === index ? "is-on" : ""}
            onClick={() => setDepth(index)}
          >
            {item.name}
            <small>{item.time}</small>
          </button>
        ))}
      </div>
      <div className="depth-body" data-depth={DEPTH_KEYS[depth]}>
        {depth === 0 && summary !== undefined ? (
          <>
            <span className="badge wiki">{t.panel.wikipedia}</span>
            <p>{summary.extract}</p>
          </>
        ) : (
          <p className="not-yet">{t.panel.notYet}</p>
        )}
      </div>

      <Related title={t.panel.influencedBy} ids={of("influenced", "to")} model={model} lang={lang} go={go} />
      <Related title={t.panel.influenced} ids={of("influenced", "from")} model={model} lang={lang} go={go} />
      <Related title={t.panel.studentOf} ids={of("student_of", "from")} model={model} lang={lang} go={go} />
      <Related title={t.panel.teacherOf} ids={of("student_of", "to")} model={model} lang={lang} go={go} />
      <Related title={t.panel.schools} ids={thinker.schools} model={model} lang={lang} go={go} />
      <p className="caveat">{t.panel.unverified}</p>

      {thinker.works.length > 0 && (
        <section className="block">
          <h3>{t.panel.works}</h3>
          <ol className="works">
            {thinker.works.slice(0, 5).map((work) => (
              <li key={`${work.name.en}-${work.year}`}>
                <i>{work.name[lang]}</i>
                {work.year !== undefined && <span>{work.year}</span>}
              </li>
            ))}
          </ol>
        </section>
      )}

      <Resources t={t} items={resources} />
      {thinker.image !== undefined && (
        <p className="credit">
          {t.panel.image}: {thinker.image.attribution.split(": https://")[0]}
        </p>
      )}
    </div>
  );
}

interface RelatedProps {
  title: string;
  ids: readonly string[];
  model: Model;
  lang: Lang;
  go: (node: Node | undefined) => void;
}

function Related({ title, ids, model, lang, go }: RelatedProps) {
  const nodes = ids.map((id) => model.nodes.get(id)).filter((node): node is Node => node !== undefined);
  if (nodes.length === 0) return null;
  return (
    <section className="block">
      <h3>
        {title} <small>{nodes.length}</small>
      </h3>
      <div className="chips">
        {nodes.map((node) => (
          <button
            key={node.id}
            type="button"
            className={`chip ${node.kind === "thinker" ? `era-${era(node.born)}` : "is-school"}`}
            onClick={() => go(node)}
          >
            {node.name[lang]}
          </button>
        ))}
      </div>
    </section>
  );
}

function Resources({ t, items }: { t: Strings; items: [string, string][] }): ReactNode {
  const [copied, setCopied] = useState<string>();
  const copy = (url: string) => {
    void navigator.clipboard?.writeText(url);
    setCopied(url);
    window.setTimeout(() => setCopied(undefined), 1400);
  };
  return (
    <section className="block">
      <h3>{t.panel.resources}</h3>
      <ul className="resources">
        {items.map(([name, url]) => (
          <li key={url}>
            <a href={url} target="_blank" rel="noreferrer">
              {name} <span aria-hidden="true">↗</span>
            </a>
            <button type="button" className="copy" onClick={() => copy(url)} aria-label={`Copy ${name}`}>
              {copied === url ? "✓" : "⧉"}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
