// Whom the platform credits: the images it shows and everything that its texts cite. It is read
// from the entities, so a new citation is credited without a second list. Spec: specs/011-credits.md

import {
  CANONICAL_LANGUAGE,
  type CreditsDocument,
  type EntityDocument,
  type Language,
  type SourceDocument,
} from "@philo-graph/schema";
import type { Store } from "@philo-graph/store";

const ENCYCLOPEDIAS: Record<string, string> = {
  "plato.stanford.edu": "Stanford Encyclopedia of Philosophy",
  "iep.utm.edu": "Internet Encyclopedia of Philosophy",
};

/** A title up to its first comma outside brackets: a book without its chapter. */
function shortTitle(title: string): string {
  let depth = 0;
  for (let index = 0; index < title.length; index++) {
    if (title[index] === "(") depth += 1;
    else if (title[index] === ")") depth -= 1;
    else if (title[index] === "," && depth === 0) return title.slice(0, index);
  }
  return title;
}

const withoutPlace = (address: string): string => address.replace(/#.*$/, "");

interface Cited {
  readonly titles: Set<string>;
  readonly short: string;
  readonly author: string | undefined;
  readonly url: string;
  citations: number;
}

const byCitations = (a: { citations: number; title?: string }, b: { citations: number; title?: string }) =>
  b.citations - a.citations || (a.title ?? "").localeCompare(b.title ?? "", "en");

/** Counts the footnotes, not the sources: a page that is cited twenty times counts twenty. */
export function creditsOf(
  documents: readonly EntityDocument[],
): Pick<CreditsDocument, "encyclopedias" | "works"> {
  const encyclopedias = new Map<string, Map<string, Cited>>();
  const works = new Map<string, Cited>();
  const count = (list: Map<string, Cited>, key: string, source: SourceDocument, short: string) => {
    const title = source.title ?? source.resource;
    const cited = list.get(key) ?? {
      titles: new Set<string>(),
      short,
      author: source.author,
      url: withoutPlace(source.resource),
      citations: 0,
    };
    cited.titles.add(title);
    cited.citations += 1;
    list.set(key, cited);
  };

  for (const { sources, texts } of documents) {
    const byId = new Map(sources.map((source) => [source.id, source]));
    for (const { source: id } of Object.values(texts).flatMap((text) => text?.notes ?? [])) {
      const source = id === undefined ? undefined : byId.get(id);
      if (source === undefined) continue;
      const short = shortTitle(source.title ?? source.resource);
      const { host } = new URL(source.resource);
      if (ENCYCLOPEDIAS[host] !== undefined) {
        const articles = encyclopedias.get(host) ?? new Map<string, Cited>();
        encyclopedias.set(host, articles);
        count(
          articles,
          withoutPlace(source.resource),
          source,
          short.replace(/ \([^()]*Encyclopedia of Philosophy[^()]*\)$/, ""),
        );
      } else {
        count(works, `${short}\n${source.author ?? ""}`, source, short);
      }
    }
  }

  const entry = ({ author, url, citations }: Cited, title: string) => ({
    title,
    ...(author === undefined ? {} : { author }),
    url,
    citations,
  });
  return {
    encyclopedias: [...encyclopedias]
      .map(([host, articles]) => ({
        name: ENCYCLOPEDIAS[host] as string,
        url: `https://${host}/`,
        citations: [...articles.values()].reduce((sum, article) => sum + article.citations, 0),
        articles: [...articles.values()].map((article) => entry(article, article.short)).sort(byCitations),
      }))
      .sort(byCitations),
    // A comma may belong to the title, so only what is cited in several places loses its chapter.
    works: [...works.values()]
      .map((work) => entry(work, work.titles.size > 1 ? work.short : ([...work.titles][0] as string)))
      .sort(byCitations),
  };
}

/** Answers with the credits in a language. The dataset does not change under an open store. */
export function createCredits(store: Store) {
  const known = new Map<Language, Promise<CreditsDocument>>();
  const make = async (language: Language): Promise<CreditsDocument> => {
    const canonical = await store.entities(CANONICAL_LANGUAGE);
    const documents = language === CANONICAL_LANGUAGE ? canonical : await store.entities(language);
    return {
      images: documents.flatMap(({ id, type, title, image }) =>
        image === undefined ? [] : [{ ...image, entity: { id, type, label: title } }],
      ),
      counts: {
        wikidata: canonical.filter((document) => document.wikidata !== undefined).length,
        wikipedia: canonical.filter((document) => document.wikipedia !== undefined).length,
      },
      ...creditsOf(canonical),
    };
  };
  return (language: Language): Promise<CreditsDocument> => {
    const credits = known.get(language) ?? make(language);
    known.set(language, credits);
    credits.catch(() => known.delete(language));
    return credits;
  };
}
