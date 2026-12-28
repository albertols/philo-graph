// The search box: a dialog over the page, with a list that the keyboard walks. The top bar opens
// it to go to an entity, and the path finder opens it to name the other end of a path.
// Spec: specs/007-search.md

import {
  ENTITY_DIRECTORIES,
  ENTITY_TYPES,
  type EntityType,
  type Language,
  SEARCH_LIMIT,
  type SearchDocument,
  type SearchHit,
} from "@philo-graph/schema";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { formatYear, type Strings } from "../i18n.ts";
import { getSearch } from "../lib/data.ts";

/** The reader pauses this long, in milliseconds, before the question is asked. */
const PAUSE = 120;

interface SearchDialogProps {
  readonly language: Language;
  readonly t: Strings;
  /** What the box asks for. Without it, the general question. */
  /** What the search is for, when it is not a plain search. It stays in sight while the reader types. */
  readonly purpose?: string;
  /** An entity that is no answer: the other end of the path. */
  readonly exclude?: string;
  onPick(hit: SearchHit): void;
  onClose(): void;
}

export function SearchDialog({ language, t, purpose, exclude, onPick, onClose }: SearchDialogProps) {
  const label = purpose ?? t.searchLabel;
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<EntityType>();
  const [found, setFound] = useState<SearchDocument>();
  const [failed, setFailed] = useState(false);
  const [current, setCurrent] = useState(0);
  /** The answer to the last words is still on its way. The list shows an older one. */
  const [isAsking, setAsking] = useState(false);
  /** The reader pressed Enter before that answer came: its first hit opens when it is there. */
  const isEager = useRef(false);

  // `showModal` keeps the focus inside, and gives it back to where it was when the dialog closes.
  useEffect(() => {
    dialog.current?.showModal();
    input.current?.focus();
  }, []);

  useEffect(() => {
    isEager.current = false;
    if (query.trim() === "") {
      setFound(undefined);
      setFailed(false);
      setAsking(false);
      return;
    }
    setAsking(true);
    let late = false;
    const timer = setTimeout(async () => {
      const narrowed = kind === undefined ? {} : { kind: ENTITY_DIRECTORIES[kind] };
      const answer = await getSearch({ data: { query, language, ...narrowed } }).catch(() => undefined);
      // The reader has typed on: this answer belongs to an older question.
      if (late) return;
      setFailed(answer === undefined);
      setFound(answer);
      setCurrent(0);
      setAsking(false);
    }, PAUSE);
    return () => {
      late = true;
      clearTimeout(timer);
    };
  }, [query, kind, language]);

  const hits = (found?.hits ?? []).filter((hit) => hit.id !== exclude);
  const optionId = (index: number) => `${id}-option-${index}`;
  useEffect(() => {
    list.current?.children[current]?.scrollIntoView({ block: "nearest" });
  }, [current]);

  const pick = (hit: SearchHit | undefined) => {
    if (hit === undefined) return;
    dialog.current?.close();
    onPick(hit);
  };
  useEffect(() => {
    if (isAsking || !isEager.current) return;
    isEager.current = false;
    pick(hits[0]);
  });
  const press = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      if (hits.length > 0) setCurrent((now) => (now + step + hits.length) % hits.length);
    } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (isAsking) isEager.current = true;
      else pick(hits[current]);
    }
  };

  // The entity that is no answer does not count as one.
  const dropped = found?.hits.find((hit) => hit.id === exclude);
  const countOf = (type: EntityType) => (found?.counts[type] ?? 0) - Number(dropped?.type === type);
  const total = ENTITY_TYPES.reduce((sum, type) => sum + countOf(type), 0);
  const wanted = kind === undefined ? total : countOf(kind);
  const status = failed
    ? t.searchFailed
    : found === undefined
      ? ""
      : hits.length === 0
        ? t.searchNone(found.query)
        : t.searchResults(wanted) + (wanted > hits.length ? `, ${t.searchFirst(hits.length)}` : "");

  return (
    // A click on the dialog itself, not on what it holds, is a click on the ground around it.
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape does the same for the keyboard
    <dialog
      ref={dialog}
      className="search"
      aria-label={label}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
    >
      <div className="search-body">
        {purpose !== undefined && (
          <p className="search-purpose" data-testid="search-purpose">
            {purpose}
          </p>
        )}
        <div className="search-line">
          <SearchIcon />
          <input
            ref={input}
            type="text"
            role="combobox"
            aria-label={label}
            aria-expanded={hits.length > 0}
            aria-controls={`${id}-results`}
            aria-autocomplete="list"
            aria-activedescendant={hits.length > 0 ? optionId(current) : undefined}
            data-testid="search-input"
            placeholder={t.searchLabel}
            maxLength={SEARCH_LIMIT}
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={press}
          />
          <button type="button" className="search-close" onClick={() => dialog.current?.close()}>
            {t.close}
          </button>
        </div>

        {total > 0 && (
          <div className="search-kinds" data-testid="search-kinds">
            {[undefined, ...ENTITY_TYPES.filter((type) => countOf(type) > 0)].map((type) => (
              <button
                key={type ?? "all"}
                type="button"
                className="chip"
                data-kind={type}
                aria-pressed={type === kind}
                onClick={() => {
                  setKind(type);
                  input.current?.focus();
                }}
              >
                {type === undefined ? t.searchAll : t.types[type]}{" "}
                <span className="count">{type === undefined ? total : countOf(type)}</span>
              </button>
            ))}
          </div>
        )}

        <ul
          ref={list}
          id={`${id}-results`}
          className="search-results"
          // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: the list of a combobox
          role="listbox"
          aria-label={t.search}
          aria-busy={isAsking}
          data-testid="search-results"
        >
          {hits.map((hit, index) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the input holds the focus and the keys
            // biome-ignore lint/a11y/useFocusableInteractive: aria-activedescendant names the current option
            <li
              key={hit.id}
              id={optionId(index)}
              // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: an option of a combobox
              role="option"
              aria-selected={index === current}
              data-entity={hit.id}
              onClick={() => pick(hit)}
              onPointerMove={() => setCurrent(index)}
            >
              <Hit hit={hit} t={t} />
            </li>
          ))}
        </ul>

        <p className="search-foot">
          <span role="status" data-testid="search-status">
            {status}
          </span>
          {query.trim() === "" ? (
            <span>{t.searchHint}</span>
          ) : (
            <span className="search-keys">{t.searchKeys}</span>
          )}
        </p>
      </div>
    </dialog>
  );
}

function Hit({ hit, t }: { hit: SearchHit; t: Strings }) {
  return (
    <>
      {hit.image === undefined ? (
        <span className="hit-mark" data-kind={hit.type} data-era={hit.era}>
          <span className="dot" />
        </span>
      ) : (
        <img
          className="hit-mark"
          data-era={hit.era}
          src={`/api/assets/${hit.image}`}
          alt=""
          width={36}
          height={36}
        />
      )}
      <span className="hit-text">
        <span className="hit-name">
          {hit.label}
          {hit.match === "close" && <small>{t.searchClose}</small>}
        </span>
        {hit.passage === undefined ? (
          <span className="hit-kind">
            {t.type[hit.type]}
            {hit.year !== undefined && `, ${formatYear({ year: hit.year }, t)}`}
          </span>
        ) : (
          <span className="hit-passage">
            <b>{t.depth[hit.passage.depth]}</b> …
            {hit.passage.parts.map((part, index) =>
              // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one passage never move
              part.marked ? <mark key={index}>{part.text}</mark> : part.text,
            )}
            …
          </span>
        )}
      </span>
    </>
  );
}

export function SearchIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <circle cx="7" cy="7" r="4.4" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10.4 10.4L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
