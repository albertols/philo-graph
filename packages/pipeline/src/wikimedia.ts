// What Wikidata and Wikipedia say about each entity: names, descriptions and summaries in three
// languages. `ingest` is the only step that uses the network; its result is committed in
// content/wikimedia/, so a start needs none.
// Spec: specs/004-dataset.md (AC-004-10). Decision: docs/adr/0014-open-data-sources.md

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  CANONICAL_LANGUAGE,
  LANGUAGES,
  type Language,
  type WikimediaEntry,
  type WikimediaFile,
  wikimediaFile,
} from "@philo-graph/schema";
import type { Content } from "./bundle.ts";
import { entityIdOf } from "./render.ts";

export const WIKIMEDIA_DIRECTORY = "wikimedia";
/** The most words of a summary that are stored. The screen links to the rest. */
export const SUMMARY_WORDS = 110;
const WIKIDATA_BATCH = 50;
const WIKIPEDIA_BATCH = 20;

export type Wikimedia = Readonly<Record<Language, WikimediaFile>>;
export type FetchJson = (url: string) => Promise<unknown>;

const empty = (language: Language): WikimediaFile => ({ language, licence: "CC BY-SA 4.0", entities: {} });

export function readWikimedia(root: string): Wikimedia {
  const read = (language: Language): WikimediaFile => {
    const file = join(root, WIKIMEDIA_DIRECTORY, `${language}.json`);
    return existsSync(file) ? wikimediaFile.parse(JSON.parse(readFileSync(file, "utf8"))) : empty(language);
  };
  return { en: read("en"), es: read("es"), fr: read("fr") };
}

function writeWikimedia(root: string, wikimedia: Wikimedia): void {
  mkdirSync(join(root, WIKIMEDIA_DIRECTORY), { recursive: true });
  for (const language of LANGUAGES) {
    const file = wikimedia[language];
    const sorted = Object.fromEntries(Object.entries(file.entities).sort(([a], [b]) => a.localeCompare(b)));
    writeFileSync(
      join(root, WIKIMEDIA_DIRECTORY, `${language}.json`),
      `${JSON.stringify({ ...file, entities: sorted }, null, 1)}\n`,
    );
  }
}

/** The first paragraph, cut at the end of a sentence once it passes the limit. */
export function summarise(extract: string, limit = SUMMARY_WORDS): string {
  const paragraph = (extract.split(/\n+/).find((part) => part.trim() !== "") ?? "").trim();
  const words = paragraph.split(/\s+/);
  if (words.length <= limit) return paragraph;
  const sentences = paragraph.match(/[^.!?]+[.!?]+(\s+|$)/g) ?? [paragraph];
  let kept = "";
  for (const sentence of sentences) {
    if (kept !== "" && `${kept}${sentence}`.split(/\s+/).filter(Boolean).length > limit) break;
    kept += sentence;
  }
  return kept.trim();
}

