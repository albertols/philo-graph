// Hover cards: the pointer that rests on an entity, or the focus of the keyboard on a link to one,
// shows who or what it is. One listener serves every link of the page. Spec: specs/010-hover-cards.md

import { type CardDocument, ENTITY_DIRECTORIES, ENTITY_ID, type Language } from "@philo-graph/schema";
import { Link, useLocation } from "@tanstack/react-router";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { formatYear, lifeYears, type Strings } from "../i18n.ts";
import { getCard } from "../lib/data.ts";
import { entityParams } from "../lib/entities.ts";
import { licenceOf } from "../lib/licence.ts";
import { placeCard } from "../lib/placement.ts";
import type { Box } from "../lib/stage.ts";

/** How long the pointer rests before a card opens, and how long it may be away before it closes. */
const REST = 350;
const LINGER = 250;

export interface CardTarget {
  readonly id: string;
  /** Where it is in the window, asked when the card opens: the page may have moved. */
  box(): Box | undefined;
  /** The link, for a target that is one. A screen reader reads the card with it. */
  readonly element?: Element;
}

/** Tells the cards that the pointer is on an entity that is no link, such as a node of the graph. */
export type PointAt = (target: CardTarget | undefined) => void;
const Pointing = createContext<PointAt>(() => {});
export const usePointAt = (): PointAt => useContext(Pointing);

const DIRECTORIES: ReadonlySet<string> = new Set(Object.values(ENTITY_DIRECTORIES));

/** The entity that a link leads to: named by the screen, or read from the address in a text. */
function entityOf(link: HTMLAnchorElement): string | undefined {
  const named = link.dataset.entity;
  if (named !== undefined) return named;
  const address = new URL(link.href);
  // The number of a footnote leads to a place on the same page, not to an entity.
  if (link.closest(".text, .notes") === null || address.hash !== "") return undefined;
  const [, , directory = "", slug = ""] = address.pathname.split("/");
  const id = `${directory}/${slug}`;
  return DIRECTORIES.has(directory) && ENTITY_ID.test(id) ? id : undefined;
}

/** The line of the link that the pointer is on: a link in a text may run over two lines. */
function lineOf(link: Element, at: { x: number; y: number } | undefined): Box | undefined {
  const lines = [...link.getClientRects()];
  if (at === undefined) return lines[0];
  return (
    lines.find(
      (line) =>
        at.y >= line.top - 1 && at.y <= line.bottom + 1 && at.x >= line.left - 1 && at.x <= line.right + 1,
    ) ?? lines[0]
  );
}

const known = new Map<string, Promise<CardDocument | null>>();
function cardOf(id: string, language: Language): Promise<CardDocument | null> {
  const key = `${language}/${id}`;
  const asked = known.get(key);
  if (asked !== undefined) return asked;
  const answer = getCard({ data: { id, language } }).catch(() => {
    // The server did not answer: the next pointer may ask again.
    known.delete(key);
    return null;
  });
  known.set(key, answer);
  return answer;
}

interface Shown {
  readonly card: CardDocument;
  readonly box: Box;
  readonly element: Element | undefined;
}

/** A name among other names: the card must not cover the next ones. */
const inList = (element: Element | undefined): boolean =>
  element?.closest("li") != null && element.closest(".text, .notes") === null;

