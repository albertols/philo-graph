// Spec 007: search, against the running handler and a database in memory.

import type { SearchDocument, SearchHit } from "@philo-graph/schema";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp, memoryStore, type Store } from "../src/index.ts";
import { type EntityInput, makeDataset } from "./lib/dataset.ts";

const ENTITIES: EntityInput[] = [
  {
    type: "Thinker",
    slug: "kant",
    title: { en: "Immanuel Kant", fr: "Emmanuel Kant" },
    year: 1724,
    texts: {
      en: {
        intro: "<p>Kant asked what reason can know.</p>",
        deep: '<p>He gives four examples of the <em>maxim</em>.<sup><a href="#n1">1</a></sup> A lying promise fails the test of the categorical imperative, he argues &amp; insists.</p>',
      },
      es: { intro: "<p>Kant preguntó qué puede conocer la razón. Escribió sobre la educación.</p>" },
      fr: { intro: "<p>Kant demanda ce que la raison peut connaître. L’éducation l’occupa.</p>" },
    },
  },
  {
    type: "Thinker",
    slug: "aristotle",
    title: { en: "Aristotle", es: "Aristóteles", fr: "Aristote" },
    year: -384,
    texts: { en: { intro: "<p>He wrote on virtues, promises and the causes of things.</p>" } },
  },
  { type: "Thinker", slug: "kierkegaard", title: { en: "Søren Kierkegaard" }, year: 1813 },
  { type: "Thinker", slug: "ortega-y-gasset", title: { en: "José Ortega y Gasset" }, year: 1883 },
  { type: "Thinker", slug: "nietzsche", title: { en: "Friedrich Nietzsche" }, year: 1844 },
  { type: "Thinker", slug: "schopenhauer", title: { en: "Arthur Schopenhauer" }, year: 1788 },
  { type: "Thinker", slug: "wittgenstein", title: { en: "Ludwig Wittgenstein" }, year: 1889 },
  { type: "School", slug: "kantianism", title: { en: "Kantianism", es: "kantismo", fr: "kantisme" } },
  {
    type: "Concept",
    slug: "categorical-imperative",
    title: { en: "categorical imperative", es: "imperativo categórico", fr: "impératif catégorique" },
  },
  { type: "Concept", slug: "marx-alienation", title: { en: "Marx's theory of alienation" } },
  { type: "Term", slug: "alienation", title: { en: "alienation" } },
  { type: "Concept", slug: "will-to-power", title: { en: "will to power" } },
  {
    type: "Thinker",
    slug: "marcuse",
    title: { en: "Herbert Marcuse" },
    texts: {
      en: {
        deep: "<h3>Art</h3><p>Art keeps a promise.</p>",
        intro: "<p>He read articles, articles, articles.</p>",
      },
    },
  },
  {
    type: "Thinker",
    slug: "adorno",
    title: { en: "Theodor W. Adorno" },
    texts: { en: { intro: "<p>His articles, his articles and his articles.</p>" } },
  },
  { type: "Work", slug: "the-republic", title: { en: "The Republic", es: "La República" }, year: -375 },
];

