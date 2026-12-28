// The timeline: a bar for each life and a mark for each work, in years. It is plain HTML with
// links, so it stands complete without a script. Spec: specs/009-timeline.md

import type { EntityType, GraphDocument, GraphNode } from "@philo-graph/schema";
import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef } from "react";
import { formatYear, joint, lifeYears, type Strings } from "../i18n.ts";
import { foreground, type Life, layTimeline, type Place, type Standing } from "../lib/timeline.ts";

interface TimelineProps {
  readonly graph: GraphDocument;
  readonly hidden: ReadonlySet<EntityType>;
  readonly selected: string | undefined;
  readonly path: readonly string[] | undefined;
  /** This year: the bar of a living person ends here. */
  readonly now: number;
  readonly t: Strings;
  /** A link that opens an entity beside the timeline. */
  link(id: string, children: ReactNode, more: { className: string; style: CSSProperties }): ReactNode;
}

/** The style sheet turns years into pixels, so it can fit them to the stage. */
const at = ({ years, folds }: Place, prefix = "at") =>
  ({ [`--${prefix}`]: years, [`--${prefix}-folds`]: folds }) as CSSProperties;
const from = (start: Place, end: Place) => ({ ...at(start), ...at(end, "to") }) as CSSProperties;

export function Timeline({ graph, hidden, selected, path, now, t, link }: TimelineProps) {
  const timeline = useMemo(
    () => layTimeline({ ...graph, nodes: graph.nodes.filter((node) => !hidden.has(node.type)) }, now),
    [graph, hidden, now],
  );
  const front = useMemo(() => foreground(graph, selected, path), [graph, selected, path]);
  const chosen = graph.nodes.find((node) => node.id === selected);

  // The chosen life, or the first one of a path, comes into view.
  const stage = useRef<HTMLDivElement>(null);
  const wanted = [selected, ...(path ?? [])].filter((id) => id !== undefined).join(" ");
  useEffect(() => {
    const box = stage.current;
    if (box === null) return;
    const rows = wanted.split(" ").flatMap((id) => {
      const row = id === "" ? null : box.querySelector(`[data-entity="${id}"]`);
      return row === null ? [] : [row];
    });
    const [row] = rows;
    if (row === undefined) return;
    const [inner, outer] = [row.getBoundingClientRect(), box.getBoundingClientRect()];
    const isSeen =
      inner.top > outer.top + 50 &&
      inner.bottom < outer.bottom &&
      inner.left > outer.left &&
      inner.left < outer.right - 120;
    if (isSeen) return;
    box.scrollBy({
      top: (inner.top + inner.bottom - outer.top - outer.bottom) / 2,
      left: inner.left - outer.left - outer.width / 3,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }, [wanted]);

  if (timeline.lives.length === 0) {
    return (
      <p className="timeline-empty" data-testid="timeline-empty">
        {t.timelineEmpty}
      </p>
    );
  }
  return (
    <div ref={stage} className="timeline" data-testid="timeline">
      <div
        className="timeline-canvas"
        data-focus={front.size > 0 ? "true" : undefined}
        style={{ "--years": timeline.years, "--folds": timeline.folds.length } as CSSProperties}
      >
        <div className="timeline-head">
          {timeline.bands.map((band) => (
            <span
              key={`${band.id}-${band.start.folds}`}
              className="band"
              data-era={band.id}
              data-testid="band"
              title={band.label}
              style={from(band.start, band.end)}
            >
              <b>{band.label}</b>
            </span>
          ))}
          {timeline.folds.map((fold, index) => (
            <span
              key={fold.from}
              className="fold"
              data-testid="fold"
              title={`${formatYear({ year: fold.from }, t)} – ${formatYear({ year: fold.to }, t)}`}
              style={at({ years: (timeline.stretches[index + 1]?.start.years ?? 0) as number, folds: index })}
            >
              <span>{fold.eras.join(", ") || "⋯"}</span>
              <b data-testid="fold-years">{t.foldYears(fold.years)}</b>
            </span>
          ))}
          {timeline.ticks.map((tick) => (
            <span key={tick.year} className="tick" style={at(tick.at)}>
              {formatYear({ year: tick.year }, t)}
            </span>
          ))}
        </div>

        <div className="timeline-ground" aria-hidden="true">
          {timeline.bands.map((band) => (
            <span
              key={`${band.id}-${band.start.folds}`}
              className="band"
              data-era={band.id}
              style={from(band.start, band.end)}
            />
          ))}
          {timeline.ticks.map((tick) => (
            <span key={tick.year} className="tick" style={at(tick.at)} />
          ))}
          {timeline.folds.map((fold, index) => (
            <span
              key={fold.from}
              className="fold"
              style={at({ years: (timeline.stretches[index + 1]?.start.years ?? 0) as number, folds: index })}
            ></span>
          ))}
        </div>

        <ol className="lives">
          {timeline.lives.map((life) => {
            const standing = front.get(life.id);
            return (
              <li
                key={life.id}
                className="life"
                data-testid="life"
                data-era={life.node.era}
                data-role={
                  standing?.role ?? (life.marks.some((mark) => front.has(mark.id)) ? "linked" : undefined)
                }
                style={
                  { "--lanes": Math.max(0, ...life.marks.map((mark) => mark.lane)) + 1 } as CSSProperties
                }
              >
                {link(life.id, <LifeBar life={life} standing={standing} chosen={chosen} t={t} />, {
                  className: "life-link",
                  style: from(life.start, life.end),
                })}
                {life.tail !== undefined && <span className="life-tail" style={from(life.end, life.tail)} />}
                {life.marks.map((mark) => (
                  <span key={mark.id} data-role={front.get(mark.id)?.role}>
                    {link(
                      mark.id,
                      <span className="visually-hidden">
                        {mark.label}, {formatYear(mark, t)}
                      </span>,
                      {
                        className: "work-mark",
                        style: { ...at(mark.at), "--lane": mark.lane } as CSSProperties,
                      },
                    )}
                  </span>
                ))}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

function LifeBar(props: {
  life: Life;
  standing: Standing | undefined;
  /** The chosen entity, for "influenced Immanuel Kant". */
  chosen: GraphNode | undefined;
  t: Strings;
}) {
  const { life, standing, chosen, t } = props;
  const { node } = life;
  const words =
    standing?.relation === undefined
      ? undefined
      : t.phrases[standing.relation][standing.role === "before" ? "in" : "out"];
  return (
    <>
      {node.image === undefined ? (
        <span className="life-face" />
      ) : (
        <img
          className="life-face"
          src={`/api/assets/${node.image}`}
          alt=""
          width={30}
          height={30}
          loading="lazy"
        />
      )}
      <span className="life-name">
        <b>{node.label}</b>
        <span>
          {", "}
          {lifeYears(
            {
              born: { year: node.year as number, circa: node.circa },
              died: node.died,
              living: node.living,
            },
            t,
          )}
        </span>
        {words !== undefined && chosen !== undefined && (
          <small>
            {/* The arrow goes the way the idea went, as in the graph. The words are for the ear. */}
            <span aria-hidden="true">
              {standing?.role === "before" ? "→" : "←"} {chosen.label}
            </span>
            <span className="visually-hidden">
              {" "}
              {words(chosen)}
              {joint(words(chosen))}
              {chosen.label}
            </span>
          </small>
        )}
      </span>
      <span className="life-bar" data-open={life.isOpen ? "true" : undefined} />
    </>
  );
}