export function wikipediaUrl(language: Language, title: string): string {
  return `https://${language}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) result.push(items.slice(index, index + size));
  return result;
}

interface WikidataEntity {
  labels?: Record<string, { value: string }>;
  descriptions?: Record<string, { value: string }>;
  sitelinks?: Record<string, { title: string }>;
  missing?: string;
}
interface WikipediaPage {
  title: string;
  missing?: boolean;
  extract?: string;
  revisions?: { revid: number; timestamp?: string }[];
}
interface WikipediaAnswer {
  query?: {
    normalized?: { from: string; to: string }[];
    redirects?: { from: string; to: string }[];
    pages?: WikipediaPage[];
  };
}

export interface IngestReport {
  readonly entities: number;
  /** One line for each thing that could not be fetched. */
  readonly problems: readonly string[];
}

/**
 * Refreshes content/wikimedia/. An entry is replaced only when the fetch gave a value, so a
 * failure of the network keeps what was stored before.
 */
export async function ingest(root: string, content: Content, fetchJson: FetchJson): Promise<IngestReport> {
  const previous = readWikimedia(root);
  const next: Record<Language, Record<string, WikimediaEntry>> = { en: {}, es: {}, fr: {} };
  const problems: string[] = [];

  const items = new Map<string, string>(); // entity id -> Wikidata id
  for (const [path, file] of content.bundles.get(CANONICAL_LANGUAGE)?.concepts ?? []) {
    const wikidata = file.frontmatter?.["x-philo-wikidata"];
    if (typeof wikidata === "string") items.set(entityIdOf(path), wikidata);
  }
  for (const language of LANGUAGES) {
    for (const id of items.keys()) {
      const kept = previous[language].entities[id];
      if (kept !== undefined) (next[language] as Record<string, WikimediaEntry>)[id] = kept;
    }
  }

  // Names, descriptions and the titles of the Wikipedia pages.
  const titles: Record<Language, Map<string, string>> = { en: new Map(), es: new Map(), fr: new Map() };
  for (const batch of chunks([...items], WIKIDATA_BATCH)) {
    const url = new URL("https://www.wikidata.org/w/api.php");
    url.search = new URLSearchParams({
      action: "wbgetentities",
      ids: batch.map(([, wikidata]) => wikidata).join("|"),
      props: "labels|descriptions|sitelinks",
      languages: LANGUAGES.join("|"),
      sitefilter: LANGUAGES.map((language) => `${language}wiki`).join("|"),
      format: "json",
    }).toString();
    let answer: { entities?: Record<string, WikidataEntity> };
    try {
      answer = (await fetchJson(url.toString())) as typeof answer;
    } catch (error) {
      problems.push(`Wikidata: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    for (const [id, wikidata] of batch) {
      const entity = answer.entities?.[wikidata];
      if (entity === undefined || entity.missing !== undefined) {
        problems.push(`${id}: Wikidata has no item ${wikidata}`);
        continue;
      }
      for (const language of LANGUAGES) {
        const entry: WikimediaEntry = { ...next[language][id] };
        const label = entity.labels?.[language]?.value;
        const description = entity.descriptions?.[language]?.value;
        if (label !== undefined) entry.label = label;
        if (description !== undefined) entry.description = description;
        next[language][id] = entry;
        const title = entity.sitelinks?.[`${language}wiki`]?.title;
        if (title !== undefined) titles[language].set(id, title);
      }
    }
  }

  // The summary of each page, with the revision it was read from.
  for (const language of LANGUAGES) {
    for (const batch of chunks([...titles[language]], WIKIPEDIA_BATCH)) {
      const url = new URL(`https://${language}.wikipedia.org/w/api.php`);
      url.search = new URLSearchParams({
        action: "query",
        prop: "extracts|revisions",
        exintro: "1",
        explaintext: "1",
        exlimit: String(WIKIPEDIA_BATCH),
        rvprop: "ids|timestamp",
        redirects: "1",
        titles: batch.map(([, title]) => title).join("|"),
        format: "json",
        formatversion: "2",
      }).toString();
      let answer: WikipediaAnswer;
      try {
        answer = (await fetchJson(url.toString())) as WikipediaAnswer;
      } catch (error) {
        problems.push(`${language}.wikipedia: ${error instanceof Error ? error.message : String(error)}`);
        continue;
      }
      const moved = new Map<string, string>();
      for (const { from, to } of [...(answer.query?.normalized ?? []), ...(answer.query?.redirects ?? [])]) {
        moved.set(from, to);
      }
      const pages = new Map((answer.query?.pages ?? []).map((page) => [page.title, page]));
      for (const [id, asked] of batch) {
        let title = asked;
        for (let step = 0; step < 3 && moved.has(title); step += 1) title = moved.get(title) as string;
        const page = pages.get(title);
        const revision = page?.revisions?.[0];
        if (page === undefined || page.missing === true || !page.extract || revision === undefined) {
          problems.push(`${id}: no summary on ${language}.wikipedia for "${asked}"`);
          continue;
        }
        next[language][id] = {
          ...next[language][id],
          wikipedia: {
            title: page.title,
            extract: summarise(page.extract),
            url: wikipediaUrl(language, page.title),
            revision: String(revision.revid),
            ...(revision.timestamp === undefined ? {} : { timestamp: revision.timestamp }),
          },
        };
      }
    }
  }

  writeWikimedia(root, {
    en: { ...empty("en"), entities: next.en },
    es: { ...empty("es"), entities: next.es },
    fr: { ...empty("fr"), entities: next.fr },
  });
  return { entities: items.size, problems };
}

/** The real network: a generic client name, one request at a time, and a wait when the service asks for one. */
export function politeFetch(pause = 1100): FetchJson {
  let last = 0;
  return async (url) => {
    for (let attempt = 0; ; attempt += 1) {
      const wait = last + pause - Date.now();
      if (wait > 0) await new Promise((done) => setTimeout(done, wait));
      last = Date.now();
      const response = await fetch(url, {
        headers: {
          "User-Agent": "kg-content-ingest/0.2 (educational knowledge graph)",
          Accept: "application/json",
        },
      });
      if ((response.status === 429 || response.status >= 500) && attempt < 6) {
        const asked = Number(response.headers.get("retry-after"));
        const delay = Number.isFinite(asked) && asked > 0 ? asked * 1000 + 1000 : 4000 * 2 ** attempt;
        await new Promise((done) => setTimeout(done, delay));
        continue;
      }
      if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).host}`);
      return response.json();
    }
  };
}
