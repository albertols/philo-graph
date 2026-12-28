// One entity as a reader sees it: who or what it is, the text at one depth, where each claim
// comes from, and its links. The explorer shows it in a pane; the entity page shows it alone.
// Spec: specs/006-explorer.md

import {
  DEPTHS,
  type Depth,
  EDGE_TYPE_IDS,
  EDGE_TYPES,
  type EntityDocument,
  type LinkDocument,
  type SourceDocument,
} from "@philo-graph/schema";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { formatYear, lifeYears, type Strings } from "../i18n.ts";
import { chosenDepth } from "../lib/entities.ts";
import { licenceOf } from "../lib/licence.ts";

export interface ReadingLinks {
  /** A link to the same entity at another depth. */
  depth(depth: Depth, children: ReactNode, current: boolean): ReactNode;
  /** A link to another entity. */
  entity(id: string, children: ReactNode): ReactNode;
  /** Called for a link to an entity inside a text. Without it the browser follows the link. */
  open?(id: string): void;
}

interface ReadingProps {
  readonly entity: EntityDocument;
  readonly depth: Depth | undefined;
  readonly t: Strings;
  readonly links: ReadingLinks;
  /** The level of the title: 1 on a page of its own, 2 in a pane. */
  readonly level: 1 | 2;
  readonly actions?: ReactNode;
}

