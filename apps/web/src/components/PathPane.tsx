// The path between two entities, in the place of the text: each step as a sentence with what
// supports it. Spec: specs/008-paths.md

import type { EntitySummary, PathStep, PathsDocument, PathVia } from "@philo-graph/schema";
import type { ReactNode } from "react";
import { formatYear, type Strings } from "../i18n.ts";
import { Source } from "./Reading.tsx";

interface PathPaneProps {
  readonly found: PathsDocument;
  /** The place of the chain that is shown, from 0. */
  readonly chain: number;
  readonly t: Strings;
  /** A link to an entity of the path, which keeps the path. */
  entity(id: string, children: ReactNode): ReactNode;
  onChain(place: number): void;
  onVia(via: PathVia): void;
  onSwap(): void;
  /** The reader wants another entity at one end. */
  onChange(end: "from" | "to"): void;
  onLeave(): void;
}

export function PathPane({ found, chain, t, entity, ...on }: PathPaneProps) {
  const path = found.paths[chain];
  return (
    <article className="path" data-testid="path">
      <header className="path-head">
        <h2>{t.pathTitle}</h2>
        <div className="path-ends">
          <End name={t.pathFrom} entity={found.from} t={t} onChange={() => on.onChange("from")} />
          <End name={t.pathEnd} entity={found.to} t={t} onChange={() => on.onChange("to")} />
          <button
            type="button"
            className="icon-button path-swap"
            data-testid="path-swap"
            aria-label={t.pathSwap}
            title={t.pathSwap}
            onClick={on.onSwap}
          >
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path
                d="M5 13V3M2.5 5.5L5 3l2.5 2.5M11 3v10M8.5 10.5L11 13l2.5-2.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              />
            </svg>
          </button>
        </div>
        <div className="path-via">
          {(["any", "influence"] as const).map((via) => (
            <button
              key={via}
              type="button"
              className="chip"
              data-testid={`path-${via}`}
              aria-pressed={found.via === via}
              title={via === "influence" ? t.pathInfluenceHint : undefined}
              onClick={() => on.onVia(via)}
            >
              {via === "any" ? t.pathAny : t.pathInfluence}
            </button>
          ))}
          <button type="button" className="path-leave" data-testid="path-leave" onClick={on.onLeave}>
            {t.pathLeave}
          </button>
        </div>
        {found.paths.length > 1 && (
          <div className="path-pager">
            <button
              type="button"
              className="icon-button"
              aria-label={t.pathPrevious}
              title={t.pathPrevious}
              data-testid="path-previous"
              disabled={chain === 0}
              onClick={() => on.onChain(chain - 1)}
            >
              ‹
            </button>
            <span role="status" data-testid="path-count">
              {t.pathCount(chain + 1, found.paths.length)}
            </span>
            <button
              type="button"
              className="icon-button"
              aria-label={t.pathNext}
              title={t.pathNext}
              data-testid="path-next"
              disabled={chain === found.paths.length - 1}
              onClick={() => on.onChain(chain + 1)}
            >
              ›
            </button>
          </div>
        )}
      </header>

      {path === undefined ? (
        <div className="path-none" role="status" data-testid="path-none">
          <p>{found.via === "influence" ? t.pathNoneInfluence : t.pathNone}</p>
          {found.elsewhere?.back === true && (
            <button type="button" className="button" data-testid="path-try-back" onClick={on.onSwap}>
              {t.pathTryBack}
            </button>
          )}
          {found.elsewhere?.any === true && (
            <button
              type="button"
              className="button quiet"
              data-testid="path-try-any"
              onClick={() => on.onVia("any")}
            >
              {t.pathTryAny}
            </button>
          )}
        </div>
      ) : (
        <ol className="path-steps">
          {path.nodes.map((node, place) => {
            const step = path.steps[place];
            const next = path.nodes[place + 1];
            return (
              <li key={node.id}>
                <div className="path-node" data-testid="path-node" data-entity={node.id}>
                  <Mark entity={node} />
                  <span>
                    {entity(node.id, node.label)}
                    <small>
                      {t.type[node.type]}
                      {node.year !== undefined && `, ${formatYear({ year: node.year }, t)}`}
                    </small>
                  </span>
                </div>
                {step !== undefined && next !== undefined && <Step step={step} from={node} to={next} t={t} />}
              </li>
            );
          })}
        </ol>
      )}
    </article>
  );
}

function Step({ step, from, to, t }: { step: PathStep; from: EntitySummary; to: EntitySummary; t: Strings }) {
  const words = t.phrases[step.relation][step.direction](to);
  return (
    <div className="path-step" data-testid="path-step">
      <p data-testid="path-sentence">
        {from.label} <b>{words}</b>
        {/* "d’Aristote" is one word. */}
        {words.endsWith("’") ? "" : " "}
        {to.label}
      </p>
      {(step.unverified || step.contested === true) && (
        <p className="path-doubt">
          {step.unverified && <span className="mark unverified">{t.unverified}</span>}
          {step.contested === true && <span className="mark">{t.contested}</span>}
        </p>
      )}
      {step.note !== undefined && (
        <p className="link-note" lang="en">
          {step.note}
        </p>
      )}
      <div className="path-sources">
        {step.sources.map((source) => (
          <Source key={source.id} source={source} t={t} />
        ))}
      </div>
    </div>
  );
}

function End(props: { name: string; entity: EntitySummary; t: Strings; onChange(): void }) {
  return (
    <button type="button" className="path-end" title={props.t.pathChange} onClick={props.onChange}>
      <small>{props.name}</small> {props.entity.label}
    </button>
  );
}

function Mark({ entity }: { entity: EntitySummary }) {
  return entity.image === undefined ? (
    <span className="hit-mark" data-kind={entity.type} data-era={entity.era}>
      <span className="dot" />
    </span>
  ) : (
    <img
      className="hit-mark"
      data-era={entity.era}
      src={`/api/assets/${entity.image}`}
      alt=""
      width={36}
      height={36}
    />
  );
}
