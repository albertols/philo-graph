// Spec 010: what a hover card says, against the running handler and the fixture of the pipeline.

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDataset, loadContent, readWikimedia } from "@philo-graph/pipeline";
import { type CardDocument, cardDocument, type EntityDocument } from "@philo-graph/schema";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cardOf, firstSentences } from "../src/card.ts";
import { createApp, memoryStore, type Store } from "../src/index.ts";

const FIXTURE = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../packages/pipeline/test/fixtures/sample",
);

describe("the card of an entity", () => {
  let store: Store;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    store = await memoryStore(
      buildDataset({ content: loadContent(FIXTURE), wikimedia: readWikimedia(FIXTURE), version: "test" }),
    );
    app = createApp({ store, version: "9.9.9" });
  });
  afterAll(() => store.close());

  const card = async (id: string, language = "en") => {
    const response = await app.request(`/api/entities/${id}/card?lang=${language}`);
    return { status: response.status, body: (await response.json()) as CardDocument };
  };

  it("AC-010-01 gives the facts, the image with its credit and the start of the Intro", async () => {
    const { status, body } = await card("thinkers/hume");
    expect(status).toBe(200);
    expect(() => cardDocument.strict().parse(body)).not.toThrow();
    expect(body).toMatchObject({
      id: "thinkers/hume",
      type: "Thinker",
      title: "David Hume",
      born: { year: 1711 },
      died: { year: 1776 },
      era: { id: "eras/early-modern", label: "Early modern philosophy" },
      image: { path: "images/thinkers/hume.png", author: expect.any(String), licence: expect.any(String) },
      text: { origin: "own", language: "en" },
    });
    expect(body.description).not.toBe("");
    // Plain words: no tag, and no number of a footnote.
    expect(body.text?.words).not.toMatch(/[<>[\]]/);
    expect(body.text?.words.length).toBeGreaterThan(20);
  });

  it("AC-010-01 speaks the language of the reader, and says in which language the text is", async () => {
    expect((await card("thinkers/hume", "es")).body.text).toMatchObject({ origin: "own", language: "es" });
    expect((await card("thinkers/hume", "es")).body.text?.words).toContain("Hume sostuvo");
    expect((await card("thinkers/kant", "es")).body.text).toMatchObject({ origin: "own", language: "en" });
  });

  it("AC-010-01 takes the Wikipedia summary where there is no text of our own, and names it", async () => {
    const document = await store.entity("thinkers/hume", "en");
    const bare = { ...document, texts: {} } as NonNullable<typeof document>;
    const stubbed = createApp({ store: { ...store, entity: async () => bare }, version: "9.9.9" });
    const body = (await (await stubbed.request("/api/entities/thinkers/hume/card")).json()) as CardDocument;
    expect(body.text).toMatchObject({
      origin: "wikipedia",
      licence: "CC BY-SA 4.0",
      url: expect.stringContaining("wikipedia.org"),
    });
  });

  it("AC-010-01 names the language of the summary, which may not be the language of the reader", async () => {
    const document = (await store.entity("thinkers/hume", "es")) as EntityDocument;
    const summary = { ...document.wikipedia, language: "en" } as EntityDocument["wikipedia"];
    expect(cardOf({ ...document, texts: {}, textLanguage: "es", wikipedia: summary }).text?.language).toBe(
      "en",
    );
  });

  it("AC-010-01 takes the shallowest depth that exists", async () => {
    const document = (await store.entity("thinkers/kant", "en")) as EntityDocument;
    const { intro, medium } = document.texts;
    const start = (texts: EntityDocument["texts"]) => cardOf({ ...document, texts }).text;
    expect(start({ intro, medium })?.words).toContain("what reason can know");
    expect(start({ medium })?.words).toContain("dogmatic slumber");
    expect(start({ deep: intro, medium })?.words).toContain("dogmatic slumber");
    expect(start({ deep: intro })?.words).toContain("what reason can know");
  });

  it("AC-010-05 carries the state of the text", async () => {
    const { body } = await card("thinkers/hume");
    expect(body.text).toMatchObject({
      origin: "own",
      trust: { tier: expect.any(String), humanAuthored: expect.any(Boolean) },
    });
  });

  it("AC-010-01 has no text where there is none, and no card for what does not exist", async () => {
    expect((await card("works/critique-of-pure-reason")).body).not.toHaveProperty("text");
    expect((await card("thinkers/nobody")).status).toBe(404);
    expect((await card("planets/mars")).status).toBe(404);
  });
});

describe("the first sentences of a text", () => {
  it("AC-010-01 ends at the end of a sentence, and not at an initial or an abbreviation", () => {
    const text =
      "John S. Mill was born in 1806. He was the son of James Mill (c. 1773) and a pupil of J. Bentham, whose ideas he took further than anyone had before him. A third sentence stays out of the card.";
    expect(firstSentences(text, "en")).toBe(
      "John S. Mill was born in 1806. He was the son of James Mill (c. 1773) and a pupil of J. Bentham, whose ideas he took further than anyone had before him.",
    );
  });

  it("AC-010-01 goes on when the initial stands where the card has enough words", () => {
    const start = `${"He read much and wrote more. ".repeat(4)}He was for years a pupil of J.`;
    expect(start.length).toBeGreaterThan(140);
    expect(firstSentences(`${start} Bentham. Another sentence.`, "en")).toBe(`${start} Bentham.`);
  });

  it("AC-010-01 cuts a very long sentence after a whole word, and says so", () => {
    // Words of nine letters: a cut at the limit would fall inside one, or after a comma.
    const words = (word: string) => firstSentences(`${`${word} `.repeat(80)}end.`, "en");
    expect(words("knowledge")).toBe(`${"knowledge ".repeat(31).trim()}…`);
    expect(words("critique,")).toBe(`${"critique, ".repeat(31).trim().slice(0, -1)}…`);
  });
});