export function Reading({ entity, depth: asked, t, links, level, actions }: ReadingProps) {
  const depth = chosenDepth(entity, asked);
  const text = depth === undefined ? undefined : entity.texts[depth];
  const Title = level === 1 ? "h1" : "h2";
  const hasText = depth !== undefined;
  const textRef = useRef<HTMLDivElement>(null);
  const open = links.open;

  // The links inside the text are HTML from the pipeline. A plain click on a link to an entity
  // stays in the application; any other click (new tab, new window) is the browser's.
  useEffect(() => {
    const element = textRef.current;
    if (element === null || open === undefined) return;
    const follow = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as HTMLElement).closest<HTMLAnchorElement>("a[data-entity]");
      const id = anchor?.dataset.entity;
      if (id === undefined) return;
      event.preventDefault();
      open(id);
    };
    element.addEventListener("click", follow);
    return () => element.removeEventListener("click", follow);
  }, [open]);

  return (
    <article className="reading" data-testid="reading" data-entity={entity.id} lang={entity.textLanguage}>
      <header className="reading-head">
        {entity.image !== undefined && (
          <figure className="portrait">
            <img src={`/api/assets/${entity.image.path}`} alt="" width={96} height={96} />
            <figcaption>
              {t.portraitBy}:{" "}
              <a href={entity.image.source} target="_blank" rel="noopener noreferrer">
                {entity.image.author}
              </a>
              , {licenceOf(entity.image.licence, t).name}
            </figcaption>
          </figure>
        )}
        <div className="reading-title">
          <p className="kind">
            <span className="chip" data-kind={entity.type} data-era={entity.era?.id}>
              <span className="dot" />
              {t.type[entity.type]}
            </span>
            {entity.era !== undefined && <span className="era">{entity.era.label}</span>}
            {entity.stub && <span className="chip">{t.stub}</span>}
          </p>
          <Title>{entity.title}</Title>
          <Years entity={entity} t={t} />
          <p className="description">{entity.description}</p>
        </div>
        {actions !== undefined && <div className="reading-actions">{actions}</div>}
      </header>

      {entity.fallback && hasText && (
        <p className="notice" role="note" data-testid="fallback">
          {t.fallback}
        </p>
      )}
      {entity.stale && (
        <p className="notice" role="note">
          {t.stale}
        </p>
      )}

      {hasText && (
        <>
          <nav className="depths" aria-label={t.depthLabel}>
            {DEPTHS.map((option) => {
              const available = entity.texts[option];
              if (available === undefined) {
                return (
                  <span key={option} className="depth missing" aria-disabled="true" data-depth={option}>
                    {t.depth[option]}
                    <small>{t.depthMissing}</small>
                  </span>
                );
              }
              return links.depth(
                option,
                <>
                  {t.depth[option]}
                  <small>
                    {available.minutes} {t.minutes}
                  </small>
                </>,
                option === depth,
              );
            })}
          </nav>
          <Trust entity={entity} t={t} />
          {entity.textLanguage !== "en" && (
            <p className="small" data-testid="translated">
              {t.translatedQuotes}
            </p>
          )}
        </>
      )}

      {text !== undefined && depth !== undefined ? (
        <>
          <div
            ref={textRef}
            className="text"
            data-depth={depth}
            data-testid="text"
            // The HTML is built by the pipeline from Markdown, with raw HTML escaped.
            // biome-ignore lint/security/noDangerouslySetInnerHtml: see packages/pipeline/src/render.ts
            dangerouslySetInnerHTML={{ __html: text.html }}
          />
          {text.notes.length > 0 && (
            <section className="notes" aria-labelledby={`notes-${depth}`}>
              <h3 id={`notes-${depth}`}>{t.notes}</h3>
              <ol>
                {text.notes.map((note) => {
                  const source = entity.sources.find((candidate) => candidate.id === note.source);
                  return (
                    <li key={note.number} id={`note-${depth}-${note.number}`} value={note.number}>
                      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: built by the pipeline */}
                      <span dangerouslySetInnerHTML={{ __html: note.html }} />
                      {source !== undefined && <Source source={source} t={t} />}
                    </li>
                  );
                })}
              </ol>
            </section>
          )}
        </>
      ) : (
        <p className="no-text">{t.noText}</p>
      )}

      {entity.wikipedia !== undefined && (
        <section className="wikipedia" data-testid="wikipedia" lang={entity.wikipedia.language}>
          <h3>
            <span className="badge wiki">{t.fromWikipedia}</span>
          </h3>
          <p>{entity.wikipedia.extract}</p>
          <p className="small">
            {t.wikipediaLicence}{" "}
            <a href={revisionUrl(entity.wikipedia)} target="_blank" rel="noopener noreferrer">
              {t.wikipediaRevision}
            </a>
          </p>
        </section>
      )}

      <Connections entity={entity} t={t} links={links} />

      {entity.resources.length > 0 && (
        <section className="resources">
          <h3>{t.resources}</h3>
          <ul>
            {entity.resources.map((resource) => (
              <li key={resource.url}>
                <a href={resource.url} target="_blank" rel="noopener noreferrer">
                  {resource.title}
                </a>
                {resource.lang !== undefined && <span className="chip">{resource.lang.toUpperCase()}</span>}
                <CopyButton value={resource.url} t={t} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

function Years({ entity, t }: { entity: EntityDocument; t: Strings }) {
  const { born, year } = entity;
  const text =
    born !== undefined
      ? lifeYears({ ...entity, born }, t)
      : year !== undefined
        ? formatYear(year, t)
        : undefined;
  return text === undefined ? null : (
    <p className="years" data-testid="years">
      {text}
    </p>
  );
}

function Trust({ entity, t }: { entity: EntityDocument; t: Strings }) {
  const { trust } = entity;
  if (trust.tier === "human-reviewed") {
    return (
      <p className="trust" data-testid="trust">
        <span className="badge reviewed">{t.humanReviewed}</span>
      </p>
    );
  }
  if (trust.humanAuthored) {
    return (
      <p className="trust" data-testid="trust">
        <span className="badge plain">{t.notReviewed}</span>
      </p>
    );
  }
  return (
    <p className="trust" data-testid="trust">
      <span className="badge draft">{t.aiDraft}</span>
      {trust.tier === "machine-confirmed" && <span className="badge checked">{t.aiChecked}</span>}
      {trust.generatedBy !== undefined && (
        <span className="small">
          {t.writtenBy} {trust.generatedBy}
        </span>
      )}
    </p>
  );
}

export function Source({ source, t }: { source: SourceDocument; t: Strings }) {
  return (
    <span className="source">
      <a href={source.resource} target="_blank" rel="noopener noreferrer">
        {source.title ?? source.resource}
      </a>
      <CopyButton value={source.resource} t={t} />
    </span>
  );
}

interface CopyButtonProps {
  /** What to copy, or where to look when the reader presses. */
  readonly value: string | (() => string);
  readonly t: Strings;
  /** Words beside the icon, before and after. Without them the button is the icon alone. */
  readonly words?: readonly [before: string, after: string];
}

export function CopyButton({ value, t, words }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={words === undefined ? "copy" : "copy-words"}
      data-copied={copied || undefined}
      data-copy={typeof value === "string" ? value : undefined}
      aria-label={words === undefined ? (copied ? t.copied : t.copy) : undefined}
      title={words === undefined ? (copied ? t.copied : t.copy) : undefined}
      onClick={() => {
        void navigator.clipboard.writeText(typeof value === "string" ? value : value()).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        });
      }}
    >
      {copied ? (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      ) : (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <rect
            x="5.5"
            y="5.5"
            width="8"
            height="8"
            rx="1.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <path d="M3.5 10.5v-7a1 1 0 0 1 1-1h6" fill="none" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      )}
      {words !== undefined && <span aria-live="polite">{words[copied ? 1 : 0]}</span>}
    </button>
  );
}

function Connections({ entity, t, links }: { entity: EntityDocument; t: Strings; links: ReadingLinks }) {
  if (entity.links.length === 0) return null;
  const groups: { key: string; label: string; items: LinkDocument[] }[] = [];
  for (const relation of EDGE_TYPE_IDS) {
    for (const direction of ["out", "in"] as const) {
      const items = entity.links.filter((link) => link.relation === relation && link.direction === direction);
      if (items.length === 0) continue;
      const symmetric: boolean = EDGE_TYPES[relation].symmetric;
      const label = t.relations[relation][symmetric ? "out" : direction];
      const same = groups.find((group) => group.label === label);
      if (same !== undefined) same.items.push(...items);
      else groups.push({ key: `${relation}-${direction}`, label, items });
    }
  }
  return (
    <section className="connections" data-testid="connections">
      <h3>{t.connections}</h3>
      {groups.map((group) => (
        <div key={group.key} className="relation" data-relation={group.key}>
          <h4>{group.label}</h4>
          <ul>
            {group.items.map((link) => (
              <li key={`${link.entity.id}-${link.relation}`}>
                {links.entity(
                  link.entity.id,
                  <>
                    <span className="dot" data-kind={link.entity.type} />
                    {link.entity.label}
                  </>,
                )}
                {link.unverified && <span className="mark unverified">{t.unverified}</span>}
                {link.contested === true && <span className="mark">{t.contested}</span>}
                {link.note !== undefined && (
                  <span className="link-note" lang="en">
                    {link.note}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** The address of the revision that the summary was taken from. */
function revisionUrl(wikipedia: NonNullable<EntityDocument["wikipedia"]>): string {
  const host = new URL(wikipedia.url).host;
  return `https://${host}/w/index.php?oldid=${encodeURIComponent(wikipedia.revision)}`;
}
