// Turns the Markdown of one depth into the HTML that a screen shows, with numbered notes.
// Spec: specs/004-dataset.md (AC-004-03, AC-004-04, AC-004-09)

import { type DepthDocument, type Language, type NoteDocument, READING_SPEED } from "@philo-graph/schema";
import { micromark } from "micromark";
import { resolveConceptLink, withoutFootnoteDefinitions } from "./bundle.ts";

export interface RenderContext {
  /** The bundle path of the file that holds the text: "/thinkers/kant.md". */
  readonly path: string;
  /** The language of the links that the text gets. */
  readonly language: Language;
  /** A key that makes the anchors of this text unique on a page, for example "medium". */
  readonly anchor: string;
  /** The notes of the body by label. */
  readonly definitions: ReadonlyMap<string, string>;
  /** True when the bundle holds a concept at this path. */
  readonly exists: (path: string) => boolean;
}

const escapeAttribute = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** "/thinkers/kant.md" is the entity "thinkers/kant". */
export function entityIdOf(path: string): string {
  return path.replace(/^\//, "").replace(/\.md$/, "");
}

/** Rewrites the links of rendered HTML: a concept becomes an entity of the site, the web opens a new tab. */
function rewriteLinks(html: string, context: RenderContext): string {
  return html.replace(/<a href="([^"]*)"/g, (whole, raw: string) => {
    const target = raw.replace(/&amp;/g, "&");
    if (/^[a-z][a-z0-9+.-]*:/i.test(target)) {
      return `<a href="${raw}" target="_blank" rel="noopener noreferrer"`;
    }
    const path = resolveConceptLink(context.path, target);
    if (path === undefined || !context.exists(path)) return whole;
    const id = entityIdOf(path);
    return `<a href="/${context.language}/${escapeAttribute(id)}" data-entity="${escapeAttribute(id)}"`;
  });
}

/**
 * French sets a space before « : ; ? ! » and inside the quotation marks. A space that does not
 * break keeps the mark on the line of its word. Other languages are returned as they are.
 */
export function keepFrenchSpaces(text: string, language: Language): string {
  if (language !== "fr") return text;
  return text.replace(/(\S) (?=[:;?!»](?!-))/g, "$1\u00a0").replace(/« /g, "«\u00a0");
}

/** One line of Markdown as HTML, without the paragraph around it. */
function inline(markdown: string, context: RenderContext): string {
  const html = micromark(keepFrenchSpaces(markdown, context.language)).trim();
  return rewriteLinks(html.replace(/^<p>/, "").replace(/<\/p>$/, ""), context);
}

function countWords(html: string): number {
  const text = html
    .replace(/<sup class="cite">.*?<\/sup>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ");
  return text.split(/\s+/).filter(Boolean).length;
}

/**
 * The text of one depth. Each distinct footnote label gets a number in the order of its first
 * use, and the number links to its note.
 */
export function renderDepth(markdown: string, context: RenderContext): DepthDocument {
  const numbers = new Map<string, number>();
  const uses = new Map<string, number>();
  const prose = withoutFootnoteDefinitions(markdown).replace(/\[\^([^\]\s]+)\]/g, (_, label: string) => {
    if (!numbers.has(label)) numbers.set(label, numbers.size + 1);
    return `@@cite@${numbers.get(label)}@@`;
  });

  const html = rewriteLinks(micromark(keepFrenchSpaces(prose, context.language)), context).replace(
    /@@cite@(\d+)@@/g,
    (_, number: string) => {
      const use = (uses.get(number) ?? 0) + 1;
      uses.set(number, use);
      const anchor = `${context.anchor}-${number}`;
      return `<sup class="cite"><a href="#note-${anchor}" id="cite-${anchor}-${use}" data-note="${number}">${number}</a></sup>`;
    },
  );

  const notes: NoteDocument[] = [...numbers].map(([label, number]) => ({
    number,
    source: label,
    html: inline(context.definitions.get(label) ?? "", context),
  }));
  const words = countWords(html);
  return { html, notes, words, minutes: Math.max(1, Math.ceil(words / READING_SPEED)) };
}
