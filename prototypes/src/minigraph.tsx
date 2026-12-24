// The graph as plain SVG, from the baked positions. A prototype shows a look, not an engine:
// the renderer of the product is decided in docs/adr/0009-graph-renderer.md.

import { type FocusEvent, type KeyboardEvent, type PointerEvent, useId } from "react";
import { initials, type Lang, type Model, type Node, shortName } from "./data.ts";

export type Era = "ancient" | "early" | "c19" | "c20";
export const ERAS: readonly Era[] = ["ancient", "early", "c19", "c20"];

export function era(born: number | undefined): Era {
  if (born === undefined || born < 500) return "ancient";
  if (born < 1780) return "early";
  if (born < 1880) return "c19";
  return "c20";
}

export function radius(node: Node): number {
  return node.kind === "school" ? 8 : 11 + Math.sqrt(node.degree) * 3.2;
}

export interface Point {
  x: number;
  y: number;
}

interface Props {
  model: Model;
  lang: Lang;
  width: number;
  height: number;
  /** Space kept free around the drawing, in pixels. */
  pad?: number;
  selected?: string | undefined;
  labels?: "all" | "big" | "none";
  onSelect?: (id: string) => void;
  onHover?: (id: string | undefined, at: Point) => void;
}

export function MiniGraph(props: Props) {
  const { model, lang, width, height, pad = 48, selected, labels = "big", onSelect, onHover } = props;
  const uid = useId();
  const px = (node: Node) => pad + node.x * (width - pad * 2);
  const py = (node: Node) => pad + node.y * (height - pad * 2);
  const near = new Set<string>();
  if (selected !== undefined) {
    near.add(selected);
    for (const link of model.links) {
      if (link.from === selected) near.add(link.to);
      if (link.to === selected) near.add(link.from);
    }
  }
  const dim = (id: string) => (selected !== undefined && !near.has(id) ? " is-dim" : "");

  /** A node is a button only when the figure is interactive: mouse and keyboard select it. */
  const pick = (id: string, name: string) => {
    const hover =
      onHover === undefined
        ? {}
        : {
            onPointerEnter: (event: PointerEvent<SVGGElement>) =>
              onHover(id, { x: event.clientX, y: event.clientY }),
            onPointerLeave: () => onHover(undefined, { x: 0, y: 0 }),
            onFocus: (event: FocusEvent<SVGGElement>) => {
              const box = event.currentTarget.getBoundingClientRect();
              onHover(id, { x: box.right, y: box.top });
            },
            onBlur: () => onHover(undefined, { x: 0, y: 0 }),
          };
    if (onSelect === undefined) return hover;
    return {
      ...hover,
      role: "button",
      tabIndex: 0,
      "aria-label": name,
      "aria-pressed": id === selected,
      onClick: () => onSelect(id),
      onKeyDown: (event: KeyboardEvent<SVGGElement>) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect(id);
        }
      },
    };
  };

  return (
    <svg
      className="minigraph"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Influence among thinkers and their schools"
    >
      <defs>
        <marker
          id={`${uid}arrow`}
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto"
        >
          <path d="M0,1.5 L9,5 L0,8.5 z" fill="context-stroke" />
        </marker>
        {model.thinkers.map((thinker) => (
          <clipPath key={thinker.id} id={`${uid}${thinker.slug}`}>
            <circle cx={px(thinker)} cy={py(thinker)} r={radius(thinker) - 1.5} />
          </clipPath>
        ))}
      </defs>
      <g className="mg-links">
        {model.links.map((link) => {
          const from = model.nodes.get(link.from);
          const to = model.nodes.get(link.to);
          if (from === undefined || to === undefined) return null;
          const [x1, y1, x2, y2] = [px(from), py(from), px(to), py(to)];
          const directed = link.type !== "member_of";
          const bend = directed ? 0.16 : 0;
          const cx = (x1 + x2) / 2 - (y2 - y1) * bend;
          const cy = (y1 + y2) / 2 + (x2 - x1) * bend;
          // The line stops at the rim of the target, so the arrowhead stays visible.
          const length = Math.hypot(x2 - cx, y2 - cy) || 1;
          const gap = radius(to) + 4;
          const ex = x2 - ((x2 - cx) / length) * gap;
          const ey = y2 - ((y2 - cy) / length) * gap;
          const active = selected !== undefined && (link.from === selected || link.to === selected);
          const state = active ? " is-active" : selected !== undefined ? " is-dim" : "";
          return (
            <path
              key={`${link.type}-${link.from}-${link.to}`}
              className={`mg-link mg-${link.type}${state}`}
              d={`M${x1},${y1} Q${cx},${cy} ${ex},${ey}`}
              markerEnd={directed ? `url(#${uid}arrow)` : undefined}
            />
          );
        })}
      </g>
      <g className="mg-nodes">
        {model.schools.map((school) => (
          <g
            key={school.id}
            className={`mg-school${school.id === selected ? " is-selected" : ""}${dim(school.id)}`}
            {...pick(school.id, school.name[lang])}
          >
            <rect
              x={px(school) - 7}
              y={py(school) - 7}
              width={14}
              height={14}
              rx={2}
              transform={`rotate(45 ${px(school)} ${py(school)})`}
            />
            {labels !== "none" && (
              <text x={px(school)} y={py(school) + 24} textAnchor="middle">
                {school.name[lang]}
              </text>
            )}
          </g>
        ))}
        {model.thinkers.map((thinker) => {
          const r = radius(thinker);
          const showLabel =
            labels === "all" || (labels === "big" && thinker.degree >= 5) || near.has(thinker.id);
          const state = `${thinker.id === selected ? " is-selected" : ""}${dim(thinker.id)}`;
          return (
            <g
              key={thinker.id}
              className={`mg-thinker era-${era(thinker.born)}${state}`}
              {...pick(thinker.id, thinker.name[lang])}
            >
              <circle className="mg-halo" cx={px(thinker)} cy={py(thinker)} r={r + 8} />
              <circle className="mg-disc" cx={px(thinker)} cy={py(thinker)} r={r} />
              {thinker.image !== undefined ? (
                <image
                  href={thinker.image.src}
                  x={px(thinker) - r}
                  y={py(thinker) - r}
                  width={r * 2}
                  height={r * 2}
                  preserveAspectRatio="xMidYMin slice"
                  clipPath={`url(#${uid}${thinker.slug})`}
                />
              ) : (
                <text
                  className="mg-initials"
                  x={px(thinker)}
                  y={py(thinker)}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={r * 0.8}
                >
                  {initials(thinker.name[lang])}
                </text>
              )}
              <circle className="mg-ring" cx={px(thinker)} cy={py(thinker)} r={r} />
              {showLabel && (
                <text className="mg-label" x={px(thinker)} y={py(thinker) + r + 15} textAnchor="middle">
                  {shortName(thinker.name[lang])}
                </text>
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