describe("the search", () => {
  let store: Store;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    store = await memoryStore(makeDataset(ENTITIES));
    app = createApp({ store, version: "9.9.9" });
  }, 60_000);
  afterAll(() => store.close());

  const ask = async (q: string, more: Record<string, string> = {}) => {
    const response = await app.request(`/api/search?${new URLSearchParams({ q, ...more })}`);
    return { status: response.status, body: (await response.json()) as SearchDocument };
  };
  const hits = async (q: string, more?: Record<string, string>): Promise<SearchHit[]> =>
    (await ask(q, more)).body.hits;
  const first = async (q: string, more?: Record<string, string>) => (await hits(q, more))[0];

  it("AC-007-01 returns the entity behind a name, with what a result shows", async () => {
    expect(await first("kant", { lang: "fr" })).toEqual({
      id: "thinkers/kant",
      type: "Thinker",
      label: "Emmanuel Kant",
      year: 1724,
      match: "name",
    });
  });

  it.each([
    ["kier", "thinkers/kierkegaard"],
    ["gasset", "thinkers/ortega-y-gasset"],
    ["soren", "thinkers/kierkegaard"],
    ["SØREN KIERKEGAARD", "thinkers/kierkegaard"],
    ["gasset jose", "thinkers/ortega-y-gasset"],
    ["republic", "works/the-republic"],
  ])("AC-007-02 finds a name by a part of it: %s", async (q, id) => {
    expect(await first(q)).toMatchObject({ id, match: "name" });
  });

  it("AC-007-03 finds a name of another language and answers in the language of the reader", async () => {
    expect(await first("Aristóteles", { lang: "en" })).toMatchObject({ label: "Aristotle", match: "name" });
    expect(await first("imperatif categorique", { lang: "es" })).toMatchObject({
      label: "imperativo categórico",
      match: "name",
    });
  });

  it.each([
    ["nietzche", "thinkers/nietzsche"],
    ["neitzsche", "thinkers/nietzsche"],
    ["schoppenhauer", "thinkers/schopenhauer"],
    ["witgenstein", "thinkers/wittgenstein"],
    ["ludwig witgenstein", "thinkers/wittgenstein"],
    ["oretga", "thinkers/ortega-y-gasset"],
    ["knat", "thinkers/kant"],
  ])("AC-007-04 finds a misspelt name: %s", async (q, id) => {
    expect(await first(q)).toMatchObject({ id, match: "close" });
  });

  it("AC-007-04 does not take one short word for another", async () => {
    expect(await hits("mill")).toEqual([]);
  });

  it("AC-007-02 wants every word in the same name", async () => {
    expect(await hits("ortega nietzsche")).toEqual([]);
  });

  it("AC-007-05 puts the word itself before a longer word that begins like it", async () => {
    const found = (await hits("art")).filter((hit) => hit.match === "text");
    expect(found.map((hit) => hit.id)).toEqual(["thinkers/marcuse", "thinkers/adorno"]);
    // A heading does not run into the text below it.
    expect(found[0]?.passage?.parts.map((part) => part.text).join("")).toMatch(/^Art\. Art keeps a promise/);
  });

  it("AC-007-05 finds a passage by another form of its words, and marks them", async () => {
    const hit = (await hits("lie promises")).find((found) => found.id === "thinkers/kant");
    expect(hit).toMatchObject({ match: "text", passage: { depth: "deep" } });
    const marked = hit?.passage?.parts.filter((part) => part.marked).map((part) => part.text);
    expect(marked).toEqual(["lying", "promise"]);
    // The number of a footnote is not a word of the text, and an entity of HTML is a character.
    const text = hit?.passage?.parts.map((part) => part.text).join("");
    expect(text).toContain("lying promise fails");
    expect(text).not.toMatch(/maxim ?1|&amp;/);
  });

  it("AC-007-05 reads the language of the reader, without accents", async () => {
    expect(await first("educacion", { lang: "es" })).toMatchObject({ id: "thinkers/kant", match: "text" });
    expect(await first("education", { lang: "fr" })).toMatchObject({ id: "thinkers/kant", match: "text" });
    expect(await hits("educacion", { lang: "en" })).toEqual([]);
  });

  it("AC-007-06 puts the exact name first, then names, close names and texts", async () => {
    expect((await hits("kant")).map((hit) => hit.id)).toEqual(["thinkers/kant", "schools/kantianism"]);
    expect((await hits("alienation")).map((hit) => hit.id)).toEqual([
      "terms/alienation",
      "concepts/marx-alienation",
    ]);
    const found = await hits("categorical imperative");
    expect(found.map((hit) => [hit.id, hit.match])).toEqual([
      ["concepts/categorical-imperative", "name"],
      ["thinkers/kant", "text"],
    ]);
    const order = { name: 0, close: 1, text: 2 };
    for (const q of ["reason", "promise", "kan", "virtue"]) {
      const ranks = (await hits(q)).map((hit) => order[hit.match]);
      expect(ranks).toEqual([...ranks].sort());
    }
  });

  it("AC-007-07 keeps the types that were asked for, and counts all of them", async () => {
    const { body } = await ask("kant", { kind: "schools,concepts" });
    expect(body.hits.map((hit) => hit.id)).toEqual(["schools/kantianism"]);
    expect(body.counts).toEqual({ Thinker: 1, School: 1 });
    expect((await ask("kant", { kind: "planets" })).status).toBe(400);
  });

  it("AC-007-08 takes any text of the reader as words only", async () => {
    expect((await ask("")).body).toMatchObject({ hits: [], counts: {} });
    expect((await ask("   ")).body.hits).toEqual([]);
    expect((await ask("a".repeat(101))).status).toBe(400);
    for (const q of ["kant & !", "'); drop table entity; --", "a:*|b", "<b>kant</b>", "100%", "\\", "¿?"]) {
      expect((await ask(q)).status, q).toBe(200);
    }
    expect((await ask("kant")).body.hits).toHaveLength(2);
  });

  it("AC-007-08 describes the route in the OpenAPI document", async () => {
    const document = (await (await app.request("/api/openapi.json")).json()) as { paths: object };
    expect(Object.keys(document.paths)).toContain("/api/search");
  });
});