export function HoverCards({
  language,
  t,
  children,
}: {
  language: Language;
  t: Strings;
  children: ReactNode;
}) {
  const [shown, setShown] = useState<Shown>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Each move of the pointer starts a new turn, and an answer for an older turn is dropped. */
  const turn = useRef(0);
  const over = useRef<unknown>(undefined);
  /** The pointer is on the card. The graph may still say that it left a node. */
  const onCard = useRef(false);

  const hold = useCallback(() => {
    clearTimeout(timer.current);
    turn.current += 1;
  }, []);
  const close = useCallback(() => {
    hold();
    onCard.current = false;
    setShown(undefined);
  }, [hold]);
  const pointAt = useCallback<PointAt>(
    (target) => {
      if (target === undefined && onCard.current) return;
      hold();
      const mine = turn.current;
      over.current = target?.element ?? target?.id;
      if (target === undefined) {
        timer.current = setTimeout(() => setShown(undefined), LINGER);
        return;
      }
      timer.current = setTimeout(async () => {
        const card = await cardOf(target.id, language);
        const box = target.box();
        if (mine !== turn.current) return;
        setShown(card === null || box === undefined ? undefined : { card, box, element: target.element });
      }, REST);
    },
    [hold, language],
  );

  useEffect(() => {
    const enter = (event: PointerEvent) => {
      // A finger opens the entity at once.
      if (event.pointerType === "touch" || !(event.target instanceof Element)) return;
      if (event.target.closest("[data-card]") !== null) {
        hold();
        onCard.current = true;
        over.current = undefined;
        return;
      }
      const link = event.target.closest("a");
      const id = link === null ? undefined : entityOf(link);
      if (link === null || id === undefined) {
        if (over.current !== undefined) pointAt(undefined);
        return;
      }
      if (over.current === link) return;
      const at = { x: event.clientX, y: event.clientY };
      pointAt({ id, element: link, box: () => lineOf(link, at) });
    };
    const focus = (event: FocusEvent) => {
      const link = event.target instanceof HTMLAnchorElement ? event.target : undefined;
      const id = link?.matches(":focus-visible") ? entityOf(link) : undefined;
      if (link !== undefined && id !== undefined)
        pointAt({ id, element: link, box: () => lineOf(link, undefined) });
    };
    const blur = (event: FocusEvent) => {
      if (over.current === event.target) pointAt(undefined);
    };
    const press = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    const away = (event: Event) => {
      if (!(event.target instanceof Element) || event.target.closest("[data-card]") === null) close();
    };
    // A card whose target moves away closes. One that is still to come asks where its target is.
    const move = () => setShown(undefined);
    document.addEventListener("pointerover", enter);
    document.addEventListener("focusin", focus);
    document.addEventListener("focusout", blur);
    document.addEventListener("keydown", press);
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("wheel", away, { capture: true, passive: true });
    document.addEventListener("scroll", move, true);
    return () => {
      document.removeEventListener("pointerover", enter);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("focusout", blur);
      document.removeEventListener("keydown", press);
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("wheel", away, true);
      document.removeEventListener("scroll", move, true);
    };
  }, [hold, close, pointAt]);

  // Another page, or another entity in the address: the card has done its work.
  const { href } = useLocation();
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new address is what closes the card
  useEffect(() => close, [href, close]);

  return (
    <Pointing value={useMemo(() => pointAt, [pointAt])}>
      {children}
      {shown !== undefined && (
        <Card
          key={`${shown.card.id} ${shown.box.left} ${shown.box.top}`}
          shown={shown}
          language={language}
          t={t}
          onLeave={() => {
            onCard.current = false;
            pointAt(undefined);
          }}
        />
      )}
    </Pointing>
  );
}

const CARD_ID = "hover-card";

function Card(props: { shown: Shown; language: Language; t: Strings; onLeave(): void }) {
  const { shown, language, t, onLeave } = props;
  const { card, box, element } = shown;
  const self = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number }>();
  // The card is measured before it is seen, because its words decide how high it is.
  useLayoutEffect(() => {
    const size = self.current?.getBoundingClientRect();
    if (size !== undefined)
      setAt(placeCard(box, size, { width: innerWidth, height: innerHeight }, inList(element)));
  }, [box, element]);
  useEffect(() => {
    element?.setAttribute("aria-describedby", CARD_ID);
    return () => element?.removeAttribute("aria-describedby");
  }, [element]);

  const { born, year, text } = card;
  const years = born !== undefined ? lifeYears({ ...card, born }, t) : year && formatYear(year, t);
  return (
    <div
      ref={self}
      id={CARD_ID}
      className="hover-card"
      data-card={card.id}
      data-testid="card"
      style={at === undefined ? { visibility: "hidden", left: 0, top: 0 } : at}
      onPointerLeave={onLeave}
    >
      <div className="card-head">
        {card.image !== undefined && (
          <img src={`/api/assets/${card.image.path}`} alt="" width={64} height={64} data-era={card.era?.id} />
        )}
        <div>
          <p className="card-kind" data-kind={card.type} data-era={card.era?.id}>
            <span className="dot" /> {t.type[card.type]}
            {card.era !== undefined && `, ${card.era.label}`}
          </p>
          <p className="card-title">{card.title}</p>
          <p className="card-facts">{[years, card.description].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      {text !== undefined && (
        <>
          <p className="card-text" lang={text.language} data-testid="card-text">
            {text.words}
          </p>
          <p className="card-state" data-testid="card-state">
            {text.origin === "wikipedia" ? (
              <>
                <span className="badge wiki">{t.fromWikipedia}</span> <small>{text.licence}</small>
              </>
            ) : text.trust.tier === "human-reviewed" ? (
              <span className="badge reviewed">{t.humanReviewed}</span>
            ) : (
              <span className={text.trust.humanAuthored ? "badge plain" : "badge draft"}>
                {text.trust.humanAuthored ? t.notReviewed : t.aiDraft}
              </span>
            )}
          </p>
        </>
      )}
      <p className="card-foot">
        <Link
          to="/$lang/$directory/$slug"
          params={{ lang: language, ...entityParams(card.id) }}
          target="_blank"
          data-testid="card-open"
        >
          {t.openTab} ↗
        </Link>
        {card.image !== undefined && (
          <small>
            {t.portraitBy}: {card.image.author}, {licenceOf(card.image.licence, t).name}
          </small>
        )}
      </p>
    </div>
  );
}
