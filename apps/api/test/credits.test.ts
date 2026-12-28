// Spec 011: whom the platform credits, against the running handler.

import { type CreditsDocument, creditsDocument, type EntityDocument } from "@philo-graph/schema";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { creditsOf } from "../src/credits.ts";
import { createApp, memoryStore, type Store } from "../src/index.ts";
import { makeDataset } from "./lib/dataset.ts";

const note = (source: string, number = 1) => ({ number, html: "A note.", source });
const cite = (id: string, resource: string, title: string, author?: string, kind = "encyclopedia") => ({
  id,
  resource,
  title,
  kind,
  ...(author === undefined ? {} : { author }),
});

/** An entity that cites: `notes` holds the source ids of its footnotes, for each depth. */
function citing(slug: string, sources: object[], notes: Record<string, string[]>): EntityDocument {
  return {
    id: `thinkers/${slug}`,
    type: "Thinker",
    title: slug,
    sources,
    texts: Object.fromEntries(
      Object.entries(notes).map(([depth, ids]) => [
        depth,
        { html: "", words: 1, minutes: 1, notes: ids.map((id, index) => note(id, index + 1)) },
      ]),
    ),
  } as unknown as EntityDocument;
}

const SEP = "https://plato.stanford.edu/entries";
const documents = [
  citing(
    "kant",
    [
      cite(
        "sep-1",
        `${SEP}/kant/#LifWor`,
        "Immanuel Kant (Stanford Encyclopedia of Philosophy), section 1: Life",
        "Michael Rohlf",
      ),
      cite(
        "sep-2",
        `${SEP}/kant/#Cri`,
        "Immanuel Kant (Stanford Encyclopedia of Philosophy), section 2: Critique",
        "Michael Rohlf",
      ),
      cite(
        "cpr-1",
        "https://www.gutenberg.org/4280#a",
        "The Critique of Pure Reason, translated by J. Meiklejohn: Preface",
        "Immanuel Kant",
        "primary",
      ),
      cite(
        "cpr-2",
        "https://www.gutenberg.org/4280#b",
        "The Critique of Pure Reason, translated by J. Meiklejohn: Canon",
        "Immanuel Kant",
        "primary",
      ),
      cite("unused", "https://example.org/unused", "Never cited", "Nobody", "secondary"),
      cite(
        "wikidata",
        "https://www.wikidata.org/wiki/Q9312",
        "Wikidata: Immanuel Kant",
        undefined,
        "wikidata",
      ),
    ],
    { intro: ["sep-1"], medium: ["sep-1", "sep-2", "cpr-1"], deep: ["cpr-2", "cpr-1"] },
  ),
  citing(
    "camus",
    [
      cite(
        "iep",
        "https://iep.utm.edu/camus/#H3",
        "Albert Camus (Internet Encyclopedia of Philosophy), section 3",
        "David Simpson",
      ),
      cite(
        "azar",
        "https://example.org/azar",
        "The stranger, the mother and the Algerian revolution (Eurozine, 2010)",
        "Michael Azar",
        "secondary",
      ),
    ],
    { intro: ["iep", "azar"] },
  ),
];

describe("the credits", () => {
  it("AC-011-04 counts what the texts cite, by encyclopedia and article, most cited first", () => {
    expect(creditsOf(documents).encyclopedias).toEqual([
      {
        name: "Stanford Encyclopedia of Philosophy",
        url: "https://plato.stanford.edu/",
        citations: 3,
        articles: [{ title: "Immanuel Kant", author: "Michael Rohlf", url: `${SEP}/kant/`, citations: 3 }],
      },
      {
        name: "Internet Encyclopedia of Philosophy",
        url: "https://iep.utm.edu/",
        citations: 1,
        articles: [
          { title: "Albert Camus", author: "David Simpson", url: "https://iep.utm.edu/camus/", citations: 1 },
        ],
      },
    ]);
  });

  it("AC-011-04 joins the chapters of a book, and keeps the whole title of what is cited once", () => {
    expect(creditsOf(documents).works).toEqual([
      {
        title: "The Critique of Pure Reason",
        author: "Immanuel Kant",
        url: "https://www.gutenberg.org/4280",
        citations: 3,
      },
      {
        title: "The stranger, the mother and the Algerian revolution (Eurozine, 2010)",
        author: "Michael Azar",
        url: "https://example.org/azar",
        citations: 1,
      },
    ]);
  });

  it("AC-011-04 keeps a comma in brackets, and two books with one title apart", () => {
    const book = (id: string, author: string, chapter: string) =>
      cite(id, `https://example.org/${id}`, `Ethics (Works, part 1), chapter ${chapter}`, author, "primary");
    const { works } = creditsOf([
      citing(
        "a",
        [
          book("a1", "Spinoza", "1"),
          book("a2", "Spinoza", "2"),
          book("b1", "Moore", "1"),
          book("b2", "Moore", "2"),
        ],
        { deep: ["a1", "a2", "b1", "b2", "b1"] },
      ),
    ]);
    expect(works.map(({ title, author, citations }) => [title, author, citations])).toEqual([
      ["Ethics (Works, part 1)", "Moore", 3],
      ["Ethics (Works, part 1)", "Spinoza", 2],
    ]);
  });

  describe("over HTTP", () => {
    let store: Store;
    let app: ReturnType<typeof createApp>;
    const image = {
      path: "images/thinkers/plato.jpg",
      author: "Somebody",
      licence: "CC-BY-SA-3.0",
      source: "https://commons.wikimedia.org/wiki/File:Plato.jpg",
    };
    beforeAll(async () => {
      const dataset = makeDataset([
        { type: "Thinker", slug: "plato", title: { en: "Plato", es: "Platón" } },
        { type: "Thinker", slug: "hegel", title: { en: "Hegel" } },
      ]);
      for (const documents of Object.values(dataset.entities)) {
        const plato = documents.find((document) => document.id === "thinkers/plato");
        if (plato !== undefined) Object.assign(plato, { image, wikidata: "Q859" });
      }
      store = await memoryStore(dataset);
      app = createApp({ store, version: "9.9.9" });
    }, 60_000);
    afterAll(() => store.close());

    it("AC-011-01 lists each image with its credit and the entity that it shows", async () => {
      const response = await app.request("/api/credits?lang=es");
      expect(response.status).toBe(200);
      const body = (await response.json()) as CreditsDocument;
      expect(() => creditsDocument.parse(body)).not.toThrow();
      expect(body.images).toEqual([
        { ...image, entity: { id: "thinkers/plato", type: "Thinker", label: "Platón" } },
      ]);
    });

    it("AC-011-02 counts what comes from Wikidata and from Wikipedia", async () => {
      const body = (await (await app.request("/api/credits")).json()) as CreditsDocument;
      expect(body.counts).toEqual({ wikidata: 1, wikipedia: 0 });
    });
  });
});
